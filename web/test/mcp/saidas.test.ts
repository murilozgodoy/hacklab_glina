// Guarda geral: tudo o que as ferramentas devolvem, em todos os idiomas e para todas as contas.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import exemplosPublicados from "../../public/exemplos.json";
import { fonteDeDesenvolvimento, fonteDeProducao } from "../../app/[locale]/cota/dados";
import { tradutorDe } from "../../lib/assistente/catalogo";
import { emTexto } from "../../lib/assistente/render";
import { FERRAMENTAS, TEMAS, descreverFerramentas, executarFerramenta } from "../../lib/assistente/ferramentas";
import { IDIOMAS, type Contexto, type Idioma, type Saida } from "../../lib/assistente/tipos";
import { codificarPedido, codificarPedidoParaLink, type Motivo, type Pedido } from "@hacklab/nucleo";
import { MOTIVOS_DO_PEDIR } from "../../lib/link-do-pedir";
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
  // Pedido de comprovação: valores pequenos e grandes, inclusive o qualificado abaixo do piso (recusado).
  for (const motivo of MOTIVOS_DO_PEDIR) {
    for (const valor_reais of [1, 60000, 999999, 1500000, 2000000000, 999999999999]) {
      saidas.push([`pedir ${motivo} ${valor_reais}`, await executarFerramenta("preparar_pedido_de_comprovacao", { motivo, valor_reais, idioma }, ctx)]);
    }
  }
  for (const [qual, pedido] of PEDIDOS_RECEBIDOS) saidas.push([`pedido ${qual}`, await executarFerramenta("ler_pedido_recebido", { pedido, idioma }, ctx)]);
  for (const foto of [undefined, 1, 2, 99]) saidas.push([`foto ${foto ?? "atual"}`, await executarFerramenta("foto_do_dia", { ...(foto ? { foto } : {}), idioma }, ctx)]);
  return saidas;
}

/** Um pedido montado à mão (a ferramenta não confere o código do pedido), com o mínimo que se quiser. */
function pedidoRecebido(p: { motivo: Motivo; reais: bigint; snapshotId: number; versaoValor: number; minimo: bigint }): Pedido {
  return {
    motivo: p.motivo,
    valorBRL6: (p.reais * 1_000_000n).toString(),
    snapshotId: p.snapshotId,
    versaoValor: p.versaoValor,
    aleatorio: `0x${"00".repeat(31)}07`,
    minimo: p.minimo.toString(),
    desafio: `0x${"00".repeat(31)}09`,
  };
}

// R$ 60.000 a US$ 10,20 e R$ 5,00 dão 1.176,470589 cotas; R$ 1.020.000, 20.000 cotas e mais uma unidade no "mais de".
const ALUGUEL = { motivo: "ALUGUEL", reais: 60_000n, snapshotId: 1, versaoValor: 1, minimo: 1_176_470_589n } as const;
const PEDIDOS_RECEBIDOS: [string, string][] = [
  ["p1", codificarPedido(pedidoRecebido(ALUGUEL))],
  ["p2 em link", `https://outro.exemplo/pt/provar#${codificarPedidoParaLink(pedidoRecebido(ALUGUEL))}`],
  ["p2 com contato", `https://outro.exemplo/pt/provar#${codificarPedidoParaLink(pedidoRecebido(ALUGUEL))}&ate=1796200000&wa=5511987654321`],
  ["versão 2", codificarPedidoParaLink(pedidoRecebido({ ...ALUGUEL, versaoValor: 2 }))],
  ["foto 2", codificarPedidoParaLink(pedidoRecebido({ ...ALUGUEL, snapshotId: 2, versaoValor: 2 }))],
  ["versão desconhecida", codificarPedidoParaLink(pedidoRecebido({ ...ALUGUEL, versaoValor: 9 }))],
  ["foto desconhecida", codificarPedidoParaLink(pedidoRecebido({ ...ALUGUEL, snapshotId: 77 }))],
  ["mínimo adulterado", codificarPedidoParaLink(pedidoRecebido({ ...ALUGUEL, minimo: 5n }))],
  ["qualificado", codificarPedido(pedidoRecebido({ motivo: "INVESTIDOR_QUALIFICADO", reais: 1_020_000n, snapshotId: 1, versaoValor: 1, minimo: 20_000_000_001n }))],
  ["financiamento com centavos", codificarPedido({ ...pedidoRecebido({ ...ALUGUEL, motivo: "FINANCIAMENTO" }), valorBRL6: "60000500000" })],
  ["comprovante", "r1.1.1.QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo.AAAA"],
  ["link da /pedir", "https://outro.exemplo/pt/pedir#motivo=ALUGUEL&valor=60000"],
  ["lixo", "bananas azuis"],
];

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

  it("o contato que vem no link de um pedido não aparece em nenhuma resposta", async () => {
    for (const [, ctx] of CONTEXTOS) {
      for (const idioma of IDIOMAS) {
        const tudo = JSON.stringify(await todasAsSaidas(ctx, idioma));
        for (const proibido of ["5511987654321", "1796200000", "outro.exemplo"]) expect(tudo.includes(proibido), proibido).toBe(false);
      }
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
      expect.arrayContaining([
        "listar_contas_de_exemplo",
        "consultar_extrato",
        "ver_registro_original",
        "consultar_fundo",
        "explicar",
        "preparar_pedido_de_comprovacao",
        "ler_pedido_recebido",
        "foto_do_dia",
      ]),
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
