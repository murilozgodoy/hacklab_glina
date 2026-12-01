// Pedido de uso único e com validade (fluxo "pedido de comprovação"), guardado só no navegador de quem pediu.
import { describe, expect, it } from "vitest";
import { CHAVE_USO, criarRegistroLocal, situacaoDoPedido, type Armazenamento } from "../src/registro-local";

const D1 = `0x${"01".repeat(32)}`;
const D2 = `0x${"02".repeat(32)}`;
const N1 = `0x${"0a".repeat(32)}`;
const N2 = `0x${"0b".repeat(32)}`;

function armazenamento(): Armazenamento & { dados: Record<string, string> } {
  const dados: Record<string, string> = {};
  return { dados, getItem: (c) => dados[c] ?? null, setItem: (c, v) => void (dados[c] = v) };
}

describe("situacaoDoPedido", () => {
  it("livre dentro da validade e sem uso", () => {
    expect(situacaoDoPedido({ validoAte: 100, usadoCom: null, nullifier: N1, agoraS: 50 })).toBe("LIVRE");
  });
  it("vencido depois da validade", () => {
    expect(situacaoDoPedido({ validoAte: 100, usadoCom: null, nullifier: N1, agoraS: 101 })).toBe("VENCIDO");
  });
  it("já usado quando outro comprovante já foi aceito", () => {
    expect(situacaoDoPedido({ validoAte: 100, usadoCom: N1, nullifier: N2, agoraS: 50 })).toBe("JA_USADO");
  });
  it("o mesmo comprovante já aceito continua aceito, mesmo depois da validade", () => {
    expect(situacaoDoPedido({ validoAte: 100, usadoCom: N1, nullifier: N1.toUpperCase().replace("0X", "0x"), agoraS: 10_000 })).toBe("LIVRE");
  });
  it("pedido antigo, sem validade, não vence", () => {
    expect(situacaoDoPedido({ validoAte: null, usadoCom: null, nullifier: N1, agoraS: 10 ** 12 })).toBe("LIVRE");
  });
});

describe("criarRegistroLocal: validade e uso", () => {
  it("guarda a validade e o uso por pedido, e sobrevive a recarregar", () => {
    const a = armazenamento();
    const r = criarRegistroLocal(a);
    expect(r.validadeDe(D1)).toBeNull();
    expect(r.usoDe(D1)).toBeNull();
    r.guardarValidade(D1, 1000);
    expect(r.marcarUsado(D1, N1)).toBe(true);
    const de2 = criarRegistroLocal(a);
    expect(de2.validadeDe(D1)).toBe(1000);
    expect(de2.usoDe(D1.toUpperCase().replace("0X", "0x"))).toBe(N1);
    expect(de2.validadeDe(D2)).toBeNull();
  });
  it("o primeiro uso fica: marcar de novo com outro não troca", () => {
    const r = criarRegistroLocal(armazenamento());
    r.marcarUsado(D1, N1);
    expect(r.marcarUsado(D1, N2)).toBe(false);
    expect(r.usoDe(D1)).toBe(N1);
  });
  it("não guarda nada além de códigos e números (nem telefone, nem e-mail)", () => {
    const a = armazenamento();
    const r = criarRegistroLocal(a);
    r.guardarValidade(D1, 1000);
    r.marcarUsado(D1, N1);
    expect(JSON.parse(a.dados[CHAVE_USO]!)).toEqual({ [D1]: { validoAte: 1000, usadoCom: N1 } });
  });
  it("conteúdo estragado ou navegador sem armazenamento não derrubam a tela", () => {
    const a = armazenamento();
    a.dados[CHAVE_USO] = "{lixo";
    const r = criarRegistroLocal(a);
    expect(r.validadeDe(D1)).toBeNull();
    const sem = criarRegistroLocal(null);
    expect(sem.validadeDe(D1)).toBeNull();
    expect(sem.usoDe(D1)).toBeNull();
    expect(sem.marcarUsado(D1, N1)).toBe(false);
    expect(() => sem.guardarValidade(D1, 1)).not.toThrow();
  });
  it("ignora entradas malformadas", () => {
    const a = armazenamento();
    a.dados[CHAVE_USO] = JSON.stringify({ [D1]: { validoAte: "amanhã", usadoCom: 7 } });
    const r = criarRegistroLocal(a);
    expect(r.validadeDe(D1)).toBeNull();
    expect(r.usoDe(D1)).toBeNull();
  });
});
