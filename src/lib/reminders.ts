// Lembretes automáticos pelo WhatsApp (API oficial da Meta). Funções puras, testadas em scripts/test-reminders.ts.
//
// Regra única (sem configuração de horário): o lembrete sai às 11:00 do dia anterior ao atendimento.
// Quem foi confirmado depois disso (ou teve o envio da véspera recusado) recebe às 06:00 do próprio dia.
// O agendador roda só nesses dois horários (.github/workflows/lembretes-whatsapp.yml).
//
// Configuração por profissional: professionals/{id}.lembretesAuto = { ativo, servicosExcluidos }.
// Estado por agendamento: leads/{id}.lembreteAuto.<vespera|manha> = { status, at, tentativas, messageId?, erro?, entrega? }
// e leads/{id}.confirmacaoCliente = "confirmado" | "remarcar" (resposta pelos botões da mensagem).
//
// Horário: São Paulo não tem horário de verão desde 2019, então "agora" e as datas dos agendamentos
// são comparados em minutos locais (UTC−3 fixo).

// 11:00 e 06:00 (antes 12:00 e 07:00): o agendador pode atrasar até 1 hora, e assim o envio cai no horário
// combinado com a Michele (pedido do usuário em 28/12/2026).
export const REMINDER_TIMES = { vespera: "11:00", manha: "06:00" } as const;
export type ReminderKey = keyof typeof REMINDER_TIMES;
const SP_OFFSET_MIN = -180;
const MIN_LEAD_TIME_MIN = 30; // não envia se faltar menos que isso para o horário

export interface ReminderSettings {
  ativo: boolean;
  servicosExcluidos: string[]; // serviceId sem lembrete automático
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = { ativo: false, servicosExcluidos: [] };

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export const validateReminderSettings = (body: unknown): Result<ReminderSettings> => {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.servicosExcluidos !== undefined && !Array.isArray(b.servicosExcluidos)) return { ok: false, error: "Lista de serviços inválida." };
  const servicosExcluidos = Array.isArray(b.servicosExcluidos)
    ? [...new Set(b.servicosExcluidos.filter((s): s is string => typeof s === "string" && s.length > 0 && s.length <= 100))].slice(0, 200)
    : [];
  return { ok: true, data: { ativo: b.ativo === true, servicosExcluidos } };
};

// Lê a configuração gravada, tolerando documentos antigos ou incompletos (campos extras são ignorados).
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
  status: "enviando" | "enviado" | "falhou";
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
  lembreteAuto?: Partial<Record<string, ReminderAttempt>>;
}

export type ReminderDecision = { send: true; key: ReminderKey } | { send: false; reason: string };

const leadServiceIds = (l: ReminderLead) =>
  [l.serviceId, ...(l.servicos ?? []).map((s) => s.serviceId ?? s.id)].filter((x): x is string => !!x);

// Decide se um agendamento deve receber o lembrete agora (nowMs = Date.now()).
export const decideReminder = (lead: ReminderLead, settings: ReminderSettings, nowMs: number): ReminderDecision => {
  if (!settings.ativo) return { send: false, reason: "desativado" };
  if (lead.status !== "Agendado") return { send: false, reason: "status" };
  const time = lead.horarioInicio || lead.horarioEscolhido || "";
  if (!lead.dataEscolhida || !/^\d{4}-\d{2}-\d{2}$/.test(lead.dataEscolhida) || !HHMM.test(time)) return { send: false, reason: "sem-horario" };
  if (!lead.telefone || lead.telefone.replace(/\D/g, "").length < 10) return { send: false, reason: "sem-telefone" };
  if (leadServiceIds(lead).some((id) => settings.servicosExcluidos.includes(id))) return { send: false, reason: "servico-excluido" };

  const now = epochToLocalMinutes(nowMs);
  const apptDayStart = localMinutes(lead.dataEscolhida, "00:00");
  if (apptDayStart + toMin(time) - now < MIN_LEAD_TIME_MIN) return { send: false, reason: "muito-perto" };

  // Já foi lembrada à mão na véspera ou no dia: não manda o automático.
  if (lead.lembreteEnviadoAt && epochToLocalMinutes(lead.lembreteEnviadoAt) >= apptDayStart - 1440) return { send: false, reason: "enviado-manual" };
  const vespera = lead.lembreteAuto?.vespera;
  if (vespera?.status === "enviado" || vespera?.status === "enviando") return { send: false, reason: "ja-enviado" };

  let key: ReminderKey;
  if (now >= apptDayStart - 1440 + toMin(REMINDER_TIMES.vespera) && now < apptDayStart) key = "vespera";
  else if (now >= apptDayStart + toMin(REMINDER_TIMES.manha) && now < apptDayStart + toMin(REMINDER_TIMES.vespera)) key = "manha";
  else return { send: false, reason: "fora-do-horario" };

  // Cada lembrete é tentado uma vez; se o da véspera falhar, o da manhã é a nova tentativa.
  if (lead.lembreteAuto?.[key]) return { send: false, reason: "ja-tentado" };
  return { send: true, key };
};

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

// Parâmetros do modelo aprovado na Meta, na ordem {{1}}..{{4}}: nome, serviço, data, horário.
// O modelo aprovado em 15/12/2026 ficou sem o nome do estabelecimento (antes era {{5}}); mandar a mais dá
// erro 132000 da Meta. A Meta não aceita quebra de linha nem tabulação.
export const templateParams = (p: { nome: string; servico: string; data: string; horario: string; estabelecimento?: string }) => {
  const clean = (s: string, max: number) => (s || "").replace(/[\n\r\t]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, max) || "-";
  const [y, m, d] = p.data.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return [
    clean(p.nome.split(" ")[0] || p.nome, 40),
    clean(p.servico, 80),
    clean(`${weekday}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`, 30),
    clean(p.horario, 10),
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
  const entries = Object.entries(lead.lembreteAuto ?? {}).filter((e): e is [string, ReminderAttempt] => !!e[1]);
  if (entries.length === 0) return null;
  const [key, last] = entries.sort((a, b) => b[1].at - a[1].at)[0];
  const h = key === "manha" ? "na manhã do dia" : "na véspera";
  if (last.status === "enviado") {
    const extra = last.entrega === "lido" ? " e lido" : last.entrega === "entregue" ? " e entregue" : "";
    return { tone: "ok" as const, text: `Lembrete automático enviado${extra} (${h})` };
  }
  if (last.status === "falhou") return { tone: "erro" as const, text: `Lembrete automático não foi entregue (${h})` };
  return { tone: "info" as const, text: "Enviando lembrete automático..." };
};

// Resposta automática ao botão "Preciso remarcar": manda o link da página de agendamento, onde a cliente
// remarca sozinha em "Meus agendamentos". Sem página, cai no WhatsApp do profissional.
// "estabelecimento" aqui é como a profissional é chamada na conversa: só o primeiro nome ("a Michele"), pedido de 22/12/2026.
export const rescheduleReplyText = (p: { nome: string; estabelecimento: string; quando: string; pageUrl?: string; whatsapp?: string }) => {
  const ola = `Tudo bem${p.nome ? `, ${p.nome}` : ""}! Avisamos ${p.estabelecimento} que você precisa remarcar o horário de ${p.quando}.`;
  const phone = (p.whatsapp ?? "").replace(/\D/g, "");
  if (p.pageUrl) return `${ola} Para escolher um novo horário ou cancelar, acesse ${p.pageUrl} e toque em "Meus agendamentos".`;
  if (phone.length >= 10) return `${ola} Para remarcar ou cancelar, fale com ${p.estabelecimento} pelo WhatsApp: https://wa.me/${phone.startsWith("55") ? phone : `55${phone}`}`;
  return `${ola} Para remarcar ou cancelar, entre em contato com ${p.estabelecimento}.`;
};

// Como a mensagem chama a profissional: "a Michele" (primeiro nome do perfil); sem nome, o do negócio.
export const professionalCallName = (nome: unknown, nomeNegocio: unknown): string => {
  const first = typeof nome === "string" ? nome.trim().split(/\s+/)[0] : "";
  if (first) return `a ${first}`;
  return typeof nomeNegocio === "string" && nomeNegocio.trim() ? nomeNegocio.trim() : "o estabelecimento";
};

// Número que recebe o "Enviar teste": digitado na tela. Com a coexistência (mesmo número no app e na API),
// o WhatsApp do perfil é o próprio remetente, e a Meta não entrega mensagem de um número para ele mesmo.
export const readTestPhone = (body: unknown, senderPhone: string): { ok: true; phone: string } | { ok: false; error: string } => {
  const raw = (body ?? {}) as { telefone?: unknown };
  const digits = typeof raw.telefone === "string" ? raw.telefone.replace(/\D/g, "") : "";
  if (digits.length < 10 || digits.length > 13) return { ok: false, error: "Digite o celular com DDD que vai receber o teste." };
  if (samePhone(digits, senderPhone)) return { ok: false, error: "Esse é o número que envia os lembretes. Use outro celular para receber o teste." };
  return { ok: true, phone: digits };
};

// Valor de variável de ambiente sem espaços, quebras de linha e aspas em volta (colagem no Vercel).
// Sem valor útil devolve "". Correção de 21/12/2026: a verificação do webhook falhava com a senha "igual".
export const cleanSecret = (raw: unknown): string => {
  let v = typeof raw === "string" ? raw.trim() : "";
  while (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) v = v.slice(1, -1).trim();
  return v;
};

// Último "Enviar teste" (21/12/2026): a Meta aceita o envio e só depois avisa pelo webhook se entregou,
// leu ou falhou (com o motivo). Guardado em professionals/{id}.lembreteTeste e mostrado no cartão.
export interface ReminderTestStatus { para: string; em: number; status: "enviado" | "entregue" | "lido" | "falhou"; erro?: string }
export const readReminderTest = (raw: unknown): ReminderTestStatus | null => {
  const t = raw as Partial<ReminderTestStatus> | null | undefined;
  if (!t || typeof t.para !== "string" || typeof t.em !== "number") return null;
  const status = (["enviado", "entregue", "lido", "falhou"] as const).find((s) => s === t.status) ?? "enviado";
  return { para: t.para, em: t.em, status, ...(typeof t.erro === "string" && t.erro ? { erro: t.erro.slice(0, 150) } : {}) };
};
export const reminderTestLabel = (t: ReminderTestStatus): string => {
  if (t.status === "lido") return "Entregue e lido.";
  if (t.status === "entregue") return "Entregue no celular.";
  if (t.status === "falhou") return `A Meta não entregou (${t.erro || "sem motivo informado"}).`;
  return "Aceito pela Meta, aguardando a confirmação de entrega. Se não mudar em alguns minutos, a conta do WhatsApp ainda não avisa o Retoria sobre as entregas.";
};
