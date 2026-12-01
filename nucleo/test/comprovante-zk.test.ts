// A prova é aleatorizada? (revisão do circuito de 01/12)
//
// A privacidade do comprovante (saldo, posição e segredo escondidos) depende de o UltraHonk rodar
// COM conhecimento zero. No bb.js 6.0.0 isso é o padrão (disableZk: false quando não se passa opção),
// mas uma opção como { keccak: true } ou verifierTarget "...-no-zk" desliga, e a prova continua válida.
//
// O que este teste confere: a prova é aleatorizada. Com conhecimento zero, ela leva máscara aleatória,
// e duas provas do mesmo testemunho saem diferentes; sem ele, saem idênticas. Isto não prova o
// conhecimento zero; percebe quando ele é desligado. O controle mostra que o teste distingue os dois casos.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Noir } from "@noir-lang/noir_js";
import { Barretenberg, UltraHonkBackend } from "@aztec-foundation/bb.js";
import { criarMotor, type Motor } from "../src/comprovante";
import { impressao, poseidon2 } from "../src/poseidon";

const PASTA_CIRCUITO = fileURLToPath(new URL("../../circuits/", import.meta.url));
const circuito = JSON.parse(readFileSync(join(PASTA_CIRCUITO, "compilado/comprovante.json"), "utf8"));

const SEGREDO = 333n;
const SALDO = 1_200_000_000n;

// Uma folha só, na posição 0; o resto da árvore é zero.
async function entrada() {
  const z: bigint[] = [0n];
  for (let k = 0; k < 8; k++) z.push(await poseidon2([z[k]!, z[k]!]));
  let no = await poseidon2([await impressao(SEGREDO), SALDO]);
  for (let k = 0; k < 8; k++) no = await poseidon2([no, z[k]!]);
  return { segredo: SEGREDO, saldo: SALDO, indice: 0, caminho: z.slice(0, 8), raiz: no, minimo: 1n, desafio: 5n };
}

const iguais = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

describe("a prova é aleatorizada (sinal do conhecimento zero)", () => {
  let motor: Motor;
  beforeAll(async () => {
    motor = await criarMotor(circuito);
  }, 120_000);
  afterAll(async () => {
    await motor?.destruir();
  });

  it("duas provas do mesmo testemunho são diferentes, e as duas valem", async () => {
    const e = await entrada();
    const a = await motor.gerarComprovante(e);
    const b = await motor.gerarComprovante(e);
    expect(a.publicos).toEqual(b.publicos);
    expect(iguais(a.prova, b.prova)).toBe(false);
    expect(await motor.verificarComprovante(a)).toBe(true);
    expect(await motor.verificarComprovante(b)).toBe(true);
  }, 120_000);

  it("controle: sem conhecimento zero, as duas provas saem idênticas", async () => {
    const e = await entrada();
    const hex = (v: bigint) => "0x" + v.toString(16).padStart(64, "0");
    const { witness } = await new Noir(circuito).execute({
      segredo: hex(e.segredo),
      saldo: e.saldo.toString(),
      indice: "0",
      caminho: e.caminho.map(hex),
      raiz: hex(e.raiz),
      minimo: "1",
      desafio: hex(e.desafio),
    });
    const api = await Barretenberg.new();
    try {
      const backend = new UltraHonkBackend(circuito.bytecode, api);
      const opcao = { verifierTarget: "noir-recursive-no-zk" } as const;
      const a = await backend.generateProof(witness, opcao);
      const b = await backend.generateProof(witness, opcao);
      expect(iguais(a.proof, b.proof)).toBe(true);
    } finally {
      await api.destroy();
    }
  }, 120_000);
});
