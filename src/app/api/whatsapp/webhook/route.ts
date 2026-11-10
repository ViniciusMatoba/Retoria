import { NextRequest, NextResponse } from "next/server";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { parseReplyPayload, samePhone } from "@/lib/reminders";
import { sendText, validSignature } from "@/lib/whatsappCloud";

// Webhook da API oficial do WhatsApp (configurado no app da Meta, campo "messages").
// GET: verificação inicial da Meta. POST: respostas aos botões do lembrete e situação das mensagens.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (expected && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === expected) {
    return new NextResponse(q.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

interface WaMessage { from: string; type: string; button?: { payload?: string; text?: string } }
interface WaStatus { id: string; status: string; errors?: { code?: number; title?: string }[] }
interface WaPayload { entry?: { changes?: { value?: { messages?: WaMessage[]; statuses?: WaStatus[] } }[] }[] }

const formatDate = (d: string) => d.split("-").reverse().slice(0, 2).join("/");

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get("x-hub-signature-256"))) {
    return new NextResponse("Invalid signature", { status: 401 });
  }
  if (!dbAdmin) return new NextResponse("ok"); // não deixa a Meta reenviar sem parar

  let body: WaPayload;
  try { body = JSON.parse(raw); } catch { return new NextResponse("ok"); }
  const origin = req.nextUrl.origin;

  try {
    for (const change of body.entry?.flatMap((e) => e.changes ?? []) ?? []) {
      for (const msg of change.value?.messages ?? []) {
        if (msg.type === "button") await handleReply(msg, origin);
      }
      for (const st of change.value?.statuses ?? []) await handleStatus(st);
    }
  } catch (err) {
    console.error("[whatsapp:webhook]", (err as Error).message);
  }
  // Sempre 200: a Meta reenvia o evento por dias se receber erro.
  return new NextResponse("ok");
}

async function handleReply(msg: WaMessage, origin: string) {
  const reply = parseReplyPayload(msg.button?.payload);
  if (!reply) return;
  const profRef = dbAdmin.collection("professionals").doc(reply.professionalId);
  const leadRef = profRef.collection("leads").doc(reply.leadId);
  const [profSnap, leadSnap] = await Promise.all([profRef.get(), leadRef.get()]);
  const lead = leadSnap.data();
  const prof = profSnap.data();
  // Só aceita a resposta do próprio cliente do agendamento.
  if (!lead || !prof || !samePhone(msg.from, lead.telefone ?? "")) return;

  const firstAnswer = lead.confirmacaoCliente !== reply.action;
  await leadRef.update({ confirmacaoCliente: reply.action, confirmacaoAt: Date.now() });
  if (!firstAnswer) return; // botão tocado duas vezes: não responde de novo

  const nome = String(lead.nome ?? "").split(" ")[0];
  const quando = `${formatDate(lead.dataEscolhida ?? "")} às ${lead.horarioInicio || lead.horarioEscolhido || ""}`;
  const estabelecimento = prof.nomeNegocio || prof.nome || "o estabelecimento";
  let text: string;
  if (reply.action === "confirmado") {
    text = `Obrigado${nome ? `, ${nome}` : ""}! Sua presença está confirmada para ${quando}. Até lá! 😊`;
  } else {
    const phone = String(prof.telefoneWhatsapp ?? "").replace(/\D/g, "");
    const contato = phone.length >= 10
      ? `fale com ${estabelecimento} pelo WhatsApp: https://wa.me/${phone.startsWith("55") ? phone : `55${phone}`}`
      : prof.slugPublico
        ? `escolha um novo horário em ${origin}/p/${prof.slugPublico}`
        : `entre em contato com ${estabelecimento}`;
    text = `Tudo bem${nome ? `, ${nome}` : ""}! Avisamos ${estabelecimento} que você precisa remarcar o horário de ${quando}. Para combinar um novo horário, ${contato}.`;
  }
  const sent = await sendText(msg.from, text);
  if (!sent.ok) console.error("[whatsapp:webhook] resposta não enviada", sent.error);
}

// Entrega do lembrete: marca como lido/entregue ou falhou (ex.: número sem WhatsApp).
async function handleStatus(st: WaStatus) {
  if (!["delivered", "read", "failed"].includes(st.status)) return;
  const mapSnap = await dbAdmin.collection("whatsappMessages").doc(st.id).get();
  const map = mapSnap.data() as { professionalId: string; leadId: string; key: string } | undefined;
  if (!map) return;
  const leadRef = dbAdmin.collection("professionals").doc(map.professionalId).collection("leads").doc(map.leadId);
  const field = `lembreteAuto.${map.key}`;
  if (st.status === "failed") {
    const err = st.errors?.[0];
    await leadRef.update({ [`${field}.status`]: "falhou", [`${field}.tentativas`]: 99, [`${field}.erro`]: `${err?.code ?? ""}: ${err?.title ?? "não entregue"}`.slice(0, 150) });
  } else {
    // "read" vem depois de "delivered"; não volta de lido para entregue.
    const snap = await leadRef.get();
    if (snap.data()?.lembreteAuto?.[map.key]?.entrega === "lido") return;
    await leadRef.update({ [`${field}.entrega`]: st.status === "read" ? "lido" : "entregue" });
  }
}
