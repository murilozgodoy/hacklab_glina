// Monta o cache do indexador (seção 6.2, public/cache.json) a partir do que foi lido da rede.
// Função pura: quem lê a rede é o scripts/indexador.ts. Roda também no navegador, para a
// página conferir sozinha o que o cache diz.
import { detectarAnomalias, type OpcoesAnomalias } from "./anomalias";
import { DECIMALS } from "./constantes";
import { normalizarEndereco, organizarEventos } from "./movimentos";
import { compararComBalanceOf, reconstruirBloqueios, reconstruirSaldos } from "./saldos";
import type { Cache, Endereco, EstadoCarteira, Evento, EventoDeValor, Papeis, TentativaRecusada } from "./tipos";

export type EntradaDoCache = {
  rede: Cache["rede"];
  contratos: Cache["contratos"];
  blocoInicial: number;
  /** Último bloco lido. Os saldos do contrato precisam ser deste mesmo bloco. */
  blocoFinal: number;
  /** Data e hora da geração, em ISO. Vem de fora para a função continuar pura. */
  geradoEm: string;
  decimals?: number;
  eventos: readonly Evento[];
  /** `balanceOf` de cada carteira no `blocoFinal`. Consulta que falhou não entra aqui como zero. */
  saldosOnChain: Readonly<Record<string, bigint>>;
  /** Cadeado registrado de cada carteira (impressão em hexadecimal). Sem cadeado: ausente ou `null`. */
  impressoes?: Readonly<Record<string, string | null>>;
  /** Impressão (minúsculas) -> aprovada pela gestora e não revogada (ADR 0028). Sem o campo, o cache sai sem `aprovada`. */
  aprovacoes?: Readonly<Record<string, boolean>>;
  valores?: Cache["valores"];
  tentativasRecusadas?: readonly TentativaRecusada[];
  /** Quem pode mexer nas cotas (papeis.ts). Sem este campo, o cache sai sem `papeis`. */
  papeis?: Papeis;
  /** Publicações e correções do valor da cota (historico-valor.ts). Sem este campo, o cache sai sem `historicoValor`. */
  historicoValor?: readonly EventoDeValor[];
  opcoesAnomalias?: OpcoesAnomalias;
};

/**
 * - `eventos`: um item por log, sem repetição, em ordem de bloco e logIndex.
 * - `carteiras`: toda carteira que aparece nos eventos, nos saldos ou nos cadeados, em minúsculas.
 * - `anomalias`: calculadas aqui, com a lista de eventos como chegou (para acusar repetição).
 *
 * Erro não vira zero: se faltar o saldo do contrato de alguma carteira, a função recusa
 * montar o cache em vez de gravar "0".
 */
export function montarCache(entrada: EntradaDoCache): Cache {
  const eventos = organizarEventos(entrada.eventos).unicos;
  const reconstruidos = reconstruirSaldos(eventos);
  const bloqueios = reconstruirBloqueios(eventos);

  const impressoes = new Map<Endereco, string | null>();
  for (const [carteira, impressao] of Object.entries(entrada.impressoes ?? {})) {
    impressoes.set(normalizarEndereco(carteira), impressao === null ? null : impressao.toLowerCase());
  }

  const saldosOnChain: Record<Endereco, bigint | null> = {};
  for (const [carteira, saldo] of Object.entries(entrada.saldosOnChain)) {
    saldosOnChain[normalizarEndereco(carteira)] = saldo;
  }
  for (const carteira of [...Object.keys(reconstruidos), ...impressoes.keys()] as Endereco[]) {
    if (saldosOnChain[carteira] === undefined) saldosOnChain[carteira] = null;
  }

  const comparados = compararComBalanceOf(reconstruidos, saldosOnChain);
  const carteiras: Record<Endereco, EstadoCarteira> = {};
  for (const [carteira, c] of Object.entries(comparados) as [Endereco, (typeof comparados)[Endereco]][]) {
    if (c.saldoOnChain === null || c.consistente === null) {
      throw new Error(
        `faltou o saldo do contrato da carteira ${carteira}: sem ele o cache não é montado (erro não vira zero)`,
      );
    }
    carteiras[carteira] = {
      saldoOnChain: c.saldoOnChain,
      saldoReconstruido: c.saldoReconstruido,
      consistente: c.consistente,
      bloqueada: bloqueios[carteira] ?? false,
      impressao: (impressoes.get(carteira) ?? null) as Endereco | null,
    };
    const impressao = impressoes.get(carteira) ?? null;
    if (entrada.aprovacoes !== undefined && impressao !== null) {
      // Impressão que não veio na leitura não vira "aprovada": fica fora da foto.
      carteiras[carteira].aprovada = entrada.aprovacoes[impressao] === true;
    }
  }

  const valores = entrada.valores ?? {};
  const tentativasRecusadas = [...(entrada.tentativasRecusadas ?? [])];
  return {
    rede: entrada.rede,
    contratos: entrada.contratos,
    blocoInicial: entrada.blocoInicial,
    blocoFinal: entrada.blocoFinal,
    geradoEm: entrada.geradoEm,
    decimals: entrada.decimals ?? DECIMALS,
    eventos,
    carteiras,
    valores,
    tentativasRecusadas,
    anomalias: detectarAnomalias(entrada.eventos, comparados, valores, tentativasRecusadas, entrada.opcoesAnomalias),
    ...(entrada.papeis ? { papeis: entrada.papeis } : {}),
    ...(entrada.historicoValor ? { historicoValor: [...entrada.historicoValor] } : {}),
  };
}
