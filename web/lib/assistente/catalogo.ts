// Os mesmos catálogos das telas (i18n/request.ts), juntados do mesmo jeito, para o conector
// escrever exatamente as frases que a página mostra. Chave que falta é erro: nunca texto inventado.
import { createTranslator } from "next-intl";
import { mesclar, type Mensagens } from "@/i18n/mesclar";
import ptSite from "@/messages/pt.json";
import ptCota from "@/messages/cota/pt.json";
import ptExplicador from "@/messages/explicador/pt.json";
import ptAssistente from "@/messages/assistente/pt.json";
import enSite from "@/messages/en.json";
import enCota from "@/messages/cota/en.json";
import enExplicador from "@/messages/explicador/en.json";
import enAssistente from "@/messages/assistente/en.json";
import esSite from "@/messages/es.json";
import esCota from "@/messages/cota/es.json";
import esExplicador from "@/messages/explicador/es.json";
import esAssistente from "@/messages/assistente/es.json";
import { IDIOMAS, type Idioma, type Tradutor } from "./tipos";

const juntar = (...partes: unknown[]): Mensagens => partes.reduce<Mensagens>((soma, parte) => mesclar(soma, parte as Mensagens), {});

const PT = juntar(ptSite, ptCota, ptExplicador, ptAssistente);
const MENSAGENS: Record<Idioma, Mensagens> = {
  pt: PT,
  // en e es caem no português quando falta a chave, como nas telas (seção 4.9).
  en: mesclar(PT, juntar(enSite, enCota, enExplicador, enAssistente)),
  es: mesclar(PT, juntar(esSite, esCota, esExplicador, esAssistente)),
};

const TRADUTORES = new Map<Idioma, Tradutor>();

export function ehIdioma(x: unknown): x is Idioma {
  return typeof x === "string" && (IDIOMAS as readonly string[]).includes(x);
}

export function mensagensDe(idioma: Idioma): Mensagens {
  return MENSAGENS[idioma];
}

/** Tradutor sem namespace: as chaves são absolutas ("evento.emissao.recebida"), como o núcleo devolve. */
export function tradutorDe(idioma: Idioma): Tradutor {
  let t = TRADUTORES.get(idioma);
  if (t === undefined) {
    t = createTranslator({
      locale: idioma,
      messages: MENSAGENS[idioma],
      onError: (erro) => {
        throw erro;
      },
    }) as unknown as Tradutor;
    TRADUTORES.set(idioma, t);
  }
  return t;
}
