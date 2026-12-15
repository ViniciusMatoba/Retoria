"use client";

import React, { useRef } from "react";
import { ImagePlus, Minus, Palette, Plus, Trash2 } from "lucide-react";
import { getBestTextColor } from "@/lib/themeUtils";
import { ART_NOTICE_TEXT, ART_NOTICE_TITLE } from "@/lib/serviceExtras";

// Controles da página pública para as novidades da Natália (lib/accountFeatures):
// quantidade por serviço (ex.: 3 unhas) e foto da arte desejada.

export function QuantityStepper({
  value, max, unitText, onChange, primaryColor, compact = false,
}: {
  value: number;
  max: number;
  unitText: string;
  onChange: (n: number) => void;
  primaryColor: string;
  compact?: boolean;
}) {
  const btn = "h-8 w-8 rounded-full border flex items-center justify-center transition-all active:scale-90 disabled:opacity-30 disabled:cursor-not-allowed";
  return (
    <div className={`flex items-center gap-2 ${compact ? "" : "justify-between"}`}>
      {!compact && <span className="text-xs text-[var(--theme-muted-text)]">Quantas?</span>}
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Menos" disabled={value <= 1} onClick={() => onChange(value - 1)}
          className={btn} style={{ borderColor: `${primaryColor}55`, color: primaryColor }}>
          <Minus className="h-4 w-4" />
        </button>
        <span className="min-w-[4.5rem] text-center text-sm font-bold" aria-live="polite">{value} {unitText}</span>
        <button type="button" aria-label="Mais" disabled={value >= max} onClick={() => onChange(value + 1)}
          className={btn} style={{ borderColor: primaryColor, backgroundColor: primaryColor, color: getBestTextColor(primaryColor) }}>
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function ArtPhotoPicker({
  previewUrl, onPick, onRemove, primaryColor, radius, error,
}: {
  previewUrl: string | null;
  onPick: (file: File) => void;
  onRemove: () => void;
  primaryColor: string;
  radius: number;
  error?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="mt-1.5 p-3 border space-y-2.5"
      style={{ borderRadius: Math.min(radius, 16), borderColor: `${primaryColor}40`, backgroundColor: `${primaryColor}0D` }}>
      <div className="flex items-start gap-2.5">
        <Palette className="h-4 w-4 mt-0.5 shrink-0" style={{ color: primaryColor }} />
        <div className="text-xs leading-relaxed text-[var(--theme-text)]">
          <p className="font-bold">{ART_NOTICE_TITLE}</p>
          <p className="text-[var(--theme-muted-text)]">{ART_NOTICE_TEXT} Ela vai junto na mensagem do WhatsApp para confirmar o dia e o horário.</p>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ""; }}
      />
      {previewUrl ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt="Foto da arte escolhida" className="h-16 w-16 object-cover rounded-xl border border-[rgba(128,128,128,0.25)]" />
          <div className="flex-1 min-w-0 text-xs">
            <p className="font-semibold text-[var(--theme-text)]">Foto da arte anexada</p>
            <div className="flex gap-3 mt-1">
              <button type="button" onClick={() => inputRef.current?.click()} className="font-semibold" style={{ color: primaryColor }}>Trocar</button>
              <button type="button" onClick={onRemove} className="font-semibold text-[var(--theme-muted-text)] flex items-center gap-1">
                <Trash2 className="h-3 w-3" />Remover
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => inputRef.current?.click()}
          className="w-full flex items-center justify-center gap-2 py-2.5 text-xs font-semibold border border-dashed transition-all hover:brightness-95"
          style={{ borderRadius: 999, borderColor: primaryColor, color: primaryColor }}>
          <ImagePlus className="h-4 w-4" />Enviar foto da arte (opcional)
        </button>
      )}
      {error && <p className="text-[11px] font-semibold text-red-500">{error}</p>}
    </div>
  );
}

/** Reduz a foto para no máximo 1600 px (JPEG) antes de enviar; se não conseguir, envia a original. */
export async function shrinkPhoto(file: File, maxSide = 1600, quality = 0.85): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", quality));
    return blob && blob.size > 0 ? blob : file;
  } catch {
    return file;
  }
}
