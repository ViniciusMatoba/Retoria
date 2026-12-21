import type { DocumentReference, DocumentSnapshot, QueryDocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { addDaysSaoPaulo, getSaoPauloToday } from "@/lib/timezone";
import { decideReminder, readReminderSettings, templateParams, type ReminderLead } from "@/lib/reminders";
import { sendReminderTemplate } from "@/lib/whatsappCloud";

// Envio dos lembretes que estão no horário para um profissional.
// Usado pelo agendador (/api/cron/reminders) e pelo botão "Enviar lembretes agora" do cartão Lembretes.
export const BLOCKED_STATUS = ["suspended", "cancelled"];

export interface RunStats { enviados: number; falhas: number }
export interface RunLimits { started: number; budgetMs: number; maxSends: number; stats: RunStats }

const overLimit = (l: RunLimits) => Date.now() - l.started > l.budgetMs || l.stats.enviados + l.stats.falhas >= l.maxSends;

export async function sendDueReminders(prof: DocumentSnapshot, limits: RunLimits, tag = "cron:reminders"): Promise<void> {
  const p = prof.data() ?? {};
  const settings = readReminderSettings(p.lembretesAuto);
  if (!settings.ativo) return;
  const estabelecimento = p.nomeNegocio || p.nome || "";
  const today = getSaoPauloToday();
  const until = addDaysSaoPaulo(today, 1); // hoje (envio da manhã) e amanhã (envio da véspera)
  const stats = limits.stats;

  const leads = await prof.ref.collection("leads").where("dataEscolhida", ">=", today).where("dataEscolhida", "<=", until).get();
  for (const leadDoc of leads.docs as QueryDocumentSnapshot[]) {
    if (overLimit(limits)) break;
    if (!decideReminder(leadDoc.data() as ReminderLead, settings, Date.now()).send) continue;

    // Reserva o envio numa transação para duas execuções simultâneas não mandarem o mesmo lembrete.
    const claim = await dbAdmin.runTransaction(async (tx: Transaction) => {
      const fresh = await tx.get(leadDoc.ref);
      const lead = fresh.data() as ReminderLead | undefined;
      if (!lead) return null;
      const decision = decideReminder(lead, settings, Date.now());
      if (!decision.send) return null;
      tx.update(fresh.ref as DocumentReference, { [`lembreteAuto.${decision.key}`]: { status: "enviando", at: Date.now(), tentativas: 1 } });
      return { key: decision.key, lead };
    });
    if (!claim) continue;

    const l = claim.lead as ReminderLead & { nome?: string; servicoEscolhido?: string };
    const result = await sendReminderTemplate({
      to: l.telefone ?? "",
      params: templateParams({
        nome: l.nome ?? "",
        servico: l.servicoEscolhido ?? "",
        data: l.dataEscolhida ?? "",
        horario: l.horarioInicio || l.horarioEscolhido || "",
        estabelecimento,
      }),
      professionalId: prof.id,
      leadId: leadDoc.id,
    });
    if (result.ok) {
      stats.enviados++;
      await leadDoc.ref.update({ [`lembreteAuto.${claim.key}`]: { status: "enviado", at: Date.now(), tentativas: 1, messageId: result.messageId } });
      await dbAdmin.collection("whatsappMessages").doc(result.messageId).set({
        professionalId: prof.id, leadId: leadDoc.id, key: claim.key, createdAt: Date.now(),
      });
    } else {
      stats.falhas++;
      console.error(`[${tag}] envio falhou`, prof.id, leadDoc.id, result.error);
      await leadDoc.ref.update({ [`lembreteAuto.${claim.key}`]: { status: "falhou", at: Date.now(), tentativas: 1, erro: result.error } });
    }
  }
}
