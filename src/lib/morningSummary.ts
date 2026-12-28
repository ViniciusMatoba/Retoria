// Resumo da manhã: notificação no celular da profissional com o dia de hoje (pedido do usuário para a Michele,
// 28/12/2026; sem taxas pendentes, a pedido dele). Sai junto com o envio dos lembretes das 06:00, uma vez por dia, e não sai em dia sem nada.
// Lógica pura (testada em scripts/test-morning-summary.ts); o envio fica em morningSummaryServer.ts.

export interface MorningSummaryInput {
  nome: string; // nome da profissional (usa o primeiro)
  horarios: string[]; // horários de início dos atendimentos Agendado de hoje ("HH:MM")
  novos: number; // agendamentos com situação Novo, de hoje em diante, esperando confirmação
}

export interface MorningSummaryPush {
  title: string;
  body: string;
  url: string;
}

// Só no período da manhã: o agendador pode atrasar, mas o resumo não sai depois das 11:00 (aí já não é resumo da manhã).
export const MORNING_WINDOW = { inicio: 5 * 60, fim: 11 * 60 } as const;

export const isMorningWindow = (minutesSaoPaulo: number) =>
  minutesSaoPaulo >= MORNING_WINDOW.inicio && minutesSaoPaulo < MORNING_WINDOW.fim;

// Minutos desde a meia-noite em São Paulo
export const saoPauloMinutes = (now: Date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return (h % 24) * 60 + m;
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const buildMorningSummary = (input: MorningSummaryInput): MorningSummaryPush | null => {
  const horarios = input.horarios.filter((h) => /^\d{2}:\d{2}$/.test(h)).sort();
  const total = input.horarios.length;
  if (total === 0 && input.novos <= 0) return null; // dia sem nada: não incomoda

  const primeiro = (input.nome || "").trim().split(/\s+/)[0];
  const hoje = total > 0 ? `Hoje: ${plural(total, "atendimento", "atendimentos")}` : "Hoje: nenhum atendimento";
  const title = `☀️ Bom dia${primeiro ? `, ${primeiro}` : ""}! ${hoje}`;

  const partes: string[] = [];
  if (horarios.length > 0) partes.push(`Primeiro às ${horarios[0]}`);
  if (input.novos > 0) partes.push(`${plural(input.novos, "agendamento novo", "agendamentos novos")} para confirmar`);

  // Com agendamentos novos, abre direto em Leads para confirmar; senão, a agenda do dia.
  const url = input.novos > 0 ? "/dashboard/leads" : "/dashboard/slots";
  return { title, body: partes.join(" · ") || "Bom trabalho hoje! 💕", url };
};
