import { NextRequest, NextResponse } from "next/server";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { readJson, requireOwner, serverError } from "@/lib/apiOwner";
import { readReminderSettings, readReminderTest, readTestPhone, templateParams, validateReminderSettings } from "@/lib/reminders";
import { sendReminderTemplate, whatsappConfigured } from "@/lib/whatsappCloud";
import { addDaysSaoPaulo, getSaoPauloToday } from "@/lib/timezone";
import { hasFeature } from "@/lib/accountFeatures";

// Lembrete automático só nas contas autorizadas (lib/accountFeatures)
const notEnabled = (id: string) =>
  hasFeature(id, "lembretesAutomaticos") ? null : NextResponse.json({ error: "Recurso não disponível nesta conta." }, { status: 403 });

type Params = { params: Promise<{ professionalId: string }> };

// GET: configuração do lembrete automático e se a API do WhatsApp está ligada no servidor.
// PUT: grava a configuração. POST: manda um lembrete de teste para o WhatsApp do próprio profissional.
export async function GET(req: NextRequest, { params }: Params) {
  const { professionalId } = await params;
  const denied = await requireOwner(req, professionalId);
  if (denied) return denied;
  const off = notEnabled(professionalId);
  if (off) return off;
  try {
    const snap = await dbAdmin.collection("professionals").doc(professionalId).get();
    return NextResponse.json(
      { configured: whatsappConfigured(), settings: readReminderSettings(snap.data()?.lembretesAuto), teste: readReminderTest(snap.data()?.lembreteTeste) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return serverError("[reminder-settings:get]", err);
  }
}

export async function PUT(req: NextRequest, { params }: Params) {
  const { professionalId } = await params;
  const denied = await requireOwner(req, professionalId);
  if (denied) return denied;
  const off = notEnabled(professionalId);
  if (off) return off;
  const parsed = validateReminderSettings(await readJson(req));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    await dbAdmin.collection("professionals").doc(professionalId).update({ lembretesAuto: { ...parsed.data, updatedAt: Date.now() } });
    return NextResponse.json({ ok: true, settings: parsed.data });
  } catch (err) {
    return serverError("[reminder-settings:put]", err);
  }
}

const lastTest = new Map<string, number>();

export async function POST(req: NextRequest, { params }: Params) {
  const { professionalId } = await params;
  const denied = await requireOwner(req, professionalId);
  if (denied) return denied;
  const off = notEnabled(professionalId);
  if (off) return off;
  if (!whatsappConfigured()) return NextResponse.json({ error: "O WhatsApp ainda não foi conectado ao Retoria." }, { status: 400 });
  const prev = lastTest.get(professionalId) ?? 0;
  if (Date.now() - prev < 60_000) return NextResponse.json({ error: "Aguarde 1 minuto para enviar outro teste." }, { status: 429 });
  const body = await readJson(req);
  try {
    const p = (await dbAdmin.collection("professionals").doc(professionalId).get()).data() ?? {};
    // O número do perfil é o que envia (coexistência); o teste vai para o celular digitado na tela
    const target = readTestPhone(body, String(p.telefoneWhatsapp ?? ""));
    if (!target.ok) return NextResponse.json({ error: target.error }, { status: 400 });
    const phone = target.phone;
    lastTest.set(professionalId, Date.now());
    const result = await sendReminderTemplate({
      to: phone,
      params: templateParams({
        nome: p.nome || "Cliente",
        servico: "Teste de lembrete",
        data: addDaysSaoPaulo(getSaoPauloToday(), 1),
        horario: "10:00",
        estabelecimento: p.nomeNegocio || p.nome || "",
      }),
      professionalId,
      leadId: "teste",
    });
    if (!result.ok) {
      console.error("[reminder-settings:test]", result.error);
      return NextResponse.json({ error: `A Meta recusou o envio (${result.error}).` }, { status: 502 });
    }
    // A entrega vem depois, pelo webhook (whatsappMessages liga o id da mensagem ao teste)
    const teste = { para: phone, em: Date.now(), status: "enviado" as const };
    await Promise.all([
      dbAdmin.collection("whatsappMessages").doc(result.messageId).set({ professionalId, leadId: "teste", key: "teste", createdAt: Date.now() }),
      dbAdmin.collection("professionals").doc(professionalId).update({ lembreteTeste: teste }),
    ]);
    return NextResponse.json({ ok: true, teste });
  } catch (err) {
    return serverError("[reminder-settings:test]", err);
  }
}
