// De "Maria", "conta do João" ou "0x…" para a carteira. Nome de conta de exemplo vale nos três
// idiomas, com ou sem acento. Um texto com cara de segredo (64 algarismos hexadecimais) é recusado
// antes de qualquer uso: segredo nunca é parâmetro do conector.
import type { Exemplo } from "@/app/[locale]/cota/dados";
import { tradutorDe } from "./catalogo";
import { IDIOMAS } from "./tipos";

export type ContaResolvida =
  | { tipo: "OK"; carteira: string; exemplo: string | null }
  | { tipo: "VAZIA" }
  | { tipo: "PARECE_SEGREDO" }
  | { tipo: "NAO_ENCONTRADA" };

const SEGREDO = /(^|[^0-9a-fA-F])(0x)?[0-9a-fA-F]{64}($|[^0-9a-fA-F])/;

const semAcento = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Nome da conta de exemplo no idioma, ou null se o catálogo não tem aquela chave. */
export function nomeDoExemplo(chave: string, idioma: (typeof IDIOMAS)[number]): string | null {
  try {
    return tradutorDe(idioma)(`extrato.exemplo.${chave}.nome`);
  } catch {
    return null;
  }
}

export function resolverConta(digitado: string, exemplos: readonly Exemplo[]): ContaResolvida {
  const texto = digitado.trim();
  if (texto === "") return { tipo: "VAZIA" };
  if (SEGREDO.test(texto)) return { tipo: "PARECE_SEGREDO" };
  if (/^0x/i.test(texto)) {
    const exemplo = exemplos.find((e) => e.carteira.toLowerCase() === texto.toLowerCase());
    return { tipo: "OK", carteira: texto, exemplo: exemplo?.chave ?? null };
  }
  const palavras = new Set(semAcento(texto).split(/[^a-z0-9-]+/).filter(Boolean));
  const achados = exemplos.filter((e) => {
    if (palavras.has(semAcento(e.chave))) return true;
    return IDIOMAS.some((idioma) => {
      const nome = nomeDoExemplo(e.chave, idioma);
      return nome !== null && palavras.has(semAcento(nome));
    });
  });
  const unico = achados.length === 1 ? achados[0] : undefined;
  return unico ? { tipo: "OK", carteira: unico.carteira, exemplo: unico.chave } : { tipo: "NAO_ENCONTRADA" };
}
