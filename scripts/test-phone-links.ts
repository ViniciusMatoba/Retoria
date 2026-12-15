import { mergeNotes, validatePhoneLink } from "../src/lib/phoneLinks";
import { ACCOUNTS, hasFeature } from "../src/lib/accountFeatures";

let passed = 0;
let failed = 0;
const assert = (label: string, ok: boolean) => { if (ok) { console.log(`  ✓ ${label}`); passed++; } else { console.error(`  ✗ ${label}`); failed++; } };

console.log("=== INICIANDO TESTES DE NÚMEROS VINCULADOS ===");
const ok = validatePhoneLink({ principal: "(11) 97175-4214", outro: "11 96405-8934" });
assert("aceita dois números com máscara", ok.ok && ok.principal === "11971754214" && ok.outro === "11964058934");
assert("recusa número igual ao principal", !validatePhoneLink({ principal: "11971754214", outro: "(11) 97175-4214" }).ok);
assert("recusa outro número curto", !validatePhoneLink({ principal: "11971754214", outro: "9640589" }).ok);
assert("recusa sem principal", !validatePhoneLink({ outro: "11964058934" }).ok);
assert("recusa corpo vazio", !validatePhoneLink(undefined).ok);
assert("notas: junta as duas", mergeNotes("Alergia a henna", "Prefere manhã") === "Alergia a henna\n\nPrefere manhã");
assert("notas: não repete", mergeNotes("Alergia a henna", "Alergia a henna") === "Alergia a henna");
assert("notas: só a do outro número", mergeNotes("", "Prefere manhã") === "Prefere manhã");
assert("notas: limite de 2000", mergeNotes("a".repeat(1990), "b".repeat(50)).length === 2000);
assert("ligado só na Michele", hasFeature(ACCOUNTS.michele, "telefonesVinculados") && !hasFeature(ACCOUNTS.natalia, "telefonesVinculados"));
console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
if (failed > 0) process.exit(1);
