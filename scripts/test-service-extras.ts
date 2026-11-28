import {
  artPublicPath, artStoragePath, clampQuantity, isValidArtFileId, isValidProfessionalId, lineName, lineTotal,
  maxQuantity, pluralPt, sanitizeMaxQuantity, sanitizeUnitName, sniffImageType, unitLabel, wantsArtPhoto,
} from "../src/lib/serviceExtras";

let passed = 0;
let failed = 0;
function assert(label: string, cond: boolean, detail?: unknown) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.error(`  ✗ ${label}`, detail ?? ""); }
}

console.log("=== EXTRAS DE SERVIÇO (quantidade e foto da arte) ===");

const repo = { nome: "Reposição de unha quebrada", preco: 15, cobrarPorQuantidade: true, unidadeQuantidade: "unha", quantidadeMax: 10 };
const mao = { nome: "Mão tradicional", preco: 45 };

assert("serviço comum sempre conta 1", clampQuantity(mao, 5) === 1);
assert("quantidade dentro do limite", clampQuantity(repo, 3) === 3);
assert("quantidade acima do máximo é cortada", clampQuantity(repo, 99) === 10);
assert("zero, negativo e texto viram 1", clampQuantity(repo, 0) === 1 && clampQuantity(repo, -2) === 1 && clampQuantity(repo, "abc") === 1);
assert("fração arredonda para baixo", clampQuantity(repo, 2.9) === 2);
assert("máximo inválido usa o padrão 10", maxQuantity({ ...repo, quantidadeMax: 0 }) === 10 && maxQuantity({ ...repo, quantidadeMax: 999 }) === 10);
assert("valor: R$ 15 × 3 = R$ 45", lineTotal(repo, 3) === 45);
assert("valor de serviço comum ignora quantidade", lineTotal(mao, 4) === 45);
assert("sem preço vale 0", lineTotal({ ...repo, preco: null }, 3) === 0);
assert("nome com quantidade no plural", lineName(repo, 3) === "Reposição de unha quebrada (3 unhas)", lineName(repo, 3));
assert("nome com quantidade no singular", lineName(repo, 1) === "Reposição de unha quebrada (1 unha)");
assert("nome de serviço comum não muda", lineName(mao, 3) === "Mão tradicional");
assert("unidade padrão é unha", unitLabel({ ...repo, unidadeQuantidade: "" }, 2) === "unhas");
assert("plural: sessão → sessões, cor → cores, anel → aneis, item → itens",
  pluralPt("sessão") === "sessões" && pluralPt("cor") === "cores" && pluralPt("anel") === "aneis" && pluralPt("item") === "itens");
assert("cadastro: unidade vazia vira unha, longa é cortada", sanitizeUnitName("  ") === "unha" && sanitizeUnitName("x".repeat(40)).length === 20);
assert("cadastro: máximo inválido vira 10, acima de 50 vira 50", sanitizeMaxQuantity("a") === 10 && sanitizeMaxQuantity(80) === 50);

assert("pedir foto só quando marcado", wantsArtPhoto({ pedirFotoArte: true }) && !wantsArtPhoto({}));
assert("id do arquivo: 32 hex", isValidArtFileId("a".repeat(32)) && !isValidArtFileId("../x") && !isValidArtFileId("A".repeat(32)));
assert("id do profissional sem barras", isValidProfessionalId("BwnqYAIn5PPqmWAG7DIVcLTQGC63") && !isValidProfessionalId("a/b"));
assert("caminhos da foto", artStoragePath("p1", "f") === "artes/p1/f.jpg" && artPublicPath("p1", "f") === "/arte/p1/f");
assert("reconhece JPEG", sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])) === "image/jpeg");
assert("reconhece PNG", sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])) === "image/png");
assert("reconhece WEBP", sniffImageType(new TextEncoder().encode("RIFF0000WEBPVP8 ")) === "image/webp");
assert("recusa arquivo que não é imagem", sniffImageType(new TextEncoder().encode("<html>")) === null);

console.log(`\nResultados: ${passed}/${passed + failed} aprovados, ${failed} reprovados`);
if (failed > 0) process.exit(1);
