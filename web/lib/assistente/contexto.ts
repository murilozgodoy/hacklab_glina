// De onde o conector lê em produção: a mesma fonte da tela /cota (a cópia do registro público
// que já está publicada com o site). Nas fases de leitura não há chamada à rede.
import { escolherFonte } from "@/app/[locale]/cota/dados";
import { hojeEmBrasilia } from "@/app/[locale]/cota/formatar";
import type { Contexto } from "./tipos";

export function contextoDoPedido(pedido: Request): Contexto {
  return {
    fonte: escolherFonte({ NODE_ENV: process.env.NODE_ENV, NEXT_PUBLIC_DADOS_DEV: process.env.NEXT_PUBLIC_DADOS_DEV }),
    hojeISO: () => hojeEmBrasilia(),
    origemDoSite: new URL(pedido.url).origin,
  };
}
