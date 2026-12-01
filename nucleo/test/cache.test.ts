// montarCache: junta eventos, saldos do contrato, cadeados, valores e tentativas no formato
// da seção 6.2 (public/cache.json). Função pura; a leitura da rede fica no indexador.
import { describe, expect, it } from "vitest";
import { montarCache, type EntradaDoCache } from "../src/cache";
import type { Endereco } from "../src/tipos";
import {
  ANA,
  ESTRANHO,
  EXPLORADOR,
  JOAO,
  MARIA,
  REF,
  bloqueio,
  cotas,
  embaralhar,
  emissao,
  transferencia,
  tx,
} from "./apoio/fabrica";

const IMPRESSAO_MARIA = `0x${"0a".repeat(32)}`;
const u = (n: number) => BigInt(n) * 1_000_000n;

const eventos = [
  ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
  ...emissao({ tx: 2, bloco: 11, logIndex: 0, para: JOAO, quantidade: cotas(50) }), // sem referência
  transferencia({ tx: 3, bloco: 12, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(30) }),
  bloqueio({ tx: 4, bloco: 13, logIndex: 0, carteira: JOAO, motivo: "revisão cadastral" }),
];

function entrada(mudancas: Partial<EntradaDoCache> = {}): EntradaDoCache {
  return {
    rede: { chainId: 11155111, nome: "Sepolia", explorador: EXPLORADOR },
    contratos: {
      cotaToken: `0x${"70".repeat(20)}`,
      cadeados: `0x${"71".repeat(20)}`,
      valorCota: `0x${"72".repeat(20)}`,
    },
    blocoInicial: 5,
    blocoFinal: 20,
    geradoEm: "2026-12-02T18:00:00Z",
    eventos,
    saldosOnChain: { [MARIA]: u(70), [JOAO]: u(80) },
    impressoes: { [MARIA]: IMPRESSAO_MARIA },
    valores: {
      "1": { versao: 1, dataISO: "2026-12-02", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false },
    },
    tentativasRecusadas: [
      { txHash: tx(9), carteira: JOAO, motivo: "CARTEIRA_BLOQUEADA", fonte: "script de setup" },
    ],
    ...mudancas,
  };
}

describe("montarCache", () => {
  it("monta o cache no formato da seção 6.2", () => {
    const cache = montarCache(entrada());

    expect(cache.rede.chainId).toBe(11155111);
    expect(cache).toMatchObject({ blocoInicial: 5, blocoFinal: 20, geradoEm: "2026-12-02T18:00:00Z", decimals: 6 });
    expect(cache.eventos).toHaveLength(6); // um item por log: 2 + 2 + 1 + 1
    expect(cache.carteiras).toEqual({
      [MARIA]: {
        saldoOnChain: cotas(70),
        saldoReconstruido: cotas(70),
        consistente: true,
        bloqueada: false,
        impressao: IMPRESSAO_MARIA,
      },
      [JOAO]: {
        saldoOnChain: cotas(80),
        saldoReconstruido: cotas(80),
        consistente: true,
        bloqueada: true,
        impressao: null,
      },
    });
    expect(cache.anomalias.map((a) => [a.id, a.tipo, a.carteira])).toEqual([
      ["A1", "EMISSAO_SEM_REFERENCIA", JOAO],
      ["A2", "TENTATIVA_COM_BLOQUEIO", JOAO],
    ]);
    expect(cache.tentativasRecusadas).toHaveLength(1);
    expect(cache.valores["1"]?.precoCotaUSD6).toBe("10200000");
  });

  it("os eventos saem em ordem e sem repetição, e a repetição vira anomalia", () => {
    const cache = montarCache(entrada({ eventos: embaralhar([...eventos, eventos[4]!]) }));
    expect(cache.eventos.map((e) => e.id)).toEqual(eventos.map((e) => e.id));
    expect(cache.anomalias.map((a) => a.tipo)).toContain("EVENTO_DUPLICADO");
    expect(cache.carteiras[MARIA]?.saldoReconstruido).toBe(cotas(70));
  });

  it("saldo do contrato diferente do histórico: carteira inconsistente e anomalia", () => {
    const cache = montarCache(entrada({ saldosOnChain: { [MARIA]: u(70), [JOAO]: u(95) } }));
    expect(cache.carteiras[JOAO]).toMatchObject({
      saldoOnChain: cotas(95),
      saldoReconstruido: cotas(80),
      consistente: false,
    });
    expect(cache.anomalias).toContainEqual(
      expect.objectContaining({ tipo: "SALDO_DIVERGENTE", carteira: JOAO }),
    );
  });

  it("erro não vira zero: sem o saldo do contrato de uma carteira com histórico, não monta", () => {
    expect(() => montarCache(entrada({ saldosOnChain: { [MARIA]: u(70) } }))).toThrow(/saldo do contrato/);
  });

  it("carteira só com cadeado, sem nenhum evento, entra com saldo zero", () => {
    const cache = montarCache(
      entrada({
        saldosOnChain: { [MARIA]: u(70), [JOAO]: u(80), [ANA]: 0n },
        impressoes: { [ANA]: `0x${"0B".repeat(32)}` },
      }),
    );
    expect(cache.carteiras[ANA]).toEqual({
      saldoOnChain: "0",
      saldoReconstruido: "0",
      consistente: true,
      bloqueada: false,
      impressao: `0x${"0b".repeat(32)}`,
    });
  });

  it("endereços ficam em minúsculas e em ordem", () => {
    const maiuscula = `0x${MARIA.slice(2).toUpperCase()}` as Endereco;
    const cache = montarCache(
      entrada({ saldosOnChain: { [maiuscula]: u(70), [JOAO]: u(80) }, impressoes: { [maiuscula]: IMPRESSAO_MARIA } }),
    );
    expect(Object.keys(cache.carteiras)).toEqual([MARIA, JOAO]);
    expect(cache.carteiras[MARIA]?.impressao).toBe(IMPRESSAO_MARIA);
  });

  it("repassa as opções das anomalias (carteiras cadastradas e data de hoje)", () => {
    const comEstranho = [
      ...eventos,
      transferencia({ tx: 5, bloco: 14, logIndex: 0, de: MARIA, para: ESTRANHO, quantidade: cotas(5) }),
    ];
    const saldosOnChain = { [MARIA]: u(65), [JOAO]: u(80), [ESTRANHO]: u(5) };
    const sem = montarCache(entrada({ eventos: comEstranho, saldosOnChain }));
    expect(sem.anomalias.map((a) => a.tipo)).toContain("DESTINO_SEM_CADASTRO");

    const com = montarCache(
      entrada({ eventos: comEstranho, saldosOnChain, opcoesAnomalias: { cadastradas: [ESTRANHO], hojeISO: "2026-12-09" } }),
    );
    expect(com.anomalias.map((a) => a.tipo)).not.toContain("DESTINO_SEM_CADASTRO");
    expect(com.anomalias.map((a) => a.tipo)).toContain("VALOR_DESATUALIZADO");
  });

  it("o resultado é só dados: passa por JSON sem perder nada", () => {
    const cache = montarCache(entrada());
    expect(JSON.parse(JSON.stringify(cache))).toEqual(cache);
  });
});
