// Valor diário da cota na tela /cota (nível difícil do D-5): as publicações e correções da gestora
// entram na linha do tempo de quem tinha cotas, e o bloco "Histórico do valor da cota" mostra
// cada foto com as versões. Usa o cache de desenvolvimento (web/public/dev/cache.json), FICTÍCIO.
import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { CHAVES, paramsParaTela, type Cache } from "@hacklab/nucleo";
import ptBase from "../../messages/pt.json";
import ptCota from "../../messages/cota/pt.json";
import enCota from "../../messages/cota/en.json";
import esCota from "../../messages/cota/es.json";
import cacheDev from "../../public/dev/cache.json";
import {
  consultarCarteira,
  montarHistoricoDoValor,
  tipoParaALina,
  type DadosDaCota,
} from "../../app/[locale]/cota/extrato";

const NORMAL = "0xe4973a901a68aa4b2332f4a66b9d16e043291743"; // 1.500 cotas
const ZERADA = "0xd0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0"; // resgatou tudo em 29/11
const HOJE = "2026-12-01";

function copiaDoCache(): Cache {
  return structuredClone(cacheDev) as unknown as Cache;
}

function dados(cache: Cache = copiaDoCache(), blocoSeguro = cache.blocoFinal): DadosDaCota {
  return { cache, origem: { tipo: "COPIA", geradoEm: cache.geradoEm }, blocoSeguro, papeis: null };
}

function extratoDe(carteira: string, d: DadosDaCota = dados()) {
  const r = consultarCarteira(d, carteira, HOJE);
  if (r.tipo !== "EXTRATO") throw new Error(`esperava extrato, veio ${r.tipo}`);
  return r.extrato;
}

function tradutor(catalogo: Record<string, unknown> = { ...ptBase, ...ptCota }) {
  return createTranslator({
    locale: "pt",
    messages: catalogo,
    onError: (erro) => {
      throw erro;
    },
  }) as unknown as (chave: string, valores?: Record<string, string | number>) => string;
}

const limpo = (texto: string) => texto.replace(/ /g, " ");

describe("valor da cota na linha do tempo", () => {
  it("quem tem cotas vê a publicação de cada foto e a correção, no fim, com o selo da gestora", () => {
    const e = extratoDe(NORMAL);
    const doValor = e.frases.filter((f) => f.chave.startsWith("evento.valor."));
    expect(doValor.map((f) => f.chave)).toEqual([CHAVES.VALOR_PUBLICADO, CHAVES.VALOR_PUBLICADO, CHAVES.VALOR_CORRIGIDO]);
    // Vêm depois de todas as movimentações, que terminaram em 29/11.
    expect(e.frases.slice(-3)).toEqual(doValor);
    for (const f of doValor) {
      expect(f.selo).toBe("INFORMADO");
      expect(f.movimento).toBe("NENHUM");
      expect(f.confirmada).toBe(true);
      expect(f.linkProva).toMatch(/^https:\/\/sepolia\.etherscan\.io\/tx\/0x[0-9a-f]{64}$/);
    }
    const t = tradutor();
    const textos = doValor.map((f) => limpo(t(f.chave, paramsParaTela(f.params, "pt-BR"))));
    expect(textos).toEqual([
      "A gestora publicou o valor da cota de 30 de novembro de 2026: US$ 10,20 por cota, com o dólar a R$ 5,00. Nesse valor, as suas 1.500 cotas valiam cerca de R$ 76.500.",
      "A gestora publicou o valor da cota de 1 de dezembro de 2026: US$ 10,02 por cota, com o dólar a R$ 5,00. Nesse valor, as suas 1.500 cotas valiam cerca de R$ 75.150.",
      "A gestora corrigiu o valor da cota de 1 de dezembro de 2026 para US$ 10,20 por cota, com o dólar a R$ 5,00. Com a correção, as suas 1.500 cotas valiam cerca de R$ 76.500.",
    ]);
    const correcao = doValor[2]!;
    expect(correcao.complementos?.map((c) => [c.selo, t(c.chave, paramsParaTela(c.params, "pt-BR"))])).toEqual([
      ["INFORMADO", "Motivo informado pela gestora: preço publicado com dois números trocados."],
    ]);
  });

  it("carteira que já não tinha cotas não recebe linha de preço", () => {
    expect(extratoDe(ZERADA).frases.some((f) => f.chave.startsWith("evento.valor."))).toBe(false);
  });

  it("o saldo do resumo não muda por causa das linhas de preço", () => {
    expect(extratoDe(NORMAL).saldo).toMatchObject({ cotas: "1500", reconstruidoCotas: "1500", confereHistorico: true });
  });

  it("sem historicoValor no cache, nada muda e o bloco do histórico não aparece", () => {
    const cache = copiaDoCache();
    delete cache.historicoValor;
    const e = extratoDe(NORMAL, dados(cache));
    expect(e.historicoValor).toBeNull();
    expect(e.frases.some((f) => f.chave.startsWith("evento.valor."))).toBe(false);
    // historicoValor fora do formato também não derruba a tela
    (cache as unknown as Record<string, unknown>)["historicoValor"] = "quebrado";
    expect(extratoDe(NORMAL, dados(cache)).historicoValor).toBeNull();
  });
});

describe("bloco Histórico do valor da cota", () => {
  it("uma linha por foto, com a versão que vale, o motivo da correção e o link de cada registro", () => {
    const h = extratoDe(NORMAL).historicoValor!;
    expect(h.map((f) => [f.snapshotId, f.dataISO, f.atual.versao, f.atual.precoCotaUSD6, f.corrigido, f.selo])).toEqual([
      [1, "2026-11-30", 1, "10200000", false, "INFORMADO"],
      [2, "2026-12-01", 2, "10200000", true, "INFORMADO"],
    ]);
    const [, segunda] = h;
    expect(segunda!.registros.map((r) => [r.tipo, r.versao, r.precoCotaUSD6, r.motivo])).toEqual([
      ["PUBLICADO", 1, "10020000", null],
      ["CORRIGIDO", 2, "10200000", "preço publicado com dois números trocados"],
    ]);
    for (const r of h.flatMap((f) => f.registros)) {
      expect(r.linkProva).toMatch(/^https:\/\/sepolia\.etherscan\.io\/tx\/0x/);
      expect(r.dataHora).toMatch(/^2026-1[12]-\d{2}T/);
    }
  });

  it("aparece também para quem não tem cotas: é o preço do fundo, não da carteira", () => {
    expect(extratoDe(ZERADA).historicoValor).toHaveLength(2);
  });

  it("registro repetido conta uma vez; sem explorador não há link; recente fica aguardando confirmação", () => {
    const cache = copiaDoCache();
    const historico = [...cache.historicoValor!, cache.historicoValor![2]!];
    const h = montarHistoricoDoValor(historico, "", historico[1]!.bloco)!;
    expect(h[1]!.registros).toHaveLength(2);
    expect(h.flatMap((f) => f.registros).map((r) => r.linkProva)).toEqual(["", "", ""]);
    expect(h.flatMap((f) => f.registros).map((r) => r.confirmada)).toEqual([true, true, false]);
    expect(montarHistoricoDoValor([], "https://x", 0)).toBeNull();
    expect(montarHistoricoDoValor(undefined, "https://x", 0)).toBeNull();
  });

  it("o motivo da gestora é limpo e cortado, como no resumo", () => {
    const cache = copiaDoCache();
    cache.historicoValor![2] = { ...cache.historicoValor![2]!, motivo: `  preço\n   errado ${"x".repeat(300)}` };
    const motivo = extratoDe(NORMAL, dados(cache)).historicoValor![1]!.atual.motivo!;
    expect(motivo.startsWith("preço errado x")).toBe(true);
    expect(motivo.length).toBe(140);
  });

  it("a linha do tempo mostra o mesmo motivo limpo e cortado do Histórico do valor (revisão de 01/12)", () => {
    const cache = copiaDoCache();
    cache.historicoValor![2] = { ...cache.historicoValor![2]!, motivo: `  preço\n   errado ${"x".repeat(300)}` };
    const e = extratoDe(NORMAL, dados(cache));
    const doHistorico = e.historicoValor![1]!.atual.motivo!;
    const correcao = e.frases.find((f) => f.chave === CHAVES.VALOR_CORRIGIDO)!;
    expect(correcao.complementos![0]!.params["motivo"]).toBe(doHistorico);
    expect(correcao.params["motivo"]).toBe(doHistorico);
  });

  it("todos os textos do bloco existem e não usam as palavras proibidas", () => {
    const t = tradutor();
    const params = { data: "1", preco: "US$ 1", cambio: "R$ 1", versao: 2, motivo: "m", dataHora: "1" };
    for (const k of Object.keys(ptCota.extrato.historico)) {
      const texto = t(`extrato.historico.${k}`, params);
      expect(texto).not.toMatch(/[{}]/);
      expect(texto).not.toMatch(/\b(zk|merkle|prova|hash|nullifier|circuito|token|wallet)\b/i);
    }
    expect(t("extrato.historico.naoComprova")).toMatch(/não comprova que os bens do fundo existem/);
  });
});

describe("a Lina explica cada tipo de frase", () => {
  it("toda chave do tradutor tem uma explicação da Lina, nos três idiomas", () => {
    for (const catalogo of [ptCota, enCota, esCota]) {
      const lina = catalogo.extrato.lina as Record<string, string>;
      for (const chave of Object.values(CHAVES)) {
        const tipo = tipoParaALina(chave);
        expect(tipo, chave).not.toBeNull();
        expect(lina[tipo!]?.length ?? 0, `${chave} -> ${tipo}`).toBeGreaterThan(20);
      }
    }
    expect(tipoParaALina("outra.coisa")).toBeNull();
  });

  it("explica e diz o que não fica comprovado, sem recomendar nada", () => {
    const lina = ptCota.extrato.lina;
    expect(lina.emissao).toMatch(/não comprova que houve pagamento/);
    expect(lina.resgate).toMatch(/não comprova/);
    expect(lina.valorPublicado).toMatch(/não confere se o preço está certo/);
    for (const texto of Object.values(lina)) {
      expect(texto).not.toMatch(/\b(recomend|aconselh|invista|compre|venda|deveria)/i);
      expect(texto).not.toMatch(/\b(zk|merkle|prova|hash|nullifier|circuito|token|wallet)\b/i);
    }
  });
});
