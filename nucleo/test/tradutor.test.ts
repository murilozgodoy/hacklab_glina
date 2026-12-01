// traduzir: um teste por tipo de evento, em português (seção 8, item 1).
// A frase em português sai do catálogo de apoio (test/apoio/pt-eventos.json), que é a
// proposta de bloco "evento" para o web/messages/pt.json.
import { describe, expect, it } from "vitest";
import { CHAVES, CHAVES_DE_COMPLEMENTO, formatarCotas, LIMITE_DO_MOTIVO, limparMotivo, paramsParaTela, traduzir } from "../src/tradutor";
import type { Endereco, FraseTraduzida } from "../src/tipos";
import {
  ANA,
  EXPLORADOR,
  JOAO,
  MARIA,
  REF,
  bloqueio,
  cotas,
  desbloqueio,
  embaralhar,
  emissao,
  logEmissao,
  logResgate,
  logTransfer,
  resgate,
  tentativa,
  transferencia,
  tx,
} from "./apoio/fabrica";
import { frasePt, textoDaChave, todasAsChaves } from "./apoio/renderizar";

const daMaria = { carteira: MARIA, explorador: EXPLORADOR };
const doJoao = { carteira: JOAO, explorador: EXPLORADOR };

function unica(frases: FraseTraduzida[]): FraseTraduzida {
  expect(frases).toHaveLength(1);
  return frases[0]!;
}

function campo(frase: FraseTraduzida, nome: string) {
  return frase.bruto.find((b) => b.campo === nome);
}

describe("traduzir: emissão", () => {
  it("com referência de pagamento: os dois logs viram uma frase só", () => {
    const eventos = emissao({ tx: 1, bloco: 10, logIndex: 4, para: MARIA, quantidade: cotas(100), ref: REF });
    const frase = unica(traduzir(eventos, daMaria));

    expect(frase.chave).toBe("evento.emissao.recebida");
    expect(frase.selo).toBe("COMPROVADO");
    expect(frase.eventoId).toBe(`${tx(1)}:5`); // o id é o do log Emissao
    expect(frase.linkProva).toBe(`${EXPLORADOR}/tx/${tx(1)}`);
    expect(frase.params).toMatchObject({
      quantidade: "100",
      saldoDepois: "100",
      refPagamento: REF,
      data: "2026-12-01",
      dataHora: "2026-12-01T00:02:00Z",
    });
    expect(frasePt(frase)).toBe("Você recebeu 100 cotas emitidas neste contrato.");
    // A referência é informação da gestora: complemento com o selo amarelo, e o aviso de que
    // o registro não comprova pagamento (seção 3.3).
    expect(frase.complementos).toEqual([
      { chave: "evento.complemento.referenciaInformada", params: { refPagamento: REF }, selo: "INFORMADO" },
    ]);
    expect(frasePt(frase.complementos![0]!)).toBe(
      "A gestora informou uma referência de pagamento. O registro não comprova que houve pagamento.",
    );
  });

  it("leitura em duas camadas: cada campo bruto aponta o trecho da frase", () => {
    const eventos = emissao({ tx: 1, bloco: 10, logIndex: 4, para: MARIA, quantidade: cotas(100), ref: REF });
    const frase = unica(traduzir(eventos, daMaria));

    expect(campo(frase, "Transfer.from")).toEqual({
      campo: "Transfer.from",
      valor: "0x0000000000000000000000000000000000000000",
      trecho: "",
    });
    expect(campo(frase, "Transfer.to")).toEqual({ campo: "Transfer.to", valor: MARIA, trecho: "voce" });
    expect(campo(frase, "Transfer.value")).toEqual({
      campo: "Transfer.value",
      valor: "100000000",
      trecho: "quantidade",
    });
    expect(campo(frase, "Emissao.qtd")?.trecho).toBe("quantidade");
    // A referência vai nos parâmetros, mas nenhuma frase a mostra: o campo bruto não aponta trecho.
    expect(frase.params["refPagamento"]).toBe(REF);
    expect(campo(frase, "Emissao.refPagamento")).toEqual({ campo: "Emissao.refPagamento", valor: REF, trecho: "" });
    expect(campo(frase, "timestamp")).toEqual({
      campo: "timestamp",
      valor: String(1796083200 + 120),
      trecho: "data",
    });
    expect(campo(frase, "txHash")?.valor).toBe(tx(1));
    expect(campo(frase, "bloco")?.valor).toBe("10");
    // todo trecho aponta um parâmetro que existe, "voce" ou nada
    for (const b of frase.bruto) {
      expect(["", "voce", ...Object.keys(frase.params)]).toContain(b.trecho);
    }
  });

  it("sem referência de pagamento: o recebimento é comprovado, e o que falta vira complemento", () => {
    const eventos = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) });
    const frase = unica(traduzir(eventos, daMaria));

    expect(frase.chave).toBe("evento.emissao.semReferencia");
    expect(frase.selo).toBe("COMPROVADO"); // as cotas chegaram: isso o contrato garante
    expect(frase.params["refPagamento"]).toBeUndefined();
    expect(frasePt(frase)).toBe("Você recebeu 100 cotas emitidas neste contrato.");
    expect(frase.complementos).toEqual([{ chave: "evento.complemento.referenciaAusente", params: {}, selo: "NAO_CONFIRMADO" }]);
    expect(frasePt(frase.complementos![0]!)).toBe("A emissão veio sem referência de pagamento.");
  });

  it("cotas criadas sem o registro de emissão contam como emissão sem referência", () => {
    const eventos = [logTransfer({ tx: 1, bloco: 10, logIndex: 0, de: null, para: MARIA, quantidade: cotas(7) })];
    const frase = unica(traduzir(eventos, daMaria));
    expect(frase.chave).toBe("evento.emissao.semReferencia");
    expect(frase.selo).toBe("COMPROVADO");
    expect(frase.complementos?.map((c) => [c.chave, c.selo])).toEqual([["evento.complemento.referenciaAusente", "NAO_CONFIRMADO"]]);
    expect(frase.params["saldoDepois"]).toBe("7");
  });

  it("registro de emissão sem o Transfer vizinho: avisa e não soma no saldo", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
      logEmissao({ tx: 2, bloco: 11, logIndex: 0, para: MARIA, quantidade: cotas(50), ref: REF }),
    ];
    const frases = traduzir(eventos, daMaria);
    expect(frases).toHaveLength(2);
    expect(frases[1]!.chave).toBe("evento.emissao.semMovimentacao");
    expect(frases[1]!.selo).toBe("NAO_CONFIRMADO");
    expect(frases[1]!.params["saldoDepois"]).toBe("100");
  });

  it("Transfer e Emissao da mesma transação que não são vizinhos não viram uma frase só", () => {
    const eventos = [
      logTransfer({ tx: 1, bloco: 10, logIndex: 0, de: null, para: MARIA, quantidade: cotas(100) }),
      logEmissao({ tx: 1, bloco: 10, logIndex: 2, para: MARIA, quantidade: cotas(100), ref: REF }),
    ];
    expect(traduzir(eventos, daMaria).map((f) => f.chave)).toEqual([
      "evento.emissao.semReferencia",
      "evento.emissao.semMovimentacao",
    ]);
  });

  it("uma cota fica no singular e a fração continua exata", () => {
    const uma = unica(
      traduzir(emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(1), ref: REF }), daMaria),
    );
    expect(frasePt(uma)).toBe("Você recebeu 1 cota emitida neste contrato.");

    const fracao = unica(
      traduzir(emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: "1176470589", ref: REF }), daMaria),
    );
    expect(fracao.params["quantidade"]).toBe("1176.470589");
    expect(frasePt(fracao)).toBe("Você recebeu 1.176,470589 cotas emitidas neste contrato.");
  });
});

describe("traduzir: transferência", () => {
  const eventos = [
    ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
    transferencia({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(30) }),
  ];

  it("enviada, vista por quem enviou", () => {
    const frase = traduzir(eventos, daMaria)[1]!;
    expect(frase.chave).toBe("evento.transferencia.enviada");
    expect(frase.selo).toBe("COMPROVADO");
    expect(frase.eventoId).toBe(`${tx(2)}:0`);
    expect(frase.params).toMatchObject({ quantidade: "30", contraparte: JOAO, saldoDepois: "70" });
    expect(frasePt(frase)).toBe(`Você enviou 30 cotas para a carteira ${JOAO}.`);
    expect(campo(frase, "Transfer.from")?.trecho).toBe("voce");
    expect(campo(frase, "Transfer.to")).toEqual({ campo: "Transfer.to", valor: JOAO, trecho: "contraparte" });
  });

  it("recebida, vista por quem recebeu", () => {
    const frase = unica(traduzir(eventos, doJoao));
    expect(frase.chave).toBe("evento.transferencia.recebida");
    expect(frase.selo).toBe("COMPROVADO");
    expect(frase.params).toMatchObject({ quantidade: "30", contraparte: MARIA, saldoDepois: "30" });
    expect(frasePt(frase)).toBe(`Você recebeu 30 cotas da carteira ${MARIA}.`);
  });

  it("para si mesma: uma frase e o saldo não muda", () => {
    const frases = traduzir(
      [
        ...eventos,
        transferencia({ tx: 3, bloco: 12, logIndex: 0, de: MARIA, para: MARIA, quantidade: cotas(5) }),
      ],
      daMaria,
    );
    expect(frases).toHaveLength(3);
    expect(frases[2]!.chave).toBe("evento.transferencia.paraSiMesma");
    expect(frases[2]!.params["saldoDepois"]).toBe("70");
    expect(frasePt(frases[2]!)).toBe("Você enviou 5 cotas para a sua própria carteira. O saldo não mudou.");
  });

  it("Transfer de valor zero não entra na linha do tempo", () => {
    const frases = traduzir(
      [...eventos, transferencia({ tx: 3, bloco: 12, logIndex: 0, de: MARIA, para: ANA, quantidade: "0" })],
      daMaria,
    );
    expect(frases).toHaveLength(2);
  });
});

describe("traduzir: bloqueio, desbloqueio e resgate", () => {
  it("bloqueio com motivo", () => {
    const frase = unica(
      traduzir([bloqueio({ tx: 1, bloco: 10, logIndex: 0, carteira: MARIA, motivo: "revisão cadastral" })], daMaria),
    );
    expect(frase.chave).toBe("evento.bloqueio.comMotivo");
    expect(frase.selo).toBe("COMPROVADO");
    expect(frase.params["motivo"]).toBe("revisão cadastral");
    // O bloqueio o contrato garante (✅); o motivo é o que a gestora escreveu (🟡). ADR 0014.
    expect(frasePt(frase)).toBe("Sua carteira foi bloqueada.");
    expect(frase.complementos).toEqual([
      { chave: "evento.complemento.motivoDoBloqueio", params: { motivo: "revisão cadastral" }, selo: "INFORMADO" },
    ]);
    expect(frasePt(frase.complementos![0]!)).toBe("Motivo informado pela gestora: revisão cadastral.");
    expect(campo(frase, "Bloqueio.motivo")?.trecho).toBe("motivo");
    expect(campo(frase, "Bloqueio.carteira")?.trecho).toBe("voce");
  });

  it("motivo do bloqueio longo ou com quebras de linha sai limpo e cortado (revisão de 01/12)", () => {
    const bruto = `revisão\r\n\tcadastral ${"y".repeat(400)}`;
    const frase = unica(traduzir([bloqueio({ tx: 1, bloco: 10, logIndex: 0, carteira: MARIA, motivo: bruto })], daMaria));
    const motivo = frase.complementos![0]!.params["motivo"]!;
    expect(motivo).toBe(limparMotivo(bruto));
    expect(motivo).toHaveLength(LIMITE_DO_MOTIVO);
    expect(motivo.startsWith("revisão cadastral yyy")).toBe(true);
    expect(motivo).not.toMatch(/[\r\n\t]/);
    expect(frase.params["motivo"]).toBe(motivo);
    // O registro bruto continua com o texto do log.
    expect(campo(frase, "Bloqueio.motivo")?.valor).toBe(bruto);
  });

  it("limparMotivo: sem texto, null; texto curto, só sem os espaços sobrando", () => {
    for (const vazio of [undefined, null, 7, "", "  \n "]) expect(limparMotivo(vazio)).toBeNull();
    expect(limparMotivo("  revisão \n cadastral ")).toBe("revisão cadastral");
    expect(limparMotivo("a".repeat(LIMITE_DO_MOTIVO))).toBe("a".repeat(LIMITE_DO_MOTIVO));
    expect(limparMotivo("a".repeat(LIMITE_DO_MOTIVO + 1))).toBe(`${"a".repeat(LIMITE_DO_MOTIVO - 1)}…`);
  });

  it("bloqueio sem motivo (metadado ausente)", () => {
    const frase = unica(traduzir([bloqueio({ tx: 1, bloco: 10, logIndex: 0, carteira: MARIA })], daMaria));
    expect(frase.chave).toBe("evento.bloqueio.semMotivo");
    expect(frase.selo).toBe("COMPROVADO"); // o bloqueio em si está comprovado; só o motivo falta
    expect(frasePt(frase)).toBe("Sua carteira foi bloqueada.");
    expect(frase.complementos).toEqual([{ chave: "evento.complemento.motivoAusente", params: {}, selo: "NAO_CONFIRMADO" }]);
    expect(frasePt(frase.complementos![0]!)).toBe("O motivo não foi informado.");
  });

  it("frase sem informação da gestora não tem complementos", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
      transferencia({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(30) }),
      desbloqueio({ tx: 3, bloco: 12, logIndex: 0, carteira: MARIA }),
      ...resgate({ tx: 4, bloco: 13, logIndex: 0, de: MARIA, quantidade: cotas(5) }),
    ];
    const frases = traduzir(eventos, daMaria);
    expect(frases.slice(1).map((f) => f.complementos)).toEqual([undefined, undefined, undefined]);
  });

  it("desbloqueio", () => {
    const frase = unica(traduzir([desbloqueio({ tx: 1, bloco: 10, logIndex: 0, carteira: MARIA })], daMaria));
    expect(frase.chave).toBe("evento.desbloqueio.feito");
    expect(frase.selo).toBe("COMPROVADO");
    expect(frasePt(frase)).toBe("Sua carteira foi desbloqueada.");
  });

  it("resgate: os dois logs viram uma frase só", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
      ...resgate({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, quantidade: cotas(40) }),
    ];
    const frases = traduzir(eventos, daMaria);
    expect(frases).toHaveLength(2);
    const frase = frases[1]!;
    expect(frase.chave).toBe("evento.resgate.feito");
    expect(frase.selo).toBe("COMPROVADO");
    expect(frase.eventoId).toBe(`${tx(2)}:1`);
    expect(frase.params).toMatchObject({ quantidade: "40", saldoDepois: "60" });
    expect(frasePt(frase)).toBe("Você resgatou 40 cotas.");
    expect(campo(frase, "Resgate.qtd")?.trecho).toBe("quantidade");
    expect(campo(frase, "Transfer.to")?.valor).toBe("0x0000000000000000000000000000000000000000");
  });

  it("registro de resgate sem o Transfer vizinho: avisa e não tira do saldo", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
      logResgate({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, quantidade: cotas(40) }),
    ];
    const frase = traduzir(eventos, daMaria)[1]!;
    expect(frase.chave).toBe("evento.resgate.semMovimentacao");
    expect(frase.selo).toBe("NAO_CONFIRMADO");
    expect(frase.params["saldoDepois"]).toBe("100");
  });
});

describe("traduzir: ordem, repetição e carteira", () => {
  const historia = [
    ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
    transferencia({ tx: 2, bloco: 10, logIndex: 2, de: MARIA, para: JOAO, quantidade: cotas(60) }),
    transferencia({ tx: 3, bloco: 10, logIndex: 3, de: JOAO, para: MARIA, quantidade: cotas(10) }),
    ...resgate({ tx: 4, bloco: 10, logIndex: 4, de: MARIA, quantidade: cotas(5) }),
    bloqueio({ tx: 5, bloco: 10, logIndex: 6, carteira: MARIA, motivo: "revisão cadastral" }),
  ];
  const esperado = [
    ["evento.emissao.recebida", "100"],
    ["evento.transferencia.enviada", "40"],
    ["evento.transferencia.recebida", "50"],
    ["evento.resgate.feito", "45"],
    ["evento.bloqueio.comMotivo", undefined],
  ];

  it("vários eventos no mesmo bloco saem na ordem do logIndex, com o saldo certo depois de cada um", () => {
    const frases = traduzir(historia, daMaria);
    expect(frases.map((f) => [f.chave, f.params["saldoDepois"]])).toEqual(esperado);
  });

  it("a ordem de entrada não muda a linha do tempo", () => {
    expect(traduzir(embaralhar(historia), daMaria)).toEqual(traduzir(historia, daMaria));
  });

  it("evento duplicado aparece uma vez só (consultar de novo não duplica)", () => {
    expect(traduzir([...historia, ...historia], daMaria)).toEqual(traduzir(historia, daMaria));
  });

  it("só entram os eventos da carteira consultada", () => {
    expect(traduzir(historia, doJoao).map((f) => f.chave)).toEqual([
      "evento.transferencia.recebida",
      "evento.transferencia.enviada",
    ]);
    expect(traduzir(historia, { carteira: ANA, explorador: EXPLORADOR })).toEqual([]);
  });

  it("aceita a carteira com maiúsculas e o explorador com barra no fim", () => {
    const maiuscula = `0x${MARIA.slice(2).toUpperCase()}` as Endereco;
    const frases = traduzir(historia, { carteira: maiuscula, explorador: `${EXPLORADOR}/` });
    expect(frases).toEqual(traduzir(historia, daMaria));
  });
});

describe("traduzir: tentativas recusadas por bloqueio", () => {
  // Maria recebe 100, é bloqueada no bloco 20 e desbloqueada no bloco 40.
  const historia = [
    ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
    bloqueio({ tx: 2, bloco: 20, logIndex: 0, carteira: MARIA, motivo: "revisão cadastral" }),
    desbloqueio({ tx: 5, bloco: 40, logIndex: 0, carteira: MARIA }),
    transferencia({ tx: 6, bloco: 50, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(10) }),
  ];
  const enviouBloqueada = tentativa({ tx: 3, bloco: 30, de: MARIA, para: JOAO, quantidade: cotas(7), bloqueada: MARIA });
  const comTentativas = (tentativas: ReturnType<typeof tentativa>[], carteira = MARIA) =>
    traduzir(historia, { carteira, explorador: EXPLORADOR, tentativasRecusadas: tentativas });

  it("entra no lugar certo da linha do tempo, com o selo de informado e sem mexer no saldo", () => {
    const frases = comTentativas([enviouBloqueada]);
    expect(frases.map((f) => f.chave)).toEqual([
      "evento.emissao.recebida",
      "evento.bloqueio.comMotivo",
      "evento.tentativa.suaCarteiraBloqueada",
      "evento.desbloqueio.feito",
      "evento.transferencia.enviada",
    ]);
    const frase = frases[2]!;
    expect(frase.selo).toBe("INFORMADO");
    expect(frase.eventoId).toBe(tx(3));
    expect(frase.linkProva).toBe(`${EXPLORADOR}/tx/${tx(3)}`);
    expect(frase.params).toMatchObject({ quantidade: "7", contraparte: JOAO, saldoDepois: "100", data: "2026-12-01" });
    expect(frasePt(frase)).toBe(
      `Você tentou enviar 7 cotas para a carteira ${JOAO}, mas a sua carteira estava bloqueada. Nada foi movido.`,
    );
    expect(campo(frase, "tentativa.quantidade")).toEqual({ campo: "tentativa.quantidade", valor: cotas(7), trecho: "quantidade" });
    expect(campo(frase, "tentativa.motivo")?.valor).toBe("CARTEIRA_BLOQUEADA");
    expect(campo(frase, "tentativa.fonte")?.valor).toBe("script de setup");
    expect(frases[4]!.params["saldoDepois"]).toBe("90"); // a tentativa não tirou nada
  });

  it("a mesma tentativa, vista por quem receberia", () => {
    const frase = comTentativas([enviouBloqueada], JOAO).find((f) => f.chave.startsWith("evento.tentativa"))!;
    expect(frase.chave).toBe("evento.tentativa.origemBloqueada");
    expect(frasePt(frase)).toBe(`A carteira ${MARIA} tentou enviar 7 cotas para você, mas ela estava bloqueada. Nada foi movido.`);
  });

  it("o bloqueio vale nos dois sentidos: destino bloqueado, visto pelos dois lados", () => {
    const paraBloqueada = tentativa({ tx: 4, bloco: 31, de: JOAO, para: MARIA, quantidade: cotas(3), bloqueada: MARIA });
    const daMariaBloqueada = comTentativas([paraBloqueada]).find((f) => f.chave.startsWith("evento.tentativa"))!;
    expect(daMariaBloqueada.chave).toBe("evento.tentativa.recebimentoRecusado");
    expect(frasePt(daMariaBloqueada)).toBe(
      `A carteira ${JOAO} tentou enviar 3 cotas para você, mas a sua carteira estava bloqueada. Nada foi movido.`,
    );
    const doJoaoQueEnviou = comTentativas([paraBloqueada], JOAO).find((f) => f.chave.startsWith("evento.tentativa"))!;
    expect(doJoaoQueEnviou.chave).toBe("evento.tentativa.destinoBloqueado");
    expect(frasePt(doJoaoQueEnviou)).toBe(`Você tentou enviar 3 cotas para a carteira ${MARIA}, mas ela estava bloqueada. Nada foi movido.`);
  });

  it("emissão e resgate recusados com a carteira bloqueada", () => {
    const emissaoRecusada = tentativa({ tx: 7, bloco: 32, de: null, para: MARIA, quantidade: cotas(50), bloqueada: MARIA });
    const resgateRecusado = tentativa({ tx: 8, bloco: 33, de: MARIA, para: null, quantidade: cotas(1), bloqueada: MARIA });
    const frases = comTentativas([resgateRecusado, emissaoRecusada]).filter((f) => f.chave.startsWith("evento.tentativa"));
    expect(frases.map((f) => frasePt(f))).toEqual([
      "Houve uma tentativa de emitir 50 cotas para você, mas a sua carteira estava bloqueada. Nada foi emitido.",
      "Você tentou resgatar 1 cota, mas a sua carteira estava bloqueada. Nada foi resgatado.",
    ]);
  });

  it("tentativa repetida aparece uma vez; a de outras carteiras e a sem bloco não entram", () => {
    const deOutros = tentativa({ tx: 9, bloco: 30, de: JOAO, para: ANA, quantidade: cotas(1), bloqueada: ANA });
    const semBloco = { ...enviouBloqueada, txHash: tx(10), bloco: undefined as unknown as number };
    const frases = comTentativas([enviouBloqueada, { ...enviouBloqueada }, deOutros, semBloco]);
    expect(frases.filter((f) => f.chave.startsWith("evento.tentativa"))).toHaveLength(1);
  });

  it("sem a lista de tentativas, a linha do tempo é a de antes", () => {
    expect(comTentativas([])).toEqual(traduzir(historia, daMaria));
  });
});

describe("traduzir: dados malformados não derrubam a linha do tempo", () => {
  it("evento sem hora válida sai com a data vazia", () => {
    const [transfer, proprio] = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF });
    const semHora = [
      { ...transfer!, timestamp: undefined as unknown as number },
      { ...proprio!, timestamp: undefined as unknown as number },
    ];
    const frase = unica(traduzir(semHora, daMaria));
    expect(frase.params).toMatchObject({ data: "", dataHora: "", quantidade: "100" });
  });

  it("Transfer sem o campo de origem é lido como cotas criadas, igual ao saldo", () => {
    const { de: _de, ...semOrigem } = logTransfer({ tx: 1, bloco: 10, logIndex: 0, de: null, para: MARIA, quantidade: cotas(100) });
    const frase = unica(traduzir([semOrigem as unknown as Parameters<typeof traduzir>[0][number]], daMaria));
    expect(frase.chave).toBe("evento.emissao.semReferencia");
    expect(campo(frase, "Transfer.from")?.valor).toBe("0x0000000000000000000000000000000000000000");
  });
});

describe("formatarCotas e paramsParaTela", () => {
  it("formata no idioma sem passar por ponto flutuante", () => {
    expect(formatarCotas("1176.470589", "pt-BR")).toBe("1.176,470589");
    expect(formatarCotas("1176.470589", "en")).toBe("1,176.470589");
    expect(formatarCotas("100", "pt-BR")).toBe("100");
    expect(formatarCotas("0.000001", "pt-BR")).toBe("0,000001");
    expect(formatarCotas("9007199254740993.000001", "pt-BR")).toBe("9.007.199.254.740.993,000001");
    expect(formatarCotas("-5.5", "pt-BR")).toBe("-5,5");
  });

  it("prepara quantidade, saldo e o número do plural para o catálogo", () => {
    expect(paramsParaTela({ quantidade: "1176.470589", saldoDepois: "2000", contraparte: JOAO }, "pt-BR")).toEqual({
      quantidade: "1.176,470589",
      saldoDepois: "2.000",
      contraparte: JOAO,
      n: 1176.470589,
    });
    expect(paramsParaTela({ motivo: "revisão" }, "pt-BR")).toEqual({ motivo: "revisão" });
  });

  it("na frase pronta, a quantidade pequena ou muito grande continua exata", () => {
    const frase = (quantidade: string) =>
      frasePt(unica(traduzir(emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade, ref: REF }), daMaria)));
    expect(frase("1")).toBe("Você recebeu 0,000001 cota emitida neste contrato.");
    expect(frase("19607843138")).toBe("Você recebeu 19.607,843138 cotas emitidas neste contrato.");
    expect(frase("9007199254740993000001")).toBe(
      "Você recebeu 9.007.199.254.740.993,000001 cotas emitidas neste contrato.",
    );
  });
});

describe("catálogo em português", () => {
  it("toda chave que o tradutor usa tem texto, e o catálogo não tem chave sobrando", () => {
    const usadas = [...Object.values(CHAVES), ...Object.values(CHAVES_DE_COMPLEMENTO)].sort();
    expect(todasAsChaves().sort()).toEqual(usadas);
    for (const chave of usadas) expect(textoDaChave(chave)).not.toBe("");
  });

  it("nenhuma frase usa o \"#\" do plural, que arredondaria a quantidade para 3 casas", () => {
    for (const chave of todasAsChaves()) expect(textoDaChave(chave), chave).not.toContain("#");
  });

  it("nenhuma frase usa as palavras proibidas na tela principal (seção 4.2)", () => {
    const proibidas = /zero-knowledge|\bzk\b|merkle|\bprova\b|hash|nullifier|circuito|token|wallet/i;
    for (const chave of todasAsChaves()) expect(textoDaChave(chave), chave).not.toMatch(proibidas);
  });
});
