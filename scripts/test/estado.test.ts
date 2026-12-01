// Estado do setup (scripts/setup/estado.ts): o arquivo que deixa o script continuar de onde parou
// sem repetir transação já minerada. Aqui só a lógica, sobre um arquivo de estado de mentira.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  comAssinatura,
  comoPerdido,
  comReassinatura,
  comRecibo,
  comRecusa,
  conferirEstado,
  hashesDoPasso,
  comConflito,
  comReciboDeFora,
  ErroDeEstado,
  conflitosPendentes,
  resolvidoSemMinerar,
  vezesDeFora,
  voltarAEsperar,
  estadoNovo,
  gravarEstado,
  lerEstado,
  oQueFalta,
  situacaoDoPasso,
  type Estado,
  type RegistroDePasso,
} from "../setup/estado";
import { comRetentativa, dadosDoRevert } from "../setup/rede";

const CHAIN = 31337;
const ASSINATURA = `0x${"ab".repeat(32)}`;
const DE = `0x${"a1".repeat(20)}` as const;
const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as const;

function assinada(n: number, esperado: RegistroDePasso["esperado"] = "success"): RegistroDePasso {
  return { situacao: "assinada", de: DE, nonce: n, hash: hash(n), bruta: `0x02${"ff".repeat(8)}`, esperado };
}
const recibo = (bloco: number, status: "success" | "reverted") => ({
  bloco,
  timestamp: 1796126400 + bloco * 12,
  status,
  gasUsado: "50000",
  precoDoGas: "1000000007",
});

/** Estado de mentira: a e b mineradas, c assinada (enviada ou não, não se sabe), d nem começou. */
function estadoPelaMetade(): Estado {
  let e = estadoNovo(CHAIN, ASSINATURA);
  e = comAssinatura(e, "fase:001:a", assinada(0));
  e = comRecibo(e, "fase:001:a", recibo(10, "success"));
  e = comAssinatura(e, "fase:002:b", assinada(1));
  e = comRecibo(e, "fase:002:b", recibo(11, "success"));
  e = comAssinatura(e, "fase:003:c", assinada(2));
  return e;
}

describe("estado do setup: o que já foi feito e o que falta", () => {
  it("passo sem registro é novo; assinado é para retomar; minerado como esperado está feito", () => {
    const e = estadoPelaMetade();
    expect(situacaoDoPasso(e, "fase:001:a")).toBe("feito");
    expect(situacaoDoPasso(e, "fase:003:c")).toBe("retomar");
    expect(situacaoDoPasso(e, "fase:004:d")).toBe("novo");
  });

  it("continua de onde parou: nunca devolve um passo minerado para ser enviado de novo", () => {
    const e = estadoPelaMetade();
    const plano = ["fase:001:a", "fase:002:b", "fase:003:c", "fase:004:d"];
    expect(oQueFalta(plano, e)).toEqual({
      feitos: ["fase:001:a", "fase:002:b"],
      retomar: ["fase:003:c"],
      novos: ["fase:004:d"],
      falharam: [],
      conflitos: [],
    });
    // depois que c e d entram em bloco, não falta nada, em qualquer ordem de consulta
    let fim = comRecibo(e, "fase:003:c", recibo(12, "success"));
    fim = comRecibo(comAssinatura(fim, "fase:004:d", assinada(3)), "fase:004:d", recibo(13, "success"));
    expect(oQueFalta(plano, fim)).toEqual({ feitos: plano, retomar: [], novos: [], falharam: [], conflitos: [] });
    expect(oQueFalta([...plano].reverse(), fim).feitos).toEqual([...plano].reverse());
  });

  it("tentativa recusada: o esperado é a transação reverter", () => {
    let e = comAssinatura(estadoNovo(CHAIN, ASSINATURA), "tentativas:001:x", assinada(0, "reverted"));
    e = comRecibo(e, "tentativas:001:x", recibo(20, "reverted"));
    expect(situacaoDoPasso(e, "tentativas:001:x")).toBe("feito");

    // se a tentativa PASSOU, o cenário está errado: não é "feito"
    let ruim = comAssinatura(estadoNovo(CHAIN, ASSINATURA), "tentativas:001:x", assinada(0, "reverted"));
    ruim = comRecibo(ruim, "tentativas:001:x", recibo(20, "success"));
    expect(situacaoDoPasso(ruim, "tentativas:001:x")).toBe("falhou");
  });

  it("transação que reverteu sem ser esperado fica como falha, e não some nem volta a ser nova", () => {
    let e = comAssinatura(estadoNovo(CHAIN, ASSINATURA), "movimentos:001:y", assinada(0));
    e = comRecibo(e, "movimentos:001:y", recibo(20, "reverted"));
    expect(situacaoDoPasso(e, "movimentos:001:y")).toBe("falhou");
    expect(oQueFalta(["movimentos:001:y"], e)).toEqual({ feitos: [], retomar: [], novos: [], falharam: ["movimentos:001:y"], conflitos: [] });
  });

  it("registro de cadeado aceita os dois resultados: perder a corrida pela impressão não é falha", () => {
    let e = comAssinatura(estadoNovo(CHAIN, ASSINATURA), "cadeados:registrar:c7:t0", assinada(0, "qualquer"));
    e = comRecibo(e, "cadeados:registrar:c7:t0", recibo(30, "reverted"));
    expect(situacaoDoPasso(e, "cadeados:registrar:c7:t0")).toBe("feito");
    expect(e.passos["cadeados:registrar:c7:t0"]!.status).toBe("reverted");
  });

  it("o recibo guarda bloco, hora, status e gás, e descarta a transação assinada, que não serve mais", () => {
    const e = estadoPelaMetade();
    expect(e.passos["fase:001:a"]).toEqual({
      situacao: "minerada",
      de: DE,
      nonce: 0,
      hash: hash(0),
      esperado: "success",
      ...recibo(10, "success"),
    });
    expect(e.passos["fase:003:c"]!.bruta).toBeDefined();
    const comContrato = comRecibo(e, "fase:003:c", { ...recibo(12, "success"), contrato: `0x${"c0".repeat(20)}` });
    expect(comContrato.passos["fase:003:c"]!.contrato).toBe(`0x${"c0".repeat(20)}`);
  });

  it("as funções não mexem no estado recebido", () => {
    const antes = estadoPelaMetade();
    const copia = structuredClone(antes);
    comRecibo(antes, "fase:003:c", recibo(12, "success"));
    comAssinatura(antes, "fase:004:d", assinada(3));
    expect(antes).toEqual(copia);
  });

  it("recusa assinar de novo um passo já minerado, e registrar recibo de passo que não foi assinado", () => {
    const e = estadoPelaMetade();
    expect(() => comAssinatura(e, "fase:001:a", assinada(9))).toThrow(ErroDeEstado);
    expect(() => comRecibo(e, "fase:004:d", recibo(12, "success"))).toThrow(ErroDeEstado);
    expect(() => comRecibo(e, "fase:001:a", recibo(99, "success"))).toThrow(ErroDeEstado);
    // assinar de novo um passo só assinado é permitido (a transação antiga nunca chegou à rede)
    expect(comAssinatura(e, "fase:003:c", { ...assinada(2), hash: hash(77) }).passos["fase:003:c"]!.hash).toBe(hash(77));
  });
});

describe("estado do setup: reassinatura, passo perdido e motivo da recusa", () => {
  it("reassinar mantém a vez (nonce) e guarda o hash antigo: o recibo de qualquer um dos dois vale", () => {
    const e = estadoPelaMetade();
    const r = comReassinatura(e, "fase:003:c", { hash: hash(90), bruta: "0x02aa", gas: "21000", precoMaximo: "3000000000", gorjeta: "1" });
    const c = r.passos["fase:003:c"]!;
    expect(c).toMatchObject({ situacao: "assinada", nonce: 2, hash: hash(90), bruta: "0x02aa", hashesAnteriores: [hash(2)], precoMaximo: "3000000000" });
    expect(hashesDoPasso(c)).toEqual([hash(90), hash(2)]);
    // a antiga entrou em bloco: ela vira o hash do passo, e a nova fica como anterior
    const minerada = comRecibo(r, "fase:003:c", { ...recibo(12, "success"), hash: hash(2) });
    expect(minerada.passos["fase:003:c"]).toMatchObject({ situacao: "minerada", hash: hash(2), hashesAnteriores: [hash(90)], nonce: 2 });
    expect(minerada.passos["fase:003:c"]!.bruta).toBeUndefined();
    // passo minerado não se reassina
    expect(() => comReassinatura(minerada, "fase:001:a", { hash: hash(91), bruta: "0x02" })).toThrow(ErroDeEstado);
  });

  it("passo minerado que sumiu da rede volta a 'retomar', na mesma vez (nonce), marcado para reassinar", () => {
    const e = comoPerdido(estadoPelaMetade(), "fase:002:b");
    const b = e.passos["fase:002:b"]!;
    expect(situacaoDoPasso(e, "fase:002:b")).toBe("retomar");
    expect(b).toEqual({ situacao: "assinada", de: DE, nonce: 1, hash: hash(1), esperado: "success", reassinar: true });
    expect(conferirEstado(JSON.parse(JSON.stringify(e)), CHAIN, ASSINATURA)).toEqual(e);
    const de_novo = comReassinatura(e, "fase:002:b", { hash: hash(70), bruta: "0x02bb" });
    expect(de_novo.passos["fase:002:b"]).toMatchObject({ nonce: 1, hash: hash(70), hashesAnteriores: [hash(1)] });
    expect(de_novo.passos["fase:002:b"]!.reassinar).toBeUndefined();
    expect(() => comoPerdido(e, "fase:003:c")).toThrow(ErroDeEstado);
  });

  it("o motivo da recusa fica gravado no passo minerado", () => {
    let r = comAssinatura(estadoNovo(CHAIN, ASSINATURA), "cadeados:registrar:c7:t0", assinada(0, "qualquer"));
    r = comRecibo(r, "cadeados:registrar:c7:t0", recibo(30, "reverted"));
    r = comRecusa(r, "cadeados:registrar:c7:t0", "ImpressaoJaUsada");
    expect(r.passos["cadeados:registrar:c7:t0"]!.recusa).toBe("ImpressaoJaUsada");
    expect(conferirEstado(JSON.parse(JSON.stringify(r)), CHAIN, ASSINATURA)).toEqual(r);
  });
});

describe("estado do setup: CONFLITO (a vez foi usada e nenhuma transação do passo foi achada)", () => {
  const motivo = { motivo: "a vez foi usada e nenhuma transação do passo foi achada", vezNaRede: 5, em: "2026-12-01T03:00:00.000Z" };
  /** c com duas transações na mesma vez (reassinada) e em CONFLITO. */
  const emConflito = () => comConflito(comReassinatura(estadoPelaMetade(), "fase:003:c", { hash: hash(90), bruta: "0x02aa" }), "fase:003:c", motivo);

  it("o CONFLITO nunca apaga nada: guarda os hashes, a vez (nonce), a transação assinada e o motivo", () => {
    const e = emConflito();
    const c = e.passos["fase:003:c"]!;
    expect(c).toMatchObject({ situacao: "conflito", de: DE, nonce: 2, hash: hash(90), hashesAnteriores: [hash(2)], bruta: "0x02aa", conflito: motivo });
    expect(hashesDoPasso(c)).toEqual([hash(90), hash(2)]);
    expect(situacaoDoPasso(e, "fase:003:c")).toBe("conflito");
    expect(oQueFalta(["fase:001:a", "fase:003:c", "fase:004:d"], e)).toEqual({ feitos: ["fase:001:a"], retomar: [], novos: ["fase:004:d"], falharam: [], conflitos: ["fase:003:c"] });
    expect(conflitosPendentes(e)).toEqual(["fase:003:c"]);
    // vai e volta do disco igual
    expect(conferirEstado(JSON.parse(JSON.stringify(e)), CHAIN, ASSINATURA)).toEqual(e);
    // só passo esperando recibo entra em CONFLITO
    expect(() => comConflito(e, "fase:001:a", motivo)).toThrow(ErroDeEstado);
    expect(() => comConflito(e, "fase:004:d", motivo)).toThrow(ErroDeEstado);
  });

  it("passo em CONFLITO não é assinado nem reassinado por cima: nenhuma vez nova sai dele sozinha", () => {
    const e = emConflito();
    expect(() => comAssinatura(e, "fase:003:c", { ...assinada(7), hash: hash(77) })).toThrow(/CONFLITO/);
    expect(() => comReassinatura(e, "fase:003:c", { hash: hash(91), bruta: "0x02" })).toThrow(ErroDeEstado);
    expect(() => comoPerdido(e, "fase:003:c")).toThrow(ErroDeEstado);
  });

  it("o recibo de qualquer uma das transações resolve o CONFLITO como minerado (era atraso do RPC)", () => {
    const e = comRecibo(emConflito(), "fase:003:c", { ...recibo(12, "success"), hash: hash(2) });
    const c = e.passos["fase:003:c"]!;
    expect(c).toMatchObject({ situacao: "minerada", nonce: 2, hash: hash(2), hashesAnteriores: [hash(90)], bloco: 12 });
    expect(c.conflito).toBeUndefined();
    expect(c.bruta).toBeUndefined();
    expect(situacaoDoPasso(e, "fase:003:c")).toBe("feito");
    expect(conflitosPendentes(e)).toEqual([]);
  });

  it("a vez ainda livre: o passo volta a esperar recibo na MESMA vez, com tudo o que tinha", () => {
    const e = voltarAEsperar(emConflito(), "fase:003:c");
    expect(e.passos["fase:003:c"]).toMatchObject({ situacao: "assinada", nonce: 2, hash: hash(90), hashesAnteriores: [hash(2)], bruta: "0x02aa" });
    expect(e.passos["fase:003:c"]!.conflito).toBeUndefined();
    expect(situacaoDoPasso(e, "fase:003:c")).toBe("retomar");
    expect(() => voltarAEsperar(estadoPelaMetade(), "fase:003:c")).toThrow(ErroDeEstado);
  });

  it("só a pessoa (--nao-minerou) tira o passo do CONFLITO para nova vez; o registro antigo vai para o histórico, com os hashes", () => {
    const antes = emConflito();
    const e = resolvidoSemMinerar(antes, "fase:003:c", { vezNaRede: 5, em: "2026-12-01T09:00:00.000Z" });
    expect(situacaoDoPasso(e, "fase:003:c")).toBe("novo");
    expect(e.conflitosResolvidos).toEqual([
      { passo: "fase:003:c", como: "nao-minerou", vezNaRede: 5, em: "2026-12-01T09:00:00.000Z", registro: antes.passos["fase:003:c"] },
    ]);
    // a vez antiga foi usada por uma transação de fora: conta para a trava de vez daquela carteira
    expect(vezesDeFora(e, DE)).toEqual([2]);
    expect(vezesDeFora(e, `0x${"b2".repeat(20)}`)).toEqual([]);
    expect(conferirEstado(JSON.parse(JSON.stringify(e)), CHAIN, ASSINATURA)).toEqual(e);
    expect(() => resolvidoSemMinerar(estadoPelaMetade(), "fase:003:c", { vezNaRede: 5, em: "x" })).toThrow(ErroDeEstado);
  });

  it("--nao-minerou <hash> com outra chamada: o histórico guarda o hash conferido; hash do próprio passo é recusado", () => {
    const antes = emConflito();
    const e = resolvidoSemMinerar(antes, "fase:003:c", { vezNaRede: 5, em: "2026-12-01T09:00:00.000Z", hashDaVez: hash(0xf0) });
    expect(e.conflitosResolvidos).toEqual([
      { passo: "fase:003:c", como: "nao-minerou", vezNaRede: 5, hashDaVez: hash(0xf0), em: "2026-12-01T09:00:00.000Z", registro: antes.passos["fase:003:c"] },
    ]);
    expect(conferirEstado(JSON.parse(JSON.stringify(e)), CHAIN, ASSINATURA)).toEqual(e);
    expect(() => resolvidoSemMinerar(antes, "fase:003:c", { vezNaRede: 5, em: "x", hashDaVez: hash(2) })).toThrow(/é do próprio passo/);
    const ruim = JSON.parse(JSON.stringify(e));
    ruim.conflitosResolvidos[0].hashDaVez = "0x12";
    expect(() => conferirEstado(ruim, CHAIN, ASSINATURA)).toThrow(ErroDeEstado);
  });

  it("--nao-minerou <hash> com a MESMA chamada assinada fora: o passo fica feito com o hash de fora, marcado, com os nossos em hashesAnteriores", () => {
    const e = comReciboDeFora(emConflito(), "fase:003:c", { ...recibo(12, "success"), hash: hash(0xf0) });
    const c = e.passos["fase:003:c"]!;
    expect(c).toMatchObject({ situacao: "minerada", nonce: 2, hash: hash(0xf0), hashesAnteriores: [hash(90), hash(2)], bloco: 12, assinadaFora: true });
    expect(c.conflito).toBeUndefined();
    expect(c.bruta).toBeUndefined();
    expect(situacaoDoPasso(e, "fase:003:c")).toBe("feito");
    expect(e.conflitosResolvidos).toBeUndefined();
    // nenhuma vez de fora: a vez do passo é dele mesmo
    expect(vezesDeFora(e, DE)).toEqual([]);
    expect(conferirEstado(JSON.parse(JSON.stringify(e)), CHAIN, ASSINATURA)).toEqual(e);
    // só sai de CONFLITO
    expect(() => comReciboDeFora(estadoPelaMetade(), "fase:003:c", { ...recibo(12, "success"), hash: hash(0xf0) })).toThrow(ErroDeEstado);
    // "assinadaFora" só em passo minerado
    const ruim = JSON.parse(JSON.stringify(emConflito()));
    ruim.passos["fase:003:c"].assinadaFora = true;
    expect(() => conferirEstado(ruim, CHAIN, ASSINATURA)).toThrow(ErroDeEstado);
  });

  it("CONFLITO sem motivo, ou histórico fora do formato, é estado inválido", () => {
    const e = emConflito();
    const semMotivo = JSON.parse(JSON.stringify(e));
    delete semMotivo.passos["fase:003:c"].conflito;
    expect(() => conferirEstado(semMotivo, CHAIN, ASSINATURA)).toThrow(ErroDeEstado);
    const historicoRuim = { ...JSON.parse(JSON.stringify(e)), conflitosResolvidos: [{ passo: "x" }] };
    expect(() => conferirEstado(historicoRuim, CHAIN, ASSINATURA)).toThrow(ErroDeEstado);
  });
});

describe("estado do setup: conferência e arquivo", () => {
  const pasta = mkdtempSync(join(tmpdir(), "setup-estado-"));
  afterAll(() => rmSync(pasta, { recursive: true, force: true }));

  it("estado de outra rede ou de outro plano é recusado, com mensagem que diz o que fazer", () => {
    const e = estadoPelaMetade();
    expect(conferirEstado(e, CHAIN, ASSINATURA)).toEqual(e);
    expect(() => conferirEstado(e, 11155111, ASSINATURA)).toThrow(/rede 31337/);
    expect(() => conferirEstado(e, CHAIN, `0x${"cd".repeat(32)}`)).toThrow(/plano mudou/);
    expect(() => conferirEstado(e, CHAIN, `0x${"cd".repeat(32)}`)).not.toThrow(/preço/);
    for (const lixo of [null, 7, "x", [], {}, { ...e, versao: 2 }, { ...e, passos: [] }, { ...e, passos: { a: { situacao: "minerada" } } }]) {
      expect(() => conferirEstado(lixo, CHAIN, ASSINATURA), JSON.stringify(lixo)).toThrow(ErroDeEstado);
    }
  });

  it("o plano mudou: a mensagem diz o que mudou (semente, cenário ou contratos), e nunca o preço", () => {
    const partes = { cenario: "0x01", rede: "0x02", contratos: "0x03", semente: "0x04" };
    const e = estadoNovo(CHAIN, ASSINATURA, { partes, nonceInicialDoAdmin: 7 });
    expect(e.nonceInicialDoAdmin).toBe(7);
    expect(conferirEstado(e, CHAIN, ASSINATURA, partes)).toEqual(e);
    const outra = `0x${"cd".repeat(32)}`;
    expect(() => conferirEstado(e, CHAIN, outra, { ...partes, semente: "0x99" })).toThrow(/mudou a semente dos segredos \(SETUP_SEGREDO_SEMENTE\)/);
    expect(() => conferirEstado(e, CHAIN, outra, { ...partes, cenario: "0x99" })).toThrow(/mudou o cenário \(SETUP_MNEMONIC, SETUP_N_CARTEIRAS/);
    expect(() => conferirEstado(e, CHAIN, outra, { ...partes, contratos: "0x99", semente: "0x98" })).toThrow(/código compilado dos contratos.*semente/s);
    for (const mudou of [{ ...partes, semente: "0x99" }, { ...partes, cenario: "0x99" }]) {
      expect(() => conferirEstado(e, CHAIN, outra, mudou)).not.toThrow(/preço/);
    }
    expect(() => conferirEstado({ ...e, nonceInicialDoAdmin: -1 }, CHAIN, ASSINATURA, partes)).toThrow(ErroDeEstado);
  });

  it("grava e lê de volta o mesmo estado; arquivo que não existe é null", () => {
    const caminho = join(pasta, "31337", "estado.json");
    expect(lerEstado(caminho)).toBeNull();
    const e = estadoPelaMetade();
    gravarEstado(caminho, e);
    expect(lerEstado(caminho)).toEqual(e);
    // gravação por arquivo temporário + troca de nome: não sobra arquivo pela metade na pasta
    expect(readdirSync(join(pasta, "31337"))).toEqual(["estado.json"]);
    expect(readFileSync(caminho, "utf8").endsWith("\n")).toBe(true);
  });

  it("arquivo corrompido é erro, nunca 'começar do zero' (repetiria transações já mineradas)", () => {
    const caminho = join(pasta, "corrompido.json");
    writeFileSync(caminho, '{"versao":1,"passos":{');
    expect(() => lerEstado(caminho)).toThrow(ErroDeEstado);
    writeFileSync(caminho, "");
    expect(() => lerEstado(caminho)).toThrow(ErroDeEstado);
  });

  it("o estado guarda as tentativas recusadas e os cadeados, sem nenhum segredo", () => {
    const e = estadoNovo(CHAIN, ASSINATURA);
    expect(e).toEqual({ versao: 1, chainId: CHAIN, assinaturaDoPlano: ASSINATURA, passos: {}, tentativasRecusadas: {}, cadeados: {} });
    expect(JSON.stringify(e)).not.toMatch(/segredo|mnem|chave/i);
  });
});

describe("apoio de rede do setup", () => {
  it("comRetentativa insiste em leitura que falha e devolve a primeira resposta boa", async () => {
    let chamadas = 0;
    const resposta = await comRetentativa(
      async () => {
        chamadas++;
        if (chamadas < 3) throw new Error("RPC fora do ar");
        return "ok";
      },
      { tentativas: 5, esperaMs: 1 },
    );
    expect(resposta).toBe("ok");
    expect(chamadas).toBe(3);
  });

  it("comRetentativa desiste depois do limite e mostra o último erro", async () => {
    let chamadas = 0;
    const erro = await comRetentativa(
      async () => {
        chamadas++;
        throw new Error(`falha ${chamadas}`);
      },
      { tentativas: 3, esperaMs: 1, oQue: "ler o saldo" },
    ).catch((e: unknown) => e as Error);
    expect(chamadas).toBe(3);
    expect(erro.message).toMatch(/ler o saldo/);
    expect(erro.message).toMatch(/3 tentativas/);
    expect((erro.cause as Error).message).toBe("falha 3");
  });

  it("comRetentativa não insiste quando o erro é definitivo", async () => {
    let chamadas = 0;
    await expect(
      comRetentativa(
        async () => {
          chamadas++;
          throw new Error("definitivo");
        },
        { tentativas: 5, esperaMs: 1, definitivo: () => true },
      ),
    ).rejects.toThrow("definitivo");
    expect(chamadas).toBe(1);
  });

  it("dadosDoRevert acha os dados da recusa dentro do erro do viem, em qualquer profundidade", () => {
    const dados = `0xb68e07ad${"00".repeat(12)}${"a1".repeat(20)}`;
    expect(dadosDoRevert({ name: "CallExecutionError", cause: { cause: { code: 3, data: dados } } })).toBe(dados);
    expect(dadosDoRevert({ data: { data: dados } })).toBe(dados);
    expect(dadosDoRevert(new Error("tempo esgotado"))).toBeNull();
    expect(dadosDoRevert({ cause: { data: "não é hexadecimal" } })).toBeNull();
    expect(dadosDoRevert(null)).toBeNull();
  });
});
