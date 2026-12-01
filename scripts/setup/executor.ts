// Envio de transações do setup, com estado gravado a cada passo (ver estado.ts).
//
// Regras, para nunca repetir um passo minerado e aguentar RPC público instável (ADR 0026):
//   1. a transação é assinada aqui (a chave nunca vai ao RPC) e gravada no estado ANTES de ser enviada;
//   2. a vez (nonce) de cada carteira sai do estado, não só do RPC: um nó atrasado não faz o setup
//      reusar uma vez. Se a rede tem mais transações da carteira do que o estado sabe, o setup para
//      (outra execução, ou uma cópia velha do estado.json), menos na carteira que publica depois dos
//      passos fixos dela (o snapshot também publica com ela);
//   3. o limite de gás é a estimativa da rede com margem; limite fixo só onde a estimativa não serve;
//   4. todo envio espera o recibo e confere o status contra o esperado;
//   5. ao retomar, um passo assinado e sem recibo é reenviado com os MESMOS bytes. Se a taxa-base
//      passou do preço máximo assinado, ou se o passo sumiu da rede, é reassinado com a MESMA vez e
//      preço maior: no máximo uma das transações entra em bloco, e o recibo de qualquer uma vale;
//   6. leituras passam por `comRetentativa`;
//   7. NUNCA uma vez (nonce) nova para um passo já assinado, por caminho nenhum. Se a vez do passo
//      já foi usada e nenhuma transação dele aparece (recibo e transação, lidos de cada RPC
//      separado), o passo fica em CONFLITO, com todos os hashes, e o setup para. Ele sai do
//      CONFLITO sozinho só quando uma das transações aparece minerada; vez nova, só com a pessoa
//      (--resolver-conflito <passo> --nao-minerou), depois de conferir no explorador.
import type { Endereco } from "@hacklab/nucleo";
import {
  keccak256,
  parseTransaction,
  TransactionNotFoundError,
  TransactionReceiptNotFoundError,
  type Hex,
  type LocalAccount,
  type TransactionReceipt,
} from "viem";
import {
  comAssinatura,
  comConflito,
  comoPerdido,
  comReassinatura,
  comRecibo,
  conflitosPendentes,
  hashesDoPasso,
  resolvidoSemMinerar,
  situacaoDoPasso,
  vezesDeFora,
  voltarAEsperar,
  type Esperado,
  type Estado,
  type RegistroDePasso,
} from "./estado";
import { limiteComMargem } from "./orcamento";
import { comRetentativa, dadosDoRevert, type No, type Rede } from "./rede";

export type Pedido = {
  /** Id do passo no plano: é a chave no arquivo de estado. */
  id: string;
  de: Endereco;
  /** `null`: publicação de contrato. */
  para: Endereco | null;
  dados: Hex;
  valor?: bigint;
  /** Limite de gás fixo, só onde a estimativa não serve (tentativa que precisa ser recusada). Sem ele: estimativa com margem. */
  gas?: bigint;
  esperado: Esperado;
};

export class ErroDePasso extends Error {
  readonly passo: string;
  constructor(passo: string, mensagem: string, opcoes?: { cause?: unknown }) {
    super(`passo ${passo}: ${mensagem}`, opcoes);
    this.name = "ErroDePasso";
    this.passo = passo;
  }
}

/**
 * O setup parou por causa de um passo em CONFLITO: a vez (nonce) dele foi usada e nenhuma transação
 * dele foi achada. Nada foi apagado nem enviado. A mensagem diz o que conferir no explorador.
 */
export class ErroDeConflito extends Error {
  readonly passos: string[];
  constructor(passos: string[], mensagem: string) {
    super(mensagem);
    this.name = "ErroDeConflito";
    this.passos = passos;
  }
}

/** O que cada RPC, sozinho, sabe das transações de um passo. */
type Busca =
  | { tipo: "minerada"; recibo: TransactionReceipt; hash: Hex; no: string }
  /** A transação existe num nó (pendente, ou em bloco sem recibo ainda): não é conflito; esperar. */
  | { tipo: "vista"; hash: Hex; no: string; emBloco: boolean }
  /** Nenhum nó conhece nenhuma das transações. `vezes`: as vezes (nonce) usadas, por nó que respondeu. */
  | { tipo: "nenhuma"; vezes: { no: string; vez: number }[] };

/** Pedido da pessoa para tirar um passo do CONFLITO com vez nova (--resolver-conflito <passo> --nao-minerou). */
export type ResolucaoHumana = { passo: string; naoMinerou: true };

/** Para os testes simularem uma queda no meio ou um limite de gás errado. */
export type Ganchos = {
  depoisDeAssinar?: (id: string) => void;
  depoisDeEnviar?: (id: string) => void;
  /** Troca o limite de gás calculado de um passo (só nos testes: provoca falta de gás). */
  limiteDeGas?: (id: string, calculado: bigint) => bigint;
};

export type OpcoesDoExecutor = {
  rede: Rede;
  contas: ReadonlyMap<Endereco, LocalAccount>;
  estado: Estado;
  /** Grava o estado em disco. Chamado depois de assinar e depois de cada recibo. */
  gravar: (estado: Estado) => void;
  /** Preço máximo do gás desta execução, em wei (3x a taxa-base, entre 1 e 50 gwei, ou o informado). */
  precoMaximo: bigint;
  /** Teto absoluto do preço máximo, em wei. Nem a reassinatura passa disto. */
  tetoDoGasWei: bigint;
  /** Blocos a esperar depois do recibo antes de dar o passo por feito. 0 no Anvil. */
  confirmacoes: number;
  /** Primeira vez (nonce) de cada carteira que já tinha transações antes do estado nascer. */
  vezInicial?: ReadonlyMap<Endereco, number>;
  /** A carteira pode ter transações feitas fora do setup (a que publica, depois dos passos fixos dela)? */
  aceitaVezesDeFora?: (de: Endereco) => boolean;
  /** Explorador da rede (sem barra no fim), para os links da mensagem de CONFLITO. Vazio no Anvil. */
  explorador?: string;
  /** Nome legível da carteira, para as mensagens (ex.: "EMISSOR", "investidor-04"). */
  nomeDaCarteira?: (de: Endereco) => string;
  log: (mensagem: string) => void;
  ganchos?: Ganchos | undefined;
};

const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const JA_CONHECIDA = /already (known|imported|exists)|known transaction|alreadyknown/i;
const NONCE_BAIXO = /nonce (is )?too low|nonce has already been used|oldnonce|nonce too low/i;

export function textoDoErro(erro: unknown): string {
  const partes: string[] = [];
  for (let e: unknown = erro, i = 0; typeof e === "object" && e !== null && i < 6; i++) {
    const o = e as { message?: unknown; details?: unknown; shortMessage?: unknown; cause?: unknown };
    for (const t of [o.shortMessage, o.details, o.message]) if (typeof t === "string") partes.push(t);
    e = o.cause;
  }
  return partes.join(" | ");
}

/** Preço máximo e gorjeta de um registro: do estado, ou lidos da transação assinada (estados antigos). */
function precosAssinados(r: RegistroDePasso): { precoMaximo: bigint; gorjeta: bigint; gas: bigint | null } | null {
  if (r.precoMaximo !== undefined) {
    return { precoMaximo: BigInt(r.precoMaximo), gorjeta: BigInt(r.gorjeta ?? "0"), gas: r.gas === undefined ? null : BigInt(r.gas) };
  }
  if (r.bruta === undefined) return null;
  try {
    const t = parseTransaction(r.bruta);
    if (t.maxFeePerGas === undefined) return null;
    return { precoMaximo: t.maxFeePerGas, gorjeta: t.maxPriorityFeePerGas ?? 0n, gas: t.gas ?? null };
  } catch {
    return null;
  }
}

/** Sobe 12,5% e mais 1 wei: o mínimo que os nós aceitam para trocar uma transação pendente. */
const subir = (v: bigint) => v + v / 8n + 1n;

export class Executor {
  /** Transações transmitidas ao RPC nesta execução (envios novos, reenvios e reassinaturas). */
  enviadas = 0;
  private estadoAtual: Estado;
  private readonly horas = new Map<number, number>();

  constructor(private readonly o: OpcoesDoExecutor) {
    this.estadoAtual = o.estado;
  }

  get estado(): Estado {
    return this.estadoAtual;
  }

  /** Troca o estado (o chamador acrescentou cadeados ou tentativas) e grava. */
  atualizar(estado: Estado): void {
    this.estadoAtual = estado;
    this.o.gravar(estado);
  }

  private ler<T>(oQue: string, fn: () => Promise<T>): Promise<T> {
    return comRetentativa(fn, { oQue });
  }

  private async umRecibo(hash: Hex): Promise<TransactionReceipt | null> {
    return this.ler(`consultar o recibo de ${hash}`, async () => {
      try {
        return await this.o.rede.publico.getTransactionReceipt({ hash });
      } catch (erro) {
        if (erro instanceof TransactionReceiptNotFoundError) return null;
        throw erro;
      }
    });
  }

  /**
   * Recibo de qualquer uma das transações do passo. Com `insistir`, pergunta de novo algumas vezes
   * antes de dizer que não há: um nó atrasado não é prova de que a transação sumiu.
   */
  async reciboDoPasso(r: RegistroDePasso, insistir = false): Promise<{ recibo: TransactionReceipt; hash: Hex } | null> {
    const vezes = insistir ? 4 : 1;
    for (let i = 0; i < vezes; i++) {
      if (i > 0) await dormir(this.o.rede.intervaloMs * 2 ** i);
      for (const hash of hashesDoPasso(r)) {
        const recibo = await this.umRecibo(hash);
        if (recibo !== null) return { recibo, hash };
      }
    }
    return null;
  }

  private async horaDoBloco(bloco: bigint): Promise<number> {
    const conhecida = this.horas.get(Number(bloco));
    if (conhecida !== undefined) return conhecida;
    const b = await this.ler(`consultar o bloco ${bloco}`, () => this.o.rede.publico.getBlock({ blockNumber: bloco }));
    this.horas.set(Number(bloco), Number(b.timestamp));
    return Number(b.timestamp);
  }

  private async ultimoBloco() {
    return this.ler("consultar o último bloco", () => this.o.rede.publico.getBlock());
  }

  private async vezes(de: Endereco, tag: "latest" | "pending"): Promise<number> {
    return this.ler(`consultar a vez (nonce) de ${de}`, () => this.o.rede.publico.getTransactionCount({ address: de, blockTag: tag }));
  }

  /** Gorjeta sugerida pelo RPC, nunca acima do preço máximo. */
  private async gorjetaSugerida(base: bigint, precoMaximo: bigint): Promise<bigint> {
    const { publico } = this.o.rede;
    const gorjeta = await this.ler("consultar a gorjeta sugerida", async () => {
      try {
        return await publico.estimateMaxPriorityFeePerGas();
      } catch {
        const preco = await publico.getGasPrice();
        return preco > base ? preco - base : 1n;
      }
    });
    return gorjeta > precoMaximo ? precoMaximo : gorjeta < 1n ? 1n : gorjeta;
  }

  /** Taxas para os passos novos: o preço máximo da execução. Se a taxa-base já passou dele, nada é assinado. */
  private async taxas(): Promise<{ maxFeePerGas: bigint; maxPriorityFeePerGas: bigint; tetoDoBloco: bigint }> {
    const bloco = await this.ultimoBloco();
    const base = bloco.baseFeePerGas;
    if (base === null || base === undefined) throw new Error("a rede não informa a taxa-base (EIP-1559): o setup não trata esse caso");
    const maxFeePerGas = this.o.precoMaximo;
    if (maxFeePerGas > this.o.tetoDoGasWei) {
      throw new Error(
        `o gás está caro demais: o preço máximo seria ${maxFeePerGas} wei, acima do teto de ${this.o.tetoDoGasWei} wei. ` +
          "Nada foi enviado. Espere baixar ou aumente o teto (--teto-gas-wei).",
      );
    }
    if (base >= maxFeePerGas) {
      throw new Error(
        `a taxa-base da rede (${base} wei) passou do preço máximo desta execução (${maxFeePerGas} wei). Nada foi enviado. ` +
          "Rode de novo: o preço máximo é recalculado a partir da taxa-base (ou informe --preco-maximo-wei).",
      );
    }
    return { maxFeePerGas, maxPriorityFeePerGas: await this.gorjetaSugerida(base, maxFeePerGas), tetoDoBloco: bloco.gasLimit };
  }

  private async estimar(p: Pedido, tetoDoBloco: bigint): Promise<bigint> {
    if (p.gas !== undefined) return p.gas;
    const chamada = { account: p.de, to: p.para, data: p.dados, value: p.valor ?? 0n };
    const estimado = await comRetentativa(() => this.o.rede.publico.estimateGas(chamada), {
      oQue: `estimar o gás do passo ${p.id}`,
      definitivo: (erro) => dadosDoRevert(erro) !== null || /revert/i.test(textoDoErro(erro)),
    }).catch((erro: unknown) => {
      throw new ErroDePasso(p.id, `a simulação foi recusada (${textoDoErro(erro).slice(0, 300)}). Nada foi enviado.`, { cause: erro });
    });
    return limiteComMargem(estimado, tetoDoBloco);
  }

  /**
   * Envia a transação assinada. "Já conhecida" é sucesso (chegou numa tentativa anterior).
   * Devolve "vez-usada" quando o RPC diz que a vez (nonce) já foi usada: quem chama confere se
   * foi por uma transação do próprio passo.
   */
  private async transmitir(id: string, bruta: Hex): Promise<"enviada" | "vez-usada"> {
    try {
      await comRetentativa(() => this.o.rede.publico.sendRawTransaction({ serializedTransaction: bruta }), {
        oQue: `enviar a transação do passo ${id}`,
        definitivo: (erro) => {
          const texto = textoDoErro(erro);
          return JA_CONHECIDA.test(texto) || NONCE_BAIXO.test(texto) || dadosDoRevert(erro) !== null || /underpriced/i.test(texto);
        },
      });
    } catch (erro) {
      const texto = textoDoErro(erro);
      if (NONCE_BAIXO.test(texto)) return "vez-usada";
      if (!JA_CONHECIDA.test(texto)) throw new ErroDePasso(id, "o RPC recusou a transação", { cause: erro });
    }
    this.enviadas++;
    this.o.ganchos?.depoisDeEnviar?.(id);
    return "enviada";
  }

  /** Recibo de uma transação, perguntando só a este nó. */
  private async reciboNoNo(no: No, hash: Hex): Promise<TransactionReceipt | null> {
    return comRetentativa(
      async () => {
        try {
          return await no.publico.getTransactionReceipt({ hash });
        } catch (erro) {
          if (erro instanceof TransactionReceiptNotFoundError) return null;
          throw erro;
        }
      },
      { oQue: `consultar o recibo de ${hash} no RPC ${no.nome}` },
    );
  }

  /** A própria transação (pendente ou em bloco), perguntando só a este nó. */
  private async transacaoNoNo(no: No, hash: Hex): Promise<{ emBloco: boolean } | null> {
    return comRetentativa(
      async () => {
        try {
          const t = await no.publico.getTransaction({ hash });
          return { emBloco: t.blockNumber !== null && t.blockNumber !== undefined };
        } catch (erro) {
          if (erro instanceof TransactionNotFoundError) return null;
          throw erro;
        }
      },
      { oQue: `consultar a transação ${hash} no RPC ${no.nome}` },
    );
  }

  /**
   * Procura cada transação do passo em cada RPC separado, o principal primeiro: recibo, depois a
   * própria transação, depois a vez (nonce) da carteira, TUDO no mesmo nó (com o fallback, cada
   * leitura podia cair num nó diferente e atrasado). Um nó fora do ar não conta como "não achou".
   */
  private async procurarEmCadaNo(r: RegistroDePasso, nos: readonly No[] = this.o.rede.nos): Promise<Busca> {
    const vezes: { no: string; vez: number }[] = [];
    let vista: Busca | null = null;
    let respondeu = 0;
    for (const no of nos) {
      try {
        for (const hash of hashesDoPasso(r)) {
          const recibo = await this.reciboNoNo(no, hash);
          if (recibo !== null) return { tipo: "minerada", recibo, hash, no: no.nome };
        }
        for (const hash of hashesDoPasso(r)) {
          const t = await this.transacaoNoNo(no, hash);
          if (t !== null && vista === null) vista = { tipo: "vista", hash, no: no.nome, emBloco: t.emBloco };
        }
        const vez = await comRetentativa(() => no.publico.getTransactionCount({ address: r.de, blockTag: "latest" }), {
          oQue: `consultar a vez (nonce) de ${r.de} no RPC ${no.nome}`,
        });
        vezes.push({ no: no.nome, vez });
        respondeu++;
      } catch (erro) {
        this.o.log(`  o RPC ${no.nome} não respondeu à procura das transações do passo (${textoDoErro(erro).slice(0, 120)})`);
      }
    }
    if (vista !== null) return vista;
    if (respondeu === 0) throw new Error("nenhum RPC respondeu à procura das transações do passo. Nada foi apagado nem enviado; rode de novo quando o RPC voltar.");
    return { tipo: "nenhuma", vezes };
  }

  private nome(de: Endereco): string {
    const nome = this.o.nomeDaCarteira?.(de);
    return nome === undefined || nome === "" ? de : `${de} (${nome})`;
  }

  private link(tipo: "tx" | "address", valor: string): string {
    return this.o.explorador ? ` ${this.o.explorador.replace(/\/+$/, "")}/${tipo}/${valor}` : "";
  }

  /** Texto do CONFLITO: o que aconteceu, os hashes, e o que a pessoa faz. Sem URL de RPC. */
  mensagemDoConflito(id: string): string {
    const r = this.estadoAtual.passos[id]!;
    const vez = r.conflito?.vezNaRede;
    return [
      `CONFLITO no passo ${id}: a carteira ${this.nome(r.de)} já usou a vez (nonce) ${r.nonce}` +
        `${vez === null || vez === undefined ? "" : ` (a rede conta ${vez} transações dela)`}, e nenhuma transação deste passo foi achada, ` +
        `nem pelo recibo nem pela própria transação, em nenhum RPC. Motivo gravado: ${r.conflito?.motivo ?? "?"}.`,
      `  Transações deste passo, todas com a vez ${r.nonce}:`,
      ...hashesDoPasso(r).map((h) => `    ${h}${this.link("tx", h)}`),
      `  Carteira:${this.link("address", r.de) || ` ${r.de}`}`,
      "  O setup parou e não envia mais nada enquanto houver CONFLITO. Nada foi apagado: está tudo no estado.json (situação \"conflito\").",
      "  O que fazer:",
      "    1. Procure cada transação acima no explorador, e a carteira.",
      "    2. Se uma delas aparece minerada, é só atraso do RPC: rode o setup de novo mais tarde, ou com outro RPC. Ele acha o recibo, grava o passo como feito e segue, sem reenviar nada.",
      `    3. Se nenhuma aparece e a vez ${r.nonce} da carteira foi usada por outra transação, rode com --resolver-conflito ${id} --nao-minerou. ` +
        "Só assim o passo é assinado de novo, numa vez nova, uma vez só. Se uma delas entrar em bloco depois, o passo fica repetido: confira antes.",
    ].join("\n");
  }

  /**
   * O passo está assinado, a vez dele já foi usada na rede e o RPC não deu recibo. Antes de qualquer
   * conclusão, procura cada transação dele em cada RPC separado. Achou minerada: grava o recibo (é o
   * caso comum, RPC atrasado). Achou pendente ou sem recibo: para, sem mexer no passo. Não achou
   * nada: CONFLITO, gravado com todos os hashes, e o setup para. Nunca apaga o passo.
   */
  private async semReciboComVezUsada(id: string, motivo: string): Promise<void> {
    const r = this.estadoAtual.passos[id]!;
    const achado = await this.procurarEmCadaNo(r);
    if (achado.tipo === "minerada") {
      await this.gravarRecibo(id, achado.recibo, achado.hash);
      this.o.log(`  ${id}: a transação ${achado.hash} está minerada no bloco ${achado.recibo.blockNumber} (achada no RPC ${achado.no})`);
      return;
    }
    if (achado.tipo === "vista") {
      throw new ErroDePasso(
        id,
        `a transação ${achado.hash} (nonce ${r.nonce}) aparece no RPC ${achado.no} ${achado.emBloco ? "em bloco, mas ainda sem recibo" : "como pendente"}, ` +
          "e o RPC diz que a vez já foi usada. Os RPCs não concordam ainda. Nada foi apagado nem enviado; o passo continua esperando, " +
          "na mesma vez. Rode o setup de novo daqui a pouco.",
      );
    }
    const usada = achado.vezes.filter((v) => v.vez > r.nonce);
    if (usada.length === 0) {
      throw new ErroDePasso(
        id,
        `${motivo}, mas nenhum RPC, perguntado sozinho, confirma que a vez ${r.nonce} da carteira ${this.nome(r.de)} foi usada ` +
          `(${achado.vezes.map((v) => `${v.no}: ${v.vez}`).join(", ")}). Nada foi apagado nem enviado; o passo continua esperando, na mesma vez. ` +
          "Rode o setup de novo daqui a pouco.",
      );
    }
    this.estadoAtual = comConflito(this.estadoAtual, id, {
      motivo: `${motivo}; procura em cada RPC (${achado.vezes.map((v) => `${v.no}: vez ${v.vez}`).join(", ")}) sem nenhuma transação do passo`,
      vezNaRede: Math.max(...usada.map((v) => v.vez)),
      em: new Date().toISOString(),
    });
    this.o.gravar(this.estadoAtual);
    throw new ErroDeConflito([id], this.mensagemDoConflito(id));
  }

  /** O RPC recusou o envio porque a vez (nonce) já foi usada. */
  private async vezUsada(id: string): Promise<void> {
    const r = this.estadoAtual.passos[id]!;
    if ((await this.reciboDoPasso(r, true)) !== null) return;
    await this.semReciboComVezUsada(id, `o RPC recusou o envio porque a vez (nonce ${r.nonce}) já foi usada`);
  }

  /**
   * Passos em CONFLITO, antes de qualquer envio. Cada um é procurado de novo em cada RPC separado:
   * achado minerado, sai do CONFLITO sozinho. Com o pedido da pessoa (--nao-minerou) para um passo
   * que continua sem nenhuma transação achada e com a vez usada em todos os RPCs, o registro vai
   * para o histórico e o passo volta a ser novo. Sobrando algum CONFLITO, para, sem enviar nada.
   */
  async resolverConflitos(pedido?: ResolucaoHumana): Promise<void> {
    const ids = conflitosPendentes(this.estadoAtual);
    if (pedido !== undefined && !ids.includes(pedido.passo)) {
      const r = this.estadoAtual.passos[pedido.passo];
      throw new Error(
        `--resolver-conflito ${pedido.passo}: este passo não está em CONFLITO (${r === undefined ? "não existe no estado.json" : `situação "${r.situacao}"`}). ` +
          "Nada foi feito nem enviado.",
      );
    }
    const sobram: string[] = [];
    let pedidoAchadoMinerado = false;
    for (const id of ids) {
      const r = this.estadoAtual.passos[id]!;
      const achado = await this.procurarEmCadaNo(r);
      if (achado.tipo === "minerada") {
        await this.gravarRecibo(id, achado.recibo, achado.hash);
        this.o.log(`setup: CONFLITO do passo ${id} resolvido sozinho: a transação ${achado.hash} está minerada no bloco ${achado.recibo.blockNumber} (RPC ${achado.no}). Nada foi reenviado.`);
        if (pedido?.passo === id) pedidoAchadoMinerado = true;
        continue;
      }
      if (pedido?.passo === id && achado.tipo === "nenhuma") {
        if (achado.vezes.length === this.o.rede.nos.length && achado.vezes.every((v) => v.vez > r.nonce)) {
          const vezNaRede = Math.min(...achado.vezes.map((v) => v.vez));
          this.estadoAtual = resolvidoSemMinerar(this.estadoAtual, id, { vezNaRede, em: new Date().toISOString() });
          this.o.gravar(this.estadoAtual);
          this.o.log(
            `setup: CONFLITO do passo ${id} resolvido pela pessoa (--nao-minerou): as transações ${hashesDoPasso(r).join(", ")} ficam no histórico ` +
              `(conflitosResolvidos do estado.json); o passo vai ser assinado de novo numa vez nova, uma vez só.`,
          );
          continue;
        }
        if (achado.vezes.length === this.o.rede.nos.length && achado.vezes.every((v) => v.vez <= r.nonce)) {
          // A vez está livre em todos os RPCs: vez nova não é preciso. Volta a esperar na MESMA vez.
          this.estadoAtual = voltarAEsperar(this.estadoAtual, id);
          this.o.gravar(this.estadoAtual);
          this.o.log(`setup: passo ${id}: a vez ${r.nonce} ainda está livre na rede; o passo volta a esperar na mesma vez (reenvio dos mesmos bytes), sem vez nova.`);
          continue;
        }
      }
      sobram.push(id);
      if (achado.tipo === "vista") this.o.log(`setup: passo ${id}: a transação ${achado.hash} aparece no RPC ${achado.no}, ainda sem recibo; o CONFLITO continua`);
    }
    if (pedidoAchadoMinerado) {
      throw new Error(
        `--resolver-conflito ${pedido!.passo} --nao-minerou não foi usado: uma transação do passo foi achada minerada, e o passo foi gravado como feito. ` +
          "Nada foi enviado. Rode o setup de novo sem --resolver-conflito.",
      );
    }
    if (sobram.length > 0) throw new ErroDeConflito(sobram, sobram.map((id) => this.mensagemDoConflito(id)).join("\n\n"));
  }

  /** Próxima vez (nonce) da carteira: a do estado; a da rede só se ela pode ter transações de fora. */
  private async proximaVez(de: Endereco): Promise<number> {
    let doEstado = this.o.vezInicial?.get(de) ?? 0;
    for (const r of Object.values(this.estadoAtual.passos)) if (r.de === de && r.nonce + 1 > doEstado) doEstado = r.nonce + 1;
    // Vezes usadas por transações de fora, conforme os CONFLITOS que a pessoa resolveu.
    for (const n of vezesDeFora(this.estadoAtual, de)) if (n + 1 > doEstado) doEstado = n + 1;
    const naRede = await this.vezes(de, "pending");
    if (naRede <= doEstado) return doEstado;
    if (this.o.aceitaVezesDeFora?.(de) === true) return naRede;
    throw new Error(
      `a carteira ${de} já tem ${naRede} transações na rede (contando as pendentes), e o estado registra só ${doEstado}. ` +
        "Outra execução do setup está rodando, ou este estado.json é uma cópia velha. Nada mais foi enviado.",
    );
  }

  /** Reassina o passo com a MESMA vez e preço maior; a transação anterior fica registrada e também vale. */
  private async reassinar(p: Pedido, base: bigint, motivo: string): Promise<void> {
    const r = this.estadoAtual.passos[p.id]!;
    const conta = this.o.contas.get(p.de);
    if (conta === undefined) throw new ErroDePasso(p.id, `não tenho a chave da carteira ${p.de}`);
    const antes = precosAssinados(r);
    let precoMaximo = this.o.precoMaximo;
    if (base * 2n + 1n > precoMaximo) precoMaximo = base * 2n + 1n;
    if (antes !== null && subir(antes.precoMaximo) > precoMaximo) precoMaximo = subir(antes.precoMaximo);
    if (precoMaximo > this.o.tetoDoGasWei) {
      throw new ErroDePasso(
        p.id,
        `para trocar a transação ${r.hash} o preço máximo precisaria ser ${precoMaximo} wei, acima do teto de ${this.o.tetoDoGasWei} wei. ` +
          "Nada foi enviado. Espere a taxa-base baixar ou aumente o teto (--teto-gas-wei).",
      );
    }
    let gorjeta = await this.gorjetaSugerida(base, precoMaximo);
    if (antes !== null && subir(antes.gorjeta) > gorjeta) gorjeta = subir(antes.gorjeta);
    if (gorjeta > precoMaximo) gorjeta = precoMaximo;
    const gas = antes?.gas ?? (await this.estimar(p, (await this.ultimoBloco()).gasLimit));
    const custo = gas * precoMaximo + (p.valor ?? 0n);
    const saldo = await this.ler(`consultar o saldo de ${p.de}`, () => this.o.rede.publico.getBalance({ address: p.de }));
    if (saldo < custo) {
      throw new ErroDePasso(
        p.id,
        `para reassinar, a carteira ${p.de} precisa de ${custo} wei e tem ${saldo}. Nada foi enviado. ` +
          "Rode o setup de novo sem --fase: a fase fundos completa o saldo das carteiras de teste (a carteira que publica, abasteça no faucet).",
      );
    }
    const bruta = await conta.signTransaction({
      chainId: this.o.rede.chainId,
      type: "eip1559",
      nonce: r.nonce,
      gas,
      to: p.para,
      data: p.dados,
      value: p.valor ?? 0n,
      maxFeePerGas: precoMaximo,
      maxPriorityFeePerGas: gorjeta,
    });
    this.estadoAtual = comReassinatura(this.estadoAtual, p.id, {
      hash: keccak256(bruta),
      bruta,
      gas: gas.toString(),
      precoMaximo: precoMaximo.toString(),
      gorjeta: gorjeta.toString(),
    });
    this.o.gravar(this.estadoAtual);
    this.o.log(`  ${p.id}: reassinada com a mesma vez (nonce ${r.nonce}) e preço máximo ${precoMaximo} wei (${motivo}); vale a que entrar em bloco`);
    if ((await this.transmitir(p.id, bruta)) === "vez-usada") await this.vezUsada(p.id);
  }

  /**
   * Garante que cada pedido está minerado e devolve os registros, na ordem. Passo já feito não é
   * enviado. Com `mesmoBloco`, no Anvil, os pedidos novos entram no mesmo bloco; em rede pública são
   * enviados em rajada, e o bloco é o que a rede decidir. Os pedidos de um lote não podem depender
   * uns dos outros, a não ser pela ordem da vez de quem assina.
   */
  async garantir(pedidos: readonly Pedido[], opcoes: { mesmoBloco?: boolean } = {}, rodada = 0): Promise<RegistroDePasso[]> {
    const { rede } = this.o;
    const aEsperar: Pedido[] = [];

    // 1. Passos que falharam antes, ou em CONFLITO: para tudo, sem enviar nada.
    const emConflito = pedidos.filter((p) => situacaoDoPasso(this.estadoAtual, p.id) === "conflito").map((p) => p.id);
    if (emConflito.length > 0) throw new ErroDeConflito(emConflito, emConflito.map((id) => this.mensagemDoConflito(id)).join("\n\n"));
    for (const p of pedidos) {
      if (situacaoDoPasso(this.estadoAtual, p.id) === "falhou") this.acusarFalha(p.id);
    }

    // 2. Passos assinados e sem recibo gravado: acha o recibo, reenvia os mesmos bytes ou reassina na mesma vez.
    let reenviou = false;
    for (const p of pedidos) {
      if (situacaoDoPasso(this.estadoAtual, p.id) !== "retomar") continue;
      const r = this.estadoAtual.passos[p.id]!;
      if ((await this.reciboDoPasso(r)) !== null) {
        this.o.log(`  retomando ${p.id}: a transação ${r.hash} já estava em bloco`);
        aEsperar.push(p);
        continue;
      }
      const usados = await this.vezes(r.de, "latest");
      if (usados > r.nonce) {
        // A vez foi usada. Por uma transação deste passo (recibo atrasado) ou por outra? Nunca se
        // conclui "outra" pelo fallback: a procura é feita em cada RPC sozinho (semReciboComVezUsada).
        if ((await this.reciboDoPasso(r, true)) === null) {
          await this.semReciboComVezUsada(p.id, `a transação ${r.hash} (nonce ${r.nonce}) não tem recibo, e a carteira já usou ${usados} vezes`);
        }
        aEsperar.push(p);
        continue;
      }
      const base = (await this.ultimoBloco()).baseFeePerGas ?? 0n;
      const assinado = precosAssinados(r);
      if (r.reassinar === true || r.bruta === undefined) {
        await this.reassinar(p, base, "a transação anterior sumiu da rede");
      } else if (assinado !== null && base >= assinado.precoMaximo) {
        await this.reassinar(p, base, `a taxa-base ${base} wei passou do preço máximo assinado, ${assinado.precoMaximo} wei`);
      } else {
        this.o.log(`  retomando ${p.id}: reenviando a mesma transação (${r.hash})`);
        if ((await this.transmitir(p.id, r.bruta)) === "vez-usada") await this.vezUsada(p.id);
      }
      reenviou = true;
      aEsperar.push(p);
    }
    if (reenviou && rede.teste !== null) await rede.teste.mine({ blocks: 1 });

    // 3. Passos novos: assina todos, grava o estado, e só então envia.
    const novos = pedidos.filter((p) => situacaoDoPasso(this.estadoAtual, p.id) === "novo");
    if (novos.length > 0) {
      const taxas = await this.taxas();
      const proximaVez = new Map<Endereco, number>();
      const preparadas: { pedido: Pedido; conta: LocalAccount; nonce: number; gas: bigint }[] = [];
      const custoMaximo = new Map<Endereco, bigint>();
      for (const p of novos) {
        const conta = this.o.contas.get(p.de);
        if (conta === undefined) throw new ErroDePasso(p.id, `não tenho a chave da carteira ${p.de}`);
        const nonce = proximaVez.get(p.de) ?? (await this.proximaVez(p.de));
        proximaVez.set(p.de, nonce + 1);
        const calculado = await this.estimar(p, taxas.tetoDoBloco);
        const gas = this.o.ganchos?.limiteDeGas?.(p.id, calculado) ?? calculado;
        preparadas.push({ pedido: p, conta, nonce, gas });
        custoMaximo.set(p.de, (custoMaximo.get(p.de) ?? 0n) + gas * taxas.maxFeePerGas + (p.valor ?? 0n));
      }
      // Quem assina tem moeda de teste para o pior caso? Conferido antes de assinar, para não deixar
      // no estado uma transação que a rede nunca vai aceitar.
      for (const [de, custo] of custoMaximo) {
        const saldo = await this.ler(`consultar o saldo de ${de}`, () => rede.publico.getBalance({ address: de }));
        if (saldo < custo) {
          throw new Error(
            `a carteira ${de} tem ${saldo} wei e pode precisar de ${custo} wei para os passos ${novos.filter((p) => p.de === de).map((p) => p.id).join(", ")} ` +
              `(gás a até ${taxas.maxFeePerGas} wei). Nada foi enviado. Rode o setup de novo sem --fase: a fase fundos completa o ` +
              "saldo das carteiras de teste (a carteira que publica, abasteça no faucet).",
          );
        }
      }
      const assinadas: { pedido: Pedido; bruta: Hex }[] = [];
      for (const { pedido: p, conta, nonce, gas } of preparadas) {
        const bruta = await conta.signTransaction({
          chainId: rede.chainId,
          type: "eip1559",
          nonce,
          gas,
          to: p.para,
          data: p.dados,
          value: p.valor ?? 0n,
          maxFeePerGas: taxas.maxFeePerGas,
          maxPriorityFeePerGas: taxas.maxPriorityFeePerGas,
        });
        this.estadoAtual = comAssinatura(this.estadoAtual, p.id, {
          situacao: "assinada",
          de: p.de,
          nonce,
          hash: keccak256(bruta),
          bruta,
          gas: gas.toString(),
          precoMaximo: taxas.maxFeePerGas.toString(),
          gorjeta: taxas.maxPriorityFeePerGas.toString(),
          esperado: p.esperado,
        });
        assinadas.push({ pedido: p, bruta });
      }
      this.o.gravar(this.estadoAtual);
      for (const a of assinadas) this.o.ganchos?.depoisDeAssinar?.(a.pedido.id);

      // No Anvil, com a mineração automática desligada, o lote inteiro cai num bloco só.
      const juntar = opcoes.mesmoBloco === true && rede.teste !== null && assinadas.length > 1 && (await rede.teste.getAutomine());
      if (juntar) await rede.teste!.setAutomine(false);
      try {
        for (const a of assinadas) {
          if ((await this.transmitir(a.pedido.id, a.bruta)) === "vez-usada") await this.vezUsada(a.pedido.id);
        }
        if (juntar) await rede.teste!.mine({ blocks: 1 });
      } finally {
        if (juntar) await rede.teste!.setAutomine(true);
      }
      aEsperar.push(...novos);
    }

    // 4. Espera os recibos, grava e confere. Passo que sumiu da rede durante as confirmações volta a esperar recibo.
    const perdidos = await this.esperar(aEsperar);
    if (perdidos.length > 0) {
      if (rodada >= 2) throw new Error(`os passos ${perdidos.join(", ")} saíram da rede três vezes seguidas: a rede está instável. Rode de novo mais tarde.`);
      return this.garantir(pedidos, opcoes, rodada + 1);
    }
    return pedidos.map((p) => {
      if (situacaoDoPasso(this.estadoAtual, p.id) !== "feito") this.acusarFalha(p.id);
      return this.estadoAtual.passos[p.id]!;
    });
  }

  private acusarFalha(id: string): never {
    const r = this.estadoAtual.passos[id]!;
    throw new ErroDePasso(
      id,
      `a transação ${r.hash} entrou no bloco ${r.bloco} com status "${r.status}", e o esperado era "${r.esperado}". ` +
        "O setup para aqui. Veja o motivo no explorador; o passo fica registrado no estado.json e não é repetido sozinho.",
    );
  }

  private async gravarRecibo(id: string, recibo: TransactionReceipt, hash: Hex): Promise<void> {
    // A hora do bloco vem ANTES de ler o estado: com leituras em paralelo (conferirVezes, de quatro
    // em quatro carteiras), ler o estado antes do await perderia a marca gravada por outra no meio.
    const timestamp = await this.horaDoBloco(recibo.blockNumber);
    this.estadoAtual = comRecibo(this.estadoAtual, id, {
      hash,
      bloco: Number(recibo.blockNumber),
      timestamp,
      status: recibo.status,
      gasUsado: recibo.gasUsed.toString(),
      precoDoGas: recibo.effectiveGasPrice.toString(),
      ...(recibo.contractAddress ? { contrato: recibo.contractAddress.toLowerCase() as Endereco } : {}),
    });
    this.o.gravar(this.estadoAtual);
  }

  /** Espera os recibos. Devolve os passos que sumiram da rede durante as confirmações (já marcados para reassinar). */
  private async esperar(pedidos: readonly Pedido[]): Promise<string[]> {
    const { rede } = this.o;
    const pendentes = new Set(pedidos.map((p) => p.id));
    const limite = Date.now() + rede.esperaMaximaMs;
    let maiorBloco = 0n;
    // Passo já gravado como minerado (achado na procura em cada RPC) não espera de novo.
    for (const id of [...pendentes]) {
      const r = this.estadoAtual.passos[id]!;
      if (r.situacao !== "minerada") continue;
      if (BigInt(r.bloco!) > maiorBloco) maiorBloco = BigInt(r.bloco!);
      pendentes.delete(id);
    }
    while (pendentes.size > 0) {
      for (const id of [...pendentes]) {
        const achado = await this.reciboDoPasso(this.estadoAtual.passos[id]!);
        if (achado === null) continue;
        if (achado.recibo.blockNumber > maiorBloco) maiorBloco = achado.recibo.blockNumber;
        await this.gravarRecibo(id, achado.recibo, achado.hash);
        pendentes.delete(id);
      }
      if (pendentes.size === 0) break;
      if (Date.now() > limite) {
        throw new Error(
          `${pendentes.size} transações não entraram em bloco em ${Math.round(rede.esperaMaximaMs / 1000)} s: ${[...pendentes].join(", ")}. ` +
            "Elas estão gravadas no estado.json; rode o setup de novo para retomar. Se a taxa-base passou do preço máximo " +
            "assinado, o setup reassina com a mesma vez (nonce) e preço maior, e vale a que entrar em bloco.",
        );
      }
      await dormir(rede.intervaloMs);
    }
    // Confirmações: espera a rede andar um pouco antes de seguir, para um bloco descartado não levar o passo junto.
    if (this.o.confirmacoes === 0 || pedidos.length === 0) return [];
    const alvo = maiorBloco + BigInt(this.o.confirmacoes);
    while ((await this.ler("consultar o bloco atual", () => rede.publico.getBlockNumber())) < alvo) {
      if (Date.now() > limite + rede.esperaMaximaMs) throw new Error(`a rede não chegou ao bloco ${alvo}; rode o setup de novo para retomar`);
      await dormir(rede.intervaloMs);
    }
    return this.conferirRecibos(pedidos.map((p) => p.id));
  }

  /**
   * Lê de novo o recibo de cada passo minerado da lista. Recibo em outro bloco (a rede reorganizou):
   * grava o bloco novo. Recibo que sumiu (depois de insistir): o passo volta a esperar recibo, para
   * ser reassinado com a MESMA vez. Devolve os ids que sumiram.
   */
  async conferirRecibos(ids: readonly string[]): Promise<string[]> {
    const perdidos: string[] = [];
    for (const id of ids) {
      const r = this.estadoAtual.passos[id];
      if (r === undefined || r.situacao !== "minerada") continue;
      const achado = await this.reciboDoPasso(r, true);
      if (achado !== null && Number(achado.recibo.blockNumber) === r.bloco && achado.hash === r.hash) continue;
      this.estadoAtual = comoPerdido(this.estadoAtual, id);
      if (achado !== null) {
        await this.gravarRecibo(id, achado.recibo, achado.hash);
        this.o.log(`  ${id}: a transação mudou de bloco (${r.bloco} -> ${achado.recibo.blockNumber}); bloco novo gravado`);
        if (r.status !== achado.recibo.status) perdidos.push(id);
        continue;
      }
      this.o.gravar(this.estadoAtual);
      this.o.log(`  ${id}: a transação ${r.hash} sumiu da rede (bloco descartado); vai ser reassinada com a mesma vez (nonce ${r.nonce})`);
      perdidos.push(id);
    }
    return perdidos;
  }
}
