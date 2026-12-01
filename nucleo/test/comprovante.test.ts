// Motor do comprovante (seções 6.3 e 8 do CLAUDE.md). Dono: B (Nader).
// Gera e verifica provas reais com o circuito compilado.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { criarMotor, type Motor } from "../src/comprovante";
import { impressao, nullifier, poseidon2 } from "../src/poseidon";

const circuito = JSON.parse(
  readFileSync(new URL("../../circuits/compilado/comprovante.json", import.meta.url), "utf8"),
);

const PROFUNDIDADE = 8;
const SEGREDOS = [111n, 222n, 333n];
const SALDOS = [150_000_000n, 30_000_000n, 1_200_000_000n];
const MINIMO_60MIL = 1_176_470_589n;
const DESAFIO = 777n;

// Árvore montada aqui, nível por nível, sem usar o código de C nem o do circuito.
async function cenario() {
  const folhas = await Promise.all(
    SEGREDOS.map(async (s, i) => poseidon2([await impressao(s), SALDOS[i]!])),
  );
  const z: bigint[] = [0n];
  for (let k = 0; k < PROFUNDIDADE; k++) z.push(await poseidon2([z[k]!, z[k]!]));
  const n0 = await poseidon2([folhas[0]!, folhas[1]!]);
  const n1 = await poseidon2([folhas[2]!, 0n]);
  let raiz = await poseidon2([n0, n1]);
  for (let k = 2; k < PROFUNDIDADE; k++) raiz = await poseidon2([raiz, z[k]!]);
  const caminho = [0n, n0, ...z.slice(2, PROFUNDIDADE)];
  return { raiz, caminho };
}

describe("motor do comprovante", () => {
  let motor: Motor;
  let raiz: bigint;
  let caminho: bigint[];

  beforeAll(async () => {
    motor = await criarMotor(circuito);
    ({ raiz, caminho } = await cenario());
  }, 120_000);

  afterAll(async () => {
    await motor?.destruir();
  });

  const entradaValida = () => ({
    segredo: SEGREDOS[2]!, saldo: SALDOS[2]!, indice: 2, caminho, raiz, minimo: MINIMO_60MIL, desafio: DESAFIO,
  });

  it("gera um comprovante válido, e quem verifica aceita", async () => {
    const inicio = performance.now();
    const c = await motor.gerarComprovante(entradaValida());
    const ms = Math.round(performance.now() - inicio);
    console.log(`[medida] gerar: ${ms} ms, prova: ${c.prova.length} bytes`);

    expect(c.publicos.raiz).toBe(raiz);
    expect(c.publicos.minimo).toBe(MINIMO_60MIL);
    expect(c.publicos.desafio).toBe(DESAFIO);
    expect(c.publicos.nullifier).toBe(await nullifier(SEGREDOS[2]!, DESAFIO));
    expect(await motor.verificarComprovante(c)).toBe(true);
  }, 120_000);

  it("recusa gerar quando o saldo está abaixo do mínimo", async () => {
    await expect(motor.gerarComprovante({ ...entradaValida(), minimo: SALDOS[2]! + 1n })).rejects.toThrow(
      /saldo abaixo do minimo/,
    );
  }, 120_000);

  it("recusa gerar quando o segredo não é o do cadeado", async () => {
    const impressaoPublica = await impressao(SEGREDOS[2]!);
    await expect(motor.gerarComprovante({ ...entradaValida(), segredo: impressaoPublica })).rejects.toThrow(
      /cadeado fora da foto/,
    );
  }, 120_000);

  it("recusa na verificação uma prova alterada em 1 byte", async () => {
    const c = await motor.gerarComprovante(entradaValida());
    const prova = c.prova.slice();
    prova[100] = prova[100]! ^ 1;
    expect(await motor.verificarComprovante({ ...c, prova })).toBe(false);
  }, 120_000);

  it("recusa na verificação um comprovante apresentado com outro mínimo", async () => {
    const c = await motor.gerarComprovante(entradaValida());
    expect(
      await motor.verificarComprovante({ ...c, publicos: { ...c.publicos, minimo: c.publicos.minimo - 1n } }),
    ).toBe(false);
  }, 120_000);

  it("recusa na verificação um comprovante reapresentado com outro código de pedido", async () => {
    const c = await motor.gerarComprovante(entradaValida());
    expect(
      await motor.verificarComprovante({ ...c, publicos: { ...c.publicos, desafio: c.publicos.desafio + 1n } }),
    ).toBe(false);
  }, 120_000);
});
