// reconstruirSaldos: o saldo sai só dos logs Transfer (o que o ERC-20 garante).
// Eventos falsos no formato da seção 6.2.
import { describe, expect, it } from "vitest";
import { compararComBalanceOf, reconstruirBloqueios, reconstruirSaldos } from "../src/saldos";
import type { Endereco, Evento } from "../src/tipos";
import {
  ANA,
  JOAO,
  MARIA,
  bloqueio,
  cotas,
  desbloqueio,
  embaralhar,
  emissao,
  logEmissao,
  logResgate,
  resgate,
  transferencia,
} from "./apoio/fabrica";

const u = (n: number) => BigInt(n) * 1_000_000n;

describe("reconstruirSaldos", () => {
  it("emissão: os dois logs da mesma transação contam uma vez só", () => {
    const eventos = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) });
    expect(eventos).toHaveLength(2);
    expect(reconstruirSaldos(eventos)).toEqual({ [MARIA]: u(100) });
  });

  it("transferência: sai de quem envia e entra em quem recebe", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) }),
      transferencia({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(30) }),
    ];
    expect(reconstruirSaldos(eventos)).toEqual({ [MARIA]: u(70), [JOAO]: u(30) });
  });

  it("resgate: os dois logs contam uma vez só", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) }),
      ...resgate({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, quantidade: cotas(40) }),
    ];
    expect(reconstruirSaldos(eventos)).toEqual({ [MARIA]: u(60) });
  });

  it("bloqueio e desbloqueio não mudam o saldo", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) }),
      bloqueio({ tx: 2, bloco: 11, logIndex: 0, carteira: MARIA, motivo: "revisão cadastral" }),
      desbloqueio({ tx: 3, bloco: 12, logIndex: 0, carteira: MARIA }),
    ];
    expect(reconstruirSaldos(eventos)).toEqual({ [MARIA]: u(100) });
  });

  it("zero é diferente de carteira sem eventos", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) }),
      transferencia({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(100) }),
    ];
    const saldos = reconstruirSaldos(eventos);
    expect(saldos[MARIA]).toBe(0n); // tem histórico e ficou zerada
    expect(saldos[ANA]).toBeUndefined(); // nunca apareceu
    expect(reconstruirSaldos([])).toEqual({});
  });

  it("carteira que só foi bloqueada aparece com saldo zero", () => {
    const eventos = [bloqueio({ tx: 1, bloco: 10, logIndex: 0, carteira: ANA })];
    expect(reconstruirSaldos(eventos)).toEqual({ [ANA]: 0n });
  });

  it("vários eventos no mesmo bloco: a ordem de entrada não muda o resultado", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) }),
      transferencia({ tx: 2, bloco: 10, logIndex: 2, de: MARIA, para: JOAO, quantidade: cotas(60) }),
      transferencia({ tx: 3, bloco: 10, logIndex: 3, de: JOAO, para: ANA, quantidade: cotas(10) }),
      ...resgate({ tx: 4, bloco: 10, logIndex: 4, de: MARIA, quantidade: cotas(5) }),
    ];
    const esperado = { [MARIA]: u(35), [JOAO]: u(50), [ANA]: u(10) };
    expect(reconstruirSaldos(eventos)).toEqual(esperado);
    expect(reconstruirSaldos(embaralhar(eventos))).toEqual(esperado);
  });

  it("evento duplicado não conta duas vezes", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) }),
      transferencia({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(30) }),
    ];
    expect(reconstruirSaldos([...eventos, ...eventos])).toEqual({ [MARIA]: u(70), [JOAO]: u(30) });
  });

  it("mesmo id com conteúdo diferente: o resultado não depende da ordem de entrada", () => {
    const base = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) });
    const com30 = transferencia({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(30) });
    const com31 = { ...com30, quantidade: cotas(31) };
    expect(reconstruirSaldos([...base, com30, com31])).toEqual(reconstruirSaldos([...base, com31, com30]));
  });

  it("maiúsculas e minúsculas no endereço são a mesma carteira", () => {
    const maiuscula = `0x${MARIA.slice(2).toUpperCase()}` as Endereco;
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: maiuscula, quantidade: cotas(100) }),
      transferencia({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, para: JOAO, quantidade: cotas(30) }),
    ];
    expect(reconstruirSaldos(eventos)).toEqual({ [MARIA]: u(70), [JOAO]: u(30) });
  });

  it("transferência para si mesma não muda o saldo", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) }),
      transferencia({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, para: MARIA, quantidade: cotas(30) }),
    ];
    expect(reconstruirSaldos(eventos)).toEqual({ [MARIA]: u(100) });
  });

  it("Transfer de valor zero é ignorado e não cria histórico para ninguém", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) }),
      transferencia({ tx: 2, bloco: 11, logIndex: 0, de: MARIA, para: ANA, quantidade: "0" }),
    ];
    expect(reconstruirSaldos(eventos)).toEqual({ [MARIA]: u(100) });
  });

  it("registro de emissão ou de resgate sem o Transfer vizinho não mexe no saldo", () => {
    const eventos = [
      ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100) }),
      logEmissao({ tx: 2, bloco: 11, logIndex: 0, para: MARIA, quantidade: cotas(50) }),
      logResgate({ tx: 3, bloco: 12, logIndex: 0, de: MARIA, quantidade: cotas(20) }),
    ];
    expect(reconstruirSaldos(eventos)).toEqual({ [MARIA]: u(100) });
  });

  it("quantidade fracionada continua exata (sem ponto flutuante)", () => {
    const eventos = emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: "1176470589" });
    expect(reconstruirSaldos(eventos)[MARIA]).toBe(1176470589n);
  });

  it("recusa quantidade que não é inteiro em texto", () => {
    for (const ruim of ["1.5", "1e6", "-1", "", "abc"]) {
      const eventos = [
        transferencia({ tx: 1, bloco: 10, logIndex: 0, de: MARIA, para: JOAO, quantidade: ruim }),
      ];
      expect(() => reconstruirSaldos(eventos), ruim).toThrow(/quantidade inválida/);
    }
    const comNumero = [
      { ...transferencia({ tx: 1, bloco: 10, logIndex: 0, de: MARIA, para: JOAO, quantidade: "1" }), quantidade: 1.5 },
    ] as unknown as Evento[];
    expect(() => reconstruirSaldos(comNumero)).toThrow(/quantidade inválida/);
  });
});

describe("reconstruirBloqueios", () => {
  it("vale o último bloqueio ou desbloqueio de cada carteira", () => {
    const eventos = [
      bloqueio({ tx: 1, bloco: 10, logIndex: 0, carteira: MARIA }),
      bloqueio({ tx: 2, bloco: 11, logIndex: 0, carteira: JOAO }),
      desbloqueio({ tx: 3, bloco: 12, logIndex: 0, carteira: MARIA }),
    ];
    expect(reconstruirBloqueios(embaralhar(eventos))).toEqual({ [MARIA]: false, [JOAO]: true });
  });
});

describe("compararComBalanceOf", () => {
  it("saldo igual é consistente; saldo diferente não é", () => {
    const resultado = compararComBalanceOf(
      { [MARIA]: u(100), [JOAO]: u(30) },
      { [MARIA]: u(100), [JOAO]: u(50) },
    );
    expect(resultado[MARIA]).toEqual({
      saldoOnChain: cotas(100),
      saldoReconstruido: cotas(100),
      consistente: true,
    });
    expect(resultado[JOAO]).toEqual({
      saldoOnChain: cotas(50),
      saldoReconstruido: cotas(30),
      consistente: false,
    });
  });

  it("erro de consulta não é zero: fica sem saldo on-chain e sem veredito", () => {
    const resultado = compararComBalanceOf({ [MARIA]: u(100) }, { [MARIA]: null });
    expect(resultado[MARIA]).toEqual({
      saldoOnChain: null,
      saldoReconstruido: cotas(100),
      consistente: null,
    });
  });

  it("carteira com saldo on-chain e sem nenhum evento aparece como divergente", () => {
    const resultado = compararComBalanceOf({}, { [ANA]: u(5) });
    expect(resultado[ANA]).toEqual({
      saldoOnChain: cotas(5),
      saldoReconstruido: "0",
      consistente: false,
    });
  });

  it("aceita endereço com maiúsculas", () => {
    const maiuscula = `0x${MARIA.slice(2).toUpperCase()}` as Endereco;
    const resultado = compararComBalanceOf({ [MARIA]: u(100) }, { [maiuscula]: u(100) });
    expect(Object.keys(resultado)).toEqual([MARIA]);
    expect(resultado[MARIA]?.consistente).toBe(true);
  });
});
