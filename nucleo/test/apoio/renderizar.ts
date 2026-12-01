// Monta a frase em português a partir da chave e dos parâmetros, só para os testes.
// Usa o MESMO formatador do site: o `createTranslator` do use-intl, que é o motor do next-intl.
// Assim o teste falha se o catálogo proposto se comportar diferente na tela.
import { createTranslator } from "use-intl/core";
import { paramsParaTela } from "../../src/tradutor";
import catalogo from "./pt-eventos.json";

export function textoDaChave(chave: string): string {
  let no: unknown = catalogo;
  for (const parte of chave.split(".")) {
    if (typeof no !== "object" || no === null || !(parte in no)) {
      throw new Error(`chave sem texto no catálogo: ${chave}`);
    }
    no = (no as Record<string, unknown>)[parte];
  }
  if (typeof no !== "string") throw new Error(`chave sem texto no catálogo: ${chave}`);
  return no;
}

export function todasAsChaves(no: unknown = catalogo, prefixo = ""): string[] {
  if (typeof no === "string") return [prefixo];
  return Object.entries(no as Record<string, unknown>).flatMap(([nome, filho]) =>
    todasAsChaves(filho, prefixo ? `${prefixo}.${nome}` : nome),
  );
}

/** Erro do formatador (chave ausente, parâmetro faltando) vira falha do teste, não texto de reserva. */
export function frasePt(frase: { chave: string; params: Record<string, string> }, idioma = "pt-BR"): string {
  const t = createTranslator({
    locale: idioma,
    messages: catalogo as Record<string, unknown>,
    onError: (erro) => {
      throw erro;
    },
  }) as unknown as (chave: string, valores: Record<string, string | number>) => string;
  return t(frase.chave, paramsParaTela(frase.params, idioma));
}
