import {
  buildReplyPayload,
  readReminderTest,
  reminderTestLabel,
  cleanSecret,
  decideReminder,
  parseReplyPayload,
  readReminderSettings,
  readTestPhone,
  professionalCallName,
  rescheduleReplyText,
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

const settings: ReminderSettings = { ativo: true, servicosExcluidos: [] };
const lead = (extra: Partial<ReminderLead> = {}): ReminderLead => ({
  status: "Agendado",
  dataEscolhida: "2026-11-12",
  horarioInicio: "14:00",
  telefone: "(11) 98765-4321",
  serviceId: "s1",
  ...extra,
});
const sent = (key: string, status: "enviado" | "falhou" | "enviando" = "enviado") => ({ lembreteAuto: { [key]: { status, at: 1 } } });
const key = (d: ReturnType<typeof decideReminder>) => (d.send ? d.key : `não (${d.reason})`);

function main() {
  console.log("=== INICIANDO TESTES DE LEMBRETES AUTOMÁTICOS ===");

  // 1. Configuração
  const v = validateReminderSettings({ ativo: true, servicosExcluidos: ["s1", "s1", "", 5, "s2"] });
  assert("configuração válida; serviços sem repetição nem vazios", v.ok && v.data.ativo && JSON.stringify(v.data.servicosExcluidos) === '["s1","s2"]', JSON.stringify(v));
  assert("lista de serviços inválida é recusada", !validateReminderSettings({ ativo: true, servicosExcluidos: "s1" }).ok);
  const def = readReminderSettings(undefined);
  assert("sem configuração: desligado", !def.ativo && def.servicosExcluidos.length === 0);
  assert("configuração antiga (antecedências/janela) é lida sem erro", readReminderSettings({ ativo: true, antecedencias: [24], janelaInicio: "08:00" }).ativo === true);

  // 2. Véspera às 12:00
  assert("véspera 12:00: envia o da véspera", key(decideReminder(lead(), settings, sp("2026-11-11", "12:00"))) === "vespera");
  assert("véspera 12:20 (agendador atrasado): envia o da véspera", key(decideReminder(lead(), settings, sp("2026-11-11", "12:20"))) === "vespera");
  assert("véspera 07:00: ainda não", !decideReminder(lead(), settings, sp("2026-11-11", "07:00")).send);
  assert("dois dias antes 12:00: ainda não", !decideReminder(lead(), settings, sp("2026-11-10", "12:00")).send);
  assert("véspera já enviada: não repete", !decideReminder(lead(sent("vespera")), settings, sp("2026-11-11", "12:05")).send);
  assert("véspera em envio por outra execução: não duplica", !decideReminder(lead(sent("vespera", "enviando")), settings, sp("2026-11-11", "12:05")).send);

  // 3. Manhã às 07:00
  assert("dia do atendimento 07:00 sem lembrete da véspera (confirmado depois): envia o da manhã", key(decideReminder(lead(), settings, sp("2026-11-12", "07:00"))) === "manha");
  assert("dia do atendimento 07:00 com véspera enviada: não envia", !decideReminder(lead(sent("vespera")), settings, sp("2026-11-12", "07:00")).send);
  assert("véspera falhou: manhã é a nova tentativa", key(decideReminder(lead(sent("vespera", "falhou")), settings, sp("2026-11-12", "07:00"))) === "manha");
  assert("manhã já tentada: não repete", !decideReminder(lead(sent("manha", "falhou")), settings, sp("2026-11-12", "07:30")).send);
  assert("dia do atendimento 12:00: não envia (só véspera e manhã)", !decideReminder(lead(), settings, sp("2026-11-12", "12:00")).send);
  assert("atendimento às 07:15: manhã fica perto demais", !decideReminder(lead({ horarioInicio: "07:15" }), settings, sp("2026-11-12", "07:00")).send);
  assert("atendimento às 08:00: envia às 07:00", key(decideReminder(lead({ horarioInicio: "08:00" }), settings, sp("2026-11-12", "07:00"))) === "manha");

  // Situações que não recebem lembrete
  assert("status diferente de Agendado: não envia", !decideReminder(lead({ status: "Novo" }), settings, sp("2026-11-11", "12:00")).send);
  assert("desligado: não envia", !decideReminder(lead(), { ...settings, ativo: false }, sp("2026-11-11", "12:00")).send);
  assert("serviço excluído: não envia", !decideReminder(lead({ servicos: [{ id: "s9" }] }), { ...settings, servicosExcluidos: ["s9"] }, sp("2026-11-11", "12:00")).send);
  assert("sem telefone: não envia", !decideReminder(lead({ telefone: "" }), settings, sp("2026-11-11", "12:00")).send);
  assert("lembrete manual enviado na véspera: não envia", !decideReminder(lead({ lembreteEnviadoAt: sp("2026-11-11", "09:00") }), settings, sp("2026-11-11", "12:00")).send);
  assert("lembrete manual de dias antes: envia o automático", decideReminder(lead({ lembreteEnviadoAt: sp("2026-11-09", "10:00") }), settings, sp("2026-11-11", "12:00")).send);

  // 3. Mensagem e respostas
  const params = templateParams({ nome: "Maria  da Silva", servico: "Design\nde sobrancelha", data: "2026-11-12", horario: "14:00", estabelecimento: "Studio Bela" });
  assert("parâmetros: primeiro nome, sem quebra de linha, data com dia da semana", JSON.stringify(params) === JSON.stringify(["Maria", "Design de sobrancelha", "quinta, 12/11", "14:00"]), JSON.stringify(params));
  assert("parâmetro vazio vira '-'", templateParams({ nome: "", servico: "", data: "2026-11-12", horario: "" })[3] === "-");
  assert("modelo aprovado tem 4 informações", templateParams({ nome: "Ana", servico: "S", data: "2026-11-12", horario: "14:00", estabelecimento: "X" }).length === 4);
  const p = parseReplyPayload(buildReplyPayload("remarcar", "prof_1", "leadA"));
  assert("resposta 'remarcar' ida e volta", p?.action === "remarcar" && p.professionalId === "prof_1" && p.leadId === "leadA");
  assert("resposta forjada é recusada", parseReplyPayload("c|a/b|c") === null && parseReplyPayload("x|a|b") === null && parseReplyPayload(5) === null);
  assert("telefone igual com e sem 55 e nono dígito", samePhone("5511987654321", "(11) 98765-4321") && samePhone("551187654321", "11987654321"));
  assert("telefones diferentes", !samePhone("5511987654321", "11987654322") && !samePhone("", ""));

  // Número do teste (coexistência: o número do negócio é o remetente)
  const tp = readTestPhone({ telefone: "(11) 98888-7777" }, "11999990000");
  assert("teste: aceita outro celular", tp.ok && tp.phone === "11988887777");
  assert("teste: recusa o próprio número que envia", !readTestPhone({ telefone: "5511999990000" }, "(11) 99999-0000").ok);
  assert("teste: recusa vazio ou curto", !readTestPhone({}, "11999990000").ok && !readTestPhone({ telefone: "1199" }, "").ok && !readTestPhone(null, "").ok);

  // Resposta ao "Preciso remarcar"
  const base = { nome: "Maria", estabelecimento: "Michele Moraes Sobrancelhas", quando: "18/12/2026 às 14:00" };
  const comLink = rescheduleReplyText({ ...base, pageUrl: "https://retoria.vercel.app/p/michele-moraes-sobrancelhas", whatsapp: "11999998888" });
  assert("remarcar: manda o link da página (e não o WhatsApp)", comLink === "Tudo bem, Maria! Avisamos Michele Moraes Sobrancelhas que você precisa remarcar o horário de 18/12/2026 às 14:00. Para escolher um novo horário ou cancelar, acesse https://retoria.vercel.app/p/michele-moraes-sobrancelhas e toque em \"Meus agendamentos\".", comLink);
  assert("remarcar sem página: WhatsApp do profissional com 55", rescheduleReplyText({ ...base, whatsapp: "(11) 99999-8888" }).endsWith("pelo WhatsApp: https://wa.me/5511999998888"));
  assert("remarcar sem página e sem WhatsApp", rescheduleReplyText({ ...base, nome: "" }).startsWith("Tudo bem! Avisamos") && rescheduleReplyText(base).endsWith("entre em contato com Michele Moraes Sobrancelhas."));

  // Senha colada no Vercel com espaço, quebra de linha ou aspas
  assert("senha: tira espaços e quebra de linha", cleanSecret("  abc123\n") === "abc123");
  assert("senha: tira aspas em volta", cleanSecret('"abc123"') === "abc123" && cleanSecret("'abc123'") === "abc123" && cleanSecret(' " abc123 " ') === "abc123");
  assert("senha: aspas no meio ficam", cleanSecret('ab"c') === 'ab"c');
  assert("senha: vazia ou ausente vira vazio", cleanSecret(undefined) === "" && cleanSecret("   ") === "" && cleanSecret('""') === "");

  // Situação do último teste
  assert("teste: lê o salvo", JSON.stringify(readReminderTest({ para: "11974079187", em: 1, status: "entregue" })) === JSON.stringify({ para: "11974079187", em: 1, status: "entregue" }));
  assert("teste: inválido vira null", readReminderTest(null) === null && readReminderTest({ para: 1 }) === null);
  assert("teste: status desconhecido vira enviado", readReminderTest({ para: "1", em: 1, status: "x" })?.status === "enviado");
  assert("teste: falha mostra o motivo", reminderTestLabel({ para: "1", em: 1, status: "falhou", erro: "131042: Business eligibility payment issue" }).includes("131042"));
  assert("teste: lido", reminderTestLabel({ para: "1", em: 1, status: "lido" }) === "Entregue e lido.");

  // Como a resposta chama a profissional (22/12/2026)
  assert("chama pelo primeiro nome", professionalCallName("Michele Moraes Alves", "Michele Moraes Sobrancelhas") === "a Michele");
  assert("sem nome usa o do negócio", professionalCallName("", "Studio X") === "Studio X" && professionalCallName(undefined, undefined) === "o estabelecimento");
  assert("remarcar fala em cancelar", rescheduleReplyText({ nome: "Ana", estabelecimento: "a Michele", quando: "x", pageUrl: "u" }).includes("ou cancelar") && rescheduleReplyText({ nome: "Ana", estabelecimento: "a Michele", quando: "x" }).includes("remarcar ou cancelar"));

  console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
  if (failed > 0) process.exit(1);
}

main();
