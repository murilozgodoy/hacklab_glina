// O cartão do extrato dentro do chat (experimento, só com ?cartao=1): o que a rota anuncia, o que o
// HTML pode e não pode fazer, e a conversa do cartão com um hospedeiro de mentira.
// Isto NÃO prova que o cartão aparece num assistente de verdade: só o teste no aplicativo prova.
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { POST } from "../../app/api/mcp/route";
import { EXTENSAO_UI, MIME_DO_CARTAO, URI_DO_CARTAO } from "../../lib/assistente/cartao";
import { HTML_DO_CARTAO } from "../../lib/assistente/cartao-html";

async function chamar(corpo: unknown, consulta = ""): Promise<any> {
  const resposta = await POST(
    new Request(`https://site.exemplo/api/mcp${consulta}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify(corpo),
    }),
  );
  const texto = await resposta.text();
  const json = texto.startsWith("{") ? texto : (texto.split("\n").find((l) => l.startsWith("data: ")) ?? "data: null").slice(6);
  return JSON.parse(json);
}

const pedir = (method: string, params?: unknown) => ({ jsonrpc: "2.0", id: 1, method, ...(params ? { params } : {}) });
const inicio = pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "teste", version: "0" } });

describe("conector padrão (sem ?cartao=1): só texto, como antes", () => {
  it("nenhuma ferramenta anuncia interface, e o servidor não anuncia a extensão", async () => {
    const lista = await chamar(pedir("tools/list"));
    for (const t of lista.result.tools) expect(t._meta, t.name).toBeUndefined();
    expect((await chamar(inicio)).result.capabilities.extensions).toBeUndefined();
    const extrato = await chamar(pedir("tools/call", { name: "consultar_extrato", arguments: { conta: "Maria" } }));
    expect(extrato.result._meta).toBeUndefined();
  });

  it("não há recurso de cartão para ler", async () => {
    const leitura = await chamar(pedir("resources/read", { uri: URI_DO_CARTAO }));
    expect(leitura.error ?? leitura.result?.isError).toBeTruthy();
  });
});

describe("conector com ?cartao=1", () => {
  it("só o extrato anuncia o cartão; o texto e os blocos continuam vindo", async () => {
    const lista = await chamar(pedir("tools/list"), "?cartao=1");
    expect(lista.result.tools).toHaveLength(8);
    for (const t of lista.result.tools) {
      if (t.name === "consultar_extrato") {
        expect(t._meta.ui.resourceUri).toBe(URI_DO_CARTAO);
        expect(t._meta["ui/resourceUri"]).toBe(URI_DO_CARTAO);
      } else expect(t._meta, t.name).toBeUndefined();
    }
    const extrato = await chamar(pedir("tools/call", { name: "consultar_extrato", arguments: { conta: "Maria" } }), "?cartao=1");
    expect(extrato.result.content[0].text).toContain("Selo: Comprovado pela blockchain");
    expect(Array.isArray(extrato.result.structuredContent.blocos)).toBe(true);
    expect(extrato.result._meta.ui.resourceUri).toBe(URI_DO_CARTAO);
  });

  it("anuncia a extensão e entrega o HTML, sem liberar nenhum domínio de rede", async () => {
    expect((await chamar(inicio, "?cartao=1")).result.capabilities.extensions[EXTENSAO_UI].mimeTypes).toEqual([MIME_DO_CARTAO]);
    expect(URI_DO_CARTAO).toMatch(/^ui:\/\/extrato\/cartao-[0-9a-f]{12}\.html$/);
    const lista = await chamar(pedir("resources/list"), "?cartao=1");
    expect(lista.result.resources.map((r: { uri: string }) => r.uri)).toContain(URI_DO_CARTAO);
    // Endereço de agora e um endereço antigo, que o hospedeiro possa ter guardado: os dois respondem.
    for (const uri of [URI_DO_CARTAO, "ui://extrato/cartao-000000000000.html"]) {
      const item = (await chamar(pedir("resources/read", { uri }), "?cartao=1")).result.contents[0];
      expect(item.mimeType).toBe(MIME_DO_CARTAO);
      expect(item.text).toBe(HTML_DO_CARTAO);
      expect(item._meta.ui.csp).toEqual({ connectDomains: [], resourceDomains: [] });
    }
  });

  it("vale junto com o idioma", async () => {
    const lista = await chamar(pedir("tools/list"), "?idioma=en&cartao=1");
    const extrato = lista.result.tools.find((t: { name: string }) => t.name === "consultar_extrato");
    expect(extrato.title).toBe("Statement of an account");
    expect(extrato._meta.ui.resourceUri).toBe(URI_DO_CARTAO);
  });
});

describe("o HTML do cartão", () => {
  it("é um arquivo só, pequeno, sem chamada de rede e sem innerHTML", () => {
    expect(HTML_DO_CARTAO.length).toBeLessThan(20_000);
    for (const proibido of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "fetch(", "XMLHttpRequest", "WebSocket", "<script src", "<link ", "@import", "url(", "://"]) {
      expect(HTML_DO_CARTAO, proibido).not.toContain(proibido);
    }
    // Sem texto de tela dentro do HTML: tudo o que aparece vem do resultado da ferramenta (catálogos).
    expect(HTML_DO_CARTAO).not.toMatch(/Comprovado|Informado|Saldo|Movimenta/);
  });

  it("fala o protocolo do cartão: aperto de mão, resultado, altura, link e ping", () => {
    for (const mensagem of ["ui/initialize", "ui/notifications/initialized", "ui/notifications/tool-result", "ui/notifications/size-changed", "ui/open-link", "ui/resource-teardown", '"ping"']) {
      expect(HTML_DO_CARTAO, mensagem).toContain(mensagem);
    }
  });
});

// Um DOM mínimo e um hospedeiro de mentira, só para exercitar o script do cartão.
class El {
  children: El[] = [];
  attrs: Record<string, string> = {};
  listeners: Record<string, ((ev: unknown) => void)[]> = {};
  className = "";
  href = "";
  target = "";
  rel = "";
  lang = "";
  private texto = "";
  private props: Record<string, string> = {};
  style: Record<string, unknown> = { setProperty: (k: string, v: string) => (this.props[k] = v) };
  constructor(public tag: string) {}
  appendChild(c: El) {
    this.children.push(c);
    return c;
  }
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  addEventListener(tipo: string, f: (ev: unknown) => void) {
    (this.listeners[tipo] ??= []).push(f);
  }
  set textContent(v: string) {
    this.texto = String(v);
    this.children = [];
  }
  get textContent(): string {
    return this.texto + this.children.map((c) => c.textContent).join("");
  }
  getBoundingClientRect() {
    return { height: 100 };
  }
}
const todos = (e: El, f: (e: El) => boolean, acc: El[] = []): El[] => {
  if (f(e)) acc.push(e);
  e.children.forEach((c) => todos(c, f, acc));
  return acc;
};

async function rodarCartao(resultado: unknown) {
  const script = /<script>([\s\S]*?)<\/script>/.exec(HTML_DO_CARTAO)![1]!;
  const html = new El("html");
  const body = new El("body");
  const raiz = new El("main");
  body.appendChild(raiz);
  const enviadas: any[] = [];
  const ouvintes: ((ev: { data: unknown; source: unknown }) => void)[] = [];
  const entregar = (data: unknown, source: unknown = hospedeiro) => ouvintes.forEach((f) => f({ data, source }));
  const hospedeiro = {
    postMessage: (m: any) => {
      enviadas.push(m);
      setTimeout(() => {
        if (m.method === "ui/initialize") {
          entregar({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: "2026-01-26", hostInfo: { name: "falso", version: "0" }, hostCapabilities: { openLinks: {} }, hostContext: { theme: "dark" } } });
        } else if (m.method === "ui/notifications/initialized") {
          entregar({ jsonrpc: "2.0", method: "ui/notifications/tool-result", params: resultado });
          entregar({ jsonrpc: "2.0", id: 99, method: "ping" });
          // Mensagem de outra janela, tentando trocar o conteúdo: tem de ser ignorada.
          entregar({ jsonrpc: "2.0", method: "ui/notifications/tool-result", params: { structuredContent: { blocos: [{ id: "saldo", titulo: "x", itens: [{ texto: "INTRUSO" }] }] } } }, {});
        } else if (m.method === "ui/open-link") entregar({ jsonrpc: "2.0", id: m.id, result: {} });
      }, 0);
    },
  };
  const contexto = vm.createContext({
    window: { parent: hospedeiro, innerWidth: 390, addEventListener: (t: string, f: (ev: any) => void) => t === "message" && ouvintes.push(f) },
    document: { documentElement: html, body, getElementById: (id: string) => (id === "raiz" ? raiz : null), createElement: (t: string) => new El(t) },
    requestAnimationFrame: (f: () => void) => setTimeout(f, 0),
    ResizeObserver: class {
      observe() {}
    },
    URL,
    setTimeout,
    Promise,
    Number,
    String,
    Array,
    Math,
    Error,
  });
  vm.runInContext(script, contexto);
  await new Promise((r) => setTimeout(r, 60));
  return { raiz, enviadas, html };
}

describe("o cartão conversando com um hospedeiro de mentira", () => {
  it("cumpre a ordem do aperto de mão, desenha os blocos e avisa a altura", async () => {
    const extrato = (await chamar(pedir("tools/call", { name: "consultar_extrato", arguments: { conta: "Maria" } }), "?cartao=1")).result;
    const { raiz, enviadas, html } = await rodarCartao(extrato);
    const metodos = enviadas.map((m) => m.method ?? `resposta:${m.id}`);
    expect(metodos.indexOf("ui/initialize")).toBe(0);
    expect(metodos.indexOf("ui/notifications/initialized")).toBeGreaterThan(0);
    expect(metodos).toContain("ui/notifications/size-changed");
    expect(enviadas.find((m) => m.id === 99)).toEqual({ jsonrpc: "2.0", id: 99, result: {} });
    expect(html.attrs["data-theme"]).toBe("dark");

    const texto = raiz.textContent;
    expect(texto).toContain("1.500 cotas");
    expect(texto).toContain("Selo: Comprovado pela blockchain");
    expect(texto).toContain("se houve pagamento pelas cotas");
    expect(texto).not.toContain("INTRUSO");
    // O aviso de dados fictícios aparece; as duas linhas que são só para o assistente, não.
    expect(texto).toContain("dados fictícios");
    expect(texto).not.toContain("Repita como estão");
    // À vista: saldo e valor, com o número em destaque. Recolhidos atrás do título: conta, movimentações, limites e o resto.
    const secoes = raiz.children.filter((c) => c.tag === "section").map((c) => c.children[0]!.textContent);
    const recolhidos = raiz.children.filter((c) => c.tag === "details").map((c) => c.children[0]!.textContent);
    expect(secoes).toEqual(["Saldo", "Valor estimado"]);
    expect(recolhidos).toEqual(expect.arrayContaining(["Conta", "Movimentações", "O que o registro público confirma e o que ele não tem como confirmar"]));
    expect(todos(raiz, (e) => e.className === "principal").map((e) => e.textContent)[0]).toBe("1.500 cotas");
    // O selo do saldo e o do valor ficam à vista, na mesma linha do número (dentro do resumo que abre os detalhes).
    const saldo = raiz.children.find((c) => c.tag === "section")!.children[1]!;
    expect(saldo.tag).toBe("details");
    expect(saldo.children[0]!.children[0]!.children.map((c) => c.className)).toEqual(["principal", "selo COMPROVADO"]);
    // Cada selo com a classe do seu código, e os links do registro presentes.
    expect(todos(raiz, (e) => e.className === "selo COMPROVADO").length).toBeGreaterThan(3);
    expect(todos(raiz, (e) => e.className === "selo INFORMADO").length).toBeGreaterThan(3);
    expect(todos(raiz, (e) => e.tag === "a" && e.href.startsWith("https://sepolia.etherscan.io/tx/")).length).toBeGreaterThan(3);
  });

  it("texto perigoso fica como texto, e link que não é https não vira link", async () => {
    const { raiz, enviadas } = await rodarCartao({
      content: [{ type: "text", text: "t" }],
      structuredContent: {
        blocos: [
          {
            id: "saldo",
            titulo: "Saldo",
            itens: [
              {
                texto: "<img src=x onerror=alert(1)>",
                selo: "QUALQUER",
                seloTexto: "Selo: x",
                links: [
                  { rotulo: "ruim", href: "javascript:alert(1)" },
                  { rotulo: "sem cadeado", href: "http://exemplo.test/" },
                  { rotulo: "bom", href: "https://exemplo.test/a" },
                ],
              },
            ],
          },
        ],
      },
    });
    expect(raiz.textContent).toContain("<img src=x onerror=alert(1)>");
    expect(todos(raiz, (e) => e.tag === "img")).toHaveLength(0);
    const links = todos(raiz, (e) => e.tag === "a");
    expect(links.map((a) => a.href)).toEqual(["https://exemplo.test/a"]);
    expect(todos(raiz, (e) => e.className.startsWith("selo"))[0]!.className).toBe("selo");
    // O clique pede ao hospedeiro para abrir o link, em vez de navegar por conta própria.
    let evitou = false;
    links[0]!.listeners["click"]![0]!({ preventDefault: () => (evitou = true) });
    expect(evitou).toBe(true);
    expect(enviadas.at(-1)).toMatchObject({ method: "ui/open-link", params: { url: "https://exemplo.test/a" } });
  });

  it("sem os blocos, mostra o texto da ferramenta em vez de ficar vazio", async () => {
    const { raiz } = await rodarCartao({ content: [{ type: "text", text: "só o texto" }] });
    expect(raiz.textContent).toBe("só o texto");
  });
});
