// Perguntas prontas do conector (prompts do MCP): o assistente pode oferecê-las à pessoa como
// ponto de partida, para quem não sabe o que perguntar. Cada uma é só um texto do catálogo, no
// idioma do endereço; nenhuma recebe argumento (nada de conta, segredo, telefone ou e-mail).
import type { McpServer } from "@modelcontextprotocol/server";
import { tradutorDe } from "./catalogo";
import type { Idioma } from "./tipos";

export const PROMPTS = ["ver_extrato_de_exemplo", "pagou_pelas_cotas", "pedir_comprovacao", "recebi_um_pedido", "conferir_sozinho"] as const;
export type NomeDoPrompt = (typeof PROMPTS)[number];

export function descreverPrompts(idioma: Idioma) {
  const t = tradutorDe(idioma);
  return PROMPTS.map((nome) => ({
    nome,
    titulo: t(`assistente.prompt.${nome}.titulo`),
    descricao: t(`assistente.prompt.${nome}.descricao`),
    texto: t(`assistente.prompt.${nome}.texto`),
  }));
}

export function registrarPrompts(servidor: McpServer, idioma: Idioma): void {
  for (const p of descreverPrompts(idioma)) {
    servidor.registerPrompt(p.nome, { title: p.titulo, description: p.descricao }, () => ({
      description: p.descricao,
      messages: [{ role: "user" as const, content: { type: "text" as const, text: p.texto } }],
    }));
  }
}
