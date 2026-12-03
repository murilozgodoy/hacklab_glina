// detectarAnomalias: os tipos da seção 6.2, com eventos falsos.
import { describe, expect, it } from "vitest";
import { detectarAnomalias, lerDetalhe } from "../src/anomalias";
import type { Evento, TentativaRecusada, ValorPublicado } from "../src/tipos";
import {
  ANA,
  ESTRANHO,
  JOAO,
  MARIA,
  REF,
  cotas,
  embaralhar,
  emissao,
  logTransfer,
  tentativa,
  transferencia,
  tx,
} from "./apoio/fabrica";

const valorOk: ValorPublicado = {
  versao: 1,
  dataISO: "2026-12-02",
  precoCotaUSD6: "10200000",
  cambioBRLporUSD6: "5000000",
  corrigido: false,
};

/** Maria e João recebem emissão com referência: é a história sem nada de errado. */
const normal: Evento[] = [
  ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
  ...emissao({ tx: 2, bloco: 11, logIndex: 0, para: JOAO, quantidade: cotas(50), ref: REF }),
  transferencia({ tx: 3, bloco: 12, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(30) }),
];

function detectar(
  eventos: Evento[],
  extras: {
    saldos?: Parameters<typeof detectarAnomalias>[1];
    valores?: Record<string, ValorPublicado>;
    tentativas?: TentativaRecusada[];
    opcoes?: Parameters<typeof detectarAnomalias>[4];
  } = {},
) {
  return detectarAnomalias(
    eventos,
    extras.saldos ?? {},
    extras.valores ?? { "1": valorOk },
    extras.tentativas ?? [],
    extras.opcoes,
  );
}

describe("detectarAnomalias", () => {
  it("história normal não tem anomalia", () => {
    expect(detectar(normal)).toEqual([]);
  });

  it("emissão sem referência de pagamento", () => {
    const eventos = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) });
    expect(detectar(eventos)).toEqual([
      { id: "A1", tipo: "EMISSAO_SEM_REFERENCIA", eventoId: `${tx(1)}:1`, carteira: MARIA, detalhe: "" },
    ]);
  });

  it("cotas criadas sem o registro de emissão também contam como emissão sem referência", () => {
    const eventos = [logTransfer({ tx: 1, bloco: 10, logIndex: 0, de: null, para: MARIA, quantidade: cotas(7) })];
    expect(detectar(eventos)).toMatchObject([
      { tipo: "EMISSAO_SEM_REFERENCIA", eventoId: `${tx(1)}:0`, carteira: MARIA },
    ]);
  });

  it("cotas enviadas a carteira sem cadastro e recebidas de origem desconhecida", () => {
    const eventos = [
      ...normal,
      // Maria manda para uma carteira que nunca recebeu emissão
      transferencia({ tx: 4, bloco: 13, logIndex: 0, de: MARIA, para: ESTRANHO, quantidade: cotas(10) }),
      // e essa carteira manda para o João
      transferencia({ tx: 5, bloco: 14, logIndex: 0, de: ESTRANHO, para: JOAO, quantidade: cotas(4) }),
    ];
    const anomalias = detectar(eventos);
    expect(anomalias).toEqual([
      {
        id: "A1",
        tipo: "DESTINO_SEM_CADASTRO",
        eventoId: `${tx(4)}:0`,
        carteira: MARIA,
        detalhe: `contraparte=${ESTRANHO}`,
      },
      {
        id: "A2",
        tipo: "ORIGEM_DESCONHECIDA",
        eventoId: `${tx(5)}:0`,
        carteira: JOAO,
        detalhe: `contraparte=${ESTRANHO}`,
      },
    ]);
    expect(lerDetalhe(anomalias[0]!.detalhe)).toEqual({ contraparte: ESTRANHO });
  });

  it("carteira informada como cadastrada não gera origem ou destino desconhecido", () => {
    const eventos = [
      ...normal,
      transferencia({ tx: 4, bloco: 13, logIndex: 0, de: MARIA, para: ESTRANHO, quantidade: cotas(10) }),
    ];
    expect(detectar(eventos, { opcoes: { cadastradas: [ESTRANHO.toUpperCase().replace("0X", "0x")] } })).toEqual([]);
  });

  it("Transfer de valor zero não gera anomalia na carteira de ninguém", () => {
    const eventos = [
      ...normal,
      transferencia({ tx: 4, bloco: 13, logIndex: 0, de: MARIA, para: ESTRANHO, quantidade: "0" }),
    ];
    expect(detectar(eventos)).toEqual([]);
  });

  it("saldo atual que não bate com a soma do histórico", () => {
    const anomalias = detectar(normal, {
      saldos: {
        [MARIA]: { saldoOnChain: cotas(150), saldoReconstruido: cotas(70) },
        [JOAO]: { saldoOnChain: cotas(80), saldoReconstruido: cotas(80) },
        [ANA]: { saldoOnChain: null, saldoReconstruido: "0" }, // a consulta falhou: não dá para afirmar
      },
    });
    expect(anomalias).toEqual([
      {
        id: "A1",
        tipo: "SALDO_DIVERGENTE",
        carteira: MARIA,
        detalhe: `onChain=${cotas(150)};reconstruido=${cotas(70)}`,
      },
    ]);
  });

  it("saldo que não é inteiro em texto conta como consulta que falhou, e a mesma carteira não entra duas vezes", () => {
    const maiuscula = `0x${MARIA.slice(2).toUpperCase()}`;
    const anomalias = detectar(normal, {
      saldos: {
        [JOAO]: { saldoOnChain: "", saldoReconstruido: cotas(80) },
        [ANA]: { saldoOnChain: "1.5", saldoReconstruido: "0" },
        [MARIA]: { saldoOnChain: cotas(150), saldoReconstruido: cotas(70) },
        [maiuscula]: { saldoOnChain: cotas(150), saldoReconstruido: cotas(70) },
      },
    });
    expect(anomalias.map((a) => [a.tipo, a.carteira])).toEqual([["SALDO_DIVERGENTE", MARIA]]);
  });

  it("data de hoje fora do formato AAAA-MM-DD é recusada, em vez de culpar o valor publicado", () => {
    expect(() => detectar(normal, { opcoes: { hojeISO: "02/12/2026" } })).toThrow(/hojeISO/);
    expect(() => detectar(normal, { opcoes: { hojeISO: "2026-12-09T10:00:00Z" } })).toThrow(/hojeISO/);
  });

  it("cópias que só diferem na hora também contam como conteúdo diferente", () => {
    const outraHora = { ...normal[4]!, timestamp: normal[4]!.timestamp + 12 };
    expect(detectar([...normal, outraHora])).toMatchObject([
      { tipo: "EVENTO_DUPLICADO", detalhe: "ocorrencias=2;conteudo=DIFERENTE" },
    ]);
  });

  it("evento duplicado, com conteúdo igual ou diferente", () => {
    const igual = detectar([...normal, normal[4]!]);
    expect(igual).toEqual([
      {
        id: "A1",
        tipo: "EVENTO_DUPLICADO",
        eventoId: `${tx(3)}:0`,
        carteira: JOAO,
        detalhe: "ocorrencias=2;conteudo=IGUAL",
      },
    ]);

    const diferente = detectar([...normal, { ...normal[4]!, quantidade: cotas(31) }]);
    expect(diferente).toMatchObject([{ tipo: "EVENTO_DUPLICADO", detalhe: "ocorrencias=2;conteudo=DIFERENTE" }]);
  });

  it("tentativa recusada com carteira bloqueada", () => {
    const recusada = tentativa({ tx: 9, bloco: 30, de: MARIA, para: JOAO, quantidade: cotas(7), bloqueada: MARIA });
    const tentativas: TentativaRecusada[] = [recusada, { ...recusada }]; // repetida: conta uma vez
    expect(detectar(normal, { tentativas })).toEqual([
      {
        id: "A1",
        tipo: "TENTATIVA_COM_BLOQUEIO",
        carteira: MARIA,
        detalhe: `txHash=${tx(9)};fonte=script de setup`,
      },
    ]);
  });

  it("valor da cota corrigido", () => {
    const valores = { "1": { ...valorOk, versao: 2, corrigido: true } };
    expect(detectar(normal, { valores })).toEqual([
      { id: "A1", tipo: "VALOR_DESATUALIZADO", detalhe: "situacao=CORRIGIDO;snapshotId=1;versao=2" },
    ]);
  });

  it("valor da cota atrasado só é conferido quando se informa a data de hoje", () => {
    const valores = { "1": valorOk, "2": { ...valorOk, dataISO: "2026-12-03" } };
    expect(detectar(normal, { valores })).toEqual([]);
    expect(detectar(normal, { valores, opcoes: { hojeISO: "2026-12-04" } })).toEqual([]);
    expect(detectar(normal, { valores, opcoes: { hojeISO: "2026-12-07" } })).toEqual([
      {
        id: "A1",
        tipo: "VALOR_DESATUALIZADO",
        detalhe: "situacao=ATRASADO;snapshotId=2;dataISO=2026-12-03;dias=2",
      },
    ]);
    expect(
      detectar(normal, { valores, opcoes: { hojeISO: "2026-12-07", diasValidadeValor: 2 } }),
    ).toEqual([]);
  });

  it("o fim de semana não atrasa o valor: o preço de sexta vale na segunda", () => {
    const valores = { "4": { ...valorOk, dataISO: "2026-12-04" } };
    for (const hojeISO of ["2026-12-05", "2026-12-06", "2026-12-07"]) {
      expect(detectar(normal, { valores, opcoes: { hojeISO } })).toEqual([]);
    }
    expect(detectar(normal, { valores, opcoes: { hojeISO: "2026-12-08" } })).toEqual([
      {
        id: "A1",
        tipo: "VALOR_DESATUALIZADO",
        detalhe: "situacao=ATRASADO;snapshotId=4;dataISO=2026-12-04;dias=2",
      },
    ]);
  });

  it("nenhum valor publicado, com a data de hoje informada", () => {
    expect(detectar(normal, { valores: {}, opcoes: { hojeISO: "2026-12-04" } })).toEqual([
      { id: "A1", tipo: "VALOR_DESATUALIZADO", detalhe: "situacao=AUSENTE" },
    ]);
  });

  it("os ids A1, A2... não dependem da ordem de entrada", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) }),
      ...emissao({ tx: 2, bloco: 11, logIndex: 0, para: JOAO, quantidade: cotas(50), ref: REF }),
      transferencia({ tx: 4, bloco: 13, logIndex: 0, de: MARIA, para: ESTRANHO, quantidade: cotas(10) }),
    ];
    const extras = {
      saldos: { [JOAO]: { saldoOnChain: cotas(1), saldoReconstruido: cotas(50) } },
      tentativas: [tentativa({ tx: 9, bloco: 30, de: MARIA, para: JOAO, quantidade: cotas(7), bloqueada: MARIA })],
    };
    const anomalias = detectar(eventos, extras);
    expect(anomalias.map((a) => [a.id, a.tipo])).toEqual([
      ["A1", "EMISSAO_SEM_REFERENCIA"],
      ["A2", "DESTINO_SEM_CADASTRO"],
      ["A3", "TENTATIVA_COM_BLOQUEIO"],
      ["A4", "SALDO_DIVERGENTE"],
    ]);
    expect(detectar(embaralhar(eventos), extras)).toEqual(anomalias);
  });
});
