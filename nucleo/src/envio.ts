// Envio do pedido e do aviso "já fiz" por WhatsApp ou e-mail (fluxo "pedido de comprovação").
// Dono: B (Nader).
//
// Privacidade: nada daqui guarda telefone ou e-mail. O contato de quem pediu só viaja no fragmento
// (#) do link do pedido, que o navegador nunca envia a servidor. Os links wa.me e mailto apenas abrem
// o aplicativo de mensagens da própria pessoa, com o texto pronto; quem envia é ela.

import { moedaDosParametros, moedaParaParametros, type MoedaDoPedido } from "./moeda-do-pedido";

/** Um pedido vale 24 horas, igual ao tempo que o repasse guarda o comprovante. */
export const VALIDADE_PEDIDO_S = 24 * 60 * 60;

export type Contato = { tipo: "WHATSAPP"; numero: string } | { tipo: "EMAIL"; endereco: string };

const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const NUMERO_WA = /^[1-9][0-9]{9,14}$/;

/**
 * O que a pessoa digitou no campo "seu WhatsApp ou e-mail" -> contato, ou `null` se não der para entender.
 * Telefone com 10 ou 11 algarismos e sem "+" é brasileiro: ganha o 55 na frente (o wa.me exige o país).
 */
export function lerContato(texto: string): Contato | null {
  const limpo = texto.trim();
  if (limpo === "" || limpo.length > 254) return null;
  if (limpo.includes("@")) {
    const endereco = limpo.toLowerCase();
    return EMAIL.test(endereco) ? { tipo: "EMAIL", endereco } : null;
  }
  if (!/^\+?[0-9\s().-]+$/.test(limpo)) return null;
  let numero = limpo.replace(/\D/g, "");
  if (!limpo.startsWith("+") && (numero.length === 10 || numero.length === 11)) numero = `55${numero}`;
  return NUMERO_WA.test(numero) ? { tipo: "WHATSAPP", numero } : null;
}

function contatoValido(c: Contato | null | undefined): Contato | null {
  if (!c) return null;
  if (c.tipo === "WHATSAPP") return NUMERO_WA.test(c.numero) ? c : null;
  return EMAIL.test(c.endereco) ? c : null;
}

/**
 * O que vai depois do "#" no link do pedido: "p1.…&ate=<segundos>&wa=<número>" ou "&email=<…>".
 * O código vem primeiro, então quem lê só o código (extrairCodigo) continua funcionando.
 */
export function montarFragmentoDoPedido(a: {
  codigo: string;
  validoAte: number | null;
  contato?: Contato | null;
  /** Pedido em outra moeda: só para mostrar; o que vale é o valor em reais do código (moeda-do-pedido.ts). */
  moeda?: MoedaDoPedido | null;
}): string {
  const extras = new URLSearchParams();
  if (a.validoAte !== null && Number.isSafeInteger(a.validoAte) && a.validoAte > 0) extras.set("ate", String(a.validoAte));
  const contato = contatoValido(a.contato);
  if (contato?.tipo === "WHATSAPP") extras.set("wa", contato.numero);
  if (contato?.tipo === "EMAIL") extras.set("email", contato.endereco);
  if (a.moeda) for (const [k, v] of moedaParaParametros(a.moeda)) extras.set(k, v);
  // "_", "-", "*" e "~" do e-mail vão codificados: no WhatsApp eles viram formatação e quebram o link.
  const resto = extras
    .toString()
    .replace(/\+/g, "%20")
    .replace(/[_\-*~.]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return resto === "" ? a.codigo : `${a.codigo}&${resto}`;
}

export type FragmentoDoPedido = { codigo: string; validoAte: number | null; contato: Contato | null; moeda: MoedaDoPedido | null };

/**
 * O inverso de montarFragmentoDoPedido. Aceita o link antigo (só o código). Validade ou contato
 * estragados somem sem derrubar o pedido. Sem código de pedido, devolve `null`.
 */
export function lerFragmentoDoPedido(fragmento: string): FragmentoDoPedido | null {
  const texto = fragmento.replace(/^#/, "");
  const m = texto.match(/^(p1\.[A-Za-z0-9_\-.]*\.\d+|p2(?:\.\d+){7})(?:&(.*))?$/s);
  if (!m) return null;
  const extras = new URLSearchParams(m[2] ?? "");
  const ate = extras.get("ate");
  const validoAte = ate !== null && /^[1-9][0-9]{0,15}$/.test(ate) ? Number(ate) : null;
  let contato: Contato | null = null;
  const wa = extras.get("wa");
  const email = extras.get("email");
  if (wa !== null) contato = contatoValido({ tipo: "WHATSAPP", numero: wa });
  else if (email !== null) contato = contatoValido({ tipo: "EMAIL", endereco: email.toLowerCase() });
  return { codigo: m[1]!, validoAte, contato, moeda: moedaDosParametros(extras) };
}

/** wa.me sem número abre o WhatsApp para a pessoa escolher o contato; com número, vai direto. */
export function linkWhatsApp(texto: string, numero?: string): string {
  return `https://wa.me/${numero ?? ""}?text=${encodeURIComponent(texto)}`;
}

/** mailto com assunto e corpo prontos. encodeURIComponent, porque "+" no mailto não vira espaço. */
export function linkEmail(assunto: string, corpo: string, endereco?: string): string {
  return `mailto:${endereco ?? ""}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
}

/** Link do "Avisar que já fiz": pelo canal que quem pediu deixou no link; sem contato, WhatsApp sem número. */
export function linkDoAviso(a: { contato: Contato | null; texto: string; assunto: string }): string {
  if (a.contato?.tipo === "EMAIL") return linkEmail(a.assunto, a.texto, a.contato.endereco);
  return linkWhatsApp(a.texto, a.contato?.tipo === "WHATSAPP" ? a.contato.numero : undefined);
}

/** Vencido depois do último segundo da validade. Pedido sem validade (link antigo) não vence. */
export function pedidoVencido(validoAte: number | null, agoraS: number): boolean {
  return validoAte !== null && agoraS > validoAte;
}
