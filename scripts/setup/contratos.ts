// Contratos compilados pelo Foundry (contracts/out/). O setup usa a ABI e o bytecode daqui para
// publicar e para chamar: uma fonte só, a mesma que o `forge test` exercita e que o
// `forge verify-contract` confere no explorador. Rode `forge build` em contracts/ antes do setup.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Abi, Hex } from "viem";

export const NOMES_DOS_CONTRATOS = ["CotaToken", "Cadeados", "ValorCota"] as const;
export type NomeDoContrato = (typeof NOMES_DOS_CONTRATOS)[number];
export type Artefato = { abi: Abi; bytecode: Hex };
export type Artefatos = Record<NomeDoContrato, Artefato>;

/** Seletor de `CarteiraBloqueada(address)` (seção 6.1, ADR 0023). */
export const SELETOR_CARTEIRA_BLOQUEADA = "0xb68e07ad";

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
    return { abi: lido.abi, bytecode: bytecode as Hex };
  };
  return { CotaToken: ler("CotaToken"), Cadeados: ler("Cadeados"), ValorCota: ler("ValorCota") };
}
