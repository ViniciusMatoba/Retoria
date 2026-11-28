import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getApp } from "firebase-admin/app";
import { getStorage } from "firebase-admin/storage";
import { dbAdmin } from "@/lib/firebaseAdmin";
import { hasFeature } from "@/lib/accountFeatures";
import { isRateLimited } from "@/lib/rateLimit";
import { ART_MAX_BYTES, artPublicPath, artStoragePath, isValidProfessionalId, sniffImageType } from "@/lib/serviceExtras";

// Foto da arte enviada pela cliente na página pública (novidade "fotoArte", só nas contas autorizadas).
// Sem login: protegida por limite de envios, tipo conferido pela assinatura do arquivo e tamanho máximo.
// Grava no Storage pelo Admin SDK e devolve o id; o link curto /arte/{prof}/{id} vai na mensagem do WhatsApp.
export async function POST(req: NextRequest) {
  if (!dbAdmin) return NextResponse.json({ error: "Erro de configuração no servidor." }, { status: 500 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  if (isRateLimited(`art-photo:${ip}`, 6, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Muitos envios seguidos. Aguarde alguns minutos." }, { status: 429 });
  }

  let form: FormData;
  try { form = await req.formData(); } catch {
    return NextResponse.json({ error: "Envio inválido." }, { status: 400 });
  }
  const professionalId = form.get("professionalId");
  const file = form.get("foto");
  if (!isValidProfessionalId(professionalId) || !(file instanceof Blob)) {
    return NextResponse.json({ error: "Envio inválido." }, { status: 400 });
  }
  if (!hasFeature(professionalId, "fotoArte")) {
    return NextResponse.json({ error: "Envio de foto indisponível." }, { status: 404 });
  }
  if (isRateLimited(`art-photo-prof:${professionalId}`, 60, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Muitos envios no momento. Tente mais tarde." }, { status: 429 });
  }
  if (file.size === 0 || file.size > ART_MAX_BYTES) {
    return NextResponse.json({ error: "A foto deve ter até 5 MB." }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = sniffImageType(bytes);
  if (!contentType) return NextResponse.json({ error: "Envie uma foto em JPG, PNG ou WEBP." }, { status: 400 });

  try {
    const prof = await dbAdmin.collection("professionals").doc(professionalId).get();
    if (!prof.exists) return NextResponse.json({ error: "Profissional não encontrado." }, { status: 404 });

    const fileId = crypto.randomBytes(16).toString("hex");
    const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
    const bucket = bucketName ? getStorage(getApp()).bucket(bucketName) : getStorage(getApp()).bucket();
    await bucket.file(artStoragePath(professionalId, fileId)).save(Buffer.from(bytes), {
      resumable: false,
      contentType,
      // Token de download = id do arquivo: quem tem o link vê a foto (o link vai só na mensagem para a profissional)
      metadata: { cacheControl: "private, max-age=86400", metadata: { firebaseStorageDownloadTokens: fileId } },
    });

    return NextResponse.json({ fileId, link: artPublicPath(professionalId, fileId) });
  } catch (err) {
    console.error("[art-photo]", (err as Error).message);
    return NextResponse.json({ error: "Não foi possível enviar a foto. Tente de novo." }, { status: 500 });
  }
}
