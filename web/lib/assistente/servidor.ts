// Monta o servidor MCP de um pedido: instruções e ferramentas no idioma do endereço (?idioma=en|es).
// Sem estado: um servidor novo por pedido, que não guarda nada.
import { McpServer } from "@modelcontextprotocol/server";
import { CAPACIDADE_DO_CARTAO, FERRAMENTA_COM_CARTAO, META_DA_FERRAMENTA_COM_CARTAO, registrarCartao } from "./cartao";
import { tradutorDe } from "./catalogo";
import { descreverFerramentas, executarFerramenta } from "./ferramentas";
import { registrarPrompts } from "./prompts";
import { emTexto } from "./render";
import type { Contexto, Idioma } from "./tipos";

/** `cartao`: experimento do cartão do extrato dentro do chat (só com ?cartao=1 no endereço; ver cartao.ts). */
export function criarServidor(ctx: Contexto, idioma: Idioma, opcoes: { cartao?: boolean } = {}): McpServer {
  const comCartao = opcoes.cartao === true;
  const servidor = new McpServer(
    { name: "extrato-de-cotas", version: "1.0.0" },
    {
      instructions: tradutorDe(idioma)("assistente.servidor.instrucoes"),
      ...(comCartao ? { capabilities: CAPACIDADE_DO_CARTAO } : {}),
    },
  );
  for (const f of descreverFerramentas(idioma)) {
    const meta = comCartao && f.nome === FERRAMENTA_COM_CARTAO ? { _meta: META_DA_FERRAMENTA_COM_CARTAO } : {};
    servidor.registerTool(
      f.nome,
      { title: f.titulo, description: f.descricao, inputSchema: f.esquema, annotations: f.anotacoes, ...meta },
      async (argumentos: unknown) => {
        const saida = await executarFerramenta(f.nome, argumentos, ctx, idioma);
        return {
          // O texto continua indo sempre: é o que vale para quem não mostra o cartão.
          content: [{ type: "text" as const, text: emTexto(saida) }],
          structuredContent: { blocos: saida.blocos },
          ...(saida.erro ? { isError: true } : {}),
          ...meta,
        };
      },
    );
  }
  registrarPrompts(servidor, idioma);
  if (comCartao) registrarCartao(servidor);
  return servidor;
}
