import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import type { DocumentReference, QueryDocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { addDaysSaoPaulo, getSaoPauloToday } from "@/lib/timezone";
import { decideReminder, readReminderSettings, templateParams, type ReminderLead } from "@/lib/reminders";
import { sendReminderTemplate, whatsappConfigured } from "@/lib/whatsappCloud";
import { hasFeature } from "@/lib/accountFeatures";

// Chamada pelo agendador (GitHub Actions, às 07:00 e 12:00 de Brasília) com "Authorization: Bearer <CRON_SECRET>".
// 12:00: lembrete de quem é atendido amanhã. 07:00: de quem é atendido hoje e não recebeu na véspera.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_SENDS_PER_RUN = 150;
const TIME_BUDGET_MS = 45_000;
const BLOCKED_STATUS = ["suspended", "cancelled"];

const authorized = (req: NextRequest) => {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
};

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!dbAdmin) return NextResponse.json({ error: "Erro de configuração no servidor." }, { status: 500 });
  if (!whatsappConfigured()) return NextResponse.json({ ok: true, skipped: "whatsapp-nao-configurado" });

  const started = Date.now();
  const today = getSaoPauloToday();
  const until = addDaysSaoPaulo(today, 1); // hoje (envio da manhã) e amanhã (envio da véspera)
  const stats = { profissionais: 0, enviados: 0, falhas: 0 };

  try {
    const profs = await dbAdmin.collection("professionals").where("lembretesAuto.ativo", "==", true).get();
    for (const prof of profs.docs as QueryDocumentSnapshot[]) {
      if (Date.now() - started > TIME_BUDGET_MS || stats.enviados + stats.falhas >= MAX_SENDS_PER_RUN) break;
      // Só contas com a novidade ligada (lib/accountFeatures)
      if (!hasFeature(prof.id, "lembretesAutomaticos")) continue;
      const p = prof.data();
      if (BLOCKED_STATUS.includes(p.professionalStatus)) continue;
      const settings = readReminderSettings(p.lembretesAuto);
      if (!settings.ativo) continue;
      stats.profissionais++;
      const estabelecimento = p.nomeNegocio || p.nome || "";

      const leads = await prof.ref.collection("leads").where("dataEscolhida", ">=", today).where("dataEscolhida", "<=", until).get();
      for (const leadDoc of leads.docs as QueryDocumentSnapshot[]) {
        if (Date.now() - started > TIME_BUDGET_MS || stats.enviados + stats.falhas >= MAX_SENDS_PER_RUN) break;
        if (!decideReminder(leadDoc.data() as ReminderLead, settings, Date.now()).send) continue;

        // Reserva o envio numa transação para duas execuções simultâneas não mandarem o mesmo lembrete.
        const claim = await dbAdmin.runTransaction(async (tx: Transaction) => {
          const fresh = await tx.get(leadDoc.ref);
          const lead = fresh.data() as ReminderLead | undefined;
          if (!lead) return null;
          const decision = decideReminder(lead, settings, Date.now());
          if (!decision.send) return null;
          const now = Date.now();
          tx.update(fresh.ref as DocumentReference, { [`lembreteAuto.${decision.key}`]: { status: "enviando", at: now, tentativas: 1 } });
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
          console.error("[cron:reminders] envio falhou", prof.id, leadDoc.id, result.error);
          await leadDoc.ref.update({ [`lembreteAuto.${claim.key}`]: { status: "falhou", at: Date.now(), tentativas: 1, erro: result.error } });
        }
      }
    }
    return NextResponse.json({ ok: true, ...stats, ms: Date.now() - started });
  } catch (err) {
    console.error("[cron:reminders]", (err as { code?: string; message?: string }).code ?? (err as Error).message);
    return NextResponse.json({ error: "Erro interno.", ...stats }, { status: 500 });
  }
}
