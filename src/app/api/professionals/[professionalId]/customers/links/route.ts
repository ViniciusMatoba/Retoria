import { NextRequest, NextResponse } from "next/server";
import { readJson, requireOwner, serverError } from "@/lib/apiOwner";
import { hasFeature } from "@/lib/accountFeatures";
import { validatePhoneLink } from "@/lib/phoneLinks";
import { linkPhones, PhoneLinkError, unlinkPhone } from "@/lib/phoneLinksServer";

type Params = { params: Promise<{ professionalId: string }> };

// POST   { principal, outro }: vincula outro número ao cadastro da cliente (junta agendamentos, notas e brindes).
// DELETE { principal, outro }: desfaz o vínculo (os agendamentos já juntados continuam no principal).
// Novidade ligada só nas contas autorizadas (lib/accountFeatures: "telefonesVinculados").
async function handle(req: NextRequest, { params }: Params, action: "link" | "unlink") {
  const { professionalId } = await params;
  const denied = await requireOwner(req, professionalId);
  if (denied) return denied;
  if (!hasFeature(professionalId, "telefonesVinculados")) return NextResponse.json({ error: "Recurso não disponível." }, { status: 403 });
  const parsed = validatePhoneLink(await readJson(req));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    if (action === "link") {
      const r = await linkPhones(professionalId, parsed.principal, parsed.outro);
      return NextResponse.json({ ok: true, ...r });
    }
    await unlinkPhone(professionalId, parsed.principal, parsed.outro);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof PhoneLinkError) return NextResponse.json({ error: err.message }, { status: err.status });
    return serverError("[customer-links]", err);
  }
}

export const POST = (req: NextRequest, ctx: Params) => handle(req, ctx, "link");
export const DELETE = (req: NextRequest, ctx: Params) => handle(req, ctx, "unlink");
