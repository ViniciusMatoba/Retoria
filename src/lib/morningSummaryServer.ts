import type { DocumentReference, DocumentSnapshot, QueryDocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { sendPushToProf } from "@/lib/sendPush";
import { getSaoPauloToday } from "@/lib/timezone";
import { accountsWith } from "@/lib/accountFeatures";
import { buildMorningSummary, isMorningWindow, saoPauloMinutes } from "@/lib/morningSummary";

// Envia o resumo da manhã para as contas com a novidade "resumoManha". Chamado pela rota do agendador
// (/api/cron/reminders), que roda às 06:00 e às 11:00; fora da manhã não faz nada. Uma vez por dia:
// a data do envio fica em professionals/{id}.resumoManha (reservada em transação, então o agendador de
// reserva do GitHub não duplica).
export async function sendMorningSummaries(now: Date = new Date()) {
  const stats = { resumos: 0 };
  if (!dbAdmin || !isMorningWindow(saoPauloMinutes(now))) return stats;
  const today = getSaoPauloToday();

  for (const pid of accountsWith("resumoManha")) {
    try {
      const ref = dbAdmin.collection("professionals").doc(pid);
      const leads = ref.collection("leads");
      const [hoje, novos, profSnap] = await Promise.all([
        leads.where("dataEscolhida", "==", today).get(),
        leads.where("status", "==", "Novo").get(),
        ref.get(),
      ]);
      const prof = profSnap.data() ?? {};
      const push = buildMorningSummary({
        nome: String(prof.nome ?? ""),
        horarios: hoje.docs
          .map((d: QueryDocumentSnapshot) => d.data())
          .filter((x: Record<string, unknown>) => x.status === "Agendado")
          .map((x: Record<string, unknown>) => String(x.horarioInicio || x.horarioEscolhido || "")),
        novos: novos.docs.filter((d: QueryDocumentSnapshot) => String(d.data().dataEscolhida ?? "") >= today).length,
      });
      if (!push) continue;

      // Reserva o dia antes de enviar: duas execuções seguidas não mandam dois resumos
      const reservado = await dbAdmin.runTransaction(async (tx: Transaction) => {
        const snap: DocumentSnapshot = await tx.get(ref as DocumentReference);
        if (snap.data()?.resumoManha?.data === today) return false;
        tx.set(ref, { resumoManha: { data: today, enviadoEm: Date.now() } }, { merge: true });
        return true;
      });
      if (!reservado) continue;

      await sendPushToProf(pid, push);
      stats.resumos++;
    } catch (err) {
      console.error("[resumo-manha]", pid, (err as { code?: string; message?: string }).code ?? (err as Error).message);
    }
  }
  return stats;
}
