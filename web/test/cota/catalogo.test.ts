// Catálogo da tela /cota (web/messages/cota/pt.json): completo, igual ao testado pelo núcleo
// e sem as palavras proibidas da seção 4.2.
import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { CHAVES, paramsParaTela, type Cache, type TipoAnomalia } from "@hacklab/nucleo";
import ptBase from "../../messages/pt.json";
import ptCota from "../../messages/cota/pt.json";
import ptEventosDoNucleo from "../../../nucleo/test/apoio/pt-eventos.json";
import cacheDev from "../../public/dev/cache.json";
import { consultarCarteira } from "../../app/[locale]/cota/extrato";

const catalogo = { ...ptBase, ...ptCota } as Record<string, unknown>;

function tradutor() {
  return createTranslator({
    locale: "pt",
    messages: catalogo,
    onError: (erro) => {
      throw erro;
    },
  }) as unknown as (chave: string, valores?: Record<string, string | number>) => string;
}

function textos(no: unknown, prefixo = ""): [string, string][] {
  if (typeof no === "string") return [[prefixo, no]];
  return Object.entries(no as Record<string, unknown>).flatMap(([k, v]) => textos(v, prefixo ? `${prefixo}.${k}` : k));
}

describe("catálogo da tela /cota", () => {
  it("não sobrescreve nenhum bloco do pt.json do site", () => {
    for (const bloco of Object.keys(ptCota)) expect(Object.keys(ptBase)).not.toContain(bloco);
  });

  it("as frases da linha do tempo são exatamente as testadas pelo núcleo", () => {
    expect(ptCota.evento).toEqual(ptEventosDoNucleo.evento);
  });

  it("toda chave que o tradutor do núcleo devolve tem texto", () => {
    const t = tradutor();
    for (const chave of Object.values(CHAVES)) {
      const params = { quantidade: "1", contraparte: "0x1", motivo: "x", dataFoto: "2026-12-01", preco: "10200000", cambio: "5000000", valorPosicao: "51000000" };
      expect(() => t(chave, paramsParaTela(params, "pt-BR"))).not.toThrow();
    }
  });

  it("todo tipo de anomalia tem texto", () => {
    const tipos: TipoAnomalia[] = [
      "EMISSAO_SEM_REFERENCIA",
      "ORIGEM_DESCONHECIDA",
      "DESTINO_SEM_CADASTRO",
      "TENTATIVA_COM_BLOQUEIO",
      "SALDO_DIVERGENTE",
      "EVENTO_DUPLICADO",
      "VALOR_DESATUALIZADO",
    ];
    const t = tradutor();
    for (const tipo of tipos) {
      const texto = t(`extrato.atencao.tipo.${tipo}`, {
        contraparte: "0x1",
        onChain: "1",
        reconstruido: "2",
        situacao: "ATRASADO",
        dias: 3,
      });
      expect(texto.length).toBeGreaterThan(10);
    }
  });

  it("as carteiras do cache de desenvolvimento viram frases completas, sem chave faltando", () => {
    const t = tradutor();
    const cache = cacheDev as unknown as Cache;
    const dados = { cache, origem: { tipo: "COPIA" as const, geradoEm: cache.geradoEm }, blocoSeguro: cache.blocoFinal, papeis: null };
    for (const carteira of Object.keys(cache.carteiras)) {
      const r = consultarCarteira(dados, carteira, "2026-11-30");
      if (r.tipo !== "EXTRATO") continue;
      for (const f of r.extrato.frases) {
        const frase = t(f.chave, paramsParaTela(f.params, "pt-BR"));
        expect(frase).not.toMatch(/[{}]/);
        // os complementos (ADR 0014) também precisam ter texto, sem chave sobrando
        for (const c of f.complementos ?? []) expect(t(c.chave, paramsParaTela(c.params, "pt-BR"))).not.toMatch(/[{}]/);
      }
    }
    const bloqueio = consultarCarteira(dados, "0x5013cc4fd88f9e3d2a8a2fb05aa2b55dbc88a52d", "2026-11-30");
    if (bloqueio.tipo !== "EXTRATO") throw new Error(bloqueio.tipo);
    const frases = bloqueio.extrato.frases.map((f) => t(f.chave, paramsParaTela(f.params, "pt-BR")));
    expect(frases).toContain("Você resgatou 150 cotas.");
    // O fato sai na frase (✅) e o motivo informado pela gestora sai no complemento (🟡).
    expect(frases).toContain("Sua carteira foi bloqueada.");
    const doBloqueio = bloqueio.extrato.frases.find((f) => f.chave === "evento.bloqueio.comMotivo")!;
    expect(doBloqueio.selo).toBe("COMPROVADO");
    expect(doBloqueio.complementos?.map((c) => [c.selo, t(c.chave, paramsParaTela(c.params, "pt-BR"))])).toEqual([
      ["INFORMADO", "Motivo informado pela gestora: revisão cadastral."],
    ]);
  });

  it("plural exato, sem arredondar casas decimais", () => {
    const t = tradutor();
    expect(t("extrato.saldo.cotas", paramsParaTela({ quantidade: "1" }, "pt-BR"))).toBe("1 cota");
    // O português do Intl trata 0 como singular; no saldo, "0 cotas" soa natural
    expect(t("extrato.saldo.cotas", paramsParaTela({ quantidade: "0" }, "pt-BR"))).toBe("0 cotas");
    expect(t("extrato.linha.saldoDepois", paramsParaTela({ quantidade: "0" }, "pt-BR"))).toBe("Saldo: 0 cotas");
    expect(t("extrato.saldo.cotas", paramsParaTela({ quantidade: "1176.470589" }, "pt-BR"))).toBe("1.176,470589 cotas");
  });

  it("nenhuma palavra proibida da seção 4.2 na tela", () => {
    const proibidas = /\b(zero-knowledge|zk|merkle|prova|provas|hash|nullifier|circuito|token|tokens|wallet)\b/i;
    for (const [chave, texto] of textos(ptCota)) {
      expect(`${chave}: ${texto}`).not.toMatch(proibidas);
    }
  });
});

describe("rótulos das carteiras de exemplo", () => {
  it("todo rótulo que a tela aceita do setup tem texto", async () => {
    const { ROTULOS_DA_COTA } = await import("../../app/[locale]/cota/dados");
    const t = tradutor();
    for (const r of ROTULOS_DA_COTA) expect(t(`extrato.busca.exemplo.${r}`).length).toBeGreaterThan(3);
  });
});

describe("bloco do que o registro confirma", () => {
  it("diz que o que não é confirmado não fica no registro, e não que é algo que falta na página", () => {
    const t = tradutor();
    expect(t("extrato.limites.nao.titulo")).toBe("O registro não tem como confirmar");
    expect(t("extrato.limites.nao.explica")).toMatch(/não fica gravado no registro público/);
    expect(t("extrato.limites.nao.explica")).toMatch(/gestora e o regulamento do fundo/);
    expect(t("extrato.limites.titulo")).not.toMatch(/\bmostra\b/);
  });
});
