import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import type { QueryDocumentSnapshot } from "firebase-admin/firestore";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { cleanSecret } from "@/lib/reminders";
import { whatsappConfigured } from "@/lib/whatsappCloud";
import { BLOCKED_STATUS, sendDueReminders } from "@/lib/remindersRunServer";
import { hasFeature } from "@/lib/accountFeatures";
import { sendMorningSummaries } from "@/lib/morningSummaryServer";

// Chamada pelos agendadores (Vercel Cron em vercel.json, e GitHub Actions como reserva), às 06:00 e 11:00 de Brasília,
// com "Authorization: Bearer <CRON_SECRET>" (a Vercel envia esse cabeçalho sozinha).
// 11:00: lembrete de quem é atendido amanhã. 06:00: de quem é atendido hoje e não recebeu na véspera.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_SENDS_PER_RUN = 150;
const TIME_BUDGET_MS = 45_000;

const authorized = (req: NextRequest) => {
  // Sem aspas/espaços colados no Vercel por engano (mesmo cuidado do webhook)
  const secret = cleanSecret(process.env.CRON_SECRET);
  const header = (req.headers.get("authorization") ?? "").trim();
  if (secret.length < 16) return false;
  const a = Buffer.from(header);
  // A Vercel Cron manda o valor como está cadastrado; aceita também a forma limpa (chamada manual / GitHub)
  const raw = (process.env.CRON_SECRET ?? "").trim();
  return [`Bearer ${secret}`, `Bearer ${raw}`].some((v) => {
    const b = Buffer.from(v);
    return a.length === b.length && timingSafeEqual(a, b);
  });
};

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!dbAdmin) return NextResponse.json({ error: "Erro de configuração no servidor." }, { status: 500 });
  // Resumo da manhã no celular (só no envio das 06:00; independe do WhatsApp)
  const resumo = await sendMorningSummaries().catch(() => ({ resumos: 0 }));
  if (!whatsappConfigured()) return NextResponse.json({ ok: true, skipped: "whatsapp-nao-configurado", ...resumo });

  const started = Date.now();
  const stats = { profissionais: 0, enviados: 0, falhas: 0 };

  try {
    const profs = await dbAdmin.collection("professionals").where("lembretesAuto.ativo", "==", true).get();
    const limits = { started, budgetMs: TIME_BUDGET_MS, maxSends: MAX_SENDS_PER_RUN, stats };
    for (const prof of profs.docs as QueryDocumentSnapshot[]) {
      if (Date.now() - started > TIME_BUDGET_MS || stats.enviados + stats.falhas >= MAX_SENDS_PER_RUN) break;
      // Só contas com a novidade ligada (lib/accountFeatures)
      if (!hasFeature(prof.id, "lembretesAutomaticos")) continue;
      if (BLOCKED_STATUS.includes(prof.data().professionalStatus)) continue;
      stats.profissionais++;
      await sendDueReminders(prof, limits);
    }
    return NextResponse.json({ ok: true, ...stats, ...resumo, ms: Date.now() - started });
  } catch (err) {
    console.error("[cron:reminders]", (err as { code?: string; message?: string }).code ?? (err as Error).message);
    return NextResponse.json({ error: "Erro interno.", ...stats }, { status: 500 });
  }
}
