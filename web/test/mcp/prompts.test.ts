// Perguntas prontas do conector: aparecem na lista, no idioma do endereço, e devolvem só o texto
// do catálogo, sem argumento nenhum e sem as palavras técnicas que a tela principal evita.
import { describe, expect, it } from "vitest";
import { POST } from "../../app/api/mcp/route";
import { PROMPTS, descreverPrompts } from "../../lib/assistente/prompts";
import { IDIOMAS } from "../../lib/assistente/tipos";

const PROIBIDAS = /(^|[^\p{L}])(zero-knowledge|zk|merkle|prova|hash|nullifier|circuito|token|wallet|mcp|conector)([^\p{L}]|$)/iu;

async function chamar(corpo: unknown, consulta = ""): Promise<any> {
  const resposta = await POST(
    new Request(`https://site.exemplo/api/mcp${consulta}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify(corpo),
    }),
  );
  const texto = await resposta.text();
  return JSON.parse(texto.startsWith("{") ? texto : (texto.split("\n").find((l) => l.startsWith("data: ")) ?? "data: null").slice(6));
}

describe("perguntas prontas", () => {
  it("o servidor lista as cinco, com título e descrição, sem argumentos", async () => {
    const lista = (await chamar({ jsonrpc: "2.0", id: 1, method: "prompts/list" })).result.prompts;
    expect(lista.map((p: { name: string }) => p.name)).toEqual([...PROMPTS]);
    for (const p of lista) {
      expect(p.title, p.name).toBeTruthy();
      expect(p.description.length, p.name).toBeGreaterThan(20);
      expect(p.arguments ?? [], p.name).toEqual([]);
    }
  });

  it("cada uma devolve uma mensagem da pessoa, com o texto do catálogo, no idioma do endereço", async () => {
    for (const idioma of IDIOMAS) {
      const consulta = idioma === "pt" ? "" : `?idioma=${idioma}`;
      for (const p of descreverPrompts(idioma)) {
        const r = (await chamar({ jsonrpc: "2.0", id: 2, method: "prompts/get", params: { name: p.nome } }, consulta)).result;
        expect(r.messages, `${idioma} ${p.nome}`).toEqual([{ role: "user", content: { type: "text", text: p.texto } }]);
      }
    }
  });

  it("os textos existem nos três idiomas, são diferentes entre si e não têm palavra técnica", () => {
    const pt = descreverPrompts("pt");
    for (const idioma of IDIOMAS) {
      descreverPrompts(idioma).forEach((p, n) => {
        for (const texto of [p.titulo, p.descricao, p.texto]) expect(texto, `${idioma} ${p.nome}`).not.toMatch(PROIBIDAS);
        if (idioma !== "pt") expect(p.texto, `${idioma} ${p.nome}`).not.toBe(pt[n]!.texto);
      });
    }
  });

  it("a pergunta do pedido recebido pede para não repetir telefone nem e-mail", () => {
    for (const idioma of IDIOMAS) {
      const p = descreverPrompts(idioma).find((x) => x.nome === "recebi_um_pedido")!;
      expect(p.texto, idioma).toMatch(/telefone|phone|teléfono/);
      expect(p.texto, idioma).toMatch(/e-mail|correo/);
    }
  });

  it("também valem no endereço do cartão", async () => {
    const lista = (await chamar({ jsonrpc: "2.0", id: 1, method: "prompts/list" }, "?cartao=1")).result.prompts;
    expect(lista).toHaveLength(PROMPTS.length);
  });
});
