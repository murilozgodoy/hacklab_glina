// A ferramenta do extrato devolve as MESMAS frases da tela /cota, com o selo e o link de cada fato.
import { describe, expect, it } from "vitest";
import { formatarMoeda6, paramsParaTela, unidadesParaCotas, valorEmBRL6 } from "@hacklab/nucleo";
import cacheDev from "../../public/dev/cache.json";
import { carregarDados, fonteDeDesenvolvimento, type FonteDaCota } from "../../app/[locale]/cota/dados";
import { consultarCarteira, type Extrato } from "../../app/[locale]/cota/extrato";
import { dataCurta, idiomaDosNumeros, paramsDaFrase } from "../../app/[locale]/cota/formatar";
import { tradutorDe } from "../../lib/assistente/catalogo";
import { executarFerramenta } from "../../lib/assistente/ferramentas";
import { emTexto } from "../../lib/assistente/render";
import { cotasEmUnidades } from "../../lib/assistente/texto";
import { IDIOMAS } from "../../lib/assistente/tipos";
import { HOJE, ORIGEM, bloco, contexto, ctxComLinks, ctxFicticio, fonteComLinks, itens, links, textos } from "./apoio";

const exemplos = fonteDeDesenvolvimento.exemplos;

async function extratoDe(fonte: FonteDaCota, carteira: string): Promise<Extrato> {
  const carga = await carregarDados(fonte);
  if (!carga.ok) throw new Error(carga.erro);
  const consulta = consultarCarteira(carga.dados, carteira, HOJE);
  if (consulta.tipo !== "EXTRATO") throw new Error(consulta.tipo);
  return consulta.extrato;
}

describe("consultar_extrato", () => {
  it("cada movimentação sai com a frase da tela, o selo do fato e o link do registro, nos três idiomas", async () => {
    let conferidas = 0;
    for (const idioma of IDIOMAS) {
      const t = tradutorDe(idioma);
      const intl = idiomaDosNumeros(idioma);
      for (const exemplo of exemplos) {
        const carga = await carregarDados(fonteComLinks);
        if (!carga.ok) throw new Error(carga.erro);
        const consulta = consultarCarteira(carga.dados, exemplo.carteira, HOJE);
        if (consulta.tipo !== "EXTRATO") continue;
        const saida = await executarFerramenta("consultar_extrato", { conta: exemplo.carteira, idioma }, ctxComLinks);
        expect(saida.erro).toBe(false);
        const movimentacoes = bloco(saida, "movimentacoes").itens.filter((i) => i.selo !== undefined);
        expect(movimentacoes).toHaveLength(consulta.extrato.frases.length);
        consulta.extrato.frases.forEach((f, n) => {
          const item = movimentacoes[n]!;
          expect(item.texto, `${exemplo.chave} ${idioma} ${n + 1}`).toContain(t(f.chave, paramsDaFrase(f.params, intl)));
          expect(item.texto.startsWith(`${n + 1}. `)).toBe(true);
          expect(item.selo).toBe(f.selo);
          expect(item.seloTexto).toContain(t(`extrato.selo.${f.selo}`));
          if (f.linkProva) expect(item.links?.map((l) => l.href)).toContain(f.linkProva);
          for (const c of f.complementos ?? []) {
            const sub = item.sub?.find((s) => s.texto === t(c.chave, paramsDaFrase(c.params, intl)));
            expect(sub?.selo, `complemento ${c.chave}`).toBe(c.selo);
          }
          conferidas++;
        });
      }
    }
    expect(conferidas).toBeGreaterThan(20);
  });

  it("o saldo é a frase da tela, com o selo do contrato e o link para conferir", async () => {
    const maria = exemplos.find((e) => e.chave === "aportes")!;
    const extrato = await extratoDe(fonteComLinks, maria.carteira);
    if (extrato.saldo.situacao !== "LIDO") throw new Error("premissa: saldo lido");
    const saida = await executarFerramenta("consultar_extrato", { conta: "Maria" }, ctxComLinks);
    const saldo = bloco(saida, "saldo").itens[0]!;
    expect(saldo.texto).toBe(tradutorDe("pt")("extrato.saldo.cotas", paramsParaTela({ quantidade: extrato.saldo.cotas }, "pt-BR")));
    expect(saldo.selo).toBe("COMPROVADO");
    expect(saldo.links?.[0]?.href).toBe(extrato.links.saldo);
  });

  it("o valor em reais leva o selo da gestora, com o preço, o câmbio e a data", async () => {
    const saida = await executarFerramenta("consultar_extrato", { conta: "Maria" }, ctxComLinks);
    const valor = bloco(saida, "valor").itens[0]!;
    expect(valor.selo).toBe("INFORMADO");
    expect(valor.texto).toMatch(/^R\$\s/);
    expect(textos(saida, "valor").join(" ")).toContain("publicados pela gestora");
    expect(textos(saida, "valor").join(" ")).toContain("O registro guarda o preço, mas não confere se ele está certo.");
  });

  it("cada movimentação traz o saldo em reais pelo preço publicado, com o selo da gestora, calculado pelo núcleo", async () => {
    const maria = exemplos.find((e) => e.chave === "aportes")!;
    const extrato = await extratoDe(fonteComLinks, maria.carteira);
    if (extrato.valor.situacao !== "PUBLICADO") throw new Error("premissa: valor publicado");
    const { precoCotaUSD6, cambioBRLporUSD6, dataISO } = extrato.valor;
    const saida = await executarFerramenta("consultar_extrato", { conta: "Maria" }, ctxComLinks);
    const movimentacoes = bloco(saida, "movimentacoes").itens.filter((i) => i.selo !== undefined);
    let comValor = 0;
    extrato.frases.forEach((f, n) => {
      const emReais = (movimentacoes[n]!.sub ?? []).filter((s) => s.texto.includes("esse saldo vale"));
      const saldo = f.params["saldoDepois"];
      const unidades = saldo === undefined ? null : cotasEmUnidades(saldo, 6);
      const brl6 = unidades === null ? 0n : valorEmBRL6(unidades, BigInt(precoCotaUSD6), BigInt(cambioBRLporUSD6));
      // A linha do valor da cota já diz quanto as cotas valiam naquele momento: não ganha outro número.
      if (f.chave.startsWith("evento.valor.") || brl6 < 1_000_000n) {
        expect(emReais, `${n + 1}`).toHaveLength(0);
        return;
      }
      expect(emReais, `${n + 1}`).toHaveLength(1);
      expect(emReais[0]!.selo).toBe("INFORMADO");
      expect(emReais[0]!.texto).toContain(formatarMoeda6(brl6.toString(), "BRL", "pt-BR", { inteiro: true }));
      expect(emReais[0]!.texto).toContain(dataCurta(dataISO, "pt-BR"));
      comValor++;
    });
    expect(comValor).toBeGreaterThan(2);
    const aviso = textos(saida, "movimentacoes").join(" ");
    expect(aviso).toContain("Não são o valor pago");
  });

  it("sem preço publicado, nenhuma movimentação ganha valor em reais", async () => {
    const semPreco = structuredClone(cacheDev) as { valores: Record<string, unknown>; historicoValor?: unknown };
    semPreco.valores = {};
    delete semPreco.historicoValor;
    const fonte: FonteDaCota = { lerCache: async () => semPreco, exemplos };
    const saida = await executarFerramenta("consultar_extrato", { conta: "Maria" }, contexto(fonte));
    expect(bloco(saida, "valor").itens[0]!.selo).toBe("NAO_CONFIRMADO");
    expect(textos(saida, "movimentacoes").join(" ")).not.toContain("esse saldo vale");
    expect(textos(saida, "movimentacoes").join(" ")).not.toContain("Não são o valor pago");
  });

  it("cotas escritas em texto voltam para unidades mínimas sem perder nada", () => {
    for (const unidades of [0n, 1n, 999_999n, 1_000_000n, 1_500_000_000n, 1_505_500_000n, 25_000_000_001n]) {
      expect(cotasEmUnidades(unidadesParaCotas(unidades, 6), 6)).toBe(unidades);
    }
    for (const ruim of ["", "abc", "-1", "1.2345678", "1,5", "1e3", " 1"]) expect(cotasEmUnidades(ruim, 6), ruim).toBeNull();
  });

  it("com o nome de uma conta de exemplo, diz de quem é e que os dados são fictícios", async () => {
    const saida = await executarFerramenta("consultar_extrato", { conta: "maria" }, ctxComLinks);
    expect(textos(saida, "conta").join(" ")).toContain("Conta de Maria");
    expect(textos(saida, "aviso").join(" ")).toContain("dados fictícios");
    expect(textos(saida, "aviso").join(" ")).toContain("Nada aqui é investimento real nem recomendação.");
  });

  it("sempre diz o que o registro não tem como confirmar", async () => {
    const saida = await executarFerramenta("consultar_extrato", { conta: "Maria" }, ctxComLinks);
    const limites = textos(saida, "limites");
    for (const frase of ["se houve pagamento pelas cotas", "se os bens do fundo existem ou foram auditados", "quanto a cota vai render"]) {
      expect(limites).toContain(frase);
    }
  });

  it("saldo que não foi lido nunca vira zero: sai como não confirmado", async () => {
    const maria = exemplos.find((e) => e.chave === "aportes")!;
    const semSaldo = structuredClone(cacheDev) as { carteiras: Record<string, Record<string, unknown>> };
    semSaldo.carteiras[maria.carteira]!["saldoOnChain"] = null;
    const fonte: FonteDaCota = { lerCache: async () => semSaldo, exemplos };
    const extrato = await extratoDe(fonte, maria.carteira);
    expect(extrato.saldo.situacao).toBe("NAO_LIDO");
    const saida = await executarFerramenta("consultar_extrato", { conta: "Maria" }, contexto(fonte));
    const saldo = bloco(saida, "saldo").itens[0]!;
    expect(saldo.selo).toBe("NAO_CONFIRMADO");
    expect(saldo.texto).toContain("Não foi possível ler o saldo desta carteira no contrato.");
    expect(saldo.texto).not.toMatch(/^0 cotas/);
    expect(bloco(saida, "valor").itens[0]!.selo).toBe("NAO_CONFIRMADO");
  });

  it("com dados fictícios, não monta nenhum link para o explorador; só para as páginas do site", async () => {
    for (const exemplo of exemplos) {
      const saida = await executarFerramenta("consultar_extrato", { conta: exemplo.carteira }, ctxFicticio);
      for (const link of links(saida)) expect(link.href.startsWith(`${ORIGEM}/`), link.href).toBe(true);
    }
  });

  it("fonte fora do ar é erro dito com todas as letras, nunca extrato vazio", async () => {
    const fonte: FonteDaCota = { lerCache: () => Promise.reject(new Error("fora")), exemplos };
    const saida = await executarFerramenta("consultar_extrato", { conta: "Maria" }, contexto(fonte));
    expect(saida.erro).toBe(true);
    expect(textos(saida).join(" ")).toContain("Isso não quer dizer que a carteira está vazia");
    expect(saida.blocos.map((b) => b.id)).not.toContain("saldo");
  });

  it("endereço fora do formato, com erro de digitação e endereço zero têm cada um a sua resposta", async () => {
    const casos: [string, string][] = [
      ["0x1234", "Este endereço não parece ser de uma carteira"],
      ["0xE4973A901a68aa4b2332f4a66b9d16e043291743", "Parece haver um erro de digitação"],
      ["0x0000000000000000000000000000000000000000", "Este é o endereço zero"],
    ];
    for (const [conta, titulo] of casos) {
      const saida = await executarFerramenta("consultar_extrato", { conta }, ctxComLinks);
      expect(saida.erro, conta).toBe(true);
      expect(emTexto(saida), conta).toContain(titulo);
    }
  });

  it("conta sem movimentação: resposta própria, que não é erro nem zero", async () => {
    const saida = await executarFerramenta("consultar_extrato", { conta: "Lúcia" }, ctxComLinks);
    expect(saida.erro).toBe(false);
    expect(textos(saida).join(" ")).toContain("A consulta funcionou e não encontrou nada.");
    expect(saida.blocos.map((b) => b.id)).not.toContain("saldo");
  });

  it("segredo no lugar da conta é recusado, e o texto recusado não volta na resposta", async () => {
    const segredo = `0x${"ab".repeat(32)}`;
    const saida = await executarFerramenta("consultar_extrato", { conta: segredo }, ctxComLinks);
    expect(saida.erro).toBe(true);
    expect(textos(saida).join(" ")).toContain("Isso parece um segredo ou uma chave");
    expect(JSON.stringify(saida)).not.toContain("abababab");
  });

  it("o link da página do extrato e o do comprovante são do próprio site, com a conta certa", async () => {
    const maria = exemplos.find((e) => e.chave === "aportes")!;
    const saida = await executarFerramenta("consultar_extrato", { conta: "Maria", idioma: "en" }, ctxComLinks);
    const todos = links(saida).map((l) => l.href);
    expect(todos).toContain(`${ORIGEM}/en/cota?carteira=${maria.carteira}`);
    const extrato = await extratoDe(fonteComLinks, maria.carteira);
    expect(todos.includes(`${ORIGEM}/en/provar#carteira=${maria.carteira}`)).toBe(extrato.podeComprovar);
  });

  it("argumento desconhecido é recusado (segredo, telefone e e-mail nunca são parâmetro)", async () => {
    for (const extra of ["segredo", "telefone", "email", "pedido"]) {
      await expect(executarFerramenta("consultar_extrato", { conta: "Maria", [extra]: "x" }, ctxComLinks)).rejects.toThrow();
    }
  });
});

describe("ver_registro_original", () => {
  it("mostra a frase, o registro como ele é e o link da transação", async () => {
    const maria = exemplos.find((e) => e.chave === "aportes")!;
    const extrato = await extratoDe(fonteComLinks, maria.carteira);
    const frase = extrato.frases[0]!;
    const saida = await executarFerramenta("ver_registro_original", { conta: "Maria", movimentacao: 1 }, ctxComLinks);
    expect(saida.erro).toBe(false);
    const brutos = itens(saida, "bruto").filter((i) => i.bruto);
    expect(brutos).toHaveLength(frase.bruto.length);
    frase.bruto.forEach((b, n) => {
      expect(brutos[n]!.texto).toContain(b.campo);
      expect(brutos[n]!.texto).toContain(b.valor);
    });
    expect(links(saida).map((l) => l.href)).toContain(frase.linkProva);
    expect(textos(saida, "frase").join(" ")).toContain(tradutorDe("pt")(frase.chave, paramsDaFrase(frase.params, "pt-BR")));
  });

  it("número fora da lista diz quantas movimentações a conta tem", async () => {
    const maria = exemplos.find((e) => e.chave === "aportes")!;
    const total = (await extratoDe(fonteComLinks, maria.carteira)).frases.length;
    for (const movimentacao of [0, total + 1, 999]) {
      const saida = await executarFerramenta("ver_registro_original", { conta: "Maria", movimentacao }, ctxComLinks).catch(() => null);
      if (saida === null) continue; // 0 é recusado já no formato
      expect(saida.erro).toBe(true);
      expect(textos(saida).join(" ")).toContain(`de 1 a ${total}`);
    }
  });
});
