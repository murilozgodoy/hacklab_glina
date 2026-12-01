// "Tente fraudar": as quatro tentativas que a página /auditar deixa a banca fazer, com prova real.
// Dono: C (Murilo). Cada resultado sai de uma conferência de verdade (o circuito, as 5 checagens ou a
// raiz recalculada), nunca de um texto fixo. Três situações: "barrada" só quando a recusa é a esperada
// para aquela tentativa; "passou" quando a conferência aceitou a fraude; "nao_testada" para qualquer
// outro motivo (rede, motor, erro). Falha de infraestrutura nunca vira "barrada" (revisão de 01/12).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { criarMotor, type Motor } from "../src/comprovante";
import { auditarFoto } from "../src/snapshot";
import { respostaParaComprovante } from "../src/pedido";
import type { Fontes, ResultadoConferencia } from "../src/conferencia";
import { campoParaHex, raizDaFoto, validarFoto } from "../src/foto";
import { impressao } from "../src/poseidon";
import {
  prepararCenario,
  TENTATIVAS,
  tentarEmOutroPedido,
  tentarSemOSegredo,
  tentarTrocarSaldoNaFoto,
  tentarTrocarUmaLetra,
  type Cenario,
  type Conferencias,
  type ResultadoDaTentativa,
  type Tentativa,
} from "../src/fraudes";
import type { Foto, ValorPublicado } from "../src/tipos";

const circuito = JSON.parse(readFileSync(new URL("../../circuits/compilado/comprovante.json", import.meta.url), "utf8"));

const COTA = 1_000_000n;
const SEGREDOS = [1001n, 1002n, 1003n, 1004n, 1005n, 1006n];
const COTAS = [1_500n, 150n, 25_000n, 2_300n, 20_000n, 1_200n];
const MARIA = 0; // 1.500 cotas: passa em R$ 60 mil
const PEQUENA = 1; // 150 cotas: não passa
const V1: ValorPublicado = { versao: 1, dataISO: "2026-12-01", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false };

describe("tente fraudar, com prova real", () => {
  let motor: Motor;
  let foto: Foto;
  let fontes: Fontes;
  let cenario: Cenario;

  beforeAll(async () => {
    motor = await criarMotor(circuito);
    const pares = await Promise.all(SEGREDOS.map(async (s, i) => [await impressao(s), COTAS[i]! * COTA] as const));
    pares.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    foto = validarFoto({ snapshotId: 1, bloco: 1001, dataISO: "2026-12-01", profundidade: 8, folhas: pares.map(([i, s]) => [campoParaHex(i), s.toString()]) });
    const raiz = await raizDaFoto(foto);
    fontes = {
      raizPublicada: async (id) => (id === 1 ? raiz : null),
      valor: async (id, versao) => (id === 1 && versao === 1 ? V1 : null),
      versaoAtual: async (id) => (id === 1 ? 1 : null),
    };
    const preparado = await prepararCenario({ foto, segredo: SEGREDOS[MARIA]!, fontes, motor });
    if (!preparado.ok) throw new Error(`o cenário honesto não fechou: ${preparado.motivo}`);
    cenario = preparado.cenario;
  }, 120_000);

  afterAll(async () => {
    await motor.destruir();
  });

  it("controle: o comprovante honesto é confirmado, com as 5 checagens", () => {
    expect(cenario.honesto.confirmado).toBe(true);
    expect(cenario.honesto.checagens.map((c) => c.ok)).toEqual([true, true, true, true, true]);
    expect(cenario.pedido.motivo).toBe("ALUGUEL");
    expect(cenario.pedido.valorBRL6).toBe("60000000000");
  });

  it("1. sem o segredo: com a linha, o saldo, o caminho e a raiz verdadeiros, o comprovante nem é gerado", async () => {
    const r = await tentarSemOSegredo(cenario, { motor, fontes });
    expect(r).toMatchObject({ tentativa: "SEM_O_SEGREDO", situacao: "barrada", onde: "NAO_GEROU", motivo: null });
  }, 60_000);

  it("2. um caractere trocado no comprovante: a conferência recusa na prova", async () => {
    const r = await tentarTrocarUmaLetra(cenario, { motor, fontes });
    expect(r).toMatchObject({ tentativa: "UMA_LETRA_TROCADA", situacao: "barrada", onde: "PROVA", codigo: "PROVA_INVALIDA", motivo: null });
  }, 60_000);

  it("3. o mesmo comprovante em outro pedido: recusado pelo código do pedido", async () => {
    const r = await tentarEmOutroPedido(cenario, { motor, fontes });
    expect(r).toMatchObject({ tentativa: "OUTRO_PEDIDO", situacao: "barrada", onde: "DESAFIO", codigo: "DESAFIO_DIFERENTE", motivo: null });
  }, 60_000);

  it("4. um saldo trocado na foto pública: a raiz refeita não é a publicada", async () => {
    const r = await tentarTrocarSaldoNaFoto(cenario, { fontes });
    expect(r).toMatchObject({ tentativa: "SALDO_TROCADO_NA_FOTO", situacao: "barrada", onde: "RAIZ", codigo: "RAIZ_DIFERENTE", motivo: null });
    expect(r.raizCalculada).toMatch(/^0x[0-9a-f]{64}$/);
    expect(r.raizPublicada).toBe(campoParaHex(await raizDaFoto(foto)));
    expect(r.raizCalculada).not.toBe(r.raizPublicada);
  });

  it("as tentativas não mexem no cenário: o comprovante honesto continua confirmado depois delas", async () => {
    const depois = await prepararCenario({ foto, segredo: SEGREDOS[MARIA]!, fontes, motor });
    expect(depois.ok).toBe(true);
  }, 60_000);

  it("carteira que não alcança o valor não monta cenário (e diz por quê)", async () => {
    const r = await prepararCenario({ foto, segredo: SEGREDOS[PEQUENA]!, fontes, motor });
    expect(r).toEqual({ ok: false, motivo: "SALDO_INSUFICIENTE" });
    const semRaiz = await prepararCenario({ foto, segredo: SEGREDOS[MARIA]!, fontes: { ...fontes, raizPublicada: async () => null }, motor });
    expect(semRaiz).toEqual({ ok: false, motivo: "FOTO_NAO_CONFERE" });
  });

  /** Roda uma tentativa pelo nome, com o que a página passa (motor e fontes) e, nos testes, conferências falsas. */
  function rodar(qual: Tentativa, a: { motor: Motor; fontes: Fontes; conferencias?: Partial<Conferencias> }): Promise<ResultadoDaTentativa> {
    if (qual === "SEM_O_SEGREDO") return tentarSemOSegredo(cenario, a);
    if (qual === "UMA_LETRA_TROCADA") return tentarTrocarUmaLetra(cenario, a);
    if (qual === "OUTRO_PEDIDO") return tentarEmOutroPedido(cenario, a);
    return tentarTrocarSaldoNaFoto(cenario, a);
  }

  const CONFIRMADO: ResultadoConferencia = {
    confirmado: true,
    checagens: (["PROVA", "RAIZ", "DESAFIO", "MINIMO", "NULLIFIER"] as const).map((item) => ({ item, ok: true, codigo: null })),
    avisos: [],
    dados: null,
  };

  describe("se uma fraude passasse, a tela diria: com motor e conferência que aceitam tudo, cada tentativa sai 'passou'", () => {
    for (const qual of TENTATIVAS) {
      it(qual, async () => {
        const aceitaTudo: Motor = {
          ...motor,
          // gera "um comprovante" para qualquer entrada, até sem o segredo certo
          gerarComprovante: async () => respostaParaComprovante(cenario.resposta),
          verificarComprovante: async () => true,
        };
        const conferencias: Partial<Conferencias> = {
          conferirResposta: async () => CONFIRMADO,
          auditarFoto: async (e) => ({ ...(await auditarFoto(e)), raizBate: true, aprovada: true }),
        };
        const r = await rodar(qual, { motor: aceitaTudo, fontes, conferencias });
        expect(r).toMatchObject({ tentativa: qual, situacao: "passou", onde: null, codigo: null, motivo: null });
      }, 60_000);
    }
  });

  describe("falha de rede nunca vira 'barrada': com uma fonte que falha, cada tentativa sai 'nao_testada'", () => {
    const foraDoAr: Fontes = {
      raizPublicada: async () => {
        throw new Error("RPC fora do ar");
      },
      valor: async () => {
        throw new Error("RPC fora do ar");
      },
      versaoAtual: async () => {
        throw new Error("RPC fora do ar");
      },
    };
    for (const qual of TENTATIVAS) {
      it(qual, async () => {
        const r = await rodar(qual, { motor, fontes: foraDoAr });
        expect(r.situacao).toBe("nao_testada");
        expect(r.motivo).toBe("REDE");
      }, 60_000);
    }
  });

  it("contrato sem raiz para a foto (rede atrasada): a foto trocada sai 'nao_testada', não 'barrada'", async () => {
    const r = await tentarTrocarSaldoNaFoto(cenario, { fontes: { ...fontes, raizPublicada: async () => null } });
    expect(r).toMatchObject({ situacao: "nao_testada", motivo: "REDE" });
  });

  it("raiz publicada que nem a lista honesta alcança: a foto trocada sai 'nao_testada', a diferença não vem da troca", async () => {
    const r = await tentarTrocarSaldoNaFoto(cenario, { fontes: { ...fontes, raizPublicada: async () => 12345n } });
    expect(r).toMatchObject({ situacao: "nao_testada", motivo: "OUTRA_RECUSA" });
  });

  describe("motor que quebra nunca vira 'barrada'", () => {
    const quebrado = (): Motor => ({
      ...motor,
      gerarComprovante: async () => {
        throw new Error("motor parou");
      },
      verificarComprovante: async () => {
        throw new Error("motor parou");
      },
    });
    for (const qual of ["SEM_O_SEGREDO", "UMA_LETRA_TROCADA", "OUTRO_PEDIDO"] as const) {
      it(qual, async () => {
        const r = await rodar(qual, { motor: quebrado(), fontes });
        expect(r).toMatchObject({ situacao: "nao_testada", motivo: "MOTOR" });
      }, 60_000);
    }
  });

  it("erro inesperado vira 'nao_testada' e a tentativa não lança", async () => {
    const conferencias: Partial<Conferencias> = {
      conferirResposta: async () => {
        throw new Error("bug");
      },
      auditarFoto: async () => {
        throw new Error("bug");
      },
    };
    for (const qual of TENTATIVAS) {
      const r = await rodar(qual, { motor, fontes, conferencias });
      expect(r, qual).toMatchObject({ situacao: "nao_testada", motivo: "ERRO_INESPERADO" });
    }
  }, 120_000);

  it("o resultado vem da conferência, não de um texto fixo: com um motor que aceita tudo, a troca de um caractere PASSA e é acusada", async () => {
    const aceitaTudo = { ...motor, verificarComprovante: async () => true };
    const r = await tentarTrocarUmaLetra(cenario, { motor: aceitaTudo, fontes });
    expect(r.situacao).toBe("passou");
    // e com uma fonte que devolve a raiz adulterada como se fosse a publicada, a foto trocada passaria
    const trocada = await tentarTrocarSaldoNaFoto(cenario, { fontes });
    const fonteEnganada: Fontes = { ...fontes, raizPublicada: async () => BigInt(trocada.raizCalculada!) };
    expect((await tentarTrocarSaldoNaFoto(cenario, { fontes: fonteEnganada })).situacao).toBe("passou");
  }, 60_000);
});
