// A rota /api/mcp de ponta a ponta, com pedidos JSON-RPC como os de um assistente.
import { describe, expect, it } from "vitest";
import { POST, GET } from "../../app/api/mcp/route";

async function chamar(corpo: unknown, caminho = "/api/mcp"): Promise<{ resposta: Response; dados: any }> {
  const resposta = await POST(
    new Request(`https://site.exemplo${caminho}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify(corpo),
    }),
  );
  const texto = await resposta.text();
  // Para clientes da geração de 2025, a resposta vem como um evento ("data: {...}").
  const json = texto.startsWith("{") ? texto : (texto.split("\n").find((l) => l.startsWith("data: ")) ?? "data: null").slice(6);
  return { resposta, dados: JSON.parse(json) };
}

const lista = { jsonrpc: "2.0", id: 1, method: "tools/list" };
const chamada = (name: string, args: unknown) => ({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } });

describe("rota /api/mcp", () => {
  it("lista as ferramentas, todas só de leitura, com título e descrição", async () => {
    const { resposta, dados } = await chamar(lista);
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("no-store");
    const nomes = dados.result.tools.map((t: { name: string }) => t.name);
    expect(nomes).toEqual(
      expect.arrayContaining([
        "listar_contas_de_exemplo",
        "consultar_extrato",
        "ver_registro_original",
        "consultar_fundo",
        "explicar",
        "preparar_pedido_de_comprovacao",
        "ler_pedido_recebido",
        "foto_do_dia",
      ]),
    );
    expect(nomes).not.toContain("diagnostico");
    for (const t of dados.result.tools) {
      expect(t.annotations.readOnlyHint, t.name).toBe(true);
      expect(t.title, t.name).toBeTruthy();
      expect(t.description.length, t.name).toBeGreaterThan(40);
      expect(t.inputSchema.additionalProperties, t.name).toBe(false);
    }
  });

  it("a descrição vem no idioma pedido no endereço", async () => {
    const pt = (await chamar(lista)).dados.result.tools.find((t: { name: string }) => t.name === "consultar_extrato");
    const en = (await chamar(lista, "/api/mcp?idioma=en")).dados.result.tools.find((t: { name: string }) => t.name === "consultar_extrato");
    expect(pt.title).toBe("Extrato de uma conta");
    expect(en.title).toBe("Statement of an account");
  });

  it("as instruções do servidor chegam no começo da conversa", async () => {
    const { dados } = await chamar({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "teste", version: "0" } },
    });
    expect(dados.result.instructions).toContain("Use sempre as ferramentas.");
  });

  it("responde ao extrato com texto pronto e com os blocos", async () => {
    const { dados } = await chamar(chamada("consultar_extrato", { conta: "Maria" }));
    expect(dados.result.isError ?? false).toBe(false);
    const texto: string = dados.result.content[0].text;
    expect(texto).toContain("Selo: Comprovado pela blockchain");
    expect(texto).toContain("se houve pagamento pelas cotas");
    expect(Array.isArray(dados.result.structuredContent.blocos)).toBe(true);
  });

  it("recusa argumento desconhecido sem repetir o valor", async () => {
    const { dados } = await chamar(chamada("consultar_extrato", { conta: "Maria", segredo: "valor-que-nao-pode-voltar" }));
    expect(dados.result.isError).toBe(true);
    expect(JSON.stringify(dados)).not.toContain("valor-que-nao-pode-voltar");
  });

  it("pergunta que a ferramenta não consegue responder volta marcada como erro", async () => {
    const { dados } = await chamar(chamada("consultar_extrato", { conta: "ninguém" }));
    expect(dados.result.isError).toBe(true);
    expect(dados.result.content[0].text).toContain("As contas de exemplo são");
  });

  it("GET não é atendido e também não fica em cache", async () => {
    const resposta = await GET(new Request("https://site.exemplo/api/mcp"));
    expect(resposta.status).toBe(405);
    expect(resposta.headers.get("cache-control")).toBe("no-store");
  });
});
