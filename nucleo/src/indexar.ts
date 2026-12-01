// Indexador: lê a rede e devolve o cache da seção 6.2 (ADR 0015 e ADR 0026).
// É a mesma função para o script (scripts/indexador.ts, que grava o cache.json) e para a
// página conferir sozinha. Roda no navegador: nada de APIs do Node aqui.
//
// Lê o CotaToken (eventos e saldos), o Cadeados (o cadeado de cada carteira) e o ValorCota (preço
// e câmbio de cada foto), tudo no mesmo bloco. As tentativas recusadas entram por parâmetro:
// não deixam evento, e quem as grava é o script de setup.
import { abiCotaToken } from "./abis";
import type { OpcoesAnomalias } from "./anomalias";
import { montarCache } from "./cache";
import { lerImpressoes } from "./cadeados-rede";
import { ErroDeLeitura, juntarEventos, lerEventos, type ClienteLeitura, type OpcoesLeitura } from "./eventos";
import { normalizarEndereco } from "./movimentos";
import { aplicarPapeis } from "./papeis";
import { reconstruirSaldos } from "./saldos";
import { lerValores } from "./valores-rede";
import type { Cache, Endereco, TentativaRecusada } from "./tipos";

const ABI_SALDO = abiCotaToken; // de abis.ts: gerado dos contratos compilados e conferido contra eles

/** O pedaço do cliente público do viem que a leitura de saldos usa. */
export type LeitorDeSaldo = {
  readContract(chamada: {
    address: Endereco;
    abi: readonly unknown[];
    functionName: string;
    args?: readonly unknown[];
    blockNumber?: bigint;
  }): Promise<unknown>;
};

/**
 * `balanceOf` de cada carteira NUM BLOCO CERTO: o mesmo em que a leitura dos eventos parou.
 * Comparar o histórico até o bloco N com o saldo de outro bloco acusaria divergência falsa.
 * Consulta que falha devolve `null` para aquela carteira (não é zero).
 */
export async function lerSaldosNoContrato(
  leitor: LeitorDeSaldo,
  cotaToken: Endereco,
  carteiras: readonly string[],
  bloco: bigint,
  opcoes: { emParalelo?: number } = {},
): Promise<Record<Endereco, bigint | null>> {
  const unicas = [...new Set(carteiras.map(normalizarEndereco))].sort();
  const saldos: Record<Endereco, bigint | null> = {};
  const lote = Math.max(1, opcoes.emParalelo ?? 4); // poucas chamadas por vez: RPC público limita rajadas
  for (let i = 0; i < unicas.length; i += lote) {
    await Promise.all(
      unicas.slice(i, i + lote).map(async (carteira) => {
        try {
          const saldo = await leitor.readContract({
            address: cotaToken,
            abi: ABI_SALDO,
            functionName: "balanceOf",
            args: [carteira],
            blockNumber: bloco,
          });
          saldos[carteira] = typeof saldo === "bigint" && saldo >= 0n ? saldo : null;
        } catch {
          saldos[carteira] = null;
        }
      }),
    );
  }
  return saldos;
}

export type ClienteDoIndexador = ClienteLeitura &
  LeitorDeSaldo & {
    getChainId: () => Promise<number>;
    getCode: (pedido: { address: Endereco }) => Promise<string | undefined>;
  };

export type EntradaDoIndexador = {
  cliente: ClienteDoIndexador;
  rede: Cache["rede"];
  contratos: Cache["contratos"];
  /** Bloco de publicação do contrato: a leitura começa nele. */
  blocoInicial: number;
  /** Data e hora da geração, em ISO. */
  geradoEm: string;
  /** Cache anterior: a leitura continua do bloco seguinte ao `blocoFinal` dele, sem duplicar. */
  anterior?: Cache;
  /**
   * Cadeado de cada carteira. Sem este campo, o indexador lê `impressaoDe` no contrato Cadeados,
   * no mesmo bloco dos saldos. Passar `{}` pula essa leitura (rede sem o contrato Cadeados).
   */
  impressoes?: Readonly<Record<string, string | null>>;
  /**
   * Preço e câmbio de cada foto. Sem este campo, o indexador lê o contrato ValorCota, no mesmo
   * bloco dos saldos. Passar `{}` pula essa leitura (rede sem o contrato ValorCota).
   */
  valores?: Cache["valores"];
  tentativasRecusadas?: readonly TentativaRecusada[];
  opcoesLeitura?: OpcoesLeitura;
  opcoesAnomalias?: OpcoesAnomalias;
};

/**
 * Lê os eventos confirmados, lê o saldo de cada carteira no mesmo bloco e monta o cache.
 * Qualquer falha de consulta vira `ErroDeLeitura` (com `codigo`): o cache nunca é montado com
 * dado faltando, e rede errada não passa por "sem eventos".
 */
export async function indexar(e: EntradaDoIndexador): Promise<Cache> {
  let chainId: number;
  try {
    chainId = await e.cliente.getChainId();
  } catch (causa) {
    throw new ErroDeLeitura("não foi possível consultar a rede", { cause: causa });
  }
  if (chainId !== e.rede.chainId) {
    throw new ErroDeLeitura(`o RPC está na rede ${chainId}, e o esperado é ${e.rede.chainId}`, { codigo: "REDE_ERRADA" });
  }

  // Endereço sem contrato responde "nenhum evento" sem erro: confere antes.
  let codigo: string | undefined;
  try {
    codigo = await e.cliente.getCode({ address: e.contratos.cotaToken });
  } catch (causa) {
    throw new ErroDeLeitura("não foi possível consultar o contrato", { cause: causa });
  }
  if (codigo === undefined || codigo === "0x") {
    throw new ErroDeLeitura(`não há contrato no endereço ${e.contratos.cotaToken} nesta rede`, { codigo: "SEM_CONTRATO" });
  }

  const jaLido = e.anterior?.blocoFinal ?? e.blocoInicial - 1;
  const leitura = await lerEventos(e.cliente, e.contratos, BigInt(jaLido + 1), undefined, e.opcoesLeitura);
  const eventos = juntarEventos(e.anterior?.eventos ?? [], leitura.eventos);
  const blocoFinal = Math.max(jaLido, leitura.ateBloco);

  const comHistorico = Object.keys(reconstruirSaldos(eventos));
  // Carteira com cadeado e sem nenhum evento tem saldo zero e não entra em foto: basta ler quem tem histórico.
  const impressoes =
    e.impressoes ?? (blocoFinal < 0 ? {} : await lerImpressoes(e.cliente, e.contratos.cadeados, comHistorico, BigInt(blocoFinal)));
  const valores = e.valores ?? (blocoFinal < 0 ? {} : await lerValores(e.cliente, e.contratos.valorCota, BigInt(blocoFinal)));
  const carteiras = [...new Set([...comHistorico, ...Object.keys(impressoes).map(normalizarEndereco)])];
  const lidos = blocoFinal < 0 ? {} : await lerSaldosNoContrato(e.cliente, e.contratos.cotaToken, carteiras, BigInt(blocoFinal));
  const saldosOnChain: Record<string, bigint> = {};
  const semResposta: string[] = [];
  for (const [carteira, saldo] of Object.entries(lidos)) {
    if (saldo === null) semResposta.push(carteira);
    else saldosOnChain[carteira] = saldo;
  }
  if (semResposta.length > 0) {
    throw new ErroDeLeitura(
      `não foi possível ler o saldo de ${semResposta.length} de ${carteiras.length} carteiras no bloco ${blocoFinal}`,
    );
  }

  return montarCache({
    rede: e.rede,
    contratos: e.contratos,
    blocoInicial: e.blocoInicial,
    blocoFinal,
    geradoEm: e.geradoEm,
    eventos,
    saldosOnChain,
    impressoes,
    valores,
    // Quem pode mexer nas cotas: o estado do cache anterior mais os papéis concedidos e revogados desde então.
    papeis: aplicarPapeis(e.anterior?.papeis, leitura.eventosDePapel),
    ...(e.tentativasRecusadas ? { tentativasRecusadas: e.tentativasRecusadas } : {}),
    ...(e.opcoesAnomalias ? { opcoesAnomalias: e.opcoesAnomalias } : {}),
  });
}
