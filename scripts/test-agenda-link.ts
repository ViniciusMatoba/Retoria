import { agendaLeadHref, readLeadParam } from "../src/lib/agendaLink";

let passed = 0;
let failed = 0;
const assert = (label: string, ok: boolean) => { if (ok) { console.log(`  ✓ ${label}`); passed++; } else { console.error(`  ✗ ${label}`); failed++; } };

console.log("=== INICIANDO TESTES DE ABRIR AGENDAMENTO ===");
assert("link da agenda com o id", agendaLeadHref("abc123") === "/dashboard/slots?lead=abc123");
assert("lê o id do endereço", readLeadParam("?lead=abc123") === "abc123");
assert("ida e volta", readLeadParam(agendaLeadHref("X_y-9").split("?")[1]) === "X_y-9");
assert("sem parâmetro: nada", readLeadParam("") === null && readLeadParam("?outro=1") === null);
assert("id inválido recusado", readLeadParam("?lead=../x") === null && readLeadParam("?lead=") === null && readLeadParam(`?lead=${"a".repeat(200)}`) === null);
console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
if (failed > 0) process.exit(1);
