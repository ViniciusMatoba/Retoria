"use client";

import React, { useCallback, useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import type { User } from "firebase/auth";
import { Bot, ChevronDown, Clock, Loader2, RefreshCw, Send, Zap } from "lucide-react";
import { db } from "@/lib/firebase";
import { hasFeature } from "@/lib/accountFeatures";
import { formatPhoneFriendly, maskPhone } from "@/lib/whatsapp";
import { DEFAULT_REMINDER_SETTINGS, REMINDER_TIMES, reminderTestLabel, type ReminderSettings, type ReminderTestStatus } from "@/lib/reminders";

// Texto do modelo aprovado na Meta (docs/WHATSAPP_LEMBRETES.md). Só para pré-visualização.
export const TEMPLATE_PREVIEW =
  "Olá, Maria! 👋 Passando para lembrar do seu agendamento de Design de sobrancelha para quinta, 12/11, às 14:00. Você confirma sua presença?";

const hourLabel = (t: string) => `${Number(t.slice(0, 2))}h`;

export default function ReminderSettingsCard({ user, businessName }: { user: User; businessName: string }) {
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [saved, setSaved] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [services, setServices] = useState<{ id: string; nome: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [showServices, setShowServices] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "test" | "run">("");
  // Botão "Enviar lembretes agora" (Michele, 21/12/2026): manda na hora os que estão no horário
  const runOn = hasFeature(user.uid, "enviarLembretesAgora");
  const [msg, setMsg] = useState<{ tone: "ok" | "erro"; text: string } | null>(null);
  const [testPhone, setTestPhone] = useState("");
  // Situação do último "Enviar teste" (entregue, lido ou motivo da falha), avisada pela Meta depois do envio
  const [teste, setTeste] = useState<ReminderTestStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);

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
        setTeste(data.teste ?? null);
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
      const data = await api({ method: "POST", body: JSON.stringify({ telefone: testPhone }) });
      setTeste(data.teste ?? null);
      setMsg({ tone: "ok", text: `Teste enviado para ${testPhone}. Os botões do teste não alteram nenhum agendamento.` });
    } catch (e) {
      setMsg({ tone: "erro", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  const runNow = async () => {
    setBusy("run");
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/professionals/${user.uid}/reminders-run`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Não foi possível enviar. Tente novamente.");
      const total = data.enviados + data.falhas;
      setMsg(
        total === 0
          ? { tone: "ok", text: "Nenhum lembrete para enviar agora. Depois das 12h vão os de amanhã; das 7h às 12h, os de hoje que ainda não receberam." }
          : { tone: data.falhas ? "erro" : "ok", text: `${data.enviados} lembrete(s) enviado(s)${data.falhas ? `, ${data.falhas} com falha` : ""}. Acompanhe a situação de cada um na lista.` }
      );
    } catch (e) {
      setMsg({ tone: "erro", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  const refreshTest = async () => {
    setRefreshing(true);
    try {
      const data = await api();
      setTeste(data.teste ?? null);
    } catch (e) {
      setMsg({ tone: "erro", text: (e as Error).message });
    } finally {
      setRefreshing(false);
    }
  };

  const summary = saved.ativo
    ? `Ligado · às ${hourLabel(REMINDER_TIMES.vespera)} da véspera`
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

          <div className="flex gap-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3 text-sm text-slate-300">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
            <div className="space-y-1">
              <p>O lembrete sai às <strong>{hourLabel(REMINDER_TIMES.vespera)} do dia anterior</strong> ao atendimento.</p>
              <p className="text-xs text-slate-400">
                Quem for confirmado depois desse horário recebe às {hourLabel(REMINDER_TIMES.manha)} do dia do atendimento. Atendimentos antes das 7h30 não recebem o lembrete da manhã. Quem já recebeu o lembrete manual não recebe o automático.
              </p>
            </div>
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

          {configured && teste && (
            <div className={`rounded-xl border p-3 text-xs space-y-2 ${teste.status === "falhou" ? "border-red-500/30 bg-red-500/10 text-red-300" : teste.status === "enviado" ? "border-slate-700 bg-slate-900/40 text-slate-300" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"}`}>
              <p>
                <span className="font-semibold">Último teste</span> para {formatPhoneFriendly(teste.para)},{" "}
                {new Date(teste.em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}: {reminderTestLabel(teste)}
              </p>
              <button type="button" onClick={refreshTest} disabled={refreshing} className="inline-flex items-center gap-1.5 font-semibold underline disabled:opacity-50">
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Atualizar situação
              </button>
            </div>
          )}

          {configured && (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Celular para receber o teste</span>
              <input
                type="tel"
                inputMode="numeric"
                value={testPhone}
                onChange={(e) => { setTestPhone(maskPhone(e.target.value)); setMsg(null); }}
                placeholder="(11) 99999-9999"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none"
              />
              <span className="block text-xs text-slate-500">Use um celular diferente do WhatsApp do negócio, que é o número que envia os lembretes.</span>
            </label>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} disabled={!dirty || busy !== ""} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
              {busy === "save" && <Loader2 className="h-4 w-4 animate-spin" />}
              Salvar
            </button>
            {configured && (
              <button type="button" onClick={sendTest} disabled={busy !== "" || testPhone.replace(/\D/g, "").length < 10} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-50">
                {busy === "test" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Enviar teste
              </button>
            )}
            {configured && runOn && saved.ativo && (
              <button type="button" onClick={runNow} disabled={busy !== "" || dirty} title={dirty ? "Salve antes de enviar" : undefined} className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/50 px-4 py-2 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-50">
                {busy === "run" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
                Enviar lembretes agora
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
