// Variação do valor da posição (tarefa do Gabriel, 01/12): quanto o valor estimado mudou de uma
// foto para a seguinte, só pelo preço e pelo câmbio publicados pela gestora (selo 🟡), no resumo
// e na linha do tempo. Cache de desenvolvimento (FICTÍCIO) e cache real da Sepolia.
import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { CHAVES, CHAVES_DE_COMPLEMENTO, paramsParaTela, type Cache, type EventoDeValor } from "@hacklab/nucleo";
import ptBase from "../../messages/pt.json";
import ptCota from "../../messages/cota/pt.json";
import enCota from "../../messages/cota/en.json";
import esCota from "../../messages/cota/es.json";
import cacheDev from "../../public/dev/cache.json";
import cacheReal from "../../public/cache.json";
import { consultarCarteira, type DadosDaCota } from "../../app/[locale]/cota/extrato";
import { paramsDaVariacao } from "../../app/[locale]/cota/formatar";

const NORMAL = "0xe4973a901a68aa4b2332f4a66b9d16e043291743"; // dev: 1.500 cotas
const ZERADA = "0xd0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0"; // dev: resgatou tudo
const APORTES_REAL = "0xb57008298531c3b24c2f747b43eac31e1d0eabcd";
const PROIBIDAS = /\b(ganhou|ganho|perdeu|perda|rendeu|rendimento|lucro|prejuízo|rentabilidade|promete|recomend)/i;

const dev = () => structuredClone(cacheDev) as unknown as Cache;
function dados(cache: Cache): DadosDaCota {
  return { cache, origem: { tipo: "COPIA", geradoEm: cache.geradoEm }, blocoSeguro: cache.blocoFinal, papeis: null };
}
function extratoDe(carteira: string, cache: Cache = dev(), hoje = "2026-12-01") {
  const r = consultarCarteira(dados(cache), carteira, hoje);
  if (r.tipo !== "EXTRATO") throw new Error(`esperava extrato, veio ${r.tipo}`);
  return r.extrato;
}

/** O cache de desenvolvimento com uma foto 3 (02/12, FICTÍCIA), publicada depois de tudo. */
function comFoto3(preco: string, cambio: string): Cache {
  const cache = dev();
  const ultimo = cache.historicoValor!.at(-1)!;
  const txHash = `0xd5${"f".repeat(62)}` as const;
  const foto3: EventoDeValor = {
    id: `${txHash}:0`,
    tipo: "PUBLICADO",
    snapshotId: 3,
    versao: 1,
    dataISO: "2026-12-02",
    precoCotaUSD6: preco,
    cambioBRLporUSD6: cambio,
    motivo: null,
    bloco: ultimo.bloco + 7200,
    logIndex: 0,
    timestamp: ultimo.timestamp + 86400,
    txHash,
  };
  cache.historicoValor!.push(foto3);
  cache.valores["3"] = { versao: 1, dataISO: "2026-12-02", precoCotaUSD6: preco, cambioBRLporUSD6: cambio, corrigido: false };
  cache.blocoFinal = foto3.bloco;
  return cache;
}

const t = createTranslator({
  locale: "pt",
  messages: { ...ptBase, ...ptCota } as Record<string, unknown>,
  onError: (erro) => {
    throw erro;
  },
}) as unknown as (chave: string, valores?: Record<string, string | number>) => string;
const limpo = (texto: string) => texto.replace(/ /g, " ");

function textoDoResumo(e: ReturnType<typeof extratoDe>): string {
  if (e.valor.situacao !== "PUBLICADO" || e.valor.variacao === null) throw new Error("sem variação");
  const v = e.valor.variacao;
  return limpo(t(`extrato.valor.variacao.${v.chave}`, paramsDaVariacao(v, e.valor.dataISO, "pt-BR")));
}

describe("variação no resumo (Valor estimado)", () => {
  it("subida: desde a foto anterior, com as duas datas, a partir da versão que vale", () => {
    // Foto 3 a US$ 10,30 e R$ 5,10 contra a foto 2 corrigida (US$ 10,20 e R$ 5,00): 1.500 x 1,53 = R$ 2.295
    const e = extratoDe(NORMAL, comFoto3("10300000", "5100000"), "2026-12-02");
    expect(e.valor).toMatchObject({ situacao: "PUBLICADO", snapshotId: 3 });
    expect(e.valor.situacao === "PUBLICADO" && e.valor.variacao).toEqual({
      chave: "maior",
      selo: "INFORMADO",
      brl6: "2295000000",
      dataISOAnterior: "2026-12-01",
      snapshotIdAnterior: 2,
      versaoAnterior: 2,
      // A correção da foto 2 é anterior à publicação da foto 3: a linha do tempo compara com a mesma versão.
      comparadoComCorrecaoPosterior: false,
    });
    expect(textoDoResumo(e)).toBe(
      "Desde o valor de 1 de dezembro de 2026, o valor estimado das suas cotas atuais ficou cerca de R$ 2.295 maior, só pela mudança do preço e do dólar publicados pela gestora para 2 de dezembro de 2026.",
    );
  });

  it("descida", () => {
    // 1.500 x (10,00 x 5,00 - 10,20 x 5,00) = -R$ 1.500
    const e = extratoDe(NORMAL, comFoto3("10000000", "5000000"), "2026-12-02");
    expect(e.valor.situacao === "PUBLICADO" && e.valor.variacao).toMatchObject({ chave: "menor", brl6: "1500000000" });
    expect(textoDoResumo(e)).toMatch(/ficou cerca de R\$ 1\.500 menor, só pela mudança do preço e do dólar/);
  });

  it("igual: no cache de desenvolvimento, a foto 2 corrigida tem o mesmo preço da foto 1", () => {
    const e = extratoDe(NORMAL);
    expect(e.valor.situacao === "PUBLICADO" && e.valor.variacao).toMatchObject({
      chave: "igual",
      brl6: "0",
      dataISOAnterior: "2026-11-30",
      snapshotIdAnterior: 1,
      versaoAnterior: 1,
    });
    expect(textoDoResumo(e)).toBe(
      "Desde o valor de 30 de novembro de 2026, o valor estimado das suas cotas atuais ficou igual: o preço e o dólar publicados pela gestora para 1 de dezembro de 2026 não mudaram o valor delas.",
    );
  });

  it("primeira foto: sem variação (cache real, cortado na foto 1 e na correção dela)", () => {
    // O cache real ganha uma foto por dia (02 a 04/12): fica só a foto 1, como era em 01/12.
    const e = extratoDe(APORTES_REAL, soAFoto1(structuredClone(cacheReal) as unknown as Cache));
    expect(e.valor).toMatchObject({ situacao: "PUBLICADO", snapshotId: 1, versao: 2, variacao: null });
    // e nenhuma frase da linha do tempo ganha complemento de variação
    const chaves = e.frases.flatMap((f) => (f.complementos ?? []).map((c) => c.chave));
    expect(chaves.filter((c) => c.includes("variacao"))).toEqual([]);
  });

  it("saldo zero: sem variação", () => {
    const e = extratoDe(ZERADA, comFoto3("10300000", "5100000"), "2026-12-02");
    expect(e.valor).toMatchObject({ situacao: "PUBLICADO", brl6: "0", variacao: null });
  });

  it("BigInt exato: diferença de centavos fica 'menos de R$ 1', e reais quebrados vão para baixo", () => {
    // 1.500 x (10,2001 - 10,20) x 5,00 = R$ 0,75
    const pouco = extratoDe(NORMAL, comFoto3("10200100", "5000000"), "2026-12-02");
    expect(pouco.valor.situacao === "PUBLICADO" && pouco.valor.variacao).toMatchObject({ chave: "menosDeUmReal", brl6: "0" });
    // 1.500 x (10,2345 x 5,4321 - 51) = 1.500 x 4,59683... -> R$ 6.895 (para baixo)
    const quebrado = extratoDe(NORMAL, comFoto3("10234500", "5432100"), "2026-12-02");
    const esperado = (1_500_000_000n * (10_234_500n * 5_432_100n - 10_200_000n * 5_000_000n)) / 10n ** 18n;
    expect(quebrado.valor.situacao === "PUBLICADO" && quebrado.valor.variacao).toMatchObject({
      chave: "maior",
      brl6: (esperado * 1_000_000n).toString(),
    });
  });
});

describe("variação na linha do tempo", () => {
  it("dados de desenvolvimento: a foto 2 (publicada a US$ 10,02) diz quanto a menos; a correção não mostra variação", () => {
    const doValor = extratoDe(NORMAL).frases.filter((f) => f.chave.startsWith("evento.valor."));
    expect(doValor.map((f) => f.chave)).toEqual([CHAVES.VALOR_PUBLICADO, CHAVES.VALOR_PUBLICADO, CHAVES.VALOR_CORRIGIDO]);
    expect(doValor[0]!.complementos).toBeUndefined();
    const [variacao] = doValor[1]!.complementos!;
    expect(variacao).toEqual({
      chave: CHAVES_DE_COMPLEMENTO.VARIACAO_MENOR,
      params: { variacao: "1350000000", dataFotoAnterior: "2026-11-30" },
      selo: "INFORMADO",
    });
    expect(limpo(t(variacao!.chave, paramsParaTela(variacao!.params, "pt-BR")))).toBe(
      "Pelo valor publicado, as suas cotas valiam cerca de R$ 1.350 a menos que pelo valor de 30 de novembro de 2026, só pela mudança do preço e do dólar informados pela gestora.",
    );
    expect(doValor[2]!.complementos!.map((c) => c.chave)).toEqual([CHAVES_DE_COMPLEMENTO.MOTIVO_DA_CORRECAO]);
  });

  it("foto 3 compara com a versão corrigida da foto 2", () => {
    const f = extratoDe(NORMAL, comFoto3("10300000", "5100000"), "2026-12-02").frases.at(-1)!;
    expect(f.complementos).toEqual([
      {
        chave: CHAVES_DE_COMPLEMENTO.VARIACAO_MAIOR,
        params: { variacao: "2295000000", dataFotoAnterior: "2026-12-01" },
        selo: "INFORMADO",
      },
    ]);
  });
});

describe("textos da variação nos três idiomas", () => {
  it("existem, não usam palavras de ganho e perda nem de promessa, e dizem de onde vem a conta", () => {
    for (const catalogo of [ptCota, enCota, esCota]) {
      const textos = [
        ...Object.values(catalogo.extrato.valor.variacao),
        ...Object.entries(catalogo.evento.complemento)
          .filter(([k]) => k.startsWith("variacao"))
          .map(([, v]) => v),
      ];
      expect(textos.length).toBe(11);
      for (const texto of textos) {
        expect(texto).not.toMatch(PROIBIDAS);
        expect(texto).not.toMatch(/\b(gain|lost|loss|profit|return|yield|ganó|perdió|ganancia|pérdida|rentabilidad)\b/i);
        expect(texto).not.toMatch(/\b(zk|merkle|prova|hash|nullifier|circuito|token|wallet)\b/i);
      }
    }
    expect(ptCota.extrato.valor.variacao.naoPromete).toMatch(/não é promessa de nada/);
  });
});

/** O cache real só até a foto 1 (com a correção dela): o mesmo cenário de 01/12. */
function soAFoto1(cache: Cache): Cache {
  for (const id of Object.keys(cache.valores)) if (id !== "1") delete cache.valores[id];
  if (cache.historicoValor) cache.historicoValor = cache.historicoValor.filter((v) => v.snapshotId === 1);
  return cache;
}
