// montarFoto: lista "carteira -> cadeado e saldo" -> foto pública (seção 6.3) e raiz.
// Regras: só carteira com cadeado e saldo maior que zero (ADR 0023), folhas em ordem de
// impressão como inteiro, no máximo 256. A foto sai no formato que o validarFoto aceita.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { montarArvore, raiz as raizDaArvore } from "../src/arvore";
import { campoParaHex, localizarNaFoto, raizDaFoto, validarFoto } from "../src/foto";
import { impressao } from "../src/poseidon";
import { montarCache } from "../src/cache";
import { fontesDeDados } from "../src/conferencia";
import { ErroSnapshot, FAIXAS_DA_DEMO, auditarFoto, diaEmBrasilia, fotoDoCache, gruposPorFaixa, montarFoto, type EntradaDaFoto } from "../src/snapshot";
import type { Cache, Endereco } from "../src/tipos";
import { ANA, ESTRANHO, EXPLORADOR, JOAO, MARIA, REF, cotas, emissao } from "./apoio/fabrica";

const OUTRA = `0x${"d4".repeat(20)}` as Endereco;
const cadeado = async (segredo: bigint) => campoParaHex(await impressao(segredo));

async function entrada(mudancas: Partial<EntradaDaFoto> = {}): Promise<EntradaDaFoto> {
  return {
    snapshotId: 1,
    bloco: 9_500_000,
    dataISO: "2026-12-02",
    carteiras: {
      [MARIA]: { saldo: 1_500_000_000n, impressao: await cadeado(11n) },
      [JOAO]: { saldo: 150_000_000n, impressao: await cadeado(22n) },
      [ANA]: { saldo: 25_000_000_000n, impressao: await cadeado(33n) },
      [ESTRANHO]: { saldo: 40_000_000n, impressao: null }, // sem cadeado
      [OUTRA]: { saldo: 0n, impressao: await cadeado(44n) }, // cadeado, mas sem cotas
    },
    ...mudancas,
  };
}

describe("montarFoto", () => {
  it("só entram carteiras com cadeado e saldo maior que zero, em ordem de impressão", async () => {
    const { foto, raiz, raizHex, fora } = await montarFoto(await entrada());

    expect(foto).toMatchObject({ snapshotId: 1, bloco: 9_500_000, dataISO: "2026-12-02", profundidade: 8 });
    const esperadas = [
      [await cadeado(11n), "1500000000"],
      [await cadeado(22n), "150000000"],
      [await cadeado(33n), "25000000000"],
    ].sort((a, b) => (BigInt(a[0]!) < BigInt(b[0]!) ? -1 : 1));
    expect(foto.folhas).toEqual(esperadas);
    expect(fora).toEqual([
      { carteira: OUTRA, motivo: "SALDO_ZERO" },
      { carteira: ESTRANHO, motivo: "SEM_CADEADO" },
    ]);

    // É a foto que o resto do sistema aceita, com a mesma raiz por dois caminhos independentes.
    expect(validarFoto(foto)).toEqual(foto);
    expect(await raizDaFoto(foto)).toBe(raiz);
    const arvore = await montarArvore(esperadas.map(([i, s]) => ({ impressao: BigInt(i!), saldo: BigInt(s!) })));
    expect(raizDaArvore(arvore)).toBe(raiz);
    expect(raizHex).toBe(campoParaHex(raiz));
  });

  it("quem tem o segredo acha a própria linha na foto, com o saldo certo", async () => {
    const { foto, raiz } = await montarFoto(await entrada());
    const posicao = await localizarNaFoto(foto, await impressao(22n));
    expect(posicao).toMatchObject({ saldo: 150_000_000n, raiz });
    expect(posicao!.caminho).toHaveLength(8);
    expect(await localizarNaFoto(foto, await impressao(44n))).toBeNull(); // saldo zero ficou fora
  });

  it("a ordem das carteiras e as maiúsculas da impressão não mudam a foto", async () => {
    const e = await entrada();
    const invertida = Object.fromEntries(
      Object.entries(e.carteiras)
        .reverse()
        .map(([carteira, c]) => [carteira.toUpperCase().replace("0X", "0x"), { ...c, impressao: c.impressao?.toUpperCase().replace("0X", "0x") ?? null }]),
    );
    expect(await montarFoto({ ...e, carteiras: invertida })).toEqual(await montarFoto(e));
  });

  it("impressão inválida, fora do campo ou repetida fica fora, sem derrubar a foto dos outros", async () => {
    const e = await entrada();
    const repetida = await cadeado(22n);
    const { foto, fora } = await montarFoto({
      ...e,
      carteiras: {
        [MARIA]: e.carteiras[MARIA]!,
        [JOAO]: { saldo: 1n, impressao: repetida },
        [ANA]: { saldo: 2n, impressao: repetida },
        [ESTRANHO]: { saldo: 3n, impressao: "0x1234" },
        [OUTRA]: { saldo: 4n, impressao: `0x${"ff".repeat(32)}` },
        [`0x${"d5".repeat(20)}`]: { saldo: 5n, impressao: `0x${"00".repeat(32)}` },
        [`0x${"d6".repeat(20)}`]: { saldo: 2n ** 64n, impressao: await cadeado(55n) },
      },
    });
    expect(foto.folhas).toEqual([[await cadeado(11n), "1500000000"]]);
    expect(Object.fromEntries(fora.map((f) => [f.carteira, f.motivo]))).toEqual({
      [JOAO]: "IMPRESSAO_REPETIDA",
      [ANA]: "IMPRESSAO_REPETIDA",
      [ESTRANHO]: "IMPRESSAO_INVALIDA",
      [OUTRA]: "IMPRESSAO_INVALIDA",
      [`0x${"d5".repeat(20)}`]: "IMPRESSAO_INVALIDA",
      [`0x${"d6".repeat(20)}`]: "SALDO_INVALIDO",
    });
  });

  it("256 cadeados cabem; 257 não, e o snapshot recusa", async () => {
    const carteiras = (n: number) =>
      Object.fromEntries(
        Array.from({ length: n }, (_, i) => [
          `0x${(i + 1).toString(16).padStart(40, "0")}`,
          { saldo: BigInt(i + 1), impressao: campoParaHex(BigInt(1000 + i)) },
        ]),
      );
    const cheia = await montarFoto({ ...(await entrada()), carteiras: carteiras(256) });
    expect(cheia.foto.folhas).toHaveLength(256);
    await expect(montarFoto({ ...(await entrada()), carteiras: carteiras(257) })).rejects.toMatchObject({
      name: "ErroSnapshot",
      codigo: "CADEADOS_DEMAIS",
    });
  });

  it("sem nenhuma carteira para entrar, recusa (o contrato não aceita foto vazia)", async () => {
    const erro = await montarFoto({ ...(await entrada()), carteiras: { [ESTRANHO]: { saldo: 5n, impressao: null } } }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroSnapshot);
    expect((erro as ErroSnapshot).codigo).toBe("FOTO_VAZIA");
  });
});

describe("fotoDoCache", () => {
  const cache = JSON.parse(readFileSync(new URL("../../web/public/dev/cache.json", import.meta.url), "utf8")) as Cache;
  const fotoDev = validarFoto(JSON.parse(readFileSync(new URL("../../web/public/dev/foto-1.json", import.meta.url), "utf8")));

  it("usa o saldo do contrato e o cadeado de cada carteira do cache, no bloco final do cache", async () => {
    const { foto, fora } = await fotoDoCache(cache, { snapshotId: 1, dataISO: "2026-11-30" });
    expect(foto.bloco).toBe(cache.blocoFinal);
    expect(foto.folhas).toHaveLength(3);
    // as três carteiras de exemplo saem iguais às linhas da foto de desenvolvimento do dev-foto
    for (const folha of foto.folhas) expect(fotoDev.folhas).toContainEqual(folha);
    expect(fora.map((f) => f.motivo).sort()).toEqual(["SEM_CADEADO", "SEM_CADEADO"]);
  });

  it("carteira bloqueada fica fora da foto, como a tela /cota, que não oferece o comprovante a ela", async () => {
    const [carteira, estado] = Object.entries(cache.carteiras).find(([, c]) => c.impressao !== null)!;
    const comBloqueio: Cache = { ...cache, carteiras: { ...cache.carteiras, [carteira]: { ...estado, bloqueada: true } } };
    const { foto, fora } = await fotoDoCache(comBloqueio, { snapshotId: 1, dataISO: "2026-11-30" });
    expect(foto.folhas).toHaveLength(2);
    expect(foto.folhas.map(([impressao]) => impressao)).not.toContain(estado.impressao);
    expect(fora).toContainEqual({ carteira, motivo: "BLOQUEADA" });
  });

  it("saldo divergente em QUALQUER carteira recusa a foto, mesmo sem cadeado: histórico que não fecha pode esconder outra carteira", async () => {
    const [carteira, estado] = Object.entries(cache.carteiras).find(([, c]) => c.impressao === null)!;
    const adulterado: Cache = { ...cache, carteiras: { ...cache.carteiras, [carteira]: { ...estado, consistente: false } } };
    await expect(fotoDoCache(adulterado, { snapshotId: 1, dataISO: "2026-11-30" })).rejects.toMatchObject({
      codigo: "SALDO_DIVERGENTE",
    });
  });

  it("não tira foto de carteira com saldo divergente", async () => {
    const [carteira, estado] = Object.entries(cache.carteiras).find(([, c]) => c.impressao !== null)!;
    const adulterado: Cache = { ...cache, carteiras: { ...cache.carteiras, [carteira]: { ...estado, consistente: false } } };
    await expect(fotoDoCache(adulterado, { snapshotId: 1, dataISO: "2026-11-30" })).rejects.toMatchObject({
      codigo: "SALDO_DIVERGENTE",
    });
  });
});

describe("gruposPorFaixa", () => {
  const fotoDev = validarFoto(JSON.parse(readFileSync(new URL("../../web/public/dev/foto-1.json", import.meta.url), "utf8")));
  const preco = { precoCotaUSD6: 10_200_000n, cambioBRLporUSD6: 5_000_000n };

  it("conta quantos cadeados da foto alcançam cada valor usado na demo", () => {
    // Os mesmos números que o dev-foto.ts garante: 11 com pelo menos R$ 60 mil e 6 com mais de R$ 1 milhão.
    expect(gruposPorFaixa(fotoDev, preco)).toEqual([
      { faixa: "PELO_MENOS_60_MIL", valorBRL6: 60_000_000_000n, estrito: false, minimo: 1_176_470_589n, cadeados: 11, pequeno: false },
      { faixa: "MAIS_DE_1_MILHAO", valorBRL6: 1_000_000_000_000n, estrito: true, minimo: 19_607_843_138n, cadeados: 6, pequeno: false },
    ]);
    expect(FAIXAS_DA_DEMO.map((f) => f.faixa)).toEqual(["PELO_MENOS_60_MIL", "MAIS_DE_1_MILHAO"]);
  });

  it("grupo com menos de 5 cadeados é marcado como pequeno, mesmo com a foto cheia", () => {
    // Com a cota valendo dez vezes menos, quase ninguém passa de R$ 1 milhão.
    const barato = { precoCotaUSD6: 1_020_000n, cambioBRLporUSD6: 5_000_000n };
    const grupos = gruposPorFaixa(fotoDev, barato);
    expect(fotoDev.folhas.length).toBeGreaterThanOrEqual(5);
    expect(grupos[1]).toMatchObject({ faixa: "MAIS_DE_1_MILHAO", cadeados: 0, pequeno: true });
  });
});

describe("diaEmBrasilia", () => {
  it("a data da foto é o dia em Brasília do bloco, não o dia em UTC", () => {
    expect(diaEmBrasilia(Date.UTC(2026, 11, 2, 1, 30) / 1000)).toBe("2026-12-01"); // 22h30 de 01/12 em Brasília
    expect(diaEmBrasilia(Date.UTC(2026, 11, 2, 3, 0) / 1000)).toBe("2026-12-02"); // meia-noite em Brasília
    expect(diaEmBrasilia(Date.UTC(2026, 11, 2, 15, 0) / 1000)).toBe("2026-12-02");
  });
});

describe("auditarFoto", () => {
  const ler = (nome: string) => JSON.parse(readFileSync(new URL(`../../web/public/dev/${nome}`, import.meta.url), "utf8"));
  const fotoDev = ler("foto-1.json");
  const fontes = fontesDeDados(ler("fontes.json"));

  it("raiz recalculada igual à publicada: aprovada (N de N com os dados de desenvolvimento)", async () => {
    const auditoria = await auditarFoto({ foto: fotoDev, raizPublicada: await fontes.raizPublicada(1) });
    expect(auditoria).toMatchObject({ snapshotId: 1, folhas: fotoDev.folhas.length, raizBate: true, refeita: null, aprovada: true });
    expect(auditoria.raizCalculada).toBe(ler("fontes.json").raizes["1"]);
    expect(auditoria.raizPublicada).toBe(auditoria.raizCalculada);
  });

  it("foto adulterada (um saldo trocado) é reprovada: a raiz não bate", async () => {
    const adulterada = { ...fotoDev, folhas: fotoDev.folhas.map((f: [string, string], i: number) => (i === 0 ? [f[0], "999"] : f)) };
    const auditoria = await auditarFoto({ foto: adulterada, raizPublicada: await fontes.raizPublicada(1) });
    expect(auditoria).toMatchObject({ raizBate: false, aprovada: false });
  });

  it("sem raiz publicada para a foto: reprovada", async () => {
    const auditoria = await auditarFoto({ foto: fotoDev, raizPublicada: await fontes.raizPublicada(2) });
    expect(auditoria).toMatchObject({ raizPublicada: null, raizBate: false, aprovada: false });
  });

  describe("o que acompanha a raiz também é conferido", () => {
    const publicada = { bloco: fotoDev.bloco as number, nFolhas: fotoDev.folhas.length as number };
    const esperado = { snapshotId: 1, dataISO: fotoDev.dataISO as string };

    it("número, bloco, quantidade de linhas e data iguais ao contrato: aprovada, sem diferenças", async () => {
      const a = await auditarFoto({ foto: fotoDev, raizPublicada: await fontes.raizPublicada(1), publicada, esperado });
      expect(a.diferencas).toEqual([]);
      expect(a.aprovada).toBe(true);
    });

    it("arquivo com outro número de foto, outro bloco ou outra data: a raiz bate, mas a foto é reprovada", async () => {
      // A raiz só cobre as linhas. Bloco e data errados no arquivo fariam o comprovante mostrar outra data.
      const raizPublicada = await fontes.raizPublicada(1);
      for (const [campo, valor] of [["snapshotId", 7], ["bloco", 1], ["dataISO", "2031-01-01"]] as const) {
        const a = await auditarFoto({ foto: { ...fotoDev, [campo]: valor }, raizPublicada, publicada, esperado });
        expect(a.raizBate, campo).toBe(true);
        expect(a.diferencas.map((d) => d.campo), campo).toEqual([campo]);
        expect(a.aprovada, campo).toBe(false);
      }
    });

    it("quantidade de linhas diferente da publicada no contrato: reprovada", async () => {
      const a = await auditarFoto({
        foto: fotoDev,
        raizPublicada: await fontes.raizPublicada(1),
        publicada: { ...publicada, nFolhas: publicada.nFolhas + 1 },
      });
      expect(a.diferencas).toEqual([{ campo: "nFolhas", naFoto: String(publicada.nFolhas), esperado: String(publicada.nFolhas + 1) }]);
      expect(a.aprovada).toBe(false);
    });
  });

  describe("refazendo a foto a partir do cache", () => {
    const IMP_MARIA = campoParaHex(123n);
    const IMP_JOAO = campoParaHex(456n);
    const cache = montarCache({
      rede: { chainId: 11155111, nome: "Sepolia", explorador: EXPLORADOR },
      contratos: { cotaToken: `0x${"70".repeat(20)}`, cadeados: `0x${"71".repeat(20)}`, valorCota: `0x${"72".repeat(20)}` },
      blocoInicial: 5,
      blocoFinal: 20,
      geradoEm: "2026-12-02T18:00:00Z",
      eventos: [
        ...emissao({ tx: 1, bloco: 10, logIndex: 0, para: MARIA, quantidade: cotas(100), ref: REF }),
        ...emissao({ tx: 2, bloco: 11, logIndex: 0, para: JOAO, quantidade: cotas(50), ref: REF }),
      ],
      saldosOnChain: { [MARIA]: 100_000_000n, [JOAO]: 50_000_000n },
      impressoes: { [MARIA]: IMP_MARIA, [JOAO]: IMP_JOAO },
    });

    it("mesmas linhas e mesma raiz: aprovada", async () => {
      const { foto, raiz } = await fotoDoCache(cache, { snapshotId: 1, dataISO: "2026-12-02" });
      const auditoria = await auditarFoto({ foto, raizPublicada: raiz, cache });
      expect(auditoria.refeita).toEqual({ igual: true, faltando: [], sobrando: [] });
      expect(auditoria.aprovada).toBe(true);
    });

    it("foto bem formada e com a raiz dela publicada, mas com um saldo trocado: reprovada, e diz qual linha", async () => {
      const honesta = (await fotoDoCache(cache, { snapshotId: 1, dataISO: "2026-12-02" })).foto;
      const trocada = { ...honesta, folhas: honesta.folhas.map((f) => (f[0] === IMP_JOAO ? [f[0], "50000001"] : f)) as [string, string][] };
      const auditoria = await auditarFoto({ foto: trocada, raizPublicada: await raizDaFoto(trocada), cache });
      expect(auditoria.raizBate).toBe(true); // a raiz é a da foto trocada: só refazendo se descobre
      expect(auditoria.refeita).toEqual({
        igual: false,
        faltando: [[IMP_JOAO, "50000000"]],
        sobrando: [[IMP_JOAO, "50000001"]],
      });
      expect(auditoria.aprovada).toBe(false);
    });

    it("maiúsculas no hexadecimal da foto não fazem a comparação linha a linha falhar", async () => {
      const { foto, raiz } = await fotoDoCache(cache, { snapshotId: 1, dataISO: "2026-12-02" });
      const maiuscula = { ...foto, folhas: foto.folhas.map(([i, saldo]) => [`0x${i.slice(2).toUpperCase()}`, saldo]) };
      const auditoria = await auditarFoto({ foto: maiuscula, raizPublicada: raiz, cache });
      expect(auditoria.refeita).toEqual({ igual: true, faltando: [], sobrando: [] });
      expect(auditoria.aprovada).toBe(true);
    });

    it("cache de outro bloco não serve para refazer a foto", async () => {
      const { foto, raiz } = await fotoDoCache(cache, { snapshotId: 1, dataISO: "2026-12-02" });
      await expect(auditarFoto({ foto, raizPublicada: raiz, cache: { ...cache, blocoFinal: 21 } })).rejects.toMatchObject({
        codigo: "BLOCO_DIFERENTE",
      });
    });
  });
});
