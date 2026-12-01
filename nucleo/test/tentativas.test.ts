// "Tente fraudar": as quatro tentativas que a página /auditar deixa a banca fazer, com prova real.
// Dono: C (Murilo). Cada resultado sai de uma conferência de verdade (o circuito, as 5 checagens ou a
// raiz recalculada), nunca de um texto fixo: com um motor que aceita tudo, a tentativa aparece como
// NÃO barrada, e é isso que o último teste garante.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { criarMotor, type Motor } from "../src/comprovante";
import type { Fontes } from "../src/conferencia";
import { campoParaHex, raizDaFoto, validarFoto } from "../src/foto";
import { impressao } from "../src/poseidon";
import {
  prepararCenario,
  tentarEmOutroPedido,
  tentarSemOSegredo,
  tentarTrocarSaldoNaFoto,
  tentarTrocarUmaLetra,
  type Cenario,
} from "../src/tentativas";
import type { Foto, ValorPublicado } from "../src/tipos";

const circuito = JSON.parse(readFileSync(new URL("../../circuits/compilado/comprovante.json", import.meta.url), "utf8"));

const COTA = 1_000_000n;
const SEGREDOS = [1001n, 1002n, 1003n, 1004n, 1005n, 1006n];
const COTAS = [1_500n, 150n, 25_000n, 2_300n, 20_000n, 1_200n];
const MARIA = 0; // 1.500 cotas: passa em R$ 60 mil
const PEQUENA = 1; // 150 cotas: não passa
const V1: ValorPublicado = { versao: 1, dataISO: "2026-12-01", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false };

describe("tente fraudar, com prova real", () => {
  let motor: Motor;
  let foto: Foto;
  let fontes: Fontes;
  let cenario: Cenario;

  beforeAll(async () => {
    motor = await criarMotor(circuito);
    const pares = await Promise.all(SEGREDOS.map(async (s, i) => [await impressao(s), COTAS[i]! * COTA] as const));
    pares.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    foto = validarFoto({ snapshotId: 1, bloco: 1001, dataISO: "2026-12-01", profundidade: 8, folhas: pares.map(([i, s]) => [campoParaHex(i), s.toString()]) });
    const raiz = await raizDaFoto(foto);
    fontes = {
      raizPublicada: async (id) => (id === 1 ? raiz : null),
      valor: async (id, versao) => (id === 1 && versao === 1 ? V1 : null),
      versaoAtual: async (id) => (id === 1 ? 1 : null),
    };
    const preparado = await prepararCenario({ foto, segredo: SEGREDOS[MARIA]!, fontes, motor });
    if (!preparado.ok) throw new Error(`o cenário honesto não fechou: ${preparado.motivo}`);
    cenario = preparado.cenario;
  }, 120_000);

  afterAll(async () => {
    await motor.destruir();
  });

  it("controle: o comprovante honesto é confirmado, com as 5 checagens", () => {
    expect(cenario.honesto.confirmado).toBe(true);
    expect(cenario.honesto.checagens.map((c) => c.ok)).toEqual([true, true, true, true, true]);
    expect(cenario.pedido.motivo).toBe("ALUGUEL");
    expect(cenario.pedido.valorBRL6).toBe("60000000000");
  });

  it("1. sem o segredo: com a linha, o saldo, o caminho e a raiz verdadeiros, o comprovante nem é gerado", async () => {
    const r = await tentarSemOSegredo(cenario, { motor, fontes });
    expect(r).toMatchObject({ tentativa: "SEM_O_SEGREDO", barrada: true, onde: "NAO_GEROU" });
  }, 60_000);

  it("2. um caractere trocado no comprovante: a conferência recusa na prova", async () => {
    const r = await tentarTrocarUmaLetra(cenario, { motor, fontes });
    expect(r).toMatchObject({ tentativa: "UMA_LETRA_TROCADA", barrada: true, onde: "PROVA" });
    expect(["PROVA_INVALIDA", "PROVA_NAO_CONFERIDA"]).toContain(r.codigo);
  }, 60_000);

  it("3. o mesmo comprovante em outro pedido: recusado pelo código do pedido", async () => {
    const r = await tentarEmOutroPedido(cenario, { motor, fontes });
    expect(r).toMatchObject({ tentativa: "OUTRO_PEDIDO", barrada: true, onde: "DESAFIO", codigo: "DESAFIO_DIFERENTE" });
  }, 60_000);

  it("4. um saldo trocado na foto pública: a raiz refeita não é a publicada", async () => {
    const r = await tentarTrocarSaldoNaFoto(cenario, { fontes });
    expect(r).toMatchObject({ tentativa: "SALDO_TROCADO_NA_FOTO", barrada: true, onde: "RAIZ" });
    expect(r.raizCalculada).toMatch(/^0x[0-9a-f]{64}$/);
    expect(r.raizPublicada).toBe(campoParaHex(await raizDaFoto(foto)));
    expect(r.raizCalculada).not.toBe(r.raizPublicada);
  });

  it("as tentativas não mexem no cenário: o comprovante honesto continua confirmado depois delas", async () => {
    const depois = await prepararCenario({ foto, segredo: SEGREDOS[MARIA]!, fontes, motor });
    expect(depois.ok).toBe(true);
  }, 60_000);

  it("carteira que não alcança o valor não monta cenário (e diz por quê)", async () => {
    const r = await prepararCenario({ foto, segredo: SEGREDOS[PEQUENA]!, fontes, motor });
    expect(r).toEqual({ ok: false, motivo: "SALDO_INSUFICIENTE" });
    const semRaiz = await prepararCenario({ foto, segredo: SEGREDOS[MARIA]!, fontes: { ...fontes, raizPublicada: async () => null }, motor });
    expect(semRaiz).toEqual({ ok: false, motivo: "FOTO_NAO_CONFERE" });
  });

  it("o resultado vem da conferência, não de um texto fixo: com um motor que aceita tudo, a troca de um caractere PASSA e é acusada", async () => {
    const aceitaTudo = { ...motor, verificarComprovante: async () => true };
    const r = await tentarTrocarUmaLetra(cenario, { motor: aceitaTudo, fontes });
    expect(r.barrada).toBe(false);
    // e com uma fonte que devolve a raiz adulterada como se fosse a publicada, a foto trocada passaria
    const trocada = await tentarTrocarSaldoNaFoto(cenario, { fontes });
    const fonteEnganada: Fontes = { ...fontes, raizPublicada: async () => BigInt(trocada.raizCalculada!) };
    expect((await tentarTrocarSaldoNaFoto(cenario, { fontes: fonteEnganada })).barrada).toBe(false);
  }, 60_000);
});
