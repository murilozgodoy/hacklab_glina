// Valor ao vivo da /cota (02/12; arquivo valorAgora.ts, o componente é ValorAoVivo.tsx): o navegador relê na rede, a cada minuto, o preço que a gestora
// publicou (contrato ValorCota: a foto mais recente e a versão atual) e o saldo da carteira.
// Função pura: a rede entra por parâmetro (LeitorDoValor), para testar sem rede. A parte com
// viem fica em valorRede.ts, baixada só depois que o extrato aparece.
import type { Endereco } from "@hacklab/nucleo";
import type { Moeda } from "@hacklab/nucleo/cambio";

export type LeitorDoValor = {
  chainId(): Promise<number>;
  ultimoSnapshot(): Promise<bigint>;
  versaoAtual(snapshotId: bigint): Promise<number>;
  valorDe(snapshotId: bigint, versao: number): Promise<readonly [string, bigint, bigint]>;
  saldoDe(carteira: Endereco): Promise<bigint>;
};

export type ValorAgora = {
  snapshotId: number;
  versao: number;
  dataISO: string;
  precoCotaUSD6: bigint;
  cambioBRLporUSD6: bigint;
  saldo: bigint;
  /** Qual RPC respondeu (0 = principal). */
  fonte: number;
};

async function lerUm(leitor: LeitorDoValor, chainId: number, carteira: Endereco, fonte: number): Promise<ValorAgora | null> {
  if ((await leitor.chainId()) !== chainId) return null;
  const snapshotId = await leitor.ultimoSnapshot();
  if (snapshotId === 0n) return null;
  const versao = await leitor.versaoAtual(snapshotId);
  if (versao === 0) return null;
  const [[dataISO, precoCotaUSD6, cambioBRLporUSD6], saldo] = await Promise.all([
    leitor.valorDe(snapshotId, versao),
    leitor.saldoDe(carteira),
  ]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataISO) || precoCotaUSD6 <= 0n || cambioBRLporUSD6 <= 0n) return null;
  return { snapshotId: Number(snapshotId), versao, dataISO, precoCotaUSD6, cambioBRLporUSD6, saldo, fonte };
}

/** Pela primeira fonte que responder certo. `null`: nenhuma respondeu; a tela continua com a cópia e avisa. */
export async function lerAgora(leitores: readonly LeitorDoValor[], chainId: number, carteira: Endereco): Promise<ValorAgora | null> {
  for (const [i, leitor] of leitores.entries()) {
    try {
      const r = await lerUm(leitor, chainId, carteira, i);
      if (r) return r;
    } catch {
      // tenta a próxima fonte
    }
  }
  return null;
}

/** A moeda que o topo do extrato mostra primeiro, pelo idioma: real, dólar ou euro. */
export function moedaPadrao(locale: string): Moeda {
  return locale === "en" ? "USD" : locale === "es" ? "EUR" : "BRL";
}
