// Robô de agendamento pelo WhatsApp (Michele, 27/12/2026). Regras puras, testadas em scripts/test-wa-bot.ts.
// O servidor (lib/waBotServer.ts) guarda o passo da conversa e chama o agendamento do app.
//
// Decisões do usuário (27/12/2026):
// - Entra com palavras-chave (agendar, horário, remarcar, cancelar, menu...) e com cumprimentos (oi, bom dia...).
// - Quando a Michele responde pelo celular, o robô fica quieto 12 h naquela conversa.
// - Horários: 3 dias com os 3 primeiros horários de cada, mais "Ver outros dias".
// - Primeiro só para um número de teste; depois um interruptor liga para todas.
// - O pedido entra em Leads como "Novo" (a Michele confere e marca Agendado), igual à página.

export const BOT_PAUSE_MS = 12 * 60 * 60 * 1000;
export const BOT_STATE_TTL_MS = 30 * 60 * 1000; // conversa parada há 30 min recomeça do zero

export type BotIntent = "menu" | "agendar" | "remarcar" | "cancelar" | "falar" | "sair";

export interface BotSettings { ativo: boolean; somenteTeste: boolean; telefoneTeste: string }
export const DEFAULT_BOT_SETTINGS: BotSettings = { ativo: false, somenteTeste: true, telefoneTeste: "" };

export const readBotSettings = (raw: unknown): BotSettings => {
  const r = (raw ?? {}) as Partial<BotSettings>;
  return {
    ativo: r.ativo === true,
    somenteTeste: r.somenteTeste !== false,
    telefoneTeste: typeof r.telefoneTeste === "string" ? r.telefoneTeste.replace(/\D/g, "").slice(0, 13) : "",
  };
};

export const validateBotSettings = (raw: unknown): { ok: true; data: BotSettings } | { ok: false; error: string } => {
  const s = readBotSettings(raw);
  const phone = s.telefoneTeste.replace(/^55(?=\d{10,11}$)/, "");
  if (s.ativo && s.somenteTeste && (phone.length < 10 || phone.length > 11)) {
    return { ok: false, error: "Digite o celular de teste com DDD." };
  }
  return { ok: true, data: { ...s, telefoneTeste: phone } };
};

// Número que o WhatsApp manda (5511987654321) → como o app guarda (11987654321).
// Alguns números antigos chegam sem o 9 (551187654321): o 9 é recolocado nos celulares.
export const phoneFromWa = (waId: string): string => {
  let d = String(waId ?? "").replace(/\D/g, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.length === 10 && /[6-9]/.test(d[2])) d = `${d.slice(0, 2)}9${d.slice(2)}`;
  return d;
};

// O robô responde a este número? (ligado; no modo de teste, só o celular de teste)
export const botAnswers = (s: BotSettings, phone: string): boolean => {
  if (!s.ativo) return false;
  if (!s.somenteTeste) return true;
  return !!s.telefoneTeste && phoneFromWa(s.telefoneTeste) === phone;
};

export const normalizeText = (text: string): string =>
  String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Cumprimentos no começo de mensagem curta. Letras repetidas valem ("oiii", "miii", "bom diaaa").
// "Mi" e "Michele" pedidos pelo usuário em 27/12/2026.
const GREETING_RE = /^(oi+e*|ola+|mi+|michele+|bom dia+|boa tarde+|boa noite+|hello|hey|e ?ai+)( |$)/;
const MAX_GREETING_LEN = 60; // "oi, tudo bem?" chama o menu; uma mensagem longa é conversa para a Michele

// Intenção da mensagem livre da cliente; null = não é com o robô (segue só para a Michele).
export const detectIntent = (text: string): BotIntent | null => {
  const t = normalizeText(text);
  if (!t) return null;
  const has = (re: RegExp) => re.test(t);
  if (has(/^(sair|parar|encerrar)$/)) return "sair";
  if (has(/\bremarc/)) return "remarcar";
  if (has(/\bdesmarc|\bcancel/)) return "cancelar";
  if (has(/\b(agendar|agendamento|agenda|marcar|horario|horarios|vaga|vagas)\b/)) return "agendar";
  // Pergunta de preço já mostra os serviços com valores para agendar (decisão do usuário, 27/12/2026)
  if (has(/\b(preco|precos|valor|valores|tabela)\b|\bquanto (custa|fica|sai|e)\b/)) return "agendar";
  // "opções" e "recomeçar" são as palavras que o robô ensina (no lugar de "menu", pedido do usuário em 28/12/2026)
  if (has(/^(menu|opcoes|opcao|recomecar|comecar de novo|inicio|voltar)$/)) return "menu";
  if (t.length <= MAX_GREETING_LEN && GREETING_RE.test(t)) return "menu";
  return null;
};

// Resposta em número ("2", "opção 2", "2️⃣") → índice 0..n-1 nas opções mostradas.
export const pickByNumber = (text: string, count: number): number | null => {
  const t = normalizeText(text).replace(/^(opcao|numero|n)\s*/, "");
  if (!/^\d{1,2}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= count ? n - 1 : null;
};

// ── Mensagens interativas (limites da Meta: lista com até 10 linhas, título da linha 24, descrição 72;
// até 3 botões com título 20; corpo 1024) ───────────────────────────────────────────────────────────
export interface Option { id: string; title: string; description?: string }
export type Interactive = Record<string, unknown>;

const cut = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`);

// Texto numerado: quem não usa os botões responde com o número.
export const numberedText = (intro: string, options: Option[], outro = "") => {
  const lines = options.map((o, i) => `*${i + 1}.* ${o.title}${o.description ? ` — ${o.description}` : ""}`);
  return cut([intro, "", ...lines, ...(outro ? ["", outro] : [])].join("\n"), 1024);
};

export const listMessage = (body: string, button: string, options: Option[], sections?: { title: string; rows: Option[] }[]): Interactive => ({
  type: "list",
  body: { text: cut(body, 1024) },
  action: {
    button: cut(button, 20),
    sections: (sections ?? [{ title: "Opções", rows: options }]).slice(0, 10).map((s) => ({
      title: cut(s.title, 24),
      rows: s.rows.map((r) => ({ id: r.id.slice(0, 200), title: cut(r.title, 24), ...(r.description ? { description: cut(r.description, 72) } : {}) })),
    })),
  },
});

export const buttonsMessage = (body: string, options: Option[]): Interactive => ({
  type: "button",
  body: { text: cut(body, 1024) },
  action: { buttons: options.slice(0, 3).map((o) => ({ type: "reply", reply: { id: o.id.slice(0, 256), title: cut(o.title, 20) } })) },
});

// ── Conteúdo das telas ─────────────────────────────────────────────────────────────────────────────
export const MENU_OPTIONS: Option[] = [
  { id: "m:agendar", title: "Agendar horário" },
  { id: "m:remarcar", title: "Remarcar horário" },
  { id: "m:cancelar", title: "Cancelar horário" },
  { id: "m:falar", title: "Falar com a %NOME%" },
];

export const menuOptions = (nome: string): Option[] =>
  MENU_OPTIONS.map((o) => ({ ...o, title: o.title.replace("%NOME%", nome) }));

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const dayLabel = (date: string): string => {
  const [y, m, d] = date.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  return `${WEEKDAYS[wd]} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
};

export interface SlotPick { data: string; horario: string }

// Horários livres (já filtrados: 3 por dia, em ordem) → os primeiros `days` dias, com até `perDay` cada.
export const groupSlots = (slots: SlotPick[], days = 3, perDay = 3, afterDate = ""): { data: string; horarios: string[] }[] => {
  const out: { data: string; horarios: string[] }[] = [];
  for (const s of slots) {
    if (afterDate && s.data <= afterDate) continue;
    let g = out.find((x) => x.data === s.data);
    if (!g) {
      if (out.length >= days) break;
      g = { data: s.data, horarios: [] };
      out.push(g);
    }
    if (g.horarios.length < perDay) g.horarios.push(s.horario);
  }
  return out;
};

export const slotId = (s: SlotPick) => `h:${s.data}|${s.horario}`;
export const parseSlotId = (id: string): SlotPick | null => {
  const m = /^h:(\d{4}-\d{2}-\d{2})\|(\d{2}:\d{2})$/.exec(id);
  return m ? { data: m[1], horario: m[2] } : null;
};

export const priceLabel = (preco: unknown, exibir: unknown): string =>
  exibir !== false && typeof preco === "number" && preco > 0 ? `R$ ${preco.toFixed(2).replace(".", ",")}` : "";
