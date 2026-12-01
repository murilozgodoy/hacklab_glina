// A parte da conferência ao vivo que fala com a rede (viem). Carregada sob demanda pelo
// ConferenciaAoVivo, depois que o extrato já apareceu: não pesa na abertura da página.
import { createPublicClient, http, type PublicClient } from "viem";
import type { Endereco, Evento } from "@hacklab/nucleo";
import { abiCotaToken } from "@hacklab/nucleo/abis";
import { lerEventos } from "@hacklab/nucleo/eventos";
import { conferirAoVivo, frasesDepoisDaCopia, type Conferencia, type Copia, type FraseNova, type LeitorDaRede } from "./aoVivo";

function leitorDe(cliente: PublicClient, cotaToken: Endereco): LeitorDaRede {
  return {
    chainId: () => cliente.getChainId(),
    blocoAtual: () => cliente.getBlockNumber(),
    lerCarteira: async (carteira, bloco) => {
      const [saldo, bloqueada] = await Promise.all([
        cliente.readContract({ address: cotaToken, abi: abiCotaToken, functionName: "balanceOf", args: [carteira], blockNumber: bloco }),
        cliente.readContract({ address: cotaToken, abi: abiCotaToken, functionName: "bloqueada", args: [carteira], blockNumber: bloco }),
      ]);
      return { saldo: saldo as bigint, bloqueada: bloqueada as boolean };
    },
  };
}

export type PedidoDeConferencia = {
  rpcs: string[];
  chainIdEsperado: number;
  carteira: Endereco;
  cotaToken: Endereco;
  explorador: string;
  decimals: number;
  copia: Copia;
  daCopia: Evento[];
};

export function conferirNaRede(p: PedidoDeConferencia): Promise<Conferencia<FraseNova[]>> {
  // Sem `credentials`: o publicnode responde CORS com "*", e cookies fariam o navegador recusar.
  const clientes = p.rpcs.map((url) => createPublicClient({ transport: http(url, { retryCount: 1, timeout: 12_000 }) }));
  return conferirAoVivo<FraseNova[]>({
    principal: leitorDe(clientes[0]!, p.cotaToken),
    ...(clientes[1] ? { reserva: leitorDe(clientes[1], p.cotaToken) } : {}),
    chainIdEsperado: p.chainIdEsperado,
    carteira: p.carteira,
    copia: p.copia,
    // Na fonte que respondeu e até o mesmo bloco do saldo: as frases batem com o saldo mostrado.
    lerNovidades: async ({ deBloco, ateBloco, fonte }) => {
      const leitura = await lerEventos(clientes[fonte]!, { cotaToken: p.cotaToken }, BigInt(deBloco), BigInt(ateBloco), {
        confirmacoes: 0,
      });
      return frasesDepoisDaCopia({
        daCopia: p.daCopia,
        novos: leitura.eventos,
        blocoFinalDaCopia: p.copia.blocoFinal,
        blocoSeguro: leitura.blocoSeguro,
        carteira: p.carteira,
        explorador: p.explorador,
        decimals: p.decimals,
      });
    },
  });
}
