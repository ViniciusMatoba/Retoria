// Novidades ligadas por conta (decisão do usuário em 25/11/2026, ver docs/ARCHITECTURE_DECISIONS.md ADR 5).
//
// Michele e Natália usam o mesmo sistema. Toda novidade de aparência ou de funcionamento feita para uma
// conta NÃO pode aparecer na outra sem autorização do usuário. Por isso cada novidade nova entra aqui com
// a lista de contas onde está ligada. Correções de erro e de segurança valem para todas (não entram aqui).
//
// Chave: uid da conta dona (professionals/{uid}); membros de equipe usam o uid do dono.

export type AccountFeature =
  | "servicosAdicionais" // serviços adicionais com janela na página pública (feito para a Natália, 25/11/2026)
  | "visualApp" // página pública com cara de app: etapas numeradas, títulos grandes, tela de confirmação (Michele, 26/11/2026; Natália autorizada em 28/11/2026)
  | "fotoArte" // aviso "Arte Manual" e foto da arte enviada como link no WhatsApp (Natália, 28/11/2026)
  | "quantidadePorServico" // serviço cobrado por quantidade, ex.: R$ 15 por unha (Natália, 28/11/2026)
  | "telefonesVinculados" // outros números da mesma cliente num cadastro só (Michele, 02/12/2026)
  | "ocultarCanceladosAgenda" // agendamentos cancelados não aparecem na agenda (Michele, 03/12/2026)
  | "salvarNaAgenda" // botão "Salvar na agenda do celular" depois de agendar (Michele, 08/12/2026)
  | "lembretesAutomaticos" // lembrete automático pelo WhatsApp (API oficial da Meta) (Michele, 14/12/2026)
  | "enviarLembretesAgora" // no cartão Lembretes, botão que envia na hora os lembretes que estão no horário (Michele, 21/12/2026)
  | "whatsappAoAgendar" // em Leads, mudar para Agendado já abre o WhatsApp com a mensagem de confirmação (Michele, 22/12/2026)
  | "resumoManha" // notificação às 6h com os atendimentos do dia e os agendamentos novos para confirmar (Michele, 28/12/2026)
  | "roboAgendamento" // robô de agendamento pelo WhatsApp: agendar, remarcar, cancelar, falar com a profissional (Michele, 27/12/2026)
  | "excluirCliente" // botão "Excluir cliente" em Clientes: apaga cadastro e agendamentos (Michele, 16/12/2026)
  | "validarTelefone" // página pública confere o WhatsApp digitado (DDD, 9, número inventado) (Michele, 16/12/2026)
  | "atenderTodos" // na agenda do dia, botão que marca todos como Atendido de uma vez (Michele, 14/12/2026)
  | "abrirAgendamentoClientes"; // em Clientes, tocar no histórico abre o agendamento na Agenda (Michele, 09/12/2026)

export const ACCOUNTS = {
  natalia: "BwnqYAIn5PPqmWAG7DIVcLTQGC63", // Natália Coelho Unhas (/p/natalia-coelho-unhas)
  michele: "TnZSdmKN76dhUZ7Ng0To4R2CtXa2", // Michele Moraes Sobrancelhas (/p/michele-moraes-sobrancelhas)
} as const;

const ENABLED: Record<AccountFeature, string[]> = {
  servicosAdicionais: [ACCOUNTS.natalia],
  visualApp: [ACCOUNTS.michele, ACCOUNTS.natalia],
  fotoArte: [ACCOUNTS.natalia],
  quantidadePorServico: [ACCOUNTS.natalia],
  telefonesVinculados: [ACCOUNTS.michele],
  ocultarCanceladosAgenda: [ACCOUNTS.michele],
  salvarNaAgenda: [ACCOUNTS.michele],
  abrirAgendamentoClientes: [ACCOUNTS.michele],
  atenderTodos: [ACCOUNTS.michele],
  lembretesAutomaticos: [ACCOUNTS.michele],
  enviarLembretesAgora: [ACCOUNTS.michele],
  whatsappAoAgendar: [ACCOUNTS.michele],
  roboAgendamento: [ACCOUNTS.michele],
  resumoManha: [ACCOUNTS.michele],
  excluirCliente: [ACCOUNTS.michele],
  validarTelefone: [ACCOUNTS.michele],
};

// Contas com a novidade ligada (ex.: dona do número do WhatsApp do robô).
export const accountsWith = (feature: AccountFeature): string[] => [...ENABLED[feature]];

export const hasFeature = (ownerId: string | null | undefined, feature: AccountFeature): boolean =>
  !!ownerId && ENABLED[feature].includes(ownerId);
