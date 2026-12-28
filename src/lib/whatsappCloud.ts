import { createHmac, timingSafeEqual } from "node:crypto";
import { formatPhoneForWhatsApp } from "@/lib/whatsapp";
import { buildReplyPayload, cleanSecret } from "@/lib/reminders";

// API oficial do WhatsApp (WhatsApp Cloud API, da Meta). Só no servidor.
// Variáveis de ambiente (Vercel → Settings → Environment Variables), ver docs/WHATSAPP_LEMBRETES.md:
//   WHATSAPP_TOKEN            token permanente do usuário do sistema (Meta Business)
//   WHATSAPP_PHONE_NUMBER_ID  ID do número que envia
//   WHATSAPP_TEMPLATE_NAME    nome do modelo aprovado (padrão: lembrete_agendamento)
//   WHATSAPP_TEMPLATE_LANG    idioma do modelo (padrão: pt_BR)
//   WHATSAPP_APP_SECRET       chave secreta do app (confere a assinatura do webhook)
//   WHATSAPP_VERIFY_TOKEN     texto combinado para validar o webhook na Meta
//   CRON_SECRET               senha que o agendador manda para /api/cron/reminders

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v23.0";

const env = (name: string) => cleanSecret(process.env[name]);
export const whatsappConfigured = () => !!(env("WHATSAPP_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID"));

type SendResult = { ok: true; messageId: string } | { ok: false; error: string };

async function post(body: Record<string, unknown>): Promise<SendResult> {
  if (!whatsappConfigured()) return { ok: false, error: "nao-configurado" };
  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { code?: number; message?: string } };
    if (!res.ok || !data.messages?.[0]?.id) {
      return { ok: false, error: `${data.error?.code ?? res.status}: ${(data.error?.message ?? "erro").slice(0, 150)}` };
    }
    return { ok: true, messageId: data.messages[0].id };
  } catch (err) {
    return { ok: false, error: (err as Error).name === "TimeoutError" ? "timeout" : "falha-de-rede" };
  }
}

// Lembrete pelo modelo aprovado: corpo com {{1}}..{{5}} e dois botões de resposta rápida.
export function sendReminderTemplate(opts: { to: string; params: string[]; professionalId: string; leadId: string }) {
  return post({
    to: formatPhoneForWhatsApp(opts.to),
    type: "template",
    template: {
      name: process.env.WHATSAPP_TEMPLATE_NAME || "lembrete_agendamento",
      language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "pt_BR" },
      components: [
        { type: "body", parameters: opts.params.map((text) => ({ type: "text", text })) },
        { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: buildReplyPayload("confirmado", opts.professionalId, opts.leadId) }] },
        { type: "button", sub_type: "quick_reply", index: "1", parameters: [{ type: "payload", payload: buildReplyPayload("remarcar", opts.professionalId, opts.leadId) }] },
      ],
    },
  });
}

// Texto livre: só é aceito pela Meta até 24 h depois da última mensagem do cliente (ex.: resposta ao botão).
export function sendText(to: string, text: string) {
  return post({ to: formatPhoneForWhatsApp(to), type: "text", text: { body: text.slice(0, 1000), preview_url: true } });
}

// Lista ou botões (robô de agendamento). Como o texto livre, só dentro das 24 h depois da mensagem do cliente.
export function sendInteractive(to: string, interactive: Record<string, unknown>) {
  return post({ to, type: "interactive", interactive });
}

// Número da Meta que recebeu a mensagem é o configurado no servidor?
export const isOurPhoneNumberId = (id: unknown) => !!id && String(id) === env("WHATSAPP_PHONE_NUMBER_ID");

// Confere o cabeçalho X-Hub-Signature-256 que a Meta manda no webhook.
export function validSignature(rawBody: string, header: string | null) {
  const secret = env("WHATSAPP_APP_SECRET");
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody, "utf8").digest("hex"));
  const got = Buffer.from(header.slice(7));
  return got.length === expected.length && timingSafeEqual(got, expected);
}
