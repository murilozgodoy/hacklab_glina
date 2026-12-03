// Toda informação da /cota leva à sua comprovação no registro público (pedido do Gabriel, 01/12).
// Testa as funções puras que montam os links (links.ts) e o que o extrato entrega a cada bloco.
// Usa o cache de desenvolvimento (FICTÍCIO) e o cache real da Sepolia (web/public/cache.json).
import { describe, expect, it } from "vitest";
import type { Cache, EventoDeValor } from "@hacklab/nucleo";
import cacheDev from "../../public/dev/cache.json";
import cacheReal from "../../public/cache.json";
import { consultarCarteira, type DadosDaCota } from "../../app/[locale]/cota/extrato";
import {
  linkDaCarteira,
  linkDaTransacao,
  linkDaVersaoDoValor,
  linkDoBloco,
  linkDoCodigo,
  linkDosEventos,
  linkDoSaldo,
  linkDoUltimoBloqueio,
  noExplorador,
} from "../../app/[locale]/cota/links";

const EX = "https://sepolia.etherscan.io";
const TOKEN_DEV = "0xc0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0";
const VALOR_DEV = "0xc2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2c2";
const NORMAL = "0xe4973a901a68aa4b2332f4a66b9d16e043291743"; // dev: aportes, 1.500 cotas
const COM_BLOQUEIO = "0x5013cc4fd88f9e3d2a8a2fb05aa2b55dbc88a52d"; // dev: bloqueada e depois desbloqueada
const APORTES_REAL = "0xb57008298531c3b24c2f747b43eac31e1d0eabcd"; // Sepolia: carteira de exemplo "aportes"
const TX = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;

function dados(cache: Cache): DadosDaCota {
  return { cache, origem: { tipo: "COPIA", geradoEm: cache.geradoEm }, blocoSeguro: cache.blocoFinal, papeis: null };
}
const dev = () => structuredClone(cacheDev) as unknown as Cache;
const real = () => structuredClone(cacheReal) as unknown as Cache;

function extratoDe(carteira: string, cache: Cache = dev(), hoje = "2026-12-01") {
  const r = consultarCarteira(dados(cache), carteira, hoje);
  if (r.tipo !== "EXTRATO") throw new Error(`esperava extrato, veio ${r.tipo}`);
  return r.extrato;
}

describe("links.ts: só https, montados do explorador do cache", () => {
  it("junta o caminho ao explorador, sem barra dobrada", () => {
    expect(noExplorador(EX, "/block/1")).toBe(`${EX}/block/1`);
    expect(noExplorador(`${EX}///`, "/block/1")).toBe(`${EX}/block/1`);
  });

  it("sem explorador (rede local), com http ou com lixo, não há link", () => {
    for (const ex of ["", "http://localhost:8545", "javascript:alert(1)", "https://", "https://a b"]) {
      expect(noExplorador(ex, "/block/1"), ex).toBeNull();
      expect(linkDaCarteira(ex, NORMAL), ex).toBeNull();
    }
  });

  it("cada tipo de dado tem o seu endereço no explorador", () => {
    expect(linkDaCarteira(EX, NORMAL)).toBe(`${EX}/address/${NORMAL}`);
    expect(linkDoSaldo(EX, TOKEN_DEV, NORMAL)).toBe(`${EX}/token/${TOKEN_DEV}?a=${NORMAL}`);
    expect(linkDoCodigo(EX, TOKEN_DEV)).toBe(`${EX}/address/${TOKEN_DEV}#code`);
    expect(linkDosEventos(EX, VALOR_DEV)).toBe(`${EX}/address/${VALOR_DEV}#events`);
    expect(linkDoBloco(EX, 12250857)).toBe(`${EX}/block/12250857`);
    expect(linkDaTransacao(EX, TX(5))).toBe(`${EX}/tx/${TX(5)}`);
  });

  it("endereço, bloco ou transação fora do formato não viram link", () => {
    expect(linkDaCarteira(EX, "0x123")).toBeNull();
    expect(linkDoSaldo(EX, "0xnao", NORMAL)).toBeNull();
    expect(linkDoSaldo(EX, TOKEN_DEV, "<script>")).toBeNull();
    expect(linkDoBloco(EX, -1)).toBeNull();
    expect(linkDoBloco(EX, Number.NaN)).toBeNull();
    expect(linkDaTransacao(EX, "0xabc")).toBeNull();
  });

  it("valor: a transação da versão em uso; sem ela, a lista de eventos do contrato do valor", () => {
    const historico = (dev().historicoValor ?? []) as EventoDeValor[];
    expect(linkDaVersaoDoValor(EX, VALOR_DEV, historico, 2, 2)).toBe(`${EX}/tx/${historico[2]!.txHash}`);
    expect(linkDaVersaoDoValor(EX, VALOR_DEV, historico, 1, 1)).toBe(`${EX}/tx/${historico[0]!.txHash}`);
    expect(linkDaVersaoDoValor(EX, VALOR_DEV, historico, 9, 1)).toBe(`${EX}/address/${VALOR_DEV}#events`);
    expect(linkDaVersaoDoValor(EX, VALOR_DEV, undefined, 2, 2)).toBe(`${EX}/address/${VALOR_DEV}#events`);
    expect(linkDaVersaoDoValor("", VALOR_DEV, historico, 2, 2)).toBeNull();
  });

  it("bloqueio: a frase do último bloqueio ou desbloqueio da carteira", () => {
    const frases = [
      { chave: "evento.bloqueio.comMotivo", linkProva: `${EX}/tx/${TX(1)}` },
      { chave: "evento.transferencia.enviada", linkProva: `${EX}/tx/${TX(2)}` },
      { chave: "evento.desbloqueio.feito", linkProva: `${EX}/tx/${TX(3)}` },
      { chave: "evento.valor.publicado", linkProva: `${EX}/tx/${TX(4)}` },
    ];
    expect(linkDoUltimoBloqueio(frases)).toEqual({ tipo: "DESBLOQUEIO", href: `${EX}/tx/${TX(3)}` });
    expect(linkDoUltimoBloqueio(frases.slice(0, 2))).toEqual({ tipo: "BLOQUEIO", href: `${EX}/tx/${TX(1)}` });
    expect(linkDoUltimoBloqueio(frases.slice(1, 2))).toBeNull();
    expect(linkDoUltimoBloqueio([{ chave: "evento.bloqueio.semMotivo", linkProva: "" }])).toBeNull();
  });
});

describe("extrato: o link de cada dado da /cota", () => {
  it("carteira com aportes (dados de desenvolvimento)", () => {
    const e = extratoDe(NORMAL);
    const historico = dev().historicoValor!;
    expect(e.links).toEqual({
      carteira: `${EX}/address/${NORMAL}`,
      saldo: `${EX}/token/${TOKEN_DEV}?a=${NORMAL}`,
      // o valor em uso é a versão 2 da foto 2 (a correção)
      valor: `${EX}/tx/${historico[2]!.txHash}`,
      valorAnterior: `${EX}/tx/${historico[0]!.txHash}`,
      bloqueio: null,
      contrato: `${EX}/address/${TOKEN_DEV}#code`,
      eventosDoContrato: `${EX}/address/${TOKEN_DEV}#events`,
      copia: `${EX}/block/${dev().blocoFinal}`,
    });
    // todas as frases e todos os registros do histórico do valor levam à transação
    for (const f of e.frases) expect(f.linkProva, f.chave).toMatch(/^https:\/\/sepolia\.etherscan\.io\/tx\/0x[0-9a-f]{64}$/);
    for (const foto of e.historicoValor!) for (const r of foto.registros) expect(r.linkProva).toMatch(/\/tx\/0x[0-9a-f]{64}$/);
  });

  it("carteira que foi bloqueada e desbloqueada: o estado leva ao último desbloqueio", () => {
    const e = extratoDe(COM_BLOQUEIO);
    const desbloqueio = e.frases.filter((f) => f.chave === "evento.desbloqueio.feito").at(-1)!;
    expect(e.links.bloqueio).toEqual({ tipo: "DESBLOQUEIO", href: desbloqueio.linkProva });
  });

  it("pontos de atenção do valor da cota levam à correção no registro (antes ficavam sem link)", () => {
    const e = extratoDe(NORMAL);
    const doValor = e.anomalias.find((a) => a.tipo === "VALOR_DESATUALIZADO")!;
    expect(doValor.params["situacao"]).toBe("CORRIGIDO");
    expect(doValor.linkProva).toBe(`${EX}/tx/${dev().historicoValor![2]!.txHash}`);
    // atrasado: não há transação certa; vai para a lista de eventos do contrato do valor
    const atrasado = extratoDe(NORMAL, dev(), "2026-12-20").anomalias.filter((a) => a.tipo === "VALOR_DESATUALIZADO");
    expect(atrasado.map((a) => a.linkProva)).toContain(`${EX}/address/${VALOR_DEV}#events`);
    for (const a of e.anomalias) expect(a.linkProva, a.tipo).toMatch(/^https:\/\//);
  });

  it("sem historicoValor, o valor leva à lista de eventos do contrato do valor", () => {
    const cache = dev();
    delete cache.historicoValor;
    expect(extratoDe(NORMAL, cache).links.valor).toBe(`${EX}/address/${VALOR_DEV}#events`);
  });

  it("rede local sem explorador: nenhum link aparece", () => {
    const cache = dev();
    cache.rede = { ...cache.rede, chainId: 31337, explorador: "" };
    const e = extratoDe(NORMAL, cache);
    expect(Object.values(e.links).every((l) => l === null)).toBe(true);
    expect(e.frases.every((f) => f.linkProva === "")).toBe(true);
    expect(e.anomalias.every((a) => a.linkProva === null)).toBe(true);
  });

  it("cache real da Sepolia, carteira aportes: cada bloco tem o seu atalho", () => {
    // Cortado na foto 1 (com a correção dela): o cache real ganha uma foto por dia, de 02 a 04/12.
    const cache = real();
    for (const id of Object.keys(cache.valores)) if (id !== "1") delete cache.valores[id];
    cache.historicoValor = cache.historicoValor!.filter((v) => v.snapshotId === 1);
    const e = extratoDe(APORTES_REAL, cache);
    const correcao = cache.historicoValor!.find((v) => v.versao === 2)!;
    expect(e.links).toMatchObject({
      carteira: `${EX}/address/${APORTES_REAL}`,
      saldo: `${EX}/token/${cache.contratos.cotaToken}?a=${APORTES_REAL}`,
      valor: `${EX}/tx/${correcao.txHash}`,
      // uma foto só: não há valor anterior
      valorAnterior: null,
      contrato: `${EX}/address/${cache.contratos.cotaToken}#code`,
      eventosDoContrato: `${EX}/address/${cache.contratos.cotaToken}#events`,
      copia: `${EX}/block/${cache.blocoFinal}`,
    });
    for (const f of e.frases) expect(f.linkProva).toMatch(/^https:\/\/sepolia\.etherscan\.io\/tx\/0x[0-9a-f]{64}$/);
  });

  it("cache real inteiro: com mais de uma foto, o valor anterior também tem atalho", () => {
    const cache = real();
    const fotos = Object.keys(cache.valores).map(Number);
    const e = extratoDe(APORTES_REAL, cache);
    if (fotos.length > 1) expect(e.links.valorAnterior).toMatch(/^https:\/\/sepolia\.etherscan\.io\/tx\/0x[0-9a-f]{64}$/);
    else expect(e.links.valorAnterior).toBeNull();
  });
});
