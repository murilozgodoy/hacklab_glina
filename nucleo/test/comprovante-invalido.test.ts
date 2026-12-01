// Comprovantes que precisam ser recusados, com prova real (seção 8, item 5). Dono: B (Nader).
// Completa comprovante.integracao.test.ts e conferencia.test.ts com os casos que faltavam em 01/12:
// foto antiga depois de uma publicação nova, mínimo do preço corrigido, texto cortado,
// campos a mais e base64 inválido.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { criarMotor, type Motor } from "../src/comprovante";
import { impressao } from "../src/poseidon";
import { campoParaHex, raizDaFoto, validarFoto } from "../src/foto";
import {
  codificarResposta,
  criarPedido,
  decodificarResposta,
  ErroDeFormato,
  montarResposta,
  TAMANHO_PROVA,
  TAMANHO_PROVA_BASE64,
  prepararEntrada,
  validarPedido,
  validarResposta,
} from "../src/pedido";
import { converterBRLparaCotas } from "../src/conversao";
import {
  conferirPedido,
  conferirResposta,
  criarRegistroEmMemoria,
  fontesDeDados,
  type ResultadoConferencia,
} from "../src/conferencia";
import type { Foto, Pedido, Resposta, ValorPublicado } from "../src/tipos";

const circuito = JSON.parse(
  readFileSync(new URL("../../circuits/compilado/comprovante.json", import.meta.url), "utf8"),
);

const COTA = 1_000_000n;
const SESSENTA_MIL = 60_000_000_000n;
const SEGREDOS = [1001n, 1002n, 1003n, 1004n, 1005n, 1006n];
const COTAS_FOTO_1 = [1_500n, 150n, 25_000n, 80n, 2_300n, 20_000n];
const COTAS_FOTO_2 = [3_000n, 150n, 25_000n, 1_100n, 2_300n, 19_000n];
const MARIA = 0;

const V1: ValorPublicado = { versao: 1, dataISO: "2026-11-30", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false };
// Preço corrigido para cima: o mínimo em cotas fica menor.
const V2: ValorPublicado = { ...V1, versao: 2, precoCotaUSD6: "10250000", corrigido: true };

/** Na tela, só estas falhas viram "não foi possível conferir" (Verificador.tsx). */
const SEM_VEREDITO = new Set(["FONTE_INDISPONIVEL", "PROVA_NAO_CONFERIDA", "ERRO_INESPERADO"]);
/** A primeira falha definitiva, na ordem das checagens: é a que a tela mostra. */
const primeiraDefinitiva = (r: ResultadoConferencia) =>
  r.checagens.find((c) => !c.ok && !SEM_VEREDITO.has(c.codigo ?? ""))?.codigo ?? null;
const codigos = (r: ResultadoConferencia) => r.checagens.map((c) => c.codigo);

async function montarFoto(snapshotId: number, cotas: bigint[], dataISO: string): Promise<Foto> {
  const pares = await Promise.all(SEGREDOS.map(async (s, i) => [await impressao(s), cotas[i]! * COTA] as const));
  pares.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return validarFoto({
    snapshotId,
    bloco: 1000 + snapshotId,
    dataISO,
    profundidade: 8,
    folhas: pares.map(([imp, saldo]) => [campoParaHex(imp), saldo.toString()]),
  });
}

function codigoDeFormato(f: () => unknown): string | null {
  try {
    f();
    return null;
  } catch (erro) {
    if (erro instanceof ErroDeFormato) return erro.codigo;
    throw erro; // qualquer outro erro é defeito: o decodificador nunca lança outra coisa
  }
}

describe("comprovantes que precisam ser recusados (casos de 01/12)", () => {
  let motor: Motor;
  let foto1: Foto;
  let foto2: Foto;
  let raizes: Record<string, string>;
  let pedido: Pedido; // aluguel, R$ 60 mil, foto 1, preço V1
  let resposta: Resposta; // da Maria, honesta

  // As fontes mudam de teste para teste (foto nova, preço corrigido): cada teste diz o que já foi publicado.
  const fontes = (valores: Record<string, ValorPublicado[]>, publicadas: Record<string, string> = raizes) =>
    fontesDeDados({ raizes: publicadas, valores });
  const conferir = (p: Pedido, r: Resposta, f = fontes({ "1": [V1] })) =>
    conferirResposta({ pedido: p, resposta: r, motor, fontes: f, nullifiers: criarRegistroEmMemoria() });

  async function gerar(segredo: bigint, foto: Foto, p: Pedido): Promise<Resposta> {
    const preparo = await prepararEntrada({ segredo, foto, pedido: p });
    if (preparo.situacao !== "PRONTO") throw new Error(`não está pronto: ${preparo.situacao}`);
    return montarResposta(await motor.gerarComprovante(preparo.entrada), p.snapshotId);
  }

  beforeAll(async () => {
    motor = await criarMotor(circuito);
    foto1 = await montarFoto(1, COTAS_FOTO_1, "2026-11-30");
    foto2 = await montarFoto(2, COTAS_FOTO_2, "2026-12-01");
    raizes = { "1": campoParaHex(await raizDaFoto(foto1)), "2": campoParaHex(await raizDaFoto(foto2)) };
    pedido = await criarPedido({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, snapshotId: 1, valor: V1 });
    resposta = await gerar(SEGREDOS[MARIA]!, foto1, pedido);
  }, 120_000);

  afterAll(async () => {
    await motor?.destruir();
  });

  // ---------- foto antiga depois de uma publicação nova ----------

  describe("foto antiga depois de uma publicação nova", () => {
    it("pedido sobre a foto 1, foto 2 publicada depois: o comprovante da foto 1 continua confirmado", async () => {
      // O comprovante vale para a data da foto do pedido, não para "agora" (seção 11.1).
      const depois = fontes({ "1": [V1], "2": [{ ...V1, dataISO: "2026-12-01" }] });
      const r = await conferir(pedido, resposta, depois);
      expect(r.confirmado).toBe(true);
      expect(r.dados?.dataISO).toBe("2026-11-30");
    });

    it("pedido sobre a foto 2, com a foto 1 ainda guardada no aparelho: não gera", async () => {
      const pedido2 = await criarPedido({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, snapshotId: 2, valor: { ...V1, dataISO: "2026-12-01" } });
      expect((await prepararEntrada({ segredo: SEGREDOS[MARIA]!, foto: foto1, pedido: pedido2 })).situacao).toBe("FOTO_DE_OUTRA_DATA");
    });

    it("pedido sobre a foto 2, comprovante forçado com a foto 1 dizendo ser da 2: recusado pela raiz", async () => {
      // A foto 1 (antiga) é apresentada como se fosse a 2: a prova vale, mas contra a raiz da foto 1.
      const valor2 = { ...V1, dataISO: "2026-12-01" };
      const pedido2 = await criarPedido({ motivo: "ALUGUEL", valorBRL6: 50_000_000n, snapshotId: 2, valor: valor2 });
      const fotoVelhaRenomeada: Foto = { ...foto1, snapshotId: 2 };
      const r = await conferir(pedido2, await gerar(SEGREDOS[MARIA]!, fotoVelhaRenomeada, pedido2), fontes({ "1": [V1], "2": [valor2] }));
      expect(r.confirmado).toBe(false);
      expect(codigos(r)).toEqual([null, "RAIZ_DIFERENTE", null, null, null]);
    });

    it("foto 2 ainda não publicada quando o comprovante chega: não confirma (raiz não publicada)", async () => {
      const valor2 = { ...V1, dataISO: "2026-12-01" };
      const pedido2 = await criarPedido({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, snapshotId: 2, valor: valor2 });
      const r2 = await gerar(SEGREDOS[MARIA]!, foto2, pedido2);
      const r = await conferir(pedido2, r2, fontes({ "2": [valor2] }, { "1": raizes["1"]! }));
      expect(r.confirmado).toBe(false);
      expect(codigos(r)).toEqual([null, "RAIZ_NAO_PUBLICADA", null, null, null]);
    });
  });

  // ---------- preço corrigido depois do pedido ----------

  describe("preço corrigido depois do pedido", () => {
    const minimoV2 = converterBRLparaCotas({ valorBRL6: SESSENTA_MIL, precoCotaUSD6: 10_250_000n, cambioBRLporUSD6: 5_000_000n });

    it("o preço subiu: o mínimo da versão 2 é menor que o do pedido (conferência das contas do teste)", () => {
      expect(minimoV2).toBe(1_170_731_708n);
      expect(minimoV2).toBeLessThan(BigInt(pedido.minimo));
    });

    it("comprovante feito com o mínimo do preço novo, para o pedido da versão 1: recusado", async () => {
      // Quem gera troca o mínimo do pedido pelo da versão 2 (menor), mantendo o código de pedido.
      const preparo = await prepararEntrada({ segredo: SEGREDOS[MARIA]!, foto: foto1, pedido });
      if (preparo.situacao !== "PRONTO") throw new Error(preparo.situacao);
      const comprovante = await motor.gerarComprovante({ ...preparo.entrada, minimo: minimoV2 });
      const r = await conferir(pedido, montarResposta(comprovante, 1), fontes({ "1": [V1, V2] }));
      expect(r.confirmado).toBe(false);
      expect(codigos(r)).toEqual([null, null, null, "MINIMO_DIFERENTE", null]);
      expect(r.avisos).toContain("VALOR_CORRIGIDO_DEPOIS");
    });

    it("pedido adulterado para dizer versão 2 sem refazer o código: recusado como adulterado", async () => {
      const adulterado = { ...pedido, versaoValor: 2, minimo: minimoV2.toString() };
      expect((await conferirPedido({ pedido: adulterado, fontes: fontes({ "1": [V1, V2] }) })).falha).toBe("PEDIDO_ADULTERADO");
    });

    it("e o comprovante honesto da versão 1 continua confirmado, com aviso", async () => {
      const r = await conferir(pedido, resposta, fontes({ "1": [V1, V2] }));
      expect(r.confirmado).toBe(true);
      expect(r.avisos).toEqual(["VALOR_CORRIGIDO_DEPOIS"]);
    });
  });

  // ---------- comprovante cortado ----------

  describe("comprovante cortado (link ou texto copiado pela metade)", () => {
    it("a prova do circuito tem sempre TAMANHO_PROVA bytes (14.656), e é isso que o núcleo confere", () => {
      expect(TAMANHO_PROVA).toBe(14_656);
      expect(TAMANHO_PROVA_BASE64).toBe(19_542);
      expect(resposta.prova.length).toBe(TAMANHO_PROVA_BASE64);
    });

    it("cortado em qualquer ponto depois de 'r1.': comprovante incompleto", () => {
      const texto = codificarResposta(resposta);
      const fimDaProva = texto.lastIndexOf(".");
      // Amostra de pontos, do cabeçalho até o fim da prova (o texto tem quase 20 mil caracteres).
      const cortes = [3, 5, 20, 60, 100, 150];
      for (let corte = 160; corte <= fimDaProva; corte += 997) cortes.push(corte);
      cortes.push(fimDaProva - 1, fimDaProva);
      for (const corte of cortes) {
        expect(codigoDeFormato(() => decodificarResposta(texto.slice(0, corte))), `corte em ${corte}`).toBe(
          "COMPROVANTE_INCOMPLETO",
        );
      }
    });

    it("cortado nos últimos algarismos (o mínimo): decodifica, mas nunca confirma; a primeira falha é a prova", async () => {
      // O texto termina no mínimo, em decimal: cortar o fim ainda deixa um número válido (outro número),
      // e o tamanho da prova não denuncia. A tela mostra PROVA_INVALIDA, que diz "se veio cortado, peça o inteiro".
      const texto = codificarResposta(resposta);
      const tamanhoDoMinimo = resposta.minimo.length;
      for (let tirar = 1; tirar < tamanhoDoMinimo; tirar++) {
        const cortada = decodificarResposta(texto.slice(0, texto.length - tirar));
        expect(cortada.minimo).toBe(resposta.minimo.slice(0, -tirar));
        const r = await conferir(pedido, cortada);
        expect(r.confirmado).toBe(false);
        expect(primeiraDefinitiva(r)).toBe("PROVA_INVALIDA");
      }
    }, 120_000);

    it.each([
      ["1 byte a menos, base64 ainda canônico", 2],
      ["base64 quebrado no fim", 4],
      ["só o começo da prova", 19_542 - 1024],
    ])("prova encurtada no JSON (%s): comprovante incompleto, conferido antes de decodificar", async (_nome, tirar) => {
      const curta = { ...resposta, prova: resposta.prova.slice(0, -tirar) };
      expect(codigoDeFormato(() => validarResposta(curta))).toBe("COMPROVANTE_INCOMPLETO");
      const r = await conferir(pedido, curta);
      expect(r.confirmado).toBe(false);
      expect(codigos(r)).toEqual(Array(5).fill("COMPROVANTE_INCOMPLETO"));
    });

    it("prova mais longa que a do circuito: ilegível, não incompleta", () => {
      expect(codigoDeFormato(() => validarResposta({ ...resposta, prova: resposta.prova + "AAAA" }))).toBe("TIPO_ERRADO");
    });

    it("lixo curto no lugar da prova: ilegível, não incompleto", () => {
      expect(codigoDeFormato(() => validarResposta({ ...resposta, prova: "@@@" }))).toBe("TIPO_ERRADO");
      expect(codigoDeFormato(() => validarResposta({ ...resposta, prova: "AA==" }))).toBe("TIPO_ERRADO");
    });
  });

  // ---------- campos a mais ----------

  describe("JSON com campos a mais", () => {
    it("campos desconhecidos na resposta são descartados e não mudam nada", async () => {
      const comExtras = JSON.parse(
        JSON.stringify({ ...resposta, minimoReal: "1", publicos: { minimo: "1" }, confirmado: true, saldo: "999" }),
      ) as Resposta;
      expect(validarResposta(comExtras)).toEqual(validarResposta(resposta));
      const r = await conferir(pedido, comExtras);
      expect(r.confirmado).toBe(true);
    });

    it("__proto__ no JSON não preenche campo que falta", async () => {
      const { minimo: _semMinimo, ...resto } = resposta;
      const texto = JSON.stringify({ ...resto, __proto__minimo: null }).replace('"__proto__minimo":null', `"__proto__":{"minimo":"${resposta.minimo}"}`);
      const atacada = JSON.parse(texto) as Resposta;
      expect(codigoDeFormato(() => validarResposta(atacada))).toBe("CAMPO_FALTANDO");
      const r = await conferir(pedido, atacada);
      expect(r.confirmado).toBe(false);
      expect(codigos(r)).toEqual(Array(5).fill("RESPOSTA_MALFORMADA"));
    });

    it("campos desconhecidos no pedido são descartados; o pedido continua conferindo", async () => {
      const comExtras = { ...pedido, minimoVerdadeiro: "1", valorBRL: "60000" } as unknown as Pedido;
      expect(validarPedido(comExtras)).toEqual(validarPedido(pedido));
      expect((await conferirPedido({ pedido: comExtras, fontes: fontes({ "1": [V1] }) })).ok).toBe(true);
    });
  });

  // ---------- base64 inválido ----------

  describe("base64 inválido na prova", () => {
    const comProva = (prova: string) => ({ ...resposta, prova });
    const casos: [string, (p: string) => string][] = [
      ["com preenchimento '='", (p) => p + "=="],
      ["no alfabeto padrão ('+' e '/')", (p) => p.replace(/-/g, "+").replace(/_/g, "/").replace(/^./, "+")],
      ["com quebra de linha no meio (texto copiado de mensagem)", (p) => p.slice(0, 500) + "\n" + p.slice(500)],
      ["com espaço no meio", (p) => p.slice(0, 500) + " " + p.slice(500)],
      ["com caractere fora do ASCII", (p) => p.slice(0, 500) + "é" + p.slice(501)],
      ["com bits de sobra no último caractere (forma não canônica)", (p) => p.slice(0, -1) + String.fromCharCode(p.charCodeAt(p.length - 1) ^ 1)],
      ["com tamanho que deixa 1 caractere sozinho", (p) => p + "AAA"], // 19.545 caracteres: resto 1 na divisão por 4
      ["vazia", () => ""],
    ];

    it.each(casos)("prova %s: recusada como resposta malformada, sem lançar", async (_nome, estragar) => {
      const estragada = comProva(estragar(resposta.prova));
      expect(estragada.prova).not.toBe(resposta.prova);
      expect(codigoDeFormato(() => validarResposta(estragada))).not.toBeNull();
      const r = await conferir(pedido, estragada);
      expect(r.confirmado).toBe(false);
      expect(codigos(r)).toEqual(Array(5).fill("RESPOSTA_MALFORMADA"));
    });
  });
});
