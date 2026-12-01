// Motor do comprovante (seções 6.3 e 8 do CLAUDE.md). Dono: B (Nader).
// Gera e verifica provas reais com o circuito compilado.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BackendType, Barretenberg, type BackendOptions } from "@aztec-foundation/bb.js";
import { criarMotor, type Comprovante, type Motor } from "../src/comprovante";
import { MODULO_BN254 } from "../src/constantes";
import { impressao, nullifier, poseidon2 } from "../src/poseidon";

const PASTA_CIRCUITO = fileURLToPath(new URL("../../circuits/", import.meta.url));
const circuito = JSON.parse(readFileSync(join(PASTA_CIRCUITO, "compilado/comprovante.json"), "utf8"));

// O padrão do Node é o bb nativo, quando ele existe. O navegador só tem o WASM: por isso
// os mesmos testes rodam também nele (achado da revisão de 30/11).
const WASM: BackendOptions = { backend: BackendType.Wasm, threads: 1 }; // o binário do navegador
const WASM_WORKER: BackendOptions = { backend: BackendType.WasmWorker }; // o tipo que o bb.js escolhe no navegador
const NATIVO: BackendOptions = { backend: BackendType.NativeUnixSocket };

const PROFUNDIDADE = 8;
const SEGREDOS = [111n, 222n, 333n];
const SALDOS = [150_000_000n, 30_000_000n, 1_200_000_000n];
const MINIMO_60MIL = 1_176_470_589n;
const MINIMO_1_MILHAO = 19_607_843_138n; // seção 4.5: acima de 2^32 = 4.294.967.296
const DESAFIO = 777n;
const U64_MAX = 2n ** 64n - 1n;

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

// Árvore cheia, com 256 cadeados: os mesmos segredos e saldos de circuits/src/testes.nr.
const segredoDe = (i: number) => (i === 255 ? MODULO_BN254 - 1n : 1000n + BigInt(i));
function saldoDe(i: number): bigint {
  if (i === 255) return U64_MAX;
  if (i === 170) return 2n ** 63n;
  if (i === 128) return 0n;
  if (i === 100) return 2_500_000_000n; // 2.500 cotas
  if (i === 101) return 20_000_000_000n; // 20.000 cotas
  return BigInt(i) * 1_000_000n;
}
async function arvoreCheia() {
  const niveis: bigint[][] = [[]];
  for (let i = 0; i < 256; i++) niveis[0]!.push(await poseidon2([await impressao(segredoDe(i)), saldoDe(i)]));
  for (let k = 0; k < PROFUNDIDADE; k++) {
    const atual = niveis[k]!;
    const acima: bigint[] = [];
    for (let i = 0; i < atual.length; i += 2) acima.push(await poseidon2([atual[i]!, atual[i + 1]!]));
    niveis.push(acima);
  }
  const caminho = (indice: number) => {
    const c: bigint[] = [];
    let i = indice;
    for (let k = 0; k < PROFUNDIDADE; k++) {
      c.push(niveis[k]![i ^ 1]!);
      i >>= 1;
    }
    return c;
  };
  const raiz = niveis[PROFUNDIDADE]![0]!;
  /** Entrada honesta do cadeado da posição i. */
  const entrada = (i: number, minimo = saldoDe(i)) => ({
    segredo: segredoDe(i), saldo: saldoDe(i), indice: i, caminho: caminho(i), raiz, minimo, desafio: DESAFIO,
  });
  return { raiz, caminho, entrada };
}

/** Resolve com { valor } ou { erro }, ou "TRAVOU" se nada acontecer no prazo. */
function desfecho<T>(p: Promise<T>, ms = 30_000) {
  const fim = p.then(
    (valor) => ({ valor }),
    (erro: unknown) => ({ erro: String(erro) }),
  );
  return Promise.race([fim, new Promise<"TRAVOU">((r) => setTimeout(() => r("TRAVOU"), ms))]);
}

describe.each<[string, BackendOptions | undefined]>([
  ["backend padrão", undefined],
  ["WASM de 1 thread", WASM],
])("motor do comprovante (%s)", (_nome, opcoes) => {
  let motor: Motor;
  let raiz: bigint;
  let caminho: bigint[];
  let cheia: Awaited<ReturnType<typeof arvoreCheia>>;

  beforeAll(async () => {
    motor = await criarMotor(circuito, opcoes);
    ({ raiz, caminho } = await cenario());
    cheia = await arvoreCheia();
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
    console.log(`[medida] ${_nome}: gerar ${ms} ms, prova ${c.prova.length} bytes`);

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

  // ---------- Achado da revisão de 30/11: posições acima da 3 e valores acima de 2^32 ----------
  // Um circuito que ignorasse os bits altos do índice, ou comparasse em 32 bits, passava nos testes acima.

  it.each([85, 170, 255])("cadeado da posição %i comprova e é aceito", async (i) => {
    // 85 = 0b01010101, 170 = 0b10101010, 255 = todos os bits. A 255 tem saldo 2^64 - 1 e segredo p - 1.
    const c = await motor.gerarComprovante(cheia.entrada(i));
    expect(c.publicos.raiz).toBe(cheia.raiz);
    expect(c.publicos.minimo).toBe(saldoDe(i));
    expect(c.publicos.nullifier).toBe(await nullifier(segredoDe(i), DESAFIO));
    expect(await motor.verificarComprovante(c)).toBe(true);
  }, 120_000);

  it("recusa gerar quando só o bit mais alto do índice está trocado", async () => {
    // Posição 85 apresentada como 213 (0b11010101).
    await expect(motor.gerarComprovante({ ...cheia.entrada(85, 1n), indice: 213 })).rejects.toThrow(
      /cadeado fora da foto/,
    );
  }, 120_000);

  it("2.500 cotas não comprovam R$ 1 milhão", async () => {
    // Em 32 bits o mínimo viraria 2.427.973.954 unidades, e 2.500.000.000 passariam.
    await expect(motor.gerarComprovante(cheia.entrada(100, MINIMO_1_MILHAO))).rejects.toThrow(
      /saldo abaixo do minimo/,
    );
  }, 120_000);

  it("20.000 cotas comprovam R$ 1 milhão, e o mínimo não pode ser trocado na verificação", async () => {
    const c = await motor.gerarComprovante(cheia.entrada(101, MINIMO_1_MILHAO));
    expect(c.publicos.minimo).toBe(MINIMO_1_MILHAO);
    expect(await motor.verificarComprovante(c)).toBe(true);
    const truncado = MINIMO_1_MILHAO % 2n ** 32n;
    expect(await motor.verificarComprovante({ ...c, publicos: { ...c.publicos, minimo: truncado } })).toBe(false);
  }, 120_000);

  it("nos limites de u64: 2^63 não comprova 2^63 + 1, e 254 cotas não comprovam 2^32 + 1", async () => {
    await expect(motor.gerarComprovante(cheia.entrada(170, 2n ** 63n + 1n))).rejects.toThrow(
      /saldo abaixo do minimo/,
    );
    await expect(motor.gerarComprovante(cheia.entrada(254, 2n ** 32n + 1n))).rejects.toThrow(
      /saldo abaixo do minimo/,
    );
    await expect(motor.gerarComprovante(cheia.entrada(254, U64_MAX))).rejects.toThrow(/saldo abaixo do minimo/);
  }, 120_000);
});

// ---------- Achado da revisão de 30/11: prova malformada não pode derrubar o motor ----------
// No WASM, cada prova que faz o bb lançar gasta a instância: perto da 80ª ela morria
// ("memory access out of bounds") e o comprovante honesto passava a sair como inválido, sem erro.

describe("motor do comprovante: provas malformadas", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const entradaValida = async () => {
    const { raiz, caminho } = await cenario();
    return { segredo: SEGREDOS[2]!, saldo: SALDOS[2]!, indice: 2, caminho, raiz, minimo: MINIMO_60MIL, desafio: DESAFIO };
  };

  /** Tamanho certo e palavras dentro do campo, mas um ponto fora da curva: chega até o bb, que lança. */
  function foraDaCurva(c: Comprovante): Comprovante {
    const prova = c.prova.slice();
    prova[prova.length - 1] = prova[prova.length - 1]! ^ 1;
    return { ...c, prova };
  }

  it.each<[string, BackendOptions | undefined]>([
    ["WASM de 1 thread", WASM],
    ["WASM em worker", WASM_WORKER],
    ["backend padrão", undefined],
  ])("%s: depois de 200 provas malformadas, o comprovante honesto continua aceito", async (nome, opcoes) => {
    const motor = await criarMotor(circuito, opcoes);
    try {
      const entrada = await entradaValida();
      const c = await motor.gerarComprovante(entrada);
      expect(await motor.verificarComprovante(c)).toBe(true);

      // Link cortado por um aplicativo de mensagens: a prova chega com 1 byte a menos.
      const cortada = { ...c, prova: c.prova.slice(0, -1) };
      const torta = foraDaCurva(c);
      const inicio = performance.now();
      for (let i = 0; i < 100; i++) {
        expect(await motor.verificarComprovante(cortada)).toBe(false);
        expect(await motor.verificarComprovante(torta)).toBe(false);
      }
      console.log(`[medida] ${nome}: 200 provas malformadas em ${Math.round(performance.now() - inicio)} ms`);

      expect(await desfecho(motor.verificarComprovante(c))).toEqual({ valor: true });
      expect(await desfecho(motor.gerarComprovante(entrada))).toHaveProperty("valor");
      // E continua recusando o que deve recusar.
      expect(
        await motor.verificarComprovante({ ...c, publicos: { ...c.publicos, minimo: c.publicos.minimo - 1n } }),
      ).toBe(false);
      await expect(motor.gerarComprovante({ ...entrada, minimo: SALDOS[2]! + 1n })).rejects.toThrow(
        /saldo abaixo do minimo/,
      );
    } finally {
      await motor.destruir();
    }
  }, 600_000);

  it("lixo no lugar do comprovante é recusado com false, sem lançar", async () => {
    const motor = await criarMotor(circuito);
    try {
      const c = await motor.gerarComprovante(await entradaValida());
      const lixos: unknown[] = [
        null,
        undefined,
        "comprovante",
        {},
        { prova: c.prova },
        { publicos: c.publicos },
        { ...c, prova: Array.from(c.prova) }, // lista comum no lugar de bytes
        { ...c, prova: new Uint8Array(0) },
        { ...c, prova: c.prova.slice(0, -1) }, // tamanho que não é múltiplo de 32
        { ...c, prova: c.prova.slice().fill(0xff, 0, 32) }, // palavra fora do campo
        { ...c, publicos: { ...c.publicos, raiz: c.publicos.raiz + MODULO_BN254 } }, // mesmo valor módulo p
        { ...c, publicos: { ...c.publicos, minimo: -1n } },
        { ...c, publicos: { ...c.publicos, desafio: Number(c.publicos.desafio) } }, // número no lugar de bigint
        { ...c, publicos: { ...c.publicos, nullifier: undefined } },
      ];
      for (const lixo of lixos) {
        expect(await desfecho(motor.verificarComprovante(lixo as never))).toEqual({ valor: false });
      }
      expect(await motor.verificarComprovante(c)).toBe(true);
    } finally {
      await motor.destruir();
    }
  }, 120_000);

  it("quando o backend não reabre, o erro sobe: 'não consegui verificar' não vira 'inválido'", async () => {
    const motor = await criarMotor(circuito, WASM);
    try {
      const c = await motor.gerarComprovante(await entradaValida());
      // A prova torta faz o bb lançar; o motor precisa de uma instância limpa para perguntar de novo.
      vi.spyOn(Barretenberg, "new").mockRejectedValueOnce(new Error("sem memória para o WASM"));
      await expect(motor.verificarComprovante(foraDaCurva(c))).rejects.toThrow(/sem memória para o WASM/);
      // Passado o problema, o mesmo motor volta a funcionar.
      expect(await motor.verificarComprovante(c)).toBe(true);
      expect(await motor.verificarComprovante(foraDaCurva(c))).toBe(false);
    } finally {
      await motor.destruir();
    }
  }, 120_000);

  it("depois de destruir(), o motor não reabre o backend: verificar e gerar rejeitam", async () => {
    const motor = await criarMotor(circuito, WASM);
    const entrada = await entradaValida();
    const c = await motor.gerarComprovante(entrada);
    await motor.destruir();
    const abrir = vi.spyOn(Barretenberg, "new");
    expect(await desfecho(motor.verificarComprovante(c))).toEqual({ erro: "Error: motor destruído" });
    expect(await desfecho(motor.verificarComprovante(foraDaCurva(c)))).toEqual({ erro: "Error: motor destruído" });
    expect(await desfecho(motor.gerarComprovante(entrada))).toEqual({ erro: "Error: motor destruído" });
    expect(abrir).not.toHaveBeenCalled();
    await motor.destruir(); // duas vezes não quebra
  }, 120_000);
});

// ---------- Achado da revisão de 30/11: criarMotor com circuito inválido ----------

describe("criarMotor com circuito inválido", () => {
  const filhosBb = () => {
    try {
      return execFileSync("pgrep", ["-P", String(process.pid), "bb"], { encoding: "utf8" })
        .trim()
        .split("\n")
        .filter(Boolean);
    } catch {
      return []; // o pgrep sai com 1 quando não acha nada
    }
  };

  it.each<[string, BackendOptions | undefined]>([
    ["backend padrão", undefined],
    ["bb nativo", NATIVO],
    ["WASM de 1 thread", WASM],
  ])("%s: lança um Error de verdade e não deixa o backend aberto", async (_nome, opcoes) => {
    const antes = filhosBb();
    let erro: unknown;
    try {
      const motor = await criarMotor({ ...circuito, bytecode: "lixo" }, opcoes);
      await motor.destruir();
    } catch (e) {
      erro = e;
    }
    await new Promise((r) => setTimeout(r, 300));
    const sobraram = filhosBb().filter((pid) => !antes.includes(pid));
    for (const pid of sobraram) process.kill(Number(pid)); // limpeza: não deixar processo órfão
    expect.soft(erro).toBeInstanceOf(Error);
    expect.soft(String(erro)).toMatch(/circuito inválido/);
    // Antes, o processo "bb" aberto por Barretenberg.new ficava vivo e um script do Node não terminava.
    expect.soft(sobraram).toEqual([]);
  }, 60_000);
});

// ---------- Achado da revisão de 30/11: o artefato versionado é o circuits/src compilado? ----------
// O site e os testes acima usam circuits/compilado/comprovante.json, gerado à mão por "npm run circuito".
// Sem este teste, mudar o main.nr e esquecer de recompilar não quebrava nada.

function acharNargo(): string | undefined {
  for (const candidato of ["nargo", join(homedir(), ".nargo/bin/nargo")]) {
    try {
      execFileSync(candidato, ["--version"], { stdio: "pipe" });
      return candidato;
    } catch {
      // tenta o próximo
    }
  }
  return undefined;
}

describe("artefato compilado do circuito", () => {
  const nargo = acharNargo();
  if (!nargo) console.warn("[aviso] nargo não encontrado: o teste do artefato compilado foi pulado.");

  it.skipIf(!nargo)("circuits/compilado/comprovante.json é o circuits/src de agora, compilado", () => {
    // Compila numa cópia, fora do repositório, para não mexer em circuits/target.
    const copia = mkdtempSync(join(tmpdir(), "comprovante-"));
    try {
      cpSync(join(PASTA_CIRCUITO, "Nargo.toml"), join(copia, "Nargo.toml"));
      cpSync(join(PASTA_CIRCUITO, "src"), join(copia, "src"), { recursive: true });
      execFileSync(nargo!, ["compile"], { cwd: copia, stdio: "pipe" });
      const novo = JSON.parse(readFileSync(join(copia, "target/comprovante.json"), "utf8"));
      // Só o bytecode e a ABI: o campo "hash" muda com o caminho da pasta.
      expect(novo.bytecode === circuito.bytecode, "artefato desatualizado: rode `npm run circuito` na raiz").toBe(true);
      expect(novo.abi, "ABI desatualizada: rode `npm run circuito` na raiz").toEqual(circuito.abi);
    } finally {
      rmSync(copia, { recursive: true, force: true });
    }
  }, 120_000);

  it("o artefato versionado existe e tem as entradas públicas na ordem combinada", () => {
    expect(existsSync(join(PASTA_CIRCUITO, "compilado/comprovante.json"))).toBe(true);
    const publicas = circuito.abi.parameters
      .filter((p: { visibility: string }) => p.visibility === "public")
      .map((p: { name: string }) => p.name);
    expect(publicas).toEqual(["raiz", "minimo", "desafio"]);
    expect(circuito.abi.return_type?.visibility).toBe("public");
  });
});
