import { NextRequest, NextResponse } from "next/server";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { requireOwner, serverError } from "@/lib/apiOwner";
import { readReminderSettings } from "@/lib/reminders";
import { whatsappConfigured } from "@/lib/whatsappCloud";
import { hasFeature } from "@/lib/accountFeatures";
import { BLOCKED_STATUS, sendDueReminders } from "@/lib/remindersRunServer";

// Botão "Enviar lembretes agora" do cartão Lembretes (Michele, 21/12/2026): manda na hora os lembretes
// que estão no horário (depois das 12h os de amanhã; das 7h às 12h os de hoje), com as mesmas regras do agendador.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Params = { params: Promise<{ professionalId: string }> };
const lastRun = new Map<string, number>();

export async function POST(req: NextRequest, { params }: Params) {
  const { professionalId } = await params;
  const denied = await requireOwner(req, professionalId);
  if (denied) return denied;
  if (!hasFeature(professionalId, "lembretesAutomaticos") || !hasFeature(professionalId, "enviarLembretesAgora")) {
    return NextResponse.json({ error: "Recurso não disponível nesta conta." }, { status: 403 });
  }
  if (!whatsappConfigured()) return NextResponse.json({ error: "O WhatsApp ainda não foi conectado ao Retoria." }, { status: 400 });
  const prev = lastRun.get(professionalId) ?? 0;
  if (Date.now() - prev < 60_000) return NextResponse.json({ error: "Aguarde 1 minuto para enviar de novo." }, { status: 429 });
  try {
    const prof = await dbAdmin.collection("professionals").doc(professionalId).get();
    const p = prof.data() ?? {};
    if (BLOCKED_STATUS.includes(p.professionalStatus)) return NextResponse.json({ error: "Conta suspensa." }, { status: 403 });
    if (!readReminderSettings(p.lembretesAuto).ativo) {
      return NextResponse.json({ error: "Ligue o envio automático e salve antes de enviar." }, { status: 400 });
    }
    lastRun.set(professionalId, Date.now());
    const stats = { enviados: 0, falhas: 0 };
    await sendDueReminders(prof, { started: Date.now(), budgetMs: 45_000, maxSends: 150, stats }, "reminders-run");
    return NextResponse.json({ ok: true, ...stats });
  } catch (err) {
    return serverError("[reminders-run]", err);
  }
}
