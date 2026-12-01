// Plano do setup (scripts/setup/plano.ts): função pura, sem rede.
// O plano é conferido contra o motor de dados do nucleo/ (saldos e anomalias) por simulação:
// se o plano e o motor discordarem, o teste falha antes de qualquer transação.
import { describe, expect, it } from "vitest";
import {
  converterBRLparaCotas,
  detectarAnomalias,
  MODULO_BN254,
  reconstruirBloqueios,
  reconstruirSaldos,
  type TipoAnomalia,
} from "@hacklab/nucleo";
import { mnemonicToAccount } from "viem/accounts";
import {
  ANOMALIAS_FORA_DA_REDE,
  assinaturaDoPlano,
  FASES,
  montarPlano,
  ROTULOS,
  ROTULOS_DE_COMPROVANTE,
  TIPOS_DE_ANOMALIA,
  type ConfigDoPlano,
  type Passo,
  type Plano,
} from "../setup/plano";
import { derivarSegredo } from "../setup/segredos";
import { simular } from "./apoio/simular";

// Frase e conta PÚBLICAS de desenvolvimento do Anvil (Foundry). Não guardam nada de valor:
// qualquer pessoa as conhece. Só servem na rede local (chainId 31337).
const MNEMONICO_ANVIL = "test test test test test test test test test test test junk";
const ADMIN_ANVIL = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";

const CONFIG: ConfigDoPlano = { mnemonico: MNEMONICO_ANVIL, admin: ADMIN_ANVIL };
const COM_VALOR: ConfigDoPlano = {
  ...CONFIG,
  valor: { snapshotId: 1, dataISO: "2026-12-01", precoErradoUSD6: "10020000" },
};
const U64 = 2n ** 64n;
const INTEIRO = /^[1-9][0-9]*$/;

const plano = montarPlano(CONFIG);
const carteira = (p: Plano, rotulo: string) => {
  const achada = p.carteiras.find((c) => c.rotulo === rotulo);
  if (achada === undefined) throw new Error(`sem a carteira ${rotulo}`);
  return achada;
};
const doTipo = <T extends Passo["tipo"]>(p: Plano, tipo: T) =>
  p.passos.filter((x): x is Extract<Passo, { tipo: T }> => x.tipo === tipo);

describe("plano do setup: determinismo e carteiras", () => {
  it("a mesma configuração dá sempre o mesmo plano", () => {
    expect(montarPlano(CONFIG)).toEqual(plano);
    expect(assinaturaDoPlano(montarPlano(CONFIG))).toBe(assinaturaDoPlano(plano));
    expect(JSON.stringify(montarPlano({ ...CONFIG }))).toBe(JSON.stringify(plano));
  });

  it("outra frase ou outro número de carteiras mudam a assinatura do plano", () => {
    const outraFrase = montarPlano({ ...CONFIG, mnemonico: "legal winner thank year wave sausage worth useful legal winner thank yellow" });
    expect(outraFrase.carteiras[0]!.endereco).not.toBe(plano.carteiras[0]!.endereco);
    expect(assinaturaDoPlano(outraFrase)).not.toBe(assinaturaDoPlano(plano));
    expect(assinaturaDoPlano(montarPlano({ ...CONFIG, nCarteiras: 40 }))).not.toBe(assinaturaDoPlano(plano));
    expect(assinaturaDoPlano(montarPlano({ ...CONFIG, nCarteiras: 30 }))).not.toBe(assinaturaDoPlano(montarPlano({ ...CONFIG, nCarteiras: 31 })));
  });

  it("a fase valor, o preço e o câmbio não entram na assinatura: o valor da cota muda todo dia sem invalidar o estado", () => {
    expect(assinaturaDoPlano(montarPlano(COM_VALOR))).toBe(assinaturaDoPlano(plano));
    const outroDia = montarPlano({ ...CONFIG, precoCotaUSD6: "10350000", cambioBRLporUSD6: "5100000" });
    expect(outroDia.minimos).not.toEqual(plano.minimos);
    expect(assinaturaDoPlano(outroDia)).toBe(assinaturaDoPlano(plano));
    // a quantia de moeda de teste também não: dá para aumentá-la depois de uma execução interrompida
    expect(assinaturaDoPlano(montarPlano({ ...CONFIG, weiPorCarteira: "777", weiPorPapel: "888" }))).toBe(assinaturaDoPlano(plano));
  });

  it("preço que deixaria um grupo de anonimato com menos de 5 é recusado, com os números na mensagem", () => {
    // cota a US$ 1,00: R$ 1 milhão viram 200.000 cotas, e ninguém chega lá
    expect(() => montarPlano({ ...CONFIG, precoCotaUSD6: "1000000" })).toThrow(/grupo de anonimato pequeno.*0 com mais de R\$ 1 milhão/);
  });

  it("tem de 30 a 50 carteiras (padrão 36), mais EMISSOR e COMPLIANCE separados", () => {
    expect(plano.carteiras).toHaveLength(36);
    for (const n of [30, 41, 50]) expect(montarPlano({ ...CONFIG, nCarteiras: n }).carteiras).toHaveLength(n);
    for (const n of [0, 29, 51, 36.5, Number.NaN]) expect(() => montarPlano({ ...CONFIG, nCarteiras: n })).toThrow(/30 a 50/);

    const enderecos = plano.carteiras.map((c) => c.endereco);
    expect(enderecos).not.toContain(plano.emissor.endereco);
    expect(enderecos).not.toContain(plano.compliance.endereco);
    expect(plano.emissor.endereco).not.toBe(plano.compliance.endereco);
    expect(plano.admin).toBe(ADMIN_ANVIL.toLowerCase());
    expect([plano.emissor.endereco, plano.compliance.endereco, ...enderecos]).not.toContain(plano.admin);
  });

  it("os endereços saem da frase, pelo índice de derivação, e não se repetem", () => {
    for (const c of [plano.emissor, plano.compliance, ...plano.carteiras]) {
      expect(c.endereco).toBe(mnemonicToAccount(MNEMONICO_ANVIL, { addressIndex: c.indice }).address.toLowerCase());
      expect(c.indice).toBeGreaterThan(0); // o índice 0 fica reservado: no Anvil é a conta que publica
    }
    const todos = [plano.admin, plano.emissor.endereco, plano.compliance.endereco, ...plano.carteiras.map((c) => c.endereco)];
    expect(new Set(todos).size).toBe(todos.length);
    expect(new Set(plano.carteiras.map((c) => c.nome)).size).toBe(plano.carteiras.length);
  });

  it("recusa quem publica igual a uma carteira derivada, e endereço malformado", () => {
    expect(() => montarPlano({ ...CONFIG, admin: plano.carteiras[0]!.endereco })).toThrow(/quem publica/);
    expect(() => montarPlano({ ...CONFIG, admin: plano.emissor.endereco })).toThrow(/quem publica/);
    expect(() => montarPlano({ ...CONFIG, admin: "0x1234" })).toThrow(/endereço/);
    expect(() => montarPlano({ ...CONFIG, mnemonico: "isto não é uma frase válida" })).toThrow(/frase/);
  });
});

describe("plano do setup: segredos dos cadeados", () => {
  const SEMENTE = "semente-de-teste";

  it("cada segredo é um elemento do campo BN254, diferente de zero, e não se repete", () => {
    const vistos = new Set<bigint>();
    let total = 0;
    for (const c of plano.carteiras.filter((x) => x.cadeado)) {
      for (let tentativa = 0; tentativa < 4; tentativa++) {
        const segredo = derivarSegredo(SEMENTE, c.indice, tentativa);
        expect(typeof segredo).toBe("bigint");
        expect(segredo > 0n && segredo < MODULO_BN254, `${c.nome} t${tentativa}`).toBe(true);
        vistos.add(segredo);
        total++;
      }
    }
    expect(total).toBeGreaterThan(100);
    expect(vistos.size).toBe(total);
  });

  it("é determinístico e muda com a semente, o índice e o número da tentativa", () => {
    expect(derivarSegredo(SEMENTE, 7, 0)).toBe(derivarSegredo(SEMENTE, 7, 0));
    expect(derivarSegredo(SEMENTE, 7, 0)).not.toBe(derivarSegredo(SEMENTE, 7, 1));
    expect(derivarSegredo(SEMENTE, 7, 0)).not.toBe(derivarSegredo(SEMENTE, 8, 0));
    expect(derivarSegredo(SEMENTE, 7, 0)).not.toBe(derivarSegredo(SEMENTE + "x", 7, 0));
    // "1" + "23" e "12" + "3" não podem colidir
    expect(derivarSegredo(SEMENTE, 1, 23)).not.toBe(derivarSegredo(SEMENTE, 12, 3));
  });

  it("recusa semente vazia e números que não são inteiros não negativos", () => {
    expect(() => derivarSegredo("", 1, 0)).toThrow(/semente/);
    expect(() => derivarSegredo("  ", 1, 0)).toThrow(/semente/);
    expect(() => derivarSegredo(SEMENTE, -1, 0)).toThrow();
    expect(() => derivarSegredo(SEMENTE, 1.5, 0)).toThrow();
    expect(() => derivarSegredo(SEMENTE, 1, -1)).toThrow();
  });

  it("o plano não carrega segredo nenhum: pode ser gravado sem vazar nada", () => {
    const texto = JSON.stringify(plano);
    expect(texto).not.toMatch(/segredo/i);
    expect(texto).not.toContain(MNEMONICO_ANVIL);
  });
});

describe("plano do setup: carteiras de exemplo (seção 5.2)", () => {
  it("traz os seis rótulos fixos, uma carteira para cada", () => {
    expect([...ROTULOS]).toEqual(["aportes", "bloqueio", "sem-movimentacao", "zerada", "atencao", "acima-de-1-milhao"]);
    expect(plano.carteiras.filter((c) => c.rotulo !== null).map((c) => c.rotulo)).toEqual([...ROTULOS]);
    // os rótulos ficam nos mesmos índices com qualquer número de carteiras
    const maior = montarPlano({ ...CONFIG, nCarteiras: 50 });
    for (const r of ROTULOS) expect(carteira(maior, r).endereco).toBe(carteira(plano, r).endereco);
  });

  it("os rótulos das telas do comprovante ficam nas mesmas carteiras e são verdade pelo preço ilustrativo", () => {
    expect(ROTULOS_DE_COMPROVANTE).toEqual({
      aportes: ["passa-60-mil"],
      bloqueio: [],
      "sem-movimentacao": [],
      zerada: [],
      atencao: ["nao-passa"],
      "acima-de-1-milhao": ["passa-1-milhao"],
    });
    const [m60, m1M] = [BigInt(plano.minimos.sessentaMil), BigInt(plano.minimos.umMilhao)];
    const saldo = (r: string) => BigInt(carteira(plano, r).saldoFinal);
    expect(saldo("aportes") >= m60 && saldo("aportes") < m1M).toBe(true);
    expect(saldo("atencao") > 0n && saldo("atencao") < m60).toBe(true);
    expect(saldo("acima-de-1-milhao") >= m1M).toBe(true);
    for (const r of ["aportes", "atencao", "acima-de-1-milhao"]) expect(carteira(plano, r).cadeado, r).toBe(true);
    // cota a US$ 100: a "atencao" passaria de R$ 60 mil e deixaria de ser o exemplo "não passa"
    expect(() => montarPlano({ ...CONFIG, precoCotaUSD6: "100000000" })).toThrow(/não servem mais de exemplo/);
  });

  it("aportes: vários aportes com referência, termina com 1.500 cotas e passa de R$ 60 mil", () => {
    const c = carteira(plano, "aportes");
    const aportes = doTipo(plano, "emitir").filter((p) => p.para === c.endereco);
    expect(aportes.length).toBeGreaterThanOrEqual(3);
    for (const a of aportes) expect(BigInt(a.refPagamento)).not.toBe(0n);
    expect(c.saldoFinal).toBe("1500000000");
    expect(BigInt(c.saldoFinal)).toBeGreaterThanOrEqual(BigInt(plano.minimos.sessentaMil));
    expect(BigInt(c.saldoFinal)).toBeLessThan(BigInt(plano.minimos.umMilhao));
    expect(c).toMatchObject({ cadeado: true, bloqueadaNoFim: false });
  });

  it("bloqueio: termina bloqueada, com motivo, e com o saldo intacto", () => {
    const c = carteira(plano, "bloqueio");
    expect(c.bloqueadaNoFim).toBe(true);
    const bloqueio = doTipo(plano, "bloquear").find((p) => p.carteira === c.endereco);
    expect(bloqueio?.motivo.length).toBeGreaterThan(0);
    expect(doTipo(plano, "desbloquear").some((p) => p.carteira === c.endereco)).toBe(false);
    expect(BigInt(c.saldoFinal)).toBeGreaterThan(0n);
  });

  it("sem-movimentacao: não aparece em nenhum passo, nem para receber moeda de teste", () => {
    const c = carteira(plano, "sem-movimentacao");
    expect(JSON.stringify(plano.passos)).not.toContain(c.endereco);
    expect(c).toMatchObject({ saldoFinal: "0", cadeado: false, trocaCadeado: false });
  });

  it("zerada: recebeu, resgatou uma parte e depois o resto", () => {
    const c = carteira(plano, "zerada");
    const recebido = doTipo(plano, "emitir").filter((p) => p.para === c.endereco).reduce((s, p) => s + BigInt(p.quantidade), 0n);
    const resgates = doTipo(plano, "resgatar").filter((p) => p.de === c.endereco);
    expect(resgates.length).toBeGreaterThanOrEqual(2);
    expect(resgates.reduce((s, p) => s + BigInt(p.quantidade), 0n)).toBe(recebido);
    expect(c.saldoFinal).toBe("0");
  });

  it("atencao: junta emissão sem referência, origem desconhecida, destino sem cadastro e tentativa recusada", () => {
    const c = carteira(plano, "atencao");
    const tipos = new Set(plano.anomalias.filter((a) => a.carteira === c.endereco).map((a) => a.tipo));
    expect([...tipos].sort()).toEqual(["DESTINO_SEM_CADASTRO", "EMISSAO_SEM_REFERENCIA", "ORIGEM_DESCONHECIDA", "TENTATIVA_COM_BLOQUEIO"]);
    expect(BigInt(c.saldoFinal)).toBeLessThan(BigInt(plano.minimos.sessentaMil)); // serve de exemplo "não passa"
    expect(c).toMatchObject({ cadeado: true, bloqueadaNoFim: false });
  });

  it("acima-de-1-milhao: vale mais de R$ 1 milhão pelo preço e câmbio ilustrativos", () => {
    const c = carteira(plano, "acima-de-1-milhao");
    expect(BigInt(c.saldoFinal)).toBeGreaterThanOrEqual(BigInt(plano.minimos.umMilhao));
    // 25.000 cotas x US$ 10,20 x R$ 5,00 = R$ 1.275.000
    expect((BigInt(c.saldoFinal) * 10_200_000n * 5_000_000n) / 10n ** 12n).toBe(1_275_000_000_000n);
    expect(c.cadeado).toBe(true);
  });
});

describe("plano do setup: grupos de anonimato", () => {
  it("os mínimos são os da seção 4.5: 1.176,470589 e 19.607,843138 cotas", () => {
    expect(plano.precoCotaUSD6).toBe("10200000");
    expect(plano.cambioBRLporUSD6).toBe("5000000");
    expect(plano.minimos).toEqual({ sessentaMil: "1176470589", umMilhao: "19607843138" });
    const preco = { precoCotaUSD6: 10_200_000n, cambioBRLporUSD6: 5_000_000n };
    expect(converterBRLparaCotas({ valorBRL6: 60_000_000_000n, ...preco }).toString()).toBe(plano.minimos.sessentaMil);
    // investidor qualificado é "mais de" R$ 1 milhão: aqui a conta tem fração, e o resultado é o mesmo
    expect(converterBRLparaCotas({ valorBRL6: 1_000_000_000_000n, ...preco, estrito: true }).toString()).toBe(plano.minimos.umMilhao);
    expect(converterBRLparaCotas({ valorBRL6: 1_000_000_000_000n, ...preco }).toString()).toBe(plano.minimos.umMilhao);
  });

  it.each([30, 36, 50])("com %i carteiras, pelo menos 5 cadeados com saldo em cada faixa, mesmo sem contar as bloqueadas", (n) => {
    const p = montarPlano({ ...CONFIG, nCarteiras: n });
    const conta = (minimo: string, semBloqueadas: boolean) =>
      p.carteiras.filter(
        (c) => c.cadeado && BigInt(c.saldoFinal) > 0n && BigInt(c.saldoFinal) >= BigInt(minimo) && !(semBloqueadas && c.bloqueadaNoFim),
      ).length;
    expect(p.grupos).toEqual({
      sessentaMil: conta(p.minimos.sessentaMil, false),
      umMilhao: conta(p.minimos.umMilhao, false),
      sessentaMilSemBloqueadas: conta(p.minimos.sessentaMil, true),
      umMilhaoSemBloqueadas: conta(p.minimos.umMilhao, true),
    });
    expect(p.grupos.sessentaMilSemBloqueadas).toBeGreaterThanOrEqual(5);
    expect(p.grupos.umMilhaoSemBloqueadas).toBeGreaterThanOrEqual(5);
    expect(p.grupos.sessentaMil).toBeGreaterThan(p.grupos.umMilhao);
    // cabe na árvore de 256 posições
    expect(p.carteiras.filter((c) => c.cadeado).length).toBeLessThanOrEqual(256);
  });

  it("alguns investidores com saldo ficam sem cadeado, e um troca de cadeado", () => {
    const semCadeadoComSaldo = plano.carteiras.filter((c) => c.perfil === "investidor" && !c.cadeado && BigInt(c.saldoFinal) > 0n);
    expect(semCadeadoComSaldo.length).toBeGreaterThanOrEqual(3);
    const trocam = plano.carteiras.filter((c) => c.trocaCadeado);
    expect(trocam).toHaveLength(1);
    expect(trocam[0]).toMatchObject({ cadeado: true, rotulo: null });
    for (const c of plano.carteiras.filter((x) => x.perfil === "externa" || x.perfil === "sem-cadastro")) {
      expect(c.cadeado, c.nome).toBe(false);
      expect(c.cadastrada, c.nome).toBe(false);
    }
  });
});

describe("plano do setup: passos", () => {
  it("as fases vêm na ordem fixa e os ids não se repetem", () => {
    expect([...FASES]).toEqual(["contratos", "papeis", "fundos", "movimentos", "bloqueios", "tentativas", "desbloqueios", "cadeados", "valor"]);
    const ordem = plano.passos.map((p) => FASES.indexOf(p.fase));
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
    expect(new Set(plano.passos.map((p) => p.id)).size).toBe(plano.passos.length);
    for (const p of plano.passos) expect(p.id.startsWith(`${p.fase}:`), p.id).toBe(true);
  });

  it("publica os três contratos, cada um uma vez, por quem é ADMIN", () => {
    const publicacoes = doTipo(plano, "publicar");
    expect(publicacoes.map((p) => p.contrato)).toEqual(["CotaToken", "Cadeados", "ValorCota"]);
    for (const p of publicacoes) expect(p.assinante).toBe(plano.admin);
  });

  it("toda quantidade é um inteiro em texto, maior que zero e que cabe em u64", () => {
    let conferidas = 0;
    const conferir = (texto: unknown, onde: string) => {
      expect(typeof texto, onde).toBe("string");
      expect(texto, onde).toMatch(INTEIRO);
      expect(BigInt(texto as string) < U64, onde).toBe(true);
      conferidas++;
    };
    for (const p of montarPlano({ ...COM_VALOR, nCarteiras: 50 }).passos) {
      if ("quantidade" in p) conferir(p.quantidade, p.id);
      if (p.tipo === "fundos") conferir(p.wei, p.id);
      if (p.tipo === "publicarValor" || p.tipo === "corrigirValor") {
        conferir(p.precoCotaUSD6, p.id);
        conferir(p.cambioBRLporUSD6, p.id);
      }
    }
    for (const c of plano.carteiras) expect(c.saldoFinal).toMatch(/^(0|[1-9][0-9]*)$/);
    expect(plano.suprimentoFinal).toMatch(INTEIRO);
    expect(conferidas).toBeGreaterThan(80);
    // nenhum número de ponto flutuante escondido no plano inteiro
    JSON.stringify(plano, (_chave, valor) => {
      if (typeof valor === "number") expect(Number.isSafeInteger(valor)).toBe(true);
      return valor;
    });
  });

  it("exercita todos os eventos: emissão com e sem referência, transferências, bloqueios, desbloqueio e resgates", () => {
    const emissoes = doTipo(plano, "emitir");
    expect(emissoes.some((p) => BigInt(p.refPagamento) === 0n)).toBe(true);
    expect(emissoes.some((p) => BigInt(p.refPagamento) !== 0n)).toBe(true);
    for (const p of emissoes) expect(p.refPagamento).toMatch(/^0x[0-9a-f]{64}$/);
    for (const p of emissoes) expect(p.assinante).toBe(plano.emissor.endereco);
    // referências de pagamento não se repetem (fora a ausente)
    const refs = emissoes.map((p) => p.refPagamento).filter((r) => BigInt(r) !== 0n);
    expect(new Set(refs).size).toBe(refs.length);

    const transferencias = doTipo(plano, "transferir");
    expect(transferencias.some((p) => p.de === p.para)).toBe(true); // para a própria carteira
    expect(transferencias.some((p) => p.de !== p.para)).toBe(true);
    for (const p of transferencias) expect(p.assinante).toBe(p.de);

    const bloqueios = doTipo(plano, "bloquear");
    expect(bloqueios.some((p) => p.motivo === "")).toBe(true);
    expect(bloqueios.some((p) => p.motivo !== "")).toBe(true);
    for (const p of bloqueios) expect(p.assinante).toBe(plano.compliance.endereco);
    expect(doTipo(plano, "desbloquear").length).toBeGreaterThanOrEqual(1);

    const resgates = doTipo(plano, "resgatar");
    expect(resgates.length).toBeGreaterThanOrEqual(3);
    for (const p of resgates) expect(p.assinante).toBe(p.de);
  });

  it("tem um lote de pelo menos 3 transações (vários eventos no mesmo bloco) e nenhum lote com dependência interna", () => {
    const lotes = new Map<string, Passo[]>();
    for (const p of plano.passos) if (p.lote !== null) lotes.set(p.lote, [...(lotes.get(p.lote) ?? []), p]);
    expect([...lotes.values()].some((l) => l.length >= 3 && l.every((p) => p.tipo === "emitir"))).toBe(true);
    for (const [nome, passos] of lotes) {
      // passos de um lote são vizinhos na lista
      const posicoes = passos.map((p) => plano.passos.indexOf(p));
      expect(posicoes[posicoes.length - 1]! - posicoes[0]!, nome).toBe(passos.length - 1);
      // dentro do lote só há um tipo, e ninguém gasta o que recebe no mesmo lote
      expect(new Set(passos.map((p) => p.tipo)).size, nome).toBe(1);
      expect(["fundos", "emitir", "bloquear"], nome).toContain(passos[0]!.tipo);
    }
  });

  it("tentativas recusadas nos dois sentidos, e também emissão e resgate com a carteira bloqueada", () => {
    const tentativas = doTipo(plano, "tentativa");
    expect(tentativas.some((t) => t.acao === "transferir" && t.de === t.bloqueada)).toBe(true); // a bloqueada envia
    expect(tentativas.some((t) => t.acao === "transferir" && t.para === t.bloqueada)).toBe(true); // a bloqueada receberia
    expect(tentativas.some((t) => t.acao === "emitir" && t.de === null && t.para === t.bloqueada)).toBe(true);
    expect(tentativas.some((t) => t.acao === "resgatar" && t.de === t.bloqueada && t.para === null)).toBe(true);
    for (const t of tentativas) {
      expect([t.de, t.para]).toContain(t.bloqueada);
      expect(t.fase).toBe("tentativas");
      // toda tentativa acontece com a carteira bloqueada: depois do bloqueio e antes de um eventual desbloqueio
      const i = plano.passos.indexOf(t);
      const bloqueio = plano.passos.findIndex((p) => p.tipo === "bloquear" && p.carteira === t.bloqueada);
      const desbloqueio = plano.passos.findIndex((p) => p.tipo === "desbloquear" && p.carteira === t.bloqueada);
      expect(bloqueio).toBeGreaterThanOrEqual(0);
      expect(bloqueio).toBeLessThan(i);
      if (desbloqueio >= 0) expect(desbloqueio).toBeGreaterThan(i);
    }
    // a carteira com bloqueio sem motivo tem a tentativa ENTRE o bloqueio e o desbloqueio
    const comAnomalias = carteira(plano, "atencao").endereco;
    expect(tentativas.some((t) => t.bloqueada === comAnomalias)).toBe(true);
    expect(doTipo(plano, "desbloquear").some((p) => p.carteira === comAnomalias)).toBe(true);
  });

  it("quem assina alguma coisa recebe moeda de teste antes; quem não assina não recebe", () => {
    const fundos = doTipo(plano, "fundos");
    for (const f of fundos) expect(f.assinante).toBe(plano.admin);
    const comFundos = new Set(fundos.map((f) => f.para));
    expect(comFundos.size).toBe(fundos.length);

    const assinam = new Set(plano.passos.map((p) => p.assinante));
    for (const c of plano.carteiras.filter((x) => x.cadeado)) assinam.add(c.endereco); // registrar é assinado pela carteira
    assinam.delete(plano.admin);
    expect([...comFundos].sort()).toEqual([...assinam].sort());

    const ultimoFundo = Math.max(...fundos.map((f) => plano.passos.indexOf(f)));
    const primeiroUso = plano.passos.findIndex((p) => p.assinante !== plano.admin);
    expect(ultimoFundo).toBeLessThan(primeiroUso);

    // papéis recebem mais que carteiras, e os valores são configuráveis
    const paraEmissor = fundos.find((f) => f.para === plano.emissor.endereco)!;
    const paraNormal = fundos.find((f) => f.para === carteira(plano, "aportes").endereco)!;
    expect(BigInt(paraEmissor.wei)).toBeGreaterThan(BigInt(paraNormal.wei));
    const outro = montarPlano({ ...CONFIG, weiPorCarteira: "123", weiPorPapel: "456" });
    expect(new Set(doTipo(outro, "fundos").map((f) => f.wei))).toEqual(new Set(["123", "456"]));
    expect(() => montarPlano({ ...CONFIG, weiPorCarteira: "0.5" })).toThrow(/inteiro/);
    expect(() => montarPlano({ ...CONFIG, weiPorCarteira: "0" })).toThrow(/inteiro/);
  });

  it("cadastradas: toda a estrutura, menos a carteira de fora e o destino sem cadastro", () => {
    const esperadas = [
      plano.admin,
      plano.emissor.endereco,
      plano.compliance.endereco,
      ...plano.carteiras.filter((c) => c.cadastrada).map((c) => c.endereco),
    ].sort();
    expect([...plano.cadastradas].sort()).toEqual(esperadas);
    expect(plano.carteiras.filter((c) => !c.cadastrada).map((c) => c.perfil).sort()).toEqual(["externa", "sem-cadastro"]);
    // há alguém da estrutura que só recebeu por transferência: é a lista que evita o falso alarme
    const emitidas = new Set(doTipo(plano, "emitir").map((p) => p.para));
    expect(plano.carteiras.some((c) => c.cadastrada && !emitidas.has(c.endereco) && BigInt(c.saldoFinal) > 0n)).toBe(true);
  });
});

describe("plano do setup x motor de dados do nucleo/ (simulação, sem rede)", () => {
  const completo = montarPlano(COM_VALOR);
  const sim = simular(completo);

  it("o saldo final de cada carteira no plano é o que o motor reconstrói pelos eventos", () => {
    const saldos = reconstruirSaldos(sim.eventos);
    for (const c of completo.carteiras) {
      if (c.rotulo === "sem-movimentacao") expect(saldos[c.endereco], c.nome).toBeUndefined();
      else expect(saldos[c.endereco]?.toString(), c.nome).toBe(c.saldoFinal);
    }
    expect(Object.keys(saldos).sort()).toEqual(
      completo.carteiras.filter((c) => c.rotulo !== "sem-movimentacao").map((c) => c.endereco).sort(),
    );
    const total = Object.values(saldos).reduce((s, v) => s + v, 0n);
    expect(total.toString()).toBe(completo.suprimentoFinal);
    for (const v of Object.values(saldos)) expect(v >= 0n).toBe(true);
  });

  it("os bloqueios do plano são os que o motor reconstrói", () => {
    const bloqueios = reconstruirBloqueios(sim.eventos);
    const bloqueadas = Object.entries(bloqueios).filter(([, b]) => b).map(([c]) => c).sort();
    expect(bloqueadas).toEqual(completo.carteiras.filter((c) => c.bloqueadaNoFim).map((c) => c.endereco).sort());
  });

  it("as anomalias que o plano anuncia são exatamente as que o motor detecta", () => {
    const saldos = reconstruirSaldos(sim.eventos);
    const conferir = Object.fromEntries(
      Object.entries(saldos).map(([c, v]) => [c, { saldoOnChain: v.toString(), saldoReconstruido: v.toString() }]),
    );
    const detectadas = detectarAnomalias(sim.eventos, conferir, sim.valores, sim.tentativasRecusadas, {
      cadastradas: completo.cadastradas,
    });
    const chave = (a: { tipo: string; carteira?: string | null | undefined }) => `${a.tipo}|${a.carteira ?? ""}`;
    expect(detectadas.map(chave).sort()).toEqual(completo.anomalias.map(chave).sort());
  });

  it("sem a lista de cadastradas, o motor acusaria também quem só recebeu por transferência", () => {
    const semLista = detectarAnomalias(sim.eventos, {}, {}, [], {});
    const comLista = detectarAnomalias(sim.eventos, {}, {}, [], { cadastradas: completo.cadastradas });
    const destinos = (lista: typeof semLista) => lista.filter((a) => a.tipo === "DESTINO_SEM_CADASTRO").length;
    expect(destinos(semLista)).toBeGreaterThan(destinos(comLista));
  });

  it("todo tipo de anomalia aparece pelo menos uma vez, ou está declarado como impossível com transações reais", () => {
    const planejados = new Set(completo.anomalias.map((a) => a.tipo));
    const impossiveis = Object.keys(ANOMALIAS_FORA_DA_REDE) as TipoAnomalia[];
    expect([...impossiveis].sort()).toEqual(["EVENTO_DUPLICADO", "SALDO_DIVERGENTE"]);
    for (const motivo of Object.values(ANOMALIAS_FORA_DA_REDE)) expect(motivo.length).toBeGreaterThan(20);
    for (const tipo of TIPOS_DE_ANOMALIA) {
      expect(planejados.has(tipo) !== impossiveis.includes(tipo), tipo).toBe(true);
    }
    expect([...TIPOS_DE_ANOMALIA].sort()).toEqual(
      [
        "DESTINO_SEM_CADASTRO",
        "EMISSAO_SEM_REFERENCIA",
        "EVENTO_DUPLICADO",
        "ORIGEM_DESCONHECIDA",
        "SALDO_DIVERGENTE",
        "TENTATIVA_COM_BLOQUEIO",
        "VALOR_DESATUALIZADO",
      ].sort(),
    );
    // cada anomalia aponta para um passo que existe
    const ids = new Set(completo.passos.map((p) => p.id));
    for (const a of completo.anomalias) expect(ids.has(a.passo), a.passo).toBe(true);
  });

  it("sem a correção de preço, o valor desatualizado não é planejado (e o resto continua igual)", () => {
    const semCorrecao = montarPlano({ ...CONFIG, valor: { snapshotId: 1, dataISO: "2026-12-01" } });
    expect(semCorrecao.anomalias.some((a) => a.tipo === "VALOR_DESATUALIZADO")).toBe(false);
    expect(doTipo(semCorrecao, "publicarValor")).toHaveLength(1);
    expect(doTipo(semCorrecao, "corrigirValor")).toHaveLength(0);
    expect(doTipo(plano, "publicarValor")).toHaveLength(0);
    expect(plano.anomalias).toEqual(completo.anomalias.filter((a) => a.tipo !== "VALOR_DESATUALIZADO"));
  });

  it("valor: publica o preço e o câmbio ilustrativos; com preço errado, publica o errado e corrige com motivo", () => {
    const [publicacao] = doTipo(completo, "publicarValor");
    const [correcao] = doTipo(completo, "corrigirValor");
    expect(publicacao).toMatchObject({ snapshotId: 1, dataISO: "2026-12-01", precoCotaUSD6: "10020000", cambioBRLporUSD6: "5000000", fase: "valor" });
    expect(correcao).toMatchObject({ snapshotId: 1, precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", fase: "valor" });
    expect(correcao!.motivo.length).toBeGreaterThan(10);
    expect(sim.valores).toEqual({
      "1": { versao: 2, dataISO: "2026-12-01", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: true },
    });
    for (const ruim of ["2026-02-30", "01/12/2026", "2026-13-01", ""]) {
      expect(() => montarPlano({ ...CONFIG, valor: { snapshotId: 1, dataISO: ruim } }), ruim).toThrow(/data/);
    }
    expect(() => montarPlano({ ...CONFIG, valor: { snapshotId: 0, dataISO: "2026-12-01" } })).toThrow(/foto/);
    expect(() => montarPlano({ ...CONFIG, valor: { snapshotId: 1, dataISO: "2026-12-01", precoErradoUSD6: "10200000" } })).toThrow(/igual/);
  });
});
