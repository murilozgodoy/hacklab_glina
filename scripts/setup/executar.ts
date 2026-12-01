// Execução do setup: junta o plano (plano.ts), o estado (estado.ts) e o envio (executor.ts) e
// roda as fases em ordem. Chamado pelo scripts/setup.ts (linha de comando) e pelos testes.
//
// Cada fase é escrita como se rodasse do zero: quem evita repetir transação é o executor, que
// devolve o registro do estado quando o passo já foi minerado. Por isso dá para interromper em
// qualquer ponto e rodar de novo.
import { existsSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  campoParaHex,
  diaEmBrasilia,
  impressao as impressaoDoSegredo,
  type Endereco,
  type TentativaRecusada,
} from "@hacklab/nucleo";
import {
  encodeDeployData,
  encodeFunctionData,
  keccak256,
  stringToBytes,
  TransactionReceiptNotFoundError,
  type Hex,
  type LocalAccount,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { gravarAtomico, travarPasta, type Trava } from "./arquivos";
import { conferirContasNaoPublicas, criarDerivador } from "./contas";
import { lerArtefatos, type Artefatos, type NomeDoContrato } from "./contratos";
import {
  comRecusa,
  conferirEstado,
  estadoNovo,
  gravarEstado,
  lerEstado,
  oQueFalta,
  situacaoDoPasso,
  vezesDeFora,
  type Estado,
  type PartesDaAssinatura,
  type RegistroDePasso,
} from "./estado";
import { Executor, textoDoErro, type Ganchos, type Pedido, type ResolucaoHumana } from "./executor";
import {
  calibrar,
  emEth,
  gasDaTentativa,
  gasPrevisto,
  gasQueFalta,
  precoMaximoPadrao,
  TETO_DO_GAS_PADRAO,
  weiQueFalta,
  type Calibracao,
} from "./orcamento";
import {
  assinaturaDoPlano,
  FASES,
  GRUPO_MINIMO,
  montarPlano,
  passosDoValor,
  ROTULOS_DE_COMPROVANTE,
  type CarteiraDoPlano,
  type Fase,
  type Passo,
  type Plano,
} from "./plano";
import {
  abrirRede,
  CHAIN_ID_ANVIL,
  comRetentativa,
  conferirRedePermitida,
  dadosDoRevert,
  ehRedePublica,
  erroSemUrls,
  exploradorDaRede,
  mesmaUrl,
  nomeDaRede,
  ocultarUrls,
  type Rede,
} from "./rede";
import { conferirMotivoDaTentativa, motivoDaRecusa, SEM_GAS, SEM_MOTIVO } from "./recusas";
import { conferirSemente, derivarSegredo, impressaoDaSemente } from "./segredos";

export const AVISO = "DADOS FICTÍCIOS, só rede de teste. Nada aqui é investimento real.";
export const FONTE_DAS_TENTATIVAS = "script de setup";
export { TETO_DO_GAS_PADRAO };
const MAX_RODADAS_DE_CADEADO = 6;
const IMPRESSAO_JA_USADA = "ImpressaoJaUsada";

export type OpcoesDoSetup = {
  url: string;
  urlReserva?: string | undefined;
  /** Rede esperada (CHAIN_ID). O setup confere com o RPC antes de qualquer envio. */
  chainId: number;
  /**
   * Trava contra engano: fora do Anvil (31337), o setup só roda se este número for igual ao chainId.
   * Na linha de comando é o argumento --confirmo-rede.
   */
  redePublicaConfirmada?: number | undefined;
  /** Chave de quem publica os contratos e distribui moeda de teste (DEPLOYER_PRIVATE_KEY). Vira o ADMIN. */
  chaveDoAdmin: Hex;
  /** Frase das carteiras de teste (SETUP_MNEMONIC). */
  mnemonico: string;
  /** Semente dos segredos dos cadeados (SETUP_SEGREDO_SEMENTE). */
  sementeDosSegredos: string;
  nCarteiras?: number | undefined;
  /** Mínimo de moeda de teste, em wei, por carteira de investidor (SETUP_WEI_POR_CARTEIRA). Sem ele: o orçamento dos passos dela. */
  weiPorCarteira?: string | undefined;
  /** Mínimo para EMISSOR e COMPLIANCE (SETUP_WEI_POR_PAPEL). Sem ele: o orçamento dos passos deles. */
  weiPorPapel?: string | undefined;
  precoCotaUSD6?: string | undefined;
  cambioBRLporUSD6?: string | undefined;
  /** Quais fases rodar. Padrão: todas, na ordem de FASES, menos a fase valor, que só entra quando `valor` é informado. */
  fases?: readonly Fase[] | undefined;
  /** Fase valor (opcional): foto e data. Sem isto, a fase não roda. A data pode faltar se a foto já foi publicada. */
  valor?: { snapshotId: number; dataISO?: string | undefined; precoErradoUSD6?: string | undefined } | undefined;
  /** Pasta das saídas desta rede: scripts/saida/<chainId>. */
  pastaDeSaida: string;
  /** Pasta contracts/, com o `out/` do `forge build`. */
  pastaDosContratos: string;
  /** Para o enderecos.json que o indexador lê. */
  nomeDaRede?: string | undefined;
  explorador?: string | undefined;
  /** Teto absoluto do preço máximo do gás, em wei (--teto-gas-wei). Padrão: 50 gwei. */
  tetoDoGasWei?: bigint | undefined;
  /**
   * Preço máximo do gás desta execução, em wei (--preco-maximo-wei). É o que vai nas transações e
   * o que o orçamento usa para abastecer cada carteira. Padrão: 3x a taxa-base, entre 1 gwei e o teto.
   */
  precoMaximoWei?: bigint | undefined;
  /** Blocos de espera depois de cada recibo. Padrão: 0 no Anvil, 1 em rede pública. */
  confirmacoes?: number | undefined;
  intervaloMs?: number | undefined;
  esperaMaximaMs?: number | undefined;
  /**
   * Só no Anvil: guarda o estado antigo como estado.anterior.json e começa do zero. Serve para
   * quando o Anvil foi reiniciado e o estado.json fala de uma rede que não existe mais.
   */
  recomecar?: boolean | undefined;
  /**
   * Só depois de conferir no explorador (--resolver-conflito <passo> --nao-minerou <hash>): nenhuma
   * transação do passo em CONFLITO entrou em bloco, e `hashDaVez` é a transação que ocupa a vez dele.
   * O setup confere o hash em cada RPC. Mesma chamada do passo: o passo fica feito com esse hash.
   * Outra chamada: o passo é assinado de novo numa vez nova, uma vez só. Em rede pública, exige dois
   * RPCs diferentes (url e urlReserva). Nunca há vez nova sem este pedido.
   */
  resolverConflito?: ResolucaoHumana | undefined;
  log?: ((mensagem: string) => void) | undefined;
  ganchos?: Ganchos | undefined;
};

export type Relatorio = {
  chainId: number;
  /** Transações transmitidas NESTA execução. Zero quando não havia nada a fazer. */
  transacoesEnviadas: number;
  /** Orçamento feito antes de enviar: gás dos passos que faltavam e o máximo em wei. */
  orcamento: { gas: string; precoMaximo: string; weiMaximo: string; weiDoAdmin: string };
  /** Transações mineradas registradas no estado, somando todas as execuções. */
  transacoesNoEstado: number;
  gasTotal: string;
  custoWei: string;
  duracaoMs: number;
  /** A conferência final na rede passou (saldos, bloqueios, cadeados, grupos de anonimato). */
  conferido: boolean;
  grupos: { sessentaMil: number; umMilhao: number } | null;
  arquivos: string[];
};

type Contexto = {
  o: OpcoesDoSetup;
  plano: Plano;
  rede: Rede;
  artefatos: Artefatos;
  executor: Executor;
  log: (mensagem: string) => void;
  precoMaximo: bigint;
  calibracao: Calibracao;
};

type Publicados = Record<NomeDoContrato, { endereco: Endereco; bloco: number; hash: Hex }>;

// ------------------------------------------------------------------ apoio

function publicados(c: Contexto): Publicados {
  const resultado = {} as Publicados;
  for (const passo of c.plano.passos) {
    if (passo.tipo !== "publicar") continue;
    const r = c.executor.estado.passos[passo.id];
    if (r === undefined || r.situacao !== "minerada" || r.status !== "success" || r.contrato === undefined || r.bloco === undefined) {
      throw new Error(`o contrato ${passo.contrato} ainda não foi publicado nesta rede: rode a fase "contratos" primeiro`);
    }
    resultado[passo.contrato] = { endereco: r.contrato, bloco: r.bloco, hash: r.hash };
  }
  return resultado;
}

function consultar<T = unknown>(c: Contexto, contrato: NomeDoContrato, functionName: string, args: readonly unknown[] = [], bloco?: bigint): Promise<T> {
  const address = publicados(c)[contrato].endereco;
  return comRetentativa(
    () =>
      c.rede.publico.readContract({
        address,
        abi: c.artefatos[contrato].abi,
        functionName,
        args,
        ...(bloco === undefined ? {} : { blockNumber: bloco }),
      }) as Promise<T>,
    { oQue: `consultar ${contrato}.${functionName}` },
  );
}

function dadosDaChamada(c: Contexto, contrato: NomeDoContrato, functionName: string, args: readonly unknown[]): Hex {
  return encodeFunctionData({ abi: c.artefatos[contrato].abi, functionName, args });
}

function pedidoDoPasso(c: Contexto, passo: Passo, weiDosFundos?: ReadonlyMap<string, bigint>): Pedido {
  const comum = { id: passo.id, de: passo.assinante, esperado: "success" as const };
  const cota = () => publicados(c).CotaToken.endereco;
  const valorCota = () => publicados(c).ValorCota.endereco;
  switch (passo.tipo) {
    case "publicar": {
      const args =
        passo.contrato === "CotaToken" ? [c.plano.admin, c.plano.emissor.endereco, c.plano.compliance.endereco] : [c.plano.admin];
      const { abi, bytecode } = c.artefatos[passo.contrato];
      return { ...comum, para: null, dados: encodeDeployData({ abi, bytecode, args }) };
    }
    case "fundos": {
      // A quantia sai do orçamento (faseFundos). Passo já assinado não usa esta quantia: vale a assinada.
      const valor = weiDosFundos?.get(passo.id) ?? 0n;
      return { ...comum, para: passo.para, dados: "0x", valor };
    }
    case "emitir":
      return { ...comum, para: cota(), dados: dadosDaChamada(c, "CotaToken", "emitir", [passo.para, BigInt(passo.quantidade), passo.refPagamento]) };
    case "transferir":
      return { ...comum, para: cota(), dados: dadosDaChamada(c, "CotaToken", "transfer", [passo.para, BigInt(passo.quantidade)]) };
    case "resgatar":
      return { ...comum, para: cota(), dados: dadosDaChamada(c, "CotaToken", "resgatar", [BigInt(passo.quantidade)]) };
    case "bloquear":
      return { ...comum, para: cota(), dados: dadosDaChamada(c, "CotaToken", "bloquear", [passo.carteira, passo.motivo]) };
    case "desbloquear":
      return { ...comum, para: cota(), dados: dadosDaChamada(c, "CotaToken", "desbloquear", [passo.carteira]) };
    case "tentativa": {
      const qtd = BigInt(passo.quantidade);
      const dados =
        passo.acao === "transferir"
          ? dadosDaChamada(c, "CotaToken", "transfer", [passo.para, qtd])
          : passo.acao === "emitir"
            ? dadosDaChamada(c, "CotaToken", "emitir", [passo.para, qtd, passo.refPagamento])
            : dadosDaChamada(c, "CotaToken", "resgatar", [qtd]);
      // Limite fixo: a estimativa de uma transação que reverte falha. É o gás previsto da ação que
      // ela tenta, e a simulação confere, com este mesmo limite, que a recusa é CarteiraBloqueada.
      return { ...comum, para: cota(), dados, gas: gasDaTentativa(passo.acao, c.calibracao), esperado: "reverted" };
    }
    case "publicarValor":
      return {
        ...comum,
        para: valorCota(),
        dados: dadosDaChamada(c, "ValorCota", "publicar", [BigInt(passo.snapshotId), passo.dataISO, BigInt(passo.precoCotaUSD6), BigInt(passo.cambioBRLporUSD6)]),
      };
    case "corrigirValor":
      return {
        ...comum,
        para: valorCota(),
        dados: dadosDaChamada(c, "ValorCota", "corrigir", [BigInt(passo.snapshotId), BigInt(passo.precoCotaUSD6), BigInt(passo.cambioBRLporUSD6), passo.motivo]),
      };
  }
}

/** Roda passos do plano em ordem; vizinhos do mesmo lote vão juntos. */
async function rodarPassos(c: Contexto, passos: readonly Passo[], weiDosFundos?: ReadonlyMap<string, bigint>): Promise<void> {
  for (let i = 0; i < passos.length; ) {
    const lote = passos[i]!.lote;
    let fim = i + 1;
    if (lote !== null) while (fim < passos.length && passos[fim]!.lote === lote) fim++;
    const grupo = passos.slice(i, fim);
    await c.executor.garantir(grupo.map((p) => pedidoDoPasso(c, p, weiDosFundos)), { mesmoBloco: lote !== null });
    i = fim;
  }
}

const daFase = (c: Contexto, fase: Fase) => c.plano.passos.filter((p) => p.fase === fase);

/** Lê em paralelo, de quatro em quatro: RPC público recusa rajadas (ADR 0026). */
async function emLotes<T, R>(itens: readonly T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const resultado: R[] = [];
  for (let i = 0; i < itens.length; i += 4) resultado.push(...(await Promise.all(itens.slice(i, i + 4).map(fn))));
  return resultado;
}

// ------------------------------------------------------------------ fases

async function faseContratos(c: Contexto): Promise<void> {
  // Uma publicação por vez: cada uma espera o recibo, de onde saem o endereço e o bloco real.
  await rodarPassos(c, daFase(c, "contratos"));
  for (const [nome, p] of Object.entries(publicados(c))) {
    const codigo = await comRetentativa(() => c.rede.publico.getCode({ address: p.endereco }), { oQue: `conferir o código de ${nome}` });
    if (codigo === undefined || codigo === "0x") throw new Error(`não há código no endereço do ${nome} (${p.endereco})`);
    c.log(`  ${nome}: ${p.endereco} (bloco ${p.bloco})`);
  }
}

async function fasePapeis(c: Contexto): Promise<void> {
  // Os papéis são dados no construtor, na publicação. Aqui só se confere, sem enviar nada.
  const [emissor, compliance] = await Promise.all([consultar<Hex>(c, "CotaToken", "EMISSOR"), consultar<Hex>(c, "CotaToken", "COMPLIANCE")]);
  const admin = `0x${"00".repeat(32)}` as Hex;
  const esperados: [NomeDoContrato, string, Hex, Endereco][] = [
    ["CotaToken", "ADMIN", admin, c.plano.admin],
    ["CotaToken", "EMISSOR", emissor, c.plano.emissor.endereco],
    ["CotaToken", "COMPLIANCE", compliance, c.plano.compliance.endereco],
    ["Cadeados", "ADMIN", admin, c.plano.admin],
    ["ValorCota", "ADMIN", admin, c.plano.admin],
  ];
  for (const [contrato, nome, papel, quem] of esperados) {
    if ((await consultar<boolean>(c, contrato, "hasRole", [papel, quem])) !== true) {
      throw new Error(`a carteira ${quem} não tem o papel ${nome} no ${contrato}: os contratos não foram publicados por este setup?`);
    }
  }
  c.log(`  ADMIN ${c.plano.admin}, EMISSOR ${c.plano.emissor.endereco}, COMPLIANCE ${c.plano.compliance.endereco}`);
}

/** Saldo de cada endereço, de quatro em quatro. */
async function saldos(c: Contexto, enderecos: readonly Endereco[]): Promise<Map<Endereco, bigint>> {
  const lidos = await emLotes(enderecos, (e) => comRetentativa(() => c.rede.publico.getBalance({ address: e }), { oQue: `consultar o saldo de ${e}` }));
  return new Map(enderecos.map((e, i) => [e, lidos[i]!]));
}

/** Mínimo configurado para a carteira (SETUP_WEI_POR_PAPEL / SETUP_WEI_POR_CARTEIRA), se houver. */
function minimoDe(c: Contexto, endereco: Endereco): bigint | undefined {
  const papel = endereco === c.plano.emissor.endereco || endereco === c.plano.compliance.endereco;
  const texto = papel ? c.o.weiPorPapel : c.o.weiPorCarteira;
  return texto === undefined ? undefined : BigInt(texto);
}

/**
 * Quanto falta mandar a cada carteira de teste: o pior caso dos passos que ela ainda vai assinar
 * (gás previsto x preço máximo desta execução), menos o saldo que ela já tem.
 */
async function faltaNasCarteiras(c: Contexto): Promise<Map<Endereco, bigint>> {
  const gas = gasQueFalta(c.plano, c.executor.estado, { calibracao: c.calibracao });
  const quem = [...gas.keys()].filter((e) => e !== c.plano.admin);
  const atuais = await saldos(c, quem);
  const falta = new Map<Endereco, bigint>();
  for (const e of quem) {
    const minimo = minimoDe(c, e);
    falta.set(e, weiQueFalta({ gas: gas.get(e)!, precoMaximo: c.precoMaximo, saldo: atuais.get(e)!, ...(minimo === undefined ? {} : { minimo }) }));
  }
  return falta;
}

async function faseFundos(c: Contexto): Promise<void> {
  const passos = daFase(c, "fundos");
  const falta = await faltaNasCarteiras(c);
  // Passos do plano: a quantia é o que falta (pelo menos 1 wei: o passo precisa existir na rede).
  const quantia = new Map<string, bigint>();
  for (const p of passos) {
    if (p.tipo !== "fundos") continue;
    const f = falta.get(p.para) ?? 0n;
    quantia.set(p.id, f > 0n ? f : 1n);
  }
  await rodarPassos(c, passos, quantia);

  // Recargas: carteira já abastecida que precisa de mais (preço do gás subiu, ou passos reassinados).
  const depois = await faltaNasCarteiras(c);
  const recargas: Pedido[] = [];
  const e = c.executor.estado;
  for (const [carteira, f] of depois) {
    const nome = c.plano.carteiras.find((w) => w.endereco === carteira)?.nome ?? (carteira === c.plano.emissor.endereco ? "emissor" : "compliance");
    const prefixo = `fundos:recarga:${nome}:`;
    const anteriores = Object.keys(e.passos).filter((id) => id.startsWith(prefixo));
    const pendente = anteriores.find((id) => situacaoDoPasso(e, id) === "retomar");
    if (pendente === undefined && f === 0n) continue;
    const id = pendente ?? `${prefixo}${anteriores.length + 1}`;
    recargas.push({ id, de: c.plano.admin, para: carteira, dados: "0x", valor: f, esperado: "success" });
  }
  for (let i = 0; i < recargas.length; i += 8) await c.executor.garantir(recargas.slice(i, i + 8), { mesmoBloco: true });
  if (recargas.length > 0) c.log(`  ${recargas.length} carteiras receberam recarga (o orçamento desta execução pede mais que o saldo delas)`);
}

/** eth_call que pode ser recusada: os dados da recusa, "passou", ou "indisponível" (o RPC não respondeu a chamada). */
async function chamar(
  c: Contexto,
  chamada: { account: Endereco; to: Endereco | null; data: Hex; value?: bigint; gas?: bigint; blockNumber?: bigint },
  oQue: string,
): Promise<{ tipo: "recusou"; dados: Hex | null } | { tipo: "passou" } | { tipo: "indisponivel"; erro: unknown }> {
  try {
    return await comRetentativa(
      async () => {
        try {
          await c.rede.publico.call(chamada as Parameters<Rede["publico"]["call"]>[0]);
          return { tipo: "passou" as const };
        } catch (erro) {
          const dados = dadosDoRevert(erro);
          if (dados !== null) return { tipo: "recusou" as const, dados };
          // Sem dados: acabou o gás, ou reverteu sem motivo. Não é falha de rede: não adianta insistir.
          if (/out of gas|gas required exceeds|execution reverted|reverted/i.test(textoDoErro(erro))) return { tipo: "recusou" as const, dados: null };
          throw erro;
        }
      },
      { oQue },
    );
  } catch (erro) {
    return { tipo: "indisponivel", erro };
  }
}

/**
 * Simula a tentativa com eth_call, com o MESMO limite de gás que vai ser assinado: ela PRECISA ser
 * recusada com CarteiraBloqueada(carteira esperada). Outro motivo, ou passar, para tudo sem enviar.
 */
async function simularRecusa(c: Contexto, passo: Extract<Passo, { tipo: "tentativa" }>, pedido: Pedido): Promise<void> {
  const r = await chamar(c, { account: pedido.de, to: pedido.para, data: pedido.dados, ...(pedido.gas === undefined ? {} : { gas: pedido.gas }) }, `simular o passo ${passo.id}`);
  if (r.tipo === "indisponivel") throw new Error(`não foi possível simular o passo ${passo.id}. Nada foi enviado.`, { cause: r.erro });
  try {
    conferirMotivoDaTentativa(passo.id, r.tipo === "recusou" ? r.dados : null, passo.bloqueada, "simulação");
  } catch (erro) {
    throw new Error(`${(erro as Error).message} Nada foi enviado.`);
  }
}

/**
 * Motivo da recusa de uma transação minerada com status 0: gás usado igual ao limite é falta de gás;
 * senão, a chamada é repetida com eth_call no bloco dela e o seletor do erro diz o motivo. Nada é
 * adivinhado: sem seletor, o motivo é SEM_MOTIVO.
 */
async function lerMotivoDaRecusa(c: Contexto, r: RegistroDePasso): Promise<{ motivo: string; dados: Hex | null; repetida: boolean }> {
  const limite = r.gas === undefined ? null : BigInt(r.gas);
  const gasUsado = BigInt(r.gasUsado ?? "0");
  if (limite !== null && gasUsado >= limite) return { motivo: SEM_GAS, dados: null, repetida: false };
  const tx = await comRetentativa(() => c.rede.publico.getTransaction({ hash: r.hash }), { oQue: `ler a transação ${r.hash}` });
  const repetida = await chamar(
    c,
    { account: tx.from.toLowerCase() as Endereco, to: tx.to?.toLowerCase() as Endereco | null, data: tx.input, value: tx.value, blockNumber: BigInt(r.bloco!) },
    `repetir a transação ${r.hash} no bloco ${r.bloco}`,
  );
  if (repetida.tipo !== "recusou") return { motivo: SEM_MOTIVO, dados: null, repetida: repetida.tipo === "passou" };
  return { motivo: motivoDaRecusa({ gasUsado, limite, dados: repetida.dados }), dados: repetida.dados, repetida: true };
}

async function faseTentativas(c: Contexto): Promise<void> {
  for (const passo of daFase(c, "tentativas")) {
    if (passo.tipo !== "tentativa") continue;
    const pedido = pedidoDoPasso(c, passo);
    // O motivo é conferido na simulação, antes de enviar, e de novo logo depois do recibo: dias
    // depois o RPC pode não ter mais o estado daquele bloco para repetir a chamada (ADR 0026, item 7).
    if (situacaoDoPasso(c.executor.estado, passo.id) !== "feito") await simularRecusa(c, passo, pedido);
    const [r] = await c.executor.garantir([pedido]);
    if (r!.recusa === undefined) {
      const lido = await lerMotivoDaRecusa(c, r!);
      if (lido.motivo === SEM_MOTIVO && !lido.repetida) {
        // O RPC não repete mais a chamada naquele bloco. A simulação antes do envio já deu CarteiraBloqueada.
        c.log(`  ${passo.id}: não foi possível repetir a chamada no bloco ${r!.bloco}; vale a simulação feita antes do envio`);
      } else {
        try {
          conferirMotivoDaTentativa(passo.id, lido.motivo === SEM_GAS ? null : lido.dados, passo.bloqueada, "transação");
        } catch (erro) {
          throw new Error(`${(erro as Error).message}${lido.motivo === SEM_GAS ? " A transação usou todo o gás do limite (falta de gás)." : ""} O setup para aqui.`);
        }
      }
      c.executor.atualizar(comRecusa(c.executor.estado, passo.id, "CarteiraBloqueada"));
    }
    // A entrada da lista sai sempre do registro atual: se o passo foi reassinado, vale a transação minerada.
    const atual = c.executor.estado.passos[passo.id]!;
    const tentativa: TentativaRecusada = {
      txHash: atual.hash,
      bloco: atual.bloco!,
      timestamp: atual.timestamp!,
      de: passo.de,
      para: passo.para,
      quantidade: passo.quantidade,
      carteira: passo.bloqueada,
      motivo: "CARTEIRA_BLOQUEADA",
      fonte: FONTE_DAS_TENTATIVAS,
    };
    const e = c.executor.estado;
    if (JSON.stringify(e.tentativasRecusadas[passo.id]) !== JSON.stringify(tentativa)) {
      c.executor.atualizar({ ...e, tentativasRecusadas: { ...e.tentativasRecusadas, [passo.id]: tentativa } });
    }
    c.log(`  recusada como esperado: ${passo.id} (${atual.hash})`);
  }
}

const ZERO_32 = /^0x0+$/;

/**
 * Registra o cadeado de cada carteira, com a chave dela, e faz a troca de cadeado de quem troca.
 * Se a impressão já estiver usada (alguém copiou a transação pendente, ADR 0023), deriva outro
 * segredo e tenta de novo. Os segredos nunca são gravados aqui: só a impressão, que é pública.
 *
 * Um registro recusado só leva a outro segredo quando a REDE diz que o motivo foi ImpressaoJaUsada
 * (a chamada repetida no bloco dela). Falta de gás ou qualquer outro motivo para o setup na hora,
 * sem nova rodada. Na execução seguinte, depois de corrigida a causa, o registro recusado é
 * tentado de novo com outro segredo.
 */
async function faseCadeados(c: Contexto): Promise<void> {
  const cadeados = publicados(c).Cadeados.endereco;
  const comCadeado = c.plano.carteiras.filter((w) => w.cadeado);
  const impressaoHex = async (w: CarteiraDoPlano, tentativa: number) =>
    campoParaHex(await impressaoDoSegredo(derivarSegredo(c.o.sementeDosSegredos, w.indice, tentativa))) as Hex;
  const anotar = (w: CarteiraDoPlano, tentativa: number, impressao: string, trocou: boolean) => {
    const e = c.executor.estado;
    const atual = e.cadeados[w.endereco];
    if (atual?.tentativa === tentativa && atual.impressao === impressao && atual.trocou === trocou) return;
    c.executor.atualizar({ ...e, cadeados: { ...e.cadeados, [w.endereco]: { tentativa, impressao, trocou } } });
  };
  const idRegistrar = (w: CarteiraDoPlano, t: number) => `cadeados:registrar:${w.nome}:t${t}`;
  const idTrocar = (w: CarteiraDoPlano, t: number) => `cadeados:trocar:${w.nome}:t${t}`;
  const passo = (id: string) => c.executor.estado.passos[id];

  /** Lê e grava o motivo de cada registro recusado ainda sem motivo. Devolve os que NÃO foram ImpressaoJaUsada. */
  const classificar = async (ids: readonly string[]): Promise<string[]> => {
    const outros: string[] = [];
    for (const id of ids) {
      const r = passo(id)!;
      if (r.situacao !== "minerada" || r.status !== "reverted" || r.recusa !== undefined) continue;
      const { motivo } = await lerMotivoDaRecusa(c, r);
      c.executor.atualizar(comRecusa(c.executor.estado, id, motivo));
      if (motivo === IMPRESSAO_JA_USADA) c.log(`  a impressão de ${id} foi registrada antes por outra carteira; derivando outro segredo`);
      else outros.push(`${id} (${motivo === SEM_GAS ? "falta de gás: usou todo o limite" : motivo})`);
    }
    return outros;
  };
  const pararSe = (outros: readonly string[]) => {
    if (outros.length === 0) return;
    throw new Error(
      `${outros.length === 1 ? "o passo" : "os passos"} ${outros.join(", ")} ${outros.length === 1 ? "foi recusado" : "foram recusados"} pela rede, ` +
        "e não por ImpressaoJaUsada. O setup para aqui, sem tentar de novo nesta execução: corrija a causa e rode de novo " +
        "(a próxima execução tenta com outro segredo).",
    );
  };
  /** Registro recusado: segue para outro segredo se foi ImpressaoJaUsada, ou se o motivo já era conhecido de uma execução anterior. */
  const recusadoPelaImpressao = async (id: string, w: CarteiraDoPlano): Promise<boolean> => {
    const r = passo(id)!;
    if (r.recusa !== undefined) {
      if (r.recusa !== IMPRESSAO_JA_USADA) c.log(`  ${w.nome}: ${id} foi recusado numa execução anterior (${r.recusa}); tentando com outro segredo`);
      return true;
    }
    pararSe(await classificar([id]));
    return true;
  };

  // 1. Registro, em rodadas: cada rodada envia junto o `registrar` de quem ainda não tem cadeado.
  const tentativaDoRegistro = new Map<Endereco, number>();
  const pendentes = new Map<Endereco, number>(comCadeado.map((w) => [w.endereco, 0]));
  for (let rodada = 1; pendentes.size > 0; rodada++) {
    if (rodada > MAX_RODADAS_DE_CADEADO) {
      throw new Error(`${pendentes.size} carteiras não conseguiram registrar o cadeado em ${MAX_RODADAS_DE_CADEADO} rodadas`);
    }
    const aEnviar: Pedido[] = [];
    for (const w of comCadeado) {
      let t = pendentes.get(w.endereco);
      if (t === undefined) continue;
      for (;;) {
        const impressao = await impressaoHex(w, t);
        const registro = passo(idRegistrar(w, t));
        if (registro?.situacao === "minerada" && registro.status === "success") {
          tentativaDoRegistro.set(w.endereco, t);
          pendentes.delete(w.endereco);
          break;
        }
        if (registro?.situacao === "minerada") {
          if (await recusadoPelaImpressao(idRegistrar(w, t), w)) {
            t++;
            continue;
          }
        }
        if (registro === undefined) {
          const atual = await consultar<Hex>(c, "Cadeados", "impressaoDe", [w.endereco]);
          if (!ZERO_32.test(atual)) {
            // A carteira já tem cadeado e o estado não sabe (estado perdido). Só serve se for o nosso.
            let achada: number | null = null;
            for (let k = t; k < t + MAX_RODADAS_DE_CADEADO && achada === null; k++) {
              if ((await impressaoHex(w, k)).toLowerCase() === atual.toLowerCase()) achada = k;
            }
            if (achada === null) throw new Error(`a carteira ${w.nome} (${w.endereco}) já tem um cadeado que não saiu desta semente`);
            tentativaDoRegistro.set(w.endereco, achada);
            pendentes.delete(w.endereco);
            break;
          }
          if (await consultar<boolean>(c, "Cadeados", "impressaoUsada", [impressao])) {
            c.log(`  ${w.nome}: a impressão da tentativa ${t} já foi usada por outra carteira; derivando outro segredo`);
            t++;
            continue;
          }
        }
        pendentes.set(w.endereco, t);
        // Sem limite fixo: o gás é a estimativa com margem. Se outra carteira registrar a impressão
        // entre a estimativa e o bloco, a transação é recusada com ImpressaoJaUsada, e a rodada seguinte usa outro segredo.
        aEnviar.push({ id: idRegistrar(w, t), de: w.endereco, para: cadeados, dados: dadosDaChamada(c, "Cadeados", "registrar", [impressao]), esperado: "qualquer" });
        break;
      }
    }
    // Lote a lote: um registro recusado por outro motivo que não ImpressaoJaUsada para o setup antes do lote seguinte.
    for (let i = 0; i < aEnviar.length; i += 8) {
      const lote = aEnviar.slice(i, i + 8);
      await c.executor.garantir(lote, { mesmoBloco: true });
      pararSe(await classificar(lote.map((p) => p.id)));
    }
  }

  // 2. Troca de cadeado: a impressão antiga sai das próximas fotos; vale o segredo novo.
  const tentativaFinal = new Map(tentativaDoRegistro);
  for (const w of comCadeado.filter((x) => x.trocaCadeado)) {
    for (let t = tentativaDoRegistro.get(w.endereco)! + 1; ; t++) {
      if (t > tentativaDoRegistro.get(w.endereco)! + MAX_RODADAS_DE_CADEADO) throw new Error(`a carteira ${w.nome} não conseguiu trocar de cadeado`);
      const nova = await impressaoHex(w, t);
      const registro = passo(idTrocar(w, t));
      if (registro?.situacao === "minerada" && registro.status !== "success") {
        if (await recusadoPelaImpressao(idTrocar(w, t), w)) continue;
      }
      if (registro === undefined) {
        const atual = await consultar<Hex>(c, "Cadeados", "impressaoDe", [w.endereco]);
        if (atual.toLowerCase() === nova.toLowerCase()) {
          tentativaFinal.set(w.endereco, t); // já trocado, e o estado não sabia
          break;
        }
        if (await consultar<boolean>(c, "Cadeados", "impressaoUsada", [nova])) continue;
      }
      const [r] = await c.executor.garantir([
        { id: idTrocar(w, t), de: w.endereco, para: cadeados, dados: dadosDaChamada(c, "Cadeados", "trocarCadeado", [nova]), esperado: "qualquer" },
      ]);
      if (r!.status === "success") {
        tentativaFinal.set(w.endereco, t);
        break;
      }
      await recusadoPelaImpressao(idTrocar(w, t), w);
    }
  }

  // 3. Confere na rede e só então anota no estado: é daqui que saem os segredos de demonstração.
  for (const w of comCadeado) {
    const t = tentativaFinal.get(w.endereco)!;
    const esperada = await impressaoHex(w, t);
    const naRede = await consultar<Hex>(c, "Cadeados", "impressaoDe", [w.endereco]);
    if (naRede.toLowerCase() !== esperada.toLowerCase()) {
      throw new Error(`o cadeado da carteira ${w.nome} na rede (${naRede}) não é o esperado (${esperada})`);
    }
    anotar(w, t, esperada.toLowerCase(), w.trocaCadeado);
  }
  c.log(`  ${comCadeado.length} cadeados registrados e conferidos na rede`);
}

async function faseValor(c: Contexto): Promise<void> {
  const pedido = c.o.valor;
  if (pedido === undefined) throw new Error("a fase valor precisa do número da foto: informe --snapshot <n>");
  const id = BigInt(pedido.snapshotId);
  // A data é o dia em Brasília do bloco da foto (ADR 0023). Se a foto já está no Cadeados, a data sai dela.
  const [raiz, blocoDaFoto] = await consultar<readonly [Hex, bigint, number]>(c, "Cadeados", "raizDe", [id]);
  let dataISO = pedido.dataISO;
  if (!ZERO_32.test(raiz)) {
    const bloco = await comRetentativa(() => c.rede.publico.getBlock({ blockNumber: blocoDaFoto }), { oQue: `consultar o bloco ${blocoDaFoto}` });
    const dataDaFoto = diaEmBrasilia(Number(bloco.timestamp));
    if (dataISO !== undefined && dataISO !== dataDaFoto) {
      throw new Error(
        `a data informada (${dataISO}) não é a da foto ${id}: o bloco ${blocoDaFoto} é de ${dataDaFoto} em Brasília. ` +
          "Valor publicado não troca de data. Nada foi enviado.",
      );
    }
    dataISO = dataDaFoto;
  } else if (dataISO === undefined) {
    throw new Error(`a foto ${id} ainda não foi publicada no Cadeados: informe --data AAAA-MM-DD (o dia em Brasília do bloco da foto)`);
  } else {
    c.log(`  AVISO: a foto ${id} ainda não foi publicada no Cadeados. A data ${dataISO} vai ficar gravada para sempre: confira antes.`);
  }

  const { passos } = passosDoValor({
    admin: c.plano.admin,
    snapshotId: pedido.snapshotId,
    dataISO,
    precoCotaUSD6: c.plano.precoCotaUSD6,
    cambioBRLporUSD6: c.plano.cambioBRLporUSD6,
    precoErradoUSD6: pedido.precoErradoUSD6,
  });
  const lerValor = async () => {
    const versao = await consultar<number>(c, "ValorCota", "versaoAtual", [id]);
    const [data, preco, cambio] = await consultar<readonly [string, bigint, bigint]>(c, "ValorCota", "valorDe", [id, versao]);
    return { versao, data, preco: preco.toString(), cambio: cambio.toString() };
  };
  const certo = (v: { data: string; preco: string; cambio: string }) =>
    v.data === dataISO && v.preco === c.plano.precoCotaUSD6 && v.cambio === c.plano.cambioBRLporUSD6;

  if (situacaoDoPasso(c.executor.estado, passos[0]!.id) === "novo") {
    const atual = await lerValor();
    if (atual.versao > 0) {
      // O snapshot também sabe publicar o valor da foto. Se já está lá e é o mesmo, não há o que fazer.
      if (certo(atual)) {
        c.log(`  a foto ${id} já tem o valor publicado (versão ${atual.versao}), igual ao pedido: nada a enviar`);
        return;
      }
      throw new Error(
        `a foto ${id} já tem valor publicado no ValorCota (versão ${atual.versao}: data ${atual.data}, preço ${atual.preco}, câmbio ${atual.cambio}), ` +
          "diferente do pedido. O setup não corrige valor publicado por fora. Nada foi enviado.",
      );
    }
    const ultimo = await consultar<bigint>(c, "ValorCota", "ultimoSnapshot");
    if (ultimo + 1n !== id) {
      throw new Error(`o ValorCota tem valor até a foto ${ultimo}: a próxima é a ${ultimo + 1n}, e o pedido é para a ${id}. Nada foi enviado.`);
    }
  }
  await rodarPassos(c, passos);
  const final = await lerValor();
  if (!certo(final)) throw new Error(`o valor lido do contrato para a foto ${id} não é o publicado`);
  c.log(`  foto ${id}, data ${dataISO}: preço ${final.preco}, câmbio ${final.cambio} (6 casas, FICTÍCIOS), versão ${final.versao}`);
}

const IMPLEMENTACAO: Record<Fase, (c: Contexto) => Promise<void>> = {
  contratos: faseContratos,
  papeis: fasePapeis,
  fundos: faseFundos,
  movimentos: (c) => rodarPassos(c, daFase(c, "movimentos")),
  bloqueios: (c) => rodarPassos(c, daFase(c, "bloqueios")),
  tentativas: faseTentativas,
  desbloqueios: (c) => rodarPassos(c, daFase(c, "desbloqueios")),
  cadeados: faseCadeados,
  valor: faseValor,
};

// ------------------------------------------------------------------ conferência final e saídas

/** Tudo o que não é a fase valor já foi feito? Só então a rede pode ser comparada com o plano. */
function cenarioCompleto(c: Contexto): boolean {
  const e = c.executor.estado;
  const fixos = c.plano.passos.filter((p) => p.fase !== "valor").map((p) => p.id);
  if (oQueFalta(fixos, e).feitos.length !== fixos.length) return false;
  return c.plano.carteiras.filter((w) => w.cadeado).every((w) => e.cadeados[w.endereco] !== undefined && e.cadeados[w.endereco]!.trocou === w.trocaCadeado);
}

type Conferencia = {
  bloco: number;
  saldos: Record<Endereco, string>;
  grupos: { sessentaMil: number; umMilhao: number };
};

/** Compara a rede com o plano, tudo lido no mesmo bloco. Qualquer diferença é erro. */
async function conferirNaRede(c: Contexto): Promise<Conferencia> {
  const bloco = await comRetentativa(() => c.rede.publico.getBlockNumber(), { oQue: "consultar o bloco atual" });
  const e = c.executor.estado;
  const problemas: string[] = [];
  const saldos: Record<Endereco, string> = {};
  let comSessentaMil = 0;
  let comUmMilhao = 0;

  await emLotes(c.plano.carteiras, async (w) => {
    const [saldo, bloqueada, impressao] = await Promise.all([
      consultar<bigint>(c, "CotaToken", "balanceOf", [w.endereco], bloco),
      consultar<boolean>(c, "CotaToken", "bloqueada", [w.endereco], bloco),
      consultar<Hex>(c, "Cadeados", "impressaoDe", [w.endereco], bloco),
    ]);
    saldos[w.endereco] = saldo.toString();
    if (saldo.toString() !== w.saldoFinal) problemas.push(`${w.nome}: saldo ${saldo} na rede, ${w.saldoFinal} no plano`);
    if (bloqueada !== w.bloqueadaNoFim) problemas.push(`${w.nome}: bloqueada=${bloqueada} na rede, ${w.bloqueadaNoFim} no plano`);
    const esperada = w.cadeado ? e.cadeados[w.endereco]?.impressao : undefined;
    const temCadeado = !ZERO_32.test(impressao);
    if (temCadeado !== w.cadeado || (w.cadeado && impressao.toLowerCase() !== esperada)) {
      problemas.push(`${w.nome}: cadeado ${impressao} na rede, ${esperada ?? "nenhum"} no plano`);
    }
    // Grupo de anonimato como o snapshot conta (nucleo/src/snapshot.ts): cadeado registrado, saldo
    // maior que zero e carteira não bloqueada (a bloqueada fica fora da foto).
    if (temCadeado && saldo > 0n && !bloqueada) {
      if (saldo >= BigInt(c.plano.minimos.sessentaMil)) comSessentaMil++;
      if (saldo >= BigInt(c.plano.minimos.umMilhao)) comUmMilhao++;
    }
  });

  const suprimento = await consultar<bigint>(c, "CotaToken", "totalSupply", [], bloco);
  if (suprimento.toString() !== c.plano.suprimentoFinal) problemas.push(`total de cotas: ${suprimento} na rede, ${c.plano.suprimentoFinal} no plano`);
  if (comSessentaMil < GRUPO_MINIMO || comUmMilhao < GRUPO_MINIMO) {
    problemas.push(`grupo de anonimato pequeno na rede: ${comSessentaMil} com pelo menos R$ 60 mil e ${comUmMilhao} com mais de R$ 1 milhão`);
  }
  if (problemas.length > 0) throw new Error(`a rede não bate com o plano:\n  ${problemas.join("\n  ")}`);
  return { bloco: Number(bloco), saldos, grupos: { sessentaMil: comSessentaMil, umMilhao: comUmMilhao } };
}

function tentativasEmOrdem(estado: Estado): TentativaRecusada[] {
  return Object.values(estado.tentativasRecusadas).sort((a, b) => a.bloco - b.bloco || (a.txHash < b.txHash ? -1 : 1));
}

function gravarJson(pasta: string, nome: string, conteudo: unknown): string {
  const caminho = join(pasta, nome);
  gravarAtomico(caminho, JSON.stringify(conteudo, null, 2) + "\n");
  return caminho;
}

function gravarSaidas(c: Contexto, conferencia: Conferencia | null): { arquivos: string[]; gasTotal: bigint; custoWei: bigint; mineradas: number } {
  const e = c.executor.estado;
  const pasta = c.o.pastaDeSaida;
  const arquivos: string[] = [];

  let contratos: Publicados | null = null;
  try {
    contratos = publicados(c);
  } catch {
    contratos = null; // fase contratos ainda não rodou
  }
  const transacoes: Record<string, { hash: Hex; bloco: number | null; status: string | null; gasUsado: string | null }> = {};
  let gasTotal = 0n;
  let custoWei = 0n;
  let mineradas = 0;
  for (const [id, r] of Object.entries(e.passos)) {
    transacoes[id] = { hash: r.hash, bloco: r.bloco ?? null, status: r.status ?? null, gasUsado: r.gasUsado ?? null };
    if (r.situacao === "minerada") {
      mineradas++;
      gasTotal += BigInt(r.gasUsado ?? "0");
      custoWei += BigInt(r.gasUsado ?? "0") * BigInt(r.precoDoGas ?? "0");
    }
  }
  const tentativas = tentativasEmOrdem(e);
  const enderecos =
    contratos === null
      ? null
      : { cotaToken: contratos.CotaToken.endereco, cadeados: contratos.Cadeados.endereco, valorCota: contratos.ValorCota.endereco };
  const blocos =
    contratos === null ? null : { cotaToken: contratos.CotaToken.bloco, cadeados: contratos.Cadeados.bloco, valorCota: contratos.ValorCota.bloco };
  const blocoInicial = blocos === null ? null : Math.min(blocos.cotaToken, blocos.cadeados, blocos.valorCota);

  arquivos.push(
    gravarJson(pasta, "setup.json", {
      aviso: AVISO,
      chainId: c.rede.chainId,
      /** A rede foi comparada com o plano (saldos, bloqueios, cadeados, grupos) e bateu. */
      conferido: conferencia !== null,
      blocoDaConferencia: conferencia?.bloco ?? null,
      contratos: enderecos,
      blocosDePublicacao: blocos,
      blocoInicial,
      papeis: { admin: c.plano.admin, emissor: c.plano.emissor.endereco, compliance: c.plano.compliance.endereco },
      precoCotaUSD6: c.plano.precoCotaUSD6,
      cambioBRLporUSD6: c.plano.cambioBRLporUSD6,
      minimos: c.plano.minimos,
      gruposDeAnonimato: conferencia?.grupos ?? null,
      carteiras: c.plano.carteiras.map((w) => ({
        indice: w.indice,
        endereco: w.endereco,
        rotulo: w.rotulo,
        nome: w.nome,
        perfil: w.perfil,
        temCadeado: e.cadeados[w.endereco] !== undefined,
        saldo: conferencia?.saldos[w.endereco] ?? null,
      })),
      transacoes,
      tentativasRecusadas: tentativas,
      resumo: { transacoesMineradas: mineradas, gasTotal: gasTotal.toString(), custoWei: custoWei.toString() },
    }),
  );
  arquivos.push(gravarJson(pasta, "cadastradas.json", { aviso: AVISO, chainId: c.rede.chainId, cadastradas: c.plano.cadastradas }));
  // Os dois arquivos abaixo têm o formato que o scripts/indexador.ts lê (ENDERECOS_ARQUIVO e TENTATIVAS_ARQUIVO).
  arquivos.push(gravarJson(pasta, "tentativas-recusadas.json", tentativas));
  if (enderecos !== null && blocoInicial !== null) {
    arquivos.push(
      gravarJson(pasta, "enderecos.json", {
        rede: { chainId: c.rede.chainId, nome: c.o.nomeDaRede ?? nomeDaRede(c.rede.chainId), explorador: c.o.explorador ?? exploradorDaRede(c.rede.chainId) },
        contratos: enderecos,
        blocoInicial,
      }),
    );
  }
  // Segredos de demonstração: só das carteiras de exemplo, e só depois de a rede confirmar os
  // registros (quem conhece um segredo antes do registro consegue registrar a impressão dele; ADR 0023).
  if (conferencia !== null) {
    arquivos.push(
      gravarJson(pasta, "exemplos.json", {
        aviso: `${AVISO} Os segredos abaixo são de demonstração e vão embutidos no site.`,
        chainId: c.rede.chainId,
        bloco: conferencia.bloco,
        exemplos: c.plano.carteiras
          .filter((w) => w.rotulo !== null)
          .map((w) => ({
            rotulo: w.rotulo,
            carteira: w.endereco,
            segredo: w.cadeado ? campoParaHex(derivarSegredo(c.o.sementeDosSegredos, w.indice, e.cadeados[w.endereco]!.tentativa)) : null,
            saldo: conferencia.saldos[w.endereco],
            rotulosComprovante: [...ROTULOS_DE_COMPROVANTE[w.rotulo!]],
          })),
      }),
    );
  }
  return { arquivos, gasTotal, custoWei, mineradas };
}

// ------------------------------------------------------------------ conferências antes de enviar

/** A fase já terminou, pelo estado? (papeis não envia nada: está sempre em dia.) */
function faseCompleta(c: { plano: Plano; estado: Estado }, fase: Fase): boolean {
  if (fase === "papeis") return true;
  if (fase === "cadeados") {
    return c.plano.carteiras.filter((w) => w.cadeado).every((w) => c.estado.cadeados[w.endereco]?.trocou === w.trocaCadeado);
  }
  const ids = c.plano.passos.filter((p) => p.fase === fase).map((p) => p.id);
  return oQueFalta(ids, c.estado).feitos.length === ids.length;
}

/**
 * Cada fase pedida depende das anteriores (ex.: bloquear antes das movimentações deixaria o plano
 * impossível para sempre). Fase fora de ordem é recusada antes de enviar qualquer coisa.
 * A fase valor depende só dos contratos.
 */
function conferirOrdemDasFases(c: { plano: Plano; estado: Estado }, fases: readonly Fase[]): void {
  for (const f of fases) {
    const antes = f === "valor" ? (["contratos"] as Fase[]) : FASES.slice(0, FASES.indexOf(f)).filter((g) => g !== "valor");
    const faltam = antes.filter((g) => !fases.includes(g) && !faseCompleta(c, g));
    if (faltam.length > 0) {
      throw new Error(
        `a fase ${f} depende ${faltam.length === 1 ? "da fase" : "das fases"} ${faltam.join(", ")}, que ainda não ${faltam.length === 1 ? "terminou" : "terminaram"}. ` +
          `Rode sem --fase, ou inclua ${faltam.length === 1 ? "a que falta" : "as que faltam"}. Nada foi enviado.`,
      );
    }
  }
}

/** Fase de um id de passo (o id começa pela fase). */
const faseDoId = (id: string): Fase => id.slice(0, id.indexOf(":")) as Fase;

/** Os passos fixos da carteira que publica (contratos e fundos) estão todos feitos? */
function passosFixosDoAdminFeitos(plano: Plano, estado: Estado): boolean {
  const ids = plano.passos.filter((p) => p.assinante === plano.admin && p.fase !== "valor").map((p) => p.id);
  return oQueFalta(ids, estado).feitos.length === ids.length;
}

/** Nome legível de uma carteira do plano, para as mensagens. */
function nomeDaCarteira(plano: Plano, de: Endereco): string {
  if (de === plano.admin) return "a carteira que publica, ADMIN";
  if (de === plano.emissor.endereco) return "EMISSOR";
  if (de === plano.compliance.endereco) return "COMPLIANCE";
  return plano.carteiras.find((w) => w.endereco === de)?.nome ?? "";
}

/**
 * Trava de vez (nonce): para cada carteira que o plano controla, as transações dela na rede têm de
 * ser as que o estado registra. Mais transações na rede que no estado: este estado.json é uma cópia
 * velha (os passos que faltam nele já foram minerados) ou outra execução está rodando; continuar
 * repetiria passos. A carteira que publica pode ter transações de fora depois dos passos fixos dela
 * (o snapshot publica a raiz com a mesma chave). Menos transações na rede que passos minerados no
 * estado: um nó atrasado, ou um passo que sumiu da rede; os recibos são lidos de novo.
 *
 * As vezes usadas por transações de fora, conforme os CONFLITOS resolvidos pela pessoa
 * (conflitosResolvidos), contam como usadas. Passo em CONFLITO conta como registro (a vez dele foi
 * usada), mas o setup nem chega aqui com CONFLITO pendente: resolverConflitos para antes.
 */
async function conferirVezes(c: Contexto, estadoNasceuAgora: boolean): Promise<string[]> {
  const perdidos: string[] = [];
  const contas = [c.plano.admin, c.plano.emissor.endereco, c.plano.compliance.endereco, ...c.plano.carteiras.map((w) => w.endereco)];
  const vezes = (address: Endereco, blockTag: "latest" | "pending") =>
    comRetentativa(() => c.rede.publico.getTransactionCount({ address, blockTag }), { oQue: `consultar a vez (nonce) de ${address}` });
  await emLotes(contas, async (de) => {
    const quem = `${de} (${nomeDaCarteira(c.plano, de) || "carteira do plano"})`;
    const e = c.executor.estado;
    const inicial = de === c.plano.admin ? (e.nonceInicialDoAdmin ?? 0) : 0;
    const deFora = vezesDeFora(e, de).length;
    const registros = Object.entries(e.passos).filter(([, r]) => r.de === de);
    let minerados = registros.filter(([, r]) => r.situacao === "minerada").length;
    let rede = await vezes(de, "latest");
    if (rede < inicial + deFora + minerados) {
      for (let i = 0; i < 4 && rede < inicial + deFora + minerados; i++) {
        perdidos.push(...(await c.executor.conferirRecibos(registros.filter(([, r]) => r.situacao === "minerada").map(([id]) => id))));
        minerados = Object.values(c.executor.estado.passos).filter((r) => r.de === de && r.situacao === "minerada").length;
        rede = await vezes(de, "latest");
        if (rede < inicial + deFora + minerados) await new Promise((ok) => setTimeout(ok, c.rede.intervaloMs * 2 ** i));
      }
      if (rede < inicial + deFora + minerados) {
        throw new Error(
          `trava de vez (nonce), carteira ${quem}: o RPC diz que ela fez ${rede} transações em bloco, e o estado.json tem ` +
            `${inicial + deFora + minerados} que precisam estar em bloco (${minerados} passos com recibo conferido agora` +
            `${inicial > 0 ? `, a partir da vez ${inicial}` : ""}${deFora > 0 ? `, mais ${deFora} vezes usadas por transações de fora` : ""}). ` +
            "Causa provável: o RPC está atrasado na contagem de vezes. Nada foi enviado. Se for atraso, a próxima execução passa " +
            "quando o RPC alcançar; se continuar igual com outro RPC, confira a carteira no explorador.",
        );
      }
    }
    const pendentes = await vezes(de, "pending");
    const assinadas = registros.filter(([, r]) => r.situacao === "assinada").length;
    const conflitos = registros.filter(([, r]) => r.situacao === "conflito").map(([id]) => id);
    const todos = inicial + deFora + registros.length;
    const maior = pendentes > rede ? pendentes : rede;
    // Transações pendentes que não são deste setup (vez entre a da rede e a pendente sem passo
    // assinado nela). Para a carteira que publica, que pode ter transações de fora, a vez nova sairia
    // depois delas; se uma delas for descartada, a do setup nunca entra em bloco. Melhor esperar.
    const nossas = new Set(registros.filter(([, r]) => r.situacao === "assinada").map(([, r]) => r.nonce));
    let pendentesDeFora = 0;
    for (let n = rede; n < pendentes; n++) if (!nossas.has(n)) pendentesDeFora++;
    if (pendentesDeFora > 0 && de === c.plano.admin && passosFixosDoAdminFeitos(c.plano, e)) {
      throw new Error(
        `a carteira ${quem} tem ${pendentesDeFora} transações pendentes que não são deste setup (na rede: ${rede} em bloco, ${pendentes} contando as pendentes). ` +
          "Espere elas entrarem em bloco, ou saírem da fila, e rode de novo. Nada foi enviado.",
      );
    }
    if (maior > todos && !(de === c.plano.admin && passosFixosDoAdminFeitos(c.plano, e))) {
      const causas: string[] = [];
      if (conflitos.length > 0) causas.push(`há passo em CONFLITO para esta carteira (${conflitos.join(", ")}): resolva-o primeiro (veja a mensagem de CONFLITO)`);
      if (estadoNasceuAgora) {
        causas.push(
          "este é um estado novo, e a carteira já foi usada: o estado.json de uma execução anterior se perdeu, ou a frase SETUP_MNEMONIC " +
            "(ou a chave de quem publica) já foi usada em outro lugar. Use o estado.json da execução anterior, ou outra frase",
        );
      } else {
        causas.push(
          "este estado.json é uma cópia velha, de antes de passos que já foram minerados: use o estado.json mais recente " +
            "(o do repositório, se foi commitado logo depois da última execução)",
        );
        causas.push("outra execução do setup, com outra pasta de saída, está usando as mesmas carteiras");
        causas.push("alguém enviou transações com esta carteira por fora do setup");
      }
      throw new Error(
        `trava de vez (nonce), carteira ${quem}: na rede ela tem ${rede} transações em bloco e ${pendentes} contando as pendentes; ` +
          `o estado.json registra ${todos} (${minerados} mineradas, ${assinadas} assinadas sem recibo` +
          `${conflitos.length > 0 ? `, ${conflitos.length} em CONFLITO` : ""}` +
          `${inicial > 0 ? `, a partir da vez ${inicial}` : ""}${deFora > 0 ? `, ${deFora} usadas por transações de fora` : ""}). ` +
          `A rede tem ${maior - todos} a mais, que o estado não conhece. Continuar repetiria passos. Causas prováveis: ${causas.join("; ou ")}. ` +
          "Nada foi enviado. Rodar de novo do mesmo jeito dá o mesmo resultado.",
      );
    }
  });
  return perdidos;
}

/**
 * Orçamento antes de enviar: o gás que falta (tabela calibrada pela rede), o preço máximo desta
 * execução e o quanto a carteira que publica precisa ter. Recusa se ela não tiver.
 */
async function orcar(c: Contexto, fases: readonly Fase[]): Promise<Relatorio["orcamento"]> {
  const e = c.executor.estado;
  // A fase valor publica (e, com --preco-errado, corrige) o valor de uma foto: no pior caso, os dois.
  const gasDoValor = fases.includes("valor") ? gasPrevisto("publicarValor", c.calibracao) + gasPrevisto("corrigirValor", c.calibracao) : 0n;
  // Só os passos das fases pedidas contam para quem publica; as carteiras de teste, se a fase fundos for rodar, recebem para todos os seus.
  const planoDasFases: Plano = { ...c.plano, passos: c.plano.passos.filter((p) => fases.includes(p.fase)) };
  const gasDoAdmin = (gasQueFalta({ ...planoDasFases, carteiras: [] }, e, { calibracao: c.calibracao }).get(c.plano.admin) ?? 0n) + gasDoValor;
  let gasTotal = gasDoAdmin;
  let paraCarteiras = 0n;
  let gasDasRecargas = 0n;
  if (fases.includes("fundos")) {
    const gas = gasQueFalta(c.plano, e, { calibracao: c.calibracao });
    const atuais = await saldos(c, [...gas.keys()].filter((x) => x !== c.plano.admin));
    // Passo da fase fundos de cada carteira: se já foi feito, o que faltar vai numa recarga.
    const passoDeFundos = new Map(c.plano.passos.filter((p) => p.tipo === "fundos").map((p) => [(p as { para: Endereco }).para, p.id]));
    let recargas = 0n;
    for (const [de, g] of gas) {
      if (de === c.plano.admin) continue;
      gasTotal += g;
      const minimo = minimoDe(c, de);
      const falta = weiQueFalta({ gas: g, precoMaximo: c.precoMaximo, saldo: atuais.get(de)!, ...(minimo === undefined ? {} : { minimo }) });
      paraCarteiras += falta;
      const passo = passoDeFundos.get(de);
      if (falta > 0n && (passo === undefined || situacaoDoPasso(e, passo) === "feito")) recargas++;
    }
    // O abastecimento do plano já está no gás de quem publica (passos da fase fundos). A recarga, não:
    // é uma transação a mais de quem publica para cada carteira já abastecida que precisa de mais.
    gasDasRecargas = recargas * gasPrevisto("fundos", c.calibracao);
    gasTotal += gasDasRecargas;
  }
  const weiDoAdmin = (gasDoAdmin + gasDasRecargas) * c.precoMaximo + paraCarteiras;
  const saldo = await comRetentativa(() => c.rede.publico.getBalance({ address: c.plano.admin }), { oQue: "consultar o saldo de quem publica" });
  c.log(
    `orçamento: até ${gasTotal} de gás nos passos que faltam, a até ${c.precoMaximo} wei por gás: até ${emEth(gasTotal * c.precoMaximo)}. ` +
      `A carteira que publica precisa de até ${emEth(weiDoAdmin)} (${emEth((gasDoAdmin + gasDasRecargas) * c.precoMaximo)} para os passos dela` +
      `${gasDasRecargas > 0n ? `, recargas incluídas,` : ""} e ` +
      `${emEth(paraCarteiras)} para abastecer as carteiras de teste) e tem ${emEth(saldo)}.`,
  );
  if (saldo < weiDoAdmin) {
    throw new Error(
      `faltam fundos: a carteira que publica (${c.plano.admin}) tem ${emEth(saldo)} e este plano pode precisar de ${emEth(weiDoAdmin)} ` +
        `(gás a até ${c.precoMaximo} wei). Nada foi enviado. Abasteça a carteira no faucet, ou espere o gás baixar ` +
        "(o preço máximo padrão é 3x a taxa-base, no mínimo 1 gwei; --preco-maximo-wei muda).",
    );
  }
  return { gas: gasTotal.toString(), precoMaximo: c.precoMaximo.toString(), weiMaximo: (gasTotal * c.precoMaximo).toString(), weiDoAdmin: weiDoAdmin.toString() };
}

// ------------------------------------------------------------------ entrada

/**
 * Roda o setup. Erros e mensagens nunca levam a URL do RPC (ela pode ter chave de API dentro).
 */
export async function executarSetup(o: OpcoesDoSetup): Promise<Relatorio> {
  const urls = [o.url, o.urlReserva];
  const logOriginal = o.log ?? ((m: string) => console.log(m));
  const log = (m: string) => logOriginal(ocultarUrls(m, urls));
  try {
    return await executarSetupSemProtecao({ ...o, log });
  } catch (erro) {
    throw erroSemUrls(erro, urls);
  }
}

async function executarSetupSemProtecao(o: OpcoesDoSetup & { log: (m: string) => void }): Promise<Relatorio> {
  const inicio = Date.now();
  const log = o.log;

  // Antes de tudo, sem tocar a rede: a rede está na lista, a confirmação bate, a semente serve.
  conferirRedePermitida(o.chainId);
  if (o.chainId !== CHAIN_ID_ANVIL && o.redePublicaConfirmada !== o.chainId) {
    throw new Error(
      `a rede ${o.chainId} não é o Anvil local (${CHAIN_ID_ANVIL}). Para rodar o setup numa rede pública, ` +
        `confirme com --confirmo-rede ${o.chainId}. Nada foi enviado.`,
    );
  }
  conferirSemente(o.sementeDosSegredos, o.chainId !== CHAIN_ID_ANVIL);
  conferirContasNaoPublicas(o.mnemonico, o.chaveDoAdmin, ehRedePublica(o.chainId));
  // Resolver um CONFLITO pode assinar o passo de novo. Em rede pública, só com dois RPCs diferentes:
  // a conferência é feita em cada um, sozinho, e um nó só (atrasado, ou com defeito) decidiria tudo.
  if (o.resolverConflito !== undefined && ehRedePublica(o.chainId)) {
    const reserva = o.urlReserva?.trim() ?? "";
    if (reserva === "") {
      throw new Error(
        `--resolver-conflito em rede pública (${nomeDaRede(o.chainId)}) precisa de dois RPCs diferentes: o principal e a reserva ` +
          "(SEPOLIA_RPC_URL e SEPOLIA_RPC_URL_RESERVA, ou SETUP_RPC_URL e SETUP_RPC_URL_RESERVA). O hash informado é conferido em cada " +
          "um, sozinho; com um nó só, um RPC atrasado ou com defeito decidiria se o passo é assinado de novo. Nada foi enviado.",
      );
    }
    if (mesmaUrl(reserva, o.url)) {
      throw new Error(
        "--resolver-conflito em rede pública precisa de dois RPCs DIFERENTES, e a reserva é a mesma URL do principal. Use um RPC de " +
          "outro provedor na reserva. Nada foi enviado.",
      );
    }
  }
  // A fase valor é opcional e só roda quando pedida: no dia a dia, quem publica o valor da foto é o
  // snapshot, junto com a raiz.
  const fases = o.fases ?? FASES.filter((f) => f !== "valor" || o.valor !== undefined);
  if (fases.includes("valor") && o.valor === undefined) throw new Error("a fase valor precisa do número da foto: informe --snapshot <n>");
  for (const f of fases) if (!FASES.includes(f)) throw new Error(`fase desconhecida: ${String(f)}. As fases são: ${FASES.join(", ")}`);
  const teto = o.tetoDoGasWei ?? TETO_DO_GAS_PADRAO;
  if (o.precoMaximoWei !== undefined && (o.precoMaximoWei <= 0n || o.precoMaximoWei > teto)) {
    throw new Error(`--preco-maximo-wei precisa ser maior que zero e até o teto (${teto} wei): ${o.precoMaximoWei}`);
  }

  const contaDoAdmin = privateKeyToAccount(o.chaveDoAdmin);
  const plano = montarPlano({
    mnemonico: o.mnemonico,
    admin: contaDoAdmin.address,
    ...(o.nCarteiras === undefined ? {} : { nCarteiras: o.nCarteiras }),
    ...(o.weiPorCarteira === undefined ? {} : { weiPorCarteira: o.weiPorCarteira }),
    ...(o.weiPorPapel === undefined ? {} : { weiPorPapel: o.weiPorPapel }),
    ...(o.precoCotaUSD6 === undefined ? {} : { precoCotaUSD6: o.precoCotaUSD6 }),
    ...(o.cambioBRLporUSD6 === undefined ? {} : { cambioBRLporUSD6: o.cambioBRLporUSD6 }),
  });
  const derivar = criarDerivador(o.mnemonico);
  const contas = new Map<Endereco, LocalAccount>([
    [plano.admin, contaDoAdmin],
    [plano.emissor.endereco, derivar(plano.emissor.indice)],
    [plano.compliance.endereco, derivar(plano.compliance.indice)],
    ...plano.carteiras.map((w) => [w.endereco, derivar(w.indice)] as [Endereco, LocalAccount]),
  ]);

  const artefatos = lerArtefatos(o.pastaDosContratos);
  const rede = await abrirRede({ url: o.url, urlReserva: o.urlReserva, chainIdEsperado: o.chainId, intervaloMs: o.intervaloMs, esperaMaximaMs: o.esperaMaximaMs });

  // Uma execução por vez nesta pasta: duas assinariam os mesmos passos.
  const trava = travarPasta(o.pastaDeSaida);
  try {
    return await executarTravado(o, { inicio, log, fases, teto, plano, contas, artefatos, rede, trava });
  } finally {
    trava();
  }
}

async function executarTravado(
  o: OpcoesDoSetup,
  x: {
    inicio: number;
    log: (m: string) => void;
    fases: readonly Fase[];
    teto: bigint;
    plano: Plano;
    contas: Map<Endereco, LocalAccount>;
    artefatos: Artefatos;
    rede: Rede;
    trava: Trava;
  },
): Promise<Relatorio> {
  const { inicio, log, fases, teto, plano, contas, artefatos, rede, trava } = x;
  // A assinatura inclui a rede, o código dos contratos e a impressão da semente (nunca a semente):
  // recompilar um contrato diferente ou trocar a semente também muda o cenário.
  const partes: PartesDaAssinatura = {
    cenario: assinaturaDoPlano(plano),
    rede: String(rede.chainId),
    contratos: keccak256(stringToBytes(Object.values(artefatos).map((a) => keccak256(a.bytecode)).join("|"))),
    semente: impressaoDaSemente(o.sementeDosSegredos),
  };
  const assinatura = keccak256(stringToBytes(JSON.stringify(partes)));
  const arquivoDoEstado = join(o.pastaDeSaida, "estado.json");
  if (o.recomecar === true) {
    if (!rede.local) throw new Error("--recomecar só vale no Anvil local: em rede pública o estado.json é o registro do que já foi publicado");
    if (existsSync(arquivoDoEstado)) {
      renameSync(arquivoDoEstado, join(o.pastaDeSaida, "estado.anterior.json"));
      rmSync(join(o.pastaDeSaida, "exemplos.json"), { force: true }); // os segredos antigos não valem para os contratos novos
      log("setup: estado antigo guardado em estado.anterior.json; começando do zero");
    }
  }
  const lido = lerEstado(arquivoDoEstado);
  let estado: Estado;
  if (lido === null) {
    // A vez inicial de quem publica sai das transações EM BLOCO. Pendentes de fora, se descartadas
    // depois, deixariam um buraco na vez e as transações do setup nunca entrariam: espera assentar.
    const [emBloco, comPendentes] = await Promise.all(
      (["latest", "pending"] as const).map((blockTag) =>
        comRetentativa(() => rede.publico.getTransactionCount({ address: plano.admin, blockTag }), { oQue: "consultar a vez (nonce) de quem publica" }),
      ),
    );
    if (comPendentes! > emBloco!) {
      throw new Error(
        `a carteira que publica (${plano.admin}) tem ${comPendentes! - emBloco!} transações pendentes, de fora do setup (na rede: ${emBloco} em bloco, ` +
          `${comPendentes} contando as pendentes). Espere elas entrarem em bloco, ou saírem da fila, e rode de novo. Nada foi enviado nem gravado.`,
      );
    }
    estado = estadoNovo(rede.chainId, assinatura, { partes, nonceInicialDoAdmin: emBloco! });
  } else {
    estado = conferirEstado(lido, rede.chainId, assinatura, partes);
  }
  // O estado fala desta rede mesmo? Um Anvil reiniciado tem o mesmo chainId e nenhuma das transações.
  const primeira = Object.entries(estado.passos)
    .filter(([, r]) => r.situacao === "minerada")
    .sort(([, a], [, b]) => (a.bloco ?? 0) - (b.bloco ?? 0))[0];
  if (primeira !== undefined) {
    const [id, registro] = primeira;
    let achada = false;
    for (let i = 0; i < 4 && !achada; i++) {
      if (i > 0) await new Promise((ok) => setTimeout(ok, rede.intervaloMs * 2 ** i));
      achada = await comRetentativa(
        async () => {
          try {
            return (await rede.publico.getTransactionReceipt({ hash: registro.hash })) !== null;
          } catch (erro) {
            if (erro instanceof TransactionReceiptNotFoundError) return false;
            throw erro;
          }
        },
        { oQue: "conferir se o estado é desta rede" },
      );
    }
    if (!achada) {
      throw new Error(
        `o estado.json registra o passo ${id} na transação ${registro.hash}, e ela não existe nesta rede. ` +
          (rede.local
            ? "O Anvil foi reiniciado? Rode de novo com --recomecar para guardar o estado antigo e começar do zero."
            : "Confira se o RPC é da rede certa e se está em dia (use outro RPC). Nada foi enviado."),
      );
    }
  }
  conferirOrdemDasFases({ plano, estado }, fases);

  // Preço máximo desta execução: vai nas transações e no orçamento de cada carteira.
  const base = (await comRetentativa(() => rede.publico.getBlock(), { oQue: "consultar o último bloco" })).baseFeePerGas ?? 0n;
  const precoMaximo = o.precoMaximoWei ?? precoMaximoPadrao(base, teto);
  if (base >= precoMaximo) {
    throw new Error(
      `a taxa-base da rede (${base} wei) já passou do preço máximo (${precoMaximo} wei, teto ${teto} wei). Nada foi enviado. ` +
        "Espere o gás baixar ou aumente --teto-gas-wei / --preco-maximo-wei.",
    );
  }
  // Calibração da tabela de gás pela rede: duas simulações que valem a qualquer momento. Se uma
  // falhar (ex.: quem publica ainda sem saldo para simular o envio de 1 wei), fica a tabela.
  const estimar = (chamada: Parameters<Rede["publico"]["estimateGas"]>[0], oQue: string) =>
    comRetentativa(() => rede.publico.estimateGas(chamada), { oQue, tentativas: 2 }).catch(() => null);
  const aoVivo = {
    publicarCotaToken: await estimar(
      { account: plano.admin, data: encodeDeployData({ abi: artefatos.CotaToken.abi, bytecode: artefatos.CotaToken.bytecode, args: [plano.admin, plano.emissor.endereco, plano.compliance.endereco] }) },
      "estimar a publicação do CotaToken",
    ),
    fundosContaNova: await estimar({ account: plano.admin, to: privateKeyToAccount(keccak256(stringToBytes(`conta-nova|${Date.now()}`))).address, value: 1n }, "estimar o envio a uma conta nova"),
  };
  const calibracao = calibrar(aoVivo);
  log(
    `setup: gás estimado agora pela rede: publicar o CotaToken ${aoVivo.publicarCotaToken ?? "(sem estimativa)"}, mandar 1 wei a uma conta nova ` +
      `${aoVivo.fundosContaNova ?? "(sem estimativa)"}; tabela ${calibracao.num === calibracao.den ? "sem ajuste" : `ajustada em ${calibracao.num}/${calibracao.den}`}`,
  );

  const executor: Executor = new Executor({
    rede,
    contas,
    estado,
    // Antes de cada gravação (e cada envio vem depois de uma): a trava ainda é desta execução?
    gravar: (e) => {
      trava.conferir();
      gravarEstado(arquivoDoEstado, e);
    },
    precoMaximo,
    tetoDoGasWei: teto,
    confirmacoes: o.confirmacoes ?? (rede.local ? 0 : 1),
    vezInicial: new Map([[plano.admin, estado.nonceInicialDoAdmin ?? 0]]),
    aceitaVezesDeFora: (de: Endereco): boolean => de === plano.admin && passosFixosDoAdminFeitos(plano, executor.estado),
    explorador: o.explorador ?? exploradorDaRede(rede.chainId),
    nomeDaCarteira: (de) => nomeDaCarteira(plano, de),
    log,
    ganchos: o.ganchos,
  });
  if (lido === null) executor.atualizar(estado); // o estado novo vai para o disco já com a vez inicial de quem publica
  const c: Contexto = { o, plano, rede, artefatos, executor, log, precoMaximo, calibracao };

  log(`setup: rede ${rede.chainId} (${nomeDaRede(rede.chainId)}), ${plano.carteiras.length} carteiras, quem publica ${plano.admin}`);
  log(lido === null ? "setup: primeira execução nesta rede" : `setup: continuando de ${arquivoDoEstado}`);

  // CONFLITOS de execuções anteriores, antes de tudo: cada um é procurado de novo em cada RPC.
  // Sobrando algum, para aqui, sem enviar nada.
  await executor.resolverConflitos(o.resolverConflito);

  // Trava de vez (nonce), antes de enviar qualquer coisa.
  const sumidos = await conferirVezes(c, lido === null);
  const foraDasFases = sumidos.filter((id) => !fases.includes(faseDoId(id)));
  if (foraDasFases.length > 0) {
    throw new Error(
      `${foraDasFases.length} passos minerados sumiram da rede (${foraDasFases.join(", ")}), de fases que não foram pedidas. ` +
        "Rode o setup sem --fase para reenviá-los (com a mesma vez, sem repetir nada). Nada foi enviado.",
    );
  }
  if (sumidos.length > 0) log(`setup: ${sumidos.length} passos sumiram da rede e vão ser reassinados com a mesma vez: ${sumidos.join(", ")}`);
  const orcamento = await orcar(c, fases);

  let conferencia: Conferencia | null = null;
  let saidas: ReturnType<typeof gravarSaidas>;
  try {
    for (let volta = 0; ; volta++) {
      for (const fase of FASES) {
        if (!fases.includes(fase)) continue;
        const antes = executor.enviadas;
        log(`fase ${fase}${volta > 0 ? " (de novo, para os passos que sumiram da rede)" : ""}:`);
        await IMPLEMENTACAO[fase](c);
        const n = executor.enviadas - antes;
        log(`  ${n} ${n === 1 ? "transação enviada" : "transações enviadas"} nesta fase`);
      }
      // Conferência final: o recibo de cada passo minerado é lido de novo. Passo que sumiu da rede
      // volta a esperar recibo e as fases rodam de novo, uma vez (reassinatura com a mesma vez).
      const mineradas = Object.entries(executor.estado.passos).filter(([, r]) => r.situacao === "minerada").map(([id]) => id);
      const perdidos = await executor.conferirRecibos(mineradas);
      if (perdidos.length === 0) break;
      const fora = perdidos.filter((id) => !fases.includes(faseDoId(id)));
      if (volta >= 1 || fora.length > 0) {
        throw new Error(
          `${perdidos.length} passos minerados sumiram da rede na conferência final (${perdidos.join(", ")}). ` +
            "Eles estão marcados no estado.json para serem reassinados com a mesma vez: rode o setup de novo, sem --fase.",
        );
      }
      log(`conferência: ${perdidos.length} passos sumiram da rede; rodando as fases de novo para reenviá-los`);
    }
    if (cenarioCompleto(c)) {
      conferencia = await conferirNaRede(c);
      log(
        `conferência: saldos, bloqueios e cadeados batem com o plano no bloco ${conferencia.bloco}; ` +
          `${conferencia.grupos.sessentaMil} cadeados com pelo menos R$ 60 mil e ${conferencia.grupos.umMilhao} com mais de R$ 1 milhão`,
      );
    } else {
      log("conferência: o cenário ainda não está completo (faltam fases); exemplos.json só sai depois dos cadeados conferidos");
    }
  } finally {
    // Mesmo quando uma fase falha, o que já foi feito fica visível nas saídas.
    saidas = gravarSaidas(c, conferencia);
    log(`setup: ${executor.enviadas} transações enviadas nesta execução; ${saidas.mineradas} mineradas no total, ${saidas.gasTotal} de gás`);
    log(`setup: arquivos em ${o.pastaDeSaida}`);
  }
  return {
    chainId: rede.chainId,
    transacoesEnviadas: executor.enviadas,
    orcamento,
    transacoesNoEstado: saidas.mineradas,
    gasTotal: saidas.gasTotal.toString(),
    custoWei: saidas.custoWei.toString(),
    duracaoMs: Date.now() - inicio,
    conferido: conferencia !== null,
    grupos: conferencia?.grupos ?? null,
    arquivos: saidas.arquivos,
  };
}
