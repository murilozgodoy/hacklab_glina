// Liga o cartão do extrato ao servidor MCP (extensão "MCP Apps", especificação 2026-01-26).
// EXPERIMENTO (ADR 0027): só entra quando o endereço traz ?cartao=1. Motivo: há relatos de que, com
// um cartão ligado, o assistente deixa de repetir o resultado em texto; se o cartão não aparecer, a
// pessoa ficaria sem resposta. O conector padrão continua só com texto.
import { createHash } from "node:crypto";
import { ResourceTemplate, type McpServer } from "@modelcontextprotocol/server";
import { HTML_DO_CARTAO } from "./cartao-html";

export const MIME_DO_CARTAO = "text/html;profile=mcp-app";
export const EXTENSAO_UI = "io.modelcontextprotocol/ui";

/** O endereço muda quando o HTML muda: o hospedeiro pode guardar o recurso pelo endereço. */
export const URI_DO_CARTAO = `ui://extrato/cartao-${createHash("sha256").update(HTML_DO_CARTAO).digest("hex").slice(0, 12)}.html`;

/** Vai na ferramenta (lista e resultado). A segunda chave é a grafia antiga, ainda lida por alguns hospedeiros. */
export const META_DA_FERRAMENTA_COM_CARTAO = { ui: { resourceUri: URI_DO_CARTAO }, "ui/resourceUri": URI_DO_CARTAO };

/** Sem nenhum domínio liberado: o cartão não faz chamada de rede. */
const META_DO_RECURSO = { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } } };

/** Só a ferramenta do extrato tem cartão. */
export const FERRAMENTA_COM_CARTAO = "consultar_extrato";

export const CAPACIDADE_DO_CARTAO = { extensions: { [EXTENSAO_UI]: { mimeTypes: [MIME_DO_CARTAO] } } };

function lerCartao(uri: URL) {
  return { contents: [{ uri: uri.href, mimeType: MIME_DO_CARTAO, text: HTML_DO_CARTAO, _meta: META_DO_RECURSO }] };
}

export function registrarCartao(servidor: McpServer): void {
  servidor.registerResource(
    "cartao-do-extrato",
    URI_DO_CARTAO,
    { title: "Cartão do extrato", mimeType: MIME_DO_CARTAO, _meta: META_DO_RECURSO },
    (uri) => lerCartao(uri),
  );
  // Endereço antigo que o hospedeiro tenha guardado continua respondendo, com o cartão de agora.
  servidor.registerResource(
    "cartao-do-extrato-antigo",
    new ResourceTemplate("ui://extrato/{arquivo}", { list: undefined }),
    { mimeType: MIME_DO_CARTAO },
    (uri) => lerCartao(uri),
  );
}
