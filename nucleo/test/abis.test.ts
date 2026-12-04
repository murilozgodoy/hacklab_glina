// Teste do arquivo gerado nucleo/src/abis.ts (ABIs dos três contratos, seção 6.1 do CLAUDE.md, ADR 0023).
//
// Quatro garantias:
//   1. As ABIs exportadas são exatamente as dos contratos compilados (contracts/out). Sem os
//      artefatos o teste FALHA e manda rodar `forge build`; não pula em silêncio.
//   2. Cada evento, função de consulta e erro da seção 6.1 existe com os mesmos tipos, ordem,
//      nomes, `indexed` e retornos. As assinaturas esperadas estão escritas aqui, à mão.
//   3. O mapa `seletoresDeErro` bate com os seletores recalculados a partir da ABI.
//   4. O viem aceita as ABIs com os tipos inferidos (o `tsc -p test` confere a parte de tipos).
//
// Se este teste falhar depois de mudar um contrato: `cd contracts && forge build` e
// `npm run gerar-abis -w scripts`. Se a falha for na seção 6.1, o contrato e o CLAUDE.md
// discordam: não "conserte" o teste, avise o time.

import { existsSync, readFileSync } from "node:fs";
import {
  decodeErrorResult,
  decodeEventLog,
  encodeAbiParameters,
  encodeErrorResult,
  encodeEventTopics,
  encodeFunctionData,
  parseAbiItem,
  toFunctionSelector,
  type Hex,
} from "viem";
import { describe, expect, it } from "vitest";
import { abiAprovacaoGestora, abiCadeados, abiCotaToken, abiValorCota, seletoresDeErro } from "../src/abis";

type Parametro = {
  name?: string;
  type: string;
  internalType?: string;
  indexed?: boolean;
  components?: readonly Parametro[];
};
type Item = {
  type: string;
  name?: string;
  inputs?: readonly Parametro[];
  outputs?: readonly Parametro[];
  stateMutability?: string;
  anonymous?: boolean;
};

const CONTRATOS = [
  { nome: "CotaToken", chave: "cotaToken", abi: abiCotaToken as readonly Item[] },
  { nome: "Cadeados", chave: "cadeados", abi: abiCadeados as readonly Item[] },
  { nome: "ValorCota", chave: "valorCota", abi: abiValorCota as readonly Item[] },
  { nome: "AprovacaoGestora", chave: "aprovacao", abi: abiAprovacaoGestora as readonly Item[] },
] as const;

/** ABI do contrato compilado pelo Foundry. Falha com instrução clara se o artefato não existe. */
function abiDoArtefato(nome: string): unknown {
  const relativo = `contracts/out/${nome}.sol/${nome}.json`;
  const url = new URL(`../../${relativo}`, import.meta.url);
  if (!existsSync(url)) {
    throw new Error(
      `Artefato ${relativo} não encontrado. Rode "forge build" dentro de contracts/ ` +
        `(antes, "git submodule update --init" se contracts/lib estiver vazio) e repita o teste.`,
    );
  }
  return JSON.parse(readFileSync(url, "utf8")).abi;
}

/**
 * Parâmetro como na ABI legível: `tipo [indexed] [nome]`.
 * Com `modelo` (o mesmo parâmetro lido da assinatura esperada), o nome só entra se o modelo tem nome:
 * nome omitido na seção 6.1 não obriga o contrato a omitir também.
 */
function parametro(p: Parametro, modelo?: Parametro): string {
  const tipo = p.type.startsWith("tuple")
    ? `(${lista(p.components, modelo?.components)})${p.type.slice("tuple".length)}`
    : p.type;
  const nome = modelo && !modelo.name ? "" : (p.name ?? "");
  return [tipo, p.indexed ? "indexed" : "", nome].filter((parte) => parte !== "").join(" ");
}

function lista(ps: readonly Parametro[] | undefined, modelos?: readonly Parametro[]): string {
  return (ps ?? []).map((p, i) => parametro(p, modelos?.[i])).join(", ");
}

/** Assinatura de um item da ABI, no formato legível que o `parseAbi` do viem também entende. */
function assinatura(item: Item, modelo?: Item): string {
  const cabeca = `${item.type} ${item.name}(${lista(item.inputs, modelo?.inputs)})`;
  if (item.type !== "function") return cabeca + (item.anonymous ? " anonymous" : "");
  const mutabilidade = item.stateMutability === "nonpayable" ? "" : ` ${item.stateMutability}`;
  const saidas = item.outputs?.length ? ` returns (${lista(item.outputs, modelo?.outputs)})` : "";
  return cabeca + mutabilidade + saidas;
}

/** O único item da ABI com aquele tipo e nome (nenhum dos três contratos tem sobrecarga). */
function itemUnico(abi: readonly Item[], tipo: string, nome: string): Item {
  const achados = abi.filter((item) => item.type === tipo && item.name === nome);
  if (achados.length !== 1) throw new Error(`esperava 1 "${tipo} ${nome}" na ABI, achei ${achados.length}`);
  return achados[0]!;
}

// Seção 6.1 do CLAUDE.md, no formato de ABI legível: sem `external`, sem `memory`, sem `;`.
// Tipos, ordem, `indexed`, mutabilidade e retornos são conferidos sempre; nomes, onde a 6.1 dá nome.
// Hoje o único nome que o contrato tem a mais é o retorno de `impressaoDe`: a 6.1 escreve
// `returns (bytes32)` e o contrato compilado devolve `bytes32 impressao` (o valor do mapping tem nome).
const SECAO_6_1: Record<(typeof CONTRATOS)[number]["nome"], string[]> = {
  CotaToken: [
    "event Transfer(address indexed from, address indexed to, uint256 value)",
    "event Emissao(address indexed para, uint256 qtd, bytes32 refPagamento)",
    "event Bloqueio(address indexed carteira, string motivo)",
    "event Desbloqueio(address indexed carteira)",
    "event Resgate(address indexed carteira, uint256 qtd)",
    "event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender)",
    "event RoleRevoked(bytes32 indexed role, address indexed account, address indexed sender)",
    "event RoleAdminChanged(bytes32 indexed role, bytes32 indexed previousAdminRole, bytes32 indexed newAdminRole)",
    "function bloqueada(address carteira) view returns (bool)",
    "error CarteiraBloqueada(address carteira)",
    "error QuantidadeZero()",
  ],
  Cadeados: [
    "event CadeadoRegistrado(address indexed carteira, bytes32 impressao)",
    "event CadeadoTrocado(address indexed carteira, bytes32 antiga, bytes32 nova)",
    "event RaizPublicada(uint64 indexed snapshotId, bytes32 raiz, uint64 bloco, uint32 nFolhas)",
    "function raizDe(uint64 snapshotId) view returns (bytes32 raiz, uint64 bloco, uint32 nFolhas)",
    "function ultimoSnapshot() view returns (uint64)",
    "function impressaoDe(address carteira) view returns (bytes32)",
    "function impressaoUsada(bytes32 impressao) view returns (bool)",
    "error BlocoAnteriorAoDaUltimaFoto(uint64 bloco, uint64 blocoDaUltimaFoto)",
    "error SnapshotForaDeOrdem(uint64 snapshotId, uint64 esperado)",
  ],
  ValorCota: [
    "event ValorPublicado(uint64 indexed snapshotId, uint32 versao, string dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6)",
    "event ValorCorrigido(uint64 indexed snapshotId, uint32 versao, uint256 novoPrecoCotaUSD6, uint256 novoCambioBRLporUSD6, string motivo)",
    "function versaoAtual(uint64 snapshotId) view returns (uint32)",
    "function valorDe(uint64 snapshotId, uint32 versao) view returns (string dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6)",
    "function motivoDe(uint64 snapshotId, uint32 versao) view returns (string)",
    "function ultimoSnapshot() view returns (uint64)",
    "error SnapshotForaDeOrdem(uint64 snapshotId, uint64 esperado)",
  ],
  AprovacaoGestora: [
    "event CadeadoAprovado(bytes32 indexed impressao)",
    "event CadeadoRevogado(bytes32 indexed impressao, string motivo)",
    "function aprovada(bytes32 impressao) view returns (bool)",
    "function aprovar(bytes32[] impressoes)",
    "function revogar(bytes32 impressao, string motivo)",
  ],
};

// Seletores dos erros escritos na seção 6.1.
const SELETORES_6_1 = [
  { contrato: "CotaToken", erro: "CarteiraBloqueada", seletor: "0xb68e07ad" },
  { contrato: "CotaToken", erro: "QuantidadeZero", seletor: "0xc5e388ba" },
  { contrato: "Cadeados", erro: "SnapshotForaDeOrdem", seletor: "0x6e67f889" },
  { contrato: "ValorCota", erro: "SnapshotForaDeOrdem", seletor: "0x6e67f889" },
  { contrato: "Cadeados", erro: "BlocoAnteriorAoDaUltimaFoto", seletor: "0xa0edfef3" },
] as const;

const contrato = (nome: string) => CONTRATOS.find((c) => c.nome === nome)!;

describe("abis.ts é igual aos contratos compilados (contracts/out)", () => {
  it.each(CONTRATOS)("abi$nome é a ABI do artefato do Foundry", ({ nome, abi }) => {
    expect(abi).toEqual(abiDoArtefato(nome));
  });
});

describe("abis.ts segue a seção 6.1 do CLAUDE.md", () => {
  const casos = CONTRATOS.flatMap(({ nome, abi }) => SECAO_6_1[nome].map((esperada) => ({ nome, abi, esperada })));

  it.each(casos)("$nome: $esperada", ({ abi, esperada }) => {
    const [tipo, resto] = esperada.split(" ", 2) as [string, string];
    const item = itemUnico(abi, tipo, resto.slice(0, resto.indexOf("(")));
    const modelo = parseAbiItem(esperada) as Item;
    // Ida e volta pelo leitor de assinaturas do viem: prova que `assinatura` não perde nada do que está escrito.
    expect(assinatura(modelo)).toBe(esperada);
    expect(assinatura(item, modelo)).toBe(esperada);
  });

  it.each(SELETORES_6_1)("$contrato: erro $erro tem o seletor $seletor", ({ contrato: nome, erro, seletor }) => {
    const { abi, chave } = contrato(nome);
    expect(toFunctionSelector(assinatura(itemUnico(abi, "error", erro)))).toBe(seletor);
    expect((seletoresDeErro[chave] as Record<string, string>)[seletor]).toBe(erro);
  });
});

describe("seletoresDeErro", () => {
  it.each(CONTRATOS)("$nome: um seletor para cada erro da ABI, recalculado com o viem", ({ abi, chave }) => {
    const erros = abi.filter((item) => item.type === "error");
    const recalculado = Object.fromEntries(erros.map((erro) => [toFunctionSelector(assinatura(erro)), erro.name]));
    expect(erros.length).toBeGreaterThan(0);
    expect(Object.keys(recalculado)).toHaveLength(erros.length);
    expect(seletoresDeErro[chave]).toEqual(recalculado);
  });
});

describe("abis.ts é dado puro e gerado", () => {
  const fonte = readFileSync(new URL("../src/abis.ts", import.meta.url), "utf8");

  it("avisa no cabeçalho que é gerado, por qual comando, e que não se edita à mão", () => {
    const cabecalho = fonte.slice(0, fonte.indexOf("export "));
    expect(cabecalho).toContain("GERADO");
    expect(cabecalho).toContain("npm run gerar-abis -w scripts");
    expect(cabecalho).toContain("Não editar à mão");
  });

  it("não importa nada nem usa APIs do Node", () => {
    expect(fonte).not.toMatch(/^\s*import\b|\brequire\(|\bnode:|\bprocess\.|\bBuffer\b/m);
  });
});

describe("o viem aceita as ABIs com os tipos inferidos", () => {
  const CARTEIRA = "0x00000000000000000000000000000000000000A1";
  const OUTRA = "0x00000000000000000000000000000000000000b2";
  const RAIZ = `0x${"ab".repeat(32)}` as const;
  /** Tópicos como a rede devolve num log: a assinatura do evento e os campos `indexed`, sem nulos. */
  const topicosDoLog = (topics: readonly unknown[]) => topics as [Hex, ...Hex[]];

  it("CotaToken: bloqueada(carteira), evento Emissao e erro CarteiraBloqueada", () => {
    const chamada = encodeFunctionData({ abi: abiCotaToken, functionName: "bloqueada", args: [CARTEIRA] });
    expect(chamada.slice(0, 10)).toBe(toFunctionSelector("bloqueada(address)"));

    const topics = topicosDoLog(encodeEventTopics({ abi: abiCotaToken, eventName: "Emissao", args: { para: CARTEIRA } }));
    const data = encodeAbiParameters([{ type: "uint256" }, { type: "bytes32" }], [100_000_000n, RAIZ]);
    const log = decodeEventLog({ abi: abiCotaToken, eventName: "Emissao", topics, data });
    const qtd: bigint = log.args.qtd;
    expect(log.eventName).toBe("Emissao");
    expect(log.args.para).toBe(CARTEIRA);
    expect(qtd).toBe(100_000_000n);
    expect(log.args.refPagamento).toBe(RAIZ);

    const revert = encodeErrorResult({ abi: abiCotaToken, errorName: "CarteiraBloqueada", args: [OUTRA] });
    expect(revert.slice(0, 10)).toBe("0xb68e07ad");
    const erro = decodeErrorResult({ abi: abiCotaToken, data: revert });
    expect(erro.errorName).toBe("CarteiraBloqueada");
    expect(erro.args?.[0]).toBe("0x00000000000000000000000000000000000000b2");
  });

  it("Cadeados: raizDe(snapshotId) e evento RaizPublicada", () => {
    const chamada = encodeFunctionData({ abi: abiCadeados, functionName: "raizDe", args: [1n] });
    expect(chamada.slice(0, 10)).toBe(toFunctionSelector("raizDe(uint64)"));

    const topics = topicosDoLog(encodeEventTopics({ abi: abiCadeados, eventName: "RaizPublicada", args: { snapshotId: 1n } }));
    const data = encodeAbiParameters([{ type: "bytes32" }, { type: "uint64" }, { type: "uint32" }], [RAIZ, 10n, 3]);
    const log = decodeEventLog({ abi: abiCadeados, eventName: "RaizPublicada", topics, data });
    const bloco: bigint = log.args.bloco;
    const nFolhas: number = log.args.nFolhas;
    expect(log.args).toEqual({ snapshotId: 1n, raiz: RAIZ, bloco, nFolhas });
    expect([bloco, nFolhas]).toEqual([10n, 3]);
  });

  it("ValorCota: valorDe(snapshotId, versao) e evento ValorPublicado", () => {
    const chamada = encodeFunctionData({ abi: abiValorCota, functionName: "valorDe", args: [1n, 1] });
    expect(chamada.slice(0, 10)).toBe(toFunctionSelector("valorDe(uint64,uint32)"));

    const topics = topicosDoLog(encodeEventTopics({ abi: abiValorCota, eventName: "ValorPublicado", args: { snapshotId: 1n } }));
    const data = encodeAbiParameters(
      [{ type: "uint32" }, { type: "string" }, { type: "uint256" }, { type: "uint256" }],
      [1, "2026-12-02", 10_200_000n, 5_000_000n],
    );
    const log = decodeEventLog({ abi: abiValorCota, eventName: "ValorPublicado", topics, data });
    const versao: number = log.args.versao;
    const preco: bigint = log.args.precoCotaUSD6;
    expect(log.args).toEqual({
      snapshotId: 1n,
      versao,
      dataISO: "2026-12-02",
      precoCotaUSD6: preco,
      cambioBRLporUSD6: 5_000_000n,
    });
    expect([versao, preco]).toEqual([1, 10_200_000n]);
  });

  it("os tipos recusam função que não existe e argumento de tipo errado", () => {
    // @ts-expect-error "naoExiste" não é função do Cadeados
    expect(() => encodeFunctionData({ abi: abiCadeados, functionName: "naoExiste" })).toThrow();
    // Só de tipos (em tempo de execução o viem converte o texto): o `tsc -p test` é quem confere esta linha.
    // @ts-expect-error snapshotId é uint64: pede bigint, não texto
    encodeFunctionData({ abi: abiCadeados, functionName: "raizDe", args: ["1"] });
  });
});
