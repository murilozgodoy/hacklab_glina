// Saldo reconstruído pelos eventos e comparação com o saldo lido do contrato (seção 5.2).
// Funções puras. Tudo em BigInt, em unidades mínimas (1 cota = 1000000 com decimals 6).
import { montarMovimentos, normalizarEndereco } from "./movimentos";
import type { Endereco, Evento } from "./tipos";

/**
 * Soma o histórico de cada carteira. Só o log Transfer mexe no saldo, então emissão e
 * resgate (dois logs cada) contam uma vez, e evento repetido não conta de novo.
 *
 * Carteira que não aparece no resultado não tem nenhum evento. Isso é diferente de saldo
 * zero (`0n`), que é de quem tem histórico e ficou sem cotas.
 * Transfer de valor zero é ignorado: qualquer pessoa consegue gravar um na carteira dos outros.
 */
export function reconstruirSaldos(eventos: readonly Evento[]): Record<Endereco, bigint> {
  const saldos: Record<Endereco, bigint> = {};
  const somar = (carteira: Endereco | null, valor: bigint) => {
    if (carteira !== null) saldos[carteira] = (saldos[carteira] ?? 0n) + valor;
  };
  for (const m of montarMovimentos(eventos)) {
    if (m.transfer === null) {
      somar(m.para ?? m.de, 0n); // a carteira tem histórico, mas as cotas não se moveram
      continue;
    }
    if (m.quantidade === 0n) continue;
    somar(m.de, -m.quantidade);
    somar(m.para, m.quantidade);
  }
  return saldos;
}

/** Situação de bloqueio de cada carteira que já foi bloqueada ou desbloqueada: vale o último evento. */
export function reconstruirBloqueios(eventos: readonly Evento[]): Record<Endereco, boolean> {
  const bloqueadas: Record<Endereco, boolean> = {};
  for (const m of montarMovimentos(eventos)) {
    if (m.para === null) continue;
    if (m.tipo === "BLOQUEIO") bloqueadas[m.para] = true;
    if (m.tipo === "DESBLOQUEIO") bloqueadas[m.para] = false;
  }
  return bloqueadas;
}

export type SaldoComparado = {
  /** `null`: a consulta ao contrato falhou. Não é zero. */
  saldoOnChain: string | null;
  saldoReconstruido: string;
  /** `null`: sem o saldo on-chain não dá para dizer se bate. */
  consistente: boolean | null;
};

/**
 * Compara o saldo reconstruído com o `balanceOf` de cada carteira.
 * `saldosOnChain[carteira] = null` quer dizer que a consulta falhou.
 * A leitura do `balanceOf` na rede fica em outra função (indexador); esta é a parte pura.
 */
export function compararComBalanceOf(
  reconstruidos: Readonly<Record<string, bigint>>,
  saldosOnChain: Readonly<Record<string, bigint | null>>,
): Record<Endereco, SaldoComparado> {
  const historico = new Map<Endereco, bigint>();
  for (const [carteira, saldo] of Object.entries(reconstruidos)) historico.set(normalizarEndereco(carteira), saldo);
  const naRede = new Map<Endereco, bigint | null>();
  for (const [carteira, saldo] of Object.entries(saldosOnChain)) naRede.set(normalizarEndereco(carteira), saldo);

  const resultado: Record<Endereco, SaldoComparado> = {};
  for (const carteira of [...new Set([...historico.keys(), ...naRede.keys()])].sort()) {
    const reconstruido = historico.get(carteira) ?? 0n;
    const onChain = naRede.get(carteira) ?? null;
    resultado[carteira] = {
      saldoOnChain: onChain === null ? null : onChain.toString(),
      saldoReconstruido: reconstruido.toString(),
      consistente: onChain === null ? null : onChain === reconstruido,
    };
  }
  return resultado;
}
