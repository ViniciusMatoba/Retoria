import { NextRequest, NextResponse } from "next/server";
import { buildIcs, readCalendarEvent } from "@/lib/calendarEvent";

// Arquivo .ics do botão "Salvar na agenda do celular" (iPhone/Mac). Não lê nem grava dados:
// monta o evento a partir dos parâmetros (validados e com tamanho limitado).
export async function GET(req: NextRequest) {
  const ev = readCalendarEvent(Object.fromEntries(req.nextUrl.searchParams));
  if (!ev) return NextResponse.json({ error: "Dados do evento inválidos." }, { status: 400 });
  return new NextResponse(buildIcs(ev, Date.now()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="agendamento.ics"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
