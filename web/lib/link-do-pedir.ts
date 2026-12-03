// Link que abre a /pedir já com o motivo e o valor escolhidos:
//   https://site/pt/pedir#motivo=FINANCIAMENTO&valor=85000
// O link só preenche o formulário. O pedido continua nascendo no navegador de quem pede, e só
// quando a pessoa toca no botão de criar. Nada aqui lê ou devolve contato (WhatsApp ou e-mail).
// Arquivo puro: sem React e sem `window`, para rodar igual no teste, no servidor e no navegador.
import type { Motivo } from "@hacklab/nucleo";

/** Os quatro motivos que o formulário da /pedir oferece. */
export const MOTIVOS_DO_PEDIR: readonly Motivo[] = ["ALUGUEL", "FINANCIAMENTO", "EMPRESTIMO", "INVESTIDOR_QUALIFICADO", "OUTRO"];

const IDIOMAS = ["pt", "en", "es"];
/** Reais inteiros: só algarismos, sem zero à esquerda, até 12 algarismos (o máximo do campo de valor). */
const VALOR = /^[1-9]\d{0,11}$/;
/** Começo de um código de pedido (p1, p2) ou de comprovante (r1, r2): esse link é de outra tela. */
const CODIGO = /^[pr][12]\./;

function ehMotivo(texto: string): texto is Motivo {
  return (MOTIVOS_DO_PEDIR as readonly string[]).includes(texto);
}

/** Link para a /pedir já preenchida. `reais` é inteiro, sem centavos. */
export function montarLinkDoPedir(origem: string, idioma: string, p: { motivo: Motivo; reais: bigint }): string {
  if (!IDIOMAS.includes(idioma)) throw new Error(`Idioma fora de pt, en e es: "${idioma}".`);
  if (!ehMotivo(p.motivo)) throw new Error(`Motivo desconhecido: "${String(p.motivo)}".`);
  const valor = String(p.reais);
  if (!VALOR.test(valor)) throw new Error(`Valor em reais fora do intervalo (de 1 a 12 algarismos): ${valor}.`);
  return `${origem.replace(/\/+$/, "")}/${idioma}/pedir#motivo=${p.motivo}&valor=${valor}`;
}

/**
 * Lê `#motivo=…&valor=…`. Devolve null se faltar algo ou se algo estiver fora do formato.
 * O texto não é decodificado nem corrigido: o que não vier exatamente no formato é recusado.
 * Outros parâmetros são ignorados; um código de pedido ou de comprovante, ou um link de carteira,
 * é de outra tela e também dá null.
 */
export function lerPreenchimentoDoPedir(hash: string): { motivo: Motivo; valor: string } | null {
  const texto = hash.startsWith("#") ? hash.slice(1) : hash;
  if (texto === "") return null;
  let motivo: string | null = null;
  let valor: string | null = null;
  for (const parte of texto.split("&")) {
    if (CODIGO.test(parte)) return null;
    const igual = parte.indexOf("=");
    // Parte sem "=" não é parâmetro (âncora da página, código colado, texto qualquer).
    if (igual < 0) return null;
    const nome = parte.slice(0, igual);
    const conteudo = parte.slice(igual + 1);
    if (nome === "carteira") return null;
    if (nome === "motivo") {
      if (motivo !== null) return null; // repetido
      motivo = conteudo;
    } else if (nome === "valor") {
      if (valor !== null) return null; // repetido
      valor = conteudo;
    }
    // Qualquer outro nome (inclusive contato) é ignorado: não é lido nem devolvido.
  }
  if (motivo === null || valor === null) return null;
  if (!ehMotivo(motivo) || !VALOR.test(valor)) return null;
  return { motivo, valor };
}
