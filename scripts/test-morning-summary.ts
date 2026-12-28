import { buildMorningSummary, isMorningWindow, saoPauloMinutes } from "../src/lib/morningSummary";

let passed = 0;
let failed = 0;
function assert(label: string, condition: boolean, message?: string) {
  if (condition) { console.log(`  ✓ ${label}`); passed++; }
  else { console.error(`  ✗ ${label}`); if (message) console.error(`    Erro: ${message}`); failed++; }
}

console.log("\n=== Resumo da manhã ===");

const dia = buildMorningSummary({ nome: "Michele Moraes", horarios: ["14:00", "09:00", "10:30"], novos: 2 });
assert("título com o primeiro nome e o total", dia?.title === "☀️ Bom dia, Michele! Hoje: 3 atendimentos", dia?.title);
assert("primeiro horário e novos para confirmar", dia?.body === "Primeiro às 09:00 · 2 agendamentos novos para confirmar", dia?.body);
assert("com novos abre Leads", dia?.url === "/dashboard/leads");

const um = buildMorningSummary({ nome: "Michele", horarios: ["08:00"], novos: 0 });
assert("singular", um?.title === "☀️ Bom dia, Michele! Hoje: 1 atendimento" && um?.body === "Primeiro às 08:00", JSON.stringify(um));
assert("sem novos abre a agenda", um?.url === "/dashboard/slots");

const soNovos = buildMorningSummary({ nome: "Michele", horarios: [], novos: 1 });
assert("só novos: avisa mesmo sem atendimento", soNovos?.title === "☀️ Bom dia, Michele! Hoje: nenhum atendimento" && soNovos?.body === "1 agendamento novo para confirmar", JSON.stringify(soNovos));

assert("dia sem nada: não manda", buildMorningSummary({ nome: "Michele", horarios: [], novos: 0 }) === null);

assert("janela: 06:00 sim", isMorningWindow(6 * 60));
assert("janela: 09:30 (agendador atrasado) sim", isMorningWindow(9 * 60 + 30));
assert("janela: 11:00 (envio da véspera) não", !isMorningWindow(11 * 60));
assert("janela: 04:59 não", !isMorningWindow(4 * 60 + 59));
assert("horário de São Paulo", saoPauloMinutes(new Date("2026-12-29T09:05:00Z")) === 6 * 60 + 5);

console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
if (failed > 0) process.exit(1);
