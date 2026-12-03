// A parte do valor ao vivo que fala com a rede (viem). Carregada sob demanda pelo ValorAoVivo.
import { createPublicClient, http, type PublicClient } from "viem";
import type { Endereco } from "@hacklab/nucleo";
import { abiCotaToken, abiValorCota } from "@hacklab/nucleo/abis";
import { lerAgora, type LeitorDoValor, type ValorAgora } from "./valorAgora";

function leitorDe(cliente: PublicClient, valorCota: Endereco, cotaToken: Endereco): LeitorDoValor {
  return {
    chainId: () => cliente.getChainId(),
    ultimoSnapshot: async () => (await cliente.readContract({ address: valorCota, abi: abiValorCota, functionName: "ultimoSnapshot" })) as bigint,
    versaoAtual: async (id) =>
      Number(await cliente.readContract({ address: valorCota, abi: abiValorCota, functionName: "versaoAtual", args: [id] })),
    valorDe: async (id, versao) =>
      (await cliente.readContract({ address: valorCota, abi: abiValorCota, functionName: "valorDe", args: [id, versao] })) as readonly [
        string,
        bigint,
        bigint,
      ],
    saldoDe: async (carteira) =>
      (await cliente.readContract({ address: cotaToken, abi: abiCotaToken, functionName: "balanceOf", args: [carteira] })) as bigint,
  };
}

export type PedidoDoValor = { rpcs: string[]; chainId: number; valorCota: Endereco; cotaToken: Endereco; carteira: Endereco };

export function lerValorNaRede(p: PedidoDoValor): Promise<ValorAgora | null> {
  // Sem `credentials`: o publicnode responde CORS com "*", e cookies fariam o navegador recusar.
  const leitores = p.rpcs.map((url) =>
    leitorDe(createPublicClient({ transport: http(url, { retryCount: 1, timeout: 10_000 }) }), p.valorCota, p.cotaToken),
  );
  return lerAgora(leitores, p.chainId, p.carteira);
}
