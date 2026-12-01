// A leitura ao vivo roda no navegador e importa o núcleo por subcaminhos leves. Pelo caminho
// principal (@hacklab/nucleo), o pacote leva junto o motor do comprovante (bb.js e Noir): a página
// passaria de cerca de 55 KB para 626 KB de JavaScript (medido em 01/12). Se um subcaminho sumir,
// este teste avisa antes do build.
import { describe, expect, it } from "vitest";
import { lerEventos, juntarEventos } from "@hacklab/nucleo/eventos";
import { traduzir, paramsParaTela, formatarCotas, unidadesParaCotas } from "@hacklab/nucleo/tradutor";
import { abiCotaToken } from "@hacklab/nucleo/abis";

describe("subcaminhos do núcleo usados no navegador", () => {
  it("eventos, tradutor e abis existem", () => {
    for (const f of [lerEventos, juntarEventos, traduzir, paramsParaTela, formatarCotas, unidadesParaCotas]) {
      expect(typeof f).toBe("function");
    }
    expect(abiCotaToken.some((x) => "name" in x && x.name === "balanceOf")).toBe(true);
  });
});
