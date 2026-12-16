// Conferência do WhatsApp digitado na página de agendamento (novidade da Michele, 16/12/2026,
// chave `validarTelefone`). Não prova que o número existe (isso só com código enviado ao número):
// recusa o que não pode ser um número brasileiro e os padrões típicos de número inventado.
// Testado em scripts/test-phone-check.ts.

// DDDs em uso no Brasil (Anatel)
const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28,
  31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89,
  91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

const SEQ_UP = "0123456789012";
const SEQ_DOWN = "9876543210987";

export type PhoneCheck = { ok: true; digits: string } | { ok: false; error: string };

export function checkBrazilPhone(raw: string): PhoneCheck {
  let d = String(raw ?? "").replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) {
    return { ok: false, error: "Digite o WhatsApp com DDD: 2 dígitos do DDD e o número (ex.: (11) 98765-4321)." };
  }
  if (!DDDS.has(Number(d.slice(0, 2)))) {
    return { ok: false, error: `O DDD ${d.slice(0, 2)} não existe. Confira o número do WhatsApp.` };
  }
  // Celular: 11 dígitos começando com 9 depois do DDD. Fixo (WhatsApp Business): 10 dígitos começando de 2 a 5.
  if (d.length === 11 && d[2] !== "9") {
    return { ok: false, error: "Celular com 11 dígitos começa com 9 depois do DDD. Confira o número do WhatsApp." };
  }
  if (d.length === 10 && !"2345".includes(d[2])) {
    return { ok: false, error: "Esse número parece incompleto. Celular tem 9 dígitos depois do DDD, começando com 9." };
  }
  const local = d.slice(-8); // os 8 últimos dígitos
  if (/^(\d)\1{7}$/.test(local) || SEQ_UP.includes(local) || SEQ_DOWN.includes(local) || /^(\d{2})\1{3}$/.test(local)) {
    return { ok: false, error: "Esse número de WhatsApp parece inválido. Confira e digite o número verdadeiro: é por ele que o horário é confirmado." };
  }
  return { ok: true, digits: d };
}
