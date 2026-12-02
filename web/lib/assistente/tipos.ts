// Tipos da camada do conector para assistentes. A rota MCP, a página "experimente" e os testes
// usam a mesma camada: dados -> blocos (frase, selo, link) -> texto.
import type { Selo } from "@hacklab/nucleo";
import type { FonteDaCota } from "@/app/[locale]/cota/dados";

export const IDIOMAS = ["pt", "en", "es"] as const;
export type Idioma = (typeof IDIOMAS)[number];

export type Tradutor = (chave: string, valores?: Record<string, string | number>) => string;

export type Link = { rotulo: string; href: string };

export type Item = {
  texto: string;
  /** O selo do fato (seção 4.1) e o texto dele no idioma, já pronto ("Selo: Comprovado pela blockchain"). */
  selo?: Selo;
  seloTexto?: string;
  links?: Link[];
  sub?: Item[];
  /** Linha copiada do registro público como ele é (nomes de campo e valores em unidades mínimas). */
  bruto?: boolean;
};

export type Bloco = { id: string; titulo?: string; itens: Item[] };

/** O que uma ferramenta devolve. `erro`: a pergunta não pôde ser respondida (nunca vira zero). */
export type Saida = { erro: boolean; blocos: Bloco[] };

/** Tudo o que vem de fora entra por aqui, para os testes usarem os dados de desenvolvimento. */
export type Contexto = {
  fonte: FonteDaCota;
  /** Hoje em Brasília, AAAA-MM-DD. */
  hojeISO: () => string;
  /** Endereço do site, sem barra no fim ("https://…"), para os links das páginas. */
  origemDoSite: string;
};
