// Extras de serviço feitos para a Natália (28/11/2026), ligados por conta em lib/accountFeatures:
// - cobrar por quantidade (ex.: "Reposição de unha quebrada", R$ 15 por unha);
// - pedir foto da arte (ex.: "Esmaltação em gel", "Banho de gel"), enviada como link na mensagem do WhatsApp.

export interface QuantityService {
  nome: string;
  preco?: number | null;
  cobrarPorQuantidade?: boolean;
  unidadeQuantidade?: string | null;
  quantidadeMax?: number | null;
}

export const QTY_DEFAULT_MAX = 10;
export const QTY_LIMIT = 50;
export const DEFAULT_UNIT = "unha";

export const isPerUnit = (s: Pick<QuantityService, "cobrarPorQuantidade">): boolean => s.cobrarPorQuantidade === true;

export function maxQuantity(s: QuantityService): number {
  if (!isPerUnit(s)) return 1;
  const m = Math.floor(Number(s.quantidadeMax));
  return Number.isFinite(m) && m >= 1 && m <= QTY_LIMIT ? m : QTY_DEFAULT_MAX;
}

/** Quantidade válida para o serviço: 1 quando não cobra por quantidade; senão inteiro entre 1 e o máximo. */
export function clampQuantity(s: QuantityService, q: unknown): number {
  if (!isPerUnit(s)) return 1;
  const n = Math.floor(Number(q));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, maxQuantity(s));
}

/** Plural simples em português para o nome da unidade (unha → unhas, sessão → sessões, mão → mãos não é coberto). */
export function pluralPt(word: string): string {
  const w = word.trim();
  if (!w) return w;
  if (/ão$/i.test(w)) return w.replace(/ão$/i, "ões");
  if (/[aeiouáéíóúâêôãõ]$/i.test(w)) return w + "s";
  if (/[rzs]$/i.test(w)) return w + "es";
  if (/l$/i.test(w)) return w.slice(0, -1) + "is";
  if (/m$/i.test(w)) return w.slice(0, -1) + "ns";
  return w + "s";
}

export function unitLabel(s: QuantityService, q: number): string {
  const unit = (s.unidadeQuantidade || DEFAULT_UNIT).trim() || DEFAULT_UNIT;
  return q === 1 ? unit : pluralPt(unit);
}

/** Valor da linha: preço × quantidade (preço sozinho quando não cobra por quantidade). */
export const lineTotal = (s: QuantityService, q: unknown): number =>
  Math.round((s.preco ?? 0) * clampQuantity(s, q) * 100) / 100;

/**
 * Nome mostrado na mensagem e gravado no agendamento: "Reposição de unha quebrada (3 unhas)".
 * Com quantidade 1 fica só o nome do serviço (pedido do usuário em 28/11/2026: "(1 unha)" não deve aparecer).
 */
export function lineName(s: QuantityService, q: unknown): string {
  if (!isPerUnit(s)) return s.nome;
  const n = clampQuantity(s, q);
  return n === 1 ? s.nome : `${s.nome} (${n} ${unitLabel(s, n)})`;
}

/** Nome da unidade digitado no cadastro: até 20 letras, padrão "unha". */
export function sanitizeUnitName(v: unknown): string {
  const t = typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 20) : "";
  return t || DEFAULT_UNIT;
}

export function sanitizeMaxQuantity(v: unknown): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, QTY_LIMIT) : QTY_DEFAULT_MAX;
}

// ── Foto da arte ──────────────────────────────────────────────────────────────

export const ART_NOTICE_TITLE = "Arte Manual - Consulte as possibilidades.";
export const ART_NOTICE_TEXT = "Envie uma foto da arte desejada.";
export const ART_MAX_BYTES = 5 * 1024 * 1024;
export const ART_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const wantsArtPhoto = (s: { pedirFotoArte?: boolean }): boolean => s.pedirFotoArte === true;

const UID_RE = /^[A-Za-z0-9]{10,64}$/;
const FILE_RE = /^[a-f0-9]{32}$/;
export const isValidArtFileId = (id: unknown): id is string => typeof id === "string" && FILE_RE.test(id);
export const isValidProfessionalId = (id: unknown): id is string => typeof id === "string" && UID_RE.test(id);

/** Caminho do arquivo no Storage. */
export const artStoragePath = (profId: string, fileId: string) => `artes/${profId}/${fileId}.jpg`;
/** Link curto que vai na mensagem (o servidor redireciona para o arquivo). */
export const artPublicPath = (profId: string, fileId: string) => `/arte/${profId}/${fileId}`;

/** Confere a assinatura do arquivo (não confia só no tipo informado pelo navegador). */
export function sniffImageType(bytes: Uint8Array): (typeof ART_TYPES)[number] | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}
