// Quem pode mexer nas cotas: papéis ADMIN, EMISSOR e COMPLIANCE do CotaToken, reconstruídos
// pelos eventos RoleGranted e RoleRevoked do OpenZeppelin (ADR 0023).
import { describe, expect, it } from "vitest";
import { PAPEL, aplicarPapeis, nomeDoPapel, type EventoDePapel } from "../src/papeis";
import { ANA, JOAO, MARIA, embaralhar, tx } from "./apoio/fabrica";

function evento(n: number, bloco: number, tipo: EventoDePapel["tipo"], papel: string, conta: string): EventoDePapel {
  return { id: `${tx(n)}:0`, tipo, papel, conta, bloco, logIndex: 0, txHash: tx(n) };
}

describe("papéis do CotaToken", () => {
  it("os identificadores são os do contrato: ADMIN é zero, os outros são o keccak256 do nome", () => {
    expect(PAPEL.ADMIN).toBe(`0x${"00".repeat(32)}`);
    // Valores fixos, tirados de fora do código (`cast keccak EMISSOR` e `cast keccak COMPLIANCE`, do
    // Foundry), e não da mesma conta que o papeis.ts faz: um nome digitado errado lá não passa aqui.
    expect(PAPEL.EMISSOR).toBe("0x338fcb7ee1ed07890c54f584c0fbff4af8bdbca0b7122870b0b370283d88e064");
    expect(PAPEL.COMPLIANCE).toBe("0xa67a057d728d16e162a15912cbf6e8d4fcd69e5b7b0d1f849a0a10ca6e14741c");
    expect(nomeDoPapel(PAPEL.EMISSOR.toUpperCase().replace("0X", "0x"))).toBe("EMISSOR");
    expect(nomeDoPapel(`0x${"12".repeat(32)}`)).toBeNull();
  });

  it("quem recebeu o papel e não perdeu é quem pode", () => {
    const eventos = [
      evento(1, 10, "CONCEDIDO", PAPEL.ADMIN, MARIA),
      evento(2, 10, "CONCEDIDO", PAPEL.EMISSOR, MARIA),
      evento(3, 11, "CONCEDIDO", PAPEL.EMISSOR, JOAO),
      evento(4, 12, "CONCEDIDO", PAPEL.COMPLIANCE, ANA.toUpperCase().replace("0X", "0x")),
      evento(5, 13, "REVOGADO", PAPEL.EMISSOR, MARIA),
    ];
    const esperado = { ADMIN: [MARIA], EMISSOR: [JOAO], COMPLIANCE: [ANA] };
    expect(aplicarPapeis(undefined, eventos)).toEqual(esperado);
    expect(aplicarPapeis(undefined, embaralhar(eventos))).toEqual(esperado);
    expect(aplicarPapeis(undefined, [...eventos, ...eventos])).toEqual(esperado); // evento repetido não muda nada
  });

  it("continua de um estado anterior: os eventos novos entram por cima", () => {
    const antes = { ADMIN: [MARIA], EMISSOR: [JOAO, MARIA], COMPLIANCE: [] };
    const novos = [evento(6, 20, "REVOGADO", PAPEL.EMISSOR, JOAO), evento(7, 21, "CONCEDIDO", PAPEL.COMPLIANCE, ANA)];
    expect(aplicarPapeis(antes, novos)).toEqual({ ADMIN: [MARIA], EMISSOR: [MARIA], COMPLIANCE: [ANA] });
  });

  it("papel que não é um dos três é ignorado, e sem eventos ninguém pode", () => {
    expect(aplicarPapeis(undefined, [evento(1, 10, "CONCEDIDO", `0x${"12".repeat(32)}`, MARIA)])).toEqual({
      ADMIN: [],
      EMISSOR: [],
      COMPLIANCE: [],
    });
  });
});
