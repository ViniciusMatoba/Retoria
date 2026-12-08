// "Salvar na agenda do celular" (novidade da Michele, 08/12/2026, chave `salvarNaAgenda`).
//
// iPhone/Mac: arquivo .ics servido por /api/calendar/ics (o Safari abre "Adicionar ao Calendário").
// Android e outros: link do Google Agenda já preenchido.
// Horário de São Paulo é fixo em -03:00 (sem horário de verão desde 2019).

export interface CalendarEventInput {
  titulo: string;
  data: string; // AAAA-MM-DD
  horario: string; // HH:MM
  duracaoMin: number;
  local?: string;
  descricao?: string;
}

export const CAL_LIMITS = { titulo: 150, local: 200, descricao: 500, duracaoMax: 12 * 60 } as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);

/** Valida e normaliza os dados do evento (usado pela tela e pela rota). */
export function readCalendarEvent(raw: Record<string, unknown>): CalendarEventInput | null {
  const titulo = clean(raw.titulo, CAL_LIMITS.titulo);
  const data = String(raw.data ?? "");
  const horario = String(raw.horario ?? "");
  const duracaoMin = Math.round(Number(raw.duracaoMin));
  if (!titulo || !DATE_RE.test(data) || !TIME_RE.test(horario)) return null;
  if (!Number.isFinite(Date.parse(`${data}T${horario}:00-03:00`))) return null;
  const dur = Number.isFinite(duracaoMin) && duracaoMin > 0 ? Math.min(duracaoMin, CAL_LIMITS.duracaoMax) : 60;
  const local = clean(raw.local, CAL_LIMITS.local);
  const descricao = String(raw.descricao ?? "").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").trim().slice(0, CAL_LIMITS.descricao);
  return { titulo, data, horario, duracaoMin: dur, ...(local ? { local } : {}), ...(descricao ? { descricao } : {}) };
}

const utcStamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function eventTimes(ev: CalendarEventInput) {
  const start = Date.parse(`${ev.data}T${ev.horario}:00-03:00`);
  return { start: utcStamp(start), end: utcStamp(start + ev.duracaoMin * 60_000) };
}

export function googleCalendarUrl(ev: CalendarEventInput): string {
  const { start, end } = eventTimes(ev);
  const p = new URLSearchParams({ action: "TEMPLATE", text: ev.titulo, dates: `${start}/${end}`, ctz: "America/Sao_Paulo" });
  if (ev.descricao) p.set("details", ev.descricao);
  if (ev.local) p.set("location", ev.local);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

export function icsUrl(ev: CalendarEventInput): string {
  const p = new URLSearchParams({ titulo: ev.titulo, data: ev.data, horario: ev.horario, duracaoMin: String(ev.duracaoMin) });
  if (ev.local) p.set("local", ev.local);
  if (ev.descricao) p.set("descricao", ev.descricao);
  return `/api/calendar/ics?${p.toString()}`;
}

// Texto no formato iCalendar (RFC 5545): escapa \ ; , e quebra de linha; dobra linhas longas
const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 60) { out.push(rest.slice(0, 60)); rest = " " + rest.slice(60); }
  out.push(rest);
  return out.join("\r\n");
}

export function buildIcs(ev: CalendarEventInput, nowMs: number): string {
  const { start, end } = eventTimes(ev);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Retoria//Agendamento//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${start}-${ev.data.replace(/-/g, "")}${ev.horario.replace(":", "")}-${Math.abs(hash(ev.titulo))}@retoria`,
    `DTSTAMP:${utcStamp(nowMs)}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${esc(ev.titulo)}`,
    ...(ev.local ? [`LOCATION:${esc(ev.local)}`] : []),
    ...(ev.descricao ? [`DESCRIPTION:${esc(ev.descricao)}`] : []),
    // Lembretes: 1 dia antes e 2 horas antes
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(ev.titulo)}`, "TRIGGER:-P1D", "END:VALARM",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(ev.titulo)}`, "TRIGGER:-PT2H", "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

/** iPhone, iPad e Mac usam o .ics; os demais, o Google Agenda. */
export const prefersIcs = (userAgent: string) => /iPhone|iPad|iPod|Macintosh/i.test(userAgent);
