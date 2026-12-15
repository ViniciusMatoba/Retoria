// "Atender todos" (novidade da Michele, 14/12/2026, chave `atenderTodos`): marca de uma vez como
// Atendido os agendamentos do dia cujo horário já começou. Testado em scripts/test-attend-all.ts.

import { hasStarted, type StatusLead } from "./leadStatus";

// Só o que ainda está em aberto: Cancelado, Perdido, Não compareceu, Troca de serviço e Atendido não mudam.
const OPEN_STATUSES = ["Novo", "Em contato", "Agendado"];

export interface AttendLead extends StatusLead { id: string; nome?: string }

const startOf = (l: StatusLead) => l.horarioInicio || l.horarioEscolhido || "";

/** Agendamentos em aberto do dia: os que já começaram (entram) e quantos ainda vão acontecer (ficam de fora). */
export function splitAttendable<T extends AttendLead>(leads: T[], dateStr: string, nowMs: number): { ready: T[]; upcoming: number } {
  const open = leads.filter((l) => l.dataEscolhida === dateStr && OPEN_STATUSES.includes(l.status ?? ""));
  const ready = open.filter((l) => hasStarted(l, nowMs)).sort((a, b) => startOf(a).localeCompare(startOf(b)));
  return { ready, upcoming: open.length - ready.length };
}

/** Texto da confirmação, com o nome e o horário de cada cliente. */
export function attendAllDescription(ready: AttendLead[], upcoming: number, dateLabel: string): string {
  const nomes = ready.map((l) => `${startOf(l)} ${l.nome || "Sem nome"}`).join(", ");
  const resto =
    upcoming === 0 ? "" :
    upcoming === 1 ? " 1 agendamento que ainda não começou fica como está." :
    ` ${upcoming} agendamentos que ainda não começaram ficam como estão.`;
  return `Marcar como Atendido ${ready.length === 1 ? "o agendamento" : `os ${ready.length} agendamentos`} de ${dateLabel}? ${nomes}.${resto} Se alguém faltou, volte e mude essa cliente antes.`;
}

/** Envia em lotes pequenos; uma falha não interrompe as outras. Devolve quem deu certo e quem falhou. */
export async function runAttendAll<T extends AttendLead>(ready: T[], send: (lead: T) => Promise<void>, batchSize = 4): Promise<{ done: T[]; failed: T[] }> {
  const done: T[] = [];
  const failed: T[] = [];
  for (let i = 0; i < ready.length; i += batchSize) {
    const chunk = ready.slice(i, i + batchSize);
    const results = await Promise.allSettled(chunk.map((l) => send(l)));
    results.forEach((r, j) => (r.status === "fulfilled" ? done : failed).push(chunk[j]));
  }
  return { done, failed };
}
