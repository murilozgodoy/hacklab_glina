// Pedido, resposta e a codificação para o link (seções 4.6 e 6.3 do CLAUDE.md). Dono: B (Nader).
import { describe, expect, it } from "vitest";
import {
  calcularDesafio,
  criarPedido,
  codificarPedido,
  decodificarPedido,
  codificarResposta,
  decodificarResposta,
  montarResposta,
  respostaParaComprovante,
  validarPedido,
  validarResposta,
  ErroDeFormato,
  VERSAO_CIRCUITO,
  TAMANHO_PROVA,
} from "../src/pedido";
import { poseidon2 } from "../src/poseidon";
import { MODULO_BN254 } from "../src/constantes";
import type { Comprovante } from "../src/comprovante";
import type { Pedido, Resposta, ValorPublicado } from "../src/tipos";

const VALOR: ValorPublicado = {
  versao: 1,
  dataISO: "2026-11-30",
  precoCotaUSD6: "10200000",
  cambioBRLporUSD6: "5000000",
  corrigido: false,
};
const SESSENTA_MIL = 60_000_000_000n;
const UM_MILHAO = 1_000_000_000_000n;

const SEGURO_PARA_FRAGMENTO = /^[A-Za-z0-9._-]+$/;

// Gerador determinístico, para os testes de texto arbitrário serem reproduzíveis.
function gerador(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

function provaFalsa(tamanho: number, semente = 7): Uint8Array {
  const prox = gerador(semente);
  return Uint8Array.from({ length: tamanho }, () => prox() & 0xff);
}

function comprovanteFalso(tamanho = 14_656): Comprovante {
  return {
    prova: provaFalsa(tamanho),
    publicos: { raiz: 123456789n, minimo: 1_176_470_589n, desafio: 987654321n, nullifier: MODULO_BN254 - 1n },
  };
}

function codigoDe(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ErroDeFormato);
    return (e as ErroDeFormato).codigo;
  }
  throw new Error("deveria ter lançado ErroDeFormato");
}

describe("calcularDesafio", () => {
  const campos = { motivo: "ALUGUEL" as const, valorBRL6: SESSENTA_MIL, snapshotId: 1, versaoValor: 1, aleatorio: 42n };

  it("é Poseidon2(código do motivo, valorBRL6, snapshotId, versaoValor, aleatorio)", async () => {
    expect(await calcularDesafio(campos)).toBe(await poseidon2([1n, SESSENTA_MIL, 1n, 1n, 42n]));
    expect(await calcularDesafio({ ...campos, motivo: "INVESTIDOR_QUALIFICADO" })).toBe(
      await poseidon2([4n, SESSENTA_MIL, 1n, 1n, 42n]),
    );
  });

  it("muda quando qualquer campo muda", async () => {
    const base = await calcularDesafio(campos);
    const variantes = await Promise.all([
      calcularDesafio({ ...campos, motivo: "FINANCIAMENTO" }),
      calcularDesafio({ ...campos, valorBRL6: SESSENTA_MIL + 1n }),
      calcularDesafio({ ...campos, snapshotId: 2 }),
      calcularDesafio({ ...campos, versaoValor: 2 }),
      calcularDesafio({ ...campos, aleatorio: 43n }),
    ]);
    expect(new Set([base, ...variantes]).size).toBe(6);
  });

  it("recusa campo fora do intervalo", async () => {
    await expect(calcularDesafio({ ...campos, aleatorio: MODULO_BN254 })).rejects.toBeInstanceOf(ErroDeFormato);
    await expect(calcularDesafio({ ...campos, valorBRL6: 0n })).rejects.toBeInstanceOf(ErroDeFormato);
    await expect(calcularDesafio({ ...campos, snapshotId: -1 })).rejects.toBeInstanceOf(ErroDeFormato);
    await expect(calcularDesafio({ ...campos, versaoValor: 0 })).rejects.toBeInstanceOf(ErroDeFormato);
    await expect(calcularDesafio({ ...campos, motivo: "RENDA" as never })).rejects.toBeInstanceOf(ErroDeFormato);
  });
});

describe("criarPedido", () => {
  it("monta o pedido do exemplo da seção 6.3 (R$ 60 mil, aluguel)", async () => {
    const pedido = await criarPedido({
      motivo: "ALUGUEL",
      valorBRL6: SESSENTA_MIL,
      snapshotId: 1,
      valor: VALOR,
      aleatorio: 42n,
    });
    expect(pedido).toEqual({
      motivo: "ALUGUEL",
      valorBRL6: "60000000000",
      snapshotId: 1,
      versaoValor: 1,
      aleatorio: "0x" + "0".repeat(62) + "2a",
      minimo: "1176470589",
      desafio: "0x" + (await poseidon2([1n, SESSENTA_MIL, 1n, 1n, 42n])).toString(16).padStart(64, "0"),
    });
    expect(validarPedido(pedido)).toEqual(pedido);
  });

  it("usa a versão do valor publicado", async () => {
    const pedido = await criarPedido({
      motivo: "FINANCIAMENTO",
      valorBRL6: SESSENTA_MIL,
      snapshotId: 3,
      valor: { ...VALOR, versao: 2, precoCotaUSD6: "12000000", corrigido: true },
      aleatorio: 1n,
    });
    expect(pedido.versaoValor).toBe(2);
    expect(pedido.minimo).toBe("1000000000"); // R$ 60 mil / (US$ 12 x R$ 5) = 1.000 cotas
  });

  it("investidor qualificado usa a conversão estrita ('mais de')", async () => {
    // Com preço US$ 10 e câmbio R$ 5, R$ 1 milhão são exatamente 20.000 cotas.
    const valor = { ...VALOR, precoCotaUSD6: "10000000" };
    const base = { valorBRL6: UM_MILHAO, snapshotId: 1, valor, aleatorio: 5n };
    const qualificado = await criarPedido({ ...base, motivo: "INVESTIDOR_QUALIFICADO" });
    const emprestimo = await criarPedido({ ...base, motivo: "EMPRESTIMO" });
    expect(emprestimo.minimo).toBe("20000000000");
    expect(qualificado.minimo).toBe("20000000001");
  });

  it("sem aleatorio informado, sorteia um diferente a cada pedido, sempre dentro do campo", async () => {
    const base = { motivo: "ALUGUEL" as const, valorBRL6: SESSENTA_MIL, snapshotId: 1, valor: VALOR };
    const a = await criarPedido(base);
    const b = await criarPedido(base);
    expect(a.aleatorio).not.toBe(b.aleatorio);
    expect(a.desafio).not.toBe(b.desafio);
    for (const p of [a, b]) {
      expect(p.aleatorio).toMatch(/^0x00[0-9a-f]{62}$/); // 31 bytes: o primeiro byte é sempre zero
      expect(BigInt(p.aleatorio) < MODULO_BN254).toBe(true);
    }
  });

  it("propaga o erro da conversão quando o preço está ausente ou é zero", async () => {
    const base = { motivo: "ALUGUEL" as const, valorBRL6: SESSENTA_MIL, snapshotId: 1, aleatorio: 1n };
    await expect(criarPedido({ ...base, valor: { ...VALOR, precoCotaUSD6: "0" } })).rejects.toMatchObject({
      codigo: "PRECO_INVALIDO",
    });
    await expect(criarPedido({ ...base, valor: { ...VALOR, cambioBRLporUSD6: "" } })).rejects.toMatchObject({
      codigo: "CAMBIO_AUSENTE",
    });
    await expect(criarPedido({ ...base, valor: { ...VALOR, precoCotaUSD6: "10.2" } })).rejects.toMatchObject({
      codigo: "PRECO_INVALIDO",
    });
  });
});

describe("codificação do pedido para o link", () => {
  async function pedidoDeExemplo(): Promise<Pedido> {
    return criarPedido({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, snapshotId: 1, valor: VALOR, aleatorio: 42n });
  }

  it("vai e volta sem perder nada, nos quatro motivos", async () => {
    for (const motivo of ["ALUGUEL", "FINANCIAMENTO", "EMPRESTIMO", "INVESTIDOR_QUALIFICADO"] as const) {
      const pedido = await criarPedido({ motivo, valorBRL6: UM_MILHAO, snapshotId: 7, valor: VALOR });
      const texto = codificarPedido(pedido);
      expect(texto).toMatch(SEGURO_PARA_FRAGMENTO);
      expect(decodificarPedido(texto)).toEqual(pedido);
    }
  });

  it("o texto é curto e termina em algarismo (não quebra em aplicativo de mensagem)", async () => {
    const texto = codificarPedido(await pedidoDeExemplo());
    console.log(`[medida] pedido codificado: ${texto.length} caracteres`);
    expect(texto.length).toBeLessThan(140);
    expect(texto).toMatch(/[0-9]$/);
  });

  it("recusa versão desconhecida", async () => {
    const texto = codificarPedido(await pedidoDeExemplo());
    expect(codigoDe(() => decodificarPedido("p9" + texto.slice(2)))).toBe("VERSAO_DESCONHECIDA");
    expect(codigoDe(() => decodificarPedido("x" + texto))).toBe("VERSAO_DESCONHECIDA");
    // texto de resposta no lugar do pedido
    expect(codigoDe(() => decodificarPedido("r1" + texto.slice(2)))).toBe("VERSAO_DESCONHECIDA");
  });

  it("recusa campo faltando e lixo no fim", async () => {
    const texto = codificarPedido(await pedidoDeExemplo());
    const partes = texto.split(".");
    expect(codigoDe(() => decodificarPedido(partes.slice(0, -1).join(".")))).toBe("CAMPO_FALTANDO");
    expect(codigoDe(() => decodificarPedido(""))).toBe("CAMPO_FALTANDO");
    expect(codigoDe(() => decodificarPedido(texto + ".1"))).toBe("LIXO_NO_FIM");
    expect(codigoDe(() => decodificarPedido(texto + "."))).toBe("LIXO_NO_FIM");
    for (const lixo of [" ", "\n", "x", "?a=1", "#", "%20", "="]) {
      expect(() => decodificarPedido(texto + lixo)).toThrow(ErroDeFormato);
    }
    expect(() => decodificarPedido(" " + texto)).toThrow(ErroDeFormato);
  });

  it("recusa tipo errado em cada campo", async () => {
    const partes = codificarPedido(await pedidoDeExemplo()).split(".");
    const troca = (i: number, valor: string) => partes.map((p, j) => (j === i ? valor : p)).join(".");
    // partes: versão, motivo, valorBRL6, snapshotId, versaoValor, aleatorio, desafio, minimo
    expect(codigoDe(() => decodificarPedido(troca(1, "9")))).toBe("MOTIVO_DESCONHECIDO");
    expect(codigoDe(() => decodificarPedido(troca(1, "0")))).toBe("MOTIVO_DESCONHECIDO");
    expect(codigoDe(() => decodificarPedido(troca(2, "-5")))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarPedido(troca(2, "0")))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarPedido(troca(2, "060000000000")))).toBe("TIPO_ERRADO"); // zero à esquerda
    expect(codigoDe(() => decodificarPedido(troca(2, "6e10")))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarPedido(troca(3, "1.5")))).toBe("LIXO_NO_FIM"); // o ponto vira campo a mais
    expect(codigoDe(() => decodificarPedido(troca(3, "")))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarPedido(troca(3, "99999999999999999999")))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarPedido(troca(4, "0")))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarPedido(troca(4, "4294967296")))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarPedido(troca(5, "abc")))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarPedido(troca(5, partes[5]! + "A")))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarPedido(troca(6, "!".repeat(43))))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarPedido(troca(7, "18446744073709551616")))).toBe("FORA_DE_U64");
    expect(codigoDe(() => decodificarPedido(troca(7, "١٢٣")))).toBe("TIPO_ERRADO"); // algarismos de outro alfabeto
  });

  it("recusa número fora do campo", async () => {
    const partes = codificarPedido(await pedidoDeExemplo()).split(".");
    const troca = (i: number, valor: string) => partes.map((p, j) => (j === i ? valor : p)).join(".");
    const tudoUm = "_".repeat(42) + "8"; // 32 bytes 0xff: maior que o módulo
    expect(codigoDe(() => decodificarPedido(troca(5, tudoUm)))).toBe("FORA_DO_CAMPO");
    expect(codigoDe(() => decodificarPedido(troca(6, tudoUm)))).toBe("FORA_DO_CAMPO");
    expect(codigoDe(() => decodificarPedido(troca(2, MODULO_BN254.toString())))).toBe("FORA_DO_CAMPO");
  });

  it("recusa o que não é texto e texto grande demais", () => {
    expect(codigoDe(() => decodificarPedido(undefined as unknown as string))).toBe("NAO_E_TEXTO");
    expect(codigoDe(() => decodificarPedido(null as unknown as string))).toBe("NAO_E_TEXTO");
    expect(codigoDe(() => decodificarPedido({} as unknown as string))).toBe("NAO_E_TEXTO");
    expect(codigoDe(() => decodificarPedido("p1." + "1".repeat(5_000)))).toBe("TEXTO_GRANDE_DEMAIS");
    expect(codigoDe(() => decodificarResposta("r1." + "A".repeat(200_000)))).toBe("TEXTO_GRANDE_DEMAIS");
  });

  it("codificar recusa pedido malformado", async () => {
    const pedido = await pedidoDeExemplo();
    expect(() => codificarPedido({ ...pedido, minimo: "abc" })).toThrow(ErroDeFormato);
    expect(() => codificarPedido({ ...pedido, motivo: "RENDA" as never })).toThrow(ErroDeFormato);
    expect(() => codificarPedido({ ...pedido, desafio: "0x12" })).toThrow(ErroDeFormato);
    expect(() => codificarPedido(null as unknown as Pedido)).toThrow(ErroDeFormato);
  });
});

describe("resposta: montar, codificar e decodificar", () => {
  it("montarResposta e respostaParaComprovante são inversas", () => {
    const comprovante = comprovanteFalso();
    const resposta = montarResposta(comprovante, 1);
    expect(resposta.versaoCircuito).toBe("1");
    expect(VERSAO_CIRCUITO).toBe("1");
    expect(resposta.snapshotId).toBe(1);
    expect(resposta.minimo).toBe("1176470589");
    expect(resposta.raiz).toBe("0x" + 123456789n.toString(16).padStart(64, "0"));
    expect(resposta.prova).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(validarResposta(resposta)).toEqual(resposta);

    const volta = respostaParaComprovante(resposta);
    expect(volta.publicos).toEqual(comprovante.publicos);
    expect(Array.from(volta.prova)).toEqual(Array.from(comprovante.prova));
  });

  it("vai e volta pelo link, com provas de conteúdos diferentes", () => {
    for (const semente of [1, 2, 3, 99]) {
      const resposta = montarResposta({ ...comprovanteFalso(), prova: provaFalsa(TAMANHO_PROVA, semente) }, 12);
      const texto = codificarResposta(resposta);
      expect(texto).toMatch(SEGURO_PARA_FRAGMENTO);
      expect(texto).toMatch(/[0-9]$/);
      expect(decodificarResposta(texto)).toEqual(resposta);
    }
  });

  it("montarResposta só aceita a prova do tamanho do circuito (14.656 bytes)", () => {
    for (const tamanho of [1, 32, 1000, TAMANHO_PROVA - 1, TAMANHO_PROVA + 1, TAMANHO_PROVA + 32]) {
      expect(codigoDe(() => montarResposta(comprovanteFalso(tamanho), 1))).toBe("TIPO_ERRADO");
    }
  });

  it("a prova de 14.656 bytes aparece em base64url uma vez só", () => {
    const resposta = montarResposta(comprovanteFalso(14_656), 1);
    const texto = codificarResposta(resposta);
    const base64DaProva = Math.ceil((14_656 * 4) / 3); // 19.542 caracteres, sem preenchimento
    expect(resposta.prova.length).toBe(base64DaProva);
    expect(texto.includes(resposta.prova)).toBe(true);
    console.log(`[medida] resposta codificada: ${texto.length} caracteres (prova: ${base64DaProva})`);
    // sobra só o cabeçalho e os campos públicos: menos de 200 caracteres além da prova
    expect(texto.length - base64DaProva).toBeLessThan(200);
  });

  it("recusa versão do circuito desconhecida, campo faltando e lixo no fim", () => {
    const texto = codificarResposta(montarResposta(comprovanteFalso(), 1));
    const partes = texto.split(".");
    // partes: versão do formato, versão do circuito, snapshotId, raiz, desafio, nullifier, prova, minimo
    const troca = (i: number, valor: string) => partes.map((p, j) => (j === i ? valor : p)).join(".");
    expect(codigoDe(() => decodificarResposta("r9" + texto.slice(2)))).toBe("VERSAO_DESCONHECIDA");
    expect(codigoDe(() => decodificarResposta(troca(1, "2")))).toBe("VERSAO_DESCONHECIDA");
    // faltando campo no fim: o texto foi cortado no caminho
    expect(codigoDe(() => decodificarResposta(partes.slice(0, 6).join(".")))).toBe("COMPROVANTE_INCOMPLETO");
    expect(codigoDe(() => decodificarResposta(texto + ".0"))).toBe("LIXO_NO_FIM");
    expect(codigoDe(() => decodificarResposta(troca(6, "")))).toBe("TIPO_ERRADO"); // prova vazia
    // o tamanho é conferido antes de decodificar: mais curta é incompleta, mais longa é ilegível
    expect(codigoDe(() => decodificarResposta(troca(6, "AAAAA")))).toBe("COMPROVANTE_INCOMPLETO");
    expect(codigoDe(() => decodificarResposta(troca(6, partes[6]!.slice(0, -2))))).toBe("COMPROVANTE_INCOMPLETO");
    expect(codigoDe(() => decodificarResposta(troca(6, partes[6]! + "AAAA")))).toBe("TIPO_ERRADO");
    // do tamanho certo, mas não canônico: o último caractere com bits sobrando
    const ultimo = partes[6]!.at(-1)!;
    const naoCanonico = partes[6]!.slice(0, -1) + (ultimo === "A" ? "B" : ultimo === "B" ? "C" : "B");
    expect(codigoDe(() => decodificarResposta(troca(6, naoCanonico)))).toBe("TIPO_ERRADO");
    expect(codigoDe(() => decodificarResposta(troca(6, "AA+/")))).toBe("TIPO_ERRADO"); // base64 comum, não url
    expect(codigoDe(() => decodificarResposta(troca(6, "AA==")))).toBe("TIPO_ERRADO"); // preenchimento
    expect(codigoDe(() => decodificarResposta(troca(3, "_".repeat(42) + "8")))).toBe("FORA_DO_CAMPO");
    expect(codigoDe(() => decodificarResposta(troca(7, "-1")))).toBe("TIPO_ERRADO");
  });

  it("respostaParaComprovante e validarResposta recusam objeto malformado", () => {
    const boa = montarResposta(comprovanteFalso(), 1);
    const ruins: unknown[] = [
      null,
      undefined,
      "texto",
      42,
      [],
      {},
      { ...boa, versaoCircuito: "2" },
      { ...boa, versaoCircuito: 1 },
      { ...boa, snapshotId: "1" },
      { ...boa, snapshotId: 1.5 },
      { ...boa, raiz: "0x12" },
      { ...boa, raiz: "0x" + "f".repeat(64) },
      { ...boa, minimo: 1176470589 },
      { ...boa, minimo: "1e9" },
      { ...boa, nullifier: undefined },
      { ...boa, prova: "" },
      { ...boa, prova: "não é base64" },
      { ...boa, prova: 123 },
    ];
    for (const ruim of ruins) {
      expect(() => validarResposta(ruim)).toThrow(ErroDeFormato);
      expect(() => respostaParaComprovante(ruim as Resposta)).toThrow(ErroDeFormato);
      expect(() => codificarResposta(ruim as Resposta)).toThrow(ErroDeFormato);
    }
  });

  it("montarResposta recusa valor público fora do intervalo", () => {
    const c = comprovanteFalso();
    expect(() => montarResposta({ ...c, publicos: { ...c.publicos, raiz: MODULO_BN254 } }, 1)).toThrow(
      ErroDeFormato,
    );
    expect(() => montarResposta({ ...c, publicos: { ...c.publicos, minimo: 2n ** 64n } }, 1)).toThrow(
      ErroDeFormato,
    );
    expect(() => montarResposta(c, -1)).toThrow(ErroDeFormato);
    expect(() => montarResposta({ ...c, prova: new Uint8Array(0) }, 1)).toThrow(ErroDeFormato);
  });
});

describe("decodificar nunca lança erro não tratado", () => {
  // Qualquer texto: ou decodifica, ou lança ErroDeFormato. Nunca TypeError, RangeError ou SyntaxError.
  function tenta<T>(decodificar: (t: string) => T, codificar: (v: T) => string, texto: string): boolean {
    let valor: T;
    try {
      valor = decodificar(texto);
    } catch (e) {
      if (!(e instanceof ErroDeFormato)) {
        throw new Error(`erro não tratado para ${JSON.stringify(texto.slice(0, 80))}: ${String(e)}`);
      }
      return false;
    }
    // Se decodificou, a forma é canônica: codificar de novo dá o mesmo texto.
    expect(codificar(valor)).toBe(texto);
    return true;
  }

  const alfabetos = [
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.",
    "0123456789.",
    "pr12.-_A9",
    " \n\t%#?&=+/\\\"'<>{}[]ção€😀\u0000",
  ];

  it("textos aleatórios", () => {
    const prox = gerador(20261130);
    let aceitos = 0;
    for (let i = 0; i < 4000; i++) {
      const alfabeto = alfabetos[prox() % alfabetos.length]!;
      const tamanho = prox() % 200;
      let texto = prox() % 3 === 0 ? (prox() % 2 === 0 ? "p1." : "r1.") : "";
      for (let j = 0; j < tamanho; j++) texto += alfabeto[prox() % alfabeto.length];
      if (tenta(decodificarPedido, codificarPedido, texto)) aceitos++;
      if (tenta(decodificarResposta, codificarResposta, texto)) aceitos++;
    }
    expect(aceitos).toBe(0); // texto aleatório nunca vira pedido nem resposta
  });

  it("textos válidos truncados em todas as posições", async () => {
    const pedido = codificarPedido(
      await criarPedido({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, snapshotId: 1, valor: VALOR, aleatorio: 42n }),
    );
    const resposta = codificarResposta(montarResposta(comprovanteFalso(), 1));
    for (let i = 0; i < pedido.length; i++) tenta(decodificarPedido, codificarPedido, pedido.slice(0, i));
    for (let i = 0; i < resposta.length; i++) tenta(decodificarResposta, codificarResposta, resposta.slice(0, i));
    expect(tenta(decodificarPedido, codificarPedido, pedido)).toBe(true);
    expect(tenta(decodificarResposta, codificarResposta, resposta)).toBe(true);
    // um no lugar do outro
    expect(tenta(decodificarPedido, codificarPedido, resposta)).toBe(false);
    expect(tenta(decodificarResposta, codificarResposta, pedido)).toBe(false);
  });

  it("textos válidos com um caractere trocado, removido ou inserido", async () => {
    const pedido = codificarPedido(
      await criarPedido({ motivo: "EMPRESTIMO", valorBRL6: UM_MILHAO, snapshotId: 9, valor: VALOR, aleatorio: 77n }),
    );
    const resposta = codificarResposta(montarResposta(comprovanteFalso(), 3));
    const prox = gerador(5);
    const alfabeto = alfabetos[0]! + alfabetos[3]!;
    for (const [texto, decodificar, codificar] of [
      [pedido, decodificarPedido, codificarPedido],
      [resposta, decodificarResposta, codificarResposta],
    ] as const) {
      for (let i = 0; i < 3000; i++) {
        const pos = prox() % texto.length;
        const c = alfabeto[prox() % alfabeto.length]!;
        const modo = prox() % 3;
        const mutado =
          modo === 0
            ? texto.slice(0, pos) + c + texto.slice(pos + 1)
            : modo === 1
              ? texto.slice(0, pos) + texto.slice(pos + 1)
              : texto.slice(0, pos) + c + texto.slice(pos);
        tenta(decodificar as (t: string) => unknown, codificar as (v: unknown) => string, mutado);
      }
    }
  });
});
