// traduzir com o valor diário da cota (nível difícil do D-5): cada publicação ou correção do
// valor, feita pela gestora no ValorCota, entra na linha do tempo da carteira que tinha cotas
// naquele momento, com a posição em reais calculada sem ponto flutuante (seção 6.2, historicoValor).
import { describe, expect, it } from "vitest";
import {
  CHAVES,
  CHAVES_DE_COMPLEMENTO,
  formatarDataLonga,
  formatarMoeda6,
  LIMITE_DO_MOTIVO,
  limparMotivo,
  paramsParaTela,
  traduzir,
} from "../src/tradutor";
import type { FraseTraduzida } from "../src/tipos";
import {
  EXPLORADOR,
  JOAO,
  MARIA,
  REF,
  cotas,
  emissao,
  embaralhar,
  resgate,
  tentativa,
  transferencia,
  tx,
  valorDaCota,
} from "./apoio/fabrica";
import { frasePt } from "./apoio/renderizar";

/** O Intl separa o símbolo da moeda com espaço que não quebra; nos testes, espaço comum. */
const limpo = (texto: string) => texto.replace(/ /g, " ");
const texto = (f: FraseTraduzida) => limpo(frasePt(f));
const textoDoComplemento = (f: FraseTraduzida, i = 0) => limpo(frasePt(f.complementos![i]!));

// Maria recebe 1.500 cotas no bloco 10; a gestora publica o valor no bloco 20.
const aporte = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(1500), ref: REF });
const publicacao = valorDaCota({ tx: 2, bloco: 20, logIndex: 0 });

function daMaria(historicoValor: Parameters<typeof traduzir>[1]["historicoValor"]) {
  return { carteira: MARIA, explorador: EXPLORADOR, historicoValor };
}

describe("traduzir: publicação do valor da cota", () => {
  it("vira uma frase informada pela gestora, com a posição em reais daquele momento", () => {
    const frases = traduzir(aporte, daMaria([publicacao]));
    expect(frases.map((f) => f.chave)).toEqual([CHAVES.EMISSAO_RECEBIDA, CHAVES.VALOR_PUBLICADO]);
    const f = frases[1]!;
    expect(f.eventoId).toBe(publicacao.id);
    expect(f.selo).toBe("INFORMADO");
    expect(f.linkProva).toBe(`${EXPLORADOR}/tx/${tx(2)}`);
    // 1.500 cotas x US$ 10,20 x R$ 5,00 = R$ 76.500,00, em unidades com 6 casas
    expect(f.params).toMatchObject({
      dataFoto: "2026-12-01",
      preco: "10200000",
      cambio: "5000000",
      valorPosicao: "76500000000",
      quantidade: "1500",
      saldoDepois: "1500",
    });
    expect(f.complementos).toBeUndefined();
    expect(texto(f)).toBe(
      "A gestora publicou o valor da cota de 1 de dezembro de 2026: US$ 10,20 por cota, com o dólar a R$ 5,00. " +
        "Nesse valor, as suas 1.500 cotas valiam cerca de R$ 76.500.",
    );
  });

  it("posição de menos de R$ 1 diz \"menos de R$ 1\", e não \"cerca de R$ 0\" (revisão de 01/12)", () => {
    // 0,01 cota x US$ 10,20 x R$ 5,00 = R$ 0,51
    const migalha = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: "10000", ref: REF });
    const f = traduzir(migalha, daMaria([publicacao]))[1]!;
    expect(f.chave).toBe(CHAVES.VALOR_PUBLICADO_MENOS_DE_UM_REAL);
    expect(f.selo).toBe("INFORMADO");
    expect(f.params["valorPosicao"]).toBe("510000");
    expect(texto(f)).toBe(
      "A gestora publicou o valor da cota de 1 de dezembro de 2026: US$ 10,20 por cota, com o dólar a R$ 5,00. " +
        "Nesse valor, a sua 0,01 cota valia menos de R$ 1.",
    );
    const correcao = valorDaCota({ tx: 3, bloco: 25, logIndex: 0, versao: 2, preco: "10300000", motivo: "erro" });
    const c = traduzir(migalha, daMaria([publicacao, correcao]))[2]!;
    expect(c.chave).toBe(CHAVES.VALOR_CORRIGIDO_MENOS_DE_UM_REAL);
    expect(texto(c)).toMatch(/Com a correção, a sua 0,01 cota valia menos de R\$ 1\.$/);
    expect(c.complementos!.map((x) => x.chave)).toEqual([CHAVES_DE_COMPLEMENTO.MOTIVO_DA_CORRECAO]);
  });

  it("a partir de R$ 1, a frase continua \"cerca de\"", () => {
    // Com a cota a US$ 1,00 e o dólar a R$ 1,00, 1 cota vale exatamente R$ 1: o limite fica em "cerca de".
    const umaCota = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(1), ref: REF });
    const f = traduzir(umaCota, daMaria([{ ...publicacao, precoCotaUSD6: "1000000", cambioBRLporUSD6: "1000000" }]))[1]!;
    expect(f.chave).toBe(CHAVES.VALOR_PUBLICADO);
    expect(texto(f)).toMatch(/a sua 1 cota valia cerca de R\$ 1\.$/);
  });

  it("carteira sem cotas naquele bloco não recebe linha de preço", () => {
    // Antes do aporte, Maria não tinha nada: a publicação do bloco 5 não aparece para ela.
    const antes = valorDaCota({ tx: 3, bloco: 5, logIndex: 0 });
    expect(traduzir(aporte, daMaria([antes])).map((f) => f.chave)).toEqual([CHAVES.EMISSAO_RECEBIDA]);
    // Depois de resgatar tudo, também não.
    const tudo = [...aporte, ...resgate({ tx: 4, bloco: 15, logIndex: 0, de: MARIA, quantidade: cotas(1500) })];
    expect(traduzir(tudo, daMaria([publicacao])).map((f) => f.chave)).toEqual([CHAVES.EMISSAO_RECEBIDA, CHAVES.RESGATE]);
    // E uma carteira que nunca teve cotas não ganha linha nenhuma.
    expect(traduzir(aporte, { carteira: JOAO, explorador: EXPLORADOR, historicoValor: [publicacao] })).toEqual([]);
  });

  it("no mesmo bloco, a ordem é a do logIndex: o saldo conta só o que veio antes", () => {
    // Bloco 30: Maria envia 500 cotas (logIndex 1), a gestora publica (logIndex 2), Maria recebe 100 (logIndex 3).
    const eventos = [
      ...aporte,
      transferencia({ tx: 5, bloco: 30, logIndex: 1, de: MARIA, para: JOAO, quantidade: cotas(500) }),
      transferencia({ tx: 7, bloco: 30, logIndex: 3, de: JOAO, para: MARIA, quantidade: cotas(100) }),
    ];
    const valor = valorDaCota({ tx: 6, bloco: 30, logIndex: 2 });
    const frases = traduzir(eventos, daMaria([valor]));
    expect(frases.map((f) => f.chave)).toEqual([
      CHAVES.EMISSAO_RECEBIDA,
      CHAVES.TRANSFERENCIA_ENVIADA,
      CHAVES.VALOR_PUBLICADO,
      CHAVES.TRANSFERENCIA_RECEBIDA,
    ]);
    // 1.000 cotas x R$ 51,00
    expect(frases[2]!.params).toMatchObject({ quantidade: "1000", valorPosicao: "51000000000" });
    // A ordem de entrada não muda nada.
    expect(traduzir(embaralhar(eventos), daMaria([valor]))).toEqual(frases);
  });

  it("um valor publicado no logIndex 0 vem antes da emissão do mesmo bloco, e então não aparece", () => {
    const mesmoBloco = valorDaCota({ tx: 8, bloco: 10, logIndex: 0 });
    const depois = emissao({ tx: 1, bloco: 10, logIndex: 1, para: MARIA, quantidade: cotas(1500), ref: REF });
    expect(traduzir(depois, daMaria([mesmoBloco])).map((f) => f.chave)).toEqual([CHAVES.EMISSAO_RECEBIDA]);
  });

  it("tentativa recusada do mesmo bloco continua depois de tudo o que está no bloco", () => {
    const eventos = [...aporte];
    const recusada = tentativa({ tx: 9, bloco: 20, de: MARIA, para: JOAO, quantidade: cotas(1), bloqueada: MARIA });
    const frases = traduzir(eventos, { ...daMaria([publicacao]), tentativasRecusadas: [recusada] });
    expect(frases.map((f) => f.chave)).toEqual([
      CHAVES.EMISSAO_RECEBIDA,
      CHAVES.VALOR_PUBLICADO,
      CHAVES.TENTATIVA_SUA_CARTEIRA_BLOQUEADA,
    ]);
  });

  it("posição em reais exata, com fração de cota e preço com mais casas", () => {
    // 1.176,470589 cotas x US$ 10,2345 x R$ 5,4321 = R$ 65.405,679395 (6 casas, arredondado para baixo)
    const quebrado = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: "1176470589", ref: REF });
    const valor = valorDaCota({ tx: 2, bloco: 20, logIndex: 0, preco: "10234500", cambio: "5432100" });
    const f = traduzir(quebrado, daMaria([valor]))[1]!;
    const esperado = (1176470589n * 10234500n * 5432100n) / 10n ** 12n;
    expect(f.params["valorPosicao"]).toBe(esperado.toString());
    expect(esperado.toString()).toBe("65405679395");
    expect(texto(f)).toBe(
      "A gestora publicou o valor da cota de 1 de dezembro de 2026: US$ 10,2345 por cota, com o dólar a R$ 5,4321. " +
        "Nesse valor, as suas 1.176,470589 cotas valiam cerca de R$ 65.405.",
    );
  });

  it("uma cota fica no singular", () => {
    const uma = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(1), ref: REF });
    expect(texto(traduzir(uma, daMaria([publicacao]))[1]!)).toMatch(/Nesse valor, a sua 1 cota valia cerca de R\$ 51\.$/);
  });

  it("leitura em duas camadas: os campos do ValorPublicado e o trecho da frase que cada um explica", () => {
    const f = traduzir(aporte, daMaria([publicacao]))[1]!;
    expect(f.bruto).toEqual([
      { campo: "ValorPublicado.snapshotId", valor: "1", trecho: "" },
      { campo: "ValorPublicado.versao", valor: "1", trecho: "" },
      { campo: "ValorPublicado.dataISO", valor: "2026-12-01", trecho: "dataFoto" },
      { campo: "ValorPublicado.precoCotaUSD6", valor: "10200000", trecho: "preco" },
      { campo: "ValorPublicado.cambioBRLporUSD6", valor: "5000000", trecho: "cambio" },
      { campo: "timestamp", valor: String(publicacao.timestamp), trecho: "data" },
      { campo: "bloco", valor: "20", trecho: "" },
      { campo: "txHash", valor: tx(2), trecho: "" },
    ]);
  });

  it("a mesma publicação repetida aparece uma vez; dado ilegível é ignorado", () => {
    const ilegivel = { ...valorDaCota({ tx: 10, bloco: 21, logIndex: 0 }), precoCotaUSD6: "10,20" };
    const semBloco = { ...valorDaCota({ tx: 11, bloco: 22, logIndex: 0 }), bloco: Number.NaN };
    const frases = traduzir(aporte, daMaria([publicacao, { ...publicacao }, ilegivel, semBloco]));
    expect(frases.map((f) => f.chave)).toEqual([CHAVES.EMISSAO_RECEBIDA, CHAVES.VALOR_PUBLICADO]);
  });

  it("sem historicoValor, a linha do tempo é a de antes", () => {
    expect(traduzir(aporte, daMaria(undefined))).toEqual(traduzir(aporte, { carteira: MARIA, explorador: EXPLORADOR }));
    expect(traduzir(aporte, daMaria([]))).toEqual(traduzir(aporte, { carteira: MARIA, explorador: EXPLORADOR }));
  });
});

describe("traduzir: correção do valor da cota", () => {
  const errado = valorDaCota({ tx: 2, bloco: 20, logIndex: 0, preco: "10020000" });
  const correcao = valorDaCota({ tx: 3, bloco: 25, logIndex: 0, versao: 2, motivo: "preço digitado com os números trocados" });

  it("diz que a gestora corrigiu, com a posição pelo valor novo e o motivo à parte, cada um com o selo da gestora", () => {
    const frases = traduzir(aporte, daMaria([errado, correcao]));
    expect(frases.map((f) => f.chave)).toEqual([CHAVES.EMISSAO_RECEBIDA, CHAVES.VALOR_PUBLICADO, CHAVES.VALOR_CORRIGIDO]);
    // 1.500 x US$ 10,02 x R$ 5,00 = R$ 75.150
    expect(texto(frases[1]!)).toMatch(/US\$ 10,02 por cota.*cerca de R\$ 75\.150\.$/);
    const f = frases[2]!;
    expect(f.selo).toBe("INFORMADO");
    expect(f.linkProva).toBe(`${EXPLORADOR}/tx/${tx(3)}`);
    expect(texto(f)).toBe(
      "A gestora corrigiu o valor da cota de 1 de dezembro de 2026 para US$ 10,20 por cota, com o dólar a R$ 5,00. " +
        "Com a correção, as suas 1.500 cotas valiam cerca de R$ 76.500.",
    );
    expect(f.complementos).toEqual([
      {
        chave: CHAVES_DE_COMPLEMENTO.MOTIVO_DA_CORRECAO,
        params: { motivo: "preço digitado com os números trocados" },
        selo: "INFORMADO",
      },
    ]);
    expect(textoDoComplemento(f)).toBe("Motivo informado pela gestora: preço digitado com os números trocados.");
    expect(f.bruto.map((b) => [b.campo, b.valor, b.trecho])).toEqual([
      ["ValorCorrigido.snapshotId", "1", "dataFoto"],
      ["ValorCorrigido.versao", "2", ""],
      ["ValorCorrigido.novoPrecoCotaUSD6", "10200000", "preco"],
      ["ValorCorrigido.novoCambioBRLporUSD6", "5000000", "cambio"],
      ["ValorCorrigido.motivo", "preço digitado com os números trocados", "motivo"],
      ["timestamp", String(correcao.timestamp), "data"],
      ["bloco", "25", ""],
      ["txHash", tx(3), ""],
    ]);
  });

  it("correção sem motivo legível: o fato continua informado e o que falta vira aviso", () => {
    for (const motivo of [null, "", "   "]) {
      const f = traduzir(aporte, daMaria([{ ...correcao, motivo }]))[1]!;
      expect(f.chave).toBe(CHAVES.VALOR_CORRIGIDO);
      expect(f.params["motivo"]).toBeUndefined();
      expect(f.complementos).toEqual([{ chave: CHAVES_DE_COMPLEMENTO.MOTIVO_AUSENTE, params: {}, selo: "NAO_CONFIRMADO" }]);
    }
  });

  it("motivo longo ou com quebras de linha sai limpo e cortado, como no Histórico do valor (revisão de 01/12)", () => {
    const bruto = `números\n\n   trocados  ${"x".repeat(300)}`;
    const f = traduzir(aporte, daMaria([errado, { ...correcao, motivo: bruto }]))[2]!;
    const motivo = f.complementos![0]!.params["motivo"]!;
    expect(motivo).toBe(limparMotivo(bruto));
    expect(motivo).toHaveLength(LIMITE_DO_MOTIVO);
    expect(motivo.startsWith("números trocados xxx")).toBe(true);
    expect(motivo.endsWith("…")).toBe(true);
    expect(motivo).not.toMatch(/\n/);
    expect(f.params["motivo"]).toBe(motivo);
    // O registro bruto continua mostrando o que está no log, como está.
    expect(f.bruto.find((b) => b.campo === "ValorCorrigido.motivo")?.valor).toBe(bruto);
  });

  it("motivo curto não muda, só perde os espaços sobrando", () => {
    const f = traduzir(aporte, daMaria([errado, { ...correcao, motivo: "  erro\nde digitação " }]))[2]!;
    expect(f.complementos![0]!.params["motivo"]).toBe("erro de digitação");
  });

  it("correção também só aparece para quem tinha cotas naquele bloco", () => {
    const tudo = [...aporte, ...resgate({ tx: 4, bloco: 22, logIndex: 0, de: MARIA, quantidade: cotas(1500) })];
    expect(traduzir(tudo, daMaria([errado, correcao])).map((f) => f.chave)).toEqual([
      CHAVES.EMISSAO_RECEBIDA,
      CHAVES.VALOR_PUBLICADO,
      CHAVES.RESGATE,
    ]);
  });
});

describe("formatação do valor para o catálogo", () => {
  it("moeda com centavos exatos e mais casas só quando existem, sem ponto flutuante", () => {
    expect(limpo(formatarMoeda6("10200000", "USD", "pt-BR"))).toBe("US$ 10,20");
    expect(limpo(formatarMoeda6("10234500", "USD", "pt-BR"))).toBe("US$ 10,2345");
    expect(limpo(formatarMoeda6("5000000", "BRL", "pt-BR"))).toBe("R$ 5,00");
    expect(limpo(formatarMoeda6("123456789012345678901234567", "BRL", "pt-BR"))).toBe(
      "R$ 123.456.789.012.345.678.901,234567",
    );
    expect(limpo(formatarMoeda6("76500999999", "BRL", "pt-BR", { inteiro: true }))).toBe("R$ 76.500");
    expect(limpo(formatarMoeda6("76500000000", "BRL", "en-US", { inteiro: true }))).toBe("R$76,500");
    expect(formatarMoeda6("abc", "BRL", "pt-BR")).toBe("abc");
  });

  it("data da foto por extenso, como dia do calendário (não muda com o fuso)", () => {
    expect(formatarDataLonga("2026-12-01", "pt-BR")).toBe("1 de dezembro de 2026");
    expect(formatarDataLonga("2026-12-01", "en-US")).toBe("December 1, 2026");
    expect(formatarDataLonga("2026-02-30", "pt-BR")).toBe("2026-02-30");
  });

  it("paramsParaTela formata preço, câmbio, posição e data, e mantém o resto", () => {
    const p = paramsParaTela(
      { dataFoto: "2026-12-01", preco: "10200000", cambio: "5000000", valorPosicao: "76500000000", quantidade: "1500" },
      "pt-BR",
    );
    expect(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === "string" ? limpo(v) : v]))).toEqual({
      dataFoto: "1 de dezembro de 2026",
      preco: "US$ 10,20",
      cambio: "R$ 5,00",
      valorPosicao: "R$ 76.500",
      quantidade: "1.500",
      n: 1500,
    });
  });
});
