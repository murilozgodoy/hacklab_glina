// Testes da parte pura da tela /cota: cache + carteira -> o que a tela mostra.
// Usa o cache de desenvolvimento do Murilo (web/public/dev/cache.json), FICTÍCIO.
import { describe, expect, it } from "vitest";
import { getAddress } from "viem";
import type { Cache } from "@hacklab/nucleo";
import cacheDev from "../../public/dev/cache.json";
import { consultarCarteira, type DadosDaCota } from "../../app/[locale]/cota/extrato";

const NORMAL = "0xe4973a901a68aa4b2332f4a66b9d16e043291743"; // aportes; 1.500 cotas
const COM_BLOQUEIO = "0x5013cc4fd88f9e3d2a8a2fb05aa2b55dbc88a52d"; // emissão sem referência, bloqueio, resgate
const ZERADA = "0xd0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0"; // emitiu e resgatou tudo
const COM_ANOMALIA = "0xe9b1df7b47484276cb6a59fc061603aa5754ef19"; // envio para carteira sem cadastro
const DESCONHECIDA = "0x1111111111111111111111111111111111111111";

/**
 * O cache de desenvolvimento com uma foto só (a de 30/11), sem a segunda foto corrigida e sem o
 * histórico do valor: estes testes são do extrato com um preço. O histórico do valor e a correção
 * são testados em valor-da-cota.test.ts, com o cache inteiro.
 */
function copiaDoCache(): Cache {
  const cache = structuredClone(cacheDev) as unknown as Cache;
  delete cache.historicoValor;
  cache.valores = { "1": cache.valores["1"]! };
  return cache;
}

function dados(cache: Cache = copiaDoCache(), extra: Partial<DadosDaCota> = {}): DadosDaCota {
  return {
    cache,
    origem: { tipo: "COPIA", geradoEm: cache.geradoEm },
    blocoSeguro: cache.blocoFinal,
    papeis: null,
    ...extra,
  };
}

const HOJE = "2026-11-30";

function extratoDe(carteira: string, d: DadosDaCota = dados(), hojeISO = HOJE) {
  const r = consultarCarteira(d, carteira, hojeISO);
  if (r.tipo !== "EXTRATO") throw new Error(`esperava extrato, veio ${r.tipo}`);
  return r.extrato;
}

describe("endereço digitado", () => {
  it("vazio não é erro: a tela só pede o endereço", () => {
    expect(consultarCarteira(dados(), "   ", HOJE).tipo).toBe("VAZIO");
  });

  it("formato errado é ENDERECO_INVALIDO", () => {
    for (const texto of ["0x123", "e4973a901a68aa4b2332f4a66b9d16e043291743", "maria", "0x" + "g".repeat(40)]) {
      expect(consultarCarteira(dados(), texto, HOJE).tipo).toBe("ENDERECO_INVALIDO");
    }
  });

  it("maiúsculas e minúsculas misturadas que não batem com a verificação são erro de digitação", () => {
    const certo = getAddress(NORMAL);
    // troca a caixa de uma letra que existe no endereço
    const i = [...certo].findIndex((c, j) => j > 1 && /[a-f]/i.test(c));
    const errado = certo.slice(0, i) + (certo[i] === certo[i]!.toUpperCase() ? certo[i]!.toLowerCase() : certo[i]!.toUpperCase()) + certo.slice(i + 1);
    expect(consultarCarteira(dados(), errado, HOJE).tipo).toBe("ENDERECO_COM_ERRO_DE_DIGITACAO");
    expect(consultarCarteira(dados(), certo, HOJE).tipo).toBe("EXTRATO");
  });

  it("aceita espaços em volta, só minúsculas e só maiúsculas", () => {
    expect(extratoDe(`  ${NORMAL}\n`).carteira).toBe(NORMAL);
    expect(extratoDe("0x" + NORMAL.slice(2).toUpperCase()).carteira).toBe(NORMAL);
  });

  it("carteira sem nenhuma movimentação é SEM_EVENTOS, diferente de saldo zero", () => {
    const r = consultarCarteira(dados(), DESCONHECIDA, HOJE);
    expect(r).toEqual({ tipo: "SEM_EVENTOS", carteira: DESCONHECIDA });
    const zerada = extratoDe(ZERADA);
    expect(zerada.saldo).toMatchObject({ situacao: "LIDO", unidades: "0" });
    expect(zerada.frases.length).toBeGreaterThan(0);
  });
});

describe("saldo e valor em reais", () => {
  it("saldo do contrato, em cotas exatas, conferido com o histórico", () => {
    const e = extratoDe(NORMAL);
    expect(e.saldo).toMatchObject({
      situacao: "LIDO",
      unidades: "1500000000",
      cotas: "1500",
      reconstruidoCotas: "1500",
      confereHistorico: true,
      selo: "COMPROVADO",
    });
  });

  it("saldo divergente: mostra os dois números e o selo de não confirmado", () => {
    const cache = copiaDoCache();
    cache.carteiras[NORMAL] = { ...cache.carteiras[NORMAL]!, saldoOnChain: "1400000000", consistente: false };
    const e = extratoDe(NORMAL, dados(cache));
    expect(e.saldo).toMatchObject({
      cotas: "1400",
      reconstruidoCotas: "1500",
      confereHistorico: false,
      selo: "NAO_CONFIRMADO",
    });
  });

  it("valor em reais com aritmética inteira, selo da gestora e a data do preço", () => {
    // 1.500 cotas x US$ 10,20 x R$ 5,00 = R$ 76.500,00
    const e = extratoDe(NORMAL);
    expect(e.valor).toEqual({
      situacao: "PUBLICADO",
      selo: "INFORMADO",
      brl6: "76500000000",
      dataISO: "2026-11-30",
      snapshotId: 1,
      versao: 1,
      precoCotaUSD6: "10200000",
      cambioBRLporUSD6: "5000000",
      corrigido: false,
      motivoCorrecao: null,
      diasDeAtraso: 0,
      // uma foto só: não há com o que comparar
      variacao: null,
    });
  });

  it("valor velho continua aparecendo, mas avisa o atraso", () => {
    // Preço de 30/11 (segunda) visto em 05/12 (sábado): 4 dias úteis.
    const e = extratoDe(NORMAL, dados(), "2026-12-05");
    expect(e.valor).toMatchObject({ situacao: "PUBLICADO", diasDeAtraso: 4 });
  });

  it("usa a foto mais recente e marca a correção", () => {
    const cache = copiaDoCache();
    cache.valores["2"] = {
      versao: 2,
      dataISO: "2026-12-01",
      precoCotaUSD6: "10000000",
      cambioBRLporUSD6: "5000000",
      corrigido: true,
    };
    const e = extratoDe(NORMAL, dados(cache), "2026-12-01");
    expect(e.valor).toMatchObject({ situacao: "PUBLICADO", snapshotId: 2, versao: 2, corrigido: true, brl6: "75000000000" });
  });

  it("sem preço publicado: o valor em reais fica sem confirmar, sem virar zero", () => {
    const cache = copiaDoCache();
    cache.valores = {};
    expect(extratoDe(NORMAL, dados(cache)).valor).toEqual({ situacao: "AUSENTE", motivo: "SEM_PRECO", selo: "NAO_CONFIRMADO" });
  });

  it("preço inválido também não vira zero", () => {
    const cache = copiaDoCache();
    cache.valores["1"] = { ...cache.valores["1"]!, precoCotaUSD6: "abc" };
    expect(extratoDe(NORMAL, dados(cache)).valor).toEqual({ situacao: "AUSENTE", motivo: "SEM_PRECO", selo: "NAO_CONFIRMADO" });
  });
});

describe("linha do tempo", () => {
  it("frases do motor de dados, em ordem cronológica, com o link para o explorador", () => {
    const e = extratoDe(NORMAL);
    expect(e.frases.map((f) => f.chave)).toEqual([
      "evento.emissao.recebida",
      "evento.emissao.recebida",
      "evento.transferencia.enviada",
      "evento.tentativa.origemBloqueada",
    ]);
    const blocos = e.frases.map((f) => f.bloco);
    expect([...blocos].sort((a, b) => a - b)).toEqual(blocos);
    for (const f of e.frases) expect(f.linkProva).toMatch(/^https:\/\/sepolia\.etherscan\.io\/tx\/0x[0-9a-f]{64}$/);
  });

  it("carteira com bloqueio: a história inteira, com os selos certos", () => {
    const e = extratoDe(COM_BLOQUEIO);
    expect(e.frases.map((f) => [f.chave, f.selo])).toEqual([
      ["evento.emissao.semReferencia", "COMPROVADO"], // o fato é comprovado; a falta da referência vem em complementos
      ["evento.transferencia.recebida", "COMPROVADO"],
      ["evento.bloqueio.comMotivo", "COMPROVADO"],
      ["evento.tentativa.suaCarteiraBloqueada", "INFORMADO"],
      ["evento.desbloqueio.feito", "COMPROVADO"],
      ["evento.resgate.feito", "COMPROVADO"],
    ]);
    expect(e.bloqueio).toBeNull();
  });

  it("consultar de novo, ou com eventos repetidos no cache, não duplica a linha do tempo", () => {
    const primeira = extratoDe(COM_BLOQUEIO);
    const cache = copiaDoCache();
    cache.eventos = [...cache.eventos, ...cache.eventos];
    const repetida = extratoDe(COM_BLOQUEIO, dados(cache));
    expect(repetida.frases.map((f) => f.eventoId)).toEqual(primeira.frases.map((f) => f.eventoId));
    expect(extratoDe(COM_BLOQUEIO)).toEqual(primeira);
  });

  it("eventos depois do bloco seguro aparecem como aguardando confirmação", () => {
    const e = extratoDe(COM_BLOQUEIO, dados(copiaDoCache(), { blocoSeguro: 9514600 }));
    const resgate = e.frases.at(-1)!;
    expect(resgate.chave).toBe("evento.resgate.feito");
    expect(resgate.confirmada).toBe(false);
    expect(e.frases.slice(0, -1).every((f) => f.confirmada)).toBe(true);
  });

  it("cada frase sabe quais pontos de atenção apontam para ela", () => {
    const e = extratoDe(COM_BLOQUEIO);
    const emissao = e.frases[0]!;
    expect(emissao.anomalias).toEqual(["A1"]);
  });
});

describe("pontos de atenção", () => {
  it("só os da carteira, com os detalhes já lidos e o link do registro", () => {
    const e = extratoDe(COM_BLOQUEIO);
    expect(e.anomalias.map((a) => [a.id, a.tipo])).toEqual([
      ["A1", "EMISSAO_SEM_REFERENCIA"],
      ["A4", "TENTATIVA_COM_BLOQUEIO"],
    ]);
    const tentativa = e.anomalias[1]!;
    expect(tentativa.linkProva).toBe(
      "https://sepolia.etherscan.io/tx/0xd500000000000000000000000000000000000000000000000000000000000009",
    );
    expect(e.anomalias[0]!.linkProva).toMatch(/\/tx\/0xd5/);
    expect(e.anomalias[0]!.ancora).toBe(`evento-${e.frases[0]!.eventoId}`);
  });

  it("envio para carteira sem cadastro e recebimento de origem desconhecida, com a outra carteira", () => {
    const e = extratoDe(COM_ANOMALIA);
    expect(e.anomalias.map((a) => [a.tipo, a.params["contraparte"]])).toEqual([
      ["DESTINO_SEM_CADASTRO", "0xe0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0"],
      ["ORIGEM_DESCONHECIDA", "0xe0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0"],
    ]);
  });

  it("anomalias sem carteira (valor da cota) valem para todo mundo", () => {
    const cache = copiaDoCache();
    cache.valores["1"] = { ...cache.valores["1"]!, versao: 2, corrigido: true };
    const e = extratoDe(NORMAL, dados(cache));
    expect(e.anomalias.map((a) => [a.tipo, a.params["situacao"]])).toEqual([["VALOR_DESATUALIZADO", "CORRIGIDO"]]);
  });

  it("carteira bloqueada agora: mostra o motivo do último bloqueio", () => {
    const cache = copiaDoCache();
    cache.carteiras[COM_BLOQUEIO] = { ...cache.carteiras[COM_BLOQUEIO]!, bloqueada: true };
    expect(extratoDe(COM_BLOQUEIO, dados(cache)).bloqueio).toEqual({ motivo: "revisão cadastral" });
  });
});

describe("comprovante", () => {
  it("só oferece comprovar quem tem saldo maior que zero", () => {
    expect(extratoDe(NORMAL).podeComprovar).toBe(true);
    expect(extratoDe(ZERADA).podeComprovar).toBe(false);
  });

  it("saldo divergente não oferece comprovar", () => {
    const cache = copiaDoCache();
    cache.carteiras[NORMAL] = { ...cache.carteiras[NORMAL]!, saldoOnChain: "1400000000", consistente: false };
    expect(extratoDe(NORMAL, dados(cache)).podeComprovar).toBe(false);
  });
});

// ---- achados da revisão independente (30/11) ----

describe("revisão: erro nunca vira zero", () => {
  it("carteira com frases mas sem saldo lido no cache: saldo NAO_LIDO, sem selo verde e sem comprovante", () => {
    const cache = copiaDoCache();
    delete (cache.carteiras as Record<string, unknown>)[NORMAL];
    const e = extratoDe(NORMAL, dados(cache));
    expect(e.saldo).toEqual({ situacao: "NAO_LIDO", reconstruidoCotas: "1500", selo: "NAO_CONFIRMADO" });
    expect(e.valor).toEqual({ situacao: "AUSENTE", motivo: "SEM_SALDO", selo: "NAO_CONFIRMADO" });
    expect(e.podeComprovar).toBe(false);
  });

  it("carteira que só aparece numa tentativa recusada não ganha saldo 'lido do contrato'", () => {
    const cache = copiaDoCache();
    const so = "0x2222222222222222222222222222222222222222";
    cache.tentativasRecusadas.push({ ...cache.tentativasRecusadas[0]!, txHash: `0x${"ab".repeat(32)}`, para: so });
    const e = extratoDe(so, dados(cache));
    expect(e.saldo.situacao).toBe("NAO_LIDO");
  });

  it("saldo do contrato ilegível também é NAO_LIDO", () => {
    const cache = copiaDoCache();
    cache.carteiras[NORMAL] = { ...cache.carteiras[NORMAL]!, saldoOnChain: null as unknown as string };
    expect(extratoDe(NORMAL, dados(cache)).saldo.situacao).toBe("NAO_LIDO");
  });
});

describe("revisão: 'sem movimentação' não esconde inconsistência", () => {
  it("carteira sem eventos mas com saldo no contrato e anomalia abre o extrato, não SEM_EVENTOS", () => {
    const cache = copiaDoCache();
    const x = "0x3333333333333333333333333333333333333333";
    cache.carteiras[x] = { saldoOnChain: "5000000", saldoReconstruido: "0", consistente: false, bloqueada: true, impressao: null };
    cache.anomalias.push({ id: "A9", tipo: "SALDO_DIVERGENTE", carteira: x, detalhe: "onChain=5000000;reconstruido=0" });
    const e = extratoDe(x, dados(cache));
    expect(e.frases).toEqual([]);
    expect(e.saldo).toMatchObject({ situacao: "LIDO", cotas: "5", confereHistorico: false });
    expect(e.anomalias.map((a) => a.tipo)).toContain("SALDO_DIVERGENTE");
    expect(e.bloqueio).toEqual({ motivo: null });
  });
});

describe("revisão: dados malformados viram DADOS_INVALIDOS, não erro 500", () => {
  const casos: [string, (c: Cache) => void][] = [
    ["quantidade numérica", (c) => ((c.eventos[0] as unknown as Record<string, unknown>)["quantidade"] = 5)],
    ["evento nulo", (c) => (c.eventos as unknown[]).push(null)],
    ["detalhe nulo", (c) => ((c.anomalias[0] as unknown as Record<string, unknown>)["detalhe"] = null)],
    ["carteira numérica", (c) => ((c.anomalias[0] as unknown as Record<string, unknown>)["carteira"] = 5)],
    ["data numérica", (c) => ((c.valores["1"] as unknown as Record<string, unknown>)["dataISO"] = 20261130)],
    ["tentativa sem hash", (c) => ((c.tentativasRecusadas[0] as unknown as Record<string, unknown>)["txHash"] = null)],
  ];
  for (const [nome, estragar] of casos) {
    it(nome, () => {
      const cache = copiaDoCache();
      estragar(cache);
      for (const c of [NORMAL, COM_BLOQUEIO]) {
        const r = consultarCarteira(dados(cache), c, HOJE);
        expect(["DADOS_INVALIDOS", "EXTRATO"]).toContain(r.tipo);
      }
    });
  }
});

describe("revisão: valor da cota coerente com os pontos de atenção", () => {
  it("preço velho aparece no resumo e nos pontos de atenção, calculado com a data de hoje", () => {
    const e = extratoDe(NORMAL, dados(), "2026-12-05");
    expect(e.valor).toMatchObject({ diasDeAtraso: 4 });
    expect(e.anomalias.map((a) => [a.tipo, a.params["situacao"]])).toEqual([["VALOR_DESATUALIZADO", "ATRASADO"]]);
  });

  it("ignora anomalias de valor congeladas no cache e recalcula", () => {
    const cache = copiaDoCache();
    cache.anomalias.push({ id: "A9", tipo: "VALOR_DESATUALIZADO", detalhe: "situacao=ATRASADO;snapshotId=1;dias=9" });
    expect(extratoDe(NORMAL, dados(cache)).anomalias).toEqual([]);
  });

  it("data de preço impossível não passa", () => {
    const cache = copiaDoCache();
    cache.valores["1"] = { ...cache.valores["1"]!, dataISO: "2026-13-45" };
    expect(extratoDe(NORMAL, dados(cache)).valor).toMatchObject({ situacao: "AUSENTE" });
  });
});

describe("revisão: outros", () => {
  it("o endereço zero tem resposta própria", () => {
    expect(consultarCarteira(dados(), "0x0000000000000000000000000000000000000000", HOJE).tipo).toBe("ENDERECO_ZERO");
  });

  it("evento duplicado no Transfer de uma emissão liga à frase da emissão", () => {
    const cache = copiaDoCache();
    const transfer = cache.eventos.find((e) => e.id.endsWith(":2") && e.tipo === "TRANSFERENCIA")!;
    cache.anomalias.push({ id: "A9", tipo: "EVENTO_DUPLICADO", eventoId: transfer.id, carteira: COM_BLOQUEIO, detalhe: "ocorrencias=2;conteudo=IGUAL" });
    const e = extratoDe(COM_BLOQUEIO, dados(cache));
    const dup = e.anomalias.find((a) => a.id === "A9")!;
    expect(dup.ancora).toBe(`evento-${e.frases[0]!.eventoId}`);
    expect(e.frases[0]!.anomalias).toContain("A9");
  });

  it("não oferece comprovar a carteira sem cadeado ou bloqueada, e diz o porquê", () => {
    const semCadeado = copiaDoCache();
    semCadeado.carteiras[NORMAL] = { ...semCadeado.carteiras[NORMAL]!, impressao: null };
    expect(extratoDe(NORMAL, dados(semCadeado))).toMatchObject({ podeComprovar: false, semComprovante: "SEM_CADEADO" });
    const bloqueada = copiaDoCache();
    bloqueada.carteiras[NORMAL] = { ...bloqueada.carteiras[NORMAL]!, bloqueada: true };
    expect(extratoDe(NORMAL, dados(bloqueada))).toMatchObject({ podeComprovar: false, semComprovante: "BLOQUEADA" });
    expect(extratoDe(ZERADA)).toMatchObject({ podeComprovar: false, semComprovante: "SEM_SALDO" });
    expect(extratoDe(NORMAL)).toMatchObject({ podeComprovar: true, semComprovante: null });
  });

  it("cada frase diz se as cotas entraram, saíram ou não se moveram", () => {
    expect(extratoDe(COM_BLOQUEIO).frases.map((f) => f.movimento)).toEqual([
      "ENTRADA", // emissão
      "ENTRADA", // recebeu
      "NENHUM", // bloqueio
      "NENHUM", // tentativa recusada
      "NENHUM", // desbloqueio
      "SAIDA", // resgate
    ]);
    expect(extratoDe(NORMAL).frases.map((f) => f.movimento)).toEqual(["ENTRADA", "ENTRADA", "SAIDA", "NENHUM"]);
  });
});

describe("validarEndereco (antes de carregar os dados)", () => {
  it("dá a resposta do endereço mesmo se a fonte estiver fora", async () => {
    const { validarEndereco } = await import("../../app/[locale]/cota/extrato");
    expect(validarEndereco("0x123")).toEqual({ tipo: "ENDERECO_INVALIDO" });
    expect(validarEndereco("")).toEqual({ tipo: "VAZIO" });
    expect(validarEndereco(` ${NORMAL} `)).toEqual({ tipo: "OK", carteira: NORMAL });
  });
});

describe("motivo da correção do preço (cache.valores[id].motivo)", () => {
  it("aparece quando o preço foi corrigido, sem espaços sobrando e cortado em 140 caracteres", () => {
    const cache = copiaDoCache();
    cache.valores["1"] = { ...cache.valores["1"]!, versao: 2, corrigido: true, motivo: "  câmbio   publicado\n errado  " } as typeof cache.valores["1"];
    expect(extratoDe(NORMAL, dados(cache)).valor).toMatchObject({ corrigido: true, motivoCorrecao: "câmbio publicado errado" });
    cache.valores["1"] = { ...cache.valores["1"]!, motivo: "x".repeat(300) } as typeof cache.valores["1"];
    const motivo = (extratoDe(NORMAL, dados(cache)).valor as { motivoCorrecao: string }).motivoCorrecao;
    expect(motivo.length).toBe(140);
    expect(motivo.endsWith("…")).toBe(true);
  });

  it("sem correção ou sem motivo, fica nulo", () => {
    expect(extratoDe(NORMAL).valor).toMatchObject({ motivoCorrecao: null });
    const cache = copiaDoCache();
    cache.valores["1"] = { ...cache.valores["1"]!, corrigido: true, motivo: 42 } as unknown as typeof cache.valores["1"];
    expect(extratoDe(NORMAL, dados(cache)).valor).toMatchObject({ motivoCorrecao: null });
  });
});

describe("sem explorador (rede local): nenhum link quebrado nem inventado", () => {
  it("as frases e os pontos de atenção ficam sem link", () => {
    const cache = copiaDoCache();
    cache.rede = { ...cache.rede, chainId: 31337, explorador: "" };
    const e = extratoDe(COM_BLOQUEIO, dados(cache));
    expect(e.frases.length).toBeGreaterThan(0);
    expect(e.frases.every((f) => f.linkProva === "")).toBe(true);
    expect(e.anomalias.length).toBeGreaterThan(0);
    expect(e.anomalias.every((a) => a.linkProva === null)).toBe(true);
  });
});
