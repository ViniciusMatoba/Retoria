import { NextRequest, NextResponse } from "next/server";
import { artStoragePath, isValidArtFileId, isValidProfessionalId } from "@/lib/serviceExtras";

type Params = { params: Promise<{ profId: string; fileId: string }> };

// Link curto da foto da arte que vai na mensagem do WhatsApp: redireciona para o arquivo no Storage.
// O id do arquivo é também o token de download (32 caracteres aleatórios), então não há consulta ao banco.
export async function GET(_req: NextRequest, { params }: Params) {
  const { profId, fileId } = await params;
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!bucket || !isValidProfessionalId(profId) || !isValidArtFileId(fileId)) {
    return new NextResponse("Foto não encontrada.", { status: 404 });
  }
  const object = encodeURIComponent(artStoragePath(profId, fileId));
  return NextResponse.redirect(
    `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${object}?alt=media&token=${fileId}`,
    302,
  );
}
