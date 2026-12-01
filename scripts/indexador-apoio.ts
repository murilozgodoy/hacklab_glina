// Partes do indexador (scripts/indexador.ts) sem rede e sem arquivo, para poderem ser testadas.
import type { SobreALeitura } from "@hacklab/nucleo";

/** Até onde a leitura foi e por quê: o bloco final da rede, a margem fixa ou as CONFIRMACOES. */
export function comoParou(sobre: SobreALeitura, confirmacoes: number | "finalizado"): string {
  const atras = sobre.blocoAtual - sobre.blocoSeguro;
  if (confirmacoes !== "finalizado") {
    return `leu até ${confirmacoes} confirmações da ponta (CONFIRMACOES), além do bloco final; só serve em rede local`;
  }
  if (sobre.origemDoBlocoSeguro === "FINALIZADO") {
    return `parou no bloco final da rede, ${sobre.blocoSeguro}, informado pelo RPC (${atras} blocos atrás da ponta)`;
  }
  return (
    `ATENÇÃO: o RPC não informou o bloco final da rede; a leitura parou pela margem fixa, ${atras} blocos atrás da ponta (bloco ${sobre.blocoSeguro}). ` +
    "Esse bloco provavelmente já é final, mas não há confirmação da rede. Prefira um RPC que informe o bloco final (o publicnode informa) e rode de novo"
  );
}

const ENDERECO = /^0x[0-9a-fA-F]{40}$/;

/**
 * As carteiras da estrutura, do `cadastradas.json` que o setup grava: `{ aviso, chainId, cadastradas: [...] }`.
 * Também aceita uma lista simples. Só a lista conta: endereço em outro campo, ou em nome de campo, não entra.
 * Recusa arquivo de outra rede, item que não é endereço e formato desconhecido (em vez de achar uma
 * lista vazia, que faria cada transferência entre carteiras da estrutura virar "destino sem cadastro").
 */
export function cadastradasDoArquivo(dados: unknown, chainId: number): string[] {
  let lista: unknown;
  if (Array.isArray(dados)) {
    lista = dados;
  } else if (typeof dados === "object" && dados !== null && Array.isArray((dados as { cadastradas?: unknown }).cadastradas)) {
    const daRede = (dados as { chainId?: unknown }).chainId;
    if (daRede !== undefined && daRede !== chainId) {
      throw new Error(`a lista de cadastradas é da rede ${String(daRede)}, e o indexador está lendo a rede ${chainId}`);
    }
    lista = (dados as { cadastradas: unknown[] }).cadastradas;
  } else {
    throw new Error('formato desconhecido: esperava { "cadastradas": [endereços] }, como o setup grava, ou uma lista de endereços');
  }
  const achados = new Set<string>();
  (lista as unknown[]).forEach((item, i) => {
    if (typeof item !== "string" || !ENDERECO.test(item)) {
      throw new Error(`item ${i + 1} da lista de cadastradas não é um endereço: ${JSON.stringify(item)}`);
    }
    achados.add(item.toLowerCase());
  });
  return [...achados].sort();
}
