// Pedido no formato "p2": só algarismos e pontos, para o link sobreviver ao WhatsApp e ao e-mail.
// No WhatsApp, "_" vira itálico e quebra o link; "-" e letras soltas também atrapalham quem reconhece links.
import { describe, expect, it } from "vitest";
import { codificarPedido, codificarPedidoParaLink, criarPedido, decodificarPedido, ErroDeFormato } from "../src/pedido";
import { lerFragmentoDoPedido, montarFragmentoDoPedido } from "../src/envio";
import type { ValorPublicado } from "../src/tipos";

const VALOR: ValorPublicado = { versao: 1, dataISO: "2026-11-30", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false };
const pedido = () => criarPedido({ motivo: "ALUGUEL", valorBRL6: 60_000_000_000n, snapshotId: 1, valor: VALOR, aleatorio: 123456789n });

describe("codificarPedidoParaLink (p2)", () => {
  it("só tem algarismos e pontos, e volta igual", async () => {
    const p = await pedido();
    const texto = codificarPedidoParaLink(p);
    expect(texto).toMatch(/^p2(\.[0-9]+){7}$/);
    expect(decodificarPedido(texto)).toEqual(p);
  });
  it("motivo 'Outros' (código 5) vai e volta nos dois formatos, e muda o código do pedido", async () => {
    const outro = await criarPedido({ motivo: "OUTRO", valorBRL6: 60_000_000_000n, snapshotId: 1, valor: VALOR, aleatorio: 123456789n });
    expect(codificarPedidoParaLink(outro).split(".")[1]).toBe("5");
    expect(decodificarPedido(codificarPedidoParaLink(outro))).toEqual(outro);
    expect(decodificarPedido(codificarPedido(outro))).toEqual(outro);
    expect(outro.desafio).not.toBe((await pedido()).desafio);
  });
  it("o link de um pedido em euro leva a moeda e não estraga o código", async () => {
    const p = await pedido();
    const moeda = { moeda: "EUR" as const, valor6: 10_000_000_000n, taxa6: 921_150n, dataISO: "2026-12-02", fonte: "FRANKFURTER" as const };
    const fragmento = montarFragmentoDoPedido({ codigo: codificarPedidoParaLink(p), validoAte: null, moeda });
    expect(fragmento).not.toMatch(/[_*~`\s-]/);
    const lido = lerFragmentoDoPedido("#" + fragmento);
    expect(lido?.moeda).toEqual(moeda);
    expect(decodificarPedido(lido!.codigo)).toEqual(p);
  });
  it("o p1 continua valendo", async () => {
    const p = await pedido();
    expect(decodificarPedido(codificarPedido(p))).toEqual(p);
  });
  it("o link inteiro, com validade e contato, não tem nada que o WhatsApp formate", async () => {
    const p = await pedido();
    const fragmento = montarFragmentoDoPedido({
      codigo: codificarPedidoParaLink(p),
      validoAte: 1_796_222_619,
      contato: { tipo: "EMAIL", endereco: "joao_silva-2@exemplo.com.br" },
    });
    expect(fragmento).not.toMatch(/[_*~`\s]/);
    const lido = lerFragmentoDoPedido("#" + fragmento);
    expect(lido?.contato).toEqual({ tipo: "EMAIL", endereco: "joao_silva-2@exemplo.com.br" });
    expect(decodificarPedido(lido!.codigo)).toEqual(p);
  });
  it("recusa p2 com letra, campo a mais ou número fora do campo", async () => {
    const texto = codificarPedidoParaLink(await pedido());
    const partes = texto.split(".");
    const ruins = [
      texto.replace(/\.(\d)/, ".a$1"),
      `${texto}.1`,
      [...partes.slice(0, 5), "9".repeat(78), ...partes.slice(6)].join("."),
      partes.slice(0, 7).join("."),
    ];
    for (const r of ruins) expect(() => decodificarPedido(r), r).toThrow(ErroDeFormato);
  });
  it("p2 adulterado no valor é recusado pela conferência do desafio, não pelo formato", async () => {
    const partes = codificarPedidoParaLink(await pedido()).split(".");
    partes[2] = "1000";
    expect(() => decodificarPedido(partes.join("."))).not.toThrow();
  });
});
