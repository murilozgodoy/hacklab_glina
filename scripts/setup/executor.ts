// Envio de transações do setup, com estado gravado a cada passo (ver estado.ts).
//
// Regras, para nunca repetir um passo minerado e aguentar RPC público instável (ADR 0026):
//   1. a transação é assinada aqui (a chave nunca vai ao RPC) e gravada no estado ANTES de ser enviada;
//   2. todo envio espera o recibo e confere o status contra o esperado;
//   3. ao retomar, um passo assinado e sem recibo é reenviado com os MESMOS bytes (mesmo nonce,
//      mesmo hash): no máximo uma cópia entra em bloco;
//   4. leituras passam por `comRetentativa`.
import type { Endereco } from "@hacklab/nucleo";
import { keccak256, TransactionReceiptNotFoundError, type Hex, type LocalAccount } from "viem";
import { comAssinatura, comRecibo, situacaoDoPasso, type Esperado, type Estado, type RegistroDePasso } from "./estado";
import { comRetentativa, dadosDoRevert, type Rede } from "./rede";

export type Pedido = {
  /** Id do passo no plano: é a chave no arquivo de estado. */
  id: string;
  de: Endereco;
  /** `null`: publicação de contrato. */
  para: Endereco | null;
  dados: Hex;
  valor?: bigint;
  /** Limite de gás fixo. Sem ele, o limite é a estimativa do RPC com margem de 25%. */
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

/** Para os testes simularem uma queda no meio: a função lança um erro no ponto escolhido. */
export type Ganchos = {
  depoisDeAssinar?: (id: string) => void;
  depoisDeEnviar?: (id: string) => void;
};

export type OpcoesDoExecutor = {
  rede: Rede;
  contas: ReadonlyMap<Endereco, LocalAccount>;
  estado: Estado;
  /** Grava o estado em disco. Chamado depois de assinar e depois de cada recibo. */
  gravar: (estado: Estado) => void;
  /** Teto do preço máximo do gás, em wei. Acima disso, nada é enviado. */
  tetoDoGasWei: bigint;
  /** Blocos a esperar depois do recibo antes de dar o passo por feito. 0 no Anvil. */
  confirmacoes: number;
  log: (mensagem: string) => void;
  ganchos?: Ganchos | undefined;
};

const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const JA_CONHECIDA = /already (known|imported|exists)|known transaction|alreadyknown/i;
const NONCE_BAIXO = /nonce (is )?too low|nonce has already been used|oldnonce/i;

function textoDoErro(erro: unknown): string {
  const partes: string[] = [];
  for (let e: unknown = erro, i = 0; typeof e === "object" && e !== null && i < 6; i++) {
    const o = e as { message?: unknown; details?: unknown; shortMessage?: unknown; cause?: unknown };
    for (const t of [o.shortMessage, o.details, o.message]) if (typeof t === "string") partes.push(t);
    e = o.cause;
  }
  return partes.join(" | ");
}

export class Executor {
  /** Transações transmitidas ao RPC nesta execução (envios novos e reenvios). */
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

  private async recibo(hash: Hex) {
    return this.ler(`consultar o recibo de ${hash}`, async () => {
      try {
        return await this.o.rede.publico.getTransactionReceipt({ hash });
      } catch (erro) {
        if (erro instanceof TransactionReceiptNotFoundError) return null;
        throw erro;
      }
    });
  }

  private async horaDoBloco(bloco: bigint): Promise<number> {
    const conhecida = this.horas.get(Number(bloco));
    if (conhecida !== undefined) return conhecida;
    const b = await this.ler(`consultar o bloco ${bloco}`, () => this.o.rede.publico.getBlock({ blockNumber: bloco }));
    this.horas.set(Number(bloco), Number(b.timestamp));
    return Number(b.timestamp);
  }

  /** Preço do gás para o próximo lote: até o dobro da taxa-base atual, mais a gorjeta sugerida pelo RPC. */
  private async taxas(): Promise<{ maxFeePerGas: bigint; maxPriorityFeePerGas: bigint }> {
    const { publico } = this.o.rede;
    const bloco = await this.ler("consultar o último bloco", () => publico.getBlock());
    const base = bloco.baseFeePerGas;
    if (base === null || base === undefined) throw new Error("a rede não informa a taxa-base (EIP-1559): o setup não trata esse caso");
    const gorjeta = await this.ler("consultar a gorjeta sugerida", async () => {
      try {
        return await publico.estimateMaxPriorityFeePerGas();
      } catch {
        const preco = await publico.getGasPrice();
        return preco > base ? preco - base : 1n;
      }
    });
    const maxFeePerGas = base * 2n + gorjeta;
    if (maxFeePerGas > this.o.tetoDoGasWei) {
      throw new Error(
        `o gás está caro demais: o preço máximo seria ${maxFeePerGas} wei, acima do teto de ${this.o.tetoDoGasWei} wei. ` +
          "Nada foi enviado. Espere baixar ou aumente o teto (--teto-gas-wei).",
      );
    }
    return { maxFeePerGas, maxPriorityFeePerGas: gorjeta };
  }

  private async transmitir(id: string, bruta: Hex): Promise<void> {
    try {
      await comRetentativa(() => this.o.rede.publico.sendRawTransaction({ serializedTransaction: bruta }), {
        oQue: `enviar a transação do passo ${id}`,
        definitivo: (erro) => {
          const texto = textoDoErro(erro);
          return JA_CONHECIDA.test(texto) || NONCE_BAIXO.test(texto) || dadosDoRevert(erro) !== null;
        },
      });
    } catch (erro) {
      // "Já conhecida": o RPC recebeu numa tentativa anterior. "Nonce baixo": ela já entrou em bloco
      // (o recibo confirma logo abaixo) ou outra transação tomou o lugar (o recibo nunca chega, e a espera acusa).
      const texto = textoDoErro(erro);
      if (!JA_CONHECIDA.test(texto) && !NONCE_BAIXO.test(texto)) throw new ErroDePasso(id, "o RPC recusou a transação", { cause: erro });
    }
    this.enviadas++;
    this.o.ganchos?.depoisDeEnviar?.(id);
  }

  /**
   * Garante que cada pedido está minerado com o resultado esperado e devolve os registros, na ordem.
   * Passo já feito não é enviado. Com `mesmoBloco`, no Anvil, os pedidos novos entram no mesmo bloco;
   * em rede pública são enviados em rajada, e o bloco é o que a rede decidir.
   * Os pedidos de um lote não podem depender uns dos outros, a não ser pela ordem do nonce de quem assina.
   */
  async garantir(pedidos: readonly Pedido[], opcoes: { mesmoBloco?: boolean } = {}): Promise<RegistroDePasso[]> {
    const { rede } = this.o;
    const aEsperar: Pedido[] = [];

    // 1. Passos que falharam antes: para tudo.
    for (const p of pedidos) {
      if (situacaoDoPasso(this.estadoAtual, p.id) === "falhou") this.acusarFalha(p.id);
    }

    // 2. Passos assinados e sem recibo gravado: acha o recibo ou reenvia a mesma transação.
    let reenviou = false;
    for (const p of pedidos) {
      if (situacaoDoPasso(this.estadoAtual, p.id) !== "retomar") continue;
      const r = this.estadoAtual.passos[p.id]!;
      if ((await this.recibo(r.hash)) === null) {
        const usados = await this.ler(`consultar o nonce de ${r.de}`, () => rede.publico.getTransactionCount({ address: r.de, blockTag: "latest" }));
        if (usados > r.nonce) {
          throw new ErroDePasso(
            p.id,
            `a transação ${r.hash} (nonce ${r.nonce}) não tem recibo, mas a carteira ${r.de} já usou ${usados} nonces. ` +
              "Outra transação tomou o lugar dela. Confira no explorador antes de continuar.",
          );
        }
        this.o.log(`  retomando ${p.id}: reenviando a mesma transação (${r.hash})`);
        await this.transmitir(p.id, r.bruta!);
        reenviou = true;
      } else {
        this.o.log(`  retomando ${p.id}: a transação ${r.hash} já estava em bloco`);
      }
      aEsperar.push(p);
    }
    if (reenviou && rede.teste !== null) await rede.teste.mine({ blocks: 1 });

    // 3. Passos novos: assina todos, grava o estado, e só então envia.
    const novos = pedidos.filter((p) => situacaoDoPasso(this.estadoAtual, p.id) === "novo");
    if (novos.length > 0) {
      const taxas = await this.taxas();
      const proximoNonce = new Map<Endereco, number>();
      const preparadas: { pedido: Pedido; conta: LocalAccount; nonce: number; gas: bigint }[] = [];
      const custoMaximo = new Map<Endereco, bigint>();
      for (const p of novos) {
        const conta = this.o.contas.get(p.de);
        if (conta === undefined) throw new ErroDePasso(p.id, `não tenho a chave da carteira ${p.de}`);
        let nonce = proximoNonce.get(p.de);
        if (nonce === undefined) {
          nonce = await this.ler(`consultar o nonce de ${p.de}`, () => rede.publico.getTransactionCount({ address: p.de, blockTag: "latest" }));
          // Transações desta carteira assinadas e ainda sem recibo ocupam os nonces seguintes.
          for (const r of Object.values(this.estadoAtual.passos)) {
            if (r.situacao === "assinada" && r.de === p.de && r.nonce >= nonce) nonce = r.nonce + 1;
          }
        }
        proximoNonce.set(p.de, nonce + 1);
        const chamada = { account: p.de, to: p.para, data: p.dados, value: p.valor ?? 0n };
        const gas =
          p.gas ??
          ((await comRetentativa(() => rede.publico.estimateGas(chamada), {
            oQue: `estimar o gás do passo ${p.id}`,
            definitivo: (erro) => dadosDoRevert(erro) !== null || /revert/i.test(textoDoErro(erro)),
          }).catch((erro: unknown) => {
            throw new ErroDePasso(p.id, `a simulação foi recusada (${textoDoErro(erro).slice(0, 300)}). Nada foi enviado.`, { cause: erro });
          })) *
            125n) /
            100n;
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
              `(gás a até ${taxas.maxFeePerGas} wei). Nada foi enviado. Mande mais moeda de teste para ela ou espere o gás baixar.`,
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
          ...taxas,
        });
        this.estadoAtual = comAssinatura(this.estadoAtual, p.id, {
          situacao: "assinada",
          de: p.de,
          nonce,
          hash: keccak256(bruta),
          bruta,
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
        for (const a of assinadas) await this.transmitir(a.pedido.id, a.bruta);
        if (juntar) await rede.teste!.mine({ blocks: 1 });
      } finally {
        if (juntar) await rede.teste!.setAutomine(true);
      }
      aEsperar.push(...novos);
    }

    // 4. Espera os recibos, grava e confere.
    await this.esperar(aEsperar);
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

  private async esperar(pedidos: readonly Pedido[]): Promise<void> {
    const { rede } = this.o;
    const pendentes = new Set(pedidos.map((p) => p.id));
    const limite = Date.now() + rede.esperaMaximaMs;
    let maiorBloco = 0n;
    while (pendentes.size > 0) {
      for (const id of [...pendentes]) {
        const r = this.estadoAtual.passos[id]!;
        const recibo = await this.recibo(r.hash);
        if (recibo === null) continue;
        if (recibo.blockNumber > maiorBloco) maiorBloco = recibo.blockNumber;
        this.estadoAtual = comRecibo(this.estadoAtual, id, {
          bloco: Number(recibo.blockNumber),
          timestamp: await this.horaDoBloco(recibo.blockNumber),
          status: recibo.status,
          gasUsado: recibo.gasUsed.toString(),
          precoDoGas: recibo.effectiveGasPrice.toString(),
          ...(recibo.contractAddress ? { contrato: recibo.contractAddress.toLowerCase() as Endereco } : {}),
        });
        this.o.gravar(this.estadoAtual);
        pendentes.delete(id);
      }
      if (pendentes.size === 0) break;
      if (Date.now() > limite) {
        throw new Error(
          `${pendentes.size} transações não entraram em bloco em ${Math.round(rede.esperaMaximaMs / 1000)} s: ${[...pendentes].join(", ")}. ` +
            "Elas estão gravadas no estado.json; rode o setup de novo para retomar.",
        );
      }
      await dormir(rede.intervaloMs);
    }
    // Confirmações: espera a rede andar um pouco antes de seguir, para um bloco descartado não levar o passo junto.
    if (this.o.confirmacoes > 0 && pedidos.length > 0) {
      const alvo = maiorBloco + BigInt(this.o.confirmacoes);
      while ((await this.ler("consultar o bloco atual", () => rede.publico.getBlockNumber())) < alvo) {
        if (Date.now() > limite + rede.esperaMaximaMs) throw new Error(`a rede não chegou ao bloco ${alvo}; rode o setup de novo para retomar`);
        await dormir(rede.intervaloMs);
      }
      for (const p of pedidos) {
        const r = this.estadoAtual.passos[p.id]!;
        const recibo = await this.recibo(r.hash);
        if (recibo === null || Number(recibo.blockNumber) !== r.bloco) {
          throw new ErroDePasso(
            p.id,
            `a transação ${r.hash} saiu do bloco ${r.bloco} (reorganização da rede). Confira no explorador e ajuste o estado.json antes de continuar.`,
          );
        }
      }
    }
  }
}
