// Envio do pedido e do aviso por WhatsApp ou e-mail, sem guardar contato em lugar nenhum.
// O contato de quem pediu só viaja no fragmento (#) do link do pedido.
import { describe, expect, it } from "vitest";
import {
  VALIDADE_PEDIDO_S,
  lerContato,
  lerFragmentoDoPedido,
  linkDoAviso,
  linkEmail,
  linkWhatsApp,
  montarFragmentoDoPedido,
  pedidoVencido,
} from "../src/envio";

const CODIGO = "p1.1.60000000000.1.1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB.1176470589";

describe("lerContato", () => {
  it("aceita celular brasileiro como a pessoa escreve e põe o 55", () => {
    expect(lerContato("(11) 98765-4321")).toEqual({ tipo: "WHATSAPP", numero: "5511987654321" });
    expect(lerContato("11 3456-7890")).toEqual({ tipo: "WHATSAPP", numero: "551134567890" });
  });
  it("mantém o código do país quando ele já vem", () => {
    expect(lerContato("+55 11 98765-4321")).toEqual({ tipo: "WHATSAPP", numero: "5511987654321" });
    expect(lerContato("+1 415 555 0100")).toEqual({ tipo: "WHATSAPP", numero: "14155550100" });
  });
  it("aceita e-mail e guarda em minúsculas", () => {
    expect(lerContato("  Imobiliaria@Exemplo.com.br ")).toEqual({ tipo: "EMAIL", endereco: "imobiliaria@exemplo.com.br" });
  });
  it("recusa o que não é telefone nem e-mail", () => {
    for (const t of ["", "   ", "abc", "123", "1234567890123456", "a@b", "a b@c.com", "x@y.z", "<script>@x.com"]) {
      expect(lerContato(t), t).toBeNull();
    }
  });
});

describe("fragmento do pedido", () => {
  it("leva o código, a validade e o contato, e volta igual", () => {
    const contato = { tipo: "WHATSAPP" as const, numero: "5511987654321" };
    const f = montarFragmentoDoPedido({ codigo: CODIGO, validoAte: 1_764_800_000, contato });
    expect(f.startsWith(CODIGO + "&")).toBe(true);
    expect(lerFragmentoDoPedido("#" + f)).toEqual({ codigo: CODIGO, validoAte: 1_764_800_000, contato, moeda: null });
  });
  it("e-mail vai codificado e volta igual", () => {
    const contato = { tipo: "EMAIL" as const, endereco: "a+b@exemplo.com" };
    const f = montarFragmentoDoPedido({ codigo: CODIGO, validoAte: 10, contato });
    expect(f).not.toContain("+b@"); // o "+" e o "@" vão codificados
    expect(lerFragmentoDoPedido(f)).toEqual({ codigo: CODIGO, validoAte: 10, contato, moeda: null });
  });
  it("sem contato e sem validade: o link antigo continua valendo", () => {
    expect(lerFragmentoDoPedido("#" + CODIGO)).toEqual({ codigo: CODIGO, validoAte: null, contato: null, moeda: null });
  });
  it("contato ou validade estragados somem, o pedido fica", () => {
    expect(lerFragmentoDoPedido(`#${CODIGO}&ate=amanha&wa=123`)).toEqual({ codigo: CODIGO, validoAte: null, contato: null, moeda: null });
    expect(lerFragmentoDoPedido(`#${CODIGO}&email=nao-e-email`)).toEqual({ codigo: CODIGO, validoAte: null, contato: null, moeda: null });
  });
  it("fragmento sem pedido devolve null", () => {
    expect(lerFragmentoDoPedido("#conteudo")).toBeNull();
    expect(lerFragmentoDoPedido("#carteira=0xabc")).toBeNull();
    expect(lerFragmentoDoPedido("")).toBeNull();
  });
});

describe("links de mensagem", () => {
  const texto = "Olá! Abra o link: https://x.test/pt/provar#p1.2.3&ate=9 (válido por 24 h)";
  it("wa.me sem número deixa a pessoa escolher o contato", () => {
    const l = linkWhatsApp(texto);
    expect(l.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(l.slice("https://wa.me/?text=".length))).toBe(texto);
  });
  it("wa.me com número vai direto para quem pediu", () => {
    expect(linkWhatsApp("oi", "5511987654321")).toBe("https://wa.me/5511987654321?text=oi");
  });
  it("mailto codifica espaços como %20, não como +", () => {
    const l = linkEmail("Pedido de comprovação", texto, "a@b.com");
    expect(l.startsWith("mailto:a@b.com?subject=Pedido%20de%20comprova")).toBe(true);
    expect(l).not.toContain("+");
    const corpo = new URL(l).searchParams.get("body");
    expect(corpo).toBe(texto);
  });
  it("mailto sem destinatário", () => {
    expect(linkEmail("a", "b")).toBe("mailto:?subject=a&body=b");
  });
  it("aviso usa o canal do contato; sem contato, WhatsApp sem número", () => {
    expect(linkDoAviso({ contato: { tipo: "WHATSAPP", numero: "5511" }, texto: "t", assunto: "s" })).toBe("https://wa.me/5511?text=t");
    expect(linkDoAviso({ contato: { tipo: "EMAIL", endereco: "a@b.com" }, texto: "t", assunto: "s" })).toBe("mailto:a@b.com?subject=s&body=t");
    expect(linkDoAviso({ contato: null, texto: "t", assunto: "s" })).toBe("https://wa.me/?text=t");
  });
});

describe("pedidoVencido", () => {
  it("vale até o segundo da validade, inclusive", () => {
    expect(pedidoVencido(100, 99)).toBe(false);
    expect(pedidoVencido(100, 100)).toBe(false);
    expect(pedidoVencido(100, 101)).toBe(true);
  });
  it("sem validade (pedido antigo) nunca vence", () => {
    expect(pedidoVencido(null, 10 ** 12)).toBe(false);
  });
  it("a validade é de 24 horas", () => {
    expect(VALIDADE_PEDIDO_S).toBe(86_400);
  });
});
