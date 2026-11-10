"use client";

import React, { useCallback, useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import type { User } from "firebase/auth";
import { Bot, ChevronDown, Loader2, Send } from "lucide-react";
import { db } from "@/lib/firebase";
import { DEFAULT_REMINDER_SETTINGS, REMINDER_HOURS, type ReminderSettings } from "@/lib/reminders";

// Texto do modelo aprovado na Meta (docs/WHATSAPP_LEMBRETES.md). Só para pré-visualização.
export const TEMPLATE_PREVIEW =
  "Olá, Maria! 👋 Passando para lembrar do seu agendamento de Design de sobrancelha para quinta, 12/11, às 14:00, com {estabelecimento}. Você confirma sua presença?";

const HOURS = Array.from({ length: 17 }, (_, i) => `${String(i + 6).padStart(2, "0")}:00`); // 06:00–22:00

const hoursLabel = (h: number) => (h >= 24 ? `${h / 24} dia${h > 24 ? "s" : ""} antes` : `${h} h antes`);

export default function ReminderSettingsCard({ user, businessName }: { user: User; businessName: string }) {
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [saved, setSaved] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [services, setServices] = useState<{ id: string; nome: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [showServices, setShowServices] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "test">("");
  const [msg, setMsg] = useState<{ tone: "ok" | "erro"; text: string } | null>(null);

  const api = useCallback(async (init?: RequestInit) => {
    const token = await user.getIdToken();
    const res = await fetch(`/api/professionals/${user.uid}/reminder-settings`, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Não foi possível concluir. Tente novamente.");
    return data;
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [data, snap] = await Promise.all([api(), getDocs(collection(db, "professionals", user.uid, "services"))]);
        if (cancelled) return;
        setConfigured(data.configured);
        setSettings(data.settings);
        setSaved(data.settings);
        setOpen(!data.settings.ativo); // ativo: mostra só o resumo; desativado: abre para configurar
        setServices(
          snap.docs
            .map((d) => ({ id: d.id, nome: String(d.data().nome ?? "") }))
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        );
      } catch (e) {
        if (!cancelled) setMsg({ tone: "erro", text: (e as Error).message });
      }
    })();
    return () => { cancelled = true; };
  }, [api, user.uid]);

  const dirty = JSON.stringify(settings) !== JSON.stringify(saved);
  const update = (patch: Partial<ReminderSettings>) => { setSettings((s) => ({ ...s, ...patch })); setMsg(null); };
  const toggleHour = (h: number) =>
    update({ antecedencias: settings.antecedencias.includes(h) ? settings.antecedencias.filter((x) => x !== h) : [...settings.antecedencias, h].sort((a, b) => b - a) });
  const toggleService = (id: string) =>
    update({ servicosExcluidos: settings.servicosExcluidos.includes(id) ? settings.servicosExcluidos.filter((x) => x !== id) : [...settings.servicosExcluidos, id] });

  const save = async () => {
    setBusy("save");
    try {
      const data = await api({ method: "PUT", body: JSON.stringify(settings) });
      setSettings(data.settings);
      setSaved(data.settings);
      setMsg({ tone: "ok", text: data.settings.ativo ? "Envio automático ligado." : "Configuração salva. O envio automático está desligado." });
    } catch (e) {
      setMsg({ tone: "erro", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  const sendTest = async () => {
    setBusy("test");
    try {
      await api({ method: "POST" });
      setMsg({ tone: "ok", text: "Teste enviado para o seu WhatsApp cadastrado no perfil." });
    } catch (e) {
      setMsg({ tone: "erro", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  const summary = saved.ativo
    ? `Ligado · ${saved.antecedencias.map(hoursLabel).join(" e ")} · entre ${saved.janelaInicio} e ${saved.janelaFim}`
    : "Desligado";

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/40">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 p-4 text-left">
        <div className="flex min-w-0 items-center gap-3">
          <Bot className={`h-5 w-5 shrink-0 ${saved.ativo ? "text-emerald-400" : "text-slate-500"}`} />
          <div className="min-w-0">
            <div className="font-semibold text-slate-200">Envio automático</div>
            <div className={`truncate text-xs ${saved.ativo ? "text-emerald-400" : "text-slate-500"}`}>{configured === null ? "Carregando..." : summary}</div>
          </div>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && configured !== null && (
        <div className="space-y-5 border-t border-slate-800 p-4">
          {!configured && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-200">
              O WhatsApp oficial ainda não foi conectado ao Retoria. Você já pode deixar tudo configurado: os envios começam assim que a conexão for concluída.
            </div>
          )}

          <label className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-200">Enviar lembretes automaticamente</span>
            <input
              type="checkbox"
              checked={settings.ativo}
              onChange={(e) => update({ ativo: e.target.checked })}
              className="h-5 w-9 cursor-pointer appearance-none rounded-full bg-slate-700 transition-colors checked:bg-emerald-500 relative before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
            />
          </label>

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Quando enviar</div>
            <div className="flex flex-wrap gap-2">
              {REMINDER_HOURS.map((h) => {
                const on = settings.antecedencias.includes(h);
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => toggleHour(h)}
                    aria-pressed={on}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? "border-emerald-500 bg-emerald-500/15 text-emerald-300" : "border-slate-700 text-slate-400 hover:bg-slate-800"}`}
                  >
                    {hoursLabel(h)}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500">Pode marcar mais de um. Se a cliente confirmar em cima da hora, vai só o lembrete mais próximo.</p>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Horário permitido para envio</div>
            <div className="flex items-center gap-2 text-sm text-slate-300">
              <span>Das</span>
              <select value={settings.janelaInicio} onChange={(e) => update({ janelaInicio: e.target.value })} className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5">
                {HOURS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <span>às</span>
              <select value={settings.janelaFim} onChange={(e) => update({ janelaFim: e.target.value })} className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5">
                {HOURS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <p className="text-xs text-slate-500">Um lembrete que venceria fora desse horário sai no início do próximo período permitido.</p>
          </div>

          {services.length > 0 && (
            <div className="space-y-2">
              <button type="button" onClick={() => setShowServices((s) => !s)} className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Serviços sem lembrete automático{settings.servicosExcluidos.length > 0 && ` (${settings.servicosExcluidos.length})`}
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showServices ? "rotate-180" : ""}`} />
              </button>
              {showServices && (
                <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-slate-800 p-2">
                  {services.map((s) => (
                    <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-300 hover:bg-slate-800/60">
                      <input type="checkbox" checked={settings.servicosExcluidos.includes(s.id)} onChange={() => toggleService(s.id)} className="h-4 w-4 accent-indigo-500" />
                      {s.nome}
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Mensagem que a cliente recebe</div>
            <div className="rounded-xl bg-emerald-950/40 border border-emerald-900/50 p-3 text-sm text-slate-200">
              {TEMPLATE_PREVIEW.replace("{estabelecimento}", businessName || "seu estabelecimento")}
              <div className="mt-2 grid grid-cols-2 gap-2 text-center text-xs font-semibold text-sky-300">
                <span className="rounded-lg bg-slate-900/60 py-1.5">Confirmar presença</span>
                <span className="rounded-lg bg-slate-900/60 py-1.5">Preciso remarcar</span>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              O texto automático é fixo porque precisa ser aprovado pela Meta. A resposta da cliente aparece aqui na lista. A mensagem editável em Editar Perfil continua valendo para o envio manual.
            </p>
          </div>

          {msg && (
            <div className={`rounded-xl border p-3 text-sm ${msg.tone === "ok" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>{msg.text}</div>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} disabled={!dirty || busy !== ""} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
              {busy === "save" && <Loader2 className="h-4 w-4 animate-spin" />}
              Salvar
            </button>
            {configured && (
              <button type="button" onClick={sendTest} disabled={busy !== ""} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-50">
                {busy === "test" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Enviar teste para mim
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
