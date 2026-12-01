// Foto pública e árvore (seções 5.2 e 6.3 do CLAUDE.md). Dono: B (Nader).
import { describe, expect, it } from "vitest";
import {
  validarFoto,
  raizDaFoto,
  localizarNaFoto,
  grupoDeAnonimato,
  campoParaHex,
  hexParaCampo,
  ErroFoto,
} from "../src/foto";
import { impressao, poseidon2 } from "../src/poseidon";
import { MODULO_BN254 } from "../src/constantes";
import type { Foto } from "../src/tipos";

const PROFUNDIDADE = 8;

// Os mesmos três cadeados de circuits/src/testes.nr e de comprovante.test.ts.
const SEGREDOS = [111n, 222n, 333n];
const SALDOS = [150_000_000n, 30_000_000n, 1_200_000_000n];

async function fotoDe(pares: [bigint, bigint][], extra: Partial<Foto> = {}): Promise<Foto> {
  const ordenados = [...pares].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return {
    snapshotId: 1,
    bloco: 100,
    dataISO: "2026-11-30",
    profundidade: 8,
    folhas: ordenados.map(([imp, saldo]) => [campoParaHex(imp), saldo.toString()]),
    ...extra,
  };
}

async function tresCadeados() {
  const impressoes = await Promise.all(SEGREDOS.map((s) => impressao(s)));
  const pares = impressoes.map((imp, i) => [imp, SALDOS[i]!] as [bigint, bigint]);
  return { impressoes, foto: await fotoDe(pares) };
}

// Sobe da folha à raiz como o circuito faz (raiz_pelo_caminho em circuits/src/main.nr).
async function subir(folha: bigint, indice: number, caminho: bigint[]): Promise<bigint> {
  let atual = folha;
  for (let k = 0; k < PROFUNDIDADE; k++) {
    const aDireita = ((indice >> k) & 1) === 1;
    atual = aDireita ? await poseidon2([caminho[k]!, atual]) : await poseidon2([atual, caminho[k]!]);
  }
  return atual;
}

function codigoDe(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ErroFoto);
    return (e as ErroFoto).codigo;
  }
  throw new Error("deveria ter lançado ErroFoto");
}

describe("campoParaHex e hexParaCampo", () => {
  it("vão e voltam, com 32 bytes", () => {
    expect(campoParaHex(0n)).toBe("0x" + "0".repeat(64));
    expect(campoParaHex(255n)).toBe("0x" + "0".repeat(62) + "ff");
    for (const v of [0n, 1n, 255n, 2n ** 200n + 12345n, MODULO_BN254 - 1n]) {
      expect(hexParaCampo(campoParaHex(v))).toBe(v);
    }
    expect(hexParaCampo("0x" + "0".repeat(62) + "FF")).toBe(255n);
  });

  it("recusam valor fora do campo e texto malformado", () => {
    expect(() => campoParaHex(MODULO_BN254)).toThrow(RangeError);
    expect(() => campoParaHex(-1n)).toThrow(RangeError);
    expect(hexParaCampo("0x" + "f".repeat(64))).toBeNull();
    expect(hexParaCampo(campoParaHex(MODULO_BN254 - 1n).replace(/.$/, "1"))).toBeNull(); // exatamente o módulo
    for (const ruim of ["", "0x", "0x1", "ff".repeat(32), "0x" + "g".repeat(64), "0x" + "0".repeat(65), 12, null]) {
      expect(hexParaCampo(ruim)).toBeNull();
    }
  });
});

describe("validarFoto", () => {
  it("aceita uma foto bem formada e devolve só os campos conhecidos", async () => {
    const { foto } = await tresCadeados();
    expect(validarFoto(foto)).toEqual(foto);
    expect(validarFoto({ ...foto, aviso: "DADOS DE DESENVOLVIMENTO, FICTÍCIOS" })).toEqual(foto);
    // txRaiz (seção 6.3, opcional): o hash da transação que publicou a raiz. Não muda a foto nem a raiz.
    expect(validarFoto({ ...foto, txRaiz: `0x${"35".repeat(32)}` })).toEqual(foto);
    expect(validarFoto(JSON.parse(JSON.stringify(foto)))).toEqual(foto);
  });

  it("aceita foto vazia e foto cheia (256 cadeados)", async () => {
    expect(validarFoto(await fotoDe([])).folhas).toEqual([]);
    const cheia = await fotoDe(Array.from({ length: 256 }, (_, i) => [BigInt(i + 1), BigInt(i)] as [bigint, bigint]));
    expect(validarFoto(cheia).folhas.length).toBe(256);
  });

  it("recusa mais de 256 cadeados", async () => {
    const demais = await fotoDe(Array.from({ length: 257 }, (_, i) => [BigInt(i + 1), 1n] as [bigint, bigint]));
    expect(codigoDe(() => validarFoto(demais))).toBe("FOLHAS_DEMAIS");
  });

  it("recusa profundidade diferente de 8", async () => {
    const { foto } = await tresCadeados();
    expect(codigoDe(() => validarFoto({ ...foto, profundidade: 16 }))).toBe("PROFUNDIDADE_INVALIDA");
    expect(codigoDe(() => validarFoto({ ...foto, profundidade: "8" }))).toBe("PROFUNDIDADE_INVALIDA");
    expect(codigoDe(() => validarFoto({ ...foto, profundidade: undefined }))).toBe("PROFUNDIDADE_INVALIDA");
  });

  it("recusa impressões fora de ordem e duplicadas", async () => {
    const { foto } = await tresCadeados();
    const [a, b, c] = foto.folhas as [[string, string], [string, string], [string, string]];
    expect(codigoDe(() => validarFoto({ ...foto, folhas: [b, a, c] }))).toBe("FORA_DE_ORDEM");
    expect(codigoDe(() => validarFoto({ ...foto, folhas: [a, c, b] }))).toBe("FORA_DE_ORDEM");
    expect(codigoDe(() => validarFoto({ ...foto, folhas: [a, a, b] }))).toBe("IMPRESSAO_DUPLICADA");
    // mesma impressão com maiúsculas e outro saldo continua sendo duplicata
    expect(codigoDe(() => validarFoto({ ...foto, folhas: [a, [a[0].toUpperCase().replace("0X", "0x"), "5"], b] }))).toBe(
      "IMPRESSAO_DUPLICADA",
    );
  });

  it("a ordem é a do inteiro, não a do texto", () => {
    const base = { snapshotId: 1, bloco: 1, dataISO: "2026-11-30", profundidade: 8 };
    const maiusculas = "0x" + "0".repeat(62) + "AB";
    const minusculas = "0x" + "0".repeat(62) + "ac";
    // como texto, "AB" < "ac"; como inteiro, 0xab < 0xac. As duas ordens coincidem aqui...
    expect(validarFoto({ ...base, folhas: [[maiusculas, "1"], [minusculas, "2"]] }).folhas.length).toBe(2);
    // ...e aqui não: como texto "a0" > "B0", mas 0xa0 < 0xb0.
    const a0 = "0x" + "0".repeat(62) + "a0";
    const B0 = "0x" + "0".repeat(62) + "B0";
    expect(validarFoto({ ...base, folhas: [[a0, "1"], [B0, "2"]] }).folhas.length).toBe(2);
    expect(codigoDe(() => validarFoto({ ...base, folhas: [[B0, "2"], [a0, "1"]] }))).toBe("FORA_DE_ORDEM");
  });

  it("recusa impressão zero, malformada ou fora do campo", async () => {
    const { foto } = await tresCadeados();
    const resto = foto.folhas.slice(1);
    const com = (imp: unknown) => ({ ...foto, folhas: [[imp, "1"], ...resto] });
    expect(codigoDe(() => validarFoto(com("0x" + "0".repeat(64))))).toBe("IMPRESSAO_INVALIDA");
    expect(codigoDe(() => validarFoto(com("0x12")))).toBe("IMPRESSAO_INVALIDA");
    expect(codigoDe(() => validarFoto(com(12)))).toBe("IMPRESSAO_INVALIDA");
    expect(codigoDe(() => validarFoto(com("12".repeat(32))))).toBe("IMPRESSAO_INVALIDA");
    expect(codigoDe(() => validarFoto({ ...foto, folhas: [...foto.folhas, ["0x" + "f".repeat(64), "1"]] }))).toBe(
      "IMPRESSAO_FORA_DO_CAMPO",
    );
  });

  it("recusa saldo que não é inteiro em texto ou não cabe em u64", async () => {
    const { foto } = await tresCadeados();
    const [a, ...resto] = foto.folhas;
    const com = (saldo: unknown) => ({ ...foto, folhas: [[a![0], saldo], ...resto] });
    expect(validarFoto(com("0")).folhas[0]![1]).toBe("0");
    expect(validarFoto(com("18446744073709551615")).folhas[0]![1]).toBe("18446744073709551615");
    for (const ruim of ["18446744073709551616", "-1", "1.5", "1e6", "", " 1", "01", "0x10", 150000000, null]) {
      expect(codigoDe(() => validarFoto(com(ruim)))).toBe("SALDO_INVALIDO");
    }
  });

  it("recusa formato errado", async () => {
    const { foto } = await tresCadeados();
    for (const ruim of [null, undefined, 42, "foto", [], { folhas: [] }]) {
      expect(() => validarFoto(ruim)).toThrow(ErroFoto);
    }
    expect(codigoDe(() => validarFoto({ ...foto, folhas: "nada" }))).toBe("FORMATO_INVALIDO");
    expect(codigoDe(() => validarFoto({ ...foto, folhas: [["0x01"]] }))).toBe("FORMATO_INVALIDO");
    expect(codigoDe(() => validarFoto({ ...foto, folhas: [foto.folhas[0], null] }))).toBe("FORMATO_INVALIDO");
    expect(codigoDe(() => validarFoto({ ...foto, folhas: [[...foto.folhas[0]!, "a mais"]] }))).toBe("FORMATO_INVALIDO");
    expect(codigoDe(() => validarFoto({ ...foto, snapshotId: -1 }))).toBe("FORMATO_INVALIDO");
    expect(codigoDe(() => validarFoto({ ...foto, snapshotId: 1.5 }))).toBe("FORMATO_INVALIDO");
    expect(codigoDe(() => validarFoto({ ...foto, bloco: "100" }))).toBe("FORMATO_INVALIDO");
    expect(codigoDe(() => validarFoto({ ...foto, dataISO: "30/11/2026" }))).toBe("FORMATO_INVALIDO");
    expect(codigoDe(() => validarFoto({ ...foto, dataISO: 20261130 }))).toBe("FORMATO_INVALIDO");
  });
});

describe("raizDaFoto", () => {
  it("bate com a árvore montada à mão, nível por nível (os três cadeados do circuito)", async () => {
    // Mesma conta de raiz_esperada() em circuits/src/testes.nr, mas com as folhas na ordem da foto.
    const { foto } = await tresCadeados();
    const f = await Promise.all(foto.folhas.map(([imp, saldo]) => poseidon2([BigInt(imp), BigInt(saldo)])));
    const z: bigint[] = [0n];
    for (let k = 0; k < PROFUNDIDADE; k++) z.push(await poseidon2([z[k]!, z[k]!]));
    const n0 = await poseidon2([f[0]!, f[1]!]);
    const n1 = await poseidon2([f[2]!, 0n]);
    let esperada = await poseidon2([n0, n1]);
    for (let k = 2; k < PROFUNDIDADE; k++) esperada = await poseidon2([esperada, z[k]!]);

    expect(await raizDaFoto(foto)).toBe(esperada);
  });

  it("foto vazia: a raiz é a da árvore só de zeros", async () => {
    let z = 0n;
    for (let k = 0; k < PROFUNDIDADE; k++) z = await poseidon2([z, z]);
    expect(await raizDaFoto(await fotoDe([]))).toBe(z);
  });

  it("muda quando um saldo muda em 1 unidade", async () => {
    const { foto } = await tresCadeados();
    const adulterada: Foto = {
      ...foto,
      folhas: foto.folhas.map(([imp, saldo], i) => [imp, i === 1 ? (BigInt(saldo) + 1n).toString() : saldo]),
    };
    expect(await raizDaFoto(adulterada)).not.toBe(await raizDaFoto(foto));
  });

  it("não depende de maiúsculas no texto da impressão", async () => {
    const { foto } = await tresCadeados();
    const maiusculas: Foto = { ...foto, folhas: foto.folhas.map(([imp, s]) => ["0x" + imp.slice(2).toUpperCase(), s]) };
    expect(await raizDaFoto(maiusculas)).toBe(await raizDaFoto(foto));
  });

  it("recusa foto malformada", async () => {
    const { foto } = await tresCadeados();
    await expect(raizDaFoto({ ...foto, folhas: [...foto.folhas].reverse() })).rejects.toBeInstanceOf(ErroFoto);
  });
});

describe("localizarNaFoto", () => {
  it("acha cada cadeado, e o caminho devolvido sobe até a raiz", async () => {
    const { impressoes, foto } = await tresCadeados();
    const raiz = await raizDaFoto(foto);
    const indices = new Set<number>();
    for (let i = 0; i < impressoes.length; i++) {
      const achado = await localizarNaFoto(foto, impressoes[i]!);
      expect(achado).not.toBeNull();
      expect(achado!.saldo).toBe(SALDOS[i]);
      expect(achado!.raiz).toBe(raiz);
      expect(achado!.caminho.length).toBe(PROFUNDIDADE);
      expect(BigInt(foto.folhas[achado!.indice]![0])).toBe(impressoes[i]);
      const folha = await poseidon2([impressoes[i]!, SALDOS[i]!]);
      expect(await subir(folha, achado!.indice, achado!.caminho)).toBe(raiz);
      indices.add(achado!.indice);
    }
    expect(indices).toEqual(new Set([0, 1, 2]));
  });

  it("funciona com a árvore cheia, na primeira e na última posição", async () => {
    const pares = Array.from({ length: 256 }, (_, i) => [BigInt(1000 + i), BigInt(i) * 1_000_000n] as [bigint, bigint]);
    const foto = await fotoDe(pares);
    const raiz = await raizDaFoto(foto);
    for (const i of [0, 1, 127, 128, 254, 255]) {
      const achado = await localizarNaFoto(foto, BigInt(1000 + i));
      expect(achado!.indice).toBe(i);
      expect(achado!.saldo).toBe(BigInt(i) * 1_000_000n);
      const folha = await poseidon2([BigInt(1000 + i), achado!.saldo]);
      expect(await subir(folha, i, achado!.caminho)).toBe(raiz);
    }
  });

  it("devolve null para cadeado que não está na foto", async () => {
    const { foto } = await tresCadeados();
    expect(await localizarNaFoto(foto, await impressao(999n))).toBeNull();
    expect(await localizarNaFoto(foto, 0n)).toBeNull();
    expect(await localizarNaFoto(await fotoDe([]), await impressao(111n))).toBeNull();
  });
});

describe("grupoDeAnonimato", () => {
  it("conta os cadeados com saldo maior ou igual ao mínimo", async () => {
    const { foto } = await tresCadeados();
    expect(grupoDeAnonimato(foto, 0n)).toBe(3);
    expect(grupoDeAnonimato(foto, 30_000_000n)).toBe(3);
    expect(grupoDeAnonimato(foto, 30_000_001n)).toBe(2);
    expect(grupoDeAnonimato(foto, 150_000_000n)).toBe(2);
    expect(grupoDeAnonimato(foto, 1_176_470_589n)).toBe(1);
    expect(grupoDeAnonimato(foto, 1_200_000_001n)).toBe(0);
    expect(grupoDeAnonimato(await fotoDe([]), 0n)).toBe(0);
  });
});
