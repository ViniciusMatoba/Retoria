import {
  buildReplyPayload,
  decideReminder,
  parseReplyPayload,
  readReminderSettings,
  samePhone,
  templateParams,
  validateReminderSettings,
  type ReminderLead,
  type ReminderSettings,
} from "../src/lib/reminders";

let passed = 0;
let failed = 0;

function assert(label: string, condition: boolean, message?: string) {
  if (condition) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ ${label}`);
    if (message) console.error(`    Erro: ${message}`);
    failed++;
  }
}

// Horário de Brasília (UTC−3) → epoch ms
const sp = (date: string, time: string) => Date.parse(`${date}T${time}:00-03:00`);

const settings: ReminderSettings = { ativo: true, antecedencias: [24, 2], janelaInicio: "08:00", janelaFim: "20:00", servicosExcluidos: [] };
const lead = (extra: Partial<ReminderLead> = {}): ReminderLead => ({
  status: "Agendado",
  dataEscolhida: "2026-11-12",
  horarioInicio: "14:00",
  telefone: "(11) 98765-4321",
  serviceId: "s1",
  ...extra,
});

function main() {
  console.log("=== INICIANDO TESTES DE LEMBRETES AUTOMÁTICOS ===");

  // 1. Configuração
  const v = validateReminderSettings({ ativo: true, antecedencias: [2, 24, 24, 5, "12"], janelaInicio: "07:30", janelaFim: "21:00" });
  assert("antecedências válidas, sem repetição e da maior para a menor", v.ok && JSON.stringify(v.data.antecedencias) === "[24,12,2]", JSON.stringify(v));
  assert("ativo sem antecedência é recusado", !validateReminderSettings({ ativo: true, antecedencias: [], janelaInicio: "08:00", janelaFim: "20:00" }).ok);
  assert("horário inválido é recusado", !validateReminderSettings({ ativo: false, antecedencias: [24], janelaInicio: "8h", janelaFim: "20:00" }).ok);
  assert("janela menor que 1 hora é recusada", !validateReminderSettings({ ativo: false, antecedencias: [24], janelaInicio: "10:00", janelaFim: "10:30" }).ok);
  const def = readReminderSettings(undefined);
  assert("sem configuração: desativado, 24 h, 08:00–20:00", !def.ativo && def.antecedencias[0] === 24 && def.janelaInicio === "08:00");
  assert("configuração antiga com campo estranho é lida", readReminderSettings({ ativo: true, antecedencias: [3], lixo: 1 }).antecedencias[0] === 3);

  // 2. Quando enviar
  const d1 = decideReminder(lead(), settings, sp("2026-11-11", "14:05"));
  assert("24 h antes: envia o de 24 h", d1.send && d1.key === "h24", JSON.stringify(d1));
  assert("antes de vencer: não envia", !decideReminder(lead(), settings, sp("2026-11-11", "13:55")).send);
  const d2 = decideReminder(lead({ lembreteAuto: { h24: { status: "enviado", at: sp("2026-11-11", "14:05") } } }), settings, sp("2026-11-12", "12:00"));
  assert("2 h antes, já com o de 24 h: envia o de 2 h", d2.send && d2.key === "h2", JSON.stringify(d2));
  const d3 = decideReminder(lead({ lembreteAuto: { h24: { status: "enviado", at: 1 }, h2: { status: "enviado", at: 2 } } }), settings, sp("2026-11-12", "12:30"));
  assert("os dois já enviados: não envia de novo", !d3.send);
  const d4 = decideReminder(lead(), settings, sp("2026-11-12", "12:30"));
  assert("agendado em cima da hora: manda só o mais próximo e pula o de 24 h", d4.send && d4.key === "h2" && d4.skip.includes("h24"), JSON.stringify(d4));
  assert("confirmado 2h30 antes: não manda o de 24 h, espera o de 2 h", !decideReminder(lead(), settings, sp("2026-11-12", "11:30")).send);
  const d5 = decideReminder(lead(), settings, sp("2026-11-11", "18:00"));
  assert("confirmado 20 h antes: manda o de 24 h atrasado", d5.send && d5.key === "h24", JSON.stringify(d5));
  assert("menos de 30 min para o horário: não envia", !decideReminder(lead(), settings, sp("2026-11-12", "13:40")).send);
  assert("horário já passou: não envia", !decideReminder(lead(), settings, sp("2026-11-12", "15:00")).send);

  // Janela de envio
  const early = lead({ dataEscolhida: "2026-11-12", horarioInicio: "07:00" });
  assert("24 h antes cai às 07:00, fora da janela: espera", !decideReminder(early, settings, sp("2026-11-11", "07:10")).send);
  const late = decideReminder(early, settings, sp("2026-11-11", "08:00"));
  assert("às 08:00 (início da janela) envia o de 24 h", late.send && late.key === "h24", JSON.stringify(late));
  assert("depois do fim da janela não envia", !decideReminder(lead({ horarioInicio: "21:30" }), settings, sp("2026-11-11", "21:30")).send);

  // Situações que não recebem lembrete
  assert("status diferente de Agendado: não envia", !decideReminder(lead({ status: "Novo" }), settings, sp("2026-11-11", "15:00")).send);
  assert("desativado: não envia", !decideReminder(lead(), { ...settings, ativo: false }, sp("2026-11-11", "15:00")).send);
  assert("serviço excluído: não envia", !decideReminder(lead({ servicos: [{ id: "s9" }] }), { ...settings, servicosExcluidos: ["s9"] }, sp("2026-11-11", "15:00")).send);
  assert("sem telefone: não envia", !decideReminder(lead({ telefone: "" }), settings, sp("2026-11-11", "15:00")).send);
  assert("já enviado à mão depois de vencer: não envia", !decideReminder(lead({ lembreteEnviadoAt: sp("2026-11-11", "14:30") }), settings, sp("2026-11-11", "15:00")).send);
  assert("enviado à mão antes de vencer: envia o automático", decideReminder(lead({ lembreteEnviadoAt: sp("2026-11-10", "10:00") }), settings, sp("2026-11-11", "15:00")).send);

  // Falhas e novas tentativas
  const fail = (tentativas: number, minAgo: number) =>
    decideReminder(lead({ lembreteAuto: { h24: { status: "falhou", at: sp("2026-11-11", "15:00") - minAgo * 60_000, tentativas } } }), settings, sp("2026-11-11", "15:00"));
  assert("falhou há 20 min (1ª tentativa): tenta de novo", fail(1, 20).send);
  assert("falhou há 5 min: espera", !fail(1, 5).send);
  assert("falhou 3 vezes: desiste", !fail(3, 60).send);
  assert("em envio por outra execução: não duplica", !decideReminder(lead({ lembreteAuto: { h24: { status: "enviando", at: 1 } } }), settings, sp("2026-11-11", "15:00")).send);

  // 3. Mensagem e respostas
  const params = templateParams({ nome: "Maria  da Silva", servico: "Design\nde sobrancelha", data: "2026-11-12", horario: "14:00", estabelecimento: "Studio Bela" });
  assert("parâmetros: primeiro nome, sem quebra de linha, data com dia da semana", JSON.stringify(params) === JSON.stringify(["Maria", "Design de sobrancelha", "quinta, 12/11", "14:00", "Studio Bela"]), JSON.stringify(params));
  assert("parâmetro vazio vira '-'", templateParams({ nome: "", servico: "", data: "2026-11-12", horario: "14:00", estabelecimento: "" })[4] === "-");
  const p = parseReplyPayload(buildReplyPayload("remarcar", "prof_1", "leadA"));
  assert("resposta 'remarcar' ida e volta", p?.action === "remarcar" && p.professionalId === "prof_1" && p.leadId === "leadA");
  assert("resposta forjada é recusada", parseReplyPayload("c|a/b|c") === null && parseReplyPayload("x|a|b") === null && parseReplyPayload(5) === null);
  assert("telefone igual com e sem 55 e nono dígito", samePhone("5511987654321", "(11) 98765-4321") && samePhone("551187654321", "11987654321"));
  assert("telefones diferentes", !samePhone("5511987654321", "11987654322") && !samePhone("", ""));

  console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
  if (failed > 0) process.exit(1);
}

main();
