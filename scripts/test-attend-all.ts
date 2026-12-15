import { attendAllDescription, runAttendAll, splitAttendable } from "../src/lib/attendAll";

let passed = 0;
let failed = 0;
const assert = (label: string, ok: boolean, msg?: string) => { if (ok) { console.log(`  ✓ ${label}`); passed++; } else { console.error(`  ✗ ${label}`); if (msg) console.error(`    ${msg}`); failed++; } };
const at = (time: string) => Date.parse(`2026-12-14T${time}:00-03:00`);
const lead = (id: string, status: string, horarioInicio: string, dataEscolhida = "2026-12-14") => ({ id, nome: `Cliente ${id}`, status, horarioInicio, dataEscolhida });

async function main() {
  console.log("=== INICIANDO TESTES DE ATENDER TODOS ===");
  const leads = [
    lead("c", "Novo", "10:00"), lead("a", "Agendado", "08:00"), lead("b", "Em contato", "09:00"),
    lead("d", "Cancelado", "08:30"), lead("e", "Não compareceu", "08:40"), lead("f", "Perdido", "08:50"),
    lead("g", "Troca de serviço", "09:10"), lead("h", "Atendido", "09:20"),
    lead("i", "Agendado", "18:00"), lead("j", "Agendado", "08:00", "2026-12-13"),
  ];
  const ids = (l: { id: string }[]) => l.map((x) => x.id).join("");
  const mid = splitAttendable(leads, "2026-12-14", at("12:00"));
  assert("só em aberto, do dia e já começados, em ordem de horário", ids(mid.ready) === "abc", ids(mid.ready));
  assert("conta quem ainda vai ser atendido", mid.upcoming === 1);
  const end = splitAttendable(leads, "2026-12-14", at("20:00"));
  assert("no fim do dia entram todos", ids(end.ready) === "abci" && end.upcoming === 0);
  assert("dia futuro: ninguém", splitAttendable(leads, "2026-12-14", Date.parse("2026-12-13T20:00:00-03:00")).ready.length === 0);
  assert("dia sem agendamento: ninguém", splitAttendable(leads, "2026-12-20", at("20:00")).ready.length === 0);

  const t = attendAllDescription(mid.ready, mid.upcoming, "14/12/2026");
  assert("confirmação lista nomes, horários e quem fica de fora", t.includes("os 3 agendamentos") && t.includes("08:00 Cliente a, 09:00 Cliente b") && t.includes("1 agendamento que ainda não começou fica"), t);
  assert("sem pendentes: não fala de quem fica", !attendAllDescription(end.ready, 0, "x").includes("ainda não começ"));

  let running = 0;
  let peak = 0;
  const many = Array.from({ length: 10 }, (_, i) => lead(String(i), "Novo", "08:00"));
  const r = await runAttendAll(many, async (l) => {
    running++; peak = Math.max(peak, running);
    await new Promise((res) => setTimeout(res, 2));
    running--;
    if (l.id === "3") throw new Error("falhou");
  });
  assert("uma falha não interrompe as outras", r.done.length === 9 && ids(r.failed) === "3");
  assert("no máximo 4 envios ao mesmo tempo", peak === 4, String(peak));

  console.log(`\n=== RESULTADO: ${passed} passaram, ${failed} falharam ===`);
  if (failed > 0) process.exit(1);
}
main();
