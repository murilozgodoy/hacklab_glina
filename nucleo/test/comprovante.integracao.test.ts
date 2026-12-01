// Ciclo completo do comprovante com prova real (seções 4.6, 6.3 e 8 do CLAUDE.md). Dono: B (Nader).
// Foto -> pedido -> link -> comprovante -> link -> conferência, e os casos que precisam ser recusados.
// A árvore de foto.ts é conferida contra o circuito compilado: se as duas divergirem, nada aqui passa.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { criarMotor, type Motor } from "../src/comprovante";
import { impressao, nullifier } from "../src/poseidon";
import { campoParaHex, grupoDeAnonimato, localizarNaFoto, raizDaFoto, validarFoto } from "../src/foto";
import {
  criarPedido,
  codificarPedido,
  decodificarPedido,
  codificarResposta,
  decodificarResposta,
  montarResposta,
  respostaParaComprovante,
  prepararEntrada,
} from "../src/pedido";
import {
  conferirFoto,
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
const UM_MILHAO = 1_000_000_000_000n;

// Oito cadeados fictícios. Maria tem 1.500 cotas (R$ 76.500 a R$ 51 por cota).
const SEGREDOS = [1001n, 1002n, 1003n, 1004n, 1005n, 1006n, 1007n, 1008n];
const COTAS_FOTO_1 = [1_500n, 150n, 25_000n, 80n, 2_300n, 20_000n, 1_200n, 31_000n];
const COTAS_FOTO_2 = [3_000n, 150n, 25_000n, 0n, 2_300n, 19_000n, 1_200n, 31_000n]; // outra data
const MARIA = 0; // 1.500 cotas: passa em R$ 60 mil
const PEQUENA = 1; // 150 cotas: não passa
const GRANDE = 2; // 25.000 cotas: passa em mais de R$ 1 milhão

const V1: ValorPublicado = {
  versao: 1,
  dataISO: "2026-11-30",
  precoCotaUSD6: "10200000",
  cambioBRLporUSD6: "5000000",
  corrigido: false,
};
const V2: ValorPublicado = { ...V1, versao: 2, precoCotaUSD6: "10250000", corrigido: true };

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

function codigos(r: ResultadoConferencia): (string | null)[] {
  return r.checagens.map((c) => c.codigo);
}

describe("comprovante de ponta a ponta, com prova real", () => {
  let motor: Motor;
  let foto1: Foto;
  let foto2: Foto;
  let raiz1: bigint;
  let raiz2: bigint;
  let dadosDasFontes: { raizes: Record<string, string>; valores: Record<string, ValorPublicado[]> };

  // O pedido da imobiliária e a resposta honesta da Maria, usados em vários testes.
  let pedido: Pedido;
  let resposta: Resposta;

  const fontes = () => fontesDeDados(dadosDasFontes);

  async function gerar(segredo: bigint, foto: Foto, p: Pedido): Promise<Resposta> {
    const preparo = await prepararEntrada({ segredo, foto, pedido: p });
    if (preparo.situacao !== "PRONTO") throw new Error(`não está pronto: ${preparo.situacao}`);
    return montarResposta(await motor.gerarComprovante(preparo.entrada), p.snapshotId);
  }

  function conferir(p: Pedido, r: Resposta, f = fontes(), nullifiers = criarRegistroEmMemoria()) {
    return conferirResposta({ pedido: p, resposta: r, motor, fontes: f, nullifiers });
  }

  beforeAll(async () => {
    motor = await criarMotor(circuito);
    foto1 = await montarFoto(1, COTAS_FOTO_1, "2026-11-30");
    foto2 = await montarFoto(2, COTAS_FOTO_2, "2026-12-01");
    raiz1 = await raizDaFoto(foto1);
    raiz2 = await raizDaFoto(foto2);
    dadosDasFontes = {
      raizes: { "1": campoParaHex(raiz1), "2": campoParaHex(raiz2) },
      valores: { "1": [V1], "2": [{ ...V1, dataISO: "2026-12-01" }] },
    };
    pedido = await criarPedido({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, snapshotId: 1, valor: V1 });
    resposta = await gerar(SEGREDOS[MARIA]!, foto1, pedido);
  }, 120_000);

  afterAll(async () => {
    await motor?.destruir();
  });

  it("ciclo completo: pedido -> link -> comprovante -> link -> confirmado", async () => {
    // 1. Quem pede (imobiliária) cria o pedido e manda o link.
    const valor = await fontes().valor(1, (await fontes().versaoAtual(1))!);
    const pedidoCriado = await criarPedido({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, snapshotId: 1, valor: valor! });
    expect(pedidoCriado.minimo).toBe("1176470589");
    const linkDoPedido = codificarPedido(pedidoCriado);

    // 2. A investidora abre o link, confere o pedido e a foto, e gera o comprovante no aparelho.
    const pedidoRecebido = decodificarPedido(linkDoPedido);
    expect(pedidoRecebido).toEqual(pedidoCriado);
    expect(await conferirPedido({ pedido: pedidoRecebido, fontes: fontes() })).toMatchObject({ ok: true });

    const fotoBaixada = validarFoto(JSON.parse(JSON.stringify(foto1)));
    expect(await conferirFoto(fotoBaixada, await fontes().raizPublicada(pedidoRecebido.snapshotId))).toBe(true);
    expect(grupoDeAnonimato(fotoBaixada, BigInt(pedidoRecebido.minimo))).toBe(6);

    const preparo = await prepararEntrada({ segredo: SEGREDOS[MARIA]!, foto: fotoBaixada, pedido: pedidoRecebido });
    expect(preparo.situacao).toBe("PRONTO");
    if (preparo.situacao !== "PRONTO") return;
    expect(preparo.entrada.saldo).toBe(1_500n * COTA);

    const inicio = performance.now();
    const comprovante = await motor.gerarComprovante(preparo.entrada);
    const msGerar = Math.round(performance.now() - inicio);
    const linkDaResposta = codificarResposta(montarResposta(comprovante, pedidoRecebido.snapshotId));

    // 3. Quem pediu abre o link de volta e confere.
    const respostaRecebida = decodificarResposta(linkDaResposta);
    const inicioConferir = performance.now();
    const resultado = await conferir(pedidoCriado, respostaRecebida);
    const msConferir = Math.round(performance.now() - inicioConferir);
    console.log(
      `[medida] gerar: ${msGerar} ms; conferir: ${msConferir} ms; prova: ${comprovante.prova.length} bytes; ` +
        `link do pedido: ${linkDoPedido.length} caracteres; link da resposta: ${linkDaResposta.length} caracteres`,
    );

    expect(resultado.confirmado).toBe(true);
    expect(resultado.checagens.map((c) => [c.item, c.ok])).toEqual([
      ["PROVA", true],
      ["RAIZ", true],
      ["DESAFIO", true],
      ["MINIMO", true],
      ["NULLIFIER", true],
    ]);
    expect(resultado.avisos).toEqual([]);
    expect(resultado.dados).toMatchObject({
      motivo: "ALUGUEL",
      valorBRL6: SESSENTA_MIL,
      dataISO: "2026-11-30",
      minimo: 1_176_470_589n,
    });

    // A resposta não leva o saldo, a posição nem a impressão: só raiz, mínimo, código, nullifier e prova.
    expect(Object.keys(respostaRecebida).sort()).toEqual(
      ["desafio", "minimo", "nullifier", "prova", "raiz", "snapshotId", "versaoCircuito"].sort(),
    );
    expect(respostaRecebida.nullifier).toBe(
      campoParaHex(await nullifier(SEGREDOS[MARIA]!, BigInt(pedidoCriado.desafio))),
    );
  }, 120_000);

  it("investidor qualificado: 25.000 cotas comprovam mais de R$ 1 milhão", async () => {
    const p = await criarPedido({ motivo: "INVESTIDOR_QUALIFICADO", valorBRL6: UM_MILHAO, snapshotId: 1, valor: V1 });
    expect(p.minimo).toBe("19607843138");
    const r = await conferir(p, await gerar(SEGREDOS[GRANDE]!, foto1, p));
    expect(r.confirmado).toBe(true);
    expect(r.dados?.estrito).toBe(true);
    // a Maria, com 1.500 cotas, nem chega a gerar
    expect((await prepararEntrada({ segredo: SEGREDOS[MARIA]!, foto: foto1, pedido: p })).situacao).toBe(
      "SALDO_INSUFICIENTE",
    );
  }, 120_000);

  it("recusa: raiz não publicada on-chain", async () => {
    const semRaiz = fontesDeDados({ raizes: {}, valores: dadosDasFontes.valores });
    const r = await conferir(pedido, resposta, semRaiz);
    expect(r.confirmado).toBe(false);
    expect(codigos(r)).toEqual([null, "RAIZ_NAO_PUBLICADA", null, null, null]);
  }, 120_000);

  it("recusa: comprovante feito com a foto de outra data", async () => {
    // A prova é válida, mas contra a raiz da foto 2. O pedido é sobre a foto 1.
    const preparo = await prepararEntrada({
      segredo: SEGREDOS[MARIA]!,
      foto: { ...foto2, snapshotId: 1 }, // a investidora troca a foto no próprio aparelho
      pedido,
    });
    if (preparo.situacao !== "PRONTO") throw new Error(preparo.situacao);
    expect(preparo.entrada.raiz).toBe(raiz2);
    const comprovante = await motor.gerarComprovante(preparo.entrada);

    const dizendoFoto1 = await conferir(pedido, montarResposta(comprovante, 1));
    expect(dizendoFoto1.confirmado).toBe(false);
    expect(codigos(dizendoFoto1)).toEqual([null, "RAIZ_DIFERENTE", null, null, null]);

    const dizendoFoto2 = await conferir(pedido, montarResposta(comprovante, 2));
    expect(dizendoFoto2.confirmado).toBe(false);
    expect(codigos(dizendoFoto2)).toEqual([null, "SNAPSHOT_DIFERENTE", null, null, null]);

    // sem trocar o snapshotId, prepararEntrada já avisa
    expect((await prepararEntrada({ segredo: SEGREDOS[MARIA]!, foto: foto2, pedido })).situacao).toBe(
      "FOTO_DE_OUTRA_DATA",
    );
  }, 120_000);

  it("recusa: investidor adultera a própria foto para aumentar o saldo", async () => {
    const impressaoPequena = campoParaHex(await impressao(SEGREDOS[PEQUENA]!));
    const adulterada: Foto = {
      ...foto1,
      folhas: foto1.folhas.map(([imp, saldo]) => [imp, imp === impressaoPequena ? (1_500n * COTA).toString() : saldo]),
    };
    // foto adulterada (um saldo trocado) é recusada: a raiz recalculada não bate com a on-chain
    expect(await conferirFoto(adulterada, raiz1)).toBe(false);
    expect(await conferirFoto(foto1, raiz1)).toBe(true);

    // e se ele gerar o comprovante assim mesmo, quem verifica recusa pela raiz
    const r = await conferir(pedido, await gerar(SEGREDOS[PEQUENA]!, adulterada, pedido));
    expect(r.confirmado).toBe(false);
    expect(codigos(r)).toEqual([null, "RAIZ_DIFERENTE", null, null, null]);
  }, 120_000);

  it("recusa: resposta reapresentada com outro código de pedido", async () => {
    // Outra imobiliária faz o mesmo pedido. O comprovante feito para a primeira não serve.
    const outroPedido = await criarPedido({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, snapshotId: 1, valor: V1 });
    expect(outroPedido.desafio).not.toBe(pedido.desafio);

    const reaproveitada = await conferir(outroPedido, resposta);
    expect(reaproveitada.confirmado).toBe(false);
    expect(codigos(reaproveitada)).toEqual([null, null, "DESAFIO_DIFERENTE", null, null]);

    // trocar o código na resposta, sem refazer a prova, quebra a prova
    const comCodigoTrocado = await conferir(outroPedido, { ...resposta, desafio: outroPedido.desafio });
    expect(comCodigoTrocado.confirmado).toBe(false);
    expect(codigos(comCodigoTrocado)).toEqual(["PROVA_INVALIDA", null, null, null, null]);
  }, 120_000);

  it("recusa: mínimo menor que o recalculado por quem verifica", async () => {
    // Quem tem 150 cotas não chega a R$ 60 mil...
    expect(await prepararEntrada({ segredo: SEGREDOS[PEQUENA]!, foto: foto1, pedido })).toEqual({
      situacao: "SALDO_INSUFICIENTE",
      saldo: 150n * COTA,
      minimo: 1_176_470_589n,
    });
    // ...então adultera o pedido no próprio aparelho: mesmo código, mínimo de 100 cotas.
    const adulterado: Pedido = { ...pedido, minimo: (100n * COTA).toString() };
    const respostaFrouxa = await gerar(SEGREDOS[PEQUENA]!, foto1, adulterado);
    expect(await motor.verificarComprovante(respostaParaComprovante(respostaFrouxa))).toBe(true); // a prova em si vale

    const r = await conferir(pedido, respostaFrouxa);
    expect(r.confirmado).toBe(false);
    expect(codigos(r)).toEqual([null, null, null, "MINIMO_DIFERENTE", null]);

    // dizer na resposta que o mínimo era o certo, sem refazer a prova, quebra a prova
    const mentindo = await conferir(pedido, { ...respostaFrouxa, minimo: pedido.minimo });
    expect(codigos(mentindo)).toEqual(["PROVA_INVALIDA", null, null, null, null]);

    // e se o pedido guardado por quem verifica for adulterado, também recusa
    const r2 = await conferir(adulterado, respostaFrouxa);
    expect(r2.confirmado).toBe(false);
    expect(codigos(r2)).toEqual([null, null, null, "MINIMO_DO_PEDIDO_DIFERENTE", null]);
  }, 120_000);

  it("nullifier repetido no mesmo pedido é sinalizado; a mesma pessoa gera sempre o mesmo", async () => {
    const nullifiers = criarRegistroEmMemoria();
    const primeira = await conferir(pedido, resposta, fontes(), nullifiers);
    expect(primeira.confirmado).toBe(true);
    expect(primeira.avisos).toEqual([]);

    // A Maria gera de novo para o mesmo pedido: outra prova, mesmo nullifier.
    const deNovo = await gerar(SEGREDOS[MARIA]!, foto1, pedido);
    expect(deNovo.nullifier).toBe(resposta.nullifier);
    const segunda = await conferir(pedido, deNovo, fontes(), nullifiers);
    expect(segunda.confirmado).toBe(true);
    expect(segunda.avisos).toEqual(["NULLIFIER_REPETIDO"]);

    // Outra pessoa respondendo ao mesmo pedido tem outro nullifier: sem aviso.
    const outraPessoa = await gerar(SEGREDOS[GRANDE]!, foto1, pedido);
    expect(outraPessoa.nullifier).not.toBe(resposta.nullifier);
    expect((await conferir(pedido, outraPessoa, fontes(), nullifiers)).avisos).toEqual([]);
  }, 120_000);

  it("recusa: preço e câmbio ausentes para a data", async () => {
    const semPreco = fontesDeDados({ raizes: dadosDasFontes.raizes, valores: {} });
    const r = await conferir(pedido, resposta, semPreco);
    expect(r.confirmado).toBe(false);
    expect(codigos(r)).toEqual([null, null, null, "VALOR_AUSENTE", null]);
    // quem pede também não consegue criar pedido sem preço
    await expect(
      criarPedido({ motivo: "ALUGUEL", valorBRL6: SESSENTA_MIL, snapshotId: 1, valor: (await semPreco.valor(1, 1))! }),
    ).rejects.toMatchObject({ codigo: "PRECO_AUSENTE" });
  }, 120_000);

  it("correção do preço publicada depois do pedido: aceita o comprovante honesto e avisa", async () => {
    const corrigidas = fontesDeDados({ raizes: dadosDasFontes.raizes, valores: { "1": [V1, V2] } });
    const r = await conferir(pedido, resposta, corrigidas);
    expect(r.confirmado).toBe(true);
    expect(r.avisos).toEqual(["VALOR_CORRIGIDO_DEPOIS"]);
    expect(r.dados).toMatchObject({ versaoValor: 1, versaoAtual: 2, precoCotaUSD6: 10_200_000n });
  }, 120_000);

  it("quem sabe a impressão, o saldo e a posição, mas não o segredo, não consegue gerar", async () => {
    // Tudo isto é público: a impressão está no contrato, e o saldo, a posição e o caminho saem da foto.
    const impressaoDaMaria = await impressao(SEGREDOS[MARIA]!);
    const posicao = (await localizarNaFoto(foto1, impressaoDaMaria))!;
    expect(posicao.saldo).toBe(1_500n * COTA);
    const publico = {
      saldo: posicao.saldo,
      indice: posicao.indice,
      caminho: posicao.caminho,
      raiz: posicao.raiz,
      minimo: BigInt(pedido.minimo),
      desafio: BigInt(pedido.desafio),
    };
    for (const chute of [impressaoDaMaria, 0n, 1n, SEGREDOS[PEQUENA]!]) {
      await expect(motor.gerarComprovante({ ...publico, segredo: chute })).rejects.toThrow(/cadeado fora da foto/);
    }
    // pelo caminho normal, o segredo errado nem acha o cadeado
    expect(await prepararEntrada({ segredo: impressaoDaMaria, foto: foto1, pedido })).toEqual({
      situacao: "CADEADO_FORA_DA_FOTO",
    });
    // com o segredo certo, os mesmos dados públicos geram
    const c = await motor.gerarComprovante({ ...publico, segredo: SEGREDOS[MARIA]! });
    expect(await motor.verificarComprovante(c)).toBe(true);
  }, 120_000);

  it("recusa: prova alterada em 1 caractere no link", async () => {
    const texto = codificarResposta(resposta);
    const posicaoDaProva = texto.indexOf(resposta.prova) + 1000;
    const trocado = texto[posicaoDaProva] === "A" ? "B" : "A";
    const adulterado = texto.slice(0, posicaoDaProva) + trocado + texto.slice(posicaoDaProva + 1);
    const r = await conferir(pedido, decodificarResposta(adulterado));
    expect(r.confirmado).toBe(false);
    expect(codigos(r)).toEqual(["PROVA_INVALIDA", null, null, null, null]);
  }, 120_000);
});
