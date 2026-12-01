// montarFoto: lista "carteira -> cadeado e saldo" -> foto pública (seção 6.3) e raiz.
// Regras: só carteira com cadeado e saldo maior que zero (ADR 0023), folhas em ordem de
// impressão como inteiro, no máximo 256. A foto sai no formato que o validarFoto aceita.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { montarArvore, raiz as raizDaArvore } from "../src/arvore";
import { campoParaHex, localizarNaFoto, raizDaFoto, validarFoto } from "../src/foto";
import { impressao } from "../src/poseidon";
import { ErroSnapshot, diaEmBrasilia, fotoDoCache, montarFoto, type EntradaDaFoto } from "../src/snapshot";
import type { Cache, Endereco } from "../src/tipos";
import { ANA, ESTRANHO, JOAO, MARIA } from "./apoio/fabrica";

const OUTRA = `0x${"d4".repeat(20)}` as Endereco;
const cadeado = async (segredo: bigint) => campoParaHex(await impressao(segredo));

async function entrada(mudancas: Partial<EntradaDaFoto> = {}): Promise<EntradaDaFoto> {
  return {
    snapshotId: 1,
    bloco: 9_500_000,
    dataISO: "2026-12-02",
    carteiras: {
      [MARIA]: { saldo: 1_500_000_000n, impressao: await cadeado(11n) },
      [JOAO]: { saldo: 150_000_000n, impressao: await cadeado(22n) },
      [ANA]: { saldo: 25_000_000_000n, impressao: await cadeado(33n) },
      [ESTRANHO]: { saldo: 40_000_000n, impressao: null }, // sem cadeado
      [OUTRA]: { saldo: 0n, impressao: await cadeado(44n) }, // cadeado, mas sem cotas
    },
    ...mudancas,
  };
}

describe("montarFoto", () => {
  it("só entram carteiras com cadeado e saldo maior que zero, em ordem de impressão", async () => {
    const { foto, raiz, raizHex, fora } = await montarFoto(await entrada());

    expect(foto).toMatchObject({ snapshotId: 1, bloco: 9_500_000, dataISO: "2026-12-02", profundidade: 8 });
    const esperadas = [
      [await cadeado(11n), "1500000000"],
      [await cadeado(22n), "150000000"],
      [await cadeado(33n), "25000000000"],
    ].sort((a, b) => (BigInt(a[0]!) < BigInt(b[0]!) ? -1 : 1));
    expect(foto.folhas).toEqual(esperadas);
    expect(fora).toEqual([
      { carteira: OUTRA, motivo: "SALDO_ZERO" },
      { carteira: ESTRANHO, motivo: "SEM_CADEADO" },
    ]);

    // É a foto que o resto do sistema aceita, com a mesma raiz por dois caminhos independentes.
    expect(validarFoto(foto)).toEqual(foto);
    expect(await raizDaFoto(foto)).toBe(raiz);
    const arvore = await montarArvore(esperadas.map(([i, s]) => ({ impressao: BigInt(i!), saldo: BigInt(s!) })));
    expect(raizDaArvore(arvore)).toBe(raiz);
    expect(raizHex).toBe(campoParaHex(raiz));
  });

  it("quem tem o segredo acha a própria linha na foto, com o saldo certo", async () => {
    const { foto, raiz } = await montarFoto(await entrada());
    const posicao = await localizarNaFoto(foto, await impressao(22n));
    expect(posicao).toMatchObject({ saldo: 150_000_000n, raiz });
    expect(posicao!.caminho).toHaveLength(8);
    expect(await localizarNaFoto(foto, await impressao(44n))).toBeNull(); // saldo zero ficou fora
  });

  it("a ordem das carteiras e as maiúsculas da impressão não mudam a foto", async () => {
    const e = await entrada();
    const invertida = Object.fromEntries(
      Object.entries(e.carteiras)
        .reverse()
        .map(([carteira, c]) => [carteira.toUpperCase().replace("0X", "0x"), { ...c, impressao: c.impressao?.toUpperCase().replace("0X", "0x") ?? null }]),
    );
    expect(await montarFoto({ ...e, carteiras: invertida })).toEqual(await montarFoto(e));
  });

  it("impressão inválida, fora do campo ou repetida fica fora, sem derrubar a foto dos outros", async () => {
    const e = await entrada();
    const repetida = await cadeado(22n);
    const { foto, fora } = await montarFoto({
      ...e,
      carteiras: {
        [MARIA]: e.carteiras[MARIA]!,
        [JOAO]: { saldo: 1n, impressao: repetida },
        [ANA]: { saldo: 2n, impressao: repetida },
        [ESTRANHO]: { saldo: 3n, impressao: "0x1234" },
        [OUTRA]: { saldo: 4n, impressao: `0x${"ff".repeat(32)}` },
        [`0x${"d5".repeat(20)}`]: { saldo: 5n, impressao: `0x${"00".repeat(32)}` },
        [`0x${"d6".repeat(20)}`]: { saldo: 2n ** 64n, impressao: await cadeado(55n) },
      },
    });
    expect(foto.folhas).toEqual([[await cadeado(11n), "1500000000"]]);
    expect(Object.fromEntries(fora.map((f) => [f.carteira, f.motivo]))).toEqual({
      [JOAO]: "IMPRESSAO_REPETIDA",
      [ANA]: "IMPRESSAO_REPETIDA",
      [ESTRANHO]: "IMPRESSAO_INVALIDA",
      [OUTRA]: "IMPRESSAO_INVALIDA",
      [`0x${"d5".repeat(20)}`]: "IMPRESSAO_INVALIDA",
      [`0x${"d6".repeat(20)}`]: "SALDO_INVALIDO",
    });
  });

  it("256 cadeados cabem; 257 não, e o snapshot recusa", async () => {
    const carteiras = (n: number) =>
      Object.fromEntries(
        Array.from({ length: n }, (_, i) => [
          `0x${(i + 1).toString(16).padStart(40, "0")}`,
          { saldo: BigInt(i + 1), impressao: campoParaHex(BigInt(1000 + i)) },
        ]),
      );
    const cheia = await montarFoto({ ...(await entrada()), carteiras: carteiras(256) });
    expect(cheia.foto.folhas).toHaveLength(256);
    await expect(montarFoto({ ...(await entrada()), carteiras: carteiras(257) })).rejects.toMatchObject({
      name: "ErroSnapshot",
      codigo: "CADEADOS_DEMAIS",
    });
  });

  it("sem nenhuma carteira para entrar, recusa (o contrato não aceita foto vazia)", async () => {
    const erro = await montarFoto({ ...(await entrada()), carteiras: { [ESTRANHO]: { saldo: 5n, impressao: null } } }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroSnapshot);
    expect((erro as ErroSnapshot).codigo).toBe("FOTO_VAZIA");
  });
});

describe("fotoDoCache", () => {
  const cache = JSON.parse(readFileSync(new URL("../../web/public/dev/cache.json", import.meta.url), "utf8")) as Cache;
  const fotoDev = validarFoto(JSON.parse(readFileSync(new URL("../../web/public/dev/foto-1.json", import.meta.url), "utf8")));

  it("usa o saldo do contrato e o cadeado de cada carteira do cache, no bloco final do cache", async () => {
    const { foto, fora } = await fotoDoCache(cache, { snapshotId: 1, dataISO: "2026-11-30" });
    expect(foto.bloco).toBe(cache.blocoFinal);
    expect(foto.folhas).toHaveLength(3);
    // as três carteiras de exemplo saem iguais às linhas da foto de desenvolvimento do dev-foto
    for (const folha of foto.folhas) expect(fotoDev.folhas).toContainEqual(folha);
    expect(fora.map((f) => f.motivo).sort()).toEqual(["SEM_CADEADO", "SEM_CADEADO"]);
  });

  it("não tira foto de carteira com saldo divergente", async () => {
    const [carteira, estado] = Object.entries(cache.carteiras).find(([, c]) => c.impressao !== null)!;
    const adulterado: Cache = { ...cache, carteiras: { ...cache.carteiras, [carteira]: { ...estado, consistente: false } } };
    await expect(fotoDoCache(adulterado, { snapshotId: 1, dataISO: "2026-11-30" })).rejects.toMatchObject({
      codigo: "SALDO_DIVERGENTE",
    });
  });
});

describe("diaEmBrasilia", () => {
  it("a data da foto é o dia em Brasília do bloco, não o dia em UTC", () => {
    expect(diaEmBrasilia(Date.UTC(2026, 11, 2, 1, 30) / 1000)).toBe("2026-12-01"); // 22h30 de 01/12 em Brasília
    expect(diaEmBrasilia(Date.UTC(2026, 11, 2, 3, 0) / 1000)).toBe("2026-12-02"); // meia-noite em Brasília
    expect(diaEmBrasilia(Date.UTC(2026, 11, 2, 15, 0) / 1000)).toBe("2026-12-02");
  });
});
