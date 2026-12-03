// /provar e /verificar leem o pedido ou o comprovante do "#" uma vez, ao abrir. Um link novo colado na
// mesma aba só troca o "#", e o navegador não recarrega: a tela ficaria com o resultado velho.
// Visto na revisão do PR 41 (01/12): o roteiro abria um segundo comprovante e lia o resultado do primeiro.
import { describe, expect, it } from "vitest";
import { trocaPedeRecarga } from "../../lib/link-novo";

const ancoras = new Set(["conteudo"]);
const ehAncora = (id: string) => ancoras.has(id);

describe("troca do # na mesma aba", () => {
  it("link novo de pedido, de comprovante ou de carteira: recarrega", () => {
    expect(trocaPedeRecarga("#p1.1.60000000000.1.1.abc.def.1176470589", ehAncora)).toBe(true);
    expect(trocaPedeRecarga("#r1.1.0xabc.123", ehAncora)).toBe(true);
    expect(trocaPedeRecarga("#p2.1.60000000000.1.1.1.2.3&ate=1796222619&wa=5511900000000", ehAncora)).toBe(true);
    expect(trocaPedeRecarga("#carteira=0xb57008298531c3b24c2f747b43eac31e1d0eabcd", ehAncora)).toBe(true);
  });

  it("link da /pedir já preenchida (motivo e valor): recarrega", () => {
    expect(trocaPedeRecarga("#motivo=ALUGUEL&valor=60000", ehAncora)).toBe(true);
  });

  it("âncora da própria página (o atalho de pular para o conteúdo) ou # vazio: não recarrega", () => {
    expect(trocaPedeRecarga("#conteudo", ehAncora)).toBe(false);
    expect(trocaPedeRecarga("#", ehAncora)).toBe(false);
    expect(trocaPedeRecarga("", ehAncora)).toBe(false);
  });

  it("âncora com caracteres codificados é reconhecida, e texto malformado não quebra", () => {
    const comAcento = (id: string) => id === "o-que-não-mostra";
    expect(trocaPedeRecarga("#o-que-n%C3%A3o-mostra", comAcento)).toBe(false);
    expect(trocaPedeRecarga("#%E0%A4%A", ehAncora)).toBe(true);
  });
});
