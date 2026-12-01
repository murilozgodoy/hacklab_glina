// lerTentativasRecusadas: a lista que o setup grava (seção 6.2) entra no cache e na linha do tempo.
// Um campo errado ali ia parar na tela dos avaliadores, então a lista é conferida campo a campo.
import { describe, expect, it } from "vitest";
import { lerTentativasRecusadas } from "../src/tentativas";
import { JOAO, MARIA, tx } from "./apoio/fabrica";

const boa = {
  txHash: tx(7),
  bloco: 120,
  timestamp: 1_764_700_000,
  de: JOAO,
  para: MARIA,
  quantidade: "1000000",
  carteira: JOAO,
  motivo: "CARTEIRA_BLOQUEADA",
  fonte: "script de setup",
};

describe("lerTentativasRecusadas", () => {
  it("aceita a lista no formato da seção 6.2, põe em minúsculas, em ordem de bloco e sem repetir transação", () => {
    const maiuscula = (h: string) => `0x${h.slice(2).toUpperCase()}`;
    const lista = lerTentativasRecusadas([
      { ...boa, txHash: tx(9), bloco: 300 },
      { ...boa, txHash: maiuscula(tx(7)), de: maiuscula(JOAO), carteira: maiuscula(JOAO) },
      boa,
      { ...boa, txHash: tx(8), bloco: 200, de: null, para: JOAO }, // emissão recusada: não há quem envia
    ]);
    expect(lista.map((t) => [t.txHash, t.bloco])).toEqual([[tx(7), 120], [tx(8), 200], [tx(9), 300]]);
    expect(lista[0]).toEqual(boa);
    expect(lista[1]?.de).toBeNull();
  });

  it("lista vazia é lista vazia; o que não é lista é recusado", () => {
    expect(lerTentativasRecusadas([])).toEqual([]);
    for (const ruim of [null, {}, "[]", 3]) expect(() => lerTentativasRecusadas(ruim)).toThrow(/lista/);
  });

  it("recusa cada campo fora do formato e diz qual item e qual campo", () => {
    const casos: [string, Record<string, unknown>][] = [
      ["txHash", { txHash: "0x1234" }],
      ["bloco", { bloco: "abc" }],
      ["bloco", { bloco: -1 }],
      ["timestamp", { timestamp: 1.5 }],
      ["de", { de: "nao-e-endereco" }],
      ["para", { para: 5 }],
      ["quantidade", { quantidade: 1.5 }], // número de ponto flutuante: quantidade é sempre texto
      ["quantidade", { quantidade: "1.5" }],
      ["quantidade", { quantidade: "-3" }],
      ["carteira", { carteira: "nao-e-endereco" }],
      ["carteira", { carteira: `0x${"99".repeat(20)}` }], // a carteira bloqueada tem de ser quem envia ou quem receberia
      ["motivo", { motivo: "OUTRO" }],
      ["fonte", { fonte: "" }],
    ];
    for (const [campo, mudanca] of casos) {
      expect(() => lerTentativasRecusadas([boa, { ...boa, ...mudanca }]), JSON.stringify(mudanca)).toThrow(new RegExp(`item 2.*${campo}`));
    }
    // campo faltando (o formato antigo, só com txHash, carteira, motivo e fonte)
    expect(() => lerTentativasRecusadas([{ txHash: tx(7), carteira: JOAO, motivo: "CARTEIRA_BLOQUEADA", fonte: "x" }])).toThrow(/item 1.*bloco/);
    expect(() => lerTentativasRecusadas([null])).toThrow(/item 1/);
  });
});
