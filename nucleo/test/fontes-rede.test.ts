// Leitura on-chain atrás da interface Fontes (ADR 0023, ADR 0025 item 6 e ADR 0026). Dono: B (Nader).
// Nenhum teste aqui usa a rede. São três níveis:
//   1. leitores de mentira (um objeto com readContract), para os mapeamentos e a troca de RPC;
//   2. o viem de verdade falando com um nó de mentira no lugar do fetch, para a ABI e a decodificação;
//   3. a conferência do comprovante (conferirResposta) com prova real, lendo desse nó de mentira.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createPublicClient, decodeFunctionData, encodeFunctionResult, http, parseAbi } from "viem";
import {
  criarFontesDaRede,
  criarLeitoresPublicos,
  ErroDeFonte,
  type ChamadaDeLeitura,
  type FontesDaRede,
  type LeitorDeContrato,
} from "../src/fontes-rede";
import { abiCadeados, abiValorCota } from "../src/abis";
import { conferirFoto, conferirPedido, conferirResposta, criarRegistroEmMemoria } from "../src/conferencia";
import { criarMotor, type Motor } from "../src/comprovante";
import { MODULO_BN254 } from "../src/constantes";
import { campoParaHex, raizDaFoto, validarFoto } from "../src/foto";
import { criarPedido, montarResposta, prepararEntrada } from "../src/pedido";
import { impressao } from "../src/poseidon";
import type { Endereco, Foto, Pedido, Resposta } from "../src/tipos";

const CADEADOS = `0x${"c1".repeat(20)}` as Endereco;
const VALOR_COTA = `0x${"d2".repeat(20)}` as Endereco;
const ENDERECOS = { cadeados: CADEADOS, valorCota: VALOR_COTA };

const RAIZ = 0x1234abcdn;
const hex32 = (n: bigint) => `0x${n.toString(16).padStart(64, "0")}`;
const RAIZ_ZERO = hex32(0n);

// Respostas no formato em que o viem entrega: várias saídas viram uma lista; uint64 e uint256 vêm
// como bigint; uint32 vem como number.
const RAIZ_PUBLICADA = [hex32(RAIZ), 5_000_123n, 15] as const;
const RAIZ_NAO_PUBLICADA = [RAIZ_ZERO, 0n, 0] as const;
const VALOR = ["2026-11-30", 10_200_000n, 5_000_000n] as const;
const VALOR_INEXISTENTE = ["", 0n, 0n] as const;

type Funcao = "raizDe" | "ultimoSnapshot" | "versaoAtual" | "valorDe";
type Roteiro = Partial<Record<Funcao, unknown>>;

/** Leitor de mentira: responde o que o roteiro manda (valor fixo ou função) e anota as chamadas. */
function leitorDeMentira(roteiro: Roteiro) {
  const chamadas: ChamadaDeLeitura[] = [];
  const leitor: LeitorDeContrato = {
    async readContract(chamada) {
      chamadas.push(chamada);
      if (!(chamada.functionName in roteiro)) throw new Error(`função fora do roteiro: ${chamada.functionName}`);
      const resposta = roteiro[chamada.functionName as Funcao];
      return typeof resposta === "function" ? resposta(chamada.args ?? []) : resposta;
    },
  };
  return { leitor, chamadas };
}

/** O erro que o publicnode devolve quando a máquina não guarda o histórico (ADR 0026). */
const erro4444 = () => Object.assign(new Error("pruned history unavailable"), { code: 4444 });

/** Leitor que falha em toda chamada, como um RPC fora do ar. */
function leitorQueFalha(erro: () => unknown = erro4444) {
  const chamadas: ChamadaDeLeitura[] = [];
  const leitor: LeitorDeContrato = {
    async readContract(chamada) {
      chamadas.push(chamada);
      throw erro();
    },
  };
  return { leitor, chamadas };
}

function fontesCom(roteiro: Roteiro): FontesDaRede {
  return criarFontesDaRede({ leitores: [leitorDeMentira(roteiro).leitor], enderecos: ENDERECOS });
}

/** A promessa precisa falhar com ErroDeFonte; devolve o erro para o teste olhar o código. */
async function erroDe(promessa: Promise<unknown>): Promise<ErroDeFonte> {
  let resultado: unknown;
  try {
    resultado = await promessa;
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroDeFonte);
    return erro as ErroDeFonte;
  }
  throw new Error(`era para falhar, mas respondeu ${String(resultado)}`);
}

/** As cinco leituras, para os testes que valem para todas. */
const LEITURAS: [string, (f: FontesDaRede) => Promise<unknown>][] = [
  ["raizPublicada", (f) => f.raizPublicada(1)],
  ["raizCompleta", (f) => f.raizCompleta(1)],
  ["valor", (f) => f.valor(1, 1)],
  ["versaoAtual", (f) => f.versaoAtual(1)],
  ["ultimoSnapshot", (f) => f.ultimoSnapshot()],
];

const NADA_EXISTE: Roteiro = {
  raizDe: RAIZ_NAO_PUBLICADA,
  valorDe: VALOR_INEXISTENTE,
  versaoAtual: 0,
  ultimoSnapshot: 0n,
};
const TUDO_EXISTE: Roteiro = { raizDe: RAIZ_PUBLICADA, valorDe: VALOR, versaoAtual: 1, ultimoSnapshot: 1n };

describe("raiz da foto (Cadeados.raizDe)", () => {
  it("raiz publicada: raizPublicada devolve o número e raizCompleta traz bloco e folhas", async () => {
    const f = fontesCom({ raizDe: RAIZ_PUBLICADA });
    expect(await f.raizPublicada(1)).toBe(RAIZ);
    expect(await f.raizCompleta(1)).toEqual({ raiz: RAIZ, bloco: 5_000_123, nFolhas: 15 });
  });

  it("raiz zero quer dizer foto não publicada: null", async () => {
    const f = fontesCom({ raizDe: RAIZ_NAO_PUBLICADA });
    expect(await f.raizPublicada(7)).toBeNull();
    expect(await f.raizCompleta(7)).toBeNull();
  });

  it("chama raizDe no contrato Cadeados, com o snapshotId como inteiro grande", async () => {
    const { leitor, chamadas } = leitorDeMentira({ raizDe: RAIZ_PUBLICADA });
    await criarFontesDaRede({ leitores: [leitor], enderecos: ENDERECOS }).raizPublicada(3);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]).toMatchObject({ address: CADEADOS, functionName: "raizDe", args: [3n] });
    expect(Array.isArray(chamadas[0]!.abi)).toBe(true);
  });

  it("aceita hexadecimal em maiúsculas e a maior raiz que cabe no campo", async () => {
    const maior = MODULO_BN254 - 1n;
    expect(await fontesCom({ raizDe: [hex32(maior).toUpperCase().replace("0X", "0x"), 1n, 1] }).raizPublicada(1)).toBe(
      maior,
    );
  });

  it("uma foto sem nenhuma folha, mas com raiz publicada, existe", async () => {
    expect(await fontesCom({ raizDe: [hex32(RAIZ), 1n, 0] }).raizCompleta(1)).toEqual({ raiz: RAIZ, bloco: 1, nFolhas: 0 });
  });

  it.each([
    ["raiz igual ao módulo do campo", [hex32(MODULO_BN254), 1n, 1]],
    ["raiz acima do módulo do campo", [`0x${"f".repeat(64)}`, 1n, 1]],
    ["raiz zero com bloco preenchido", [RAIZ_ZERO, 5n, 0]],
    ["raiz zero com folhas preenchidas", [RAIZ_ZERO, 0n, 3]],
    ["raiz com menos de 32 bytes", ["0x1234", 1n, 1]],
    ["raiz sem 0x", ["12".repeat(32), 1n, 1]],
    ["raiz que não é texto", [RAIZ, 1n, 1]],
    ["bloco negativo", [hex32(RAIZ), -1n, 1]],
    ["bloco em texto", [hex32(RAIZ), "5", 1]],
    ["bloco que não cabe num número seguro", [hex32(RAIZ), 2n ** 53n, 1]],
    ["folhas fracionárias", [hex32(RAIZ), 1n, 1.5]],
    ["folhas que não cabem em uint32", [hex32(RAIZ), 1n, 2 ** 32]],
    ["lista com campo faltando", [hex32(RAIZ), 1n]],
    ["lista com campo sobrando", [hex32(RAIZ), 1n, 1, 1]],
    ["só o texto da raiz, sem lista", hex32(RAIZ)],
    ["objeto no lugar da lista", { raiz: hex32(RAIZ), bloco: 1n, nFolhas: 1 }],
    ["null", null],
    ["undefined", undefined],
  ])("resposta incoerente vira erro, nunca null: %s", async (_nome, resposta) => {
    const f = fontesCom({ raizDe: resposta });
    expect((await erroDe(f.raizPublicada(1))).codigo).toBe("RESPOSTA_INVALIDA");
    expect((await erroDe(f.raizCompleta(1))).codigo).toBe("RESPOSTA_INVALIDA");
  });
});

describe("última foto (Cadeados.ultimoSnapshot)", () => {
  it("zero quer dizer nenhuma foto: null", async () => {
    expect(await fontesCom({ ultimoSnapshot: 0n }).ultimoSnapshot()).toBeNull();
  });

  it("devolve o número da última foto e chama o contrato Cadeados sem argumentos", async () => {
    const { leitor, chamadas } = leitorDeMentira({ ultimoSnapshot: 7n });
    expect(await criarFontesDaRede({ leitores: [leitor], enderecos: ENDERECOS }).ultimoSnapshot()).toBe(7);
    expect(chamadas[0]).toMatchObject({ address: CADEADOS, functionName: "ultimoSnapshot" });
    expect(chamadas[0]!.args ?? []).toEqual([]);
  });

  it.each([
    ["negativo", -1n],
    ["não cabe num número seguro", 2n ** 53n],
    ["texto", "7"],
    ["fracionário", 1.5],
    ["NaN", Number.NaN],
    ["null", null],
    ["lista", [7n]],
  ])("resposta incoerente vira erro: %s", async (_nome, resposta) => {
    expect((await erroDe(fontesCom({ ultimoSnapshot: resposta }).ultimoSnapshot())).codigo).toBe("RESPOSTA_INVALIDA");
  });
});

describe("versão mais nova do valor (ValorCota.versaoAtual)", () => {
  it("zero quer dizer nada publicado: null", async () => {
    expect(await fontesCom({ versaoAtual: 0 }).versaoAtual(1)).toBeNull();
  });

  it("devolve a versão e chama versaoAtual no contrato ValorCota", async () => {
    const { leitor, chamadas } = leitorDeMentira({ versaoAtual: 3 });
    expect(await criarFontesDaRede({ leitores: [leitor], enderecos: ENDERECOS }).versaoAtual(4)).toBe(3);
    expect(chamadas[0]).toMatchObject({ address: VALOR_COTA, functionName: "versaoAtual", args: [4n] });
  });

  it("aceita a versão como bigint (outro decodificador)", async () => {
    expect(await fontesCom({ versaoAtual: 2n }).versaoAtual(1)).toBe(2);
    expect(await fontesCom({ versaoAtual: 0n }).versaoAtual(1)).toBeNull();
  });

  it.each([
    ["negativo", -1],
    ["fracionário", 1.5],
    ["não cabe em uint32", 2 ** 32],
    ["texto", "3"],
    ["null", null],
    ["undefined", undefined],
  ])("resposta incoerente vira erro: %s", async (_nome, resposta) => {
    expect((await erroDe(fontesCom({ versaoAtual: resposta }).versaoAtual(1))).codigo).toBe("RESPOSTA_INVALIDA");
  });
});

describe("preço e câmbio de uma versão (ValorCota.valorDe)", () => {
  it('("", 0, 0) quer dizer que a versão não existe: null, inclusive a versão 0', async () => {
    const f = fontesCom({ valorDe: VALOR_INEXISTENTE });
    expect(await f.valor(1, 9)).toBeNull();
    expect(await f.valor(1, 0)).toBeNull();
  });

  it("versão 1: ValorPublicado com preço e câmbio em texto decimal, sem correção", async () => {
    expect(await fontesCom({ valorDe: VALOR }).valor(1, 1)).toEqual({
      versao: 1,
      dataISO: "2026-11-30",
      precoCotaUSD6: "10200000",
      cambioBRLporUSD6: "5000000",
      corrigido: false,
    });
  });

  it("versão acima de 1 é correção", async () => {
    const valor = await fontesCom({ valorDe: VALOR }).valor(1, 2);
    expect(valor).toMatchObject({ versao: 2, corrigido: true });
  });

  it("chama valorDe no contrato ValorCota, com snapshotId inteiro grande e versão number", async () => {
    const { leitor, chamadas } = leitorDeMentira({ valorDe: VALOR });
    await criarFontesDaRede({ leitores: [leitor], enderecos: ENDERECOS }).valor(5, 2);
    expect(chamadas[0]).toMatchObject({ address: VALOR_COTA, functionName: "valorDe", args: [5n, 2] });
  });

  it("valores enormes continuam exatos (nada passa por ponto flutuante)", async () => {
    const preco = 123_456_789_012_345_678_901_234_567_890n;
    const cambio = 2n ** 256n - 1n;
    const valor = await fontesCom({ valorDe: ["2026-12-02", preco, cambio] }).valor(1, 1);
    expect(valor?.precoCotaUSD6).toBe("123456789012345678901234567890");
    expect(valor?.cambioBRLporUSD6).toBe(cambio.toString());
  });

  it("aceita 29 de fevereiro em ano bissexto", async () => {
    expect((await fontesCom({ valorDe: ["2028-02-29", 1n, 1n] }).valor(1, 1))?.dataISO).toBe("2028-02-29");
  });

  it.each([
    ["data vazia com preço", ["", 10_200_000n, 0n]],
    ["data vazia com câmbio", ["", 0n, 5_000_000n]],
    ["data vazia com preço e câmbio", ["", 10_200_000n, 5_000_000n]],
    ["data com preço zero", ["2026-11-30", 0n, 5_000_000n]],
    ["data com câmbio zero", ["2026-11-30", 10_200_000n, 0n]],
    ["data sem preço nem câmbio", ["2026-11-30", 0n, 0n]],
    ["data em outro formato", ["30/11/2026", 10_200_000n, 5_000_000n]],
    ["data sem os zeros", ["2026-1-5", 10_200_000n, 5_000_000n]],
    ["data com hora", ["2026-11-30T00:00:00Z", 10_200_000n, 5_000_000n]],
    ["mês 13", ["2026-13-01", 10_200_000n, 5_000_000n]],
    ["dia 30 de fevereiro", ["2026-02-30", 10_200_000n, 5_000_000n]],
    ["29 de fevereiro fora de ano bissexto", ["2026-02-29", 10_200_000n, 5_000_000n]],
    ["data que não é texto", [20261130, 10_200_000n, 5_000_000n]],
    ["preço negativo", ["2026-11-30", -1n, 5_000_000n]],
    ["preço fracionário", ["2026-11-30", 10.2, 5_000_000n]],
    ["preço em texto", ["2026-11-30", "10200000", 5_000_000n]],
    ["câmbio que não cabe em uint256", ["2026-11-30", 10_200_000n, 2n ** 256n]],
    ["lista com campo faltando", ["2026-11-30", 10_200_000n]],
    ["null", null],
    ["objeto no lugar da lista", { dataISO: "2026-11-30", precoCotaUSD6: 1n, cambioBRLporUSD6: 1n }],
  ])("resposta incoerente vira erro, nunca null: %s", async (_nome, resposta) => {
    expect((await erroDe(fontesCom({ valorDe: resposta }).valor(1, 1))).codigo).toBe("RESPOSTA_INVALIDA");
  });
});

describe("principal e reservas", () => {
  it.each(LEITURAS)("%s: o principal falha e a reserva responde", async (_nome, ler) => {
    const principal = leitorQueFalha();
    const reserva = leitorDeMentira(TUDO_EXISTE);
    const f = criarFontesDaRede({ leitores: [principal.leitor, reserva.leitor], enderecos: ENDERECOS });
    expect(await ler(f)).not.toBeNull();
    expect(principal.chamadas).toHaveLength(1);
    expect(reserva.chamadas).toHaveLength(1);
  });

  it.each(LEITURAS)("%s: a reserva só é chamada quando o principal falha", async (_nome, ler) => {
    const principal = leitorDeMentira(TUDO_EXISTE);
    const reserva = leitorDeMentira(TUDO_EXISTE);
    const f = criarFontesDaRede({ leitores: [principal.leitor, reserva.leitor], enderecos: ENDERECOS });
    expect(await ler(f)).not.toBeNull();
    expect(principal.chamadas).toHaveLength(1);
    expect(reserva.chamadas).toHaveLength(0);
  });

  it.each(LEITURAS)('%s: "não existe" dito pelo principal é resposta válida e não chama a reserva', async (_nome, ler) => {
    const principal = leitorDeMentira(NADA_EXISTE);
    const reserva = leitorDeMentira(TUDO_EXISTE);
    const f = criarFontesDaRede({ leitores: [principal.leitor, reserva.leitor], enderecos: ENDERECOS });
    expect(await ler(f)).toBeNull();
    expect(reserva.chamadas).toHaveLength(0);
  });

  it.each(LEITURAS)("%s: erro de RPC nunca vira null; todos falharam, exceção com código", async (_nome, ler) => {
    const a = leitorQueFalha();
    const b = leitorQueFalha(() => new Error("rate limit exceeded"));
    const f = criarFontesDaRede({ leitores: [a.leitor, b.leitor], enderecos: ENDERECOS });
    const erro = await erroDe(ler(f));
    expect(erro.codigo).toBe("FONTE_INDISPONIVEL");
    expect(erro.name).toBe("ErroDeFonte");
    expect(a.chamadas).toHaveLength(1);
    expect(b.chamadas).toHaveLength(1);
    // o erro guarda o que cada leitor disse, na ordem, para o diagnóstico
    expect(erro.falhas.map((x) => x.leitor)).toEqual([0, 1]);
    expect((erro.falhas[0]!.erro as { code: number }).code).toBe(4444);
    expect((erro.cause as Error).message).toBe("rate limit exceeded");
  });

  it("o terceiro leitor responde quando os dois primeiros falham", async () => {
    const terceiro = leitorDeMentira(TUDO_EXISTE);
    const f = criarFontesDaRede({
      leitores: [leitorQueFalha().leitor, leitorQueFalha().leitor, terceiro.leitor],
      enderecos: ENDERECOS,
    });
    expect(await f.raizPublicada(1)).toBe(RAIZ);
  });

  it("leitor que lança fora de uma promessa também conta como falha", async () => {
    const torto: LeitorDeContrato = {
      readContract() {
        throw new TypeError("fetch failed");
      },
    };
    const f = criarFontesDaRede({ leitores: [torto, leitorDeMentira(TUDO_EXISTE).leitor], enderecos: ENDERECOS });
    expect(await f.versaoAtual(1)).toBe(1);
    const sozinho = criarFontesDaRede({ leitores: [torto], enderecos: ENDERECOS });
    expect((await erroDe(sozinho.versaoAtual(1))).codigo).toBe("FONTE_INDISPONIVEL");
  });

  it("resposta incoerente do principal: tenta a reserva", async () => {
    const principal = leitorDeMentira({ raizDe: [hex32(MODULO_BN254), 1n, 1] });
    const reserva = leitorDeMentira(TUDO_EXISTE);
    const f = criarFontesDaRede({ leitores: [principal.leitor, reserva.leitor], enderecos: ENDERECOS });
    expect(await f.raizPublicada(1)).toBe(RAIZ);
    expect(reserva.chamadas).toHaveLength(1);
  });

  it("todos responderam algo incoerente: RESPOSTA_INVALIDA; um fora do ar e outro incoerente: FONTE_INDISPONIVEL", async () => {
    const incoerente = () => leitorDeMentira({ valorDe: ["", 1n, 1n] }).leitor;
    const todos = criarFontesDaRede({ leitores: [incoerente(), incoerente()], enderecos: ENDERECOS });
    expect((await erroDe(todos.valor(1, 1))).codigo).toBe("RESPOSTA_INVALIDA");
    const misto = criarFontesDaRede({ leitores: [leitorQueFalha().leitor, incoerente()], enderecos: ENDERECOS });
    const erro = await erroDe(misto.valor(1, 1));
    expect(erro.codigo).toBe("FONTE_INDISPONIVEL");
    expect(erro.falhas).toHaveLength(2);
  });

  it("tentativasPorLeitor: insiste no mesmo leitor antes de passar para o próximo", async () => {
    let vez = 0;
    const instavel = leitorDeMentira({
      versaoAtual: () => {
        vez += 1;
        if (vez === 1) throw erro4444();
        return 4;
      },
    });
    const reserva = leitorDeMentira(TUDO_EXISTE);
    const f = criarFontesDaRede({
      leitores: [instavel.leitor, reserva.leitor],
      enderecos: ENDERECOS,
      tentativasPorLeitor: 2,
    });
    expect(await f.versaoAtual(1)).toBe(4);
    expect(instavel.chamadas).toHaveLength(2);
    expect(reserva.chamadas).toHaveLength(0);
  });

  it("tentativasPorLeitor: esgota as tentativas de cada leitor, na ordem, e conta todas no erro", async () => {
    const a = leitorQueFalha();
    const b = leitorQueFalha();
    const f = criarFontesDaRede({ leitores: [a.leitor, b.leitor], enderecos: ENDERECOS, tentativasPorLeitor: 3 });
    const erro = await erroDe(f.raizPublicada(1));
    expect(a.chamadas).toHaveLength(3);
    expect(b.chamadas).toHaveLength(3);
    expect(erro.falhas.map((x) => [x.leitor, x.tentativa])).toEqual([
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 1],
      [1, 2],
      [1, 3],
    ]);
  });

  it("sem tentativasPorLeitor, cada leitor é tentado uma vez", async () => {
    const a = leitorQueFalha();
    await erroDe(criarFontesDaRede({ leitores: [a.leitor], enderecos: ENDERECOS }).ultimoSnapshot());
    expect(a.chamadas).toHaveLength(1);
  });
});

describe("entradas inválidas", () => {
  const SNAPSHOTS_INVALIDOS: [string, unknown][] = [
    ["negativo", -1],
    ["fracionário", 1.5],
    ["acima do inteiro seguro", Number.MAX_SAFE_INTEGER + 1],
    ["NaN", Number.NaN],
    ["infinito", Number.POSITIVE_INFINITY],
    ["texto", "1"],
    ["bigint", 1n],
    ["null", null],
    ["undefined", undefined],
  ];

  it.each(SNAPSHOTS_INVALIDOS)("snapshotId %s: ENTRADA_INVALIDA, sem consultar a rede", async (_nome, snapshotId) => {
    const { leitor, chamadas } = leitorDeMentira(TUDO_EXISTE);
    const f = criarFontesDaRede({ leitores: [leitor], enderecos: ENDERECOS });
    const id = snapshotId as number;
    for (const ler of [() => f.raizPublicada(id), () => f.raizCompleta(id), () => f.versaoAtual(id), () => f.valor(id, 1)]) {
      expect((await erroDe(ler())).codigo).toBe("ENTRADA_INVALIDA");
    }
    expect(chamadas).toHaveLength(0);
  });

  it.each([
    ["negativa", -1],
    ["fracionária", 1.5],
    ["não cabe em uint32", 2 ** 32],
    ["NaN", Number.NaN],
    ["texto", "1"],
    ["undefined", undefined],
  ])("versão %s: ENTRADA_INVALIDA, sem consultar a rede", async (_nome, versao) => {
    const { leitor, chamadas } = leitorDeMentira(TUDO_EXISTE);
    const f = criarFontesDaRede({ leitores: [leitor], enderecos: ENDERECOS });
    expect((await erroDe(f.valor(1, versao as number))).codigo).toBe("ENTRADA_INVALIDA");
    expect(chamadas).toHaveLength(0);
  });

  it("os limites são aceitos: snapshot 0, maior inteiro seguro e maior versão uint32", async () => {
    const { leitor, chamadas } = leitorDeMentira(NADA_EXISTE);
    const f = criarFontesDaRede({ leitores: [leitor], enderecos: ENDERECOS });
    expect(await f.raizPublicada(0)).toBeNull();
    expect(await f.raizPublicada(Number.MAX_SAFE_INTEGER)).toBeNull();
    expect(await f.valor(0, 2 ** 32 - 1)).toBeNull();
    expect(chamadas.map((c) => c.args)).toEqual([[0n], [9_007_199_254_740_991n], [0n, 4_294_967_295]]);
  });
});

describe("configuração", () => {
  const leitor = leitorDeMentira(TUDO_EXISTE).leitor;
  const comErro = (monta: () => unknown): ErroDeFonte => {
    try {
      monta();
    } catch (erro) {
      expect(erro).toBeInstanceOf(ErroDeFonte);
      return erro as ErroDeFonte;
    }
    throw new Error("era para recusar a configuração");
  };

  it.each([
    ["sem leitores", { leitores: [], enderecos: ENDERECOS }],
    ["leitores que não são lista", { leitores: leitor, enderecos: ENDERECOS }],
    ["leitor sem readContract", { leitores: [{}], enderecos: ENDERECOS }],
    ["sem endereços", { leitores: [leitor] }],
    ["endereço curto", { leitores: [leitor], enderecos: { ...ENDERECOS, cadeados: "0x1234" } }],
    ["endereço ausente", { leitores: [leitor], enderecos: { cadeados: CADEADOS } }],
    [
      "endereço com soma de verificação errada",
      // o endereço certo começa com 0x5FbD...; com o F em minúscula, a soma não confere
      { leitores: [leitor], enderecos: { ...ENDERECOS, valorCota: "0x5fbDB2315678afecb367f032d93F642f64180aa3" } },
    ],
    ["os dois contratos no mesmo endereço", { leitores: [leitor], enderecos: { cadeados: CADEADOS, valorCota: CADEADOS } }],
    ["tentativas zero", { leitores: [leitor], enderecos: ENDERECOS, tentativasPorLeitor: 0 }],
    ["tentativas fracionárias", { leitores: [leitor], enderecos: ENDERECOS, tentativasPorLeitor: 1.5 }],
    ["tentativas demais", { leitores: [leitor], enderecos: ENDERECOS, tentativasPorLeitor: 11 }],
  ])("recusa na hora de criar: %s", (_nome, opcoes) => {
    expect(comErro(() => criarFontesDaRede(opcoes as never)).codigo).toBe("CONFIGURACAO_INVALIDA");
  });

  it("aceita endereço com soma de verificação certa", async () => {
    const f = criarFontesDaRede({
      leitores: [leitor],
      enderecos: { cadeados: "0x5FbDB2315678afecb367f032d93F642f64180aa3", valorCota: VALOR_COTA },
    });
    expect(await f.raizPublicada(1)).toBe(RAIZ);
  });

  it.each([
    ["sem endereços de RPC", [[], 11155111]],
    ["endereço que não é http", [["ws://exemplo.invalid"], 11155111]],
    ["endereço vazio", [[""], 11155111]],
    ["chainId zero", [["https://rpc.exemplo.invalid"], 0]],
    ["chainId fracionário", [["https://rpc.exemplo.invalid"], 1.5]],
  ])("criarLeitoresPublicos recusa: %s", (_nome, [urls, chainId]) => {
    expect(comErro(() => criarLeitoresPublicos(urls as string[], chainId as number)).codigo).toBe(
      "CONFIGURACAO_INVALIDA",
    );
  });
});

// ---------------------------------------------------------------------------------------------
// Daqui para baixo, o viem de verdade: ele codifica a chamada, manda ao "nó" e decodifica a resposta.
// O nó de mentira usa as assinaturas copiadas da seção 6.1 do CLAUDE.md, e não a ABI de
// fontes-rede.ts. Se as duas divergirem, o nó não reconhece a chamada e o teste falha.

const ABI_CADEADOS_6_1 = parseAbi([
  "function raizDe(uint64 snapshotId) external view returns (bytes32 raiz, uint64 bloco, uint32 nFolhas)",
  "function ultimoSnapshot() external view returns (uint64)",
]);
const ABI_VALOR_COTA_6_1 = parseAbi([
  "function versaoAtual(uint64 snapshotId) external view returns (uint32)",
  "function valorDe(uint64 snapshotId, uint32 versao) external view returns (string memory dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6)",
]);

const SEPOLIA = 11155111;
const RPC_PRINCIPAL = "https://principal.exemplo.invalid/";
const RPC_RESERVA = "https://reserva.exemplo.invalid/";

type FotoNaCadeia = { raiz: bigint; bloco: bigint; nFolhas: number };
type ValorNaCadeia = { dataISO: string; preco: bigint; cambio: bigint };
/** O estado dos dois contratos, como eles guardam. */
type Cadeia = { fotos: Map<number, FotoNaCadeia>; valores: Map<number, ValorNaCadeia[]> };

type PedidoRpc = { url: string; init: RequestInit; metodo: string; params: unknown[] };
type Chamada = { contrato: "Cadeados" | "ValorCota"; funcao: string; args: readonly unknown[] };

function respostaJson(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });
}

/**
 * Um nó de mentira no lugar do fetch. Responde eth_chainId e eth_call como os contratos responderiam
 * (ADR 0023): nunca reverte, devolve zeros para o que não existe. `interferir` deixa um teste trocar
 * a resposta (fora do ar, limite estourado, histórico podado).
 */
function noDeMentira(cadeia: Cadeia, opcoes: { chainId?: number; interferir?: (p: PedidoRpc) => Response | Promise<Response> | undefined } = {}) {
  const pedidos: PedidoRpc[] = [];
  const chamadas: Chamada[] = [];

  function responderChamada(para: string, dados: `0x${string}`): `0x${string}` {
    if (para.toLowerCase() === CADEADOS) {
      const { functionName, args } = decodeFunctionData({ abi: ABI_CADEADOS_6_1, data: dados });
      chamadas.push({ contrato: "Cadeados", funcao: functionName, args: args ?? [] });
      if (functionName === "ultimoSnapshot") {
        const ultima = Math.max(0, ...cadeia.fotos.keys());
        return encodeFunctionResult({ abi: ABI_CADEADOS_6_1, functionName, result: BigInt(ultima) });
      }
      const foto = cadeia.fotos.get(Number(args[0])) ?? { raiz: 0n, bloco: 0n, nFolhas: 0 };
      return encodeFunctionResult({
        abi: ABI_CADEADOS_6_1,
        functionName,
        result: [hex32(foto.raiz) as `0x${string}`, foto.bloco, foto.nFolhas],
      });
    }
    if (para.toLowerCase() === VALOR_COTA) {
      const { functionName, args } = decodeFunctionData({ abi: ABI_VALOR_COTA_6_1, data: dados });
      chamadas.push({ contrato: "ValorCota", funcao: functionName, args });
      const versoes = cadeia.valores.get(Number(args[0])) ?? [];
      if (functionName === "versaoAtual") {
        return encodeFunctionResult({ abi: ABI_VALOR_COTA_6_1, functionName, result: versoes.length });
      }
      const v = versoes[args[1] - 1] ?? { dataISO: "", preco: 0n, cambio: 0n };
      return encodeFunctionResult({
        abi: ABI_VALOR_COTA_6_1,
        functionName,
        result: [v.dataISO, v.preco, v.cambio],
      });
    }
    return "0x"; // endereço sem contrato
  }

  const fetchFn = async (alvo: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const corpo = JSON.parse(String(init?.body)) as { id: number; method: string; params?: unknown[] };
    const pedido: PedidoRpc = { url: String(alvo), init: init ?? {}, metodo: corpo.method, params: corpo.params ?? [] };
    pedidos.push(pedido);
    const troca = await opcoes.interferir?.(pedido);
    if (troca) return troca;
    if (corpo.method === "eth_chainId") {
      return respostaJson({ jsonrpc: "2.0", id: corpo.id, result: `0x${(opcoes.chainId ?? SEPOLIA).toString(16)}` });
    }
    if (corpo.method === "eth_call") {
      const { to, data } = corpo.params![0] as { to: string; data: `0x${string}` };
      return respostaJson({ jsonrpc: "2.0", id: corpo.id, result: responderChamada(to, data) });
    }
    return respostaJson({ jsonrpc: "2.0", id: corpo.id, error: { code: -32601, message: "method not found" } });
  };

  return { fetchFn, pedidos, chamadas, deMetodo: (metodo: string) => pedidos.filter((p) => p.metodo === metodo) };
}

/** Erro JSON-RPC como o do publicnode com histórico podado (ADR 0026). */
const podado = (p: PedidoRpc) =>
  p.metodo === "eth_call"
    ? respostaJson({ jsonrpc: "2.0", id: 1, error: { code: 4444, message: "pruned history unavailable" } })
    : undefined;
const limiteEstourado = () => respostaJson({ error: "rate limit" }, 429);

function cadeiaDeExemplo(): Cadeia {
  return {
    fotos: new Map([
      [1, { raiz: RAIZ, bloco: 5_000_123n, nFolhas: 15 }],
      [2, { raiz: RAIZ + 1n, bloco: 5_007_300n, nFolhas: 16 }],
    ]),
    valores: new Map([
      [
        1,
        [
          { dataISO: "2026-11-30", preco: 10_200_000n, cambio: 5_000_000n },
          { dataISO: "2026-11-30", preco: 10_250_000n, cambio: 5_000_000n },
        ],
      ],
    ]),
  };
}

function fontesDoNo(no: ReturnType<typeof noDeMentira>, mais: Parameters<typeof criarLeitoresPublicos>[2] = {}) {
  return criarFontesDaRede({
    leitores: criarLeitoresPublicos([RPC_PRINCIPAL], SEPOLIA, { fetchFn: no.fetchFn, ...mais }),
    enderecos: ENDERECOS,
  });
}

describe("criarLeitoresPublicos: o viem de verdade contra um nó de mentira", () => {
  it("lê as quatro funções de consulta e decodifica como o contrato publicou", async () => {
    const no = noDeMentira(cadeiaDeExemplo());
    const f = fontesDoNo(no);

    expect(await f.ultimoSnapshot()).toBe(2);
    expect(await f.raizPublicada(1)).toBe(RAIZ);
    expect(await f.raizCompleta(2)).toEqual({ raiz: RAIZ + 1n, bloco: 5_007_300, nFolhas: 16 });
    expect(await f.versaoAtual(1)).toBe(2);
    expect(await f.valor(1, 1)).toEqual({
      versao: 1,
      dataISO: "2026-11-30",
      precoCotaUSD6: "10200000",
      cambioBRLporUSD6: "5000000",
      corrigido: false,
    });
    expect(await f.valor(1, 2)).toEqual({
      versao: 2,
      dataISO: "2026-11-30",
      precoCotaUSD6: "10250000",
      cambioBRLporUSD6: "5000000",
      corrigido: true,
    });

    // o que chegou aos contratos: a função certa, no contrato certo, só com snapshotId e versão
    expect(no.chamadas).toEqual([
      { contrato: "Cadeados", funcao: "ultimoSnapshot", args: [] },
      { contrato: "Cadeados", funcao: "raizDe", args: [1n] },
      { contrato: "Cadeados", funcao: "raizDe", args: [2n] },
      { contrato: "ValorCota", funcao: "versaoAtual", args: [1n] },
      { contrato: "ValorCota", funcao: "valorDe", args: [1n, 1] },
      { contrato: "ValorCota", funcao: "valorDe", args: [1n, 2] },
    ]);
  });

  it('"não existe" nas quatro funções: null, sem erro', async () => {
    const f = fontesDoNo(noDeMentira({ fotos: new Map(), valores: new Map() }));
    expect(await f.ultimoSnapshot()).toBeNull();
    expect(await f.raizPublicada(1)).toBeNull();
    expect(await f.raizCompleta(1)).toBeNull();
    expect(await f.versaoAtual(1)).toBeNull();
    expect(await f.valor(1, 1)).toBeNull();
    expect(await f.valor(1, 0)).toBeNull();
  });

  it("o pedido HTTP vai para o endereço do RPC, por POST, sem credentials (ADR 0026)", async () => {
    const no = noDeMentira(cadeiaDeExemplo());
    await fontesDoNo(no).raizPublicada(1);
    expect(no.pedidos.length).toBeGreaterThan(0);
    for (const p of no.pedidos) {
      expect(p.url).toBe(RPC_PRINCIPAL);
      expect(p.init.method).toBe("POST");
      expect(p.init.credentials).toBeUndefined();
    }
  });

  it("a chamada lê o estado atual, sem fixar bloco antigo (não sofre com a poda do histórico)", async () => {
    const no = noDeMentira(cadeiaDeExemplo());
    await fontesDoNo(no).raizPublicada(1);
    const [chamada, bloco] = no.deMetodo("eth_call")[0]!.params as [Record<string, unknown>, unknown];
    expect(Object.keys(chamada).sort()).toEqual(["data", "to"]);
    expect(bloco === undefined || bloco === "latest").toBe(true);
  });

  it("a rede é conferida uma vez por leitor, não a cada leitura", async () => {
    const no = noDeMentira(cadeiaDeExemplo());
    const f = fontesDoNo(no);
    await Promise.all([f.raizPublicada(1), f.versaoAtual(1), f.ultimoSnapshot()]);
    await f.valor(1, 1);
    expect(no.deMetodo("eth_chainId")).toHaveLength(1);
    expect(no.deMetodo("eth_call")).toHaveLength(4);
  });

  it("RPC de outra rede: REDE_ERRADA, e nenhuma chamada aos contratos é feita nele", async () => {
    const outraRede = noDeMentira(cadeiaDeExemplo(), { chainId: 84532 });
    const f = fontesDoNo(outraRede);
    for (const [, ler] of LEITURAS) expect((await erroDe(ler(f))).codigo).toBe("REDE_ERRADA");
    expect(outraRede.deMetodo("eth_call")).toHaveLength(0);
  });

  it("RPC de outra rede como principal: a reserva na rede certa responde", async () => {
    const outraRede = noDeMentira({ fotos: new Map([[1, { raiz: 0xdeadn, bloco: 1n, nFolhas: 1 }]]), valores: new Map() }, { chainId: 1 });
    const certa = noDeMentira(cadeiaDeExemplo());
    const fetchFn = (alvo: string | URL | Request, init?: RequestInit) =>
      (String(alvo) === RPC_PRINCIPAL ? outraRede : certa).fetchFn(alvo, init);
    const f = criarFontesDaRede({
      leitores: criarLeitoresPublicos([RPC_PRINCIPAL, RPC_RESERVA], SEPOLIA, { fetchFn }),
      enderecos: ENDERECOS,
    });
    expect(await f.raizPublicada(1)).toBe(RAIZ);
    expect(certa.pedidos.every((p) => p.url === RPC_RESERVA)).toBe(true);
  });

  it("a conferência da rede falhou por erro passageiro: tenta de novo na leitura seguinte", async () => {
    let primeira = true;
    const no = noDeMentira(cadeiaDeExemplo(), {
      interferir: (p) => {
        if (p.metodo !== "eth_chainId" || !primeira) return undefined;
        primeira = false;
        return limiteEstourado();
      },
    });
    const f = fontesDoNo(no);
    expect((await erroDe(f.raizPublicada(1))).codigo).toBe("FONTE_INDISPONIVEL");
    expect(await f.raizPublicada(1)).toBe(RAIZ);
  });

  it.each([
    ["histórico podado (4444)", podado],
    ["limite estourado (HTTP 429)", (p: PedidoRpc) => (p.metodo === "eth_call" ? limiteEstourado() : undefined)],
    ["servidor fora do ar (HTTP 503)", () => new Response("upstream down", { status: 503 })],
    ["fetch falhou", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["resposta que não é JSON-RPC", (p: PedidoRpc) => (p.metodo === "eth_call" ? respostaJson({ ok: true }) : undefined)],
    [
      "o contrato reverteu",
      (p: PedidoRpc) =>
        p.metodo === "eth_call"
          ? respostaJson({ jsonrpc: "2.0", id: 1, error: { code: 3, message: "execution reverted", data: "0x" } })
          : undefined,
    ],
  ])("erro do RPC nunca vira null: %s", async (_nome, interferir) => {
    const f = fontesDoNo(noDeMentira({ fotos: new Map(), valores: new Map() }, { interferir }));
    for (const [, ler] of LEITURAS) expect((await erroDe(ler(f))).codigo).toBe("FONTE_INDISPONIVEL");
  });

  it("endereço sem contrato (o nó devolve 0x): erro, e não 'foto não publicada'", async () => {
    const no = noDeMentira(cadeiaDeExemplo());
    const f = criarFontesDaRede({
      leitores: criarLeitoresPublicos([RPC_PRINCIPAL], SEPOLIA, { fetchFn: no.fetchFn }),
      enderecos: { cadeados: `0x${"ee".repeat(20)}`, valorCota: `0x${"ff".repeat(20)}` },
    });
    for (const [, ler] of LEITURAS) expect((await erroDe(ler(f))).codigo).toBe("FONTE_INDISPONIVEL");
  });

  it("RPC que não responde: estoura o tempo e vira erro; com reserva, a reserva responde", async () => {
    const no = noDeMentira(cadeiaDeExemplo());
    const mudo = (_alvo: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_, recusar) => {
        init?.signal?.addEventListener("abort", () => recusar(new DOMException("aborted", "AbortError")));
      });
    const sozinho = criarFontesDaRede({
      leitores: criarLeitoresPublicos([RPC_PRINCIPAL], SEPOLIA, { fetchFn: mudo, timeoutMs: 100 }),
      enderecos: ENDERECOS,
    });
    expect((await erroDe(sozinho.raizPublicada(1))).codigo).toBe("FONTE_INDISPONIVEL");

    const fetchFn = (alvo: string | URL | Request, init?: RequestInit) =>
      String(alvo) === RPC_PRINCIPAL ? mudo(alvo, init) : no.fetchFn(alvo, init);
    const comReserva = criarFontesDaRede({
      leitores: criarLeitoresPublicos([RPC_PRINCIPAL, RPC_RESERVA], SEPOLIA, { fetchFn, timeoutMs: 100 }),
      enderecos: ENDERECOS,
    });
    expect(await comReserva.raizPublicada(1)).toBe(RAIZ);
  });

  it("cada falha vai uma vez ao RPC: quem insiste e troca de leitor é criarFontesDaRede", async () => {
    const no = noDeMentira(cadeiaDeExemplo(), { interferir: podado });
    await erroDe(fontesDoNo(no).raizPublicada(1));
    expect(no.deMetodo("eth_call")).toHaveLength(1);
  });

  it("o cliente público do viem serve direto como leitor, sem criarLeitoresPublicos", async () => {
    const no = noDeMentira(cadeiaDeExemplo());
    const cliente = createPublicClient({ transport: http(RPC_PRINCIPAL, { fetchFn: no.fetchFn, retryCount: 0 }) });
    // A atribuição abaixo é a conferência de tipos: tem de compilar sem conversão.
    const leitores: LeitorDeContrato[] = [cliente];
    const f = criarFontesDaRede({ leitores, enderecos: ENDERECOS });
    expect(await f.raizCompleta(1)).toEqual({ raiz: RAIZ, bloco: 5_000_123, nFolhas: 15 });
    expect(await f.valor(1, 2)).toMatchObject({ versao: 2, precoCotaUSD6: "10250000", corrigido: true });
    expect(await f.valor(1, 3)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------
// A conferência do comprovante lendo dessas fontes, com prova real. A foto e a conversão são as
// mesmas de comprovante.integracao.test.ts; aqui muda só de onde vêm a raiz e o valor.

const circuito = JSON.parse(
  readFileSync(new URL("../../circuits/compilado/comprovante.json", import.meta.url), "utf8"),
);

const COTA = 1_000_000n;
const SESSENTA_MIL = 60_000_000_000n;
const SEGREDOS = [1001n, 1002n, 1003n, 1004n, 1005n, 1006n, 1007n, 1008n];
const COTAS = [1_500n, 150n, 25_000n, 80n, 2_300n, 20_000n, 1_200n, 31_000n]; // Maria é a primeira: 1.500 cotas

describe("conferência do comprovante lendo das fontes da rede, com prova real", () => {
  let motor: Motor;
  let foto: Foto;
  let raiz: bigint;
  let pedido: Pedido;
  let resposta: Resposta;

  const V1: ValorNaCadeia = { dataISO: "2026-11-30", preco: 10_200_000n, cambio: 5_000_000n };
  const cadeiaComFoto = (): Cadeia => ({
    fotos: new Map([[1, { raiz, bloco: 1001n, nFolhas: foto.folhas.length }]]),
    valores: new Map([[1, [V1]]]),
  });
  const conferir = (fontes: FontesDaRede) =>
    conferirResposta({ pedido, resposta, motor, fontes, nullifiers: criarRegistroEmMemoria() });
  const codigos = (r: Awaited<ReturnType<typeof conferir>>) => r.checagens.map((c) => c.codigo);

  beforeAll(async () => {
    motor = await criarMotor(circuito);
    const pares = await Promise.all(SEGREDOS.map(async (s, i) => [await impressao(s), COTAS[i]! * COTA] as const));
    pares.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    foto = validarFoto({
      snapshotId: 1,
      bloco: 1001,
      dataISO: "2026-11-30",
      profundidade: 8,
      folhas: pares.map(([imp, saldo]) => [campoParaHex(imp), saldo.toString()]),
    });
    raiz = await raizDaFoto(foto);

    // Os dois lados leem da rede (do nó de mentira): quem pede lê o valor; a investidora confere a foto e o pedido.
    const fontes = fontesDoNo(noDeMentira(cadeiaComFoto()));
    const valor = await fontes.valor(1, (await fontes.versaoAtual(1))!);
    pedido = await criarPedido({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, snapshotId: 1, valor: valor! });
    expect(pedido.minimo).toBe("1176470589");
    expect(await conferirFoto(foto, await fontes.raizPublicada(1))).toBe(true);
    expect(await conferirPedido({ pedido, fontes })).toMatchObject({ ok: true, falha: null, avisos: [] });

    const preparo = await prepararEntrada({ segredo: SEGREDOS[0]!, foto, pedido });
    if (preparo.situacao !== "PRONTO") throw new Error(`não está pronto: ${preparo.situacao}`);
    resposta = montarResposta(await motor.gerarComprovante(preparo.entrada), pedido.snapshotId);
  }, 120_000);

  afterAll(async () => {
    await motor?.destruir();
  });

  it("caso feliz: confirmado, com a data, o preço e o câmbio lidos do contrato", async () => {
    const r = await conferir(fontesDoNo(noDeMentira(cadeiaComFoto())));
    expect(r.confirmado).toBe(true);
    expect(codigos(r)).toEqual([null, null, null, null, null]);
    expect(r.avisos).toEqual([]);
    expect(r.dados).toMatchObject({
      versaoValor: 1,
      versaoAtual: 1,
      dataISO: "2026-11-30",
      minimo: 1_176_470_589n,
      precoCotaUSD6: 10_200_000n,
      cambioBRLporUSD6: 5_000_000n,
    });
  });

  it("raiz não publicada: recusa com RAIZ_NAO_PUBLICADA", async () => {
    const semFoto: Cadeia = { fotos: new Map(), valores: new Map([[1, [V1]]]) };
    const r = await conferir(fontesDoNo(noDeMentira(semFoto)));
    expect(r.confirmado).toBe(false);
    expect(codigos(r)).toEqual([null, "RAIZ_NAO_PUBLICADA", null, null, null]);
  });

  it("valor não publicado: recusa com VALOR_AUSENTE", async () => {
    const semValor: Cadeia = { ...cadeiaComFoto(), valores: new Map() };
    const r = await conferir(fontesDoNo(noDeMentira(semValor)));
    expect(codigos(r)).toEqual([null, null, null, "VALOR_AUSENTE", null]);
  });

  it("RPC falhando: FONTE_INDISPONIVEL, e não 'raiz não publicada' nem 'valor ausente'", async () => {
    const r = await conferir(fontesDoNo(noDeMentira(cadeiaComFoto(), { interferir: podado })));
    expect(r.confirmado).toBe(false);
    expect(codigos(r)).toEqual([null, "FONTE_INDISPONIVEL", null, "FONTE_INDISPONIVEL", null]);
    expect(r.avisos).toEqual(["VERSAO_ATUAL_INDISPONIVEL"]);
  });

  it("principal falhando e reserva no ar: confirmado", async () => {
    const caido = noDeMentira(cadeiaComFoto(), { interferir: limiteEstourado });
    const noAr = noDeMentira(cadeiaComFoto());
    const fetchFn = (alvo: string | URL | Request, init?: RequestInit) =>
      (String(alvo) === RPC_PRINCIPAL ? caido : noAr).fetchFn(alvo, init);
    const fontes = criarFontesDaRede({
      leitores: criarLeitoresPublicos([RPC_PRINCIPAL, RPC_RESERVA], SEPOLIA, { fetchFn }),
      enderecos: ENDERECOS,
    });
    expect((await conferir(fontes)).confirmado).toBe(true);
    expect(noAr.deMetodo("eth_call").length).toBeGreaterThan(0);
  });

  it("correção publicada depois do pedido: continua confirmado, com aviso", async () => {
    const cadeia = cadeiaComFoto();
    cadeia.valores.set(1, [V1, { ...V1, preco: 10_250_000n }]);
    const r = await conferir(fontesDoNo(noDeMentira(cadeia)));
    expect(r.confirmado).toBe(true);
    expect(r.avisos).toEqual(["VALOR_CORRIGIDO_DEPOIS"]);
    expect(r.dados).toMatchObject({ versaoValor: 1, versaoAtual: 2, precoCotaUSD6: 10_200_000n });
  });

  // 01/12: o thirdweb (reserva) responde 429 quando recebe chamadas demais (seção 13). Se o principal
  // cair na mesma hora, a tela precisa dizer "não foi possível conferir", nunca "não confirmado".
  // O Verificador.tsx trata como "sem veredito" só FONTE_INDISPONIVEL, PROVA_NAO_CONFERIDA e ERRO_INESPERADO.
  const SEM_VEREDITO = new Set(["FONTE_INDISPONIVEL", "PROVA_NAO_CONFERIDA", "ERRO_INESPERADO"]);

  it.each([
    ["principal fora do ar (503) e reserva com limite estourado (429)", () => new Response("upstream down", { status: 503 })],
    ["principal com fetch falhando e reserva com limite estourado (429)", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("%s: não foi possível conferir, sem nenhuma falha definitiva", async (_nome, quedaDoPrincipal) => {
    const principal = noDeMentira(cadeiaComFoto(), { interferir: quedaDoPrincipal });
    const reserva = noDeMentira(cadeiaComFoto(), { interferir: () => limiteEstourado() });
    const fetchFn = (alvo: string | URL | Request, init?: RequestInit) =>
      (String(alvo) === RPC_PRINCIPAL ? principal : reserva).fetchFn(alvo, init);
    const fontes = criarFontesDaRede({
      leitores: criarLeitoresPublicos([RPC_PRINCIPAL, RPC_RESERVA], SEPOLIA, { fetchFn }),
      enderecos: ENDERECOS,
    });

    const r = await conferir(fontes);
    expect(r.confirmado).toBe(false);
    expect(r.checagens.find((c) => c.item === "PROVA")).toMatchObject({ ok: true });
    const falhas = r.checagens.filter((c) => !c.ok).map((c) => c.codigo);
    expect(falhas.length).toBeGreaterThan(0);
    for (const codigo of falhas) expect(SEM_VEREDITO.has(codigo!)).toBe(true);
    expect(codigos(r)).not.toContain("RAIZ_NAO_PUBLICADA");
    expect(codigos(r)).not.toContain("VALOR_AUSENTE");
    // a reserva foi mesmo tentada
    expect(reserva.pedidos.length).toBeGreaterThan(0);
  });

  it("reserva com 429 só nas chamadas aos contratos (a rede confere): também não há veredito", async () => {
    const principal = noDeMentira(cadeiaComFoto(), { interferir: () => new Response("down", { status: 503 }) });
    const reserva = noDeMentira(cadeiaComFoto(), {
      interferir: (p) => (p.metodo === "eth_call" ? limiteEstourado() : undefined),
    });
    const fetchFn = (alvo: string | URL | Request, init?: RequestInit) =>
      (String(alvo) === RPC_PRINCIPAL ? principal : reserva).fetchFn(alvo, init);
    const fontes = criarFontesDaRede({
      leitores: criarLeitoresPublicos([RPC_PRINCIPAL, RPC_RESERVA], SEPOLIA, { fetchFn }),
      enderecos: ENDERECOS,
    });
    for (const [, ler] of LEITURAS) expect((await erroDe(ler(fontes))).codigo).toBe("FONTE_INDISPONIVEL");
    expect(reserva.deMetodo("eth_chainId")).toHaveLength(1);
    expect(reserva.deMetodo("eth_call").length).toBeGreaterThan(0);
  });
});

describe("as ABIs vêm de abis.ts (geradas dos contratos compilados)", () => {
  it("raizDe e ultimoSnapshot usam abiCadeados; versaoAtual e valorDe usam abiValorCota", async () => {
    const { leitor, chamadas } = leitorDeMentira({
      raizDe: RAIZ_PUBLICADA,
      ultimoSnapshot: 1n,
      versaoAtual: 1,
      valorDe: VALOR,
    });
    const f = criarFontesDaRede({ leitores: [leitor], enderecos: ENDERECOS });
    await f.raizPublicada(1);
    await f.ultimoSnapshot();
    await f.versaoAtual(1);
    await f.valor(1, 1);
    expect(chamadas.map((c) => [c.functionName, c.abi])).toEqual([
      ["raizDe", abiCadeados],
      ["ultimoSnapshot", abiCadeados],
      ["versaoAtual", abiValorCota],
      ["valorDe", abiValorCota],
    ]);
  });
});
