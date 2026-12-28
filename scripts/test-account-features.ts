import { ACCOUNTS, hasFeature } from "../src/lib/accountFeatures";

let passed = 0;
let failed = 0;
const assert = (label: string, ok: boolean) => { if (ok) { console.log(`  ✓ ${label}`); passed++; } else { console.error(`  ✗ ${label}`); failed++; } };

console.log("=== INICIANDO TESTES DE NOVIDADES POR CONTA ===");
assert("serviços adicionais ligados na Natália", hasFeature(ACCOUNTS.natalia, "servicosAdicionais"));
assert("serviços adicionais desligados em outra conta (Michele)", !hasFeature("outra-conta-qualquer", "servicosAdicionais"));
assert("visual app ligado na Michele", hasFeature(ACCOUNTS.michele, "visualApp"));
assert("visual app ligado na Natália (autorizado em 28/11/2026)", hasFeature(ACCOUNTS.natalia, "visualApp"));
assert("visual app desligado em conta sem autorização", !hasFeature("outra-conta-qualquer", "visualApp"));
assert("foto da arte e quantidade só na Natália", hasFeature(ACCOUNTS.natalia, "fotoArte") && hasFeature(ACCOUNTS.natalia, "quantidadePorServico")
  && !hasFeature(ACCOUNTS.michele, "fotoArte") && !hasFeature(ACCOUNTS.michele, "quantidadePorServico"));
assert("serviços adicionais desligados na Michele", !hasFeature(ACCOUNTS.michele, "servicosAdicionais"));
assert("salvar na agenda só na Michele", hasFeature(ACCOUNTS.michele, "salvarNaAgenda") && !hasFeature(ACCOUNTS.natalia, "salvarNaAgenda"));
assert("abrir agendamento pelos clientes só na Michele", hasFeature(ACCOUNTS.michele, "abrirAgendamentoClientes") && !hasFeature(ACCOUNTS.natalia, "abrirAgendamentoClientes"));
assert("atender todos só na Michele", hasFeature(ACCOUNTS.michele, "atenderTodos") && !hasFeature(ACCOUNTS.natalia, "atenderTodos"));
assert("lembretes automáticos só na Michele", hasFeature(ACCOUNTS.michele, "lembretesAutomaticos") && !hasFeature(ACCOUNTS.natalia, "lembretesAutomaticos"));
assert("enviar lembretes agora só na Michele", hasFeature(ACCOUNTS.michele, "enviarLembretesAgora") && !hasFeature(ACCOUNTS.natalia, "enviarLembretesAgora"));
assert("WhatsApp ao agendar só na Michele", hasFeature(ACCOUNTS.michele, "whatsappAoAgendar") && !hasFeature(ACCOUNTS.natalia, "whatsappAoAgendar"));
assert("resumo da manhã só na Michele", hasFeature(ACCOUNTS.michele, "resumoManha") && !hasFeature(ACCOUNTS.natalia, "resumoManha"));
assert("robô de agendamento só na Michele", hasFeature(ACCOUNTS.michele, "roboAgendamento") && !hasFeature(ACCOUNTS.natalia, "roboAgendamento"));
assert("excluir cliente e conferir WhatsApp só na Michele", hasFeature(ACCOUNTS.michele, "excluirCliente") && hasFeature(ACCOUNTS.michele, "validarTelefone") && !hasFeature(ACCOUNTS.natalia, "excluirCliente") && !hasFeature(ACCOUNTS.natalia, "validarTelefone"));
assert("sem conta: desligado", !hasFeature(undefined, "servicosAdicionais") && !hasFeature("", "servicosAdicionais"));
console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
if (failed > 0) process.exit(1);
