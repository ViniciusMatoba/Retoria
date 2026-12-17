import { checkBrazilPhone } from "../src/lib/phoneCheck";

let passed = 0;
let failed = 0;
const assert = (label: string, ok: boolean, msg?: string) => { if (ok) { console.log(`  ✓ ${label}`); passed++; } else { console.error(`  ✗ ${label}`); if (msg) console.error(`    ${msg}`); failed++; } };
const ok = (n: string) => checkBrazilPhone(n).ok;

console.log("=== INICIANDO TESTES DE CONFERÊNCIA DO WHATSAPP ===");
assert("celular válido com máscara", ok("(11) 98372-1456"));
assert("celular com 55 na frente", ok("5511983721456") && ok("+55 (19) 99150-4308"));
assert("fixo de WhatsApp Business", ok("(11) 3456-7821"));
assert("números reais do cadastro passam", ok("11971754214") && ok("11964058934") && ok("19991504308"));
assert("DDD inexistente", !ok("(10) 98372-1456") && !ok("(20) 98372-1456") && !ok("(00) 98372-1456"));
assert("mensagem cita o DDD", !checkBrazilPhone("(23) 98372-1456").ok && (checkBrazilPhone("(23) 98372-1456") as { error: string }).error.includes("23"));
assert("celular sem o 9", !ok("11883721456"));
assert("tamanho errado", !ok("119876543") && !ok("119876543210") && !ok(""));
assert("fixo começando com 6 a 9 (celular antigo sem o 9)", !ok("1183721456"));
assert("todos iguais", !ok("11999999999") && !ok("11911111111") && !ok("21900000000"));
assert("sequência", !ok("11912345678") && !ok("11987654321") && !ok("11923456789"));
assert("pares repetidos", !ok("11912121212"));
assert("número parecido com sequência mas real passa", ok("11912345679") && ok("11987654320"));
console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
if (failed > 0) process.exit(1);
