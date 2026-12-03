// Indexador: lê a rede e devolve o cache da seção 6.2 (ADR 0015 e ADR 0026).
// É a mesma função para o script (scripts/indexador.ts, que grava o cache.json) e para a
// página conferir sozinha. Roda no navegador: nada de APIs do Node aqui.
//
// Lê o CotaToken (eventos e saldos), o Cadeados (o cadeado de cada carteira) e o ValorCota (preço
// e câmbio de cada foto), tudo no mesmo bloco. As tentativas recusadas entram por parâmetro:
// não deixam evento, e quem as grava é o script de setup.
import { abiCadeados, abiCotaToken, abiValorCota } from "./abis";
import type { OpcoesAnomalias } from "./anomalias";
import { montarCache } from "./cache";
import { lerAprovacoes } from "./aprovacao-rede";
import { lerImpressoes } from "./cadeados-rede";
import { ErroDeLeitura, juntarEventos, lerEventos, type ClienteLeitura, type LeituraDeEventos, type OpcoesLeitura } from "./eventos";
import { normalizarEndereco } from "./movimentos";
import { PAPEL, aplicarPapeis } from "./papeis";
import { reconstruirBloqueios, reconstruirSaldos } from "./saldos";
import { unidadesParaCotas } from "./tradutor";
import { conferirHistoricoDeValor, lerHistoricoDeValor } from "./historico-valor";
import { lerValores } from "./valores-rede";
import type { Cache, Endereco, EventoDeValor, Papeis, TentativaRecusada } from "./tipos";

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

/**
 * A chamada chegou ao contrato e ele recusou (ou não tem a função)? É diferente de o RPC não
 * responder: aqui o endereço está errado, e trocar de RPC não adianta. Olha o nome do erro do
 * viem em toda a cadeia de causas, para não depender da classe (o núcleo roda com qualquer cliente).
 */
export function recusadaPeloContrato(erro: unknown): boolean {
  let atual: unknown = erro;
  for (let i = 0; i < 8 && typeof atual === "object" && atual !== null; i++) {
    const nome = (atual as { name?: unknown }).name;
    if (nome === "ContractFunctionRevertedError" || nome === "ContractFunctionZeroDataError" || nome === "AbiDecodingZeroDataError") {
      return true;
    }
    atual = (atual as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Faz uma consulta que só o contrato esperado sabe responder. Os três contratos têm código e
 * dois deles têm `ultimoSnapshot`: conferir só "há contrato no endereço" deixava passar um
 * endereço trocado, que virava um cache vazio sem erro.
 */
async function consultarComoContrato(
  leitor: LeitorDeSaldo,
  nome: "CotaToken" | "Cadeados" | "ValorCota",
  chamada: { address: Endereco; abi: readonly unknown[]; functionName: string; args?: readonly unknown[]; blockNumber: bigint },
): Promise<unknown> {
  try {
    return await leitor.readContract(chamada);
  } catch (causa) {
    if (recusadaPeloContrato(causa)) {
      throw new ErroDeLeitura(
        `o endereço ${chamada.address} não responde como o contrato ${nome} no bloco ${chamada.blockNumber} ` +
          "(endereço trocado na configuração, ou o contrato ainda não existia nesse bloco)",
        { cause: causa, codigo: "CONTRATO_ERRADO" },
      );
    }
    throw new ErroDeLeitura(`não foi possível consultar ${chamada.functionName} no contrato ${nome}`, { cause: causa });
  }
}

/**
 * O histórico fecha com o contrato? Três conferências, todas no bloco em que a leitura parou:
 * 1. a soma dos saldos do histórico é o total de cotas do contrato (`totalSupply`). Pega emissão
 *    ou resgate que ficou de fora: bloco inicial errado, RPC que devolveu lista incompleta sem
 *    erro, cache anterior furado. Sem isto, uma carteira cujo histórico inteiro ficou de fora
 *    não aparece em lugar nenhum, e a foto sairia sem ela;
 * 2. o bloqueio de cada carteira é o que o contrato diz (`bloqueada`). Carteira bloqueada não
 *    entra na foto, então um bloqueio a mais ou a menos muda a foto;
 * 3. quem o histórico diz ter um papel ainda tem (`hasRole`).
 * Diferença lança `ErroDeLeitura` com o código HISTORICO_INCOMPLETO: o cache não é montado.
 */
async function conferirHistorico(
  leitor: LeitorDeSaldo,
  cotaToken: Endereco,
  bloco: bigint,
  oferta: bigint,
  dados: { saldos: Readonly<Record<string, bigint>>; bloqueios: Readonly<Record<string, boolean>>; carteiras: readonly string[]; papeis: Papeis },
): Promise<void> {
  const incompleto = (detalhe: string) =>
    new ErroDeLeitura(
      `o histórico lido não fecha com o contrato no bloco ${bloco}: ${detalhe}. Faltam ou sobram eventos ` +
        "(bloco inicial depois da publicação do contrato, RPC que devolveu lista incompleta, ou cache anterior com eventos a menos ou que a rede descartou)",
      { codigo: "HISTORICO_INCOMPLETO" },
    );

  const soma = Object.values(dados.saldos).reduce((total, saldo) => total + saldo, 0n);
  if (soma !== oferta) {
    throw incompleto(`o contrato tem ${unidadesParaCotas(oferta)} cotas no total e o histórico soma ${unidadesParaCotas(soma)}`);
  }

  const ler = async (functionName: string, args: readonly unknown[]): Promise<unknown> => {
    try {
      return await leitor.readContract({ address: cotaToken, abi: ABI_SALDO, functionName, args, blockNumber: bloco });
    } catch (causa) {
      throw new ErroDeLeitura(`não foi possível consultar ${functionName} no CotaToken no bloco ${bloco}`, { cause: causa });
    }
  };
  const emLotes = async <T>(itens: readonly T[], conferir: (item: T) => Promise<void>): Promise<void> => {
    for (let i = 0; i < itens.length; i += 4) await Promise.all(itens.slice(i, i + 4).map(conferir));
  };

  await emLotes(dados.carteiras, async (carteira) => {
    const noContrato = await ler("bloqueada", [carteira]);
    if (typeof noContrato !== "boolean") throw new ErroDeLeitura(`resposta inesperada de bloqueada(${carteira})`, { codigo: "RESPOSTA_INVALIDA" });
    const noHistorico = dados.bloqueios[carteira] ?? false;
    if (noContrato !== noHistorico) {
      throw incompleto(
        `a carteira ${carteira} está ${noContrato ? "bloqueada" : "desbloqueada"} no contrato e ${noHistorico ? "bloqueada" : "desbloqueada"} no histórico`,
      );
    }
  });

  const comPapel = (Object.keys(PAPEL) as (keyof typeof PAPEL)[]).flatMap((papel) => dados.papeis[papel].map((conta) => ({ papel, conta })));
  await emLotes(comPapel, async ({ papel, conta }) => {
    const tem = await ler("hasRole", [PAPEL[papel], conta]);
    if (tem !== true) throw incompleto(`o histórico dá o papel ${papel} à carteira ${conta} e o contrato não confirma`);
  });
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
  /**
   * Aprovação de cada cadeado pela gestora (ADR 0028), por impressão. Sem este campo e com
   * `contratos.aprovacao`, o indexador lê a AprovacaoGestora no mesmo bloco dos saldos.
   * Sem `contratos.aprovacao`, o cache sai sem `aprovada` (como antes).
   */
  aprovacoes?: Readonly<Record<string, boolean>>;
  tentativasRecusadas?: readonly TentativaRecusada[];
  opcoesLeitura?: OpcoesLeitura;
  opcoesAnomalias?: OpcoesAnomalias;
  /**
   * Chamada depois da leitura dos eventos: até onde ela foi e de onde veio o limite (o bloco final
   * informado pela rede ou a margem fixa). O cache não guarda isso (seção 6.2); o comando mostra
   * no terminal, porque o snapshot exige bloco final.
   */
  aoLer?: (sobre: SobreALeitura) => void;
};

export type SobreALeitura = Pick<LeituraDeEventos, "ateBloco" | "blocoAtual" | "blocoSeguro" | "origemDoBlocoSeguro">;

/**
 * Lê os eventos confirmados, lê o saldo de cada carteira no mesmo bloco e monta o cache.
 * Qualquer falha de consulta vira `ErroDeLeitura` (com `codigo`): o cache nunca é montado com
 * dado faltando, e rede errada não passa por "sem eventos". Histórico que não fecha com o
 * contrato (ver `conferirHistorico`) e endereço que aponta para outro contrato também recusam.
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

  // Cache anterior sem a lista de papéis (gerado sem ler a rede, ou por versão antiga) não serve de
  // ponto de partida: os papéis concedidos antes do `blocoFinal` dele nunca seriam lidos.
  const anterior = e.anterior?.papeis ? e.anterior : undefined;
  const jaLido = anterior?.blocoFinal ?? e.blocoInicial - 1;
  const leitura = await lerEventos(e.cliente, e.contratos, BigInt(jaLido + 1), undefined, e.opcoesLeitura);
  e.aoLer?.({
    ateBloco: leitura.ateBloco,
    blocoAtual: leitura.blocoAtual,
    blocoSeguro: leitura.blocoSeguro,
    origemDoBlocoSeguro: leitura.origemDoBlocoSeguro,
  });
  const eventos = juntarEventos(anterior?.eventos ?? [], leitura.eventos);
  const blocoFinal = Math.max(jaLido, leitura.ateBloco);
  const papeis = aplicarPapeis(anterior?.papeis, leitura.eventosDePapel);
  // Nenhum bloco coberto ainda (contrato recém-publicado, ainda não finalizado): não há o que ler nem conferir.
  const semBlocos = blocoFinal < e.blocoInicial || blocoFinal < 0;
  const bloco = BigInt(Math.max(blocoFinal, 0));

  const reconstruidos = reconstruirSaldos(eventos);
  const comHistorico = Object.keys(reconstruidos);
  let oferta = 0n;
  if (!semBlocos) {
    const total = await consultarComoContrato(e.cliente, "CotaToken", {
      address: e.contratos.cotaToken,
      abi: ABI_SALDO,
      functionName: "totalSupply",
      blockNumber: bloco,
    });
    if (typeof total !== "bigint" || total < 0n) throw new ErroDeLeitura("resposta inesperada de totalSupply", { codigo: "RESPOSTA_INVALIDA" });
    oferta = total;
    if (e.impressoes === undefined) {
      await consultarComoContrato(e.cliente, "Cadeados", {
        address: e.contratos.cadeados,
        abi: abiCadeados,
        functionName: "impressaoUsada",
        args: [`0x${"00".repeat(32)}`],
        blockNumber: bloco,
      });
    }
    if (e.valores === undefined) {
      await consultarComoContrato(e.cliente, "ValorCota", {
        address: e.contratos.valorCota,
        abi: abiValorCota,
        functionName: "versaoAtual",
        args: [1n],
        blockNumber: bloco,
      });
    }
  }

  // Carteira com cadeado e sem nenhum evento tem saldo zero e não entra em foto: basta ler quem tem histórico.
  // (Carteira com cotas e sem evento lido não existe aqui: a conferência do total de cotas, abaixo, acusa.)
  const impressoes = e.impressoes ?? (semBlocos ? {} : await lerImpressoes(e.cliente, e.contratos.cadeados, comHistorico, bloco));
  const valores = e.valores ?? (semBlocos ? {} : await lerValores(e.cliente, e.contratos.valorCota, bloco));
  const comCadeado = Object.values(impressoes).filter((i): i is string => i !== null);
  const aprovacoes =
    e.aprovacoes ??
    (e.contratos.aprovacao === undefined
      ? undefined
      : semBlocos
        ? {}
        : await lerAprovacoes(e.cliente, e.contratos.aprovacao, comCadeado, bloco));
  // Histórico do valor da cota (seção 6.2, `historicoValor`): só quando o valor vem do contrato. Continua
  // do cache anterior se ele já tinha o histórico; senão, lê desde o bloco inicial. Tem de fechar com o
  // valor atual de cada foto, lido acima no mesmo bloco; se não fechar, não há cache.
  let historicoValor: EventoDeValor[] | undefined;
  if (e.valores === undefined) {
    const historicoAnterior = anterior?.historicoValor;
    historicoValor = semBlocos
      ? []
      : await lerHistoricoDeValor(e.cliente, e.contratos.valorCota, BigInt(historicoAnterior ? jaLido + 1 : e.blocoInicial), bloco, {
          ...(historicoAnterior ? { anterior: historicoAnterior } : {}),
          ...(e.opcoesLeitura?.tamanhoFaixa !== undefined ? { tamanhoFaixa: e.opcoesLeitura.tamanhoFaixa } : {}),
          ...(e.opcoesLeitura?.faixaMinima !== undefined ? { faixaMinima: e.opcoesLeitura.faixaMinima } : {}),
        });
    const problemas = conferirHistoricoDeValor(historicoValor, valores);
    if (problemas.length > 0) {
      throw new ErroDeLeitura(`o histórico do valor da cota não fecha com o contrato no bloco ${blocoFinal}: ${problemas.join("; ")}`, {
        codigo: "HISTORICO_INCOMPLETO",
      });
    }
  }
  const carteiras = [...new Set([...comHistorico, ...Object.keys(impressoes).map(normalizarEndereco)])];
  if (!semBlocos) {
    await conferirHistorico(e.cliente, e.contratos.cotaToken, bloco, oferta, {
      saldos: reconstruidos,
      bloqueios: reconstruirBloqueios(eventos),
      carteiras,
      papeis,
    });
  }
  const lidos = semBlocos ? {} : await lerSaldosNoContrato(e.cliente, e.contratos.cotaToken, carteiras, bloco);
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
    ...(aprovacoes !== undefined ? { aprovacoes } : {}),
    valores,
    ...(historicoValor ? { historicoValor } : {}),
    // Quem pode mexer nas cotas: o estado do cache anterior mais os papéis concedidos e revogados desde então.
    papeis,
    ...(e.tentativasRecusadas ? { tentativasRecusadas: e.tentativasRecusadas } : {}),
    ...(e.opcoesAnomalias ? { opcoesAnomalias: e.opcoesAnomalias } : {}),
  });
}
