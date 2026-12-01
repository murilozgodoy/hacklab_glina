// Resumo (Valor estimado) e linha do tempo coerentes (revisão de 01/12, item 6).
// Usa o cache de desenvolvimento (web/public/dev/cache.json), FICTÍCIO, com fotos e correções
// acrescentadas aqui.
import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { CHAVES_DE_COMPLEMENTO, type Cache, type EventoDeValor } from "@hacklab/nucleo";
import ptBase from "../../messages/pt.json";
import ptCota from "../../messages/cota/pt.json";
import enCota from "../../messages/cota/en.json";
import esCota from "../../messages/cota/es.json";
import cacheDev from "../../public/dev/cache.json";
import { consultarCarteira, type DadosDaCota } from "../../app/[locale]/cota/extrato";
import { paramsDaVariacao } from "../../app/[locale]/cota/formatar";

const NORMAL = "0xe4973a901a68aa4b2332f4a66b9d16e043291743"; // 1.500 cotas

const dev = () => structuredClone(cacheDev) as unknown as Cache;
function extratoDe(cache: Cache, hoje = "2026-12-01") {
  const dados: DadosDaCota = { cache, origem: { tipo: "COPIA", geradoEm: cache.geradoEm }, blocoSeguro: cache.blocoFinal, papeis: null };
  const r = consultarCarteira(dados, NORMAL, hoje);
  if (r.tipo !== "EXTRATO") throw new Error(`esperava extrato, veio ${r.tipo}`);
  return r.extrato;
}

const t = createTranslator({
  locale: "pt",
  messages: { ...ptBase, ...ptCota } as Record<string, unknown>,
  onError: (erro) => {
    throw erro;
  },
}) as unknown as (chave: string, valores?: Record<string, string | number>) => string;
const limpo = (texto: string) => texto.replace(/ | /g, " ");

/** A foto 1 corrigida para US$ 10,00 DEPOIS de a foto 2 ser publicada (FICTÍCIO). */
function comCorrecaoTardiaDaFoto1(): Cache {
  const cache = dev();
  const ultimo = cache.historicoValor!.at(-1)!;
  const txHash = `0xd5${"e".repeat(62)}` as const;
  const correcao: EventoDeValor = {
    id: `${txHash}:0`,
    tipo: "CORRIGIDO",
    snapshotId: 1,
    versao: 2,
    dataISO: "2026-11-30",
    precoCotaUSD6: "10000000",
    cambioBRLporUSD6: "5000000",
    motivo: "ajuste do preço",
    bloco: ultimo.bloco + 100,
    logIndex: 0,
    timestamp: ultimo.timestamp + 1200,
    txHash,
  };
  cache.historicoValor!.push(correcao);
  cache.valores["1"] = { ...cache.valores["1"]!, versao: 2, precoCotaUSD6: "10000000", corrigido: true, motivo: "ajuste do preço" } as Cache["valores"][string];
  cache.blocoFinal = correcao.bloco;
  return cache;
}

describe("(a) o resumo escolhe a foto pelo número, como a linha do tempo", () => {
  it("a foto de número maior é a que vale, mesmo com data anterior", () => {
    const cache = dev();
    cache.valores["1"] = { ...cache.valores["1"]!, dataISO: "2026-12-05" };
    const e = extratoDe(cache, "2026-12-05");
    expect(e.valor).toMatchObject({ situacao: "PUBLICADO", snapshotId: 2, versao: 2 });
    // e a foto anterior da variação é a 1, a de número menor
    expect(e.valor.situacao === "PUBLICADO" && e.valor.variacao).toMatchObject({ snapshotIdAnterior: 1 });
  });
});

describe("(b) o resumo avisa quando comparou com uma correção feita depois da foto atual", () => {
  it("correção da foto anterior depois da publicação da atual: o resumo diz que usou o valor corrigido", () => {
    const e = extratoDe(comCorrecaoTardiaDaFoto1());
    if (e.valor.situacao !== "PUBLICADO" || e.valor.variacao === null) throw new Error("sem variação");
    // Agora: foto 2 corrigida (US$ 10,20) contra a foto 1 corrigida (US$ 10,00): 1.500 x 1,00 x 5 = R$ 1.500 a mais
    expect(e.valor.variacao).toMatchObject({ chave: "maior", brl6: "1500000000", snapshotIdAnterior: 1, versaoAnterior: 2 });
    expect(e.valor.variacao.comparadoComCorrecaoPosterior).toBe(true);
    expect(limpo(t("extrato.valor.variacao.comValorCorrigido", paramsDaVariacao(e.valor.variacao, e.valor.dataISO, "pt-BR")))).toBe(
      "Esta comparação usa o valor de 30 de novembro de 2026 já corrigido pela gestora, numa correção feita depois de ela publicar o valor de 1 de dezembro de 2026. " +
        "Por isso, a linha do tempo, que mostra o que valia naquele dia, pode trazer outra diferença.",
    );
    // A linha do tempo continua falando daquele momento: a foto 2 contra a foto 1 como era (US$ 10,20).
    const publicacaoDaFoto2 = e.frases.filter((f) => f.chave === "evento.valor.publicado")[1]!;
    expect(publicacaoDaFoto2.complementos).toEqual([
      { chave: CHAVES_DE_COMPLEMENTO.VARIACAO_MENOR, params: { variacao: "1350000000", dataFotoAnterior: "2026-11-30" }, selo: "INFORMADO" },
    ]);
  });

  it("comparação com a publicação, ou com uma correção anterior à foto atual: sem o aviso", () => {
    const igual = extratoDe(dev());
    expect(igual.valor.situacao === "PUBLICADO" && igual.valor.variacao?.comparadoComCorrecaoPosterior).toBe(false);

    // Foto 3 publicada depois da correção da foto 2: a linha do tempo e o resumo comparam com a mesma versão.
    const cache = dev();
    const ultimo = cache.historicoValor!.at(-1)!;
    const txHash = `0xd5${"f".repeat(62)}` as const;
    cache.historicoValor!.push({
      id: `${txHash}:0`,
      tipo: "PUBLICADO",
      snapshotId: 3,
      versao: 1,
      dataISO: "2026-12-02",
      precoCotaUSD6: "10300000",
      cambioBRLporUSD6: "5100000",
      motivo: null,
      bloco: ultimo.bloco + 7200,
      logIndex: 0,
      timestamp: ultimo.timestamp + 86400,
      txHash,
    });
    cache.valores["3"] = { versao: 1, dataISO: "2026-12-02", precoCotaUSD6: "10300000", cambioBRLporUSD6: "5100000", corrigido: false };
    cache.blocoFinal = ultimo.bloco + 7200;
    const e = extratoDe(cache, "2026-12-02");
    expect(e.valor.situacao === "PUBLICADO" && e.valor.variacao).toMatchObject({ snapshotIdAnterior: 2, versaoAnterior: 2, comparadoComCorrecaoPosterior: false });
  });

  it("sem o histórico do valor não dá para saber quando foi a correção: sem o aviso", () => {
    const cache = comCorrecaoTardiaDaFoto1();
    delete cache.historicoValor;
    const e = extratoDe(cache);
    expect(e.valor.situacao === "PUBLICADO" && e.valor.variacao?.comparadoComCorrecaoPosterior).toBe(false);
  });

  it("o texto novo existe nos três idiomas, com as mesmas variáveis", () => {
    for (const catalogo of [ptCota, enCota, esCota]) {
      const texto = (catalogo.extrato.valor.variacao as Record<string, string>)["comValorCorrigido"];
      expect(texto).toBeTypeOf("string");
      expect(texto).toContain("{dataAnterior}");
      expect(texto).toContain("{data}");
    }
  });
});

describe("(c) histórico do valor com itens ilegíveis vira ponto de atenção", () => {
  it("um item fora do formato não some calado", () => {
    const cache = dev();
    cache.historicoValor!.push({ ...cache.historicoValor![0]!, id: `0xd5${"9".repeat(62)}:0`, precoCotaUSD6: "10,20" });
    const e = extratoDe(cache);
    const ponto = e.anomalias.filter((a) => a.tipo === "HISTORICO_VALOR_ILEGIVEL");
    expect(ponto).toHaveLength(1);
    // Leva aos eventos do contrato do valor, onde cada publicação e correção pode ser conferida.
    expect(ponto[0]!.linkProva).toBe(`${cache.rede.explorador}/address/${cache.contratos.valorCota}#events`);
    expect(limpo(t("extrato.atencao.tipo.HISTORICO_VALOR_ILEGIVEL", ponto[0]!.params))).toBe(
      "Parte do histórico do valor da cota não pôde ser lida. A linha do tempo e o histórico mostram só o que foi lido.",
    );
  });

  it("histórico que não é uma lista também é um ponto de atenção", () => {
    const cache = dev();
    (cache as { historicoValor?: unknown }).historicoValor = { quebrado: true };
    expect(extratoDe(cache).anomalias.map((a) => a.tipo)).toContain("HISTORICO_VALOR_ILEGIVEL");
  });

  it("histórico legível, ou ausente, não gera o ponto", () => {
    expect(extratoDe(dev()).anomalias.map((a) => a.tipo)).not.toContain("HISTORICO_VALOR_ILEGIVEL");
    const sem = dev();
    delete sem.historicoValor;
    expect(extratoDe(sem).anomalias.map((a) => a.tipo)).not.toContain("HISTORICO_VALOR_ILEGIVEL");
  });

  it("o texto existe nos três idiomas", () => {
    for (const catalogo of [ptCota, enCota, esCota]) {
      expect((catalogo.extrato.atencao.tipo as Record<string, string>)["HISTORICO_VALOR_ILEGIVEL"]).toBeTypeOf("string");
    }
  });
});
