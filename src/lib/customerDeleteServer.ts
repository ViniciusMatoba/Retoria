// Excluir cliente (novidade da Michele, 16/12/2026, chave `excluirCliente`). Só no servidor.
// Decisão do usuário: apaga o cadastro E os agendamentos da cliente (cadastros falsos).
// Ordem: para cada agendamento, libera o horário (se ainda segura) e tira o evento do Google; depois apaga
// o agendamento, o índice de horários e o índice da conta da cliente. Por fim, cadastro, notas e números vinculados.

import type { QueryDocumentSnapshot, WriteBatch } from "firebase-admin/firestore";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { releaseLeadSlots } from "@/lib/leadSync";
import { deleteCalendarEvent } from "@/lib/googleCalendar";
import { occupiesTime } from "@/lib/leadStatus";

const BATCH_LIMIT = 400;
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");

export async function deleteCustomer(professionalId: string, phone: string) {
  const prof = dbAdmin.collection("professionals").doc(professionalId);
  const [leadsSnap, customersSnap, aliasesSnap] = await Promise.all([
    prof.collection("leads").get(),
    prof.collection("customers").get(),
    prof.collection("phoneAliases").where("principal", "==", phone).get(),
  ]);
  const leads = leadsSnap.docs.filter((d: QueryDocumentSnapshot) => digits(d.data().telefone) === phone);
  const customers = customersSnap.docs.filter((d: QueryDocumentSnapshot) => digits(d.data().telefone) === phone);

  for (const d of leads) {
    const lead = d.data();
    if (occupiesTime(lead)) {
      try { await releaseLeadSlots(professionalId, d.id); } catch (err) { console.warn("[customer-delete] horário não liberado", d.id, (err as Error).message); }
    }
    if (lead.calendarEventId) {
      try { await deleteCalendarEvent(professionalId, lead.calendarEventId); } catch (err) { console.warn("[customer-delete] evento do Google não removido", d.id, (err as Error).message); }
    }
  }

  const writes: ((b: WriteBatch) => void)[] = [];
  leads.forEach((d: QueryDocumentSnapshot) => {
    writes.push((b) => b.delete(d.ref));
    writes.push((b) => b.delete(prof.collection("slotBookings").doc(d.id)));
    const uid = d.data().customerUid;
    if (uid) writes.push((b) => b.delete(dbAdmin.collection("customerAccounts").doc(uid).collection("bookings").doc(d.id)));
  });
  customers.forEach((d: QueryDocumentSnapshot) => writes.push((b) => b.delete(d.ref)));
  aliasesSnap.docs.forEach((d: QueryDocumentSnapshot) => writes.push((b) => b.delete(d.ref)));
  writes.push((b) => b.delete(prof.collection("customerNotes").doc(phone)));

  for (let i = 0; i < writes.length; i += BATCH_LIMIT) {
    const batch = dbAdmin.batch();
    writes.slice(i, i + BATCH_LIMIT).forEach((w) => w(batch));
    await batch.commit();
  }
  return { agendamentos: leads.length, cadastros: customers.length };
}
