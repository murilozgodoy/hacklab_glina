// Cliente do conector, para a página "Pergunte ao seu assistente": faz a mesma chamada que um
// assistente faria à rota /api/mcp e devolve o que ele receberia (o texto e os blocos).
// Roda no navegador: só importa tipos. Falha de rede ou resposta ilegível vira erro com código;
// nunca vira resposta vazia (erro nunca vira zero).
import type { Bloco, Idioma, Item, Link } from "./tipos";

/** REDE: o pedido não chegou ou a resposta não voltou inteira. RESPOSTA: voltou, mas não dá para ler. */
export type CodigoDoErro = "REDE" | "RESPOSTA";

export class ErroDoCliente extends Error {
  readonly codigo: CodigoDoErro;
  constructor(codigo: CodigoDoErro) {
    // A mensagem é só o código: nenhum argumento da chamada é repetido aqui.
    super(codigo);
    this.name = "ErroDoCliente";
    this.codigo = codigo;
  }
}

export type RespostaDaFerramenta = {
  /** O texto que o assistente lê. */
  texto: string;
  /** As mesmas frases em blocos: texto, selo, links e subitens. */
  blocos: Bloco[];
  /** A ferramenta respondeu que não conseguiu responder à pergunta. Não é falha da chamada. */
  erro: boolean;
};

/** Caminho do conector no idioma: em português, sem nada; nos outros, com ?idioma=. */
export function caminhoDoConector(idioma: Idioma): string {
  return idioma === "pt" ? "/api/mcp" : `/api/mcp?idioma=${idioma}`;
}

/**
 * O endereço que a página manda colar no assistente: o mesmo conector, com o cartão do extrato
 * dentro da conversa (?cartao=1, ADR 0027; decisão do Gabriel, 02/12). O endereço sem cartão
 * aparece logo abaixo, como reserva.
 */
export function caminhoParaColar(idioma: Idioma): string {
  return `${caminhoDoConector(idioma)}${idioma === "pt" ? "?" : "&"}cartao=1`;
}

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const opcional = (x: unknown, tipo: "string" | "boolean") => x === undefined || typeof x === tipo;

// Os links viram <a href> na tela: só endereços http(s), nunca javascript: ou outro esquema.
const ehLink = (x: unknown): x is Link => objeto(x) && typeof x["rotulo"] === "string" && typeof x["href"] === "string" && /^https?:\/\//i.test(x["href"]);

function ehItem(x: unknown): x is Item {
  return (
    objeto(x) &&
    typeof x["texto"] === "string" &&
    opcional(x["selo"], "string") &&
    opcional(x["seloTexto"], "string") &&
    opcional(x["bruto"], "boolean") &&
    (x["links"] === undefined || (Array.isArray(x["links"]) && x["links"].every(ehLink))) &&
    (x["sub"] === undefined || (Array.isArray(x["sub"]) && x["sub"].every(ehItem)))
  );
}

function ehBloco(x: unknown): x is Bloco {
  return objeto(x) && typeof x["id"] === "string" && opcional(x["titulo"], "string") && Array.isArray(x["itens"]) && x["itens"].every(ehItem);
}

/** A resposta vem como JSON puro ou como evento ("data: {...}"). Devolve o JSON, ou null se não achar. */
function lerMensagem(corpo: string): unknown {
  const tentar = (texto: string): unknown => {
    try {
      return JSON.parse(texto);
    } catch {
      return null;
    }
  };
  if (corpo.trimStart().startsWith("{")) return tentar(corpo);
  const eventos = corpo
    .split(/\r?\n/)
    .filter((linha) => linha.startsWith("data:"))
    .map((linha) => tentar(linha.slice(5)))
    .filter(objeto);
  // Se vier mais de um evento, a resposta da chamada é o que traz `result` ou `error`.
  return eventos.find((e) => "result" in e || "error" in e) ?? null;
}

/**
 * Chama uma ferramenta do conector, no idioma da página.
 * Lança `ErroDoCliente` ("REDE" ou "RESPOSTA") quando não há o que mostrar.
 */
export async function chamarFerramenta(
  nome: string,
  argumentos: Record<string, unknown>,
  idioma: Idioma,
  opcoes: { fetch?: typeof fetch; base?: string } = {},
): Promise<RespostaDaFerramenta> {
  const buscar = opcoes.fetch ?? fetch;
  let resposta: Response;
  let corpo: string;
  try {
    resposta = await buscar(`${opcoes.base ?? ""}${caminhoDoConector(idioma)}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: nome, arguments: argumentos } }),
    });
    corpo = await resposta.text();
  } catch {
    throw new ErroDoCliente("REDE");
  }
  if (!resposta.ok) throw new ErroDoCliente("RESPOSTA");

  const mensagem = lerMensagem(corpo);
  const resultado = objeto(mensagem) ? mensagem["result"] : undefined;
  if (!objeto(resultado)) throw new ErroDoCliente("RESPOSTA");

  const conteudo: unknown[] = Array.isArray(resultado["content"]) ? resultado["content"] : [];
  const texto = conteudo
    .filter(objeto)
    .filter((parte) => parte["type"] === "text" && typeof parte["text"] === "string")
    .map((parte) => parte["text"] as string)
    .join("\n");
  const erro = resultado["isError"] === true;
  const estrutura = resultado["structuredContent"];
  const blocos: unknown = objeto(estrutura) ? estrutura["blocos"] : undefined;

  if (blocos === undefined) {
    // Recusa sem blocos (por exemplo, argumento fora do formato): vale o texto. Resposta boa sem blocos não existe.
    if (!erro || texto.trim() === "") throw new ErroDoCliente("RESPOSTA");
    return { texto, blocos: [], erro };
  }
  if (!Array.isArray(blocos) || !blocos.every(ehBloco)) throw new ErroDoCliente("RESPOSTA");
  if (texto.trim() === "" && blocos.length === 0) throw new ErroDoCliente("RESPOSTA");
  return { texto, blocos, erro };
}
