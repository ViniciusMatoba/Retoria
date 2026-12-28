import {
  botAnswers,
  buttonsMessage,
  dayLabel,
  detectIntent,
  groupSlots,
  listMessage,
  menuOptions,
  numberedText,
  parseSlotId,
  phoneFromWa,
  pickByNumber,
  priceLabel,
  readBotSettings,
  slotId,
  validateBotSettings,
} from "../src/lib/waBot";

let passed = 0;
let failed = 0;
function assert(label: string, condition: boolean, message?: string) {
  if (condition) { console.log(`  ✓ ${label}`); passed++; }
  else { console.error(`  ✗ ${label}`); if (message) console.error(`    Erro: ${message}`); failed++; }
}

console.log("\n=== Robô de agendamento pelo WhatsApp ===");

// Quando o robô entra
assert("oi chama o menu", detectIntent("Oi") === "menu" && detectIntent("oii, tudo bem?") === "menu");
assert("bom dia chama o menu", detectIntent("Bom dia!") === "menu" && detectIntent("boa noite Michele") === "menu");
assert("Mi e Michele chamam o menu", ["Mi", "Mii", "Miii", "Michele", "Michele, bom dia!", "mi tudo bem?"].every((x) => detectIntent(x) === "menu"));
assert("letras repetidas", ["oiii", "Oiiiii", "bom diaaa", "boa tardee", "boa noiteee", "olaaa"].every((x) => detectIntent(x) === "menu"));
assert("palavras parecidas não chamam", detectIntent("minha sobrancelha ficou ótima") === null && detectIntent("mil vezes obrigada") === null && detectIntent("oitenta") === null);
assert("olá com acento", detectIntent("Olá 😊") === "menu");
assert("agendar", detectIntent("Quero agendar") === "agendar" && detectIntent("tem horário amanhã?") === "agendar" && detectIntent("queria marcar sobrancelha") === "agendar");
assert("opções e recomeçar voltam ao início", ["opções", "Opcoes", "recomeçar", "Recomecar", "menu", "voltar"].every((x) => detectIntent(x) === "menu"));
assert("pergunta de preço mostra os serviços", detectIntent("Qual o valor da henna?") === "agendar" && detectIntent("quanto custa o design") === "agendar" && detectIntent("tem tabela de preços?") === "agendar");
assert("remarcar antes de agendar", detectIntent("preciso remarcar meu horário") === "remarcar");
assert("cancelar e desmarcar", detectIntent("quero cancelar") === "cancelar" && detectIntent("preciso desmarcar") === "cancelar");
assert("menu e sair", detectIntent("menu") === "menu" && detectIntent("Sair") === "sair");
assert("conversa comum não chama", detectIntent("A henna dura quanto tempo?") === null && detectIntent("obrigada!") === null && detectIntent("") === null);
assert("oi numa mensagem longa não chama", detectIntent("Oi Michele, queria saber se a cor da henna fica muito escura no primeiro dia de aplicação") === null);
assert("palavra dentro de outra não chama", detectIntent("oitenta reais?") === null);

// Respostas por número
assert("número simples", pickByNumber("2", 4) === 1 && pickByNumber("opção 3", 4) === 2);
assert("número fora da lista", pickByNumber("5", 4) === null && pickByNumber("0", 4) === null && pickByNumber("dois", 4) === null);

// Telefone
assert("tira o 55", phoneFromWa("5511974079187") === "11974079187");
assert("recoloca o 9 de celular antigo", phoneFromWa("551174079187") === "11974079187");
assert("fixo continua sem 9", phoneFromWa("551133334444") === "1133334444");

// Configuração e modo de teste
const teste = readBotSettings({ ativo: true, somenteTeste: true, telefoneTeste: "(11) 97407-9187" });
assert("lê o celular de teste", teste.telefoneTeste === "11974079187");
assert("teste: só o celular de teste", botAnswers(teste, "11974079187") && !botAnswers(teste, "11999998888"));
assert("todas: qualquer cliente", botAnswers({ ...teste, somenteTeste: false }, "11999998888"));
assert("desligado: ninguém", !botAnswers({ ...teste, ativo: false }, "11974079187"));
assert("padrão é desligado e em teste", !readBotSettings(undefined).ativo && readBotSettings(undefined).somenteTeste);
assert("teste sem celular é recusado", !validateBotSettings({ ativo: true, somenteTeste: true, telefoneTeste: "" }).ok);
const v = validateBotSettings({ ativo: true, somenteTeste: true, telefoneTeste: "5511974079187" });
assert("teste com 55 é aceito sem o 55", v.ok && v.data.telefoneTeste === "11974079187");

// Horários: 3 dias × 3 horários
const slots = [
  { data: "2026-12-29", horario: "09:00" }, { data: "2026-12-29", horario: "10:00" }, { data: "2026-12-29", horario: "11:00" },
  { data: "2026-12-30", horario: "14:00" },
  { data: "2026-12-31", horario: "09:00" }, { data: "2026-12-31", horario: "09:30" },
  { data: "2027-01-02", horario: "08:00" },
];
const g = groupSlots(slots, 3, 3);
assert("3 dias", g.length === 3 && g[0].data === "2026-12-29" && g[2].data === "2026-12-31");
assert("até 3 por dia", g[0].horarios.length === 3 && g[1].horarios.length === 1);
assert("outros dias depois do último mostrado", groupSlots(slots, 10, 3, "2026-12-31").map((x) => x.data).join() === "2027-01-02");
assert("id do horário ida e volta", JSON.stringify(parseSlotId(slotId({ data: "2026-12-29", horario: "09:00" }))) === JSON.stringify({ data: "2026-12-29", horario: "09:00" }));
assert("id inválido", parseSlotId("h:29/12|9h") === null);
assert("nome do dia", dayLabel("2026-12-29") === "Ter 29/12" && dayLabel("2027-01-03") === "Dom 03/01");

// Mensagens dentro dos limites da Meta
const opts = menuOptions("Michele");
assert("menu com 4 opções e o nome", opts.length === 4 && opts[3].title === "Falar com a Michele");
const longo = listMessage("x".repeat(2000), "Ver serviços com nome longo", [{ id: "s:1", title: "Combo Design natural (sem henna) + Epilação Egípcia buço", description: "d".repeat(100) }]);
const action = longo.action as { button: string; sections: { rows: { title: string; description: string }[] }[] };
assert("lista corta textos longos", (longo.body as { text: string }).text.length <= 1024 && action.button.length <= 20 && action.sections[0].rows[0].title.length <= 24 && action.sections[0].rows[0].description.length <= 72);
const bt = buttonsMessage("ok", [{ id: "1", title: "a" }, { id: "2", title: "b" }, { id: "3", title: "c" }, { id: "4", title: "d" }]);
assert("no máximo 3 botões", (bt.action as { buttons: unknown[] }).buttons.length === 3);
assert("texto numerado", numberedText("Escolha:", [{ id: "a", title: "Design" }, { id: "b", title: "Henna", description: "R$ 50,00" }]).includes("*2.* Henna — R$ 50,00"));
assert("preço só quando exibir", priceLabel(50, true) === "R$ 50,00" && priceLabel(50, false) === "" && priceLabel(null, true) === "");

console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
if (failed > 0) process.exit(1);
