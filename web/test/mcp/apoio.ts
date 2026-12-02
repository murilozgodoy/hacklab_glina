// Apoio dos testes do conector: contextos com os dados de desenvolvimento e utilitários de leitura.
import cacheDev from "../../public/dev/cache.json";
import { fonteDeDesenvolvimento, fonteDeProducao, type FonteDaCota } from "../../app/[locale]/cota/dados";
import type { Contexto, Item, Saida } from "../../lib/assistente/tipos";

export const ORIGEM = "https://site.exemplo";
export const HOJE = "2026-12-02";

export function contexto(fonte: FonteDaCota): Contexto {
  return { fonte, hojeISO: () => HOJE, origemDoSite: ORIGEM };
}

/** Dados de desenvolvimento como a página os usa: fictícios, sem nenhum link para o explorador. */
export const ctxFicticio = contexto(fonteDeDesenvolvimento);

/** Os mesmos dados, tratados como se fossem da rede: os links para o explorador aparecem. */
export const fonteComLinks: FonteDaCota = { lerCache: async () => structuredClone(cacheDev), exemplos: fonteDeDesenvolvimento.exemplos };
export const ctxComLinks = contexto(fonteComLinks);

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
