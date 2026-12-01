// Contratos do setup: a ABI vem de @hacklab/nucleo/abis (gerada dos contratos compilados e conferida
// por nucleo/test/abis.test.ts) e o bytecode, de contracts/out/ (só o setup publica contratos, então
// só ele precisa do bytecode). Rode `forge build` em contracts/ antes do setup.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { abiCadeados, abiCotaToken, abiValorCota, seletoresDeErro } from "@hacklab/nucleo/abis";
import type { Abi, Hex } from "viem";

export const NOMES_DOS_CONTRATOS = ["CotaToken", "Cadeados", "ValorCota"] as const;
export type NomeDoContrato = (typeof NOMES_DOS_CONTRATOS)[number];
export type Artefato = { abi: Abi; bytecode: Hex };
export type Artefatos = Record<NomeDoContrato, Artefato>;

const ABIS: Record<NomeDoContrato, Abi> = { CotaToken: abiCotaToken, Cadeados: abiCadeados, ValorCota: abiValorCota };

function seletorDe(nome: string): Hex {
  const achado = Object.entries(seletoresDeErro.cotaToken).find(([, erro]) => erro === nome);
  if (achado === undefined) throw new Error(`o erro ${nome} não está na ABI do CotaToken`);
  return achado[0] as Hex;
}
/** Seletor de `CarteiraBloqueada(address)`: 0xb68e07ad (seção 6.1, ADR 0023). */
export const SELETOR_CARTEIRA_BLOQUEADA = seletorDe("CarteiraBloqueada");

/** Assinatura do construtor, para acusar ABI e bytecode de versões diferentes do contrato. */
const construtor = (abi: Abi): string =>
  JSON.stringify((abi.find((item) => item.type === "constructor")?.inputs ?? []).map((i) => i.type));

export function lerArtefatos(pastaDosContratos: string): Artefatos {
  const ler = (nome: NomeDoContrato): Artefato => {
    const caminho = join(pastaDosContratos, "out", `${nome}.sol`, `${nome}.json`);
    if (!existsSync(caminho)) {
      throw new Error(`não achei o contrato compilado ${caminho}. Rode "forge build" na pasta contracts/ antes do setup.`);
    }
    const lido = JSON.parse(readFileSync(caminho, "utf8")) as { abi?: Abi; bytecode?: { object?: string } };
    const bytecode = lido.bytecode?.object;
    if (!Array.isArray(lido.abi) || typeof bytecode !== "string" || !/^0x[0-9a-fA-F]{2,}$/.test(bytecode)) {
      throw new Error(`o arquivo ${caminho} não tem ABI e bytecode: rode "forge build" de novo`);
    }
    // O bytecode compilado e a ABI do nucleo/ precisam ser do mesmo contrato.
    const nomes = (abi: Abi) => abi.flatMap((item) => ("name" in item ? [`${item.type}:${item.name}`] : [])).sort().join(",");
    if (nomes(lido.abi) !== nomes(ABIS[nome]) || construtor(lido.abi) !== construtor(ABIS[nome])) {
      throw new Error(
        `o ${nome} compilado em ${caminho} não bate com a ABI de nucleo/src/abis.ts. ` +
          'Rode "forge build" em contracts/ e depois "npm run gerar-abis -w scripts".',
      );
    }
    return { abi: ABIS[nome], bytecode: bytecode as Hex };
  };
  return { CotaToken: ler("CotaToken"), Cadeados: ler("Cadeados"), ValorCota: ler("ValorCota") };
}
