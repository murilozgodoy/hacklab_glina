// Apoio dos testes do conector: contextos com os dados de desenvolvimento e utilitários de leitura.
import cacheDev from "../../public/dev/cache.json";
import { fonteDeDesenvolvimento, fonteDeProducao, type FonteDaCota } from "../../app/[locale]/cota/dados";
import { fotosPublicadas } from "../../lib/assistente/contexto";
import type { Contexto, Item, LeitorDeFotos, Saida } from "../../lib/assistente/tipos";

export const ORIGEM = "https://site.exemplo";
export const HOJE = "2026-12-02";

/** As fotos de desenvolvimento (web/public/dev/foto-<n>.json), como a fonte fictícia as lê. */
export const fotosDeDesenvolvimento = fotosPublicadas(true);

/** Fotos dadas pelo próprio teste: número da foto -> conteúdo do arquivo. */
export function fotosDeMemoria(arquivos: Record<number, unknown>): LeitorDeFotos {
  return {
    ids: async () =>
      Object.keys(arquivos)
        .map(Number)
        .sort((a, b) => a - b),
    ler: async (id) => arquivos[id] ?? null,
    caminho: (id) => `/fotos/${id}.json`,
  };
}

/** Sem `fotos`, valem as fotos publicadas com o site para aquela fonte (as de desenvolvimento, se ela é fictícia). */
export function contexto(fonte: FonteDaCota, fotos: LeitorDeFotos = fotosPublicadas(fonte.ficticia === true)): Contexto {
  return { fonte, fotos, hojeISO: () => HOJE, origemDoSite: ORIGEM };
}

/** Dados de desenvolvimento como a página os usa: fictícios, sem nenhum link para o explorador. */
export const ctxFicticio = contexto(fonteDeDesenvolvimento);

/** Os mesmos dados, tratados como se fossem da rede: os links para o explorador aparecem. */
export const fonteComLinks: FonteDaCota = { lerCache: async () => structuredClone(cacheDev), exemplos: fonteDeDesenvolvimento.exemplos };
export const ctxComLinks = contexto(fonteComLinks, fotosDeDesenvolvimento);

/** A cópia real da rede de teste que está no repositório. */
export const ctxProducao = contexto(fonteDeProducao);

export function itens(saida: Saida, idDoBloco?: string): Item[] {
  const achatar = (lista: Item[]): Item[] => lista.flatMap((i) => [i, ...achatar(i.sub ?? [])]);
  return saida.blocos.filter((b) => idDoBloco === undefined || b.id === idDoBloco).flatMap((b) => achatar(b.itens));
}

export function bloco(saida: Saida, id: string) {
  const achado = saida.blocos.find((b) => b.id === id);
  if (!achado) throw new Error(`bloco "${id}" não veio; vieram: ${saida.blocos.map((b) => b.id).join(", ")}`);
  return achado;
}

export const textos = (saida: Saida, id?: string) => itens(saida, id).map((i) => i.texto);
export const links = (saida: Saida, id?: string) => itens(saida, id).flatMap((i) => i.links ?? []);
