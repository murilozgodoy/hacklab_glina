// Página "Pergunte ao seu assistente": as perguntas prontas, os textos nos três idiomas e o desenho
// da resposta. As perguntas são conferidas contra as ferramentas de verdade, com os dados reais.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { EnderecoDoConector, Experimente, PERGUNTAS, Resposta, argumentosDaPergunta } from "../../app/[locale]/assistente/Experimente";
import { mensagensDe, tradutorDe } from "../../lib/assistente/catalogo";
import type { RespostaDaFerramenta } from "../../lib/assistente/cliente";
import { FERRAMENTAS, executarFerramenta } from "../../lib/assistente/ferramentas";
import { emTexto } from "../../lib/assistente/render";
import { IDIOMAS, type Idioma } from "../../lib/assistente/tipos";
import { ctxFicticio, ctxProducao, itens, links } from "./apoio";

// Seção 4.2 do CLAUDE.md: palavras que não aparecem na tela principal.
const PROIBIDAS = /(^|[^\p{L}])(zero-knowledge|zk|merkle|prova|provas|hash|nullifier|circuito|token|tokens|wallet)([^\p{L}]|$)/iu;
// O nome técnico do conector só aparece dentro de "Como isso funciona?".
const SO_NO_COMO_FUNCIONA = /(^|[^\p{L}])(mcp|model context protocol|conector|conectores|connector|connectors)([^\p{L}]|$)/iu;
// O assistente não é apresentado como quem confere, audita ou acerta sempre; nada de promessa nem recomendação.
const PROMESSAS = /(recomend|aconselh|rendimento garantido|rentabilidade|garantiz|guarantee|nunca erra|não erra|never wrong|no se equivoca)/iu;

type Arvore = { [chave: string]: string | Arvore };

function folhas(no: Arvore | string, prefixo = ""): [string, string][] {
  if (typeof no === "string") return [[prefixo, no]];
  return Object.entries(no).flatMap(([k, v]) => folhas(v, prefixo ? `${prefixo}.${k}` : k));
}

const pagina = (idioma: Idioma) => (mensagensDe(idioma)["assistente"] as Arvore)["pagina"] as Arvore;
const blocoDaInicial = (idioma: Idioma) => (mensagensDe(idioma)["explicador"] as Arvore)["assistente"] as Arvore;

/** Os nomes das contas de exemplo, como a página os lê do catálogo. */
function nomes(idioma: Idioma) {
  const t = tradutorDe(idioma);
  return { aportes: t("extrato.exemplo.aportes.nome"), bloqueio: t("extrato.exemplo.bloqueio.nome") };
}

function html(idioma: Idioma, elemento: ReturnType<typeof createElement>): string {
  const provedor = createElement(NextIntlClientProvider, {
    locale: idioma,
    messages: mensagensDe(idioma),
    timeZone: "America/Sao_Paulo",
    onError: (erro: unknown) => {
      throw erro;
    },
    children: elemento,
  });
  return renderToStaticMarkup(provedor);
}

describe("perguntas prontas", () => {
  it("são as oito do combinado, cada uma com uma ferramenta que existe", () => {
    expect(PERGUNTAS.map((p) => p.id)).toEqual(["saldo", "pagamento", "bloqueio", "registro", "papeis", "valor", "comprovante", "privacidade"]);
    const existentes = FERRAMENTAS.map((f) => f.nome as string);
    for (const p of PERGUNTAS) expect(existentes, p.id).toContain(p.ferramenta);
  });

  it("a conta vai com o nome do catálogo, no idioma da página", () => {
    const saldo = PERGUNTAS.find((p) => p.id === "saldo")!;
    const bloqueio = PERGUNTAS.find((p) => p.id === "bloqueio")!;
    const registro = PERGUNTAS.find((p) => p.id === "registro")!;
    expect(argumentosDaPergunta(saldo, nomes("pt"))).toEqual({ conta: "Maria" });
    expect(argumentosDaPergunta(saldo, nomes("es"))).toEqual({ conta: "María" });
    expect(argumentosDaPergunta(bloqueio, nomes("es"))).toEqual({ conta: "João" });
    expect(argumentosDaPergunta(registro, nomes("en"))).toEqual({ conta: "Maria", movimentacao: 1 });
    expect(argumentosDaPergunta(PERGUNTAS.find((p) => p.id === "papeis")!, nomes("pt"))).toEqual({ parte: "papeis" });
  });

  for (const [nome, ctx] of [
    ["cópia real da rede de teste", ctxProducao],
    ["dados fictícios", ctxFicticio],
  ] as const) {
    for (const idioma of IDIOMAS) {
      it(`${nome}, ${idioma}: os argumentos passam no formato e a ferramenta responde`, async () => {
        for (const p of PERGUNTAS) {
          const saida = await executarFerramenta(p.ferramenta, argumentosDaPergunta(p, nomes(idioma)), ctx, idioma);
          expect(saida.erro, p.id).toBe(false);
          expect(saida.blocos.length, p.id).toBeGreaterThan(0);
          // O trecho que a página destaca precisa vir na resposta da demo (a cópia real). Nos dados
          // fictícios a conta de bloqueio já foi desbloqueada: aí a tela só não destaca nada.
          if (p.destaque && ctx === ctxProducao) expect(saida.blocos.map((b) => b.id), p.id).toContain(p.destaque);
        }
      });
    }
  }

  it("a resposta da Maria, com os dados reais, traz selo e link para o registro da rede de teste", async () => {
    const saida = await executarFerramenta("consultar_extrato", argumentosDaPergunta(PERGUNTAS[0]!, nomes("pt")), ctxProducao, "pt");
    expect(itens(saida).some((i) => i.selo === "COMPROVADO")).toBe(true);
    expect(links(saida).some((l) => l.href.startsWith("https://sepolia.etherscan.io/"))).toBe(true);
  });

  it("cada pergunta tem o texto do botão nos três idiomas, com o nome da conta", () => {
    for (const idioma of IDIOMAS) {
      const t = tradutorDe(idioma);
      const n = nomes(idioma);
      for (const p of PERGUNTAS) {
        const texto = t(`assistente.pagina.experimente.pergunta.${p.id}`, { nome: p.exemplo ? n[p.exemplo] : "" });
        expect(texto.length, `${idioma} ${p.id}`).toBeGreaterThan(10);
        expect(texto, `${idioma} ${p.id}`).not.toMatch(/[{}]/);
        if (p.exemplo) expect(texto, `${idioma} ${p.id}`).toContain(n[p.exemplo]);
      }
    }
  });
});

describe("textos da página", () => {
  it("existem nos três idiomas, e inglês e espanhol estão traduzidos", () => {
    const pt = folhas(pagina("pt"));
    expect(pt.length).toBeGreaterThan(30);
    for (const idioma of ["en", "es"] as const) {
      const outro = new Map(folhas(pagina(idioma)));
      expect([...outro.keys()].sort()).toEqual(pt.map(([k]) => k).sort());
      // Texto igual ao português é sinal de tradução esquecida (o catálogo cai no pt quando falta a chave).
      const iguais = pt.filter(([k, v]) => outro.get(k) === v).map(([k]) => k);
      expect(iguais, idioma).toEqual(idioma === "es" ? ["experimente.carregando", "experimente.comoTexto"] : []);
    }
  });

  it("nenhuma palavra proibida fora de “Como isso funciona?”, e o nome técnico só lá dentro", () => {
    for (const idioma of IDIOMAS) {
      const textos = [...folhas(pagina(idioma)), ...folhas(blocoDaInicial(idioma), "inicial")];
      for (const [chave, texto] of textos) {
        expect(`${idioma} ${chave}: ${texto}`).not.toMatch(PROMESSAS);
        if (chave.startsWith("comoFunciona.") && chave !== "comoFunciona.titulo") continue;
        // Exceção decidida pelo Gabriel (02/12): o botão flutuante da inicial é escrito "Conector MCP".
        if (chave === "inicial.mcp") {
          expect(texto).toMatch(/MCP/);
          continue;
        }
        expect(`${idioma} ${chave}: ${texto}`).not.toMatch(PROIBIDAS);
        expect(`${idioma} ${chave}: ${texto}`).not.toMatch(SO_NO_COMO_FUNCIONA);
      }
      // E lá dentro o nome aparece, para quem quer saber como funciona.
      const padrao = String((pagina(idioma)["comoFunciona"] as Arvore)["padrao"]);
      expect(padrao).toContain("MCP");
      expect(padrao).toContain("(Model Context Protocol)");
    }
  });

  it("o bloco da página inicial tem título, texto, botão e o detalhe do botão flutuante nos três idiomas", () => {
    for (const idioma of IDIOMAS) {
      expect(Object.keys(blocoDaInicial(idioma)).sort()).toEqual(["botao", "detalhe", "mcp", "texto", "titulo"]);
      expect(blocoDaInicial(idioma)["botao"]).toBe(pagina(idioma)["titulo"]);
    }
  });

  it("os textos de privacidade reaproveitados existem (não há cópia na página)", () => {
    for (const idioma of IDIOMAS) {
      const t = tradutorDe(idioma);
      for (const n of ["titulo", "1", "2", "3", "4"]) expect(t(`assistente.explicar.privacidade.${n}`).length).toBeGreaterThan(10);
      expect(pagina(idioma)["privacidade"]).toBeUndefined();
    }
  });
});

describe("desenho da página (sem navegador)", () => {
  for (const idioma of IDIOMAS) {
    it(`${idioma}: antes de qualquer toque, mostra os oito botões e nenhuma resposta`, () => {
      const saida = html(idioma, createElement(Experimente, { idioma }));
      expect(saida.match(/<button/g)?.length).toBe(PERGUNTAS.length);
      for (const p of PERGUNTAS) expect(saida).toContain(`data-pergunta="${p.id}"`);
      expect(saida).toContain(nomes(idioma).aportes);
      expect(saida).not.toContain('data-campo="resposta"');
      expect(saida.replace(/<[^>]+>/g, " ")).not.toMatch(PROIBIDAS);
    });

    it(`${idioma}: a resposta da Maria sai em blocos, com selo, link em outra aba e o texto cru`, async () => {
      const p = PERGUNTAS.find((x) => x.id === "pagamento")!;
      const saida = await executarFerramenta(p.ferramenta, argumentosDaPergunta(p, nomes(idioma)), ctxProducao, idioma);
      const resposta: RespostaDaFerramenta = { texto: emTexto(saida), blocos: saida.blocos, erro: saida.erro };
      const t = tradutorDe(idioma);
      const saidaHtml = html(idioma, createElement(Resposta, { pergunta: "?", resposta, destaque: p.destaque }));

      expect(saidaHtml).toContain(t("assistente.pagina.experimente.recebe"));
      // O selo de cada fato é a marca da /cota (classe global .selo-discreto: ✓, i, !), com o texto do
      // catálogo para leitor de tela e no title, sem o prefixo "Selo:".
      const comprovado = t("extrato.selo.COMPROVADO");
      expect(saidaHtml).toContain(`<span class="selo selo-discreto" data-selo="COMPROVADO" title="${comprovado}"><span class="so-leitor">${comprovado}</span></span>`);
      expect(saidaHtml).toContain(`data-selo="INFORMADO"`);
      // E o texto de cada selo que aparece na resposta fica à vista na legenda do topo.
      const legenda = saidaHtml.match(/data-campo="legenda"[\s\S]*?<\/p>/)?.[0] ?? "";
      expect(legenda).toContain(comprovado);
      expect(legenda).toContain(t("extrato.selo.INFORMADO"));
      // Cada fato com selo tem a sua marca. O saldo e o valor, no topo, levam a marca com o texto do
      // selo à vista (como na /cota); os outros fatos, a marca com o texto no title e para o leitor de tela.
      const conhecido = (i: { selo?: string }) => i.selo === "COMPROVADO" || i.selo === "INFORMADO" || i.selo === "NAO_CONFIRMADO";
      const noTopo = saida.blocos.filter((b) => b.id === "saldo" || b.id === "valor").flatMap((b) => b.itens).filter(conhecido).length;
      expect(noTopo).toBe(2);
      expect(saidaHtml.match(/class="selo selo-discreto" data-selo="[A-Z_]+" title=/g)?.length).toBe(itens(saida).filter(conhecido).length - noTopo);
      const topo = saidaHtml.match(/data-bloco="saldo"[\s\S]*?data-bloco="valor"/)?.[0] ?? "";
      expect(topo).toMatch(new RegExp(`data-selo="COMPROVADO" aria-hidden="true"></span>${comprovado}`));
      expect(saidaHtml).toMatch(/<a href="https:\/\/sepolia\.etherscan\.io\/tx\/0x[0-9a-f]{64}" target="_blank" rel="noopener noreferrer"/);
      // Todo link da resposta abre em outra aba, sem passar a página de origem. O único link de
      // dentro da página é o atalho de volta para as perguntas, no fim.
      const ancoras = saidaHtml.match(/<a [^>]*>/g) ?? [];
      const paraFora = ancoras.filter((a) => !a.includes('href="#'));
      expect(paraFora.length).toBeGreaterThan(5);
      for (const a of paraFora) expect(a).toContain('target="_blank" rel="noopener noreferrer"');
      expect(ancoras.filter((a) => a.includes('href="#'))).toEqual(['<a href="#titulo-experimente" data-link="outra-pergunta">']);
      // Um bloco por bloco da resposta, e só o trecho da pergunta em destaque.
      for (const b of saida.blocos) expect(saidaHtml).toContain(`data-bloco="${b.id}"`);
      expect(saidaHtml.match(/data-destaque="sim"/g)?.length).toBe(1);
      expect(saidaHtml).toMatch(/data-bloco="limites" data-destaque="sim"/);
      // "Ver como texto": o texto cru, como o assistente lê.
      expect(saidaHtml).toContain("<pre");
      expect(saidaHtml).toContain(t("assistente.rotulo.selo", { selo: t("extrato.selo.COMPROVADO") }));
      expect(saidaHtml).not.toContain('data-campo="nao-respondeu"');
    });
  }

  it("a resposta longa fica curta: o trecho da pergunta primeiro, saldo e valor à vista, o resto recolhido por bloco", async () => {
    const p = PERGUNTAS.find((x) => x.id === "pagamento")!;
    const saida = await executarFerramenta(p.ferramenta, argumentosDaPergunta(p, nomes("pt")), ctxProducao, "pt");
    const saidaHtml = html("pt", createElement(Resposta, { pergunta: "?", resposta: { texto: emTexto(saida), blocos: saida.blocos, erro: false }, destaque: p.destaque }));
    const tag = (id: string) => saidaHtml.match(new RegExp(`<(\\w+)[^>]*data-bloco="${id}"`))?.[1];
    // À vista: o trecho que responde (limites), o saldo e o valor.
    for (const id of ["limites", "saldo", "valor"]) expect(tag(id), id).toBe("section");
    // Recolhidos, um por linha, abrindo no toque: tudo o mais que veio.
    const recolhidos = saida.blocos.map((b) => b.id).filter((id) => !["limites", "saldo", "valor"].includes(id));
    expect(recolhidos).toContain("movimentacoes");
    for (const id of recolhidos) expect(tag(id), id).toBe("details");
    expect(saidaHtml.indexOf('data-bloco="limites"')).toBeLessThan(saidaHtml.indexOf('data-bloco="saldo"'));
    // Nenhum bloco recolhido abre sozinho.
    expect(saidaHtml).not.toMatch(/<details[^>]*\sopen/);
  });

  it("respostas curtas (fora do extrato) ficam à vista, menos o aviso ao assistente e a Lina", async () => {
    for (const id of ["registro", "papeis", "comprovante"]) {
      const p = PERGUNTAS.find((x) => x.id === id)!;
      const saida = await executarFerramenta(p.ferramenta, argumentosDaPergunta(p, nomes("pt")), ctxProducao, "pt");
      const saidaHtml = html("pt", createElement(Resposta, { pergunta: "?", resposta: { texto: emTexto(saida), blocos: saida.blocos, erro: false } }));
      for (const b of saida.blocos) {
        const esperado = ["aviso", "lina"].includes(b.id) ? "details" : "section";
        expect(saidaHtml.match(new RegExp(`<(\\w+)[^>]*data-bloco="${b.id}"`))?.[1], `${id} ${b.id}`).toBe(esperado);
      }
    }
  });

  it("“Como isso funciona?” descreve cada ferramenta para gente, nos três idiomas (a descrição para a IA fica no conector)", () => {
    for (const idioma of IDIOMAS) {
      const linhas = (pagina(idioma)["comoFunciona"] as Arvore)["ferramenta"] as Arvore;
      expect(Object.keys(linhas).sort(), idioma).toEqual(FERRAMENTAS.map((f) => f.nome as string).sort());
      const t = tradutorDe(idioma);
      for (const f of FERRAMENTAS) {
        const linha = String(linhas[f.nome]);
        expect(linha.length, `${idioma} ${f.nome}`).toBeGreaterThan(20);
        expect(linha.length, `${idioma} ${f.nome}`).toBeLessThan(t(`assistente.ferramenta.${f.nome}.descricao`).length);
      }
    }
  });

  it("linha copiada do registro sai marcada, para a tela usar letra de máquina", async () => {
    const p = PERGUNTAS.find((x) => x.id === "registro")!;
    const saida = await executarFerramenta(p.ferramenta, argumentosDaPergunta(p, nomes("pt")), ctxProducao, "pt");
    const saidaHtml = html("pt", createElement(Resposta, { pergunta: "?", resposta: { texto: emTexto(saida), blocos: saida.blocos, erro: false } }));
    expect(saidaHtml.match(/data-bruto="sim"/g)?.length).toBe(itens(saida).filter((i) => i.bruto).length);
    expect(saidaHtml).not.toContain("data-destaque");
  });

  it("quando o texto do item é o próprio link, o link aparece uma vez só", async () => {
    const saida = await executarFerramenta("consultar_extrato", { conta: "Maria" }, ctxProducao, "pt");
    const saidaHtml = html("pt", createElement(Resposta, { pergunta: "?", resposta: { texto: emTexto(saida), blocos: saida.blocos, erro: false } }));
    // Fora do "Ver como texto" (onde o texto cru repete tudo), o rótulo aparece uma vez, como link.
    const semTextoCru = saidaHtml.replace(/<pre[\s\S]*?<\/pre>/, "");
    expect(semTextoCru.split("Abrir este extrato na página").length - 1).toBe(1);
    expect(semTextoCru).toMatch(/<a href="https:\/\/site\.exemplo\/pt\/cota\?carteira=0x[0-9a-f]{40}"[^>]*>Abrir este extrato na página/);
  });

  it("pergunta que a ferramenta não respondeu vira aviso, com o que ela disse, e não some", async () => {
    const saida = await executarFerramenta("consultar_extrato", { conta: "ninguém" }, ctxProducao, "pt");
    expect(saida.erro).toBe(true);
    const comBlocos = html("pt", createElement(Resposta, { pergunta: "?", resposta: { texto: emTexto(saida), blocos: saida.blocos, erro: true } }));
    expect(comBlocos).toContain('data-campo="nao-respondeu"');
    expect(comBlocos).toContain("O site não conseguiu responder a esta pergunta");
    expect(comBlocos).toContain("As contas de exemplo são");
    // Recusa que chega só com texto (sem blocos): o texto aparece dentro do aviso.
    const soTexto = html("pt", createElement(Resposta, { pergunta: "?", resposta: { texto: "argumentos fora do formato", blocos: [], erro: true } }));
    expect(soTexto).toContain('data-campo="nao-respondeu"');
    expect(soTexto.split("argumentos fora do formato").length - 1).toBeGreaterThanOrEqual(1);
  });

  it("selo que a tela não conhece aparece com o texto que veio, sem inventar cor", () => {
    const resposta = { texto: "- a\n  Selo: Novo", blocos: [{ id: "x", itens: [{ texto: "a", selo: "NOVO", seloTexto: "Selo: Novo" }] }], erro: false } as unknown as RespostaDaFerramenta;
    const saidaHtml = html("pt", createElement(Resposta, { pergunta: "?", resposta }));
    expect(saidaHtml).toContain("Selo: Novo");
    expect(saidaHtml).not.toContain('data-selo="NOVO"');
  });

  it("o campo do endereço nasce vazio no servidor (o endereço do site só existe no navegador)", () => {
    const saidaHtml = html("pt", createElement(EnderecoDoConector, { idioma: "pt" }));
    expect(saidaHtml).toContain("Endereço para colar no assistente");
    // Um bloco de texto que quebra a linha, e não um campo (no celular o campo cortava o fim do endereço).
    expect(saidaHtml).toMatch(/<code[^>]*data-campo="endereco"[^>]*><\/code>/);
    expect(saidaHtml).not.toContain("<input");
    expect(saidaHtml).not.toContain("<button");
  });
});
