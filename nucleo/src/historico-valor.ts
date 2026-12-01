// Histórico do valor da cota (seção 6.2, campo opcional `historicoValor` do cache; decisão do Gabriel
// em 01/12 para o nível difícil: "valor diário, com histórico e correção auditável, refletido na linha
// do tempo"). Dono: C (Murilo). Roda no Node e no navegador.
//
// Lê os eventos ValorPublicado e ValorCorrigido do ValorCota, em faixas, como o lerEventos lê o
// CotaToken. É informação da gestora: na tela, selo INFORMADO. E confere o histórico com o valor
// atual de cada foto (Cache["valores"], lido no contrato no mesmo bloco): versões 1, 2, … sem buraco,
// a primeira é a publicação, e a última tem o preço e o câmbio que o contrato devolve. Histórico que
// não fecha não vira cache (o indexador recusa), como acontece com os saldos.
import { abiValorCota } from "./abis";
import {
  ErroDeLeitura,
  FAIXA_MINIMA_PADRAO,
  TAMANHO_FAIXA_PADRAO,
  dividirEmFaixas,
  pareceLimiteDeFaixa,
  type ClienteLeitura,
  type LogLido,
} from "./eventos";
import { normalizarEndereco } from "./movimentos";
import type { Cache, Endereco, EventoDeValor } from "./tipos";

const EVENTOS_DE_VALOR = abiValorCota.filter(
  (item) => item.type === "event" && (item.name === "ValorPublicado" || item.name === "ValorCorrigido"),
);

export type OpcoesDoHistorico = {
  /** Histórico já lido (de um cache anterior): o novo é juntado a ele, sem repetir. */
  anterior?: readonly EventoDeValor[];
  tamanhoFaixa?: bigint;
  faixaMinima?: bigint;
};

function argumentos(log: LogLido): Readonly<Record<string, unknown>> {
  return Array.isArray(log.args) ? {} : (log.args as Readonly<Record<string, unknown>>);
}

function inteiro(valor: unknown): bigint | null {
  if (typeof valor === "bigint") return valor;
  if (typeof valor === "number" && Number.isSafeInteger(valor)) return BigInt(valor);
  return null;
}

/**
 * Publicações e correções do valor da cota entre `deBloco` e `ateBloco` (inclusive), juntadas ao
 * `anterior`, em ordem de bloco e logIndex. Falha de leitura vira `ErroDeLeitura`, nunca lista vazia.
 * Correção cuja publicação não está no histórico é `HISTORICO_INCOMPLETO`: a data dela viria do nada.
 */
export async function lerHistoricoDeValor(
  cliente: ClienteLeitura,
  valorCota: Endereco,
  deBloco: bigint,
  ateBloco: bigint,
  opcoes: OpcoesDoHistorico = {},
): Promise<EventoDeValor[]> {
  const tamanhoFaixa = opcoes.tamanhoFaixa ?? TAMANHO_FAIXA_PADRAO;
  const faixaMinima = opcoes.faixaMinima ?? FAIXA_MINIMA_PADRAO;
  const porId = new Map<string, EventoDeValor>((opcoes.anterior ?? []).map((e) => [e.id, e]));

  async function lerFaixa(de: bigint, ate: bigint): Promise<LogLido[]> {
    try {
      return [...(await cliente.getLogs({ address: valorCota, events: EVENTOS_DE_VALOR, fromBlock: de, toBlock: ate, strict: true }))];
    } catch (causa) {
      const tamanho = ate - de + 1n;
      if (tamanho <= faixaMinima || !pareceLimiteDeFaixa(causa)) {
        throw new ErroDeLeitura(`o RPC não respondeu a leitura do valor da cota nos blocos ${de} a ${ate}`, { cause: causa });
      }
      const meio = de + tamanho / 2n - 1n;
      return [...(await lerFaixa(de, meio)), ...(await lerFaixa(meio + 1n, ate))];
    }
  }

  const horas = new Map<bigint, number>();
  async function horaDoBloco(log: LogLido, bloco: bigint): Promise<number> {
    if (log.blockTimestamp !== undefined && log.blockTimestamp !== null) return Number(log.blockTimestamp);
    const conhecida = horas.get(bloco);
    if (conhecida !== undefined) return conhecida;
    try {
      const hora = Number((await cliente.getBlock({ blockNumber: bloco })).timestamp);
      horas.set(bloco, hora);
      return hora;
    } catch (causa) {
      throw new ErroDeLeitura(`não foi possível consultar a hora do bloco ${bloco}`, { cause: causa });
    }
  }

  const correcoes: { log: LogLido; bloco: bigint }[] = [];
  const dataDaFoto = new Map<number, string>();
  for (const e of porId.values()) if (e.tipo === "PUBLICADO") dataDaFoto.set(e.snapshotId, e.dataISO);

  const malformado = (bloco: bigint) => new ErroDeLeitura(`log do valor da cota malformado no bloco ${bloco}`, { codigo: "RESPOSTA_INVALIDA" });

  if (ateBloco >= deBloco) {
    for (const [de, ate] of dividirEmFaixas(deBloco, ateBloco, tamanhoFaixa)) {
      for (const log of await lerFaixa(de, ate)) {
        if (log.removed === true || log.blockNumber === null) continue;
        if (log.blockNumber < de || log.blockNumber > ate) continue; // RPC devolveu fora do pedido
        if (log.eventName === "ValorCorrigido") {
          correcoes.push({ log, bloco: log.blockNumber });
          continue;
        }
        if (log.eventName !== "ValorPublicado") continue;
        const a = argumentos(log);
        const snapshotId = inteiro(a["snapshotId"]);
        const versao = inteiro(a["versao"]);
        const preco = inteiro(a["precoCotaUSD6"]);
        const cambio = inteiro(a["cambioBRLporUSD6"]);
        const dataISO = a["dataISO"];
        if (snapshotId === null || versao === null || preco === null || cambio === null || typeof dataISO !== "string" || log.logIndex === null || log.transactionHash === null) {
          throw malformado(log.blockNumber);
        }
        const txHash = normalizarEndereco(log.transactionHash);
        const evento: EventoDeValor = {
          id: `${txHash}:${log.logIndex}`,
          tipo: "PUBLICADO",
          snapshotId: Number(snapshotId),
          versao: Number(versao),
          dataISO,
          precoCotaUSD6: preco.toString(),
          cambioBRLporUSD6: cambio.toString(),
          motivo: null,
          bloco: Number(log.blockNumber),
          logIndex: log.logIndex,
          timestamp: await horaDoBloco(log, log.blockNumber),
          txHash,
        };
        porId.set(evento.id, evento);
        dataDaFoto.set(evento.snapshotId, dataISO);
      }
    }
  }

  // As correções depois das publicações: a data de uma correção é a da publicação daquela foto.
  for (const { log, bloco } of correcoes) {
    const a = argumentos(log);
    const snapshotId = inteiro(a["snapshotId"]);
    const versao = inteiro(a["versao"]);
    const preco = inteiro(a["novoPrecoCotaUSD6"]);
    const cambio = inteiro(a["novoCambioBRLporUSD6"]);
    const motivo = a["motivo"];
    if (snapshotId === null || versao === null || preco === null || cambio === null || typeof motivo !== "string" || log.logIndex === null || log.transactionHash === null) {
      throw malformado(bloco);
    }
    const dataISO = dataDaFoto.get(Number(snapshotId));
    if (dataISO === undefined) {
      throw new ErroDeLeitura(`a correção do valor da foto ${snapshotId} (bloco ${bloco}) não tem a publicação da foto no histórico`, {
        codigo: "HISTORICO_INCOMPLETO",
      });
    }
    const txHash = normalizarEndereco(log.transactionHash);
    const evento: EventoDeValor = {
      id: `${txHash}:${log.logIndex}`,
      tipo: "CORRIGIDO",
      snapshotId: Number(snapshotId),
      versao: Number(versao),
      dataISO,
      precoCotaUSD6: preco.toString(),
      cambioBRLporUSD6: cambio.toString(),
      motivo,
      bloco: Number(bloco),
      logIndex: log.logIndex,
      timestamp: await horaDoBloco(log, bloco),
      txHash,
    };
    porId.set(evento.id, evento);
  }

  return [...porId.values()].sort((x, y) => x.bloco - y.bloco || x.logIndex - y.logIndex);
}

/**
 * O histórico fecha com o valor atual de cada foto? Devolve a lista de problemas (vazia se fecha):
 * cada foto tem as versões 1, 2, … sem buraco, a 1 é a publicação e as outras são correções, e a
 * última tem a versão, a data, o preço e o câmbio que o contrato devolve. Foto que só um dos dois
 * conhece também é problema.
 */
export function conferirHistoricoDeValor(historico: readonly EventoDeValor[], valores: Cache["valores"]): string[] {
  const problemas: string[] = [];
  const porFoto = new Map<number, EventoDeValor[]>();
  for (const e of historico) porFoto.set(e.snapshotId, [...(porFoto.get(e.snapshotId) ?? []), e]);
  const fotos = new Set<number>([...porFoto.keys(), ...Object.keys(valores).map(Number)]);
  for (const foto of [...fotos].sort((a, b) => a - b)) {
    const atual = valores[String(foto)];
    const eventos = [...(porFoto.get(foto) ?? [])].sort((x, y) => x.versao - y.versao);
    if (!atual) {
      problemas.push(`foto ${foto}: está no histórico e não no valor atual do contrato`);
      continue;
    }
    if (eventos.length === 0) {
      problemas.push(`foto ${foto}: o contrato tem valor, e o histórico não tem nenhum evento`);
      continue;
    }
    const versoes = eventos.map((e) => e.versao);
    const esperadas = eventos.map((_, i) => i + 1);
    if (versoes.join(",") !== esperadas.join(",") || eventos[0]!.tipo !== "PUBLICADO" || eventos.slice(1).some((e) => e.tipo !== "CORRIGIDO")) {
      problemas.push(`foto ${foto}: o histórico tem as versões ${versoes.join(", ")} (esperava 1 a ${eventos.length}, a 1 publicada e as outras corrigidas)`);
      continue;
    }
    const ultimo = eventos[eventos.length - 1]!;
    if (
      ultimo.versao !== atual.versao ||
      ultimo.dataISO !== atual.dataISO ||
      ultimo.precoCotaUSD6 !== atual.precoCotaUSD6 ||
      ultimo.cambioBRLporUSD6 !== atual.cambioBRLporUSD6
    ) {
      problemas.push(
        `foto ${foto}: o histórico termina na versão ${ultimo.versao} (${ultimo.precoCotaUSD6}, ${ultimo.cambioBRLporUSD6}, ${ultimo.dataISO}), e o contrato tem a versão ${atual.versao} (${atual.precoCotaUSD6}, ${atual.cambioBRLporUSD6}, ${atual.dataISO})`,
      );
    }
  }
  return problemas;
}
