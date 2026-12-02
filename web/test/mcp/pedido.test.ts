// Pedido de comprovação pelo assistente: preparar o pedido (para quem pede) e ler um pedido recebido
// (para quem vai comprovar). O assistente só entrega links e repete o que o núcleo calcula: não cria
// pedido, não gera nem confere comprovante, e nunca lê, guarda ou devolve contato.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  GRUPO_MINIMO_DE_ANONIMATO,
  codificarPedido,
  codificarPedidoParaLink,
  converterBRLparaCotas,
  grupoDeAnonimato,
  precoECambio,
  validarFoto,
  type Motivo,
  type Pedido,
} from "@hacklab/nucleo";
import cacheDev from "../../public/dev/cache.json";
import fotoDev from "../../public/dev/foto-1.json";
import { carregarDados, fonteDeDesenvolvimento, type FonteDaCota } from "../../app/[locale]/cota/dados";
import { tradutorDe } from "../../lib/assistente/catalogo";
import { executarFerramenta } from "../../lib/assistente/ferramentas";
import { emTexto } from "../../lib/assistente/render";
import { IDIOMAS, type Saida } from "../../lib/assistente/tipos";
import { cotasInteirasDoPedido, formatarData, formatarReais, formatarUnidades } from "../../lib/formatos";
import { MOTIVOS_DO_PEDIR, montarLinkDoPedir } from "../../lib/link-do-pedir";
import { ORIGEM, bloco, contexto, ctxComLinks, ctxFicticio, ctxProducao, fonteComLinks, fotosDeMemoria, itens, links, textos } from "./apoio";

const t = tradutorDe("pt");
const exemplos = fonteDeDesenvolvimento.exemplos;

type Valor = { versao: number; dataISO: string; precoCotaUSD6: string; cambioBRLporUSD6: string };
const VALORES = cacheDev.valores as Record<string, Valor>;
const HISTORICO = cacheDev.historicoValor as (Valor & { snapshotId: number })[];

/** A foto mais recente da cópia de desenvolvimento (a de maior número em `valores`). */
const ULTIMA = Math.max(...Object.keys(VALORES).map(Number));
const VALOR_DA_ULTIMA = VALORES[String(ULTIMA)]!;

/** O mínimo em cotas como o núcleo calcula (o mesmo caminho de `criarPedido`, sem o código do pedido). */
function minimoDoNucleo(reais: bigint, valor: Pick<Valor, "precoCotaUSD6" | "cambioBRLporUSD6">, estrito: boolean): bigint {
  return converterBRLparaCotas({ valorBRL6: reais * 1_000_000n, ...precoECambio(valor), estrito });
}

/** A frase da conversão como as telas /provar e /verificar a escrevem (`ConversaoDoPedido`). */
function fraseDaConversao(reais: bigint, valor: Valor, estrito: boolean, idioma: "pt" | "en" | "es" = "pt"): string {
  const { precoCotaUSD6, cambioBRLporUSD6 } = precoECambio(valor);
  return tradutorDe(idioma)(estrito ? "comprovante.conversaoTelaEstrita" : "comprovante.conversaoTela", {
    valor: formatarReais(reais * 1_000_000n, idioma),
    cotas: cotasInteirasDoPedido(minimoDoNucleo(reais, valor, estrito), estrito, idioma),
    preco: formatarUnidades(precoCotaUSD6, idioma, 6, 2),
    cambio: formatarUnidades(cambioBRLporUSD6, idioma, 6, 2),
    data: formatarData(valor.dataISO, idioma),
  });
}

/** A cópia de desenvolvimento com uma mudança, tratada como se fosse da rede. */
function fonteCom(mudar: (cache: Record<string, any>) => void): FonteDaCota {
  return {
    lerCache: async () => {
      const cache = structuredClone(cacheDev) as Record<string, any>;
      mudar(cache);
      return cache;
    },
    exemplos,
  };
}
const fonteForaDoAr: FonteDaCota = { lerCache: () => Promise.reject(new Error("fora")), exemplos };

/** A foto de desenvolvimento, publicada também com o número da foto mais recente da cópia. */
const FOTO_DA_ULTIMA = { ...fotoDev, snapshotId: ULTIMA };
const ctxComFoto = contexto(fonteComLinks, fotosDeMemoria({ 1: fotoDev, [ULTIMA]: FOTO_DA_ULTIMA }));

const preparar = (args: Record<string, unknown>, ctx = ctxComFoto) => executarFerramenta("preparar_pedido_de_comprovacao", args, ctx);
const ler = (pedido: string, ctx = ctxComFoto, extra: Record<string, unknown> = {}) => executarFerramenta("ler_pedido_recebido", { pedido, ...extra }, ctx);
const tudo = (saida: Saida) => textos(saida).join("\n");

describe("preparar_pedido_de_comprovacao", () => {
  it("o link é exatamente o da /pedir preenchida, para os 4 motivos e os 3 idiomas", async () => {
    for (const idioma of IDIOMAS) {
      for (const motivo of MOTIVOS_DO_PEDIR) {
        const saida = await preparar({ motivo, valor_reais: 1500000, idioma });
        expect(saida.erro, `${motivo} ${idioma}`).toBe(false);
        expect(links(saida).map((l) => l.href)).toContain(montarLinkDoPedir(ORIGEM, idioma, { motivo, reais: 1_500_000n }));
      }
    }
  });

  it("diz o pedido em palavras: motivo, “pelo menos” e o valor em reais", async () => {
    const saida = await preparar({ motivo: "ALUGUEL", valor_reais: 60000 });
    expect(textos(saida, "pedido")).toContain(
      t("provar.pedidoCurto", { comparacao: t("verificar.pelomenos"), valor: formatarReais(60_000_000_000n, "pt"), motivo: t("comprovante.motivo.ALUGUEL") }),
    );
    expect(tudo(saida)).toContain("pelo menos R$ 60.000 em cotas. Motivo: aluguel.");
  });

  it("o número de cotas da prévia é o que o núcleo calcula, na frase da tela, com o selo da gestora e a hora da cópia", async () => {
    for (const idioma of IDIOMAS) {
      const saida = await preparar({ motivo: "ALUGUEL", valor_reais: 60000, idioma });
      const previa = bloco(saida, "previa").itens[0]!;
      expect(previa.texto, idioma).toBe(fraseDaConversao(60_000n, VALOR_DA_ULTIMA, false, idioma));
      expect(previa.selo).toBe("INFORMADO");
    }
    const saida = await preparar({ motivo: "ALUGUEL", valor_reais: 60000 });
    const carga = await carregarDados(fonteComLinks);
    if (!carga.ok || carga.dados.origem.tipo !== "COPIA") throw new Error("premissa: cópia");
    const sub = textos(saida, "previa").join(" ");
    expect(sub).toContain("Cópia de ");
    expect(sub).toContain(t("assistente.pedido.previa.leDeNovo"));
    expect(sub).toContain("o número de cotas pode ser outro");
  });

  it("investidor qualificado: “mais de”, com o piso mais uma unidade, e nunca “ou mais”", async () => {
    // R$ 1.020.000 a R$ 51,00 por cota dá 20.000 cotas exatas: o "mais de" pede uma unidade a mais.
    const reais = 1_020_000n;
    const piso = minimoDoNucleo(reais, VALOR_DA_ULTIMA, false);
    const estrito = minimoDoNucleo(reais, VALOR_DA_ULTIMA, true);
    expect(estrito).toBe(piso + 1n);
    const saida = await preparar({ motivo: "INVESTIDOR_QUALIFICADO", valor_reais: Number(reais) });
    expect(saida.erro).toBe(false);
    expect(bloco(saida, "previa").itens[0]!.texto).toBe(fraseDaConversao(reais, VALOR_DA_ULTIMA, true));
    expect(textos(saida, "pedido").join(" ")).toContain(`${t("verificar.maisDe")} ${formatarReais(reais * 1_000_000n, "pt")}`);
    expect(tudo(saida)).not.toMatch(/ou mais/);
    expect(textos(saida, "pedido").join(" ")).not.toContain(t("verificar.pelomenos"));
  });

  it("investidor qualificado abaixo de R$ 1.000.000 é recusado com o texto da tela, sem link", async () => {
    const saida = await preparar({ motivo: "INVESTIDOR_QUALIFICADO", valor_reais: 999999 });
    expect(saida.erro).toBe(true);
    expect(tudo(saida)).toContain(t("comprovante.falha.VALOR_BAIXO_PARA_QUALIFICADO"));
    expect(links(saida)).toHaveLength(0);
    expect((await preparar({ motivo: "INVESTIDOR_QUALIFICADO", valor_reais: 1000000 })).erro).toBe(false);
  });

  it("valor zero, negativo, com centavos, grande demais ou em texto, e motivo desconhecido, são recusados no formato", async () => {
    for (const valor_reais of [0, -5, 60000.5, "60000", "60.000", 1_000_000_000_000, null]) {
      await expect(preparar({ motivo: "ALUGUEL", valor_reais }), String(valor_reais)).rejects.toThrow();
    }
    await expect(preparar({ motivo: "ALUGUEL" })).rejects.toThrow();
    await expect(preparar({ motivo: "HERANCA", valor_reais: 60000 })).rejects.toThrow();
    await expect(preparar({ valor_reais: 60000 })).rejects.toThrow();
    expect((await preparar({ motivo: "ALUGUEL", valor_reais: 999_999_999_999 })).blocos.length).toBeGreaterThan(0);
  });

  it("sem preço na cópia: erro dito, link do pedido ainda presente, nenhum “0 cotas”", async () => {
    const semPreco = fonteCom((c) => {
      c["valores"] = {};
      delete c["historicoValor"];
    });
    const precoZero = fonteCom((c) => {
      c["valores"][String(ULTIMA)].precoCotaUSD6 = "0";
    });
    for (const fonte of [semPreco, precoZero, fonteForaDoAr]) {
      const saida = await preparar({ motivo: "ALUGUEL", valor_reais: 60000 }, contexto(fonte, fotosDeMemoria({ [ULTIMA]: FOTO_DA_ULTIMA })));
      expect(saida.erro).toBe(true);
      expect(links(saida).map((l) => l.href)).toContain(montarLinkDoPedir(ORIGEM, "pt", { motivo: "ALUGUEL", reais: 60_000n }));
      const previa = bloco(saida, "previa").itens[0]!;
      expect(previa.selo).toBe("NAO_CONFIRMADO");
      expect(previa.texto).toMatch(/^Não foi possível fazer a prévia/);
      expect(emTexto(saida)).not.toMatch(/(^|\D)0 (cotas|contas)/);
      expect(saida.blocos.map((b) => b.id)).not.toContain("grupo");
    }
  });

  it("conta quantas contas preparadas tinham o valor, com a função do núcleo; com menos de 5, avisa", async () => {
    const foto = validarFoto(FOTO_DA_ULTIMA);
    const data = formatarData(foto.dataISO, "pt");

    const folgado = grupoDeAnonimato(foto, minimoDoNucleo(60_000n, VALOR_DA_ULTIMA, false));
    expect(folgado).toBeGreaterThanOrEqual(GRUPO_MINIMO_DE_ANONIMATO);
    const comFolga = await preparar({ motivo: "ALUGUEL", valor_reais: 60000 });
    expect(textos(comFolga, "grupo")).toContain(t("assistente.pedido.grupo", { n: folgado, data }));
    expect(textos(comFolga, "grupo")).not.toContain(t("assistente.pedido.grupoPequeno", { minimo: GRUPO_MINIMO_DE_ANONIMATO }));

    const apertado = grupoDeAnonimato(foto, minimoDoNucleo(2_000_000n, VALOR_DA_ULTIMA, false));
    expect(apertado).toBeLessThan(GRUPO_MINIMO_DE_ANONIMATO);
    const comAviso = await preparar({ motivo: "EMPRESTIMO", valor_reais: 2000000 });
    expect(comAviso.erro).toBe(false);
    expect(textos(comAviso, "grupo")).toContain(t("assistente.pedido.grupo", { n: apertado, data }));
    expect(textos(comAviso, "grupo")).toContain(t("assistente.pedido.grupoPequeno", { minimo: GRUPO_MINIMO_DE_ANONIMATO }));
  });

  it("foto ausente ou fora do formato: diz que não foi possível contar, nunca zero", async () => {
    const semFoto = contexto(fonteComLinks, fotosDeMemoria({}));
    const fotoEstragada = contexto(fonteComLinks, fotosDeMemoria({ [ULTIMA]: { ...FOTO_DA_ULTIMA, folhas: [["0x12", "1"]] } }));
    const fotoDeOutroNumero = contexto(fonteComLinks, fotosDeMemoria({ [ULTIMA]: { ...fotoDev, snapshotId: ULTIMA + 7 } }));
    // As fotos de desenvolvimento só vão até a nº 1, e a cópia de desenvolvimento já tem preço para a nº 2.
    for (const ctx of [semFoto, fotoEstragada, fotoDeOutroNumero, ctxComLinks]) {
      const saida = await preparar({ motivo: "ALUGUEL", valor_reais: 60000 }, ctx);
      expect(saida.erro).toBe(false);
      const grupo = bloco(saida, "grupo").itens[0]!;
      expect(grupo.texto).toBe(t("assistente.pedido.grupoSemFoto", { foto: String(ULTIMA) }));
      expect(grupo.selo).toBe("NAO_CONFIRMADO");
      expect(emTexto(saida)).not.toMatch(/(^|\D)0 contas/);
    }
  });

  it("com a cópia real, a prévia e o grupo saem da cópia e da foto publicadas com o site", async () => {
    const carga = await carregarDados(ctxProducao.fonte);
    if (!carga.ok) throw new Error(carga.erro);
    const valores = carga.dados.cache.valores;
    const ultima = Math.max(...Object.keys(valores).map(Number));
    const valor = valores[String(ultima)]!;
    const saida = await preparar({ motivo: "ALUGUEL", valor_reais: 60000 }, ctxProducao);
    expect(saida.erro).toBe(false);
    expect(bloco(saida, "previa").itens[0]!.texto).toBe(fraseDaConversao(60_000n, valor, false));
    const arquivo = await ctxProducao.fotos.ler(ultima);
    if (arquivo === null) throw new Error("premissa: a foto mais recente da cópia está publicada com o site");
    const foto = validarFoto(arquivo);
    const n = grupoDeAnonimato(foto, minimoDoNucleo(60_000n, valor, false));
    expect(textos(saida, "grupo")).toContain(t("assistente.pedido.grupo", { n, data: formatarData(foto.dataISO, "pt") }));
  });

  it("diz os passos, a validade de 24 horas, o uso único e que o contato é digitado na página", async () => {
    const saida = await preparar({ motivo: "FINANCIAMENTO", valor_reais: 85000 });
    const passos = textos(saida, "comoFazer").join(" ");
    expect(passos).toContain("no aparelho e no navegador em que você vai conferir a resposta");
    expect(passos).toContain(`“${t("pedir.criar")}”`);
    expect(passos).toContain("vale 24 horas e aceita um comprovante só");
    expect(passos).toContain("nunca dito ao assistente");
    expect(passos).toContain(t("assistente.pedido.soOLink"));
    expect(textos(saida, "linkSeguro")).toContain(t("pedir.seguro.senha"));
    expect(textos(saida, "naoMostra")).toContain(t("comprovante.naoMostra.renda"));
    for (const link of links(saida)) expect(link.href).not.toMatch(/[?&#](wa|email|ate)=/);
  });

  it("com dados fictícios, só há links para as páginas do site", async () => {
    const saida = await preparar({ motivo: "ALUGUEL", valor_reais: 60000 }, ctxFicticio);
    expect(saida.erro).toBe(false);
    for (const link of links(saida)) expect(link.href.startsWith(`${ORIGEM}/`), link.href).toBe(true);
  });

  it("não aceita conta, carteira, segredo, telefone nem e-mail", async () => {
    for (const extra of ["conta", "carteira", "segredo", "telefone", "email", "contato", "pedido"]) {
      await expect(preparar({ motivo: "ALUGUEL", valor_reais: 60000, [extra]: "x" }), extra).rejects.toThrow();
    }
  });
});

describe("o que a camada não pode usar", () => {
  it("nenhuma chamada à rede e nada que dependa do Poseidon: o assistente não cria pedido nem confere nada", () => {
    const proibidos = /\b(criarPedido|conferirPedido|conferirResposta|conferirFoto|calcularDesafio|auditarFoto|raizDaFoto|localizarNaFoto|poseidon2|criarMotor|fetch|createPublicClient|console)\b/;
    for (const arquivo of ["pedido.ts", "contexto.ts", "ferramentas.ts", "tipos.ts"]) {
      const fonte = readFileSync(join(__dirname, "../../lib/assistente", arquivo), "utf8");
      // Só o código conta: os comentários explicam justamente o que não é usado.
      const codigo = fonte.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(codigo.match(proibidos)?.[0], arquivo).toBeUndefined();
    }
  });
});

// ---------- ler_pedido_recebido ----------

/** Um pedido montado à mão, sem o código de verdade: a ferramenta não confere o código do pedido. */
function pedidoDeTeste(p: { motivo?: Motivo; reais?: bigint; snapshotId?: number; versaoValor?: number; minimo?: bigint }): Pedido {
  const motivo = p.motivo ?? "ALUGUEL";
  const reais = p.reais ?? 60_000n;
  const snapshotId = p.snapshotId ?? ULTIMA;
  const versaoValor = p.versaoValor ?? VALOR_DA_ULTIMA.versao;
  const valor = HISTORICO.find((v) => v.snapshotId === snapshotId && v.versao === versaoValor) ?? VALOR_DA_ULTIMA;
  return {
    motivo,
    valorBRL6: (reais * 1_000_000n).toString(),
    snapshotId,
    versaoValor,
    aleatorio: `0x${"00".repeat(31)}07`,
    minimo: (p.minimo ?? minimoDoNucleo(reais, valor, motivo === "INVESTIDOR_QUALIFICADO")).toString(),
    desafio: `0x${"00".repeat(30)}0b0c`,
  };
}

const linkDoProvar = (pedido: Pedido, idioma = "pt") => `${ORIGEM}/${idioma}/provar#${codificarPedidoParaLink(pedido)}`;

describe("ler_pedido_recebido", () => {
  it("lê o pedido nos formatos p1 e p2, sozinho, dentro de um link e dentro de uma frase", async () => {
    const pedido = pedidoDeTeste({});
    const p1 = codificarPedido(pedido);
    const p2 = codificarPedidoParaLink(pedido);
    const entradas = [
      p1,
      p2,
      `https://outro.exemplo/pt/provar#${p1}`,
      `https://outro.exemplo/pt/provar#${p2}`,
      `Olá! Para aluguel, preciso confirmar que você tem cotas. Abra o link:\n\nhttps://outro.exemplo/pt/provar#${p2}\n\nObrigada.`,
      `  o código é ${p1} , pode abrir`,
    ];
    for (const entrada of entradas) {
      const saida = await ler(entrada);
      expect(saida.erro, entrada).toBe(false);
      expect(textos(saida, "pedido")).toContain(
        t("provar.pediram", {
          comparacao: t("verificar.pelomenos"),
          valor: formatarReais(60_000_000_000n, "pt"),
          data: formatarData(VALOR_DA_ULTIMA.dataISO, "pt"),
          motivo: t("comprovante.motivo.ALUGUEL"),
        }),
      );
      expect(textos(saida, "pedido")).toContain(
        t("assistente.pedido.lido.minimo", {
          comparacao: t("verificar.pelomenos"),
          cotas: cotasInteirasDoPedido(BigInt(pedido.minimo), false, "pt"),
          foto: String(pedido.snapshotId),
          versao: String(pedido.versaoValor),
        }),
      );
      // O link devolvido é sempre do próprio site, com o pedido no formato que as mensagens não quebram.
      expect(links(saida).map((l) => l.href)).toContain(linkDoProvar(pedido));
    }
  });

  it("quando o mínimo bate com o preço publicado na versão do pedido, diz que bate e mostra a conversão da tela", async () => {
    for (const idioma of IDIOMAS) {
      const saida = await ler(codificarPedidoParaLink(pedidoDeTeste({})), ctxComFoto, { idioma });
      const conferencia = bloco(saida, "conferencia");
      expect(conferencia.itens[0]!.texto).toBe(tradutorDe(idioma)("assistente.pedido.lido.bate"));
      expect(itens(saida, "conferencia").map((i) => i.texto)).toContain(fraseDaConversao(60_000n, VALOR_DA_ULTIMA, false, idioma));
      expect(links(saida).map((l) => l.href)).toContain(linkDoProvar(pedidoDeTeste({}), idioma));
    }
    const saida = await ler(codificarPedidoParaLink(pedidoDeTeste({})));
    // A amarração do código do pedido é do aparelho, e a ferramenta diz isso com todas as letras.
    expect(textos(saida, "conferencia")).toContain(t("assistente.pedido.lido.aparelhoConfere"));
    expect(tudo(saida)).toContain("Esta leitura não substitui essa conferência.");
  });

  it("investidor qualificado: “mais de”, com as mesmas cotas inteiras da tela", async () => {
    const pedido = pedidoDeTeste({ motivo: "INVESTIDOR_QUALIFICADO", reais: 1_020_000n });
    const saida = await ler(codificarPedido(pedido));
    expect(saida.erro).toBe(false);
    const doPedido = textos(saida, "pedido").join(" ");
    expect(doPedido).toContain(`${t("verificar.maisDe")} ${formatarReais(1_020_000_000_000n, "pt")}`);
    expect(doPedido).toContain(`${t("verificar.maisDe")} ${cotasInteirasDoPedido(BigInt(pedido.minimo), true, "pt")} cotas`);
    expect(tudo(saida)).not.toMatch(/ou mais/);
    expect(itens(saida, "conferencia").map((i) => i.texto)).toContain(fraseDaConversao(1_020_000n, VALOR_DA_ULTIMA, true));
  });

  it("o contato de quem pediu nunca é lido nem devolvido: telefone, e-mail e validade ficam fora da resposta e do link", async () => {
    const pedido = pedidoDeTeste({});
    const p2 = codificarPedidoParaLink(pedido);
    const p1 = codificarPedido(pedido);
    const entradas = [
      `https://outro.exemplo/pt/provar#${p2}&ate=1796200000&wa=5511987654321`,
      `https://outro.exemplo/pt/provar#${p1}&ate=1796200000&wa=5511987654321`,
      `https://outro.exemplo/pt/provar#${p2}&ate=1796200000&email=fulana@exemplo.com`,
      `https://outro.exemplo/pt/provar#${p2}&email=fulana%40exemplo%2Ecom&ate=1796200000`,
      `${p2}&wa=5511987654321`,
      `abra https://outro.exemplo/pt/provar#${p2}&ate=1796200000&wa=5511987654321 e me avise`,
    ];
    for (const entrada of entradas) {
      const saida = await ler(entrada);
      expect(saida.erro, entrada).toBe(false);
      const resposta = JSON.stringify(saida) + emTexto(saida);
      for (const proibido of ["5511987654321", "987654321", "fulana", "exemplo.com", "exemplo%2Ecom", "1796200000", "outro.exemplo"]) {
        expect(resposta.includes(proibido), `${entrada}: ${proibido}`).toBe(false);
      }
      const doProvar = links(saida).filter((l) => l.href.includes("/provar"));
      expect(doProvar.map((l) => l.href)).toEqual([linkDoProvar(pedido)]);
      for (const link of links(saida)) expect(link.href).not.toMatch(/(ate|wa|email)=/);
    }
  });

  it("o texto é cortado no primeiro “&” antes de qualquer leitura: nem um pedido escrito depois dele é lido", async () => {
    const pedido = pedidoDeTeste({});
    const p2 = codificarPedidoParaLink(pedido);
    for (const entrada of [`wa=5511987654321&${p2}`, `oi & ${p2}`, `&email=fulana@exemplo.com https://outro.exemplo/pt/provar#${p2}`]) {
      const saida = await ler(entrada);
      expect(saida.erro, entrada).toBe(true);
      expect(tudo(saida)).toContain(t("comprovante.falha.PEDIDO_MALFORMADO"));
      expect(links(saida)).toHaveLength(0);
      const resposta = JSON.stringify(saida);
      for (const proibido of ["5511987654321", "fulana", "exemplo.com", "60.000"]) expect(resposta.includes(proibido), proibido).toBe(false);
    }
    // Um comprovante ou um link da /pedir escritos depois do "&" também não são reconhecidos.
    expect(tudo(await ler("a&r1.1.1.AAAA.1"))).not.toContain(t("comprovante.falha.E_UM_COMPROVANTE"));
    expect(tudo(await ler("a&b https://outro.exemplo/pt/pedir#motivo=ALUGUEL"))).not.toContain(t("assistente.pedido.lido.linkDePedir"));
  });

  it("um número escrito depois do pedido não se mistura com ele", async () => {
    const pedido = pedidoDeTeste({});
    const saida = await ler(`${codificarPedidoParaLink(pedido)} 11987654321`);
    expect(saida.erro).toBe(false);
    expect(JSON.stringify(saida)).not.toContain("11987654321");
    expect(links(saida).map((l) => l.href)).toContain(linkDoProvar(pedido));
  });

  it("mínimo adulterado: diz que NÃO bate, marca erro e não entrega o link para comprovar", async () => {
    const certo = BigInt(pedidoDeTeste({}).minimo);
    for (const minimo of [5n, certo / 2n, certo - 1n, certo + 1n, certo * 10n]) {
      const saida = await ler(codificarPedidoParaLink(pedidoDeTeste({ minimo })));
      expect(saida.erro, String(minimo)).toBe(true);
      const conferencia = bloco(saida, "conferencia").itens[0]!;
      expect(conferencia.texto).toBe(t("assistente.pedido.lido.naoBate"));
      expect(conferencia.texto).toMatch(/^NÃO bate/);
      expect(conferencia.texto).toContain("Não gere o comprovante e avise quem pediu.");
      expect(conferencia.selo).toBe("NAO_CONFIRMADO");
      expect(textos(saida, "conferencia")).toContain(
        t("assistente.pedido.lido.diferenca", { pedido: formatarUnidades(minimo, "pt"), recalculado: formatarUnidades(certo, "pt") }),
      );
      expect(links(saida).filter((l) => l.href.includes("/provar"))).toHaveLength(0);
      // O mínimo adulterado só aparece com as seis casas: arredondado, 5 unidades viram "0 cotas".
      expect(emTexto(saida)).not.toMatch(/(^|\D)0 cotas/);
      expect(tudo(saida)).toContain("pelo menos R$ 60.000 em cotas");
    }
  });

  it("versão do preço que a cópia não tem: “não foi possível conferir”, sem acusar, e o link continua", async () => {
    const semHistorico = contexto(
      fonteCom((c) => {
        delete c["historicoValor"];
      }),
      fotosDeMemoria({ [ULTIMA]: FOTO_DA_ULTIMA }),
    );
    const casos: [string, Pedido, typeof ctxComFoto][] = [
      ["versão que não existe na cópia", pedidoDeTeste({ versaoValor: VALOR_DA_ULTIMA.versao + 5 }), ctxComFoto],
      ["foto que a cópia não conhece", pedidoDeTeste({ snapshotId: ULTIMA + 3 }), ctxComFoto],
      ["versão anterior, numa cópia sem o histórico", pedidoDeTeste({ versaoValor: 1 }), semHistorico],
    ];
    for (const [nome, pedido, ctx] of casos) {
      const saida = await ler(codificarPedidoParaLink(pedido), ctx);
      expect(saida.erro, nome).toBe(false);
      const conferencia = bloco(saida, "conferencia").itens[0]!;
      expect(conferencia.texto, nome).toBe(
        t("assistente.pedido.lido.naoConferido", { versao: String(pedido.versaoValor), foto: String(pedido.snapshotId) }),
      );
      expect(conferencia.texto).toMatch(/^Não foi possível conferir aqui/);
      expect(conferencia.selo).toBe("NAO_CONFIRMADO");
      expect(tudo(saida), nome).not.toMatch(/NÃO bate/);
      expect(tudo(saida), nome).not.toContain(t("assistente.pedido.lido.bate"));
      expect(textos(saida, "conferencia")).toContain(t("assistente.pedido.lido.aparelhoConfere"));
      expect(links(saida).map((l) => l.href)).toContain(linkDoProvar(pedido));
    }
    // Numa cópia sem o histórico, o preço mais novo denuncia a correção feita depois do pedido.
    const corrigido = await ler(codificarPedidoParaLink(pedidoDeTeste({ versaoValor: 1 })), semHistorico);
    expect(textos(corrigido, "conferencia")).toContain(t("assistente.pedido.lido.corrigidoSemHistorico"));
  });

  it("preço corrigido depois do pedido: confere com o preço da versão do pedido e avisa da correção", async () => {
    expect(VALOR_DA_ULTIMA.versao).toBeGreaterThan(1);
    const versao1 = HISTORICO.find((v) => v.snapshotId === ULTIMA && v.versao === 1)!;
    expect(versao1.precoCotaUSD6).not.toBe(VALOR_DA_ULTIMA.precoCotaUSD6);
    const pedido = pedidoDeTeste({ versaoValor: 1 });
    expect(pedido.minimo).toBe(minimoDoNucleo(60_000n, versao1, false).toString());
    const saida = await ler(codificarPedidoParaLink(pedido));
    expect(saida.erro).toBe(false);
    expect(bloco(saida, "conferencia").itens[0]!.texto).toBe(t("assistente.pedido.lido.bate"));
    expect(itens(saida, "conferencia").map((i) => i.texto)).toContain(fraseDaConversao(60_000n, versao1, false));
    const aviso = itens(saida, "conferencia").find((i) => i.texto === t("comprovante.aviso.VALOR_CORRIGIDO_DEPOIS"));
    expect(aviso?.selo).toBe("INFORMADO");
    // Pedido na versão mais nova: sem aviso.
    expect(tudo(await ler(codificarPedidoParaLink(pedidoDeTeste({}))))).not.toContain(t("comprovante.aviso.VALOR_CORRIGIDO_DEPOIS"));
  });

  it("cópia fora do ar: diz o motivo e o valor, diz que não foi possível conferir e marca erro", async () => {
    const pedido = pedidoDeTeste({});
    const saida = await ler(codificarPedidoParaLink(pedido), contexto(fonteForaDoAr, fotosDeMemoria({})));
    expect(saida.erro).toBe(true);
    expect(tudo(saida)).toContain("pelo menos R$ 60.000 em cotas. Motivo: aluguel.");
    expect(bloco(saida, "conferencia").itens[0]!.texto).toBe(t("assistente.pedido.lido.naoConferidoSemCopia"));
    expect(tudo(saida)).not.toMatch(/NÃO bate/);
    expect(links(saida).map((l) => l.href)).toContain(linkDoProvar(pedido));
  });

  it("o tamanho do grupo usa a foto do pedido; sem a foto, diz que não foi possível contar", async () => {
    const pedido = pedidoDeTeste({});
    const n = grupoDeAnonimato(validarFoto(FOTO_DA_ULTIMA), BigInt(pedido.minimo));
    const saida = await ler(codificarPedidoParaLink(pedido));
    expect(textos(saida, "grupo")).toContain(t("provar.grupo", { n }));
    expect(textos(saida, "grupo")).not.toContain(t("provar.grupoPequeno"));

    const alto = pedidoDeTeste({ motivo: "EMPRESTIMO", reais: 2_000_000n });
    const poucos = grupoDeAnonimato(validarFoto(FOTO_DA_ULTIMA), BigInt(alto.minimo));
    expect(poucos).toBeLessThan(GRUPO_MINIMO_DE_ANONIMATO);
    const comAviso = await ler(codificarPedidoParaLink(alto));
    expect(textos(comAviso, "grupo")).toContain(t("provar.grupo", { n: poucos }));
    expect(textos(comAviso, "grupo")).toContain(t("provar.grupoPequeno"));

    const semFoto = await ler(codificarPedidoParaLink(pedido), contexto(fonteComLinks, fotosDeMemoria({})));
    expect(semFoto.erro).toBe(false);
    expect(bloco(semFoto, "grupo").itens[0]!.texto).toBe(t("assistente.pedido.grupoSemFoto", { foto: String(pedido.snapshotId) }));
    expect(emTexto(semFoto)).not.toMatch(/(^|\D)0 (contas|carteiras)/);
  });

  it("diz o que quem pediu vai ficar sabendo e o que não vai, e por que o link é seguro", async () => {
    const saida = await ler(codificarPedidoParaLink(pedidoDeTeste({})));
    const sabe = textos(saida, "oQueVaoSaber").join(" ");
    expect(sabe).toContain(t("assistente.explicar.comprovante.mostra"));
    expect(sabe).toContain(`${t("verificar.naoViu.saldo")}: ${t("verificar.naoViu.oculto")}`);
    expect(textos(saida, "naoMostra")).toContain(t("comprovante.naoMostra.variosPedidos"));
    expect(textos(saida, "linkSeguro")).toContain(t("pedir.seguro.golpe"));
    const abrir = textos(saida, "abrir").join(" ");
    expect(abrir).toContain(`“${t("provar.gerar")}”`);
    expect(abrir).toContain("A validade aparece na página ao abrir");
    expect(abrir).toContain(t("assistente.pedido.lido.semConta"));
  });

  it("comprovante no lugar do pedido: resposta própria, sem repetir o texto recebido", async () => {
    const marca = "QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo";
    for (const entrada of [`r1.1.1.${marca}.${marca}.${marca}.AAAA`, `https://outro.exemplo/pt/verificar#r2.1.1.123.456.789.${"A".repeat(300)}`, `r1.1.2.${marca}`]) {
      const saida = await ler(entrada);
      expect(saida.erro, entrada).toBe(false);
      expect(tudo(saida)).toContain(t("comprovante.falha.E_UM_COMPROVANTE"));
      expect(tudo(saida)).toContain(t("assistente.explicar.comoConferir.4"));
      const resposta = JSON.stringify(saida);
      expect(resposta).not.toContain(marca);
      expect(resposta).not.toContain("AAAAAAAA");
      expect(resposta).not.toContain("outro.exemplo");
      expect(saida.blocos.map((b) => b.id)).not.toContain("conferencia");
    }
  });

  it("link da /pedir (pedido ainda não criado): explica que ele só abre a página preenchida", async () => {
    const saida = await ler("https://outro.exemplo/pt/pedir#motivo=FINANCIAMENTO&valor=85000");
    expect(saida.erro).toBe(false);
    expect(tudo(saida)).toContain(t("assistente.pedido.lido.linkDePedir"));
    expect(JSON.stringify(saida)).not.toContain("outro.exemplo");
    expect(JSON.stringify(saida)).not.toContain("85000");
    expect(saida.blocos.map((b) => b.id)).not.toContain("conferencia");
  });

  it("texto ilegível ou pedido estragado: erro claro, sem repetir o texto recebido", async () => {
    const p2 = codificarPedidoParaLink(pedidoDeTeste({}));
    const entradas = [
      "bananas-azuis-voadoras",
      "https://outro.exemplo/pt/provar#conteudo-secreto",
      p2.replace(/^p2\.1\./, "p2.9."), // motivo que não existe
      p2.split(".").slice(0, 6).join("."), // cortado
      "p1.1.60000000000.2.2.bananas.azuis.123",
      "&wa=5511987654321",
    ];
    for (const entrada of entradas) {
      const saida = await ler(entrada);
      expect(saida.erro, entrada).toBe(true);
      expect(tudo(saida)).toContain(t("comprovante.falha.PEDIDO_MALFORMADO"));
      const resposta = JSON.stringify(saida);
      for (const pedaco of ["bananas", "azuis", "conteudo-secreto", "outro.exemplo", "5511987654321"]) expect(resposta).not.toContain(pedaco);
      expect(links(saida).filter((l) => l.href.includes("/provar"))).toHaveLength(0);
    }
  });

  it("não aceita conta, carteira, segredo, telefone nem e-mail, e recusa texto grande demais", async () => {
    const p2 = codificarPedidoParaLink(pedidoDeTeste({}));
    for (const extra of ["conta", "carteira", "segredo", "telefone", "email", "contato"]) {
      await expect(ler(p2, ctxComFoto, { [extra]: "x" }), extra).rejects.toThrow();
    }
    await expect(ler("")).rejects.toThrow();
    await expect(ler("x".repeat(601))).rejects.toThrow();
    await expect(executarFerramenta("ler_pedido_recebido", { pedido: 12345 }, ctxComFoto)).rejects.toThrow();
    await expect(executarFerramenta("ler_pedido_recebido", {}, ctxComFoto)).rejects.toThrow();
  });
});
