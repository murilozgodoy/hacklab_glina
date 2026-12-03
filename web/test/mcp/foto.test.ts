// Foto do dia pelo assistente: ele repete os dados do arquivo publicado com o site e entrega os
// links. Não refaz a conta da foto nem compara com o contrato: isso é da página /auditar, no aparelho.
import { describe, expect, it } from "vitest";
import { validarFoto } from "@hacklab/nucleo";
import fotoDev from "../../public/dev/foto-1.json";
import { carregarDados, fonteDeDesenvolvimento, type FonteDaCota } from "../../app/[locale]/cota/dados";
import { linkDaTransacao } from "../../app/[locale]/cota/links";
import { tradutorDe } from "../../lib/assistente/catalogo";
import { fotosPublicadas } from "../../lib/assistente/contexto";
import { executarFerramenta } from "../../lib/assistente/ferramentas";
import { emTexto } from "../../lib/assistente/render";
import { IDIOMAS } from "../../lib/assistente/tipos";
import { formatarData } from "../../lib/formatos";
import { ORIGEM, bloco, contexto, ctxFicticio, ctxProducao, fonteComLinks, fotosDeMemoria, links, textos } from "./apoio";

const t = tradutorDe("pt");
const TX = `0x${"ab".repeat(32)}`;

const fotoDoDia = (args: Record<string, unknown>, ctx = ctxProducao) => executarFerramenta("foto_do_dia", args, ctx);

function fraseDosDados(foto: { snapshotId: number; dataISO: string; bloco: number; folhas: unknown[] }, idioma: "pt" | "en" | "es" = "pt"): string {
  return tradutorDe(idioma)("assistente.foto.dados", {
    foto: String(foto.snapshotId),
    data: formatarData(foto.dataISO, idioma),
    bloco: String(foto.bloco),
    n: foto.folhas.length,
  });
}

describe("leitor das fotos publicadas com o site", () => {
  it("lê as fotos publicadas, a partir da nº 1, e só números inteiros positivos", async () => {
    const fotos = fotosPublicadas(false);
    const ids = await fotos.ids();
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).toEqual(ids.map((_, n) => n + 1));
    for (const id of ids) expect(validarFoto(await fotos.ler(id)).snapshotId).toBe(id);
    for (const id of [0, -1, 1.5, Number.NaN, ids.length + 1, 99999, 1e9]) expect(await fotos.ler(id), String(id)).toBeNull();
    // O "1.cache.json", que fica na mesma pasta, não é uma foto e nunca é devolvido como uma.
    expect(await fotos.ler("1.cache" as unknown as number)).toBeNull();
    expect(fotos.caminho(1)).toBe("/fotos/1.json");
  });

  it("com a fonte de desenvolvimento, lê os arquivos fictícios de /dev", async () => {
    const fotos = fotosPublicadas(true);
    expect(await fotos.ids()).toEqual([1]);
    expect(await fotos.ler(1)).toMatchObject({ snapshotId: fotoDev.snapshotId, dataISO: fotoDev.dataISO });
    expect(await fotos.ler(2)).toBeNull();
    expect(fotos.caminho(1)).toBe("/dev/foto-1.json");
  });
});

describe("foto_do_dia", () => {
  it("sem número, mostra a foto mais recente publicada com o site, com os dados do arquivo", async () => {
    const ids = await ctxProducao.fotos.ids();
    const ultima = Math.max(...ids);
    const arquivo = (await ctxProducao.fotos.ler(ultima)) as { txRaiz?: string };
    const foto = validarFoto(arquivo);
    const carga = await carregarDados(ctxProducao.fonte);
    if (!carga.ok) throw new Error(carga.erro);

    for (const idioma of IDIOMAS) {
      const saida = await fotoDoDia({ idioma });
      expect(saida.erro).toBe(false);
      const dados = bloco(saida, "foto").itens.find((i) => i.texto === fraseDosDados(foto, idioma));
      expect(dados, idioma).toBeDefined();
      expect(dados!.selo).toBe("INFORMADO");
      const todos = links(saida).map((l) => l.href);
      expect(todos).toContain(`${ORIGEM}/fotos/${ultima}.json`);
      expect(todos).toContain(`${ORIGEM}/${idioma}/auditar`);
      if (arquivo.txRaiz) expect(todos).toContain(linkDaTransacao(carga.dados.cache.rede.explorador, arquivo.txRaiz));
    }
    expect(textos(await fotoDoDia({}), "foto")).toContain(fraseDosDados(foto));
    expect(textos(await fotoDoDia({ foto: 1 }), "foto")).toContain(fraseDosDados(validarFoto(await ctxProducao.fotos.ler(1))));
  });

  it("a foto nº 1 da rede de teste traz o link da transação que a gravou no contrato", async () => {
    const saida = await fotoDoDia({ foto: 1 });
    expect(links(saida).map((l) => l.href)).toContain("https://sepolia.etherscan.io/tx/0x35a612ef8bd1e59973ab771af034552d3aae46f8acacc5581f12cf31f8ed8fdf");
  });

  it("o link da transação só aparece com txRaiz e com dados que não são fictícios", async () => {
    const comTx = { ...fotoDev, txRaiz: TX };
    const esperado = "https://sepolia.etherscan.io/tx/" + TX;

    const daRede = await fotoDoDia({}, contexto(fonteComLinks, fotosDeMemoria({ 1: comTx })));
    expect(links(daRede).map((l) => l.href)).toContain(esperado);

    const semTx = await fotoDoDia({}, contexto(fonteComLinks, fotosDeMemoria({ 1: fotoDev })));
    expect(semTx.erro).toBe(false);
    expect(links(semTx).some((l) => l.href.includes("etherscan"))).toBe(false);

    const txEstragada = await fotoDoDia({}, contexto(fonteComLinks, fotosDeMemoria({ 1: { ...fotoDev, txRaiz: "javascript:alert(1)" } })));
    for (const link of links(txEstragada)) expect(link.href.startsWith(`${ORIGEM}/`), link.href).toBe(true);

    const ficticia = await fotoDoDia({}, contexto(fonteDeDesenvolvimento, fotosDeMemoria({ 1: comTx })));
    expect(ficticia.erro).toBe(false);
    for (const link of links(ficticia)) expect(link.href.startsWith(`${ORIGEM}/`), link.href).toBe(true);
  });

  it("com dados fictícios, mostra a foto de desenvolvimento e só links do próprio site", async () => {
    const saida = await fotoDoDia({}, ctxFicticio);
    expect(saida.erro).toBe(false);
    expect(textos(saida, "foto")).toContain(fraseDosDados(validarFoto(fotoDev)));
    expect(textos(saida, "aviso").join(" ")).toContain("dados fictícios");
    const todos = links(saida).map((l) => l.href);
    expect(todos).toContain(`${ORIGEM}/dev/foto-1.json`);
    expect(todos).toContain(`${ORIGEM}/pt/auditar`);
    for (const href of todos) expect(href.startsWith(`${ORIGEM}/`), href).toBe(true);
  });

  it("cópia do registro fora do ar: os dados da foto continuam saindo, sem link para o explorador", async () => {
    const fora: FonteDaCota = { lerCache: () => Promise.reject(new Error("fora")), exemplos: [] };
    const saida = await fotoDoDia({}, contexto(fora, fotosDeMemoria({ 1: { ...fotoDev, txRaiz: TX } })));
    expect(saida.erro).toBe(false);
    expect(textos(saida, "foto")).toContain(fraseDosDados(validarFoto(fotoDev)));
    for (const link of links(saida)) expect(link.href.startsWith(`${ORIGEM}/`), link.href).toBe(true);
  });

  it("foto que não existe: erro claro, dizendo quais existem", async () => {
    const duas = contexto(fonteComLinks, fotosDeMemoria({ 1: fotoDev, 2: { ...fotoDev, snapshotId: 2 } }));
    const saida = await fotoDoDia({ foto: 99 }, duas);
    expect(saida.erro).toBe(true);
    expect(textos(saida)).toContain(t("assistente.foto.naoExiste", { foto: "99", lista: "1, 2" }));
    expect(saida.blocos.map((b) => b.id)).not.toContain("foto");

    const nenhuma = await fotoDoDia({}, contexto(fonteComLinks, fotosDeMemoria({})));
    expect(nenhuma.erro).toBe(true);
    expect(textos(nenhuma)).toContain(t("auditar.semFoto"));
    const nenhumaComNumero = await fotoDoDia({ foto: 1 }, contexto(fonteComLinks, fotosDeMemoria({})));
    expect(nenhumaComNumero.erro).toBe(true);
    expect(textos(nenhumaComNumero)).toContain(t("auditar.semFoto"));
  });

  it("arquivo fora do formato, ou de outra foto, é erro: nunca “0 linhas”", async () => {
    const estragadas = [{ ...fotoDev, folhas: "nada" }, { ...fotoDev, snapshotId: 7 }, { ...fotoDev, folhas: [["0x12", "1"]] }, "texto", 5];
    for (const arquivo of estragadas) {
      const saida = await fotoDoDia({ foto: 1 }, contexto(fonteComLinks, fotosDeMemoria({ 1: arquivo })));
      expect(saida.erro).toBe(true);
      expect(emTexto(saida)).toContain(t("extrato.erro.DADOS_INVALIDOS.titulo"));
      expect(emTexto(saida)).not.toMatch(/(^|\D)0 linhas/);
      expect(saida.blocos.map((b) => b.id)).not.toContain("foto");
    }
  });

  it("nunca diz que o assistente auditou ou conferiu a foto: diz que não refaz a conta e manda para a página", async () => {
    const jaFez = /\b(auditou|auditei|auditada|conferiu|conferi|conferida|verificou|audited|checked|verified|auditó|audité|revisó|comprobó|verificó)\b/i;
    for (const idioma of IDIOMAS) {
      for (const ctx of [ctxProducao, ctxFicticio]) {
        const saida = await fotoDoDia({ idioma }, ctx);
        const texto = emTexto(saida);
        expect(texto, idioma).not.toMatch(jaFez);
        expect(texto).not.toMatch(/neste aparelho|on this device|en este dispositivo/i);
        expect(textos(saida, "auditar")).toContain(tradutorDe(idioma)("assistente.foto.naoRefaz"));
        expect(textos(saida, "auditar")).toContain(tradutorDe(idioma)("explicador.auditar.texto"));
      }
    }
    const pt = textos(await fotoDoDia({}), "auditar").join(" ");
    expect(pt).toContain("O assistente não refaz a conta da foto");
    expect(pt).toContain("o seu aparelho");
    expect(pt).toContain("quatro jeitos");
  });

  it("número fora do formato e argumento desconhecido são recusados", async () => {
    for (const foto of [0, -1, 1.5, "1", null]) await expect(fotoDoDia({ foto }), String(foto)).rejects.toThrow();
    for (const extra of ["conta", "segredo", "pedido", "telefone", "email"]) await expect(fotoDoDia({ [extra]: "x" }), extra).rejects.toThrow();
  });
});
