// Abrir um agendamento da tela Clientes direto na Agenda (novidade da Michele, 09/12/2026,
// chave `abrirAgendamentoClientes`). A Agenda lê `?lead=` e abre o agendamento no dia dele.

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export const agendaLeadHref = (leadId: string) => `/dashboard/slots?lead=${encodeURIComponent(leadId)}`;

/** Id do agendamento pedido no endereço, ou null se ausente/inválido. */
export function readLeadParam(search: string): string | null {
  const id = new URLSearchParams(search).get("lead");
  return id && ID_RE.test(id) ? id : null;
}
