// Cache de desenvolvimento gerado por scripts/dev-cache.ts em web/public/dev/cache.json. Dono: C (Murilo).
// Se este teste falhar por arquivo ausente ou desatualizado: npm run dev-cache -w scripts
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { montarCache } from "../src/cache";
import { campoParaHex, hexParaCampo, validarFoto } from "../src/foto";
import { impressao } from "../src/poseidon";
import { traduzir } from "../src/tradutor";
import type { Cache, Endereco } from "../src/tipos";

function ler(nome: string) {
  return JSON.parse(readFileSync(new URL(`../../web/public/dev/${nome}`, import.meta.url), "utf8"));
}

type Exemplo = { rotulo: string; carteira: Endereco; segredo: string; saldo: string };

describe("cache de desenvolvimento (web/public/dev/cache.json)", () => {
  const arquivo = ler("cache.json") as Cache & { aviso: string };
  const exemplos = ler("exemplos.json").exemplos as Exemplo[];
  const foto = validarFoto(ler("foto-1.json"));

  it("diz que é fictício", () => {
    expect(arquivo.aviso).toBe("DADOS DE DESENVOLVIMENTO, FICTÍCIOS");
  });

  it("as carteiras de exemplo terminam com o saldo e o cadeado da foto de desenvolvimento", async () => {
    expect(exemplos).toHaveLength(3);
    for (const e of exemplos) {
      const carteira = arquivo.carteiras[e.carteira];
      const cadeado = campoParaHex(await impressao(hexParaCampo(e.segredo)!));
      expect(carteira, e.rotulo).toMatchObject({
        saldoOnChain: e.saldo,
        saldoReconstruido: e.saldo,
        consistente: true,
        impressao: cadeado,
      });
      expect(foto.folhas, e.rotulo).toContainEqual([cadeado, e.saldo]);
    }
  });

  it("a linha do tempo de cada carteira termina no saldo dela", () => {
    for (const [carteira, estado] of Object.entries(arquivo.carteiras)) {
      const frases = traduzir(arquivo.eventos, { carteira, explorador: arquivo.rede.explorador });
      expect(frases.length, carteira).toBeGreaterThan(0);
      const comSaldo = frases.filter((f) => f.params["saldoDepois"] !== undefined);
      const ultimo = comSaldo[comSaldo.length - 1]!.params["saldoDepois"]!;
      const [inteiro, fracao = ""] = ultimo.split(".");
      expect(`${inteiro}${fracao.padEnd(6, "0")}`.replace(/^0+(?=\d)/, ""), carteira).toBe(estado.saldoOnChain);
    }
  });

  it("traz os casos que a tela precisa mostrar", () => {
    expect(arquivo.anomalias.map((a) => a.tipo)).toEqual([
      "EMISSAO_SEM_REFERENCIA",
      "DESTINO_SEM_CADASTRO",
      "ORIGEM_DESCONHECIDA",
      "TENTATIVA_COM_BLOQUEIO",
      "VALOR_DESATUALIZADO",
    ]);
    const chaves = new Set(
      Object.keys(arquivo.carteiras).flatMap((carteira) =>
        traduzir(arquivo.eventos, {
          carteira,
          explorador: arquivo.rede.explorador,
          tentativasRecusadas: arquivo.tentativasRecusadas,
        }).map((f) => f.chave),
      ),
    );
    expect([...chaves].sort()).toEqual([
      "evento.bloqueio.comMotivo",
      "evento.desbloqueio.feito",
      "evento.emissao.recebida",
      "evento.emissao.semReferencia",
      "evento.resgate.feito",
      "evento.tentativa.origemBloqueada",
      "evento.tentativa.suaCarteiraBloqueada",
      "evento.transferencia.enviada",
      "evento.transferencia.recebida",
    ]);
    // carteira zerada: tem histórico e saldo zero
    expect(Object.values(arquivo.carteiras).filter((c) => c.saldoOnChain === "0")).toHaveLength(2);
    // vários eventos no mesmo bloco
    const noPrimeiroBloco = arquivo.eventos.filter((e) => e.bloco === arquivo.eventos[0]!.bloco);
    expect(noPrimeiroBloco.map((e) => e.logIndex)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("o arquivo é exatamente o que o montarCache produz com os mesmos dados (não foi editado à mão)", () => {
    const saldosOnChain = Object.fromEntries(
      Object.entries(arquivo.carteiras).map(([carteira, c]) => [carteira, BigInt(c.saldoOnChain)]),
    );
    const impressoes = Object.fromEntries(Object.entries(arquivo.carteiras).map(([carteira, c]) => [carteira, c.impressao]));
    // O historicoValor vai por fora do montarCache (campo opcional da seção 6.2).
    const { aviso: _aviso, carteiras: _c, anomalias: _a, historicoValor, ...resto } = arquivo;
    const refeito = montarCache({ ...resto, saldosOnChain, impressoes });
    expect({ aviso: arquivo.aviso, ...refeito, historicoValor }).toEqual(arquivo);
  });

  it("traz o histórico do valor: publicação, segunda foto e correção com motivo, coerente com `valores`", () => {
    const historico = arquivo.historicoValor!;
    expect(historico.map((v) => [v.snapshotId, v.versao, v.tipo, v.precoCotaUSD6])).toEqual([
      [1, 1, "PUBLICADO", "10200000"],
      [2, 1, "PUBLICADO", "10020000"],
      [2, 2, "CORRIGIDO", "10200000"],
    ]);
    expect(historico[2]!.motivo).toBeTruthy();
    // A última versão de cada foto é a que está em `valores`.
    for (const [id, valor] of Object.entries(arquivo.valores)) {
      const ultima = historico.filter((v) => v.snapshotId === Number(id)).at(-1)!;
      expect(valor, id).toMatchObject({
        versao: ultima.versao,
        dataISO: ultima.dataISO,
        precoCotaUSD6: ultima.precoCotaUSD6,
        cambioBRLporUSD6: ultima.cambioBRLporUSD6,
        corrigido: ultima.versao > 1,
      });
    }
    // Em ordem de bloco, depois das movimentações, e até o fim da cópia.
    const ultimoEvento = arquivo.eventos.at(-1)!.bloco;
    for (const v of historico) {
      expect(v.bloco).toBeGreaterThan(ultimoEvento);
      expect(v.bloco).toBeLessThanOrEqual(arquivo.blocoFinal);
    }
    // Quem tem cotas recebe as três linhas; a carteira que resgatou tudo não recebe nenhuma.
    const linhas = (carteira: string) =>
      traduzir(arquivo.eventos, { carteira, explorador: arquivo.rede.explorador, historicoValor: historico })
        .map((f) => f.chave)
        .filter((c) => c.startsWith("evento.valor."));
    const [comCotas] = exemplos;
    expect(linhas(comCotas!.carteira)).toEqual(["evento.valor.publicado", "evento.valor.publicado", "evento.valor.corrigido"]);
    expect(linhas(`0x${"d0".repeat(20)}`)).toEqual([]);
  });
});
