import { buildIcs, googleCalendarUrl, icsUrl, prefersIcs, readCalendarEvent } from "../src/lib/calendarEvent";

let passed = 0;
let failed = 0;
const assert = (label: string, ok: boolean, msg?: string) => { if (ok) { console.log(`  ✓ ${label}`); passed++; } else { console.error(`  ✗ ${label}`); if (msg) console.error(`    ${msg}`); failed++; } };

console.log("=== INICIANDO TESTES DE SALVAR NA AGENDA ===");
const ev = readCalendarEvent({ titulo: "Design de sobrancelha, henna; Michele", data: "2026-12-10", horario: "09:30", duracaoMin: "45", local: "Rua A, 10", descricao: "Linha 1\nLinha 2" })!;
assert("evento válido lido", !!ev && ev.duracaoMin === 45 && ev.local === "Rua A, 10");
assert("data inválida recusada", readCalendarEvent({ titulo: "x", data: "10/12/2026", horario: "09:30" }) === null);
assert("horário inválido recusado", readCalendarEvent({ titulo: "x", data: "2026-12-10", horario: "25:00" }) === null);
assert("sem título recusado", readCalendarEvent({ titulo: "  ", data: "2026-12-10", horario: "09:30" }) === null);
assert("duração inválida vira 60 min; muito longa é limitada", readCalendarEvent({ titulo: "x", data: "2026-12-10", horario: "09:30", duracaoMin: "abc" })!.duracaoMin === 60
  && readCalendarEvent({ titulo: "x", data: "2026-12-10", horario: "09:30", duracaoMin: 99999 })!.duracaoMin === 720);
assert("título longo é cortado", readCalendarEvent({ titulo: "a".repeat(400), data: "2026-12-10", horario: "09:30" })!.titulo.length === 150);

const ics = buildIcs(ev, Date.parse("2026-12-08T12:00:00Z"));
assert("horário de São Paulo convertido para UTC", ics.includes("DTSTART:20261210T123000Z") && ics.includes("DTEND:20261210T131500Z"), ics);
assert("vírgula, ponto e vírgula e quebra de linha escapados", ics.includes("SUMMARY:Design de sobrancelha\\, henna\\; Michele") && ics.includes("DESCRIPTION:Linha 1\\nLinha 2"));
assert("dois lembretes (1 dia e 2 horas antes)", ics.includes("TRIGGER:-P1D") && ics.includes("TRIGGER:-PT2H"));
assert("linhas terminam em CRLF e nenhuma passa de 75 caracteres", ics.split("\r\n").every((l) => l.length <= 75) && !/[^\r]\n/.test(ics));
const longo = buildIcs(readCalendarEvent({ titulo: "x", data: "2026-12-10", horario: "09:30", descricao: "é".repeat(400) })!, 0);
assert("linha longa dobrada com espaço", longo.split("\r\n").some((l) => l.startsWith(" é")));

const g = new URL(googleCalendarUrl(ev));
assert("link do Google Agenda", g.hostname === "calendar.google.com" && g.searchParams.get("dates") === "20261210T123000Z/20261210T131500Z" && g.searchParams.get("location") === "Rua A, 10");
const u = new URL(icsUrl(ev), "https://x.test");
assert("link do .ics leva os dados e volta igual", JSON.stringify(readCalendarEvent(Object.fromEntries(u.searchParams))) === JSON.stringify(ev));
assert("iPhone usa .ics; Android usa Google", prefersIcs("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)") && !prefersIcs("Mozilla/5.0 (Linux; Android 14)"));

console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
if (failed > 0) process.exit(1);
