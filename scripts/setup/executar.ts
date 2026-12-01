// Execução do setup: junta o plano (plano.ts), o estado (estado.ts) e o envio (executor.ts) e
// roda as fases em ordem. Chamado pelo scripts/setup.ts (linha de comando) e pelos testes.
//
// Cada fase é escrita como se rodasse do zero: quem evita repetir transação é o executor, que
// devolve o registro do estado quando o passo já foi minerado. Por isso dá para interromper em
// qualquer ponto e rodar de novo.
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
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
import { criarDerivador } from "./contas";
import { lerArtefatos, SELETOR_CARTEIRA_BLOQUEADA, type Artefatos, type NomeDoContrato } from "./contratos";
import { conferirEstado, estadoNovo, gravarEstado, lerEstado, oQueFalta, situacaoDoPasso, type Estado } from "./estado";
import { Executor, type Ganchos, type Pedido } from "./executor";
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
import { abrirRede, CHAIN_ID_ANVIL, comRetentativa, dadosDoRevert, type Rede } from "./rede";
import { derivarSegredo } from "./segredos";

export const AVISO = "DADOS FICTÍCIOS, só rede de teste. Nada aqui é investimento real.";
export const FONTE_DAS_TENTATIVAS = "script de setup";
/** Limite de gás fixo das tentativas recusadas: sem ele, a estimativa falha e a transação nem seria enviada. */
export const GAS_DA_TENTATIVA_PADRAO = 120_000n;
/** 50 gwei. Acima disso o setup não envia nada. */
export const TETO_DO_GAS_PADRAO = 50_000_000_000n;
const MAX_RODADAS_DE_CADEADO = 6;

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
  weiPorCarteira?: string | undefined;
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
  gasDaTentativa?: bigint | undefined;
  tetoDoGasWei?: bigint | undefined;
  /** Blocos de espera depois de cada recibo. Padrão: 0 no Anvil, 1 em rede pública. */
  confirmacoes?: number | undefined;
  intervaloMs?: number | undefined;
  esperaMaximaMs?: number | undefined;
  /**
   * Só no Anvil: guarda o estado antigo como estado.anterior.json e começa do zero. Serve para
   * quando o Anvil foi reiniciado e o estado.json fala de uma rede que não existe mais.
   */
  recomecar?: boolean | undefined;
  log?: ((mensagem: string) => void) | undefined;
  ganchos?: Ganchos | undefined;
};

export type Relatorio = {
  chainId: number;
  /** Transações transmitidas NESTA execução. Zero quando não havia nada a fazer. */
  transacoesEnviadas: number;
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

function pedidoDoPasso(c: Contexto, passo: Passo): Pedido {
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
    case "fundos":
      return { ...comum, para: passo.para, dados: "0x", valor: BigInt(passo.wei) };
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
      return { ...comum, para: cota(), dados, gas: c.o.gasDaTentativa ?? GAS_DA_TENTATIVA_PADRAO, esperado: "reverted" };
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
async function rodarPassos(c: Contexto, passos: readonly Passo[]): Promise<void> {
  for (let i = 0; i < passos.length; ) {
    const lote = passos[i]!.lote;
    let fim = i + 1;
    if (lote !== null) while (fim < passos.length && passos[fim]!.lote === lote) fim++;
    const grupo = passos.slice(i, fim);
    await c.executor.garantir(grupo.map((p) => pedidoDoPasso(c, p)), { mesmoBloco: lote !== null });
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

async function faseFundos(c: Contexto): Promise<void> {
  const passos = daFase(c, "fundos");
  const falta = passos
    .filter((p) => situacaoDoPasso(c.executor.estado, p.id) === "novo")
    .reduce((soma, p) => soma + (p.tipo === "fundos" ? BigInt(p.wei) : 0n), 0n);
  if (falta > 0n) {
    const saldo = await comRetentativa(() => c.rede.publico.getBalance({ address: c.plano.admin }), { oQue: "consultar o saldo de quem publica" });
    if (saldo < falta) {
      throw new Error(
        `faltam fundos: a distribuição pede ${falta} wei e a carteira ${c.plano.admin} tem ${saldo} wei. ` +
          "Nada foi enviado. Abasteça a carteira ou diminua SETUP_WEI_POR_CARTEIRA e SETUP_WEI_POR_PAPEL.",
      );
    }
  }
  await rodarPassos(c, passos);
}

/** Simula a tentativa com eth_call: ela PRECISA ser recusada com CarteiraBloqueada(carteira esperada). */
async function simularRecusa(c: Contexto, passo: Extract<Passo, { tipo: "tentativa" }>, pedido: Pedido): Promise<void> {
  const dados = await comRetentativa(
    async () => {
      try {
        await c.rede.publico.call({ account: pedido.de, to: pedido.para, data: pedido.dados });
        return null;
      } catch (erro) {
        const d = dadosDoRevert(erro);
        if (d === null) throw erro; // falha de rede: insiste
        return d;
      }
    },
    { oQue: `simular o passo ${passo.id}` },
  );
  if (dados === null) throw new Error(`passo ${passo.id}: a simulação PASSOU, e a transação deveria ser recusada. Nada foi enviado.`);
  const seletor = dados.slice(0, 10).toLowerCase();
  const carteira = `0x${dados.slice(34, 74)}`.toLowerCase();
  if (seletor !== SELETOR_CARTEIRA_BLOQUEADA || carteira !== passo.bloqueada) {
    throw new Error(
      `passo ${passo.id}: a simulação foi recusada por outro motivo (${dados.slice(0, 74)}), e o esperado era ` +
        `CarteiraBloqueada(${passo.bloqueada}). Nada foi enviado.`,
    );
  }
}

async function faseTentativas(c: Contexto): Promise<void> {
  for (const passo of daFase(c, "tentativas")) {
    if (passo.tipo !== "tentativa") continue;
    const pedido = pedidoDoPasso(c, passo);
    // O motivo é lido agora, na hora do envio: dias depois o RPC pode não ter mais o estado
    // daquele bloco para repetir a chamada (ADR 0026, item 7).
    if (situacaoDoPasso(c.executor.estado, passo.id) !== "feito") await simularRecusa(c, passo, pedido);
    const [r] = await c.executor.garantir([pedido]);
    if (c.executor.estado.tentativasRecusadas[passo.id] === undefined) {
      const tentativa: TentativaRecusada = {
        txHash: r!.hash,
        bloco: r!.bloco!,
        timestamp: r!.timestamp!,
        de: passo.de,
        para: passo.para,
        quantidade: passo.quantidade,
        carteira: passo.bloqueada,
        motivo: "CARTEIRA_BLOQUEADA",
        fonte: FONTE_DAS_TENTATIVAS,
      };
      const e = c.executor.estado;
      c.executor.atualizar({ ...e, tentativasRecusadas: { ...e.tentativasRecusadas, [passo.id]: tentativa } });
    }
    c.log(`  recusada como esperado: ${passo.id} (${r!.hash})`);
  }
}

const ZERO_32 = /^0x0+$/;

/**
 * Registra o cadeado de cada carteira, com a chave dela, e faz a troca de cadeado de quem troca.
 * Se a impressão já estiver usada (alguém copiou a transação pendente, ADR 0023), deriva outro
 * segredo e tenta de novo. Os segredos nunca são gravados aqui: só a impressão, que é pública.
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
          t++; // este registro foi recusado: a impressão foi usada antes por outra carteira
          continue;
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
        aEnviar.push({
          id: idRegistrar(w, t),
          de: w.endereco,
          para: cadeados,
          dados: dadosDaChamada(c, "Cadeados", "registrar", [impressao]),
          gas: 150_000n, // fixo: se alguém registrar a impressão antes, a estimativa falharia e o passo nem seria enviado
          esperado: "qualquer",
        });
        break;
      }
    }
    for (let i = 0; i < aEnviar.length; i += 8) await c.executor.garantir(aEnviar.slice(i, i + 8), { mesmoBloco: true });
  }

  // 2. Troca de cadeado: a impressão antiga sai das próximas fotos; vale o segredo novo.
  const tentativaFinal = new Map(tentativaDoRegistro);
  for (const w of comCadeado.filter((x) => x.trocaCadeado)) {
    for (let t = tentativaDoRegistro.get(w.endereco)! + 1; ; t++) {
      if (t > tentativaDoRegistro.get(w.endereco)! + MAX_RODADAS_DE_CADEADO) throw new Error(`a carteira ${w.nome} não conseguiu trocar de cadeado`);
      const nova = await impressaoHex(w, t);
      const registro = passo(idTrocar(w, t));
      if (registro?.situacao === "minerada" && registro.status !== "success") continue;
      if (registro === undefined) {
        const atual = await consultar<Hex>(c, "Cadeados", "impressaoDe", [w.endereco]);
        if (atual.toLowerCase() === nova.toLowerCase()) {
          tentativaFinal.set(w.endereco, t); // já trocado, e o estado não sabia
          break;
        }
        if (await consultar<boolean>(c, "Cadeados", "impressaoUsada", [nova])) continue;
      }
      const [r] = await c.executor.garantir([
        { id: idTrocar(w, t), de: w.endereco, para: cadeados, dados: dadosDaChamada(c, "Cadeados", "trocarCadeado", [nova]), gas: 150_000n, esperado: "qualquer" },
      ]);
      if (r!.status === "success") {
        tentativaFinal.set(w.endereco, t);
        break;
      }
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
    // Grupo de anonimato como o snapshot conta: cadeado registrado e saldo maior que zero (ADR 0023).
    if (temCadeado && saldo > 0n) {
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
  mkdirSync(pasta, { recursive: true });
  const caminho = join(pasta, nome);
  writeFileSync(caminho, JSON.stringify(conteudo, null, 2) + "\n");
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
        rede: { chainId: c.rede.chainId, nome: c.o.nomeDaRede ?? (c.rede.local ? "Anvil" : "Sepolia"), explorador: c.o.explorador ?? "" },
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

// ------------------------------------------------------------------ entrada

export async function executarSetup(o: OpcoesDoSetup): Promise<Relatorio> {
  const inicio = Date.now();
  const log = o.log ?? ((m: string) => console.log(m));

  if (o.chainId !== CHAIN_ID_ANVIL && o.redePublicaConfirmada !== o.chainId) {
    throw new Error(
      `a rede ${o.chainId} não é o Anvil local (${CHAIN_ID_ANVIL}). Para rodar o setup numa rede pública, ` +
        `confirme com --confirmo-rede ${o.chainId}. Nada foi enviado.`,
    );
  }
  if (o.chainId !== CHAIN_ID_ANVIL && o.sementeDosSegredos.trim().length < 16) {
    throw new Error("em rede pública, SETUP_SEGREDO_SEMENTE precisa ter pelo menos 16 caracteres (quem adivinha a semente refaz todos os segredos)");
  }
  // A fase valor é opcional e só roda quando pedida: no dia a dia, quem publica o valor da foto é o
  // snapshot, junto com a raiz.
  const fases = o.fases ?? FASES.filter((f) => f !== "valor" || o.valor !== undefined);
  if (fases.includes("valor") && o.valor === undefined) throw new Error("a fase valor precisa do número da foto: informe --snapshot <n>");
  for (const f of fases) if (!FASES.includes(f)) throw new Error(`fase desconhecida: ${String(f)}. As fases são: ${FASES.join(", ")}`);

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
  derivarSegredo(o.sementeDosSegredos, 0, 0); // recusa semente vazia antes de qualquer envio
  const derivar = criarDerivador(o.mnemonico);
  const contas = new Map<Endereco, LocalAccount>([
    [plano.admin, contaDoAdmin],
    [plano.emissor.endereco, derivar(plano.emissor.indice)],
    [plano.compliance.endereco, derivar(plano.compliance.indice)],
    ...plano.carteiras.map((w) => [w.endereco, derivar(w.indice)] as [Endereco, LocalAccount]),
  ]);

  const artefatos = lerArtefatos(o.pastaDosContratos);
  const rede = await abrirRede({ url: o.url, urlReserva: o.urlReserva, chainIdEsperado: o.chainId, intervaloMs: o.intervaloMs, esperaMaximaMs: o.esperaMaximaMs });

  // A assinatura inclui a rede e o código dos contratos: recompilar um contrato diferente também muda o cenário.
  const assinatura = keccak256(
    stringToBytes([assinaturaDoPlano(plano), rede.chainId, ...Object.values(artefatos).map((a) => keccak256(a.bytecode))].join("|")),
  );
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
  const estado = lido === null ? estadoNovo(rede.chainId, assinatura) : conferirEstado(lido, rede.chainId, assinatura);
  // O estado fala desta rede mesmo? Um Anvil reiniciado tem o mesmo chainId e nenhuma das transações.
  const primeira = Object.entries(estado.passos)
    .filter(([, r]) => r.situacao === "minerada")
    .sort(([, a], [, b]) => (a.bloco ?? 0) - (b.bloco ?? 0))[0];
  if (primeira !== undefined) {
    const [id, registro] = primeira;
    const achada = await comRetentativa(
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
    if (!achada) {
      throw new Error(
        `o estado.json registra o passo ${id} na transação ${registro.hash}, e ela não existe nesta rede. ` +
          (rede.local
            ? "O Anvil foi reiniciado? Rode de novo com --recomecar para guardar o estado antigo e começar do zero."
            : "Confira o RPC. Nada foi enviado."),
      );
    }
  }

  const executor = new Executor({
    rede,
    contas,
    estado,
    gravar: (e) => gravarEstado(arquivoDoEstado, e),
    tetoDoGasWei: o.tetoDoGasWei ?? TETO_DO_GAS_PADRAO,
    confirmacoes: o.confirmacoes ?? (rede.local ? 0 : 1),
    log,
    ganchos: o.ganchos,
  });
  const c: Contexto = { o, plano, rede, artefatos, executor, log };

  log(`setup: rede ${rede.chainId}${rede.local ? " (Anvil local)" : ""}, ${plano.carteiras.length} carteiras, quem publica ${plano.admin}`);
  log(lido === null ? "setup: primeira execução nesta rede" : `setup: continuando de ${arquivoDoEstado}`);

  let conferencia: Conferencia | null = null;
  let saidas: ReturnType<typeof gravarSaidas>;
  try {
    for (const fase of FASES) {
      if (!fases.includes(fase)) continue;
      const antes = executor.enviadas;
      log(`fase ${fase}:`);
      await IMPLEMENTACAO[fase](c);
      const n = executor.enviadas - antes;
      log(`  ${n} ${n === 1 ? "transação enviada" : "transações enviadas"} nesta fase`);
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
    transacoesNoEstado: saidas.mineradas,
    gasTotal: saidas.gasTotal.toString(),
    custoWei: saidas.custoWei.toString(),
    duracaoMs: Date.now() - inicio,
    conferido: conferencia !== null,
    grupos: conferencia?.grupos ?? null,
    arquivos: saidas.arquivos,
  };
}
