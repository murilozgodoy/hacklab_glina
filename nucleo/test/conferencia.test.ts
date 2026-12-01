// O que o /verificar confere (seções 6.3, 4.5 e 8 do CLAUDE.md). Dono: B (Nader).
// Aqui a lógica das 5 checagens, com um motor de mentira. A prova real está em comprovante.integracao.test.ts.
import { describe, expect, it } from "vitest";
import {
  conferirResposta,
  conferirPedido,
  conferirFoto,
  criarRegistroEmMemoria,
  fontesDeDados,
  type Fontes,
  type RegistroDeNullifiers,
  type ResultadoConferencia,
} from "../src/conferencia";
import { criarPedido, montarResposta, TAMANHO_PROVA } from "../src/pedido";
import { campoParaHex, raizDaFoto } from "../src/foto";
import type { Foto, Motivo, Pedido, Resposta, ValorPublicado } from "../src/tipos";

const RAIZ = 0x1234abcdn;
const NULLIFIER = 0x999n;
const SESSENTA_MIL = 60_000_000_000n;

const V1: ValorPublicado = {
  versao: 1,
  dataISO: "2026-11-30",
  precoCotaUSD6: "10200000",
  cambioBRLporUSD6: "5000000",
  corrigido: false,
};
// Correção publicada depois: o preço da cota sobe de US$ 10,20 para US$ 12,00.
const V2: ValorPublicado = { ...V1, versao: 2, precoCotaUSD6: "12000000", corrigido: true };

function fontes(troca: Partial<Fontes> = {}, versoes: ValorPublicado[] = [V1]): Fontes {
  return {
    raizPublicada: async (snapshotId) => (snapshotId === 1 ? RAIZ : null),
    valor: async (snapshotId, versao) => (snapshotId === 1 ? (versoes.find((v) => v.versao === versao) ?? null) : null),
    versaoAtual: async (snapshotId) => (snapshotId === 1 ? Math.max(...versoes.map((v) => v.versao)) : null),
    ...troca,
  };
}

const motorQueAceita = { verificarComprovante: async () => true };
const motorQueRecusa = { verificarComprovante: async () => false };

async function pedidoDe(motivo: Motivo = "ALUGUEL", valorBRL6 = SESSENTA_MIL, valor = V1): Promise<Pedido> {
  return criarPedido({ motivo, valorBRL6, snapshotId: 1, valor, aleatorio: 42n });
}

// Resposta coerente com o pedido (a prova é de mentira: quem decide é o motor de teste).
function respostaDe(pedido: Pedido, troca: Partial<Record<"raiz" | "minimo" | "desafio" | "nullifier", bigint>> = {}) {
  return montarResposta(
    {
      prova: Uint8Array.from({ length: TAMANHO_PROVA }, (_, i) => i & 0xff),
      publicos: {
        raiz: RAIZ,
        minimo: BigInt(pedido.minimo),
        desafio: BigInt(pedido.desafio),
        nullifier: NULLIFIER,
        ...troca,
      },
    },
    pedido.snapshotId,
  );
}

function checagem(r: ResultadoConferencia, item: string) {
  const c = r.checagens.find((x) => x.item === item);
  if (!c) throw new Error(`checagem ${item} não existe`);
  return c;
}

function codigos(r: ResultadoConferencia): (string | null)[] {
  return r.checagens.map((c) => c.codigo);
}

describe("conferirResposta: comprovante honesto", () => {
  it("confirma, com as 5 checagens na ordem da seção 6.3 e os dados para a tela", async () => {
    const pedido = await pedidoDe();
    const nullifiers = criarRegistroEmMemoria();
    const r = await conferirResposta({
      pedido,
      resposta: respostaDe(pedido),
      motor: motorQueAceita,
      fontes: fontes(),
      nullifiers,
    });

    expect(r.confirmado).toBe(true);
    expect(r.checagens).toEqual([
      { item: "PROVA", ok: true, codigo: null },
      { item: "RAIZ", ok: true, codigo: null },
      { item: "DESAFIO", ok: true, codigo: null },
      { item: "MINIMO", ok: true, codigo: null },
      { item: "NULLIFIER", ok: true, codigo: null },
    ]);
    expect(r.avisos).toEqual([]);
    expect(r.dados).toEqual({
      motivo: "ALUGUEL",
      estrito: false,
      valorBRL6: SESSENTA_MIL,
      snapshotId: 1,
      versaoValor: 1,
      versaoAtual: 1,
      dataISO: "2026-11-30",
      minimo: 1_176_470_589n,
      precoCotaUSD6: 10_200_000n,
      cambioBRLporUSD6: 5_000_000n,
    });
    // nullifier novo é registrado quando o comprovante é confirmado
    expect(nullifiers.jaVisto(pedido.desafio, campoParaHex(NULLIFIER))).toBe(true);
  });

  it("investidor qualificado: o mínimo é o estrito ('mais de')", async () => {
    // US$ 10 x R$ 5: R$ 1 milhão são exatamente 20.000 cotas; "mais de" pede 20.000,000001.
    const valor = { ...V1, precoCotaUSD6: "10000000" };
    const pedido = await pedidoDe("INVESTIDOR_QUALIFICADO", 1_000_000_000_000n, valor);
    expect(pedido.minimo).toBe("20000000001");
    const base = { pedido, motor: motorQueAceita, fontes: fontes({}, [valor]) };

    const certo = await conferirResposta({ ...base, resposta: respostaDe(pedido), nullifiers: criarRegistroEmMemoria() });
    expect(certo.confirmado).toBe(true);
    expect(certo.dados?.estrito).toBe(true);
    expect(certo.dados?.minimo).toBe(20_000_000_001n);

    // comprovante de "pelo menos R$ 1 milhão" (uma unidade a menos) não serve para "mais de"
    const frouxo = await conferirResposta({
      ...base,
      resposta: respostaDe(pedido, { minimo: 20_000_000_000n }),
      nullifiers: criarRegistroEmMemoria(),
    });
    expect(frouxo.confirmado).toBe(false);
    expect(checagem(frouxo, "MINIMO").codigo).toBe("MINIMO_DIFERENTE");
  });
});

describe("conferirResposta: recusas", () => {
  async function conferir(
    monta: (pedido: Pedido) => { pedido?: Pedido; resposta?: Resposta; fontes?: Fontes; motor?: typeof motorQueAceita },
  ) {
    const pedido = await pedidoDe();
    const nullifiers = criarRegistroEmMemoria();
    const troca = monta(pedido);
    const r = await conferirResposta({
      pedido: troca.pedido ?? pedido,
      resposta: troca.resposta ?? respostaDe(pedido),
      motor: troca.motor ?? motorQueAceita,
      fontes: troca.fontes ?? fontes(),
      nullifiers,
    });
    // recusado nunca é registrado
    expect(r.confirmado).toBe(false);
    expect(nullifiers.jaVisto(pedido.desafio, campoParaHex(NULLIFIER))).toBe(false);
    return r;
  }

  it("1. prova inválida", async () => {
    const r = await conferir(() => ({ motor: motorQueRecusa }));
    expect(codigos(r)).toEqual(["PROVA_INVALIDA", null, null, null, null]);
  });

  it("1. motor que lança erro não derruba a conferência", async () => {
    const r = await conferir(() => ({
      motor: {
        verificarComprovante: async () => {
          throw new Error("wasm caiu");
        },
      },
    }));
    expect(checagem(r, "PROVA")).toEqual({ item: "PROVA", ok: false, codigo: "PROVA_NAO_CONFERIDA" });
  });

  it("2. nenhuma raiz publicada para o snapshot", async () => {
    const r = await conferir(() => ({ fontes: fontes({ raizPublicada: async () => null }) }));
    expect(codigos(r)).toEqual([null, "RAIZ_NAO_PUBLICADA", null, null, null]);
  });

  it("2. raiz diferente da publicada (foto de outra data ou inventada)", async () => {
    const r = await conferir((pedido) => ({ resposta: respostaDe(pedido, { raiz: RAIZ + 1n }) }));
    expect(codigos(r)).toEqual([null, "RAIZ_DIFERENTE", null, null, null]);
  });

  it("2. resposta feita para outro snapshot", async () => {
    const r = await conferir((pedido) => ({ resposta: { ...respostaDe(pedido), snapshotId: 2 } }));
    expect(checagem(r, "RAIZ").codigo).toBe("SNAPSHOT_DIFERENTE");
  });

  it("2. consulta da raiz falhou: erro não é o mesmo que 'não publicada'", async () => {
    const r = await conferir(() => ({
      fontes: fontes({
        raizPublicada: async () => {
          throw new Error("RPC fora do ar");
        },
      }),
    }));
    expect(checagem(r, "RAIZ").codigo).toBe("FONTE_INDISPONIVEL");
  });

  it("3. resposta feita para outro código de pedido", async () => {
    const r = await conferir((pedido) => ({ resposta: respostaDe(pedido, { desafio: BigInt(pedido.desafio) + 1n }) }));
    expect(codigos(r)).toEqual([null, null, "DESAFIO_DIFERENTE", null, null]);
  });

  it("3. pedido adulterado: motivo, valor, versão ou aleatório não batem com o código", async () => {
    const motivo = await conferir((pedido) => ({ pedido: { ...pedido, motivo: "EMPRESTIMO" } }));
    expect(checagem(motivo, "DESAFIO").codigo).toBe("PEDIDO_ADULTERADO");

    const valor = await conferir((pedido) => ({ pedido: { ...pedido, valorBRL6: "1000000" } }));
    expect(checagem(valor, "DESAFIO").codigo).toBe("PEDIDO_ADULTERADO");
    expect(checagem(valor, "MINIMO").codigo).toBe("MINIMO_DO_PEDIDO_DIFERENTE");

    const aleatorio = await conferir((pedido) => ({ pedido: { ...pedido, aleatorio: campoParaHex(43n) } }));
    expect(checagem(aleatorio, "DESAFIO").codigo).toBe("PEDIDO_ADULTERADO");
  });

  it("4. mínimo da resposta menor que o recalculado", async () => {
    const r = await conferir((pedido) => ({ resposta: respostaDe(pedido, { minimo: BigInt(pedido.minimo) - 1n }) }));
    expect(codigos(r)).toEqual([null, null, null, "MINIMO_DIFERENTE", null]);
  });

  it("4. mínimo do pedido adulterado, mesmo com a resposta combinando com ele", async () => {
    const r = await conferir((pedido) => {
      const adulterado = { ...pedido, minimo: "1000000" };
      return { pedido: adulterado, resposta: respostaDe(adulterado) };
    });
    expect(codigos(r)).toEqual([null, null, null, "MINIMO_DO_PEDIDO_DIFERENTE", null]);
    expect(r.dados?.minimo).toBe(1_176_470_589n); // a tela mostra o recalculado, não o do pedido
  });

  it("4. preço e câmbio ausentes para o snapshot ou para a versão", async () => {
    const r = await conferir(() => ({ fontes: fontes({ valor: async () => null }) }));
    expect(codigos(r)).toEqual([null, null, null, "VALOR_AUSENTE", null]);
    expect(r.dados).toMatchObject({ minimo: null, precoCotaUSD6: null, cambioBRLporUSD6: null, dataISO: null });

    // só existe a versão 2: a versão 1, a do pedido, não está publicada
    const semV1 = await conferir(() => ({ fontes: fontes({}, [V2]) }));
    expect(checagem(semV1, "MINIMO").codigo).toBe("VALOR_AUSENTE");
  });

  it("4. preço publicado inválido (zero, vazio, de outra versão)", async () => {
    for (const ruim of [
      { ...V1, precoCotaUSD6: "0" },
      { ...V1, cambioBRLporUSD6: "" },
      { ...V1, precoCotaUSD6: "10.2" },
      { ...V1, versao: 7 },
      "lixo" as unknown as ValorPublicado,
    ]) {
      const r = await conferir(() => ({ fontes: fontes({ valor: async () => ruim }) }));
      expect(checagem(r, "MINIMO").codigo).toBe("VALOR_INVALIDO");
    }
  });

  it("4. consulta do preço falhou", async () => {
    const r = await conferir(() => ({
      fontes: fontes({
        valor: async () => {
          throw new Error("RPC fora do ar");
        },
      }),
    }));
    expect(checagem(r, "MINIMO").codigo).toBe("FONTE_INDISPONIVEL");
  });

  it("várias falhas aparecem juntas, cada uma no seu item", async () => {
    const r = await conferir((pedido) => ({
      motor: motorQueRecusa,
      resposta: respostaDe(pedido, { raiz: 5n, desafio: 6n, minimo: 7n }),
    }));
    expect(codigos(r)).toEqual(["PROVA_INVALIDA", "RAIZ_DIFERENTE", "DESAFIO_DIFERENTE", "MINIMO_DIFERENTE", null]);
  });
});

describe("conferirResposta: correção do preço depois do pedido", () => {
  it("aceita o comprovante honesto com a versão do pedido e avisa da correção", async () => {
    const pedido = await pedidoDe(); // feito com a versão 1
    const r = await conferirResposta({
      pedido,
      resposta: respostaDe(pedido),
      motor: motorQueAceita,
      fontes: fontes({}, [V1, V2]),
      nullifiers: criarRegistroEmMemoria(),
    });
    expect(r.confirmado).toBe(true);
    expect(r.avisos).toEqual(["VALOR_CORRIGIDO_DEPOIS"]);
    expect(r.dados).toMatchObject({ versaoValor: 1, versaoAtual: 2, precoCotaUSD6: 10_200_000n, minimo: 1_176_470_589n });
  });

  it("pedido feito já com a versão corrigida não gera aviso", async () => {
    const pedido = await pedidoDe("ALUGUEL", SESSENTA_MIL, V2);
    expect(pedido.minimo).toBe("1000000000");
    const r = await conferirResposta({
      pedido,
      resposta: respostaDe(pedido),
      motor: motorQueAceita,
      fontes: fontes({}, [V1, V2]),
      nullifiers: criarRegistroEmMemoria(),
    });
    expect(r.confirmado).toBe(true);
    expect(r.avisos).toEqual([]);
  });

  it("se não dá para saber a versão atual, continua aceitando e avisa", async () => {
    const pedido = await pedidoDe();
    const r = await conferirResposta({
      pedido,
      resposta: respostaDe(pedido),
      motor: motorQueAceita,
      fontes: fontes({
        versaoAtual: async () => {
          throw new Error("RPC fora do ar");
        },
      }),
      nullifiers: criarRegistroEmMemoria(),
    });
    expect(r.confirmado).toBe(true);
    expect(r.avisos).toEqual(["VERSAO_ATUAL_INDISPONIVEL"]);
    expect(r.dados?.versaoAtual).toBeNull();
  });
});

describe("conferirResposta: nullifier", () => {
  it("repetido no mesmo pedido é sinalizado, não recusado", async () => {
    const pedido = await pedidoDe();
    const nullifiers = criarRegistroEmMemoria();
    const entrada = { pedido, resposta: respostaDe(pedido), motor: motorQueAceita, fontes: fontes(), nullifiers };

    const primeira = await conferirResposta(entrada);
    expect(primeira.confirmado).toBe(true);
    expect(primeira.avisos).toEqual([]);

    const segunda = await conferirResposta(entrada);
    expect(segunda.confirmado).toBe(true);
    expect(segunda.avisos).toEqual(["NULLIFIER_REPETIDO"]);
    expect(checagem(segunda, "NULLIFIER")).toEqual({ item: "NULLIFIER", ok: true, codigo: null });
  });

  it("o mesmo nullifier em outro pedido não é repetição; outro nullifier no mesmo pedido também não", async () => {
    const nullifiers = criarRegistroEmMemoria();
    const base = { motor: motorQueAceita, fontes: fontes(), nullifiers };
    const pedidoA = await pedidoDe();
    const pedidoB = await criarPedido({
      motivo: "ALUGUEL",
      valorBRL6: SESSENTA_MIL,
      snapshotId: 1,
      valor: V1,
      aleatorio: 43n,
    });
    expect((await conferirResposta({ ...base, pedido: pedidoA, resposta: respostaDe(pedidoA) })).avisos).toEqual([]);
    expect((await conferirResposta({ ...base, pedido: pedidoB, resposta: respostaDe(pedidoB) })).avisos).toEqual([]);
    const outraPessoa = respostaDe(pedidoA, { nullifier: NULLIFIER + 1n });
    expect((await conferirResposta({ ...base, pedido: pedidoA, resposta: outraPessoa })).avisos).toEqual([]);
  });

  it("maiúsculas no texto do pedido ou da resposta não escondem a repetição", async () => {
    const pedido = await pedidoDe();
    const nullifiers = criarRegistroEmMemoria();
    const resposta = respostaDe(pedido, { nullifier: 0xabcdefn });
    const base = { motor: motorQueAceita, fontes: fontes(), nullifiers };
    await conferirResposta({ ...base, pedido, resposta });
    const maiusculas = { ...resposta, nullifier: "0x" + resposta.nullifier.slice(2).toUpperCase() };
    const r = await conferirResposta({ ...base, pedido, resposta: maiusculas });
    expect(r.avisos).toEqual(["NULLIFIER_REPETIDO"]);
  });

  it("registro que falha (localStorage bloqueado) não derruba nem recusa: vira aviso", async () => {
    const pedido = await pedidoDe();
    const quebrado: RegistroDeNullifiers = {
      jaVisto: () => {
        throw new Error("localStorage bloqueado");
      },
      registrar: () => {
        throw new Error("localStorage cheio");
      },
    };
    const r = await conferirResposta({
      pedido,
      resposta: respostaDe(pedido),
      motor: motorQueAceita,
      fontes: fontes(),
      nullifiers: quebrado,
    });
    expect(r.confirmado).toBe(true);
    expect(r.avisos).toEqual(["REGISTRO_INDISPONIVEL"]);
  });
});

describe("conferirResposta: nenhuma exceção escapa", () => {
  it("pedido malformado vira recusa com código", async () => {
    const pedido = await pedidoDe();
    for (const ruim of [null, undefined, "p1.1.2", 42, {}, { ...pedido, minimo: 5 }, { ...pedido, desafio: "0x12" }]) {
      const r = await conferirResposta({
        pedido: ruim as Pedido,
        resposta: respostaDe(pedido),
        motor: motorQueAceita,
        fontes: fontes(),
        nullifiers: criarRegistroEmMemoria(),
      });
      expect(r.confirmado).toBe(false);
      expect(new Set(codigos(r))).toEqual(new Set(["PEDIDO_MALFORMADO"]));
      expect(r.checagens.map((c) => c.item)).toEqual(["PROVA", "RAIZ", "DESAFIO", "MINIMO", "NULLIFIER"]);
      expect(r.dados).toBeNull();
    }
  });

  it("resposta malformada vira recusa com código, e a tela ainda recebe os dados do pedido", async () => {
    const pedido = await pedidoDe();
    const boa = respostaDe(pedido);
    for (const ruim of [
      null,
      undefined,
      "r1.1.1",
      {},
      { ...boa, prova: "@@@" },
      { ...boa, versaoCircuito: "2" },
      { ...boa, raiz: "0x" + "f".repeat(64) },
      { ...boa, minimo: "-1" },
    ]) {
      const r = await conferirResposta({
        pedido,
        resposta: ruim as Resposta,
        motor: motorQueAceita,
        fontes: fontes(),
        nullifiers: criarRegistroEmMemoria(),
      });
      expect(r.confirmado).toBe(false);
      expect(new Set(codigos(r))).toEqual(new Set(["RESPOSTA_MALFORMADA"]));
      expect(r.dados?.valorBRL6).toBe(SESSENTA_MIL);
    }
  });

  it("entrada inteira malformada também", async () => {
    for (const ruim of [null, undefined, {}, { pedido: 1 }, { motor: null, fontes: null, nullifiers: null }]) {
      const r = await conferirResposta(ruim as never);
      expect(r.confirmado).toBe(false);
      expect(r.checagens.length).toBe(5);
      expect(r.checagens.every((c) => !c.ok && c.codigo !== null)).toBe(true);
    }
    const pedido = await pedidoDe();
    const semDependencias = await conferirResposta({ pedido, resposta: respostaDe(pedido) } as never);
    expect(semDependencias.confirmado).toBe(false);
  });
});

describe("conferirPedido (lado do investidor, antes de gerar o comprovante)", () => {
  it("pedido honesto: ok, com os dados para a tela mostrar 'R$ X = N cotas'", async () => {
    const pedido = await pedidoDe();
    const r = await conferirPedido({ pedido, fontes: fontes() });
    expect(r).toMatchObject({ ok: true, falha: null, avisos: [] });
    expect(r.dados).toMatchObject({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, minimo: 1_176_470_589n });
  });

  it("pedido que mostra R$ 60 mil mas pede um mínimo maior é recusado (protege o investidor)", async () => {
    const pedido = await pedidoDe();
    const r = await conferirPedido({ pedido: { ...pedido, minimo: "19607843138" }, fontes: fontes() });
    expect(r).toMatchObject({ ok: false, falha: "MINIMO_DO_PEDIDO_DIFERENTE" });
  });

  it("pedido com valor trocado, sem preço publicado, malformado ou com fonte fora do ar", async () => {
    const pedido = await pedidoDe();
    expect(await conferirPedido({ pedido: { ...pedido, motivo: "FINANCIAMENTO" }, fontes: fontes() })).toMatchObject({
      ok: false,
      falha: "PEDIDO_ADULTERADO",
    });
    expect(await conferirPedido({ pedido, fontes: fontes({ valor: async () => null }) })).toMatchObject({
      ok: false,
      falha: "VALOR_AUSENTE",
    });
    expect(await conferirPedido({ pedido: { nada: 1 } as never, fontes: fontes() })).toMatchObject({
      ok: false,
      falha: "PEDIDO_MALFORMADO",
      dados: null,
    });
    const foraDoAr = fontes({
      valor: async () => {
        throw new Error("RPC fora do ar");
      },
    });
    expect(await conferirPedido({ pedido, fontes: foraDoAr })).toMatchObject({ ok: false, falha: "FONTE_INDISPONIVEL" });
    expect(await conferirPedido(null as never)).toMatchObject({ ok: false });
  });

  it("pedido feito com versão antiga do preço: ok, com aviso", async () => {
    const pedido = await pedidoDe();
    const r = await conferirPedido({ pedido, fontes: fontes({}, [V1, V2]) });
    expect(r).toMatchObject({ ok: true, avisos: ["VALOR_CORRIGIDO_DEPOIS"] });
  });
});

describe("conferirFoto", () => {
  const foto: Foto = {
    snapshotId: 1,
    bloco: 10,
    dataISO: "2026-11-30",
    profundidade: 8,
    folhas: [
      [campoParaHex(100n), "150000000"],
      [campoParaHex(200n), "1500000000"],
    ],
  };

  it("aceita a foto cuja raiz recalculada é a publicada", async () => {
    expect(await conferirFoto(foto, await raizDaFoto(foto))).toBe(true);
  });

  it("recusa foto adulterada, raiz errada, raiz ausente e foto malformada, sem lançar", async () => {
    const raiz = await raizDaFoto(foto);
    const adulterada: Foto = { ...foto, folhas: [foto.folhas[0]!, [foto.folhas[1]![0], "1500000001"]] };
    expect(await conferirFoto(adulterada, raiz)).toBe(false);
    expect(await conferirFoto(foto, raiz + 1n)).toBe(false);
    expect(await conferirFoto(foto, null)).toBe(false);
    expect(await conferirFoto({ ...foto, folhas: [...foto.folhas].reverse() }, raiz)).toBe(false);
    expect(await conferirFoto(null, raiz)).toBe(false);
    expect(await conferirFoto("foto", raiz)).toBe(false);
  });
});

describe("fontesDeDados (arquivo de desenvolvimento ou cache)", () => {
  const dados = {
    aviso: "DADOS DE DESENVOLVIMENTO, FICTÍCIOS",
    raizes: { "1": campoParaHex(RAIZ) },
    valores: { "1": [V1, V2] },
  };

  it("responde raiz, valor por versão e versão atual", async () => {
    const f = fontesDeDados(dados);
    expect(await f.raizPublicada(1)).toBe(RAIZ);
    expect(await f.raizPublicada(2)).toBeNull();
    expect(await f.valor(1, 1)).toEqual(V1);
    expect(await f.valor(1, 2)).toEqual(V2);
    expect(await f.valor(1, 3)).toBeNull();
    expect(await f.valor(2, 1)).toBeNull();
    expect(await f.versaoAtual(1)).toBe(2);
    expect(await f.versaoAtual(2)).toBeNull();
  });

  it("dados malformados respondem null, sem lançar", async () => {
    for (const ruim of [null, undefined, 42, {}, { raizes: { "1": "0x12" }, valores: { "1": "nada" } }]) {
      const f = fontesDeDados(ruim);
      expect(await f.raizPublicada(1)).toBeNull();
      expect(await f.valor(1, 1)).toBeNull();
      expect(await f.versaoAtual(1)).toBeNull();
    }
  });
});

describe("criarRegistroEmMemoria", () => {
  it("lembra por par (desafio, nullifier)", () => {
    const registro = criarRegistroEmMemoria();
    expect(registro.jaVisto("0xaa", "0x01")).toBe(false);
    registro.registrar("0xaa", "0x01");
    expect(registro.jaVisto("0xaa", "0x01")).toBe(true);
    expect(registro.jaVisto("0xaa", "0x02")).toBe(false);
    expect(registro.jaVisto("0xbb", "0x01")).toBe(false);
    expect(criarRegistroEmMemoria().jaVisto("0xaa", "0x01")).toBe(false);
  });
});
