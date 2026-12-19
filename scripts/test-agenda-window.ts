import { initialLeadsFrom, neededLeadsFrom, widenLeadsFrom } from "../src/lib/agendaWindow";

let passed = 0;
let failed = 0;
const assert = (label: string, ok: boolean, msg?: string) => { if (ok) { console.log(`  ✓ ${label}`); passed++; } else { console.error(`  ✗ ${label}`); if (msg) console.error(`    ${msg}`); failed++; } };

console.log("=== INICIANDO TESTES DA JANELA DA AGENDA ===");
assert("começa na grade do mês anterior", initialLeadsFrom("2026-12-19") === "2026-10-25", initialLeadsFrom("2026-12-19"));
assert("virada de ano", initialLeadsFrom("2027-01-05") === "2026-11-24", initialLeadsFrom("2027-01-05"));
assert("dia 1 do mês", initialLeadsFrom("2026-03-01") === "2026-01-25");
assert("necessário cobre a semana antes do dia 1", neededLeadsFrom("2026-10-15") === "2026-09-24", neededLeadsFrom("2026-10-15"));
assert("mês atual não aumenta a janela", widenLeadsFrom("2026-10-25", "2026-12-19") === "2026-10-25");
assert("mês anterior não aumenta", widenLeadsFrom(initialLeadsFrom("2026-12-19"), "2026-11-10") === "2026-10-25");
assert("navegar para trás aumenta", widenLeadsFrom("2026-11-01", "2026-08-03") === "2026-07-25");
assert("nunca diminui", widenLeadsFrom("2026-07-25", "2026-12-01") === "2026-07-25");
assert("data inválida não mexe", widenLeadsFrom("2026-11-01", "") === "2026-11-01" && widenLeadsFrom("2026-11-01", null) === "2026-11-01" && widenLeadsFrom("2026-11-01", "abc") === "2026-11-01");
console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
if (failed > 0) process.exit(1);
