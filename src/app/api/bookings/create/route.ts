import { after, NextRequest, NextResponse } from "next/server";
import { dbAdmin, authAdmin } from "@/lib/firebaseAdmin";
import { FieldValue } from "firebase-admin/firestore";
import {
  timeToMinutes,
  minutesToTime,
  isPastDateTimeSaoPaulo,
  isTooSoonForPublicBooking,
  formatDateFriendlySaoPaulo,
} from "@/lib/timezone";
import { buildCustomerBookingIndex } from "@/lib/leadTypes";
import { isRateLimited } from "@/lib/rateLimit";
import { sendPushToProf } from "@/lib/sendPush";
import { isFullName, normalizeName, maskName, FULL_NAME_ERROR } from "@/lib/nameUtils";
import { serviceAgendaMinutes } from "@/lib/serviceAddons";
import { hasFeature } from "@/lib/accountFeatures";
import { resolvePhone } from "@/lib/phoneLinksServer";
import { checkBrazilPhone } from "@/lib/phoneCheck";
import { artPublicPath, artStoragePath, clampQuantity, isValidArtFileId, lineName, lineTotal, wantsArtPhoto } from "@/lib/serviceExtras";
import { parseServiceDurationMinutes, overlapsActiveLead, overlapsBusy, type LeadLike } from "@/lib/availability";
import { getBusyIntervals } from "@/lib/googleCalendar";
import { syncLeadEvent } from "@/lib/leadSync";
import { findPendingFee } from "@/lib/noShowFeeServer";
import { brl, readNoShowFeeSettings } from "@/lib/leadStatus";
import {
  afterCustomerCancellation,
  readChangeableLead,
  SELF_SERVICE_ERRORS,
  SelfServiceError,
  writeCustomerCancellation,
} from "@/lib/customerSelfService";

export async function POST(req: NextRequest) {
  if (!dbAdmin || !authAdmin) {
    return NextResponse.json(
      { error: "Erro de configuração no servidor: As credenciais do Firebase Admin não puderam ser carregadas." },
      { status: 500 }
    );
  }

  // Rate limiting: 10 bookings por IP por minuto, 30 por profissional por hora
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim()
    ?? req.headers.get("x-real-ip")
    ?? "unknown";

  if (isRateLimited(`booking:ip:${ip}`, 10, 60_000)) {
    return NextResponse.json(
      { error: "Muitas solicitações. Aguarde um momento e tente novamente." },
      { status: 429 }
    );
  }

  try {
    // Resolve customerUid do token Bearer (server-side only, nunca do body)
    let customerUid: string | null = null;
    const authHeader = req.headers.get("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
      // Header presente: token DEVE ser válido. Token inválido ou expirado → 401.
      // Isso evita que um usuário autenticado pense que o agendamento está vinculado
      // à sua conta quando na verdade o token expirou e seria criado de forma anônima.
      try {
        const decoded = await authAdmin.verifyIdToken(authHeader.slice(7));
        customerUid = decoded.uid;
      } catch {
        return NextResponse.json(
          { error: "Sessão expirada. Faça login novamente para vincular o agendamento à sua conta." },
          { status: 401 }
        );
      }
    }
    // Sem header Authorization → agendamento anônimo permitido (customerUid = null)

    const body = await req.json();

    // 1. Strict payload validation
    const allowedKeys = ["professionalId", "servicos", "serviceId", "nome", "telefone", "dataEscolhida", "horarioEscolhido", "observacao", "usarCadastro", "remarcarDe", "fotoArteId"];
    const payloadKeys = Object.keys(body);
    const hasExtraKeys = payloadKeys.some(k => !allowedKeys.includes(k));

    if (hasExtraKeys) {
      return NextResponse.json({ error: "Payload inválido. Campos extras não permitidos." }, { status: 400 });
    }

    const { professionalId, nome, telefone, dataEscolhida, horarioEscolhido, observacao } = body;
    // Cliente reconhecido pelo telefone: usa o nome já cadastrado com este profissional
    const useRegistered = body.usarCadastro === true;
    // Remarcação pela cliente: id do agendamento atual, que é cancelado na mesma transação (regra das 12 h)
    const remarcarDe: string | null = body.remarcarDe == null ? null : body.remarcarDe;
    if (remarcarDe !== null && (typeof remarcarDe !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(remarcarDe))) {
      return NextResponse.json({ error: "Dados inválidos ou ausentes." }, { status: 400 });
    }

    // Aceita novo formato (servicos[]) ou legado (serviceId string)
    let servicosInput: { id: string; quantidade?: unknown }[] = [];
    if (Array.isArray(body.servicos) && body.servicos.length > 0) {
      servicosInput = body.servicos;
    } else if (typeof body.serviceId === "string" && body.serviceId) {
      servicosInput = [{ id: body.serviceId }];
    }

    if (servicosInput.length === 0 || servicosInput.length > 10) {
      return NextResponse.json({ error: "Selecione entre 1 e 10 serviços." }, { status: 400 });
    }
    if (!servicosInput.every(s => typeof s.id === "string" && s.id.trim().length > 0)) {
      return NextResponse.json({ error: "Dados de serviço inválidos." }, { status: 400 });
    }
    // Deduplica mantendo ordem
    const servicoIds = [...new Map(servicosInput.map(s => [s.id, s])).keys()];
    // Quantidade por serviço (ex.: 3 unhas); só vale para serviço que cobra por quantidade (conferido abaixo)
    const quantidadePedida = new Map(servicosInput.map(s => [s.id, s.quantidade]));
    // Foto da arte já enviada por /api/bookings/art-photo
    const fotoArteId: string | null = body.fotoArteId == null ? null : body.fotoArteId;
    if (fotoArteId !== null && !isValidArtFileId(fotoArteId)) {
      return NextResponse.json({ error: "Foto da arte inválida." }, { status: 400 });
    }

    // Type validation
    if (
      typeof professionalId !== "string" || !professionalId ||
      (typeof nome !== "string" && !useRegistered) ||
      typeof telefone !== "string" ||
      typeof dataEscolhida !== "string" ||
      typeof horarioEscolhido !== "string"
    ) {
      return NextResponse.json({ error: "Dados inválidos ou ausentes." }, { status: 400 });
    }

    // Characters limits
    const typedNome = useRegistered ? "" : normalizeName(nome);
    if (!useRegistered) {
      if (typedNome.length > 80) {
        return NextResponse.json({ error: "O nome deve ter no máximo 80 caracteres." }, { status: 400 });
      }
      if (!isFullName(typedNome)) {
        return NextResponse.json({ error: FULL_NAME_ERROR }, { status: 400 });
      }
    }

    const typedPhone = telefone.replace(/\D/g, "");
    if (typedPhone.length < 10 || typedPhone.length > 20) {
      return NextResponse.json({ error: "O telefone deve ter entre 10 e 20 dígitos." }, { status: 400 });
    }
    // Conferência do WhatsApp (novidade da Michele): recusa DDD inexistente e número inventado
    if (hasFeature(professionalId, "validarTelefone")) {
      const check = checkBrazilPhone(typedPhone);
      if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
    }
    // Outro número da mesma cliente (Clientes → outros números): o agendamento fica no número principal
    const formattedPhone = await resolvePhone(professionalId, typedPhone);

    const trimmedObservacao = (observacao || "").trim();
    if (trimmedObservacao.length > 500) {
      return NextResponse.json({ error: "A observação deve ter no máximo 500 caracteres." }, { status: 400 });
    }

    // Rate limiting por profissional: 30 bookings por hora
    if (isRateLimited(`booking:prof:${professionalId}`, 30, 3_600_000)) {
      return NextResponse.json(
        { error: "Agenda temporariamente indisponível. Tente novamente em breve." },
        { status: 429 }
      );
    }

    // Date/time format validation (YYYY-MM-DD and HH:MM)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataEscolhida) || !/^\d{2}:\d{2}$/.test(horarioEscolhido)) {
      return NextResponse.json({ error: "Formato de data ou horário inválido." }, { status: 400 });
    }

    // Future validation
    if (isPastDateTimeSaoPaulo(dataEscolhida, horarioEscolhido)) {
      return NextResponse.json({ error: "Este horário já passou. Por favor, escolha um horário futuro." }, { status: 400 });
    }
    // Antecedência mínima (2h): impede agendar um horário que começa daqui a pouco
    if (isTooSoonForPublicBooking(dataEscolhida, horarioEscolhido)) {
      return NextResponse.json(
        { error: "Este horário exige pelo menos 2 horas de antecedência. Escolha um horário mais adiante ou peça outras opções ao profissional." },
        { status: 400 }
      );
    }

    // Taxa de não comparecimento pendente: só agenda depois que o profissional der baixa
    const pendingFee = await findPendingFee(professionalId, formattedPhone);
    if (pendingFee) {
      return NextResponse.json(
        {
          error: `Existe uma taxa de não comparecimento de ${brl(pendingFee.valor)} pendente. Envie o comprovante ao profissional; depois da baixa você poderá agendar.`,
          taxaPendente: {
            valor: pendingFee.valor,
            chavePix: readNoShowFeeSettings((await dbAdmin.collection("professionals").doc(professionalId).get()).data()?.taxaNaoComparecimento).chavePix,
          },
        },
        { status: 402 }
      );
    }

    // Horários ocupados no Google Agenda do profissional (falha aberta: null = não bloqueia)
    const busyDay = await getBusyIntervals(professionalId, dataEscolhida, dataEscolhida);

    // 2. Tenta vincular o agendamento a uma conta de cliente existente via número de telefone
    if (!customerUid) {
      try {
        const customersRef = dbAdmin.collection("customerAccounts");
        let querySnap = await customersRef.where("phone", "==", typedPhone).limit(1).get();
        if (!querySnap.empty) {
          customerUid = querySnap.docs[0].id;
        } else {
          const formattedFriendly = `(${typedPhone.slice(0, 2)}) ${typedPhone.slice(2, 7)}-${typedPhone.slice(7)}`;
          querySnap = await customersRef.where("phone", "==", formattedFriendly).limit(1).get();
          if (!querySnap.empty) {
            customerUid = querySnap.docs[0].id;
          }
        }
      } catch (err) {
        console.error("Error looking up customer by phone:", err);
      }
    }

    // 3. Transaction safe booking
    const result = await dbAdmin.runTransaction(async (transaction: any) => {
      // Read professional
      const profRef = dbAdmin.collection("professionals").doc(professionalId);
      const profSnap = await transaction.get(profRef);
      if (!profSnap.exists) {
        throw new Error("professional-not-found");
      }
      const profData = profSnap.data();

      // Remarcação: o agendamento atual precisa ser desta cliente (mesmo telefone), estar ativo e a 12 h ou mais
      const oldTarget = remarcarDe
        ? await readChangeableLead(transaction, professionalId, remarcarDe, formattedPhone, Date.now())
        : null;

      // Telefone amarrado ao nome (por profissional): se já existe cliente com este telefone,
      // o nome cadastrado prevalece sobre o digitado. Cadastros antigos sem nome completo são atualizados.
      const knownCustomerSnap = await transaction.get(
        profRef.collection("customers").where("telefone", "==", formattedPhone).limit(1)
      );
      const knownNome = knownCustomerSnap.empty ? null : (knownCustomerSnap.docs[0].data().nome as string | undefined);
      const knownFullName = !!knownNome && isFullName(knownNome);
      if (useRegistered && !knownFullName) throw new Error("known-customer-missing");
      const trimmedNome = knownFullName ? normalizeName(knownNome as string) : typedNome;
      const slotDuration = profData?.agendaConfig?.duracaoSlot || 30;

      // Read all services
      const serviceSnaps = await Promise.all(
        servicoIds.map(id => transaction.get(profRef.collection("services").doc(id)))
      );
      for (const snap of serviceSnaps) {
        if (!snap.exists || !snap.data()?.ativo) throw new Error("service-not-found-or-inactive");
      }
      // Adicionais (Francesinha etc.) só entram junto com um serviço principal
      if (serviceSnaps.every(snap => snap.data()?.adicional === true)) throw new Error("only-addons");

      // Novidades por conta (lib/accountFeatures): membro de equipe usa a conta do dono
      const featureOwner = (profData?.parentProfessionalId as string | undefined) || professionalId;
      const qtyOn = hasFeature(featureOwner, "quantidadePorServico");

      const servicosEnriquecidos = serviceSnaps.map((snap, i) => {
        const d = snap.data()!;
        const base = { nome: d.nome as string, preco: (d.preco ?? null) as number | null, cobrarPorQuantidade: qtyOn && d.cobrarPorQuantidade === true, unidadeQuantidade: d.unidadeQuantidade, quantidadeMax: d.quantidadeMax };
        const quantidade = clampQuantity(base, quantidadePedida.get(servicoIds[i]));
        return {
          id: servicoIds[i],
          nome: lineName(base, quantidade),
          preco: base.preco == null ? null : lineTotal(base, quantidade),
          exibirPreco: (d.exibirPreco ?? true) as boolean,
          duracaoEstimada: (d.duracaoEstimada || "30 min") as string,
          duracaoMin: serviceAgendaMinutes(d, parseServiceDurationMinutes),
          ...(base.cobrarPorQuantidade ? { quantidade, precoUnitario: base.preco } : {}),
        };
      });
      // Foto da arte: só na conta autorizada e quando algum serviço escolhido pede a foto
      const fotoArte = fotoArteId && hasFeature(featureOwner, "fotoArte") && serviceSnaps.some(snap => wantsArtPhoto(snap.data() ?? {}))
        ? { fotoArteUrl: artPublicPath(professionalId, fotoArteId), fotoArteStoragePath: artStoragePath(professionalId, fotoArteId) }
        : {};

      const duration = servicosEnriquecidos.reduce((sum, s) => sum + s.duracaoMin, 0);
      const valorTotal = servicosEnriquecidos.reduce((sum, s) => sum + (s.preco ?? 0), 0);
      const servicoEscolhido = servicosEnriquecidos.map(s => s.nome).join(" + ");
      const serviceId = servicoIds[0]; // compatibilidade legada

      const startMin = timeToMinutes(horarioEscolhido);
      const endMin = startMin + duration;
      const horarioFim = minutesToTime(endMin);

      // Query all slots for this professional on the chosen date to apply overlap formula
      const slotsRef = profRef.collection("availableSlots");
      const slotsSnap = await transaction.get(slotsRef.where("data", "==", dataEscolhida));
      
      if (overlapsBusy(busyDay, dataEscolhida, startMin, endMin)) {
        throw new Error("slot-busy-external");
      }

      // Agendamentos ativos do dia: protege contra slots desatualizados que ainda aparecem como livres
      const dayLeadsSnap = await transaction.get(profRef.collection("leads").where("dataEscolhida", "==", dataEscolhida));
      // Na remarcação, o agendamento que está sendo trocado não conta como ocupado
      const dayLeads = dayLeadsSnap.docs.filter((d: { id: string }) => d.id !== remarcarDe).map((d: any) => d.data() as LeadLike);
      if (overlapsActiveLead(dayLeads, dataEscolhida, startMin, endMin, slotDuration)) {
        throw new Error("slot-already-booked");
      }

      const allSlots = slotsSnap.docs.map((doc: any) => ({
        ref: doc.ref,
        id: doc.id,
        ...doc.data()
      })) as Array<{ ref: FirebaseFirestore.DocumentReference; id: string; data: string; horario: string; disponivel: boolean }>;

      // Overlap formula: slotInicio < agendamentoFim && slotFim > agendamentoInicio
      const overlappingSlots = allSlots.filter(slot => {
        const slotInicio = timeToMinutes(slot.horario);
        const slotFim = slotInicio + slotDuration;
        return slotInicio < endMin && slotFim > startMin;
      });

      // Sort by start time to verify sequential coverage
      overlappingSlots.sort((a, b) => timeToMinutes(a.horario) - timeToMinutes(b.horario));

      // Validate coverage: do the slots cover the entire range [startMin, endMin) without gaps?
      let isCovered = false;
      if (overlappingSlots.length > 0) {
        const firstSlotStart = timeToMinutes(overlappingSlots[0].horario);
        const lastSlot = overlappingSlots[overlappingSlots.length - 1];
        const lastSlotEnd = timeToMinutes(lastSlot.horario) + slotDuration;

        if (firstSlotStart <= startMin && lastSlotEnd >= endMin) {
          let hasGap = false;
          for (let i = 0; i < overlappingSlots.length - 1; i++) {
            const currentEnd = timeToMinutes(overlappingSlots[i].horario) + slotDuration;
            const nextStart = timeToMinutes(overlappingSlots[i+1].horario);
            if (currentEnd < nextStart) {
              hasGap = true;
              break;
            }
          }
          if (!hasGap) {
            isCovered = true;
          }
        }
      }

      if (!isCovered) {
        throw new Error("slot-not-found");
      }

      // Check slot availability
      // Na remarcação para o mesmo dia, os horários presos pelo agendamento antigo contam como livres
      const old = oldTarget?.lead;
      const oldStart = old && old.dataEscolhida === dataEscolhida ? timeToMinutes(old.horarioInicio ?? old.horarioEscolhido) : null;
      const oldEnd = oldStart === null ? null : old!.horarioFim ? timeToMinutes(old!.horarioFim) : oldStart + (old!.duracaoAgendamento || slotDuration);
      const heldByOld = (slot: { horario: string }) => {
        if (oldStart === null || oldEnd === null) return false;
        const sStart = timeToMinutes(slot.horario);
        return sStart < oldEnd && sStart + slotDuration > oldStart;
      };
      const anyUnavailable = overlappingSlots.some(s => !s.disponivel && !heldByOld(s));
      if (anyUnavailable) {
        throw new Error("slot-already-booked");
      }

      // Create Lead
      const newLeadRef = profRef.collection("leads").doc();
      const leadPayload: Record<string, unknown> = {
        professionalId,
        nome: trimmedNome,
        telefone: formattedPhone,
        ...(typedPhone !== formattedPhone ? { telefoneUsado: typedPhone } : {}),
        servicoEscolhido,
        serviceId,
        servicos: servicosEnriquecidos,
        valorTotal,
        dataEscolhida,
        horarioEscolhido,
        observacao: trimmedObservacao,
        ...fotoArte,
        status: "Novo",
        origem: "web-slug",
        duracaoAgendamento: duration,
        horarioInicio: horarioEscolhido,
        horarioFim,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...(customerUid ? { customerUid } : {}),
        ...(remarcarDe ? { remarcadoDe: remarcarDe } : {}),
      };

      transaction.set(newLeadRef, leadPayload);

      if (oldTarget && remarcarDe) {
        writeCustomerCancellation(transaction, oldTarget, { remarcadoPara: newLeadRef.id });
        // Sem o índice, afterCustomerCancellation libera só os horários antigos que o novo agendamento não usa
        transaction.delete(profRef.collection("slotBookings").doc(remarcarDe));
      }

      // Se autenticado: atualiza perfil do cliente e grava índice do agendamento para ele
      if (customerUid) {
        // Sincroniza dados de contato no perfil de cliente (customerAccounts)
        const customerRef = dbAdmin.collection("customerAccounts").doc(customerUid);
        transaction.set(customerRef, {
          name: trimmedNome,
          phone: typedPhone,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });

        const bookingIndexRef = dbAdmin
          .collection("customerAccounts").doc(customerUid)
          .collection("bookings").doc(newLeadRef.id);
        const now = FieldValue.serverTimestamp();
        transaction.set(bookingIndexRef, buildCustomerBookingIndex({
          bookingId: newLeadRef.id,
          professionalId,
          professionalName: profData?.nome ?? profData?.nomeNegocio ?? "",
          professionalSlug: profData?.slugPublico ?? "",
          serviceName: servicoEscolhido,
          date: dataEscolhida,
          startTime: horarioEscolhido,
          endTime: horarioFim,
          status: "Novo",
          createdAt: now,
          updatedAt: now,
        }));
      }

      // Grava relacionamento do cliente na subcoleção do profissional (para gestão e futuros contatos)
      const customerId = customerUid || `phone_${formattedPhone}`;
      const customerRelRef = dbAdmin
        .collection("professionals").doc(professionalId)
        .collection("customers").doc(customerId);
      transaction.set(customerRelRef, {
        nome: trimmedNome,
        telefone: formattedPhone,
        customerUid: customerUid || null,
        lastBookingId: newLeadRef.id,
        lastBookingDate: dataEscolhida,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      // Mark slots as unavailable — sem bookingId/ocupacaoTipo (SEC-005)
      overlappingSlots.forEach((slot) => {
        transaction.update(slot.ref, {
          disponivel: false,
          updatedAt: new Date(),
        });
      });

      // Índice privado: leadId → slotIds (Admin SDK only, sem exposição pública)
      const slotBookingsRef = dbAdmin
        .collection("professionals").doc(professionalId)
        .collection("slotBookings").doc(newLeadRef.id);
      transaction.set(slotBookingsRef, {
        slotIds: overlappingSlots.map(s => s.id),
        updatedAt: new Date(),
      });

      return {
        leadId: newLeadRef.id, horarioFim, profData, serviceNome: servicoEscolhido, nome: trimmedNome,
        oldWhen: old ? `${formatDateFriendlySaoPaulo(old.dataEscolhida)} às ${old.horarioInicio ?? old.horarioEscolhido}` : null,
      };
    });

    // Remarcação: libera os horários do agendamento antigo e remove o evento dele do Google Agenda
    if (remarcarDe) await afterCustomerCancellation(professionalId, remarcarDe);

    // Evento provisório no Google Agenda — falha silenciosa, não bloqueia a reserva
    try {
      await syncLeadEvent(professionalId, result.leadId);
    } catch (calErr) {
      console.warn("[booking] Falha ao criar evento provisório:", calErr);
    }

    // Notificação push depois da resposta. Com after() a função não é congelada antes de o aviso sair.
    const dataFriendly = formatDateFriendlySaoPaulo(dataEscolhida);
    const pushTitle = result.oldWhen
      ? `🔁 Remarcado pela cliente — ${result.nome}`
      : `📅 Novo agendamento — ${result.nome}`;
    const pushBody = result.oldWhen
      ? `${result.serviceNome} · de ${result.oldWhen} para ${dataFriendly} às ${horarioEscolhido}`
      : `${result.serviceNome} · ${dataFriendly} às ${horarioEscolhido}`;
    after(() => sendPushToProf(professionalId, { title: pushTitle, body: pushBody }));

    return NextResponse.json({
      success: true, leadId: result.leadId, horarioFim: result.horarioFim, nome: maskName(result.nome),
      remarcado: !!result.oldWhen,
    });

  } catch (err: any) {
    if (err instanceof SelfServiceError) {
      const e = SELF_SERVICE_ERRORS[err.code] ?? { status: 400, message: "Não foi possível remarcar." };
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    console.error("Booking api transaction error:", err);
    let friendlyMessage = "Erro ao criar agendamento. Tente novamente.";
    const errMsg = err?.message;
    if (errMsg === "professional-not-found") {
      friendlyMessage = "Profissional não encontrado.";
    } else if (errMsg === "service-not-found-or-inactive") {
      friendlyMessage = "Serviço não está mais ativo ou não foi encontrado.";
    } else if (errMsg === "only-addons") {
      friendlyMessage = "Escolha ao menos um serviço principal junto com os adicionais.";
    } else if (errMsg === "slot-not-found") {
      friendlyMessage = "Um ou mais horários no intervalo selecionado não estão disponíveis na agenda.";
    } else if (errMsg === "known-customer-missing") {
      friendlyMessage = "Não encontramos seu cadastro. Informe seu nome completo.";
    } else if (errMsg === "slot-busy-external") {
      friendlyMessage = "Este horário não está mais disponível. Escolha outro horário.";
    } else if (errMsg === "slot-already-booked") {
      friendlyMessage = "Desculpe, este período já foi reservado por outro cliente.";
    }
    return NextResponse.json({ error: friendlyMessage }, { status: 400 });
  }
}
