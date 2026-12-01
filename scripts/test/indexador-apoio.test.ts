// Partes do indexador que dá para testar sem rede (scripts/indexador-apoio.ts): a frase de até onde a
// leitura foi e o leitor da lista de carteiras cadastradas que o setup grava.
import { describe, expect, it } from "vitest";
import { cadastradasDoArquivo, comoParou } from "../indexador-apoio";

const A = "0x065e1f7157b68c2bc290967ca11d0684c26d4157";
const B = "0x1633752EB840882ad5751000746bb64a7c26c2D4";

describe("até onde o indexador leu", () => {
  it("bloco final informado pela rede", () => {
    const frase = comoParou({ ateBloco: 915, blocoAtual: 1000, blocoSeguro: 915, origemDoBlocoSeguro: "FINALIZADO" }, "finalizado");
    expect(frase).toContain("parou no bloco final da rede, 915, informado pelo RPC");
    expect(frase).toContain("85 blocos atrás");
    expect(frase).not.toContain("ATENÇÃO");
  });

  it("margem fixa, porque o RPC não informou o bloco final: avisa", () => {
    const frase = comoParou({ ateBloco: 904, blocoAtual: 1000, blocoSeguro: 904, origemDoBlocoSeguro: "MARGEM" }, "finalizado");
    expect(frase).toMatch(/^ATENÇÃO: o RPC não informou o bloco final/);
    expect(frase).toContain("96 blocos atrás da ponta (bloco 904)");
  });

  it("com CONFIRMACOES, diz que passou do bloco final", () => {
    const frase = comoParou({ ateBloco: 1000, blocoAtual: 1000, blocoSeguro: 915, origemDoBlocoSeguro: "FINALIZADO" }, 0);
    expect(frase).toContain("0 confirmações");
    expect(frase).toContain("só serve em rede local");
  });
});

describe("lista de carteiras cadastradas (cadastradas.json do setup)", () => {
  const doSetup = (cadastradas: unknown, chainId: unknown = 11155111) => ({ aviso: "DADOS FICTÍCIOS", chainId, cadastradas });

  it("lê a lista do setup, em minúsculas, sem repetir, em ordem", () => {
    expect(cadastradasDoArquivo(doSetup([B, A, A.toUpperCase().replace("0X", "0x")]), 11155111)).toEqual([A, B.toLowerCase()]);
  });

  it("aceita também uma lista simples de endereços", () => {
    expect(cadastradasDoArquivo([A], 11155111)).toEqual([A]);
  });

  it("não junta endereço de outro lugar do arquivo: nome de campo e campos que não são a lista ficam de fora", () => {
    const arquivo = { ...doSetup([A]), [B]: "rótulo", dono: B, outras: [B] };
    expect(cadastradasDoArquivo(arquivo, 11155111)).toEqual([A]);
  });

  it("recusa arquivo de outra rede", () => {
    expect(() => cadastradasDoArquivo(doSetup([A], 31337), 11155111)).toThrow(/rede 31337.*11155111/);
  });

  it("recusa item que não é endereço, dizendo qual", () => {
    expect(() => cadastradasDoArquivo(doSetup([A, "0x123"]), 11155111)).toThrow(/item 2.*não é um endereço/);
    expect(() => cadastradasDoArquivo(doSetup([A, 7]), 11155111)).toThrow(/item 2/);
  });

  it("recusa formato desconhecido, em vez de achar uma lista vazia", () => {
    expect(() => cadastradasDoArquivo({ carteiras: [A] }, 11155111)).toThrow(/formato/);
    expect(() => cadastradasDoArquivo("0x", 11155111)).toThrow(/formato/);
    expect(() => cadastradasDoArquivo(doSetup("nada"), 11155111)).toThrow(/formato/);
  });
});
