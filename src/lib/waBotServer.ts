import type { QueryDocumentSnapshot } from "firebase-admin/firestore";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { accountsWith } from "@/lib/accountFeatures";
import { computeNextSlots, parseServiceDurationMinutes, type LeadLike, type SlotLike } from "@/lib/availability";
import { getBusyIntervals } from "@/lib/googleCalendar";
import { serviceAgendaMinutes } from "@/lib/serviceAddons";
import { addDaysSaoPaulo, formatDateFriendlySaoPaulo, getSaoPauloToday, isTooSoonForPublicBooking } from "@/lib/timezone";
import { splitAppointments, type AppointmentSource, type PublicAppointment } from "@/lib/customerAppointments";
import { cancelByCustomer, SELF_SERVICE_ERRORS, SelfServiceError } from "@/lib/customerSelfService";
import { findPendingFee } from "@/lib/noShowFeeServer";
import { brl, readNoShowFeeSettings } from "@/lib/leadStatus";
import { resolvePhone } from "@/lib/phoneLinksServer";
import { FULL_NAME_ERROR, isFullName, maskName, normalizeName } from "@/lib/nameUtils";
import { sendPushToProf } from "@/lib/sendPush";
import { sendInteractive, sendText } from "@/lib/whatsappCloud";
import {
  BOT_PAUSE_MS,
  BOT_STATE_TTL_MS,
  botAnswers,
  buttonsMessage,
  dayLabel,
  detectIntent,
  groupSlots,
  listMessage,
  menuOptions,
  numberedText,
  parseSlotId,
  phoneFromWa,
  pickByNumber,
  priceLabel,
  readBotSettings,
  slotId,
  type Interactive,
  type Option,
  type SlotPick,
} from "@/lib/waBot";

// Robô de agendamento pelo WhatsApp (Michele, 27/12/2026): conversa guardada em
// professionals/{pid}/whatsappBot/{telefone}. Regras e textos fixos em lib/waBot.ts.

type Step = "idle" | "menu" | "servico" | "horario" | "dia" | "horarioDia" | "nome" | "confirmar" | "agendamento" | "cancelar";

interface BotState {
  step: Step;
  options?: string[]; // ids mostrados, na ordem (resposta por número)
  servicoIds?: string[];
  servicoNome?: string;
  servicoInfo?: string; // valor e duração, mostrados só na conferência
  bookingPid?: string; // quem atende (dono ou membro da equipe, na remarcação)
  slot?: SlotPick;
  nome?: string; // nome digitado (cliente nova)
  usarCadastro?: boolean;
  remarcarDe?: string;
  alvo?: { pid: string; id: string; quando: string; servico: string }; // agendamento escolhido para cancelar
  acao?: "remarcar" | "cancelar";
  page?: number;
  ultimoDia?: string; // último dia mostrado na lista de horários
  updatedAt?: number;
  pausedUntil?: number;
  lastMsgId?: string;
  sentIds?: string[];
}

export interface IncomingMessage { waId: string; msgId: string; text?: string; choiceId?: string }

const SERVICES_PAGE = 9;
const MAX_SENT_IDS = 20;

// Dona do número do robô: a conta com a novidade ligada (hoje só a Michele).
// Valor e duração do serviço, mostrados na conferência do agendamento (a lista de serviços mostra só os nomes).
const serviceInfo = (svc: Record<string, unknown>): string | undefined =>
  [priceLabel(svc.preco, svc.exibirPreco), svc.duracaoEstimada ? String(svc.duracaoEstimada) : ""].filter(Boolean).join(" · ") || undefined;

export const botOwnerId = (): string | null => accountsWith("roboAgendamento")[0] ?? null;

const stateRef = (pid: string, phone: string) => dbAdmin.collection("professionals").doc(pid).collection("whatsappBot").doc(phone);

class Conversation {
  sent: string[] = [];
  constructor(public pid: string, public waId: string, public phone: string, public state: BotState, public prof: FirebaseFirestore.DocumentData) {}

  get firstName() { return String(this.prof.nome ?? "").trim().split(/\s+/)[0] || "profissional"; }

  async text(body: string) {
    const r = await sendText(this.waId, body);
    if (r.ok) this.sent.push(r.messageId); else console.error("[wa-bot] texto não enviado", r.error);
  }
  async interactive(msg: Interactive, options: Option[]) {
    const r = await sendInteractive(this.waId, msg);
    if (r.ok) this.sent.push(r.messageId); else console.error("[wa-bot] lista não enviada", r.error);
    this.state.options = options.map((o) => o.id);
  }

  // ── Telas ──────────────────────────────────────────────────────────────────────────────────────
  async menu(intro?: string) {
    const opts = menuOptions(this.firstName);
    const negocio = this.prof.nomeNegocio || this.prof.nome || "";
    const body = numberedText(intro ?? `Olá! 👋 Seja bem-vindo(a)${negocio ? ` à *${negocio}*` : ""}, como podemos te ajudar?`, opts, "Toque em *Ver opções* ou responda com o número.");
    await this.interactive(listMessage(body, "Ver opções", opts), opts);
    this.state = { ...this.state, step: "menu", servicoIds: undefined, slot: undefined, remarcarDe: undefined, alvo: undefined, acao: undefined };
  }

  async falar() {
    await this.text(`Certo! Já avisei a ${this.firstName}. Ela vai te responder por aqui assim que puder. 😊`);
    this.state = { step: "idle", pausedUntil: Date.now() + BOT_PAUSE_MS };
    const nome = await this.knownName();
    await sendPushToProf(this.pid, { title: `💬 ${nome ? maskName(nome) : this.phone} quer falar com você`, body: "Mensagem do atendimento automático do WhatsApp." });
  }

  async knownName(): Promise<string | null> {
    const phone = await resolvePhone(this.pid, this.phone);
    const snap = await dbAdmin.collection("professionals").doc(this.pid).collection("customers").where("telefone", "==", phone).limit(1).get();
    const nome = snap.empty ? "" : String(snap.docs[0].data().nome ?? "");
    return nome && isFullName(nome) ? normalizeName(nome) : null;
  }

  async feeBlocks(): Promise<boolean> {
    const fee = await findPendingFee(this.pid, await resolvePhone(this.pid, this.phone));
    if (!fee) return false;
    const pix = readNoShowFeeSettings(this.prof.taxaNaoComparecimento).chavePix;
    await this.text(
      [
        `Antes de agendar, existe uma *taxa de não comparecimento* de *${brl(fee.valor)}* pendente.`,
        ...(pix ? ["", `Chave Pix: *${pix}*`] : []),
        "",
        `Depois de pagar, envie o comprovante aqui. A ${this.firstName} confere e libera um novo agendamento.`,
      ].join("\n")
    );
    this.state = { step: "idle" };
    await sendPushToProf(this.pid, { title: "💰 Taxa pendente", body: `Uma cliente com taxa de não comparecimento tentou agendar pelo WhatsApp (${this.phone}).` });
    return true;
  }

  async servicos(page = 0) {
    const snap = await dbAdmin.collection("professionals").doc(this.pid).collection("services").get();
    const all = snap.docs
      .map((d: QueryDocumentSnapshot) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }))
      .filter((s: Record<string, unknown>) => s.ativo === true && s.adicional !== true)
      .sort((a: Record<string, unknown>, b: Record<string, unknown>) =>
        ((a.ordem as number) ?? -1) - ((b.ordem as number) ?? -1) || String(a.nome).localeCompare(String(b.nome), "pt-BR"));
    if (all.length === 0) {
      await this.text(`No momento não há serviços para agendar por aqui. Fale com a ${this.firstName}.`);
      this.state = { step: "idle" };
      return;
    }
    const start = page * SERVICES_PAGE;
    const pageItems = all.slice(start, start + SERVICES_PAGE);
    const opts: Option[] = pageItems.map((s: Record<string, unknown>) => ({
      id: `s:${s.id}`,
      title: String(s.nome ?? "Serviço"),
    }));
    if (all.length > start + SERVICES_PAGE) opts.push({ id: "s:mais", title: "Ver mais serviços" });
    const body = numberedText("Qual serviço você deseja?", opts, "Toque em *Ver serviços* ou responda com o número.");
    await this.interactive(listMessage(body, "Ver serviços", opts), opts);
    this.state = { ...this.state, step: "servico", page };
  }

  async freeSlots(pid: string, serviceIds: string[]): Promise<SlotPick[]> {
    const profRef = dbAdmin.collection("professionals").doc(pid);
    const prof = pid === this.pid ? this.prof : (await profRef.get()).data() ?? {};
    const snaps = await Promise.all(serviceIds.map((id) => profRef.collection("services").doc(id).get()));
    if (snaps.some((s) => !s.exists || !s.data()?.ativo)) return [];
    const durationMin = snaps.reduce((sum, s) => sum + serviceAgendaMinutes(s.data() ?? {}, parseServiceDurationMinutes), 0);
    const today = getSaoPauloToday();
    const maxDate = addDaysSaoPaulo(today, prof.agendaConfig?.janelaAgendamentoDias || 30);
    const [slotsSnap, leadsSnap, busy] = await Promise.all([
      profRef.collection("availableSlots").where("data", ">=", today).where("data", "<=", maxDate).get(),
      profRef.collection("leads").where("dataEscolhida", ">=", today).where("dataEscolhida", "<=", maxDate).get(),
      getBusyIntervals(pid, today, maxDate),
    ]);
    const next = computeNextSlots({
      agendaConfig: prof.agendaConfig,
      slots: slotsSnap.docs.map((d: QueryDocumentSnapshot) => ({ id: d.id, ...(d.data() as object) }) as SlotLike),
      leads: leadsSnap.docs.map((d: QueryDocumentSnapshot) => d.data() as LeadLike),
      durationMin,
      slotStepMin: prof.agendaConfig?.duracaoSlot || 30,
      perDay: 3,
      isPast: isTooSoonForPublicBooking,
      busy,
    });
    return next.map((s) => ({ data: s.data, horario: s.horario }));
  }

  // 3 dias × 3 primeiros horários + "Ver outros dias"
  async horarios() {
    const slots = await this.freeSlots(this.state.bookingPid ?? this.pid, this.state.servicoIds ?? []);
    const groups = groupSlots(slots, 3, 3);
    if (groups.length === 0) {
      await this.text(`Não encontrei horários livres para *${this.state.servicoNome}* nos próximos dias. 😕 Responda *4* para falar com a ${this.firstName}.`);
      this.state = { ...this.state, step: "menu", options: menuOptions(this.firstName).map((o) => o.id) };
      return;
    }
    const sections = groups.map((g) => ({ title: dayLabel(g.data), rows: g.horarios.map((h) => ({ id: slotId({ data: g.data, horario: h }), title: `${dayLabel(g.data)} · ${h}` })) }));
    const more: Option = { id: "d:outros", title: "Ver outros dias" };
    sections.push({ title: "Mais opções", rows: [more] });
    const opts = sections.flatMap((s) => s.rows);
    const body = numberedText(`*${this.state.servicoNome}*\nEstes são os próximos horários livres: 🗓️`, opts, "Toque em *Ver horários* ou responda com o número.");
    await this.interactive(listMessage(body, "Ver horários", opts, sections), opts);
    this.state = { ...this.state, step: "horario", ultimoDia: groups[groups.length - 1].data };
  }

  async outrosDias() {
    const slots = await this.freeSlots(this.state.bookingPid ?? this.pid, this.state.servicoIds ?? []);
    const groups = groupSlots(slots, 10, 3, this.state.ultimoDia ?? "");
    if (groups.length === 0) {
      await this.text(`Não há outros dias livres nas próximas semanas. Escolha um dos horários anteriores ou responda *opções*.`);
      return;
    }
    const opts: Option[] = groups.map((g) => ({ id: `d:${g.data}`, title: dayLabel(g.data), description: g.horarios.join(" · ") }));
    const body = numberedText("Qual dia fica melhor para você?", opts, "Toque em *Ver dias* ou responda com o número.");
    await this.interactive(listMessage(body, "Ver dias", opts), opts);
    this.state = { ...this.state, step: "dia" };
  }

  async horariosDoDia(date: string) {
    const slots = await this.freeSlots(this.state.bookingPid ?? this.pid, this.state.servicoIds ?? []);
    const day = slots.filter((s) => s.data === date).slice(0, 3);
    if (day.length === 0) return this.outrosDias();
    const opts: Option[] = day.map((s) => ({ id: slotId(s), title: s.horario }));
    const body = numberedText(`*${formatDateFriendlySaoPaulo(date)}*\nEscolha o horário:`, opts);
    await this.interactive(buttonsMessage(body, opts), opts);
    this.state = { ...this.state, step: "horarioDia" };
  }

  async escolheuHorario(slot: SlotPick) {
    this.state = { ...this.state, slot };
    const nome = this.state.nome ?? (await this.knownName());
    if (!nome) {
      await this.text("Para finalizar, qual é o seu *nome completo*? (nome e sobrenome)");
      this.state = { ...this.state, step: "nome", options: [] };
      return;
    }
    if (!this.state.nome) this.state.usarCadastro = true;
    await this.confirmacao(nome);
  }

  async confirmacao(nome: string) {
    const s = this.state.slot!;
    const opts: Option[] = [
      { id: "c:sim", title: this.state.remarcarDe ? "Confirmar troca" : "Confirmar" },
      { id: "c:trocar", title: "Outro horário" },
      { id: "c:nao", title: "Desistir" },
    ];
    const body = numberedText(
      [
        this.state.remarcarDe ? "Confira a remarcação:" : "Confira o seu agendamento:",
        "",
        `✨ ${this.state.servicoNome}`,
        ...(this.state.servicoInfo ? [`💰 ${this.state.servicoInfo}`] : []),
        `📅 ${formatDateFriendlySaoPaulo(s.data)} às ${s.horario}`,
        `👤 ${maskName(nome)}`,
      ].join("\n"),
      opts
    );
    await this.interactive(buttonsMessage(body, opts), opts);
    this.state = { ...this.state, step: "confirmar" };
  }

  async criar(origin: string) {
    const s = this.state.slot!;
    const res = await fetch(`${origin}/api/bookings/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        professionalId: this.state.bookingPid ?? this.pid,
        servicos: (this.state.servicoIds ?? []).map((id) => ({ id })),
        ...(this.state.usarCadastro ? { usarCadastro: true } : { nome: this.state.nome }),
        telefone: this.phone,
        dataEscolhida: s.data,
        horarioEscolhido: s.horario,
        observacao: "Agendamento feito pelo WhatsApp (atendimento automático).",
        ...(this.state.remarcarDe ? { remarcarDe: this.state.remarcarDe } : {}),
      }),
      signal: AbortSignal.timeout(20_000),
    }).catch(() => null);
    const data = res ? ((await res.json().catch(() => ({}))) as { success?: boolean; error?: string }) : {};
    if (res?.status === 402) { await this.feeBlocks(); return; }
    if (!res || !res.ok || !data.success) {
      const opts: Option[] = [{ id: "c:trocar", title: "Outro horário" }, { id: "m:falar", title: `Falar com a ${this.firstName}`.slice(0, 20) }];
      await this.interactive(buttonsMessage(`⚠️ ${data.error || "Não consegui concluir agora."}`, opts), opts);
      this.state = { ...this.state, step: "confirmar" };
      return;
    }
    const quando = `${formatDateFriendlySaoPaulo(s.data)} às ${s.horario}`;
    await this.text(
      this.state.remarcarDe
        ? `✅ Pronto! Remarcação solicitada para *${quando}*.\nIremos conferir e confirmar por aqui. O horário anterior foi liberado.`
        : `✅ Agendamento solicitado!\n\n✨ ${this.state.servicoNome}\n📅 ${quando}\n\nIremos conferir e confirmar por aqui, aguarde a confirmação. Obrigada! 💕`
    );
    this.state = { step: "idle" };
  }

  async agendamentos(acao: "remarcar" | "cancelar") {
    const ownerRef = dbAdmin.collection("professionals").doc(this.pid);
    const members = await dbAdmin.collection("professionals").where("parentProfessionalId", "==", this.pid).where("role", "==", "team_member").get();
    const pids = [this.pid, ...members.docs.map((d: QueryDocumentSnapshot) => d.id)];
    const phone = await resolvePhone(this.pid, this.phone);
    const snaps = await Promise.all(pids.map((id) => (id === this.pid ? ownerRef : dbAdmin.collection("professionals").doc(id)).collection("leads").where("telefone", "==", phone).get()));
    const leads: AppointmentSource[] = snaps.flatMap((s, i) => s.docs.map((d: QueryDocumentSnapshot) => ({ ...(d.data() as AppointmentSource), id: d.id, pid: pids[i] })));
    const upcoming = splitAppointments(leads, getSaoPauloToday()).upcoming.slice(0, 10) as PublicAppointment[];
    if (upcoming.length === 0) {
      const opts: Option[] = [{ id: "m:agendar", title: "Agendar horário" }, { id: "m:falar", title: `Falar com a ${this.firstName}`.slice(0, 20) }];
      await this.interactive(buttonsMessage("Não encontrei horários marcados para este número. 🤔", opts), opts);
      this.state = { ...this.state, step: "menu" };
      return;
    }
    const opts: Option[] = upcoming.map((a) => ({
      id: `a:${a.pid}:${a.id}`,
      title: `${dayLabel(a.data)} · ${a.horario}`,
      description: `${a.servico}${a.podeAlterar ? "" : " (menos de 12 h)"}`,
    }));
    const body = numberedText(acao === "cancelar" ? "Qual horário você quer *cancelar*?" : "Qual horário você quer *remarcar*?", opts, "Toque em *Ver horários* ou responda com o número.");
    await this.interactive(listMessage(body, "Ver horários", opts), opts);
    this.state = { ...this.state, step: "agendamento", acao };
  }

  async escolheuAgendamento(pid: string, id: string) {
    const snap = await dbAdmin.collection("professionals").doc(pid).collection("leads").doc(id).get();
    const phone = await resolvePhone(this.pid, this.phone);
    const lead = snap.data() as AppointmentSource & { telefone?: string } | undefined;
    if (!lead || lead.telefone !== phone) return this.agendamentos(this.state.acao ?? "remarcar");
    const appt = splitAppointments([{ ...lead, id, pid }], getSaoPauloToday()).upcoming[0];
    if (!appt) return this.agendamentos(this.state.acao ?? "remarcar");
    const quando = `${formatDateFriendlySaoPaulo(appt.data)} às ${appt.horario}`;
    if (!appt.podeAlterar) {
      const opts: Option[] = [{ id: "m:falar", title: `Falar com a ${this.firstName}`.slice(0, 20) }, { id: "m:menu", title: "Voltar às opções" }];
      await this.interactive(buttonsMessage(`Faltam menos de 12 horas para *${quando}*. Para remarcar ou cancelar, fale com a ${this.firstName}.`, opts), opts);
      this.state = { ...this.state, step: "menu" };
      return;
    }
    if (this.state.acao === "cancelar") {
      const opts: Option[] = [{ id: "x:sim", title: "Sim, cancelar" }, { id: "x:nao", title: "Não" }];
      await this.interactive(buttonsMessage(`Cancelar *${appt.servico}* de *${quando}*? O horário fica livre para outra pessoa.`, opts), opts);
      this.state = { ...this.state, step: "cancelar", alvo: { pid, id, quando, servico: appt.servico } };
      return;
    }
    this.state = { ...this.state, remarcarDe: id, bookingPid: pid, servicoIds: appt.servicoIds, servicoNome: appt.servico, servicoInfo: undefined };
    await this.horarios();
  }

  async cancelar() {
    const alvo = this.state.alvo!;
    try {
      const lead = await cancelByCustomer(alvo.pid, alvo.id, await resolvePhone(alvo.pid, this.phone));
      await this.text(`✅ Cancelado. O horário de *${alvo.quando}* foi liberado.\nQuando quiser agendar de novo, é só mandar *agendar*.`);
      await sendPushToProf(alvo.pid, {
        title: `❌ Cancelado pela cliente — ${lead.nome ?? ""}`.trim(),
        body: `${lead.servicoEscolhido ?? "Agendamento"} · ${alvo.quando}. Cancelado pelo WhatsApp; o horário foi liberado.`,
      });
    } catch (err) {
      const msg = err instanceof SelfServiceError ? SELF_SERVICE_ERRORS[err.code]?.message : null;
      await this.text(`⚠️ ${msg || "Não consegui cancelar agora."} Se precisar, responda *opções* e escolha falar com a ${this.firstName}.`);
    }
    this.state = { step: "idle" };
  }
}

// Mensagem da cliente (texto ou toque em lista/botão).
export async function handleBotMessage(msg: IncomingMessage, origin: string) {
  const pid = botOwnerId();
  if (!pid) return;
  const phone = phoneFromWa(msg.waId);
  if (phone.length < 10) return;
  const profSnap = await dbAdmin.collection("professionals").doc(pid).get();
  const prof = profSnap.data() ?? {};
  if (!botAnswers(readBotSettings(prof.roboWhatsapp), phone)) return;

  const ref = stateRef(pid, phone);
  const saved = ((await ref.get()).data() ?? { step: "idle" }) as BotState;
  if (saved.lastMsgId === msg.msgId) return; // a Meta reenviou o mesmo evento
  const now = Date.now();
  if (saved.pausedUntil && saved.pausedUntil > now) {
    await ref.set({ lastMsgId: msg.msgId }, { merge: true });
    return;
  }
  const expired = !saved.updatedAt || now - saved.updatedAt > BOT_STATE_TTL_MS;
  const state: BotState = expired ? { step: "idle" } : { ...saved };
  delete state.pausedUntil;

  const conv = new Conversation(pid, msg.waId, phone, state, prof);
  let choice = msg.choiceId ?? "";
  const text = msg.text ?? "";
  if (!choice && text && conv.state.options?.length && conv.state.step !== "nome") {
    const i = pickByNumber(text, conv.state.options.length);
    if (i !== null) choice = conv.state.options[i];
  }
  const intent = !choice && text ? detectIntent(text) : null;

  try {
    if (intent === "sair") {
      await conv.text("Tudo bem! Quando precisar, é só mandar uma mensagem. 😊");
      conv.state = { step: "idle" };
    } else if (conv.state.step === "nome" && !choice && text && !intent) {
      const nome = normalizeName(text);
      if (!isFullName(nome) || nome.length > 80) await conv.text(`${FULL_NAME_ERROR} Exemplo: *Maria Silva*`);
      else { conv.state = { ...conv.state, nome, usarCadastro: false }; await conv.confirmacao(nome); }
    } else if (intent === "agendar" || choice === "m:agendar") {
      conv.state = { step: "idle" };
      if (!(await conv.feeBlocks())) await conv.servicos(0);
    } else if (intent === "remarcar" || choice === "m:remarcar") {
      conv.state = { step: "idle" };
      await conv.agendamentos("remarcar");
    } else if (intent === "cancelar" || choice === "m:cancelar") {
      conv.state = { step: "idle" };
      await conv.agendamentos("cancelar");
    } else if (choice === "m:falar") {
      await conv.falar();
    } else if (intent === "menu" || choice === "m:menu") {
      await conv.menu();
    } else if (choice === "s:mais") {
      await conv.servicos((conv.state.page ?? 0) + 1);
    } else if (choice.startsWith("s:")) {
      const id = choice.slice(2);
      const svc = (await dbAdmin.collection("professionals").doc(pid).collection("services").doc(id).get()).data();
      if (!svc?.ativo) await conv.servicos(0);
      else {
        conv.state = { ...conv.state, servicoIds: [id], servicoNome: String(svc.nome ?? "Serviço"), servicoInfo: serviceInfo(svc), bookingPid: pid, remarcarDe: undefined };
        await conv.horarios();
      }
    } else if (choice === "d:outros") {
      await conv.outrosDias();
    } else if (/^d:\d{4}-\d{2}-\d{2}$/.test(choice)) {
      await conv.horariosDoDia(choice.slice(2));
    } else if (parseSlotId(choice) && conv.state.servicoIds?.length) {
      await conv.escolheuHorario(parseSlotId(choice)!);
    } else if (choice.startsWith("a:")) {
      const [, apid, aid] = choice.split(":");
      if (apid && aid) await conv.escolheuAgendamento(apid, aid);
    } else if (choice === "c:sim" && conv.state.slot && conv.state.servicoIds?.length) {
      await conv.criar(origin);
    } else if (choice === "c:trocar" && conv.state.servicoIds?.length) {
      await conv.horarios();
    } else if (choice === "c:nao" || choice === "x:nao") {
      await conv.text("Tudo bem, nada foi alterado. Quando precisar, é só mandar uma mensagem. 😊");
      conv.state = { step: "idle" };
    } else if (choice === "x:sim" && conv.state.alvo) {
      await conv.cancelar();
    } else if (conv.state.step !== "idle") {
      // No meio da conversa, mas a resposta não é uma das opções
      await conv.text("Não entendi. 🙂 Toque numa das opções ou responda com o *número*. Para recomeçar, mande *recomeçar*; para encerrar, *sair*.");
    } else {
      return; // fora do robô: a mensagem fica só para a Michele
    }
  } catch (err) {
    console.error("[wa-bot]", (err as { code?: string; message?: string }).code ?? (err as Error).message);
    await conv.text(`⚠️ Tive um problema aqui. Tente de novo em instantes ou responda *opções* e escolha falar com a ${conv.firstName}.`);
    conv.state = { step: "idle" };
  }

  const sentIds = [...(saved.sentIds ?? []), ...conv.sent].slice(-MAX_SENT_IDS);
  await ref.set(stripUndefined({ ...conv.state, updatedAt: Date.now(), lastMsgId: msg.msgId, sentIds }));
}

// Mensagem que a profissional mandou pelo app do celular (coexistência): o robô fica quieto 12 h ali.
export async function handleBusinessEcho(toWaId: string, msgId: string) {
  const pid = botOwnerId();
  if (!pid) return;
  const phone = phoneFromWa(toWaId);
  if (phone.length < 10) return;
  const ref = stateRef(pid, phone);
  const saved = (await ref.get()).data() as BotState | undefined;
  if (saved?.sentIds?.includes(msgId)) return; // mensagem do próprio robô
  await ref.set({ step: "idle", options: [], pausedUntil: Date.now() + BOT_PAUSE_MS, updatedAt: Date.now() }, { merge: true });
}

const stripUndefined = <T extends object>(o: T): T => JSON.parse(JSON.stringify(o));
