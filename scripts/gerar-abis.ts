// Gera nucleo/src/abis.ts a partir dos contratos compilados pelo Foundry (seção 6.1 do CLAUDE.md, ADR 0023).
//
// Lê:
//   contracts/out/CotaToken.sol/CotaToken.json
//   contracts/out/Cadeados.sol/Cadeados.json
//   contracts/out/ValorCota.sol/ValorCota.json
//   contracts/out/AprovacaoGestora.sol/AprovacaoGestora.json (ADR 0028)
// Escreve:
//   nucleo/src/abis.ts   abiCotaToken, abiCadeados, abiValorCota (ABI inteira, `as const`) e seletoresDeErro
//
// A saída é determinística: mesma ABI, mesmo arquivo, byte a byte. O arquivo gerado não tem
// imports nem APIs do Node, porque o site o carrega no navegador.
// nucleo/test/abis.test.ts falha se o abis.ts divergir dos artefatos ou da seção 6.1.
//
// Uso: cd contracts && forge build, depois npm run gerar-abis -w scripts

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { toFunctionSelector, type Abi } from "viem";
import { formatAbiItem } from "viem/utils";

/** Contratos na ordem em que aparecem no arquivo. `chave` é o nome usado em `contratos` no cache (seção 6.2). */
const CONTRATOS = [
  { nome: "CotaToken", chave: "cotaToken" },
  { nome: "Cadeados", chave: "cadeados" },
  { nome: "ValorCota", chave: "valorCota" },
  { nome: "AprovacaoGestora", chave: "aprovacao" },
] as const;

// Ordem fixa das chaves, para a saída não depender da ordem em que o compilador as escreve.
// Chave fora destas listas não é descartada: vai depois, em ordem alfabética.
const ORDEM_ITEM = ["type", "name", "inputs", "outputs", "stateMutability", "anonymous"];
const ORDEM_PARAMETRO = ["name", "type", "internalType", "indexed", "components"];
const CHAVES_DE_PARAMETROS = new Set(["inputs", "outputs", "components"]);

const raizDoRepo = new URL("../", import.meta.url);
const arquivo = (caminhoRelativo: string) => new URL(caminhoRelativo, raizDoRepo);

function lerAbi(nome: string): Abi {
  const relativo = `contracts/out/${nome}.sol/${nome}.json`;
  if (!existsSync(arquivo(relativo))) {
    throw new Error(`${relativo} não encontrado. Rode "forge build" dentro de contracts/ e tente de novo.`);
  }
  const abi: unknown = JSON.parse(readFileSync(arquivo(relativo), "utf8")).abi;
  if (!Array.isArray(abi) || abi.length === 0) throw new Error(`${relativo} não tem uma ABI`);
  return abi as Abi;
}

function chavesEmOrdem(objeto: object, ordem: string[]): string[] {
  const chaves = Object.keys(objeto);
  const conhecidas = ordem.filter((chave) => chaves.includes(chave));
  const outras = chaves.filter((chave) => !ordem.includes(chave)).sort();
  return [...conhecidas, ...outras];
}

/** Escreve um valor da ABI como literal de TypeScript, em uma linha, com as chaves em ordem fixa. */
function literal(valor: unknown, ordem: string[]): string {
  if (Array.isArray(valor)) return `[${valor.map((v) => literal(v, ordem)).join(", ")}]`;
  if (typeof valor === "string" || typeof valor === "boolean") return JSON.stringify(valor);
  if (valor === null || typeof valor !== "object") {
    throw new Error(`valor inesperado na ABI: ${String(valor)}`);
  }
  const campos = chavesEmOrdem(valor, ordem).map((chave) => {
    const nome = /^[A-Za-z_$][\w$]*$/.test(chave) ? chave : JSON.stringify(chave);
    const ordemDoCampo = CHAVES_DE_PARAMETROS.has(chave) ? ORDEM_PARAMETRO : ordem;
    return `${nome}: ${literal((valor as Record<string, unknown>)[chave], ordemDoCampo)}`;
  });
  return `{ ${campos.join(", ")} }`;
}

/** Seletor → nome de cada erro da ABI, na ordem do seletor. */
function seletoresDeErro(nome: string, abi: Abi): [seletor: string, erro: string][] {
  const mapa = new Map<string, string>();
  for (const item of abi) {
    if (item.type !== "error") continue;
    const seletor = toFunctionSelector(formatAbiItem(item));
    const repetido = mapa.get(seletor);
    if (repetido) throw new Error(`${nome}: os erros ${repetido} e ${item.name} têm o mesmo seletor ${seletor}`);
    mapa.set(seletor, item.name);
  }
  return [...mapa].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

const contratos = CONTRATOS.map((c) => ({ ...c, abi: lerAbi(c.nome) }));

let saida =
  `// GERADO por scripts/gerar-abis.ts a partir de contracts/out. Não editar à mão.\n` +
  `// Para atualizar: cd contracts && forge build, depois npm run gerar-abis -w scripts\n` +
  `// nucleo/test/abis.test.ts falha se este arquivo divergir dos contratos compilados ou da seção 6.1 do CLAUDE.md.\n` +
  `//\n` +
  `// ABIs inteiras dos contratos (funções, eventos e erros), com \`as const\` para o viem inferir os tipos.\n` +
  `// Dado puro: sem imports e sem APIs do Node. Uso: import { abiCadeados } from "@hacklab/nucleo/abis";\n`;

for (const { nome, abi } of contratos) {
  const contagem = (tipo: string) => abi.filter((item) => item.type === tipo).length;
  saida +=
    `\n/** ABI do ${nome}: ${contagem("function")} funções, ${contagem("event")} eventos, ${contagem("error")} erros. */\n` +
    `export const abi${nome} = [\n` +
    abi.map((item) => `  ${literal(item, ORDEM_ITEM)},\n`).join("") +
    `] as const;\n`;
}

saida +=
  `\n/** Seletor (os 4 primeiros bytes do dado de um revert) → nome do erro, por contrato. Calculado com o toFunctionSelector do viem. */\n` +
  `export const seletoresDeErro = {\n` +
  contratos
    .map(
      ({ nome, chave, abi }) =>
        `  ${chave}: {\n` +
        seletoresDeErro(nome, abi)
          .map(([seletor, erro]) => `    ${JSON.stringify(seletor)}: ${JSON.stringify(erro)},\n`)
          .join("") +
        `  },\n`,
    )
    .join("") +
  `} as const;\n`;

writeFileSync(arquivo("nucleo/src/abis.ts"), saida);

console.log(
  `nucleo/src/abis.ts gerado (${Buffer.byteLength(saida)} bytes): ` +
    contratos.map(({ nome, abi }) => `${nome} com ${abi.length} itens`).join(", "),
);
