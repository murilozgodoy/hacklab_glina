// O cliente que a página "Pergunte ao seu assistente" usa para chamar o conector.
// Aqui ele fala com o POST de verdade da rota: o `fetch` de teste entrega o pedido direto a ela.
import { describe, expect, it } from "vitest";
import { POST } from "../../app/api/mcp/route";
import { tradutorDe } from "../../lib/assistente/catalogo";
import { caminhoDoConector, chamarFerramenta, ErroDoCliente } from "../../lib/assistente/cliente";

const BASE = "https://site.exemplo";

/** Guarda os pedidos feitos e entrega cada um ao POST da rota. */
function pelaRota() {
  const pedidos: { url: string; metodo: string; cabecalhos: Headers; corpo: any }[] = [];
  const buscar = (async (entrada: RequestInfo | URL, opcoes?: RequestInit) => {
    const pedido = new Request(String(entrada), opcoes);
    pedidos.push({ url: pedido.url, metodo: pedido.method, cabecalhos: pedido.headers, corpo: JSON.parse(String(opcoes?.body)) });
    return POST(pedido);
  }) as typeof fetch;
  return { buscar, pedidos };
}

/** Um `fetch` que devolve sempre a mesma resposta, para os casos de falha. */
const respondendo = (corpo: string, inicio: ResponseInit = {}) => (async () => new Response(corpo, inicio)) as unknown as typeof fetch;

const resultado = (extra: object) => JSON.stringify({ jsonrpc: "2.0", id: 1, result: extra });
const BLOCOS = [{ id: "saldo", titulo: "Saldo", itens: [{ texto: "1.500 cotas", selo: "COMPROVADO", seloTexto: "Selo: Comprovado pela blockchain" }] }];

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroDoCliente);
    return (erro as ErroDoCliente).codigo;
  }
  throw new Error("era para falhar e não falhou");
}

describe("endereço do conector", () => {
  it("português não leva idioma; inglês e espanhol levam", () => {
    expect(caminhoDoConector("pt")).toBe("/api/mcp");
    expect(caminhoDoConector("en")).toBe("/api/mcp?idioma=en");
    expect(caminhoDoConector("es")).toBe("/api/mcp?idioma=es");
  });
});

describe("chamarFerramenta, falando com a rota de verdade", () => {
  it("faz o pedido como um assistente faria e devolve o texto e os blocos", async () => {
    const { buscar, pedidos } = pelaRota();
    const r = await chamarFerramenta("consultar_extrato", { conta: "Maria" }, "pt", { fetch: buscar, base: BASE });

    expect(pedidos).toHaveLength(1);
    const pedido = pedidos[0]!;
    expect(pedido.url).toBe(`${BASE}/api/mcp`);
    expect(pedido.metodo).toBe("POST");
    expect(pedido.cabecalhos.get("content-type")).toBe("application/json");
    expect(pedido.cabecalhos.get("accept")).toBe("application/json, text/event-stream");
    expect(pedido.corpo).toMatchObject({ jsonrpc: "2.0", method: "tools/call", params: { name: "consultar_extrato", arguments: { conta: "Maria" } } });

    expect(r.erro).toBe(false);
    expect(r.texto).toContain("Selo: Comprovado pela blockchain");
    expect(r.texto).toContain("https://sepolia.etherscan.io/tx/0x");
    expect(r.blocos.map((b) => b.id)).toEqual(expect.arrayContaining(["saldo", "movimentacoes", "limites"]));
    const comSelo = r.blocos.flatMap((b) => b.itens).filter((i) => i.selo !== undefined);
    expect(comSelo.length).toBeGreaterThan(0);
  });

  it("o idioma da página vai no endereço e a resposta vem nesse idioma", async () => {
    const { buscar, pedidos } = pelaRota();
    const en = await chamarFerramenta("explicar", { tema: "privacidade" }, "en", { fetch: buscar, base: BASE });
    const pt = await chamarFerramenta("explicar", { tema: "privacidade" }, "pt", { fetch: buscar, base: BASE });
    expect(pedidos[0]!.url).toBe(`${BASE}/api/mcp?idioma=en`);
    expect(en.erro).toBe(false);
    expect(pt.blocos[0]!.titulo).toBe("O que passa por onde");
    expect(en.blocos[0]!.titulo).toBe(tradutorDe("en")("assistente.explicar.privacidade.titulo"));
    expect(en.blocos[0]!.titulo).not.toBe(pt.blocos[0]!.titulo);
  });

  it("sem `base`, chama o endereço do próprio site (é assim no navegador)", async () => {
    const vistos: string[] = [];
    const buscar = (async (entrada: RequestInfo | URL) => {
      vistos.push(String(entrada));
      return new Response(resultado({ content: [{ type: "text", text: "- ok" }], structuredContent: { blocos: BLOCOS } }));
    }) as typeof fetch;
    await chamarFerramenta("consultar_fundo", { parte: "papeis" }, "es", { fetch: buscar });
    expect(vistos).toEqual(["/api/mcp?idioma=es"]);
  });

  it("pergunta que a ferramenta não consegue responder volta com erro: true, e não como falha", async () => {
    const { buscar } = pelaRota();
    const r = await chamarFerramenta("consultar_extrato", { conta: "ninguém" }, "pt", { fetch: buscar, base: BASE });
    expect(r.erro).toBe(true);
    expect(r.texto).toContain("As contas de exemplo são");
    expect(r.blocos.length).toBeGreaterThan(0);
  });

  it("argumento fora do formato volta com erro: true e com o texto da recusa", async () => {
    const { buscar } = pelaRota();
    const r = await chamarFerramenta("consultar_extrato", { conta: "Maria", segredo: "nao-pode-voltar" }, "pt", { fetch: buscar, base: BASE });
    expect(r.erro).toBe(true);
    expect(r.texto.trim()).not.toBe("");
    expect(JSON.stringify(r)).not.toContain("nao-pode-voltar");
  });
});

describe("chamarFerramenta: os dois formatos de resposta", () => {
  const corpo = resultado({ content: [{ type: "text", text: "- 1.500 cotas" }], structuredContent: { blocos: BLOCOS } });

  it("JSON puro", async () => {
    const r = await chamarFerramenta("x", {}, "pt", { fetch: respondendo(corpo, { headers: { "content-type": "application/json" } }) });
    expect(r).toEqual({ texto: "- 1.500 cotas", blocos: BLOCOS, erro: false });
  });

  it("evento (`data: {...}`), com ou sem espaço depois dos dois-pontos e com outras linhas em volta", async () => {
    for (const evento of [`event: message\ndata: ${corpo}\n\n`, `: aviso\r\nid: 7\r\ndata:${corpo}\r\n\r\n`]) {
      const r = await chamarFerramenta("x", {}, "pt", { fetch: respondendo(evento, { headers: { "content-type": "text/event-stream" } }) });
      expect(r).toEqual({ texto: "- 1.500 cotas", blocos: BLOCOS, erro: false });
    }
  });

  it("isError vira erro: true", async () => {
    const r = await chamarFerramenta("x", {}, "pt", {
      fetch: respondendo(resultado({ content: [{ type: "text", text: "- não foi possível" }], structuredContent: { blocos: BLOCOS }, isError: true })),
    });
    expect(r.erro).toBe(true);
  });
});

describe("chamarFerramenta: falhas nunca viram resposta vazia", () => {
  it("falha de rede lança o código REDE", async () => {
    const semRede = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await codigoDoErro(chamarFerramenta("consultar_extrato", { conta: "Maria" }, "pt", { fetch: semRede }))).toBe("REDE");
  });

  it("resposta que não chega inteira lança o código REDE", async () => {
    const cortada = (async () => ({ ok: true, status: 200, text: async () => Promise.reject(new TypeError("terminated")) })) as unknown as typeof fetch;
    expect(await codigoDoErro(chamarFerramenta("x", {}, "pt", { fetch: cortada }))).toBe("REDE");
  });

  const ILEGIVEIS: [string, string, ResponseInit?][] = [
    ["corpo vazio", ""],
    ["texto que não é JSON", "<html>erro</html>"],
    ["evento sem dados", "event: message\n\n"],
    ["evento com dados que não são JSON", "data: {cortado"],
    ["JSON que não é do protocolo", JSON.stringify({ ok: true })],
    ["erro do protocolo (por exemplo, ferramenta que não existe)", JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32602, message: "x" } })],
    ["resultado sem texto e sem blocos", resultado({})],
    ["resultado com texto vazio e sem blocos", resultado({ content: [{ type: "text", text: "  " }] })],
    ["resposta boa sem os blocos", resultado({ content: [{ type: "text", text: "- 1.500 cotas" }] })],
    ["blocos fora do formato", resultado({ content: [{ type: "text", text: "- a" }], structuredContent: { blocos: [{ id: "a", itens: [{ texto: 1 }] }] } })],
    ["subitem fora do formato", resultado({ content: [{ type: "text", text: "- a" }], structuredContent: { blocos: [{ id: "a", itens: [{ texto: "a", sub: [{}] }] }] } })],
    ["link que não é http nem https", resultado({ content: [{ type: "text", text: "- a" }], structuredContent: { blocos: [{ id: "a", itens: [{ texto: "a", links: [{ rotulo: "x", href: "javascript:alert(1)" }] }] }] } })],
    ["resposta do servidor com erro", "Internal Server Error", { status: 500 }],
    ["pedido recusado", JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "x" } }), { status: 406 }],
  ];
  for (const [nome, corpo, inicio] of ILEGIVEIS) {
    it(`${nome}: lança o código RESPOSTA`, async () => {
      expect(await codigoDoErro(chamarFerramenta("x", {}, "pt", { fetch: respondendo(corpo, inicio) }))).toBe("RESPOSTA");
    });
  }

  it("ferramenta que não existe, na rota de verdade, é falha com código (e não resposta vazia)", async () => {
    const { buscar } = pelaRota();
    const promessa = chamarFerramenta("nao_existe", {}, "pt", { fetch: buscar, base: BASE });
    // A rota pode recusar com erro do protocolo (RESPOSTA) ou com isError e um texto: nos dois casos, nada vazio.
    await promessa.then(
      (r) => {
        expect(r.erro).toBe(true);
        expect(r.texto.trim()).not.toBe("");
      },
      (erro) => expect((erro as ErroDoCliente).codigo).toBe("RESPOSTA"),
    );
  });

  it("a mensagem do erro não repete os argumentos", async () => {
    try {
      await chamarFerramenta("consultar_extrato", { conta: "valor-que-nao-pode-voltar" }, "pt", { fetch: respondendo("nada") });
      throw new Error("era para falhar");
    } catch (erro) {
      expect(String((erro as Error).message)).not.toContain("valor-que-nao-pode-voltar");
    }
  });
});

describe("endereço para colar no assistente", () => {
  it("o principal traz o cartão; o de reserva é o mesmo sem ele", async () => {
    const { caminhoDoConector, caminhoParaColar } = await import("../../lib/assistente/cliente");
    expect(caminhoParaColar("pt")).toBe("/api/mcp?cartao=1");
    expect(caminhoParaColar("en")).toBe("/api/mcp?idioma=en&cartao=1");
    expect(caminhoParaColar("es")).toBe("/api/mcp?idioma=es&cartao=1");
    expect(caminhoDoConector("en")).toBe("/api/mcp?idioma=en");
  });
});
