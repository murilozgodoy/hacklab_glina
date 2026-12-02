// Guarda geral: tudo o que as ferramentas devolvem, em todos os idiomas e para todas as contas.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import exemplosPublicados from "../../public/exemplos.json";
import { fonteDeDesenvolvimento, fonteDeProducao } from "../../app/[locale]/cota/dados";
import { tradutorDe } from "../../lib/assistente/catalogo";
import { emTexto } from "../../lib/assistente/render";
import { FERRAMENTAS, TEMAS, descreverFerramentas, executarFerramenta } from "../../lib/assistente/ferramentas";
import { IDIOMAS, type Contexto, type Idioma, type Saida } from "../../lib/assistente/tipos";
import { ctxComLinks, ctxFicticio, ctxProducao, itens } from "./apoio";

// Seção 4.2 do CLAUDE.md: palavras que não aparecem na tela principal.
const PROIBIDAS = /(^|[^\p{L}])(zero-knowledge|zk|merkle|prova|hash|nullifier|circuito|token|wallet)([^\p{L}]|$)/iu;

async function todasAsSaidas(ctx: Contexto, idioma: Idioma): Promise<[string, Saida][]> {
  const contas = [...new Set([...ctx.fonte.exemplos.map((e) => e.carteira), "Maria", "0x1234", "ninguém"])];
  const saidas: [string, Saida][] = [];
  saidas.push(["listar", await executarFerramenta("listar_contas_de_exemplo", { idioma }, ctx)]);
  for (const conta of contas) {
    saidas.push([`extrato ${conta}`, await executarFerramenta("consultar_extrato", { conta, idioma }, ctx)]);
    for (const movimentacao of [1, 2, 3, 50]) {
      saidas.push([`bruto ${conta} ${movimentacao}`, await executarFerramenta("ver_registro_original", { conta, movimentacao, idioma }, ctx)]);
    }
  }
  for (const parte of ["valor", "papeis", "tudo"]) saidas.push([`fundo ${parte}`, await executarFerramenta("consultar_fundo", { parte, idioma }, ctx)]);
  for (const tema of TEMAS) saidas.push([`explicar ${tema}`, await executarFerramenta("explicar", { tema, idioma }, ctx)]);
  return saidas;
}

const CONTEXTOS: [string, Contexto][] = [
  ["dados fictícios", ctxFicticio],
  ["dados de desenvolvimento com links", ctxComLinks],
  ["cópia real da rede de teste", ctxProducao],
];

describe("tudo o que as ferramentas devolvem", () => {
  let console_: ReturnType<typeof vi.spyOn>[];
  beforeEach(() => {
    console_ = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
  });
  afterEach(() => {
    for (const espia of console_) {
      expect(espia).not.toHaveBeenCalled();
      espia.mockRestore();
    }
  });

  for (const [nome, ctx] of CONTEXTOS) {
    for (const idioma of IDIOMAS) {
      it(`${nome}, ${idioma}: sem palavra proibida, sem chave sobrando, sem bloco vazio`, async () => {
        for (const [qual, saida] of await todasAsSaidas(ctx, idioma)) {
          expect(saida.blocos.length, qual).toBeGreaterThan(0);
          for (const b of saida.blocos) expect(b.itens.length, `${qual}: bloco ${b.id}`).toBeGreaterThan(0);
          for (const item of itens(saida)) {
            expect(item.texto.trim(), qual).not.toBe("");
            if (item.bruto) continue; // o registro como ele é traz os nomes de campo do contrato
            expect(item.texto, `${qual}: ${item.texto}`).not.toMatch(PROIBIDAS);
            expect(item.texto, `${qual}: ${item.texto}`).not.toMatch(/[{}]/);
            expect(item.selo === undefined, `${qual}: selo sem texto`).toBe(item.seloTexto === undefined);
            for (const link of item.links ?? []) {
              expect(link.href, qual).toMatch(/^https:\/\//);
              expect(link.rotulo, qual).not.toMatch(PROIBIDAS);
            }
          }
          expect(emTexto(saida).trim(), qual).not.toBe("");
        }
      });
    }
  }

  it("nenhum segredo de demonstração aparece em nenhuma resposta", async () => {
    const segredos = (exemplosPublicados as { exemplos: { segredo: string | null }[] }).exemplos
      .map((e) => e.segredo)
      .filter((s): s is string => typeof s === "string");
    expect(segredos.length).toBeGreaterThan(0);
    for (const idioma of IDIOMAS) {
      const tudo = JSON.stringify(await todasAsSaidas(ctxProducao, idioma));
      for (const segredo of segredos) expect(tudo.includes(segredo.replace(/^0x/, ""))).toBe(false);
    }
  });

  it("inglês e espanhol saem traduzidos, com a mesma estrutura do português", async () => {
    const pt = await todasAsSaidas(ctxComLinks, "pt");
    for (const idioma of ["en", "es"] as const) {
      const outro = await todasAsSaidas(ctxComLinks, idioma);
      expect(outro.map(([q, s]) => [q, s.erro, s.blocos.map((b) => [b.id, b.itens.length])])).toEqual(
        pt.map(([q, s]) => [q, s.erro, s.blocos.map((b) => [b.id, b.itens.length])]),
      );
      expect(emTexto(outro[1]![1])).not.toBe(emTexto(pt[1]![1]));
    }
  });

  it("a cópia real traz a Maria com o saldo e as movimentações da rede de teste", async () => {
    const saida = await executarFerramenta("consultar_extrato", { conta: "Maria" }, ctxProducao);
    expect(saida.erro).toBe(false);
    const texto = emTexto(saida);
    expect(texto).toContain("https://sepolia.etherscan.io/tx/0x");
    expect(texto).toContain("Selo: Comprovado pela blockchain");
    expect(texto).toContain("Selo: Informado pela gestora");
  });
});

describe("descrição das ferramentas", () => {
  it("cada ferramenta tem título e descrição nos três idiomas, sem palavra proibida, e só lê", () => {
    expect(FERRAMENTAS.map((f) => f.nome)).toEqual(
      expect.arrayContaining(["listar_contas_de_exemplo", "consultar_extrato", "ver_registro_original", "consultar_fundo", "explicar"]),
    );
    for (const idioma of IDIOMAS) {
      for (const f of descreverFerramentas(idioma)) {
        expect(f.titulo.trim()).not.toBe("");
        expect(f.descricao.length).toBeGreaterThan(40);
        expect(`${f.titulo} ${f.descricao}`).not.toMatch(PROIBIDAS);
        expect(f.anotacoes).toMatchObject({ readOnlyHint: true, destructiveHint: false });
      }
      expect(tradutorDe(idioma)("assistente.servidor.instrucoes")).not.toMatch(PROIBIDAS);
    }
  });

  it("produção e desenvolvimento têm contas de exemplo", () => {
    expect(fonteDeProducao.exemplos.length).toBeGreaterThan(0);
    expect(fonteDeDesenvolvimento.exemplos.length).toBeGreaterThan(0);
  });
});
