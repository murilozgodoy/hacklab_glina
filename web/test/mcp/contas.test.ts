// De um nome ou endereço para a carteira. Segredo nunca passa.
import { describe, expect, it } from "vitest";
import { fonteDeDesenvolvimento } from "../../app/[locale]/cota/dados";
import { resolverConta } from "../../lib/assistente/contas";

const exemplos = fonteDeDesenvolvimento.exemplos;
const maria = exemplos.find((e) => e.chave === "aportes")!.carteira;
const joao = exemplos.find((e) => e.chave === "bloqueio")!.carteira;

describe("resolver a conta", () => {
  it("acha a conta de exemplo pelo nome, nos três idiomas, com e sem acento", () => {
    for (const texto of ["Maria", "maria", "MARIA", "María", "a conta da Maria", "Maria's account", "la cuenta de María"]) {
      expect(resolverConta(texto, exemplos), texto).toEqual({ tipo: "OK", carteira: maria, exemplo: "aportes" });
    }
    for (const texto of ["João", "Joao", "joao"]) {
      expect(resolverConta(texto, exemplos), texto).toEqual({ tipo: "OK", carteira: joao, exemplo: "bloqueio" });
    }
  });

  it("acha pelo rótulo do arquivo de exemplos", () => {
    expect(resolverConta("aportes", exemplos)).toEqual({ tipo: "OK", carteira: maria, exemplo: "aportes" });
    expect(resolverConta("sem-movimentacao", exemplos)).toMatchObject({ tipo: "OK", exemplo: "sem-movimentacao" });
  });

  it("endereço passa adiante como veio (a conferência do endereço é da consulta), e reconhece o exemplo", () => {
    expect(resolverConta(maria.toUpperCase().replace("0X", "0x"), exemplos)).toMatchObject({ tipo: "OK", exemplo: "aportes" });
    expect(resolverConta("0x1234", exemplos)).toEqual({ tipo: "OK", carteira: "0x1234", exemplo: null });
  });

  it("recusa o que parece segredo: 64 algarismos hexadecimais, com ou sem 0x, sozinho ou no meio do texto", () => {
    const segredo = "ab".repeat(32);
    for (const texto of [`0x${segredo}`, segredo, `meu segredo é 0x${segredo}`, `${segredo} Maria`]) {
      expect(resolverConta(texto, exemplos), texto).toEqual({ tipo: "PARECE_SEGREDO" });
    }
  });

  it("vazio, nome desconhecido e dois nomes de uma vez não viram conta nenhuma", () => {
    expect(resolverConta("   ", exemplos)).toEqual({ tipo: "VAZIA" });
    expect(resolverConta("Fulano", exemplos)).toEqual({ tipo: "NAO_ENCONTRADA" });
    expect(resolverConta("Maria e João", exemplos)).toEqual({ tipo: "NAO_ENCONTRADA" });
  });
});
