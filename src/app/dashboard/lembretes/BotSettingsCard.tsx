"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { ChevronDown, Loader2, MessagesSquare } from "lucide-react";
import { maskPhone } from "@/lib/whatsapp";
import { DEFAULT_BOT_SETTINGS, type BotSettings } from "@/lib/waBot";

// Robô de agendamento pelo WhatsApp (Michele, 27/12/2026): liga/desliga e número de teste.
export default function BotSettingsCard({ user, firstName }: { user: User; firstName: string }) {
  const [settings, setSettings] = useState<BotSettings>(DEFAULT_BOT_SETTINGS);
  const [saved, setSaved] = useState<BotSettings>(DEFAULT_BOT_SETTINGS);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "erro"; text: string } | null>(null);

  const api = useCallback(async (init?: RequestInit) => {
    const token = await user.getIdToken();
    const res = await fetch(`/api/professionals/${user.uid}/whatsapp-bot`, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Não foi possível concluir. Tente novamente.");
    return data;
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    api()
      .then((data) => {
        if (cancelled) return;
        setConfigured(data.configured);
        setSettings(data.settings);
        setSaved(data.settings);
      })
      .catch((e) => !cancelled && setMsg({ tone: "erro", text: (e as Error).message }));
    return () => { cancelled = true; };
  }, [api]);

  const dirty = JSON.stringify(settings) !== JSON.stringify(saved);
  const update = (patch: Partial<BotSettings>) => { setSettings((s) => ({ ...s, ...patch })); setMsg(null); };

  const save = async () => {
    setBusy(true);
    try {
      const data = await api({ method: "PUT", body: JSON.stringify(settings) });
      setSettings(data.settings);
      setSaved(data.settings);
      setMsg({
        tone: "ok",
        text: !data.settings.ativo
          ? "Robô desligado."
          : data.settings.somenteTeste
            ? "Robô ligado só para o celular de teste. Mande \"oi\" desse celular para o WhatsApp do negócio."
            : "Robô ligado para todas as clientes.",
      });
    } catch (e) {
      setMsg({ tone: "erro", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const summary = !saved.ativo ? "Desligado" : saved.somenteTeste ? "Ligado só para o celular de teste" : "Ligado para todas as clientes";
  const toggle = "h-5 w-9 cursor-pointer appearance-none rounded-full bg-slate-700 transition-colors checked:bg-emerald-500 relative before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4";

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/40">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 p-4 text-left">
        <div className="flex min-w-0 items-center gap-3">
          <MessagesSquare className={`h-5 w-5 shrink-0 ${saved.ativo ? "text-emerald-400" : "text-slate-500"}`} />
          <div className="min-w-0">
            <div className="font-semibold text-slate-200">Atendimento automático no WhatsApp</div>
            <div className={`truncate text-xs ${saved.ativo ? "text-emerald-400" : "text-slate-500"}`}>{configured === null ? "Carregando..." : summary}</div>
          </div>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && configured !== null && (
        <div className="space-y-5 border-t border-slate-800 p-4">
          <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/40 p-3 text-sm text-slate-300">
            <p>Quando a cliente manda <strong>oi</strong>, <strong>bom dia</strong>, <strong>agendar</strong>, <strong>horário</strong>, <strong>remarcar</strong> ou <strong>cancelar</strong>, o robô mostra o menu: agendar, remarcar, cancelar ou falar com a {firstName}.</p>
            <p className="text-xs text-slate-400">
              O pedido entra em Leads como <strong>Novo</strong>, para você conferir e marcar Agendado. Cliente com taxa de não comparecimento pendente recebe o valor e a chave Pix antes de agendar.
              Quando você responde uma cliente pelo celular, o robô fica quieto 12 horas naquela conversa. Mensagens sem essas palavras chegam só para você, como sempre.
            </p>
          </div>

          <label className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-200">Ligar o atendimento automático</span>
            <input type="checkbox" checked={settings.ativo} onChange={(e) => update({ ativo: e.target.checked })} className={toggle} />
          </label>

          <label className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-200">Só para o celular de teste</span>
            <input type="checkbox" checked={settings.somenteTeste} onChange={(e) => update({ somenteTeste: e.target.checked })} className={toggle} />
          </label>

          {settings.somenteTeste && (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Celular de teste</span>
              <input
                type="tel"
                inputMode="numeric"
                value={maskPhone(settings.telefoneTeste)}
                onChange={(e) => update({ telefoneTeste: e.target.value.replace(/\D/g, "").slice(0, 11) })}
                placeholder="(11) 99999-9999"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none"
              />
              <span className="block text-xs text-slate-500">Só este celular recebe as respostas do robô. Desligue esta opção quando quiser liberar para todas as clientes.</span>
            </label>
          )}

          {msg && (
            <div className={`rounded-xl border p-3 text-sm ${msg.tone === "ok" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>{msg.text}</div>
          )}

          <button type="button" onClick={save} disabled={!dirty || busy} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar
          </button>
        </div>
      )}
    </section>
  );
}
