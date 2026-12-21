// Janela de agendamentos que a Agenda carrega (correção de 19/12/2026: a Agenda lia o histórico inteiro a
// cada abertura e ajudou a esgotar a cota diária do Firestore). Carrega a partir da grade do mês anterior;
// ao navegar para trás, a janela aumenta até cobrir o mês visto (com a semana anterior, que aparece na grade).
// Testado em scripts/test-agenda-window.ts.
import { addDaysSaoPaulo } from "@/lib/timezone";

const monthStart = (date: string) => `${date.slice(0, 7)}-01`;

// Data mais antiga que a tela do dia `refDate` pode mostrar (grade do mês começa até 6 dias antes do dia 1)
export const neededLeadsFrom = (refDate: string): string => addDaysSaoPaulo(monthStart(refDate), -7);

// Começo: cobre o mês anterior inteiro (com a grade dele)
export const initialLeadsFrom = (today: string): string => neededLeadsFrom(addDaysSaoPaulo(monthStart(today), -1));

// Só aumenta a janela, nunca diminui (voltar para o mês atual não recarrega tudo)
export const widenLeadsFrom = (current: string, refDate: string | null | undefined): string => {
  if (!refDate || !/^\d{4}-\d{2}-\d{2}$/.test(refDate)) return current;
  const needed = neededLeadsFrom(refDate);
  return needed < current ? needed : current;
};
