import { after, NextRequest, NextResponse } from "next/server";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { cleanSecret, parseReplyPayload, professionalCallName, rescheduleReplyText, samePhone } from "@/lib/reminders";
import { isOurPhoneNumberId, sendText, validSignature } from "@/lib/whatsappCloud";
import { handleBotMessage, handleBusinessEcho, type IncomingMessage } from "@/lib/waBotServer";

// Webhook da API oficial do WhatsApp (configurado no app da Meta, campos "messages" e "smb_message_echoes").
// GET: verificação inicial da Meta. POST: respostas aos botões do lembrete e situação das mensagens.
export const dynamic = "force-dynamic";
export const maxDuration = 60; // o robô responde depois do 200 (after) e pode criar o agendamento

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const expected = cleanSecret(process.env.WHATSAPP_VERIFY_TOKEN);
  // Sem a variável no servidor responde 503 (diferente de senha errada, 403), para dar para diagnosticar de fora
  if (!expected) return new NextResponse("Webhook not configured", { status: 503 });
  if (q.get("hub.mode") === "subscribe" && cleanSecret(q.get("hub.verify_token")) === expected) {
    return new NextResponse(q.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

interface WaMessage {
  id?: string;
  from: string;
  type: string;
  button?: { payload?: string; text?: string };
  text?: { body?: string };
  interactive?: { type?: string; list_reply?: { id?: string }; button_reply?: { id?: string } };
}
interface WaStatus { id: string; status: string; errors?: { code?: number; title?: string }[] }
interface WaEcho { id?: string; to?: string }
interface WaPayload {
  entry?: {
    changes?: {
      field?: string;
      value?: { metadata?: { phone_number_id?: string }; messages?: WaMessage[]; statuses?: WaStatus[]; message_echoes?: WaEcho[] };
    }[];
  }[];
}

// Texto ou toque em lista/botão do robô de agendamento (lib/waBotServer.ts)
const botInput = (msg: WaMessage): IncomingMessage | null => {
  if (!msg.id || !msg.from) return null;
  if (msg.type === "text" && msg.text?.body) return { waId: msg.from, msgId: msg.id, text: msg.text.body };
  const choiceId = msg.interactive?.list_reply?.id ?? msg.interactive?.button_reply?.id;
  if (msg.type === "interactive" && choiceId) return { waId: msg.from, msgId: msg.id, choiceId };
  return null;
};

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
  const botJobs: (() => Promise<void>)[] = [];

  try {
    for (const change of body.entry?.flatMap((e) => e.changes ?? []) ?? []) {
      const ours = isOurPhoneNumberId(change.value?.metadata?.phone_number_id);
      for (const msg of change.value?.messages ?? []) {
        if (msg.type === "button") await handleReply(msg, origin);
        const input = ours ? botInput(msg) : null;
        if (input) botJobs.push(() => handleBotMessage(input, origin));
      }
      // Coexistência: a profissional respondeu pelo app do celular (campo smb_message_echoes)
      for (const echo of change.value?.message_echoes ?? []) {
        if (ours && echo.to && echo.id) botJobs.push(() => handleBusinessEcho(echo.to!, echo.id!));
      }
      for (const st of change.value?.statuses ?? []) await handleStatus(st);
    }
  } catch (err) {
    console.error("[whatsapp:webhook]", (err as Error).message);
  }
  // O robô responde depois do 200, em ordem: a Meta espera resposta rápida e reenvia o evento se demorar.
  if (botJobs.length) {
    after(async () => {
      for (const job of botJobs) {
        try { await job(); } catch (err) { console.error("[whatsapp:webhook] robô", (err as Error).message); }
      }
    });
  }
  // Sempre 200: a Meta reenvia o evento por dias se receber erro.
  return new NextResponse("ok");
}

async function handleReply(msg: WaMessage, origin: string) {
  const reply = parseReplyPayload(msg.button?.payload);
  if (!reply) return;
  if (reply.leadId === "teste") return handleTestReply(msg, reply.professionalId, reply.action, origin);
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
  const sent = await sendText(msg.from, replyText(reply.action, nome, quando, prof, origin));
  if (!sent.ok) console.error("[whatsapp:webhook] resposta não enviada", sent.error);
}

function replyText(action: "confirmado" | "remarcar", nome: string, quando: string, prof: FirebaseFirestore.DocumentData, origin: string) {
  if (action === "confirmado") return `Obrigado${nome ? `, ${nome}` : ""}! Sua presença está confirmada para ${quando}. Até lá! 😊`;
  return rescheduleReplyText({
    nome,
    estabelecimento: professionalCallName(prof.nome, prof.nomeNegocio),
    quando,
    pageUrl: prof.slugPublico ? `${origin}/p/${prof.slugPublico}` : undefined,
    whatsapp: String(prof.telefoneWhatsapp ?? ""),
  });
}

// Botões do "Enviar teste" (21/12/2026): respondem com o mesmo texto de uma cliente, sem tocar em
// agendamento nenhum. Só para o celular que recebeu o último teste.
async function handleTestReply(msg: WaMessage, professionalId: string, action: "confirmado" | "remarcar", origin: string) {
  const profRef = dbAdmin.collection("professionals").doc(professionalId);
  const prof = (await profRef.get()).data();
  const teste = prof?.lembreteTeste;
  if (!prof || !teste?.para || !samePhone(msg.from, String(teste.para))) return;
  if (teste.resposta === action) return; // botão tocado duas vezes
  await profRef.update({ "lembreteTeste.resposta": action });
  const nome = String(prof.nome ?? "").split(" ")[0];
  const sent = await sendText(msg.from, replyText(action, nome, "amanhã às 10:00 (teste)", prof, origin));
  if (!sent.ok) console.error("[whatsapp:webhook] resposta do teste não enviada", sent.error);
}

// Entrega do lembrete: marca como lido/entregue ou falhou (ex.: número sem WhatsApp).
async function handleStatus(st: WaStatus) {
  if (!["delivered", "read", "failed"].includes(st.status)) return;
  const mapSnap = await dbAdmin.collection("whatsappMessages").doc(st.id).get();
  const map = mapSnap.data() as { professionalId: string; leadId: string; key: string } | undefined;
  if (st.status === "failed") console.error("[whatsapp:webhook] entrega falhou", st.id, st.errors?.[0]?.code, st.errors?.[0]?.title);
  if (!map) return;
  if (map.leadId === "teste") {
    // "Enviar teste" do cartão Lembretes: guarda a situação para mostrar na tela
    const profRef = dbAdmin.collection("professionals").doc(map.professionalId);
    if (st.status === "failed") {
      const err = st.errors?.[0];
      await profRef.update({ "lembreteTeste.status": "falhou", "lembreteTeste.erro": `${err?.code ?? ""}: ${err?.title ?? "não entregue"}`.slice(0, 150) });
    } else {
      const cur = (await profRef.get()).data()?.lembreteTeste?.status;
      if (cur !== "lido") await profRef.update({ "lembreteTeste.status": st.status === "read" ? "lido" : "entregue" });
    }
    return;
  }
  const leadRef = dbAdmin.collection("professionals").doc(map.professionalId).collection("leads").doc(map.leadId);
  const field = `lembreteAuto.${map.key}`;
  if (st.status === "failed") {
    const err = st.errors?.[0];
    await leadRef.update({ [`${field}.status`]: "falhou", [`${field}.erro`]: `${err?.code ?? ""}: ${err?.title ?? "não entregue"}`.slice(0, 150) });
  } else {
    // "read" vem depois de "delivered"; não volta de lido para entregue.
    const snap = await leadRef.get();
    if (snap.data()?.lembreteAuto?.[map.key]?.entrega === "lido") return;
    await leadRef.update({ [`${field}.entrega`]: st.status === "read" ? "lido" : "entregue" });
  }
}
