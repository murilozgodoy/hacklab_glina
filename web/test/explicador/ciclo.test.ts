// Explicador do ciclo de vida da cota (rota /): cada passo ilustrado por uma movimentação real dos dados.
import { describe, expect, it } from "vitest";
import type { Cache } from "@hacklab/nucleo";
import cacheDev from "../../public/dev/cache.json";
import { exemplosDoCiclo, PASSOS, unidadesDoBruto } from "../../app/[locale]/_explicador/ciclo";
import type { DadosDaCota } from "../../app/[locale]/cota/extrato";

function dados(cache: Cache = structuredClone(cacheDev) as unknown as Cache): DadosDaCota {
  return { cache, origem: { tipo: "COPIA", geradoEm: cache.geradoEm }, blocoSeguro: cache.blocoFinal, papeis: null };
}

describe("exemplos do ciclo de vida", () => {
  it("os cinco passos, na ordem da história", () => {
    expect(PASSOS).toEqual(["nasce", "muda", "bloqueio", "resgate", "confere"]);
  });

  it("cada passo com movimento acha uma frase real do tipo certo, com a carteira dona da frase", () => {
    const ex = exemplosDoCiclo(dados(), "2026-11-30");
    expect(ex.nasce?.frase.chave).toBe("evento.emissao.recebida");
    expect(ex.muda?.frase.chave).toBe("evento.transferencia.recebida");
    expect(ex.bloqueio?.frase.chave).toMatch(/^evento\.bloqueio\./);
    expect(ex.resgate?.frase.chave).toBe("evento.resgate.feito");
    // "você confere" usa a mesma emissão, para mostrar o caminho até o registro original
    expect(ex.confere?.frase.eventoId).toBe(ex.nasce?.frase.eventoId);
    for (const e of Object.values(ex)) {
      expect(e?.carteira).toMatch(/^0x[0-9a-f]{40}$/);
      expect(e?.frase.linkProva).toMatch(/^https:\/\//);
    }
  });

  it("prefere exemplos comprovados: a emissão sem referência de pagamento não ilustra o 'nasce'", () => {
    const ex = exemplosDoCiclo(dados(), "2026-11-30");
    expect(ex.nasce?.frase.selo).toBe("COMPROVADO");
  });

  it("sem dados, nenhum passo inventa exemplo", () => {
    const vazio = structuredClone(cacheDev) as unknown as Cache;
    vazio.eventos = [];
    vazio.carteiras = {};
    vazio.tentativasRecusadas = [];
    vazio.anomalias = [];
    const ex = exemplosDoCiclo(dados(vazio), "2026-11-30");
    expect(Object.values(ex).every((e) => e === null)).toBe(true);
    expect(exemplosDoCiclo(null, "2026-11-30")).toEqual({ nasce: null, muda: null, bloqueio: null, resgate: null, confere: null });
  });

  it("dá o mesmo resultado a cada chamada", () => {
    expect(exemplosDoCiclo(dados(), "2026-11-30")).toEqual(exemplosDoCiclo(dados(), "2026-11-30"));
  });
});

describe("unidades mínimas no registro bruto", () => {
  it("explica a conta: 100000000 unidades com 6 casas = 100 cotas", () => {
    expect(unidadesDoBruto("100000000", 6)).toEqual({ unidades: "100000000", cotas: "100" });
    expect(unidadesDoBruto("1176470589", 6)).toEqual({ unidades: "1176470589", cotas: "1176.470589" });
    expect(unidadesDoBruto("abc", 6)).toBeNull();
  });
});
