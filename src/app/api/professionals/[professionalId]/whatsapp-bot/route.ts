import { NextRequest, NextResponse } from "next/server";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { readJson, requireOwner, serverError } from "@/lib/apiOwner";
import { hasFeature } from "@/lib/accountFeatures";
import { readBotSettings, validateBotSettings } from "@/lib/waBot";
import { whatsappConfigured } from "@/lib/whatsappCloud";

// Robô de agendamento pelo WhatsApp (Michele, 27/12/2026): liga/desliga e número de teste.
type Params = { params: Promise<{ professionalId: string }> };

const notEnabled = (id: string) =>
  hasFeature(id, "roboAgendamento") ? null : NextResponse.json({ error: "Recurso não disponível nesta conta." }, { status: 403 });

export async function GET(req: NextRequest, { params }: Params) {
  const { professionalId } = await params;
  const denied = await requireOwner(req, professionalId);
  if (denied) return denied;
  const off = notEnabled(professionalId);
  if (off) return off;
  try {
    const snap = await dbAdmin.collection("professionals").doc(professionalId).get();
    return NextResponse.json(
      { configured: whatsappConfigured(), settings: readBotSettings(snap.data()?.roboWhatsapp) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return serverError("[whatsapp-bot:get]", err);
  }
}

export async function PUT(req: NextRequest, { params }: Params) {
  const { professionalId } = await params;
  const denied = await requireOwner(req, professionalId);
  if (denied) return denied;
  const off = notEnabled(professionalId);
  if (off) return off;
  const parsed = validateBotSettings(await readJson(req));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    await dbAdmin.collection("professionals").doc(professionalId).update({ roboWhatsapp: { ...parsed.data, updatedAt: Date.now() } });
    return NextResponse.json({ ok: true, settings: parsed.data });
  } catch (err) {
    return serverError("[whatsapp-bot:put]", err);
  }
}
