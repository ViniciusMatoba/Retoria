// Números vinculados (servidor). Guardados em professionals/{pid}/phoneAliases/{outro} = { principal }.
// Escrita só pelo Admin SDK (regras do Firestore negam o cliente por padrão).
import { FieldValue, type QueryDocumentSnapshot, type WriteBatch } from "firebase-admin/firestore";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { clientKey } from "@/lib/gifts";
import { isPhoneDigits, mergeNotes, MAX_OUTROS_TELEFONES } from "@/lib/phoneLinks";

export class PhoneLinkError extends Error {
  constructor(message: string, public status = 409) { super(message); }
}

const BATCH_LIMIT = 400;
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const profRef = (pid: string) => dbAdmin.collection("professionals").doc(pid);

// Número principal da cliente para este telefone (o próprio telefone, se não estiver vinculado).
export async function resolvePhone(professionalId: string, phoneDigits: string): Promise<string> {
  if (!professionalId || !isPhoneDigits(phoneDigits)) return phoneDigits;
  try {
    const snap = await profRef(professionalId).collection("phoneAliases").doc(phoneDigits).get();
    const principal = snap.exists ? digits(snap.data()?.principal) : "";
    return isPhoneDigits(principal) ? principal : phoneDigits;
  } catch {
    return phoneDigits; // falha aberta: segue com o número digitado
  }
}

async function commit(writes: ((b: WriteBatch) => void)[]) {
  for (let i = 0; i < writes.length; i += BATCH_LIMIT) {
    const batch = dbAdmin.batch();
    writes.slice(i, i + BATCH_LIMIT).forEach((w) => w(batch));
    await batch.commit();
  }
}

// Vincula `outro` ao cadastro de `principal`: agendamentos, notas e brindes do outro número passam para o principal.
export async function linkPhones(professionalId: string, principal: string, outro: string) {
  const prof = profRef(professionalId);
  const aliases = prof.collection("phoneAliases");
  const [aliasOutro, aliasPrincipal, aliasesOfOutro, customersSnap, leadsSnap] = await Promise.all([
    aliases.doc(outro).get(),
    aliases.doc(principal).get(),
    aliases.where("principal", "==", outro).limit(1).get(),
    prof.collection("customers").get(),
    prof.collection("leads").get(),
  ]);
  if (aliasOutro.exists) throw new PhoneLinkError("Este número já está vinculado a um cadastro.");
  if (aliasPrincipal.exists) throw new PhoneLinkError("Este cadastro é um número vinculado a outra cliente.");
  if (!aliasesOfOutro.empty) throw new PhoneLinkError("Este número tem outros números vinculados. Desvincule-os primeiro.");

  const principalCustomers = customersSnap.docs.filter((d: QueryDocumentSnapshot) => digits(d.data().telefone) === principal);
  const outroCustomers = customersSnap.docs.filter((d: QueryDocumentSnapshot) => digits(d.data().telefone) === outro);
  const principalLeads = leadsSnap.docs.filter((d: QueryDocumentSnapshot) => digits(d.data().telefone) === principal);
  const outroLeads = leadsSnap.docs.filter((d: QueryDocumentSnapshot) => digits(d.data().telefone) === outro);
  if (principalCustomers.length === 0 && principalLeads.length === 0) throw new PhoneLinkError("Cliente não encontrada.", 404);

  const atuais: string[] = principalCustomers.flatMap((d: QueryDocumentSnapshot) => (d.data().outrosTelefones as string[] | undefined) ?? []);
  if (new Set([...atuais, outro]).size > MAX_OUTROS_TELEFONES) throw new PhoneLinkError(`No máximo ${MAX_OUTROS_TELEFONES} outros números por cliente.`, 400);

  const nome: string =
    (principalCustomers[0]?.data().nome as string | undefined) ||
    (principalLeads[0]?.data().nome as string | undefined) ||
    (outroCustomers[0]?.data().nome as string | undefined) ||
    "";

  const now = FieldValue.serverTimestamp();
  const writes: ((b: WriteBatch) => void)[] = [];

  outroLeads.forEach((d: QueryDocumentSnapshot) =>
    writes.push((b) => b.update(d.ref, { telefone: principal, telefoneUsado: outro, ...(nome ? { nome } : {}), updatedAt: now }))
  );
  outroCustomers.forEach((d: QueryDocumentSnapshot) => writes.push((b) => b.delete(d.ref)));
  if (principalCustomers.length > 0) {
    principalCustomers.forEach((d: QueryDocumentSnapshot) =>
      writes.push((b) => b.update(d.ref, { outrosTelefones: FieldValue.arrayUnion(outro), updatedAt: now }))
    );
  } else {
    const ref = prof.collection("customers").doc(`phone_${principal}`);
    writes.push((b) => b.set(ref, { nome, telefone: principal, customerUid: null, outrosTelefones: [outro], updatedAt: now }, { merge: true }));
  }

  // Notas: junta as duas no número principal
  const [notesPrincipal, notesOutro] = await Promise.all([
    prof.collection("customerNotes").doc(principal).get(),
    prof.collection("customerNotes").doc(outro).get(),
  ]);
  if (notesOutro.exists) {
    const merged = mergeNotes(String(notesPrincipal.data()?.notas ?? ""), String(notesOutro.data()?.notas ?? ""));
    writes.push((b) => b.set(prof.collection("customerNotes").doc(principal), { notas: merged, updatedAt: new Date() }));
    writes.push((b) => b.delete(notesOutro.ref));
  }

  // Brindes: a entrega registrada no outro número passa para o principal (um brinde por campanha)
  const oldKey = clientKey(outro, nome);
  const newKey = clientKey(principal, nome);
  if (oldKey && newKey && oldKey !== newKey) {
    const campaigns = await prof.collection("giftCampaigns").get();
    await Promise.all(campaigns.docs.map(async (c: QueryDocumentSnapshot) => {
      const [oldDel, newDel] = await Promise.all([
        c.ref.collection("deliveries").doc(oldKey).get(),
        c.ref.collection("deliveries").doc(newKey).get(),
      ]);
      if (!oldDel.exists) return;
      if (!newDel.exists) writes.push((b) => b.set(c.ref.collection("deliveries").doc(newKey), { ...oldDel.data(), key: newKey }));
      writes.push((b) => b.delete(oldDel.ref));
    }));
  }

  writes.push((b) => b.set(aliases.doc(outro), { principal, criadoEm: Date.now() }));
  await commit(writes);
  return { nome, agendamentosMovidos: outroLeads.length };
}

// Desfaz o vínculo: novos agendamentos por esse número voltam a ser outro cadastro. Os antigos continuam no principal.
export async function unlinkPhone(professionalId: string, principal: string, outro: string) {
  const prof = profRef(professionalId);
  const alias = await prof.collection("phoneAliases").doc(outro).get();
  if (!alias.exists || digits(alias.data()?.principal) !== principal) throw new PhoneLinkError("Este número não está vinculado a este cadastro.", 404);
  const customersSnap = await prof.collection("customers").where("outrosTelefones", "array-contains", outro).get();
  const writes: ((b: WriteBatch) => void)[] = [(b) => b.delete(alias.ref)];
  customersSnap.docs.forEach((d: QueryDocumentSnapshot) =>
    writes.push((b) => b.update(d.ref, { outrosTelefones: FieldValue.arrayRemove(outro), updatedAt: FieldValue.serverTimestamp() }))
  );
  await commit(writes);
}

// Troca do número principal (Editar cadastro): os números vinculados passam a apontar para o novo principal.
export async function movePrincipal(professionalId: string, oldPrincipal: string, newPrincipal: string, writes: ((b: WriteBatch) => void)[]) {
  const snap = await profRef(professionalId).collection("phoneAliases").where("principal", "==", oldPrincipal).get();
  snap.docs.forEach((d: QueryDocumentSnapshot) => writes.push((b) => b.update(d.ref, { principal: newPrincipal })));
}

export async function isLinkedPhone(professionalId: string, phoneDigits: string) {
  if (!isPhoneDigits(phoneDigits)) return false;
  return (await profRef(professionalId).collection("phoneAliases").doc(phoneDigits).get()).exists;
}
