// De onde o conector lê em produção: a mesma fonte da tela /cota (a cópia do registro público
// que já está publicada com o site) e as fotos do dia que saem junto com as páginas.
// Nas fases de leitura não há chamada à rede.
import { escolherFonte } from "@/app/[locale]/cota/dados";
import { hojeEmBrasilia } from "@/app/[locale]/cota/formatar";
import type { Contexto, LeitorDeFotos } from "./tipos";

/** Limite da busca pelas fotos: uma por dia, numeradas a partir de 1 (seção 5.2 do CLAUDE.md). */
const MAX_FOTOS = 400;

/**
 * Uma foto publicada com o site, empacotada no build como o cache.json da /cota (import dinâmico
 * de JSON, o mesmo jeito de i18n/request.ts com os catálogos). O número é conferido antes de
 * virar nome de arquivo: só inteiro de 1 a MAX_FOTOS. Arquivo que não existe é `null`.
 *
 * Com a fonte de desenvolvimento, os arquivos são os FICTÍCIOS de web/public/dev (foto-<n>.json),
 * os mesmos que as telas /provar e /verificar usam em desenvolvimento (web/lib/dados.ts).
 */
async function lerArquivoDaFoto(id: number, ficticia: boolean): Promise<unknown | null> {
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || id > MAX_FOTOS) return null;
  try {
    const modulo = (ficticia ? await import(`../../public/dev/foto-${id}.json`) : await import(`../../public/fotos/${id}.json`)) as {
      default?: unknown;
    };
    return modulo.default ?? null;
  } catch {
    return null;
  }
}

/**
 * As fotos que saíram com o site. Para saber quais existem sem listar pasta, tenta a nº 1, a nº 2…
 * e para na primeira que falta: no contrato as fotos são sequenciais a partir de 1 (ADR 0023), e o
 * snapshot grava um arquivo por foto. Não depende da cópia do registro estar legível.
 */
export function fotosPublicadas(ficticia: boolean): LeitorDeFotos {
  const ler = (id: number) => lerArquivoDaFoto(id, ficticia);
  return {
    ler,
    ids: async () => {
      const ids: number[] = [];
      for (let id = 1; id <= MAX_FOTOS; id++) {
        if ((await ler(id)) === null) break;
        ids.push(id);
      }
      return ids;
    },
    caminho: (id) => (ficticia ? `/dev/foto-${id}.json` : `/fotos/${id}.json`),
  };
}

export function contextoDoPedido(pedido: Request): Contexto {
  const fonte = escolherFonte({ NODE_ENV: process.env.NODE_ENV, NEXT_PUBLIC_DADOS_DEV: process.env.NEXT_PUBLIC_DADOS_DEV });
  return {
    fonte,
    fotos: fotosPublicadas(fonte.ficticia === true),
    hojeISO: () => hojeEmBrasilia(),
    origemDoSite: new URL(pedido.url).origin,
  };
}
