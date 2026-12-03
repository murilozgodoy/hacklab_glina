// Conector para assistentes (MCP): rota sem estado e sem login, só de leitura.
// O servidor não chama IA e não guarda nada. Nenhum argumento é escrito em registro (log):
// por isso não há `console` aqui nem na camada lib/assistente.
// As ferramentas leem só a cópia do registro público já publicada com o site (sem chamada à rede).
import { createMcpHandler } from "@modelcontextprotocol/server";
import { ehIdioma } from "@/lib/assistente/catalogo";
import { contextoDoPedido } from "@/lib/assistente/contexto";
import { criarServidor } from "@/lib/assistente/servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handler = createMcpHandler(
  (pedido) => {
    // O servidor é montado a cada pedido, com o idioma do endereço: /api/mcp?idioma=en
    const original = pedido.requestInfo ?? new Request("https://localhost/api/mcp");
    const consulta = new URL(original.url).searchParams;
    const idioma = consulta.get("idioma");
    // ?cartao=1: experimento do cartão do extrato dentro do chat. Sem isso, o conector é só texto.
    return criarServidor(contextoDoPedido(original), ehIdioma(idioma) ? idioma : "pt", { cartao: consulta.get("cartao") === "1" });
  },
  // Corpo pequeno e resposta única: as ferramentas não mandam avisos no meio da chamada.
  { responseMode: "json", maxRequestBodySize: 16 * 1024 },
);

async function servir(pedido: Request): Promise<Response> {
  const resposta = await handler.fetch(pedido);
  const cabecalhos = new Headers(resposta.headers);
  cabecalhos.set("Cache-Control", "no-store");
  return new Response(resposta.body, { status: resposta.status, statusText: resposta.statusText, headers: cabecalhos });
}

export { servir as GET, servir as POST, servir as DELETE };
