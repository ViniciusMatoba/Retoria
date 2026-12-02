// Outros números da mesma cliente (tela Clientes → Editar cadastro). Funções puras, testadas em
// scripts/test-phone-links.ts. O número principal é o que recebe as mensagens; agendamentos feitos por
// qualquer número vinculado ficam no cadastro do principal (lead.telefone = principal, lead.telefoneUsado = outro).

export const MAX_OUTROS_TELEFONES = 5;

const onlyDigits = (v: unknown) => (typeof v === "string" ? v.replace(/\D/g, "") : "");
export const isPhoneDigits = (d: string) => /^[0-9]{10,20}$/.test(d);

export type PhoneLinkResult = { ok: true; principal: string; outro: string } | { ok: false; error: string };

export const validatePhoneLink = (body: unknown): PhoneLinkResult => {
  const b = (body ?? {}) as Record<string, unknown>;
  const principal = onlyDigits(b.principal);
  const outro = onlyDigits(b.outro);
  if (!isPhoneDigits(principal)) return { ok: false, error: "Cliente não identificado." };
  if (!isPhoneDigits(outro)) return { ok: false, error: "O outro número deve ter entre 10 e 20 dígitos (com DDD)." };
  if (principal === outro) return { ok: false, error: "O outro número é igual ao principal." };
  return { ok: true, principal, outro };
};

// Nota da cliente depois de juntar os cadastros: mantém as duas, sem repetir.
export const mergeNotes = (principal: string, outro: string) => {
  const a = principal.trim();
  const b = outro.trim();
  if (!b || a.includes(b)) return a;
  if (!a) return b;
  return `${a}\n\n${b}`.slice(0, 2000);
};
