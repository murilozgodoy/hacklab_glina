// Memória de quem verifica, guardada no próprio navegador (ADR 0012: sem servidor).
// Guarda os pedidos feitos e os comprovantes já vistos. O armazenamento aqui é de mentira.
import { describe, expect, it } from "vitest";
import { conferirResposta, fontesDeDados } from "../src/conferencia";
import { criarPedido, TAMANHO_PROVA_BASE64 } from "../src/pedido";
import { CHAVE_PEDIDOS, CHAVE_VISTOS, MAX_PEDIDOS_GUARDADOS, criarRegistroLocal, type Armazenamento } from "../src/registro-local";
import type { Pedido, Resposta, ValorPublicado } from "../src/tipos";

const VALOR: ValorPublicado = { versao: 1, dataISO: "2026-11-30", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false };
const D1 = `0x${"01".repeat(32)}`;
const N1 = `0x${"0a".repeat(32)}`;
const N2 = `0x${"0b".repeat(32)}`;

function armazenamento(inicial: Record<string, string> = {}): Armazenamento & { dados: Record<string, string> } {
  const dados = { ...inicial };
  return { dados, getItem: (chave) => dados[chave] ?? null, setItem: (chave, valor) => void (dados[chave] = valor) };
}
const quebrado: Armazenamento = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
};
const pedido = (reais: bigint, aleatorio: bigint): Promise<Pedido> =>
  criarPedido({ motivo: "ALUGUEL", valorBRL6: reais * 1_000_000n, snapshotId: 1, valor: VALOR, aleatorio });

describe("criarRegistroLocal: comprovantes já vistos", () => {
  it("lembra por pedido, e a lembrança sobrevive a recarregar a página", () => {
    const a = armazenamento();
    const registro = criarRegistroLocal(a);
    expect(registro.jaVisto(D1, N1)).toBe(false);
    registro.registrar(D1, N1);
    registro.registrar(D1, N1); // de novo não duplica
    expect(registro.jaVisto(D1, N1)).toBe(true);
    expect(registro.jaVisto(D1, N2)).toBe(false);
    expect(registro.jaVisto(`0x${"02".repeat(32)}`, N1)).toBe(false); // outro pedido
    expect(criarRegistroLocal(a).jaVisto(D1, N1)).toBe(true); // "recarregou"
    expect(JSON.parse(a.dados[CHAVE_VISTOS]!)).toEqual([`${D1}:${N1}`]);
  });

  it("sem armazenamento, lança erro: a conferência avisa em vez de fingir que nunca viu", () => {
    for (const ruim of [quebrado, null, undefined]) {
      const registro = criarRegistroLocal(ruim);
      expect(() => registro.jaVisto(D1, N1)).toThrow();
      expect(() => registro.registrar(D1, N1)).toThrow();
    }
  });

  it("conteúdo estragado no navegador é tratado como vazio, não derruba a tela", () => {
    for (const lixo of ["{", "42", '{"a":1}', '["x", 3, null]']) {
      const registro = criarRegistroLocal(armazenamento({ [CHAVE_VISTOS]: lixo, [CHAVE_PEDIDOS]: lixo }));
      expect(registro.jaVisto(D1, N1)).toBe(false);
      expect(registro.pedidos()).toEqual([]);
      registro.registrar(D1, N1);
      expect(registro.jaVisto(D1, N1)).toBe(true);
    }
  });
});

describe("criarRegistroLocal: pedidos feitos", () => {
  it("guarda o pedido e o acha pelo código, com maiúsculas ou minúsculas", async () => {
    const a = armazenamento();
    const registro = criarRegistroLocal(a);
    const p = await pedido(60_000n, 7n);
    expect(registro.guardarPedido(p)).toBe(true);
    expect(registro.pedidoDoDesafio(p.desafio)).toEqual(p);
    expect(registro.pedidoDoDesafio(p.desafio.toUpperCase().replace("0X", "0x"))).toEqual(p);
    expect(registro.pedidoDoDesafio(D1)).toBeNull();
    expect(criarRegistroLocal(a).pedidoDoDesafio(p.desafio)).toEqual(p);
  });

  it("lista do mais novo para o mais antigo, sem repetir, e guarda só os últimos", async () => {
    const registro = criarRegistroLocal(armazenamento());
    const primeiro = await pedido(60_000n, 1n);
    const segundo = await pedido(1_000_000n, 2n);
    registro.guardarPedido(primeiro);
    registro.guardarPedido(segundo);
    registro.guardarPedido(primeiro); // de novo: vai para a frente, sem duplicar
    expect(registro.pedidos()).toEqual([primeiro, segundo]);

    for (let i = 0; i < MAX_PEDIDOS_GUARDADOS + 3; i++) registro.guardarPedido(await pedido(60_000n, BigInt(100 + i)));
    expect(registro.pedidos()).toHaveLength(MAX_PEDIDOS_GUARDADOS);
    expect(registro.pedidoDoDesafio(primeiro.desafio)).toBeNull(); // os mais antigos saíram
  });

  it("pedido adulterado no navegador não é devolvido", async () => {
    const p = await pedido(60_000n, 7n);
    const adulterado = { ...p, minimo: "1" }; // formato válido, mas o guardado foi mexido
    const semCampo = { motivo: "ALUGUEL" };
    const registro = criarRegistroLocal(armazenamento({ [CHAVE_PEDIDOS]: JSON.stringify([semCampo, adulterado, p]) }));
    // o malformado some; o de formato válido volta, e quem decide se ele é honesto é a conferência (PEDIDO_ADULTERADO)
    expect(registro.pedidos()).toEqual([adulterado, p]);
  });

  it("sem armazenamento: guardar devolve false e a busca devolve nada, sem lançar erro", async () => {
    const registro = criarRegistroLocal(quebrado);
    expect(registro.guardarPedido(await pedido(60_000n, 7n))).toBe(false);
    expect(registro.pedidoDoDesafio(D1)).toBeNull();
    expect(registro.pedidos()).toEqual([]);
  });
});

describe("criarRegistroLocal com a conferência de verdade", () => {
  it("sem armazenamento, a conferência devolve o aviso REGISTRO_INDISPONIVEL", async () => {
    const p = await pedido(60_000n, 7n);
    const resposta: Resposta = {
      versaoCircuito: "1",
      snapshotId: 1,
      raiz: D1,
      minimo: p.minimo,
      desafio: p.desafio,
      nullifier: N1,
      prova: "A".repeat(TAMANHO_PROVA_BASE64), // do tamanho da prova do circuito; o motor de teste aceita
    };
    const resultado = await conferirResposta({
      pedido: p,
      resposta,
      motor: { verificarComprovante: async () => true },
      fontes: fontesDeDados({ raizes: { "1": D1 }, valores: { "1": [VALOR] } }),
      nullifiers: criarRegistroLocal(quebrado),
    });
    expect(resultado.avisos).toContain("REGISTRO_INDISPONIVEL");
  });
});
