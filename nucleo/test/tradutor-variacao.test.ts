// Variação do valor da posição de uma foto para a seguinte, só pelo preço e pelo câmbio que a
// gestora publicou (não mistura movimentações): saldo naquele momento x (preço novo x câmbio novo
// - preço anterior x câmbio anterior), em BigInt, arredondada para baixo em reais inteiros.
import { describe, expect, it } from "vitest";
import { CHAVES, CHAVES_DE_COMPLEMENTO, traduzir, variacaoDoValor } from "../src/tradutor";
import type { FraseTraduzida } from "../src/tipos";
import { EXPLORADOR, JOAO, MARIA, REF, cotas, emissao, resgate, transferencia, valorDaCota } from "./apoio/fabrica";
import { frasePt } from "./apoio/renderizar";

const limpo = (texto: string) => texto.replace(/\u00a0/g, " ");
const complementos = (f: FraseTraduzida) => (f.complementos ?? []).map((c) => [c.selo, limpo(frasePt(c))]);

// Maria recebe 1.500 cotas no bloco 10. Foto 1 (30/11) no bloco 20: US$ 10,20 e R$ 5,00 (R$ 51,00 por cota).
const aporte = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(1500), ref: REF });
const foto1 = valorDaCota({ tx: 2, bloco: 20, logIndex: 0, snapshotId: 1, dataISO: "2026-11-30" });
const foto2 = (preco: string, cambio: string, bloco = 30) =>
  valorDaCota({ tx: 3, bloco, logIndex: 0, snapshotId: 2, dataISO: "2026-12-01", preco, cambio });

const daMaria = (historicoValor: Parameters<typeof traduzir>[1]["historicoValor"], eventos = aporte) =>
  traduzir(eventos, { carteira: MARIA, explorador: EXPLORADOR, historicoValor }).filter((f) =>
    f.chave.startsWith("evento.valor."),
  );

describe("variacaoDoValor (conta pura)", () => {
  const de = (p: string, c: string) => ({ precoCotaUSD6: BigInt(p), cambioBRLporUSD6: BigInt(c) });

  it("subida, descida e igual, em reais inteiros (com 6 casas zeradas)", () => {
    // 1.500 x (10,30 x 5,10 - 10,20 x 5,00) = 1.500 x 1,53 = R$ 2.295
    expect(variacaoDoValor(1_500_000_000n, de("10200000", "5000000"), de("10300000", "5100000"))).toEqual({
      direcao: "MAIS",
      brl6: "2295000000",
      menosDeUmReal: false,
    });
    // 1.500 x (10,02 x 5,00 - 10,20 x 5,00) = -1.500 x 0,90 = -R$ 1.350
    expect(variacaoDoValor(1_500_000_000n, de("10200000", "5000000"), de("10020000", "5000000"))).toEqual({
      direcao: "MENOS",
      brl6: "1350000000",
      menosDeUmReal: false,
    });
    // Preço e câmbio diferentes, mas o mesmo produto (10,00 x 5,10 = 10,20 x 5,00): igual.
    expect(variacaoDoValor(1_500_000_000n, de("10200000", "5000000"), de("10000000", "5100000"))).toEqual({
      direcao: "IGUAL",
      brl6: "0",
      menosDeUmReal: false,
    });
  });

  it("arredonda para baixo o tamanho da diferença, nos dois sentidos", () => {
    // 1 cota x (10,21 - 10,20) x 5,00 = R$ 0,05: diferença de menos de R$ 1
    expect(variacaoDoValor(1_000_000n, de("10200000", "5000000"), de("10210000", "5000000"))).toEqual({
      direcao: "MAIS",
      brl6: "0",
      menosDeUmReal: true,
    });
    expect(variacaoDoValor(1_000_000n, de("10210000", "5000000"), de("10200000", "5000000"))).toEqual({
      direcao: "MENOS",
      brl6: "0",
      menosDeUmReal: true,
    });
    // 30 cotas x 0,05 = R$ 1,50 -> R$ 1 (para baixo), e -R$ 1,50 -> R$ 1 a menos (nunca R$ 2)
    expect(variacaoDoValor(30_000_000n, de("10200000", "5000000"), de("10210000", "5000000")).brl6).toBe("1000000");
    expect(variacaoDoValor(30_000_000n, de("10210000", "5000000"), de("10200000", "5000000")).brl6).toBe("1000000");
  });

  it("BigInt exato com frações e números grandes, sem ponto flutuante", () => {
    const saldo = 1_176_470_589n; // 1.176,470589 cotas
    const antes = de("10234500", "5432100");
    const depois = de("10334500", "5532100");
    const diff = saldo * (10334500n * 5532100n - 10234500n * 5432100n);
    const reais = diff / 10n ** 18n;
    expect(variacaoDoValor(saldo, antes, depois)).toEqual({
      direcao: "MAIS",
      brl6: (reais * 10n ** 6n).toString(),
      menosDeUmReal: false,
    });
    expect(reais).toBe(1854n); // R$ 1.854,89 -> R$ 1.854
    // 10^30 unidades: um número que ponto flutuante não guarda exato
    const enorme = 10n ** 30n + 7n;
    const r = variacaoDoValor(enorme, de("1000001", "1000000"), de("1000003", "1000000"));
    expect(r.brl6).toBe((((enorme * 2_000_000n) / 10n ** 18n) * 10n ** 6n).toString());
  });

  it("saldo zero não varia; decimals diferente de 6 é respeitado", () => {
    expect(variacaoDoValor(0n, de("10200000", "5000000"), de("99000000", "5000000"))).toEqual({
      direcao: "IGUAL",
      brl6: "0",
      menosDeUmReal: false,
    });
    // 2 decimals: 150000 unidades = 1.500 cotas
    expect(variacaoDoValor(150_000n, de("10200000", "5000000"), de("10020000", "5000000"), 2).brl6).toBe("1350000000");
  });
});

describe("traduzir: variação do valor na linha do tempo", () => {
  it("subida: a publicação da foto nova ganha um complemento da gestora com quanto a mais", () => {
    const [primeira, segunda] = daMaria([foto1, foto2("10300000", "5100000")]);
    // A primeira publicação que a carteira vê não tem com o que comparar.
    expect(primeira!.complementos).toBeUndefined();
    expect(segunda!.complementos).toEqual([
      {
        chave: CHAVES_DE_COMPLEMENTO.VARIACAO_MAIOR,
        params: { variacao: "2295000000", dataFotoAnterior: "2026-11-30" },
        selo: "INFORMADO",
      },
    ]);
    expect(complementos(segunda!)).toEqual([
      [
        "INFORMADO",
        "Pelo valor publicado, as suas cotas valiam cerca de R$ 2.295 a mais que pelo valor de 30 de novembro de 2026, só pela mudança do preço e do dólar informados pela gestora.",
      ],
    ]);
  });

  it("descida: diz quanto a menos", () => {
    const segunda = daMaria([foto1, foto2("10020000", "5000000")])[1]!;
    expect(complementos(segunda)).toEqual([
      [
        "INFORMADO",
        "Pelo valor publicado, as suas cotas valiam cerca de R$ 1.350 a menos que pelo valor de 30 de novembro de 2026, só pela mudança do preço e do dólar informados pela gestora.",
      ],
    ]);
  });

  it("igual: diz que ficou igual; diferença de centavos diz que é de menos de R$ 1", () => {
    const igual = daMaria([foto1, foto2("10000000", "5100000")])[1]!;
    expect(igual.complementos?.[0]?.chave).toBe(CHAVES_DE_COMPLEMENTO.VARIACAO_IGUAL);
    expect(complementos(igual)).toEqual([
      [
        "INFORMADO",
        "Pelo valor publicado, as suas cotas valiam o mesmo que pelo valor de 30 de novembro de 2026: o preço e o dólar informados pela gestora não mudaram o valor delas.",
      ],
    ]);
    const uma = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(1), ref: REF });
    const pouca = daMaria([foto1, foto2("10210000", "5000000")], uma)[1]!;
    expect(pouca.complementos?.[0]?.chave).toBe(CHAVES_DE_COMPLEMENTO.VARIACAO_MENOS_DE_UM_REAL);
    expect(complementos(pouca)[0]![1]).toBe(
      "Pelo valor publicado, as suas cotas valiam quase o mesmo que pelo valor de 30 de novembro de 2026: a diferença, só pela mudança do preço e do dólar informados pela gestora, é de menos de R$ 1.",
    );
  });

  it("correção da mesma foto não mostra variação: só o motivo", () => {
    const correcao = valorDaCota({ tx: 4, bloco: 25, logIndex: 0, snapshotId: 1, dataISO: "2026-11-30", versao: 2, preco: "10300000", motivo: "erro" });
    const frases = daMaria([foto1, correcao]);
    expect(frases.map((f) => f.chave)).toEqual([CHAVES.VALOR_PUBLICADO, CHAVES.VALOR_CORRIGIDO]);
    expect(frases[1]!.complementos?.map((c) => c.chave)).toEqual([CHAVES_DE_COMPLEMENTO.MOTIVO_DA_CORRECAO]);
  });

  it("a foto nova compara com a versão que valia da foto anterior (depois da correção)", () => {
    // Foto 1 corrigida para US$ 10,30 antes da foto 2; a foto 2 a US$ 10,30 fica igual à versão corrigida.
    const correcao = valorDaCota({ tx: 4, bloco: 25, logIndex: 0, snapshotId: 1, dataISO: "2026-11-30", versao: 2, preco: "10300000" });
    const frases = daMaria([foto1, correcao, foto2("10300000", "5000000")]);
    expect(frases[2]!.complementos?.[0]?.chave).toBe(CHAVES_DE_COMPLEMENTO.VARIACAO_IGUAL);
    // E uma correção da foto 1 que chega DEPOIS da foto 2 não muda a comparação já feita.
    const tardia = valorDaCota({ tx: 5, bloco: 40, logIndex: 0, snapshotId: 1, dataISO: "2026-11-30", versao: 2, preco: "10300000" });
    const outra = daMaria([foto1, foto2("10300000", "5000000"), tardia]);
    expect(outra[1]!.complementos?.[0]?.params).toEqual({ variacao: "750000000", dataFotoAnterior: "2026-11-30" });
    expect(outra[2]!.chave).toBe(CHAVES.VALOR_CORRIGIDO);
  });

  it("usa o saldo daquele momento, não o de hoje, e não conta as movimentações como variação", () => {
    // Entre as fotos, Maria envia 500 cotas: a variação é sobre as 1.000 que ela tinha na foto 2.
    const eventos = [...aporte, transferencia({ tx: 6, bloco: 25, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(500) })];
    const segunda = daMaria([foto1, foto2("10020000", "5000000")], eventos)[1]!;
    // 1.000 x 0,90 = R$ 900 a menos (a saída de 500 cotas não entra na conta)
    expect(segunda.complementos?.[0]?.params).toEqual({ variacao: "900000000", dataFotoAnterior: "2026-11-30" });
  });

  it("a primeira publicação que a carteira vê não tem variação, mesmo que haja foto anterior", () => {
    // Maria só recebe cotas depois da foto 1: a foto 2 é a primeira linha de valor dela.
    const tarde = emissao({ tx: 1, bloco: 22, logIndex: 0, para: MARIA, quantidade: cotas(1500), ref: REF });
    const frases = daMaria([foto1, foto2("10300000", "5100000")], tarde);
    expect(frases).toHaveLength(1);
    expect(frases[0]!.complementos).toBeUndefined();
  });

  it("saldo zero: sem linha de valor, e portanto sem variação", () => {
    const tudo = [...aporte, ...resgate({ tx: 7, bloco: 25, logIndex: 0, de: MARIA, quantidade: cotas(1500) })];
    expect(daMaria([foto1, foto2("10300000", "5100000")], tudo).map((f) => f.params["dataFoto"])).toEqual(["2026-11-30"]);
  });

  it("com uma foto só (como no cache real de hoje), nenhuma variação aparece", () => {
    const correcao = valorDaCota({ tx: 4, bloco: 25, logIndex: 0, snapshotId: 1, versao: 2, motivo: "erro" });
    const frases = daMaria([foto1, correcao]);
    const chaves = frases.flatMap((f) => (f.complementos ?? []).map((c) => c.chave));
    expect(chaves.some((c) => c.startsWith("evento.complemento.variacao"))).toBe(false);
  });
});
