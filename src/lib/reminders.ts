// Lembretes automáticos pelo WhatsApp (API oficial da Meta). Funções puras, testadas em scripts/test-reminders.ts.
//
// Configuração por profissional: professionals/{id}.lembretesAuto (gravada pela rota reminder-settings).
// Estado por agendamento: leads/{id}.lembreteAuto.h<horas> = { status, at, tentativas, messageId?, erro? }
// e leads/{id}.confirmacaoCliente = "confirmado" | "remarcar" (resposta pelos botões da mensagem).
//
// Horário: São Paulo não tem horário de verão desde 2019, então "agora" e as datas dos agendamentos
// são comparados em minutos locais (UTC−3 fixo).

export const REMINDER_HOURS = [48, 24, 12, 6, 3, 2, 1] as const;
const SP_OFFSET_MIN = -180;
const MIN_LEAD_TIME_MIN = 30; // não envia se faltar menos que isso para o horário
export const MAX_ATTEMPTS = 3;
const RETRY_AFTER_MIN = 15;

export interface ReminderSettings {
  ativo: boolean;
  antecedencias: number[]; // horas antes do horário, ex.: [24, 2]
  janelaInicio: string; // HH:MM — não envia antes disso
  janelaFim: string; // HH:MM — nem depois disso
  servicosExcluidos: string[]; // serviceId sem lembrete automático
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  ativo: false,
  antecedencias: [24],
  janelaInicio: "08:00",
  janelaFim: "20:00",
  servicosExcluidos: [],
};

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export const validateReminderSettings = (body: unknown): Result<ReminderSettings> => {
  const b = (body ?? {}) as Record<string, unknown>;
  const antecedencias = Array.isArray(b.antecedencias)
    ? [...new Set(b.antecedencias.map(Number))].filter((h) => (REMINDER_HOURS as readonly number[]).includes(h)).sort((a, c) => c - a)
    : [];
  if (b.ativo === true && antecedencias.length === 0) return { ok: false, error: "Escolha quando o lembrete deve ser enviado." };
  const janelaInicio = typeof b.janelaInicio === "string" ? b.janelaInicio : "";
  const janelaFim = typeof b.janelaFim === "string" ? b.janelaFim : "";
  if (!HHMM.test(janelaInicio) || !HHMM.test(janelaFim)) return { ok: false, error: "Informe o horário de envio." };
  if (toMin(janelaFim) - toMin(janelaInicio) < 60) return { ok: false, error: "O horário de envio precisa ter pelo menos 1 hora." };
  const servicosExcluidos = Array.isArray(b.servicosExcluidos)
    ? [...new Set(b.servicosExcluidos.filter((s): s is string => typeof s === "string" && s.length > 0 && s.length <= 100))].slice(0, 200)
    : [];
  return {
    ok: true,
    data: { ativo: b.ativo === true, antecedencias: antecedencias.length ? antecedencias : [24], janelaInicio, janelaFim, servicosExcluidos },
  };
};

// Lê a configuração gravada, tolerando documentos antigos ou incompletos.
export const readReminderSettings = (raw: unknown): ReminderSettings => {
  const parsed = validateReminderSettings({ ...DEFAULT_REMINDER_SETTINGS, ...((raw ?? {}) as object) });
  return parsed.ok ? parsed.data : { ...DEFAULT_REMINDER_SETTINGS };
};

// Minutos locais de São Paulo desde 1970 para uma data YYYY-MM-DD e horário HH:MM.
export const localMinutes = (date: string, time: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 60_000 + toMin(time);
};
export const epochToLocalMinutes = (ms: number) => Math.floor(ms / 60_000) + SP_OFFSET_MIN;

export interface ReminderAttempt {
  status: "enviando" | "enviado" | "falhou" | "pulado";
  at: number; // epoch ms
  tentativas?: number;
  messageId?: string;
  erro?: string;
  entrega?: "entregue" | "lido"; // informado pela Meta no webhook
}

export interface ReminderLead {
  status?: string;
  dataEscolhida?: string;
  horarioInicio?: string;
  horarioEscolhido?: string;
  telefone?: string;
  serviceId?: string;
  servicos?: { id?: string; serviceId?: string }[];
  lembreteEnviadoAt?: number | null; // envio manual pela tela Lembretes
  lembreteAuto?: Record<string, ReminderAttempt>;
}

export type ReminderDecision =
  | { send: true; key: string; hours: number; skip: string[] }
  | { send: false; reason: string };

const leadServiceIds = (l: ReminderLead) =>
  [l.serviceId, ...(l.servicos ?? []).map((s) => s.serviceId ?? s.id)].filter((x): x is string => !!x);

// Decide se um agendamento deve receber um lembrete agora (nowMs = Date.now()).
// Envia só o lembrete mais próximo do horário entre os que já venceram; os anteriores ficam "pulados"
// (ex.: agendado 3 h antes com [24, 2] → manda apenas o de 2 h, não os dois seguidos).
export const decideReminder = (lead: ReminderLead, settings: ReminderSettings, nowMs: number): ReminderDecision => {
  if (!settings.ativo) return { send: false, reason: "desativado" };
  if (lead.status !== "Agendado") return { send: false, reason: "status" };
  const time = lead.horarioInicio || lead.horarioEscolhido || "";
  if (!lead.dataEscolhida || !/^\d{4}-\d{2}-\d{2}$/.test(lead.dataEscolhida) || !HHMM.test(time)) return { send: false, reason: "sem-horario" };
  if (!lead.telefone || lead.telefone.replace(/\D/g, "").length < 10) return { send: false, reason: "sem-telefone" };
  if (leadServiceIds(lead).some((id) => settings.servicosExcluidos.includes(id))) return { send: false, reason: "servico-excluido" };

  const now = epochToLocalMinutes(nowMs);
  const appt = localMinutes(lead.dataEscolhida, time);
  if (appt - now < MIN_LEAD_TIME_MIN) return { send: false, reason: "muito-perto" };

  const nowOfDay = ((now % 1440) + 1440) % 1440;
  if (nowOfDay < toMin(settings.janelaInicio) || nowOfDay >= toMin(settings.janelaFim)) return { send: false, reason: "fora-da-janela" };

  const manualAt = lead.lembreteEnviadoAt ? epochToLocalMinutes(lead.lembreteEnviadoAt) : null;
  const done = (key: string, dueAt: number) => {
    const a = lead.lembreteAuto?.[key];
    if (a && (a.status === "enviado" || a.status === "enviando" || a.status === "pulado")) return true;
    if (a?.status === "falhou" && ((a.tentativas ?? 1) >= MAX_ATTEMPTS || nowMs - a.at < RETRY_AFTER_MIN * 60_000)) return true;
    return manualAt !== null && manualAt >= dueAt; // já mandou à mão depois que este lembrete venceu
  };

  // Antecedências vencidas, da mais próxima do horário (menos horas) para a mais distante.
  const due = settings.antecedencias
    .map((h) => ({ h, key: `h${h}`, dueAt: appt - h * 60 }))
    .filter((x) => now >= x.dueAt)
    .sort((a, b) => a.h - b.h);
  if (due.length === 0) return { send: false, reason: "ainda-nao" };
  const [latest, ...older] = due;
  if (done(latest.key, latest.dueAt)) return { send: false, reason: "ja-enviado" };
  // Se já passou da metade do caminho até o próximo lembrete (menor), espera por ele em vez de mandar dois seguidos.
  const next = settings.antecedencias.filter((h) => h < latest.h).sort((a, b) => b - a)[0];
  if (next !== undefined && !lead.lembreteAuto?.[latest.key]) {
    const nextDue = appt - next * 60;
    if (nextDue - now < ((latest.h - next) * 60) / 2) return { send: false, reason: "aguardando-proximo" };
  }
  return { send: true, key: latest.key, hours: latest.h, skip: older.filter((x) => !lead.lembreteAuto?.[x.key]).map((x) => x.key) };
};

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

// Parâmetros do modelo aprovado na Meta, na ordem {{1}}..{{5}}:
// nome, serviço, data, horário, estabelecimento. A Meta não aceita quebra de linha nem tabulação.
export const templateParams = (p: { nome: string; servico: string; data: string; horario: string; estabelecimento: string }) => {
  const clean = (s: string, max: number) => (s || "").replace(/[\n\r\t]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, max) || "-";
  const [y, m, d] = p.data.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return [
    clean(p.nome.split(" ")[0] || p.nome, 40),
    clean(p.servico, 80),
    clean(`${weekday}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`, 30),
    clean(p.horario, 10),
    clean(p.estabelecimento, 60),
  ];
};

// Payload dos botões "Confirmar" / "Preciso remarcar": a|<professionalId>|<leadId>.
export type ReplyAction = "confirmado" | "remarcar";
export const buildReplyPayload = (action: ReplyAction, professionalId: string, leadId: string) =>
  `${action === "confirmado" ? "c" : "r"}|${professionalId}|${leadId}`;
export const parseReplyPayload = (payload: unknown): { action: ReplyAction; professionalId: string; leadId: string } | null => {
  if (typeof payload !== "string") return null;
  const m = /^([cr])\|([A-Za-z0-9_-]{1,128})\|([A-Za-z0-9_-]{1,128})$/.exec(payload);
  if (!m) return null;
  return { action: m[1] === "c" ? "confirmado" : "remarcar", professionalId: m[2], leadId: m[3] };
};

// Compara telefones ignorando formatação, DDI 55 e o nono dígito (a Meta às vezes devolve sem ele).
export const samePhone = (a: string, b: string) => {
  const norm = (s: string) => {
    let d = (s || "").replace(/\D/g, "");
    if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
    if (d.length === 11 && d[2] === "9") d = d.slice(0, 2) + d.slice(3);
    return d;
  };
  const x = norm(a);
  return x.length >= 10 && x === norm(b);
};

export const reminderStatusLabel = (lead: Pick<ReminderLead, "lembreteAuto">) => {
  const entries = Object.entries(lead.lembreteAuto ?? {}).filter(([, a]) => a.status !== "pulado");
  if (entries.length === 0) return null;
  const [key, last] = entries.sort((a, b) => b[1].at - a[1].at)[0];
  const h = key.replace("h", "");
  if (last.status === "enviado") {
    const extra = last.entrega === "lido" ? " e lido" : last.entrega === "entregue" ? " e entregue" : "";
    return { tone: "ok" as const, text: `Lembrete automático enviado${extra} (${h} h antes)` };
  }
  if (last.status === "falhou") return { tone: "erro" as const, text: `Lembrete automático não foi entregue (${h} h antes)` };
  return { tone: "info" as const, text: "Enviando lembrete automático..." };
};
