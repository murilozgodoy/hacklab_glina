// Setup de ponta a ponta numa rede local (Anvil, do Foundry), com os três contratos de verdade.
// Roda o setup inteiro (com duas quedas simuladas no meio e uma corrida pela impressão de um
// cadeado), confere a rede e depois passa os dados pelo motor do nucleo/ (indexar, anomalias,
// tradutor, foto). Se o motor e os dados do setup discordarem, o teste falha: não se ajusta
// nenhum dos dois lados aqui.
//
// Sobe o PRÓPRIO Anvil, numa porta livre, e o encerra pelo PID (outras sessões também usam Anvil).
// Roda duas vezes: com --hardfork amsterdam (o mais perto da Sepolia de hoje, onde criar conta e
// gravar dado novo ficou ~7x mais caro) e com o hardfork padrão do Anvil (regras antigas).
// Precisa de `anvil` e `forge`. Sem eles, o teste é pulado (e avisa). Nunca toca rede pública.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  campoParaHex,
  diaEmBrasilia,
  fotoDoCache,
  grupoDeAnonimato,
  hexParaCampo,
  impressao,
  indexar,
  localizarNaFoto,
  raizDaFoto,
  reconstruirSaldos,
  traduzir,
  type Cache,
  type Endereco,
  type Foto,
  type TentativaRecusada,
} from "@hacklab/nucleo";
import { createPublicClient, createTestClient, createWalletClient, encodeDeployData, http, parseEther, type Abi, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { lerArtefatos } from "../setup/contratos";
import type { Estado } from "../setup/estado";
import { publicarDados } from "../publicar-dados";
import { executarSetup, FONTE_DAS_TENTATIVAS, type OpcoesDoSetup, type Relatorio } from "../setup/executar";
import { montarPlano, MOTIVO_DA_CORRECAO, ROTULOS, type CarteiraDoPlano } from "../setup/plano";
import { dadosDoRevert } from "../setup/rede";
import { derivarSegredo } from "../setup/segredos";
import { HARDFORKS, subirAnvil, temFoundry, type Anvil } from "./apoio/anvil";

// Frase e chave que não são públicas, para os casos que simulam a Sepolia passarem da trava
// contra as contas do Anvil e chegarem à conferência que testam. Nada é enviado com elas.
// A frase foi gerada uma vez (viem, generateMnemonic) só para os testes: não é de nenhuma ferramenta
// (a "legal winner …" dos vetores do BIP39 passou a ser barrada pela trava, revisão de 01/12).
const CONTAS_NAO_PUBLICAS = { mnemonico: "popular universe soon scheme skull lens truck time enroll lounge hill else", chaveDoAdmin: `0x${"11".repeat(32)}` as const };

// Chave e frase PÚBLICAS de desenvolvimento do Anvil (Foundry): todo mundo as conhece, não
// guardam nada de valor e só existem na rede local, chainId 31337.
const CHAVE_ANVIL = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const MNEMONICO_ANVIL = "test test test test test test test test test test test junk";
const SEMENTE = "semente-do-teste-no-anvil";
/** Semente que passa na regra de rede pública: 48 algarismos hexadecimais, sem repetição. */
const SEMENTE_PUBLICA = "9f3c1a7e5b2d4c6f8a0e1b3d5f7a9c2e4b6d8f0a1c3e5a7b";
const PRECO_ERRADO = "10020000";

const PASTA_CONTRATOS = fileURLToPath(new URL("../../contracts/", import.meta.url));

const comFoundry = temFoundry();
if (!comFoundry) console.warn("setup.anvil.test.ts PULADO: anvil ou forge não encontrados");

class QuedaSimulada extends Error {}

describe.skipIf(!comFoundry).each(HARDFORKS)("setup de ponta a ponta no Anvil (hardfork %s)", (hardfork) => {
  let anvil: Anvil;
  let url: string;
  let pasta: string;
  let opcoes: OpcoesDoSetup;
  const linhas: string[] = [];

  const plano = montarPlano({
    mnemonico: MNEMONICO_ANVIL,
    admin: privateKeyToAccount(CHAVE_ANVIL).address,
  });
  const esperado = montarPlano({
    mnemonico: MNEMONICO_ANVIL,
    admin: privateKeyToAccount(CHAVE_ANVIL).address,
    valor: { snapshotId: 2, dataISO: "2026-12-01", precoErradoUSD6: PRECO_ERRADO },
  });
  const w = (nome: string): CarteiraDoPlano => {
    const achada = plano.carteiras.find((c) => c.nome === nome);
    if (achada === undefined) throw new Error(`sem a carteira ${nome}`);
    return achada;
  };
  /**
   * Quem entra na foto, pela regra do snapshot (nucleo/src/snapshot.ts): cadeado registrado, saldo
   * maior que zero e carteira não bloqueada. Os números dos testes saem daqui, nunca fixos.
   */
  const naFoto = (c: CarteiraDoPlano) => c.cadeado && BigInt(c.saldoFinal) > 0n && !c.bloqueadaNoFim;
  const nNaFoto = plano.carteiras.filter(naFoto).length;
  /** Os exemplos de que os testes dependem: a bloqueada fica fora; aportes e acima de 1 milhão, dentro. */
  const conferirExemplosNaFoto = () => {
    expect(naFoto(w("bloqueio"))).toBe(false);
    expect(w("bloqueio").cadeado && BigInt(w("bloqueio").saldoFinal) > 0n).toBe(true); // fica fora só por estar bloqueada
    expect(naFoto(w("aportes"))).toBe(true);
    expect(naFoto(w("acima-de-1-milhao"))).toBe(true);
  };
  /** Cada segredo de demonstração acha a sua carteira na foto, com o saldo dela; quem fica fora não é achado. */
  const conferirSegredosNaFoto = async (foto: Foto) => {
    const exemplos = lerJson<{ exemplos: { rotulo: string; carteira: Endereco; segredo: string | null; saldo: string }[] }>("exemplos.json").exemplos;
    const vistos = new Set<string>();
    for (const x of exemplos) {
      if (x.segredo === null) continue;
      const posicao = await localizarNaFoto(foto, await impressao(hexParaCampo(x.segredo)!));
      const carteira = plano.carteiras.find((c) => c.endereco === x.carteira)!;
      if (naFoto(carteira)) expect(posicao?.saldo.toString(), x.rotulo).toBe(x.saldo);
      else expect(posicao, x.rotulo).toBeNull();
      vistos.add(x.rotulo);
    }
    for (const r of ["bloqueio", "aportes", "acima-de-1-milhao"]) expect(vistos.has(r), r).toBe(true);
  };
  const artefatos = lerArtefatosSePuder();
  function lerArtefatosSePuder() {
    try {
      if (comFoundry) execFileSync("forge", ["build"], { cwd: PASTA_CONTRATOS, stdio: "ignore" });
      return lerArtefatos(PASTA_CONTRATOS);
    } catch {
      return null;
    }
  }

  let publico: ReturnType<typeof criarPublico>;
  const criarPublico = (u: string) => createPublicClient({ transport: http(u), cacheTime: 0 });
  const lerJson = <T>(nome: string) => JSON.parse(readFileSync(join(pasta, nome), "utf8")) as T;
  const estado = () => lerJson<Estado>("estado.json");

  type SetupJson = {
    conferido: boolean;
    chainId: number;
    contratos: { cotaToken: Endereco; cadeados: Endereco; valorCota: Endereco };
    blocosDePublicacao: { cotaToken: number; cadeados: number; valorCota: number };
    blocoInicial: number;
    papeis: { admin: Endereco; emissor: Endereco; compliance: Endereco };
    carteiras: { indice: number; endereco: Endereco; rotulo: string | null; nome: string; temCadeado: boolean; saldo: string | null }[];
    transacoes: Record<string, { hash: Hex; bloco: number; status: string; gasUsado: string }>;
    tentativasRecusadas: TentativaRecusada[];
    gruposDeAnonimato: { sessentaMil: number; umMilhao: number };
    resumo: { transacoesMineradas: number; gasTotal: string; custoWei: string };
  };
  let setup: SetupJson;
  const ler = <T>(contrato: "CotaToken" | "Cadeados" | "ValorCota", functionName: string, args: unknown[] = []) =>
    publico.readContract({
      address: { CotaToken: setup.contratos.cotaToken, Cadeados: setup.contratos.cadeados, ValorCota: setup.contratos.valorCota }[contrato],
      abi: artefatos![contrato].abi as Abi,
      functionName,
      args,
    }) as Promise<T>;
  const impressaoHex = async (c: CarteiraDoPlano, tentativa: number) => campoParaHex(await impressao(derivarSegredo(SEMENTE, c.indice, tentativa)));

  // Resultado das quatro execuções feitas no beforeAll.
  let queda1: unknown;
  let queda2: unknown;
  let estadoDepoisDaQueda1: Estado;
  let estadoDepoisDaQueda2: Estado;
  let completa: Relatorio;
  let repetida: Relatorio;
  let noncesDepoisDaCompleta: number[];
  let blocoDepoisDaCompleta: bigint;
  let noncesDepoisDaRepetida: number[];
  let blocoDepoisDaRepetida: bigint;
  let estranho: Endereco;
  const todasAsContas = [plano.admin, plano.emissor.endereco, plano.compliance.endereco, ...plano.carteiras.map((c) => c.endereco)];
  const nonces = () => Promise.all(todasAsContas.map((address) => publico.getTransactionCount({ address })));

  beforeAll(async () => {
    anvil = await subirAnvil({ hardfork });
    url = anvil.url;
    publico = criarPublico(url);
    pasta = mkdtempSync(join(tmpdir(), "setup-anvil-"));
    opcoes = {
      url,
      chainId: 31337,
      chaveDoAdmin: CHAVE_ANVIL,
      mnemonico: MNEMONICO_ANVIL,
      sementeDosSegredos: SEMENTE,
      pastaDeSaida: pasta,
      pastaDosContratos: PASTA_CONTRATOS,
      log: (m) => linhas.push(m),
    };

    // 1ª execução: cai logo DEPOIS de enviar uma transferência (a transação entra em bloco, mas o
    // recibo não chega a ser gravado).
    queda1 = await executarSetup({
      ...opcoes,
      ganchos: {
        depoisDeEnviar: (id) => {
          if (id.includes("transferir:aportes:aportes")) throw new QuedaSimulada(id);
        },
      },
    }).catch((e: unknown) => e);
    estadoDepoisDaQueda1 = estado();

    // 2ª execução: cai DEPOIS de assinar e ANTES de enviar o primeiro lote de cadeados.
    queda2 = await executarSetup({
      ...opcoes,
      ganchos: {
        depoisDeAssinar: (id) => {
          if (id === "cadeados:registrar:aportes:t0") throw new QuedaSimulada(id);
        },
      },
    }).catch((e: unknown) => e);
    estadoDepoisDaQueda2 = estado();

    // Entre as execuções, um estranho registra antes duas impressões (ADR 0023, corrida pela impressão):
    // a da "aportes", cuja transação já estava assinada, e a de uma carteira que ainda não assinou nada.
    const chaveDoEstranho = generatePrivateKey();
    const contaDoEstranho = privateKeyToAccount(chaveDoEstranho);
    const outroEstranho = privateKeyToAccount(generatePrivateKey());
    estranho = contaDoEstranho.address.toLowerCase() as Endereco;
    const teste = createTestClient({ mode: "anvil", transport: http(url) });
    const cadeados = lerJson<SetupJson>("setup.json").contratos.cadeados;
    for (const [conta, alvo] of [
      [contaDoEstranho, w("aportes")],
      [outroEstranho, w("investidor-04")],
    ] as const) {
      await teste.setBalance({ address: conta.address, value: parseEther("1") });
      const carteira = createWalletClient({ account: conta, transport: http(url) });
      const hash = await carteira.writeContract({
        chain: null,
        address: cadeados,
        abi: artefatos!.Cadeados.abi as Abi,
        functionName: "registrar",
        args: [await impressaoHex(alvo, 0)],
      });
      expect((await publico.waitForTransactionReceipt({ hash })).status).toBe("success");
    }

    // 3ª execução: termina tudo. A fase valor fica de fora: só roda quando pedida (--snapshot).
    completa = await executarSetup(opcoes);
    noncesDepoisDaCompleta = await nonces();
    blocoDepoisDaCompleta = await publico.getBlockNumber();

    // 4ª execução: não há mais nada a fazer.
    repetida = await executarSetup(opcoes);
    noncesDepoisDaRepetida = await nonces();
    blocoDepoisDaRepetida = await publico.getBlockNumber();
    setup = lerJson<SetupJson>("setup.json");
  }, 300_000);

  afterAll(() => {
    anvil?.parar(); // pelo PID, nunca pelo nome
    if (pasta) rmSync(pasta, { recursive: true, force: true });
  });

  it("estimativas deste hardfork comparadas com as da Sepolia (01/12, 00h30)", async () => {
    // A integração roda nos dois hardforks; o padrão dos cenários é o que fica mais perto da Sepolia.
    const sepolia = { contaNova: 207_391n, CotaToken: 7_178_566n, Cadeados: 4_854_543n, ValorCota: 7_390_579n };
    const admin = plano.admin;
    const publicar = (nome: "CotaToken" | "Cadeados" | "ValorCota") =>
      publico.estimateGas({
        account: admin,
        data: encodeDeployData({
          abi: artefatos![nome].abi as Abi,
          bytecode: artefatos![nome].bytecode,
          args: nome === "CotaToken" ? [admin, plano.emissor.endereco, plano.compliance.endereco] : [admin],
        }),
      });
    const aqui = {
      contaNova: await publico.estimateGas({ account: admin, to: privateKeyToAccount(generatePrivateKey()).address, value: 1n }),
      CotaToken: await publicar("CotaToken"),
      Cadeados: await publicar("Cadeados"),
      ValorCota: await publicar("ValorCota"),
    };
    const desvio = Object.fromEntries(
      (Object.keys(sepolia) as (keyof typeof sepolia)[]).map((k) => [k, Number(((aqui[k] - sepolia[k]) * 10_000n) / sepolia[k]) / 100]),
    );
    console.log(`hardfork ${hardfork}: estimativas ${JSON.stringify(Object.fromEntries(Object.entries(aqui).map(([k, v]) => [k, Number(v)])))}; desvio da Sepolia em % ${JSON.stringify(desvio)}`);
    for (const [k, d] of Object.entries(desvio)) {
      if (hardfork === "amsterdam") expect(Math.abs(d), k).toBeLessThan(2);
      if (hardfork === "padrao") expect(d, k).toBeLessThan(-80); // regras antigas: muito mais barato que a Sepolia
    }
  });

  // ---------------------------------------------------------------- retomada

  it("as duas quedas simuladas param o setup, e o que já foi feito fica no estado", () => {
    expect(queda1).toBeInstanceOf(QuedaSimulada);
    expect(queda2).toBeInstanceOf(QuedaSimulada);
    // queda 1: a transferência ficou "assinada" (enviada, sem recibo gravado)
    const assinadas1 = Object.entries(estadoDepoisDaQueda1.passos).filter(([, r]) => r.situacao === "assinada");
    expect(assinadas1.map(([id]) => id)).toEqual([expect.stringContaining("transferir:aportes:aportes")]);
    // queda 2: o primeiro lote de cadeados ficou assinado e não foi enviado; a transferência foi retomada sem reenvio
    const assinadas2 = Object.entries(estadoDepoisDaQueda2.passos).filter(([, r]) => r.situacao === "assinada");
    expect(assinadas2).toHaveLength(8);
    for (const [id] of assinadas2) expect(id).toMatch(/^cadeados:registrar:.*:t0$/);
    const retomada = Object.entries(estadoDepoisDaQueda2.passos).find(([id]) => id.includes("transferir:aportes:aportes"))![1];
    expect(retomada).toMatchObject({ situacao: "minerada", status: "success", hash: assinadas1[0]![1].hash });
    expect(linhas.some((l) => /retomando .*transferir:aportes:aportes.* já estava em bloco/.test(l))).toBe(true);
    expect(linhas.some((l) => /retomando cadeados:registrar:aportes:t0: reenviando a mesma transação/.test(l))).toBe(true);
  });

  it("no fim, cada transação foi enviada uma vez só: os nonces da rede somam o que o estado registra", () => {
    expect(completa.conferido).toBe(true);
    const mineradas = Object.values(estado().passos);
    expect(mineradas.every((r) => r.situacao === "minerada")).toBe(true);
    expect(completa.transacoesNoEstado).toBe(mineradas.length);
    expect(noncesDepoisDaCompleta.reduce((s, n) => s + n, 0)).toBe(mineradas.length);
    // nenhuma transação repetida: cada (carteira, nonce) aparece uma vez, e cada hash também
    expect(new Set(mineradas.map((r) => `${r.de}:${r.nonce}`)).size).toBe(mineradas.length);
    expect(new Set(mineradas.map((r) => r.hash)).size).toBe(mineradas.length);
    // os passos do plano estão todos lá
    for (const p of plano.passos) expect(estado().passos[p.id]?.situacao, p.id).toBe("minerada");
  });

  it("rodar de novo não envia nenhuma transação e não muda a rede", () => {
    expect(repetida.transacoesEnviadas).toBe(0);
    expect(repetida.conferido).toBe(true);
    expect(noncesDepoisDaRepetida).toEqual(noncesDepoisDaCompleta);
    expect(blocoDepoisDaRepetida).toBe(blocoDepoisDaCompleta);
    expect(repetida.transacoesNoEstado).toBe(completa.transacoesNoEstado);
    expect(repetida.gasTotal).toBe(completa.gasTotal);
  });

  it("estado de outro cenário é recusado: mudar o número de carteiras não continua por cima, e a mensagem diz o que mudou", async () => {
    await expect(executarSetup({ ...opcoes, nCarteiras: 40 })).rejects.toThrow(/plano mudou.*mudou o cenário \(SETUP_MNEMONIC, SETUP_N_CARTEIRAS/s);
    await expect(executarSetup({ ...opcoes, nCarteiras: 40 })).rejects.not.toThrow(/preço/);
    expect(await publico.getBlockNumber()).toBe(blocoDepoisDaRepetida);
  });

  it("recusa rede pública sem confirmação, RPC em outra rede e semente fraca, sem enviar nada", async () => {
    // Tudo aqui aponta para o Anvil local: nenhuma chamada sai da máquina.
    await expect(executarSetup({ ...opcoes, chainId: 11155111 })).rejects.toThrow(/--confirmo-rede 11155111/);
    await expect(executarSetup({ ...opcoes, chainId: 11155111, redePublicaConfirmada: 1 })).rejects.toThrow(/--confirmo-rede/);
    await expect(
      executarSetup({ ...opcoes, ...CONTAS_NAO_PUBLICAS, chainId: 11155111, redePublicaConfirmada: 11155111, sementeDosSegredos: SEMENTE_PUBLICA, pastaDeSaida: join(pasta, "outra") }),
    ).rejects.toThrow(/o RPC está na rede 31337/);
    await expect(executarSetup({ ...opcoes, chainId: 11155111, redePublicaConfirmada: 11155111, sementeDosSegredos: "uma-semente-bem-comprida" })).rejects.toThrow(/32 algarismos hexadecimais/);
    await expect(executarSetup({ ...opcoes, sementeDosSegredos: " " })).rejects.toThrow(/semente/);
    expect(await publico.getBlockNumber()).toBe(blocoDepoisDaRepetida);
  });

  it("orçamento: cada carteira de teste recebeu o calculado, sem recarga, e gastou menos do que recebeu", async () => {
    const e = estado();
    expect(Object.keys(e.passos).some((id) => id.startsWith("fundos:recarga"))).toBe(false);
    let abastecidas = 0;
    for (const [id, r] of Object.entries(e.passos)) {
      if (!id.startsWith("fundos:")) continue;
      const tx = await publico.getTransaction({ hash: r.hash });
      const quem = tx.to!.toLowerCase();
      const gastou = Object.values(e.passos)
        .filter((x) => x.de === quem && x.situacao === "minerada")
        .reduce((soma, x) => soma + BigInt(x.gasUsado!) * BigInt(x.precoDoGas!), 0n);
      expect(gastou, id).toBeGreaterThan(0n);
      // As dez primeiras contas da frase de teste do Anvil já nascem com 10000 ETH: o orçamento manda só 1 wei.
      const indice = [plano.emissor, plano.compliance, ...plano.carteiras].find((c) => c.endereco === quem)!.indice;
      if (indice < 10) {
        expect(tx.value, id).toBe(1n);
        continue;
      }
      expect(gastou, id).toBeLessThanOrEqual(tx.value);
      expect(await publico.getBalance({ address: quem as Endereco }), id).toBe(tx.value - gastou);
      abastecidas++;
    }
    const paraFora = plano.passos.filter((p) => p.tipo === "fundos" && [plano.emissor, plano.compliance, ...plano.carteiras].find((c) => c.endereco === p.para)!.indice >= 10);
    expect(abastecidas).toBe(paraFora.length);
    expect(abastecidas).toBeGreaterThan(20);
    // os limites de gás vieram da estimativa (com margem), não de um número fixo
    const registro = e.passos["cadeados:registrar:investidor-20:t0"]!;
    expect(BigInt(registro.gas!)).toBeGreaterThan(BigInt(registro.gasUsado!));
    expect(BigInt(registro.gas!)).toBeLessThan((BigInt(registro.gasUsado!) * 14n) / 10n);
    // tentativas recusadas: o motivo foi conferido na rede depois do recibo
    for (const [id, r] of Object.entries(e.passos)) if (id.startsWith("tentativas:")) expect(r.recusa, id).toBe("CarteiraBloqueada");
  });

  // ---------------------------------------------------------------- a rede

  it("saldos, total de cotas e bloqueios na rede são os do plano", async () => {
    for (const c of plano.carteiras) {
      expect((await ler<bigint>("CotaToken", "balanceOf", [c.endereco])).toString(), c.nome).toBe(c.saldoFinal);
      expect(await ler<boolean>("CotaToken", "bloqueada", [c.endereco]), c.nome).toBe(c.bloqueadaNoFim);
    }
    expect((await ler<bigint>("CotaToken", "totalSupply")).toString()).toBe(plano.suprimentoFinal);
    expect(await ler<number>("CotaToken", "decimals")).toBe(6);
    expect(plano.carteiras.filter((c) => c.bloqueadaNoFim).map((c) => c.rotulo)).toEqual(["bloqueio"]);
    // a carteira "sem-movimentacao" não assinou nada
    expect(await publico.getTransactionCount({ address: w("sem-movimentacao").endereco })).toBe(0);
  });

  it("papéis: quem publica é ADMIN; EMISSOR e COMPLIANCE são carteiras separadas", async () => {
    const zero = `0x${"00".repeat(32)}`;
    const papelEmissor = await ler<Hex>("CotaToken", "EMISSOR");
    const papelCompliance = await ler<Hex>("CotaToken", "COMPLIANCE");
    expect(await ler<boolean>("CotaToken", "hasRole", [zero, plano.admin])).toBe(true);
    expect(await ler<boolean>("CotaToken", "hasRole", [papelEmissor, plano.emissor.endereco])).toBe(true);
    expect(await ler<boolean>("CotaToken", "hasRole", [papelCompliance, plano.compliance.endereco])).toBe(true);
    expect(await ler<boolean>("CotaToken", "hasRole", [papelEmissor, plano.admin])).toBe(false);
    expect(await ler<boolean>("CotaToken", "hasRole", [papelCompliance, plano.admin])).toBe(false);
    expect(await ler<boolean>("Cadeados", "hasRole", [zero, plano.admin])).toBe(true);
    expect(await ler<boolean>("ValorCota", "hasRole", [zero, plano.admin])).toBe(true);
    expect(setup.papeis).toEqual({ admin: plano.admin, emissor: plano.emissor.endereco, compliance: plano.compliance.endereco });
  });

  it("cadeados: cada carteira registrou o seu; quem perdeu a corrida usou outro segredo; uma trocou", async () => {
    const tentativaEsperada = (c: CarteiraDoPlano) =>
      c.nome === "aportes" || c.nome === "investidor-04" || c.trocaCadeado ? 1 : 0;
    const e = estado();
    for (const c of plano.carteiras) {
      const naRede = await ler<Hex>("Cadeados", "impressaoDe", [c.endereco]);
      if (!c.cadeado) {
        expect(BigInt(naRede), c.nome).toBe(0n);
        expect(e.cadeados[c.endereco], c.nome).toBeUndefined();
        continue;
      }
      const t = tentativaEsperada(c);
      expect(naRede.toLowerCase(), c.nome).toBe(await impressaoHex(c, t));
      expect(e.cadeados[c.endereco], c.nome).toEqual({ tentativa: t, impressao: naRede.toLowerCase(), trocou: c.trocaCadeado });
    }
    // a impressão que o estranho registrou antes ficou com ele, e não serve para nada sem o segredo
    expect((await ler<Hex>("Cadeados", "impressaoDe", [estranho])).toLowerCase()).toBe(await impressaoHex(w("aportes"), 0));
    // o registro da "aportes" com o primeiro segredo foi minerado e recusado; o segundo passou
    expect(e.passos["cadeados:registrar:aportes:t0"]).toMatchObject({ situacao: "minerada", status: "reverted" });
    expect(e.passos["cadeados:registrar:aportes:t1"]).toMatchObject({ situacao: "minerada", status: "success" });
    // a outra nem chegou a enviar o primeiro: viu a impressão usada antes de assinar
    expect(e.passos["cadeados:registrar:investidor-04:t0"]).toBeUndefined();
    expect(e.passos["cadeados:registrar:investidor-04:t1"]).toMatchObject({ status: "success" });
    // troca de cadeado: a impressão antiga continua marcada como usada e não é mais a da carteira
    const quemTroca = plano.carteiras.find((c) => c.trocaCadeado)!;
    const antiga = await impressaoHex(quemTroca, 0);
    expect(await ler<boolean>("Cadeados", "impressaoUsada", [antiga])).toBe(true);
    expect((await ler<Hex>("Cadeados", "impressaoDe", [quemTroca.endereco])).toLowerCase()).not.toBe(antiga);
    expect(e.passos[`cadeados:trocar:${quemTroca.nome}:t1`]).toMatchObject({ status: "success" });
  });

  it("grupos de anonimato na rede: pelo menos 5 cadeados com saldo em cada faixa", async () => {
    let sessentaMil = 0;
    let umMilhao = 0;
    for (const c of plano.carteiras) {
      const saldo = await ler<bigint>("CotaToken", "balanceOf", [c.endereco]);
      const temCadeado = BigInt(await ler<Hex>("Cadeados", "impressaoDe", [c.endereco])) !== 0n;
      const bloqueada = await ler<boolean>("CotaToken", "bloqueada", [c.endereco]);
      // A regra da foto (nucleo/src/snapshot.ts): cadeado, saldo maior que zero e não bloqueada.
      if (!temCadeado || saldo === 0n || bloqueada) continue;
      if (saldo >= 1_176_470_589n) sessentaMil++;
      if (saldo >= 19_607_843_138n) umMilhao++;
    }
    expect(sessentaMil).toBeGreaterThanOrEqual(5);
    expect(umMilhao).toBeGreaterThanOrEqual(5);
    expect({ sessentaMil, umMilhao }).toEqual({ sessentaMil: plano.grupos.sessentaMilSemBloqueadas, umMilhao: plano.grupos.umMilhaoSemBloqueadas });
    expect(setup.gruposDeAnonimato).toEqual({ sessentaMil, umMilhao });
    expect(completa.grupos).toEqual({ sessentaMil, umMilhao });
  });

  it("tentativas recusadas: mineradas com status 0, sem nenhum evento, gravadas no formato da seção 6.2", async () => {
    const planejadas = plano.passos.filter((p) => p.tipo === "tentativa");
    expect(setup.tentativasRecusadas).toHaveLength(planejadas.length);
    expect(planejadas.length).toBe(5);
    for (const p of planejadas) {
      if (p.tipo !== "tentativa") continue;
      const hash = setup.transacoes[p.id]!.hash;
      const recibo = await publico.getTransactionReceipt({ hash });
      expect(recibo.status, p.id).toBe("reverted");
      expect(recibo.logs, p.id).toHaveLength(0);
      const bloco = await publico.getBlock({ blockNumber: recibo.blockNumber });
      const gravada = setup.tentativasRecusadas.find((t) => t.txHash === hash);
      // exatamente estes campos, nem mais nem menos
      expect(gravada, p.id).toEqual({
        txHash: hash,
        bloco: Number(recibo.blockNumber),
        timestamp: Number(bloco.timestamp),
        de: p.de,
        para: p.para,
        quantidade: p.quantidade,
        carteira: p.bloqueada,
        motivo: "CARTEIRA_BLOQUEADA",
        fonte: FONTE_DAS_TENTATIVAS,
      });
      // repetir a chamada naquele bloco devolve o erro CarteiraBloqueada (0xb68e07ad) com a carteira bloqueada
      const tx = await publico.getTransaction({ hash });
      const erro = await publico.call({ account: tx.from, to: tx.to, data: tx.input, blockNumber: recibo.blockNumber - 1n }).catch((e: unknown) => e);
      expect(dadosDoRevert(erro), p.id).toBe(`0xb68e07ad${"0".repeat(24)}${p.bloqueada.slice(2)}`);
    }
    expect(FONTE_DAS_TENTATIVAS).toBe("script de setup");
    expect(lerJson<TentativaRecusada[]>("tentativas-recusadas.json")).toEqual(setup.tentativasRecusadas);
    // nos dois sentidos
    const bloqueada = w("bloqueio").endereco;
    expect(setup.tentativasRecusadas.some((t) => t.de === bloqueada && t.para !== null)).toBe(true);
    expect(setup.tentativasRecusadas.some((t) => t.para === bloqueada && t.de !== null)).toBe(true);
  });

  // ---------------------------------------------------------------- as saídas

  it("setup.json: contratos, bloco real de cada publicação, carteiras e o hash de cada passo", async () => {
    expect(setup).toMatchObject({ conferido: true, chainId: 31337 });
    for (const [nome, chave] of [["CotaToken", "cotaToken"], ["Cadeados", "cadeados"], ["ValorCota", "valorCota"]] as const) {
      const passo = plano.passos.find((p) => p.tipo === "publicar" && p.contrato === nome)!;
      const recibo = await publico.getTransactionReceipt({ hash: setup.transacoes[passo.id]!.hash });
      expect(recibo.contractAddress?.toLowerCase(), nome).toBe(setup.contratos[chave]);
      expect(Number(recibo.blockNumber), nome).toBe(setup.blocosDePublicacao[chave]);
      expect((await publico.getCode({ address: setup.contratos[chave] }))!.length).toBeGreaterThan(2);
    }
    expect(setup.blocoInicial).toBe(Math.min(...Object.values(setup.blocosDePublicacao)));
    expect(setup.carteiras.map((c) => [c.indice, c.endereco, c.rotulo, c.temCadeado, c.saldo])).toEqual(
      plano.carteiras.map((c) => [c.indice, c.endereco, c.rotulo, c.cadeado, c.saldoFinal]),
    );
    for (const [id, t] of Object.entries(setup.transacoes)) {
      expect(t.hash, id).toMatch(/^0x[0-9a-f]{64}$/);
      expect(t.bloco, id).toBeGreaterThan(0);
    }
    expect(setup.resumo.transacoesMineradas).toBe(completa.transacoesNoEstado);
    expect(setup.resumo.gasTotal).toBe(completa.gasTotal);
  });

  it("exemplos.json: só as carteiras de exemplo, no formato do site, com segredos que abrem os cadeados da rede", async () => {
    const exemplos = lerJson<{ aviso: string; chainId: number; exemplos: { rotulo: string; carteira: Endereco; segredo: string | null; saldo: string; rotulosComprovante: string[] }[] }>("exemplos.json");
    expect(exemplos.aviso).toMatch(/FICTÍCIOS/);
    expect(exemplos.exemplos.map((x) => x.rotulo)).toEqual([...ROTULOS]);
    expect(Object.fromEntries(exemplos.exemplos.map((x) => [x.rotulo, x.rotulosComprovante]))).toEqual({
      aportes: ["passa-60-mil"],
      bloqueio: [],
      "sem-movimentacao": [],
      zerada: [],
      atencao: ["nao-passa"],
      "acima-de-1-milhao": ["passa-1-milhao"],
    });
    for (const x of exemplos.exemplos) {
      const c = w(x.rotulo);
      // as chaves de web/public/dev/exemplos.json, mais os rótulos das telas do comprovante
      expect(Object.keys(x)).toEqual(["rotulo", "carteira", "segredo", "saldo", "rotulosComprovante"]);
      expect(x.carteira).toBe(x.carteira.toLowerCase());
      expect(x).toMatchObject({ carteira: c.endereco, saldo: c.saldoFinal });
      const naRede = await ler<Hex>("Cadeados", "impressaoDe", [c.endereco]);
      if (!c.cadeado) {
        expect(x.segredo, x.rotulo).toBeNull();
        continue;
      }
      expect(x.segredo, x.rotulo).toMatch(/^0x[0-9a-f]{64}$/);
      const segredo = hexParaCampo(x.segredo);
      expect(segredo, x.rotulo).not.toBeNull();
      expect(campoParaHex(await impressao(segredo!)), x.rotulo).toBe(naRede.toLowerCase());
    }
  });

  it("nenhum arquivo de saída traz chave, frase, semente ou segredo de carteira que não é de exemplo", () => {
    const arquivos = readdirSync(pasta).filter((nome) => nome.endsWith(".json"));
    expect(arquivos.sort()).toEqual(["cadastradas.json", "enderecos.json", "estado.json", "exemplos.json", "setup.json", "tentativas-recusadas.json"]);
    const proibidos: string[] = [CHAVE_ANVIL.slice(2), MNEMONICO_ANVIL, SEMENTE];
    for (const c of plano.carteiras.filter((x) => x.cadeado)) {
      for (let t = 0; t < 3; t++) {
        // das carteiras de exemplo só sai o segredo que está valendo, e só em exemplos.json
        const segredo = campoParaHex(derivarSegredo(SEMENTE, c.indice, t)).slice(2);
        proibidos.push(segredo);
      }
    }
    const permitidos = new Set(
      lerJson<{ exemplos: { segredo: string | null }[] }>("exemplos.json").exemplos.flatMap((x) => (x.segredo === null ? [] : [x.segredo.slice(2)])),
    );
    expect(permitidos.size).toBe(5);
    for (const nome of arquivos) {
      const texto = readFileSync(join(pasta, nome), "utf8").toLowerCase();
      for (const p of proibidos) {
        if (nome === "exemplos.json" && permitidos.has(p)) continue;
        expect(texto.includes(p.toLowerCase()), `${nome} contém um valor proibido`).toBe(false);
      }
    }
  });

  it("publicar-dados aceita as saídas de verdade do setup (com --local, por ser o Anvil) e as copia sem mudar nada", () => {
    const destino = mkdtempSync(join(tmpdir(), "setup-publicar-"));
    try {
      expect(() => publicarDados({ chainId: 31337, origem: pasta, destino, log: () => {} })).toThrow(/--local/);
      publicarDados({ chainId: 31337, origem: pasta, destino, local: true, log: () => {} });
      for (const nome of ["exemplos.json", "enderecos.json", "tentativas-recusadas.json"]) {
        expect(readFileSync(join(destino, nome), "utf8"), nome).toBe(readFileSync(join(pasta, nome), "utf8"));
      }
      expect(readdirSync(destino).sort()).toEqual(["enderecos.json", "exemplos.json", "tentativas-recusadas.json"]);
    } finally {
      rmSync(destino, { recursive: true, force: true });
    }
  });

  it("cadastradas.json e enderecos.json saem no formato que o motor e o indexador leem", () => {
    const cadastradas = lerJson<{ chainId: number; cadastradas: Endereco[] }>("cadastradas.json");
    expect(cadastradas.chainId).toBe(31337);
    expect(cadastradas.cadastradas).toEqual(plano.cadastradas);
    expect(cadastradas.cadastradas).not.toContain(w("externa").endereco);
    expect(cadastradas.cadastradas).not.toContain(w("sem-cadastro").endereco);
    // formato do cabeçalho de scripts/indexador.ts
    expect(lerJson("enderecos.json")).toEqual({
      rede: { chainId: 31337, nome: "Anvil", explorador: "" },
      contratos: setup.contratos,
      blocoInicial: setup.blocoInicial,
    });
  });

  // ---------------------------------------------------------------- o motor de dados do nucleo/

  describe("os dados do setup passam pelo motor do nucleo/", () => {
    let cache: Cache;
    beforeAll(async () => {
      cache = await indexar({
        cliente: publico,
        rede: { chainId: 31337, nome: "Anvil", explorador: "" },
        contratos: setup.contratos,
        blocoInicial: setup.blocoInicial,
        geradoEm: "2026-12-01T00:00:00Z",
        tentativasRecusadas: setup.tentativasRecusadas,
        opcoesLeitura: { confirmacoes: 0 },
        opcoesAnomalias: { cadastradas: lerJson<{ cadastradas: Endereco[] }>("cadastradas.json").cadastradas },
      });
    }, 120_000);

    it("o saldo reconstruído pelos eventos é igual ao balanceOf de TODAS as carteiras", async () => {
      const reconstruidos = reconstruirSaldos(cache.eventos);
      for (const c of plano.carteiras) {
        const naRede = (await ler<bigint>("CotaToken", "balanceOf", [c.endereco])).toString();
        if (c.rotulo === "sem-movimentacao") {
          expect(reconstruidos[c.endereco], c.nome).toBeUndefined();
          expect(cache.carteiras[c.endereco], c.nome).toBeUndefined();
          expect(naRede).toBe("0");
          continue;
        }
        expect(reconstruidos[c.endereco]?.toString(), c.nome).toBe(naRede);
        expect(cache.carteiras[c.endereco], c.nome).toMatchObject({
          saldoOnChain: c.saldoFinal,
          saldoReconstruido: c.saldoFinal,
          consistente: true,
          bloqueada: c.bloqueadaNoFim,
        });
      }
      expect(Object.keys(cache.carteiras).sort()).toEqual(plano.carteiras.filter((c) => c.rotulo !== "sem-movimentacao").map((c) => c.endereco).sort());
      expect(Object.values(cache.carteiras).every((c) => c.consistente)).toBe(true);
    });

    it("o cadeado de cada carteira no cache é o que o setup registrou", () => {
      const e = estado();
      for (const c of plano.carteiras.filter((x) => x.rotulo !== "sem-movimentacao")) {
        expect(cache.carteiras[c.endereco]!.impressao, c.nome).toBe(c.cadeado ? e.cadeados[c.endereco]!.impressao : null);
      }
    });

    it("as anomalias detectadas são exatamente as que o cenário planeja, tipo por tipo e carteira por carteira", () => {
      const chave = (a: { tipo: string; carteira?: string | null | undefined }) => `${a.tipo}|${a.carteira ?? ""}`;
      expect(cache.anomalias.map(chave).sort()).toEqual(plano.anomalias.map(chave).sort());
      const contagem: Record<string, number> = {};
      for (const a of cache.anomalias) contagem[a.tipo] = (contagem[a.tipo] ?? 0) + 1;
      expect(contagem).toEqual({
        EMISSAO_SEM_REFERENCIA: 1,
        DESTINO_SEM_CADASTRO: 2,
        ORIGEM_DESCONHECIDA: 1,
        TENTATIVA_COM_BLOQUEIO: 5,
      });
      // as que nenhuma transação produz continuam em zero
      expect(cache.anomalias.some((a) => a.tipo === "SALDO_DIVERGENTE" || a.tipo === "EVENTO_DUPLICADO")).toBe(false);
    });

    it("sem a fase valor, o setup não publica valor nenhum: quem publica é o snapshot", async () => {
      expect(cache.valores).toEqual({});
      expect(await ler<bigint>("ValorCota", "ultimoSnapshot")).toBe(0n);
      expect(await ler<bigint>("Cadeados", "ultimoSnapshot")).toBe(0n);
      expect(Object.keys(estado().passos).some((id) => id.startsWith("valor:"))).toBe(false);
    });

    it("vários eventos no mesmo bloco: as emissões iniciais dos exemplos caem num bloco só, em ordem", () => {
      const porBloco = new Map<number, Set<string>>();
      for (const ev of cache.eventos) porBloco.set(ev.bloco, (porBloco.get(ev.bloco) ?? new Set()).add(ev.txHash));
      expect(Math.max(...[...porBloco.values()].map((s) => s.size))).toBeGreaterThanOrEqual(5);
      const lote = plano.passos.filter((p) => p.lote === "emissoes-exemplos");
      const blocos = new Set(lote.map((p) => setup.transacoes[p.id]!.bloco));
      expect(blocos.size).toBe(1);
      const doBloco = cache.eventos.filter((ev) => ev.bloco === [...blocos][0]);
      expect(doBloco).toHaveLength(lote.length * 2); // Transfer + Emissao de cada uma
      expect(doBloco.map((ev) => ev.logIndex)).toEqual(doBloco.map((_, i) => i));
    });

    it("as tentativas recusadas entram na linha do tempo, nas seis frases do tradutor", () => {
      const frases = (nome: string) =>
        traduzir(cache.eventos, { carteira: w(nome).endereco, explorador: "", tentativasRecusadas: cache.tentativasRecusadas }).map((f) => f.chave);
      const daBloqueada = frases("bloqueio");
      expect(daBloqueada).toEqual([
        "evento.emissao.recebida",
        "evento.bloqueio.comMotivo",
        "evento.tentativa.suaCarteiraBloqueada",
        "evento.tentativa.recebimentoRecusado",
        "evento.tentativa.emissaoRecusada",
        "evento.tentativa.resgateRecusado",
      ]);
      const daNormal = frases("aportes");
      expect(daNormal).toContain("evento.tentativa.origemBloqueada");
      expect(daNormal).toContain("evento.tentativa.destinoBloqueado");
      // a carteira do bloqueio sem motivo: a tentativa fica entre o bloqueio e o desbloqueio
      const comAnomalias = frases("atencao");
      const i = comAnomalias.indexOf("evento.tentativa.suaCarteiraBloqueada");
      expect(comAnomalias[i - 1]).toMatch(/^evento\.bloqueio\./);
      expect(comAnomalias[i + 1]).toBe("evento.desbloqueio.feito");
      expect(comAnomalias[0]).toBe("evento.emissao.semReferencia");
      // quem nunca foi usada não tem linha do tempo
      expect(frases("sem-movimentacao")).toEqual([]);
    });

    it("a foto montada a partir do cache tem os grupos de anonimato e acha os cadeados de exemplo", async () => {
      const { foto, fora } = await fotoDoCache(cache, { snapshotId: 1, dataISO: "2026-12-01" });
      conferirExemplosNaFoto();
      expect(foto.folhas).toHaveLength(nNaFoto);
      expect(grupoDeAnonimato(foto, 1_176_470_589n)).toBe(plano.grupos.sessentaMilSemBloqueadas);
      expect(grupoDeAnonimato(foto, 19_607_843_138n)).toBe(plano.grupos.umMilhaoSemBloqueadas);
      expect(grupoDeAnonimato(foto, 1_176_470_589n)).toBeGreaterThanOrEqual(5);
      expect(grupoDeAnonimato(foto, 19_607_843_138n)).toBeGreaterThanOrEqual(5);
      expect(fora.find((f) => f.carteira === w("zerada").endereco)?.motivo).toBe("SALDO_ZERO");
      expect(fora.find((f) => f.carteira === w("bloqueio").endereco)?.motivo).toBe("BLOQUEADA");

      await conferirSegredosNaFoto(foto);
    });

  });

  // ---------------------------------------------------------------- a cadeia de verdade: indexador, snapshot, auditar-raiz

  describe("os scripts do indexador, do snapshot e da auditoria rodam com as saídas do setup", () => {
    // Os scripts do Murilo, como estão no repositório, em processos separados, contra este Anvil.
    // Se algum falhar com os dados do setup, o teste mostra a saída inteira dele: nada é contornado aqui.
    const PASTA_SCRIPTS = fileURLToPath(new URL("../", import.meta.url));
    let ambiente: Record<string, string>;
    let dataDaFoto: string;
    const rodar = (script: string, args: string[] = [], extra: Record<string, string> = {}) => {
      // O mesmo que `tsx script.ts`, sem o processo intermediário do tsx.
      const r = spawnSync(process.execPath, ["--import", "tsx", script, ...args], { cwd: PASTA_SCRIPTS, env: { ...ambiente, ...extra }, encoding: "utf8", timeout: 120_000 });
      return { codigo: r.status, saida: `${r.stdout ?? ""}${r.stderr ?? ""}` };
    };
    const lerCache = () => lerJson<Cache>("cache.json");

    beforeAll(() => {
      // Só o necessário. Sem COTA_TOKEN_ADDRESS no ambiente, o indexador lê o enderecos.json do setup.
      const herdadas = Object.fromEntries(["PATH", "HOME", "TMPDIR"].flatMap((n) => (process.env[n] ? [[n, process.env[n]!]] : [])));
      ambiente = {
        ...herdadas,
        CHAIN_ID: "31337",
        SEPOLIA_RPC_URL: url,
        ENDERECOS_ARQUIVO: join(pasta, "enderecos.json"),
        TENTATIVAS_ARQUIVO: join(pasta, "tentativas-recusadas.json"),
        CACHE_SAIDA: join(pasta, "cache.json"),
        CACHE_ARQUIVO: join(pasta, "cache.json"),
        FOTOS_PASTA: join(pasta, "fotos"),
        FOTO_ARQUIVO: join(pasta, "fotos", "1.json"),
        CADEADOS_ADDRESS: setup.contratos.cadeados,
        VALOR_COTA_ADDRESS: setup.contratos.valorCota,
        DEPLOYER_PRIVATE_KEY: CHAVE_ANVIL,
        PRECO_COTA_USD6: "10200000",
        CAMBIO_BRL_POR_USD6: "5000000",
        CONFIRMACOES: "1",
      };
    });

    it("indexador: lê os contratos e as tentativas das saídas do setup, sem nenhum saldo divergente", async () => {
      const r = rodar("indexador.ts");
      expect(r.codigo, r.saida).toBe(0);
      expect(r.saida).toMatch(/0 carteiras com saldo divergente/);
      expect(r.saida).toMatch(/5 tentativas recusadas/);
      const cache = lerCache();
      expect(cache.blocoInicial).toBe(setup.blocoInicial);
      expect(cache.blocoFinal).toBe(Number(await publico.getBlockNumber()) - 1); // CONFIRMACOES=1
      expect(cache.contratos).toEqual(setup.contratos);
      expect(cache.tentativasRecusadas).toEqual(setup.tentativasRecusadas);
      for (const c of plano.carteiras.filter((x) => x.rotulo !== "sem-movimentacao")) {
        expect(cache.carteiras[c.endereco], c.nome).toMatchObject({ saldoOnChain: c.saldoFinal, saldoReconstruido: c.saldoFinal, consistente: true, bloqueada: c.bloqueadaNoFim });
        expect(cache.carteiras[c.endereco]!.impressao !== null, c.nome).toBe(c.cadeado);
      }
      // O indexador ainda não lê o cadastradas.json: acusa "destino sem cadastro" também para quem é da
      // estrutura e só recebeu por transferência. Tirando esses alarmes, que a lista desfaz, as anomalias
      // do cache dele são exatamente as planejadas.
      const chave = (a: { tipo: string; carteira?: string | null | undefined }) => `${a.tipo}|${a.carteira ?? ""}`;
      const alarmeDaLista = (a: { tipo: string; detalhe: string }) =>
        a.tipo === "DESTINO_SEM_CADASTRO" && plano.cadastradas.includes(/contraparte=(0x[0-9a-f]{40})/.exec(a.detalhe)?.[1] as Endereco);
      expect(cache.anomalias.filter((a) => !alarmeDaLista(a)).map(chave).sort()).toEqual(plano.anomalias.map(chave).sort());
      expect(cache.anomalias.filter(alarmeDaLista).length).toBeLessThanOrEqual(1);
    }, 120_000);

    it("snapshot em ensaio: mostra a foto 1 com todos os cadeados com saldo, sem aviso de privacidade fraca, e não publica nada", async () => {
      // O contrato exige que o bloco da foto já tenha passado: um bloco a mais antes do snapshot.
      await createTestClient({ mode: "anvil", transport: http(url) }).mine({ blocks: 1 });
      const r = rodar("snapshot.ts");
      expect(r.codigo, r.saida).toBe(0);
      conferirExemplosNaFoto();
      expect(r.saida).toMatch(new RegExp(`foto 1, bloco \\d+, data \\d{4}-\\d{2}-\\d{2} \\(dia em Brasília\\), ${nNaFoto} cadeados`));
      // A bloqueada é contada entre as que ficaram fora (o snapshot imprime o motivo de cada uma).
      expect(r.saida).toMatch(/ficaram fora: \d+ carteiras \(.*\b1 BLOQUEADA\b/);
      expect(r.saida).toMatch(/ENSAIO/);
      expect(r.saida).not.toMatch(/AVISO/);
      expect(existsSync(join(pasta, "fotos", "1.json"))).toBe(false);
      expect(await ler<bigint>("Cadeados", "ultimoSnapshot")).toBe(0n);
    }, 120_000);

    it("snapshot --publicar: grava a foto, publica a raiz e o valor da foto; a auditoria com o cache do mesmo bloco aprova", async () => {
      const r = rodar("snapshot.ts", ["--publicar"]);
      expect(r.codigo, r.saida).toBe(0);
      expect(r.saida).toMatch(/raiz publicada na transação 0x[0-9a-f]{64}/);
      expect(r.saida).toMatch(/valor da foto 1 publicado na transação 0x[0-9a-f]{64}/);
      expect(r.saida).not.toMatch(/AVISO/);

      const foto = lerJson<Foto>("fotos/1.json");
      dataDaFoto = diaEmBrasilia(Number((await publico.getBlock({ blockNumber: BigInt(foto.bloco) })).timestamp));
      expect(foto).toMatchObject({ snapshotId: 1, bloco: lerCache().blocoFinal, dataISO: dataDaFoto, profundidade: 8 });
      const [raiz, bloco, nFolhas] = await ler<readonly [Hex, bigint, number]>("Cadeados", "raizDe", [1n]);
      expect(raiz).toBe(campoParaHex(await raizDaFoto(foto)));
      expect([Number(bloco), nFolhas]).toEqual([foto.bloco, foto.folhas.length]);
      expect(await ler<unknown>("ValorCota", "valorDe", [1n, 1])).toEqual([dataDaFoto, 10_200_000n, 5_000_000n]);

      // Grupos de anonimato na foto publicada: os do plano, 5 ou mais em cada faixa.
      expect(foto.folhas).toHaveLength(nNaFoto);
      expect(grupoDeAnonimato(foto, 1_176_470_589n)).toBe(plano.grupos.sessentaMilSemBloqueadas);
      expect(grupoDeAnonimato(foto, 19_607_843_138n)).toBe(plano.grupos.umMilhaoSemBloqueadas);
      expect(plano.grupos.sessentaMilSemBloqueadas).toBeGreaterThanOrEqual(5);
      expect(plano.grupos.umMilhaoSemBloqueadas).toBeGreaterThanOrEqual(5);
      // Os segredos de demonstração acham as carteiras de exemplo na foto publicada (menos as que ficam fora).
      await conferirSegredosNaFoto(foto);

      // Auditoria completa: o cache ainda está no bloco da foto, então a foto é refeita linha a linha.
      const auditoria = rodar("auditar-raiz.ts", ["1"]);
      expect(auditoria.codigo, auditoria.saida).toBe(0);
      expect(auditoria.saida).toMatch(/a raiz BATE/);
      expect(auditoria.saida).toMatch(new RegExp(`${nNaFoto} de ${nNaFoto} linhas iguais`));
      expect(auditoria.saida).toMatch(/auditar-raiz: APROVADA/);
    }, 120_000);

    it("indexador de novo: o valor da foto 1 entra no cache; auditar-raiz 1 aprova, e reprova uma foto adulterada", async () => {
      // Com CONFIRMACOES=1 o indexador para um bloco antes da ponta, e o valor entrou no último bloco:
      // mais um bloco para ele ficar confirmado.
      await createTestClient({ mode: "anvil", transport: http(url) }).mine({ blocks: 1 });
      const r = rodar("indexador.ts");
      expect(r.codigo, r.saida).toBe(0);
      expect(r.saida).toMatch(/0 carteiras com saldo divergente/);
      expect(lerCache().valores).toEqual({
        "1": { versao: 1, dataISO: dataDaFoto, precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false },
      });
      expect(lerCache().anomalias.some((a) => a.tipo === "VALOR_DESATUALIZADO" || a.tipo === "SALDO_DIVERGENTE")).toBe(false);

      // O cache andou para depois da foto: a auditoria pública é só a da raiz.
      const auditoria = rodar("auditar-raiz.ts", ["1"], { CACHE_ARQUIVO: "" });
      expect(auditoria.codigo, auditoria.saida).toBe(0);
      expect(auditoria.saida).toMatch(/auditar-raiz: APROVADA/);

      const foto = lerJson<Foto>("fotos/1.json");
      const adulterada = { ...foto, folhas: foto.folhas.map(([i, saldo], n) => [i, n === 0 ? (BigInt(saldo) + 1n).toString() : saldo]) };
      writeFileSync(join(pasta, "fotos", "adulterada.json"), JSON.stringify(adulterada));
      const reprovada = rodar("auditar-raiz.ts", ["1"], { CACHE_ARQUIVO: "", FOTO_ARQUIVO: join(pasta, "fotos", "adulterada.json") });
      expect(reprovada.codigo, reprovada.saida).toBe(1);
      expect(reprovada.saida).toMatch(/NÃO BATE/);
    }, 120_000);
  });

  // ---------------------------------------------------------------- fase valor do setup (opcional, só quando pedida)

  describe("fase valor do setup, depois que o snapshot publicou a foto 1", () => {
    const soValor = () => ({ ...opcoes, fases: ["valor"] as const });
    let dataDaFoto: string;
    const enviar = async (address: Endereco, abi: Abi, functionName: string, args: unknown[]) => {
      const admin = createWalletClient({ account: privateKeyToAccount(CHAVE_ANVIL), transport: http(url) });
      const hash = await admin.writeContract({ chain: null, address, abi, functionName, args });
      expect((await publico.waitForTransactionReceipt({ hash })).status, functionName).toBe("success");
    };

    beforeAll(async () => {
      const [, bloco] = await ler<readonly [Hex, bigint, number]>("Cadeados", "raizDe", [1n]);
      dataDaFoto = diaEmBrasilia(Number((await publico.getBlock({ blockNumber: bloco })).timestamp));
    });

    it("a fase valor só roda quando pedida; pedir a fase sem a foto é erro", async () => {
      await expect(executarSetup({ ...opcoes, fases: ["valor"] })).rejects.toThrow(/--snapshot/);
    });

    it("a foto 1 já tem o valor, publicado pelo snapshot: o setup percebe e não envia nada; data errada é recusada", async () => {
      const antes = await publico.getBlockNumber();
      expect((await executarSetup({ ...soValor(), valor: { snapshotId: 1 } })).transacoesEnviadas).toBe(0);
      expect((await executarSetup({ ...soValor(), valor: { snapshotId: 1, dataISO: dataDaFoto } })).transacoesEnviadas).toBe(0);
      await expect(executarSetup({ ...soValor(), valor: { snapshotId: 1, dataISO: "2020-01-01" } })).rejects.toThrow(/não é a da foto 1/);
      // se o que está publicado é diferente do pedido, para e avisa, sem corrigir por conta própria
      await expect(executarSetup({ ...soValor(), cambioBRLporUSD6: "5100000", valor: { snapshotId: 1 } })).rejects.toThrow(/diferente do pedido/);
      // foto fora da fila, e foto sem raiz e sem data
      await expect(executarSetup({ ...soValor(), valor: { snapshotId: 4, dataISO: dataDaFoto } })).rejects.toThrow(/a próxima é a 2/);
      await expect(executarSetup({ ...soValor(), valor: { snapshotId: 2 } })).rejects.toThrow(/informe --data/);
      expect(await publico.getBlockNumber()).toBe(antes);
      expect(await ler<number>("ValorCota", "versaoAtual", [1n])).toBe(1);
    }, 120_000);

    it("foto 2 com --preco-errado: publica o preço errado, corrige com motivo, e o motor acusa o valor corrigido", async () => {
      // O papel do snapshot: a raiz da foto 2 (aqui, a mesma foto, no mesmo bloco).
      const foto = lerJson<Foto>("fotos/1.json");
      await enviar(setup.contratos.cadeados, artefatos!.Cadeados.abi as Abi, "publicarRaiz", [2n, campoParaHex(await raizDaFoto(foto)), BigInt(foto.bloco), foto.folhas.length]);

      // sem --data: a data sai do bloco da foto
      const r = await executarSetup({ ...soValor(), valor: { snapshotId: 2, precoErradoUSD6: PRECO_ERRADO } });
      expect(r.transacoesEnviadas).toBe(2);
      expect(await ler<bigint>("ValorCota", "ultimoSnapshot")).toBe(2n);
      expect(await ler<number>("ValorCota", "versaoAtual", [2n])).toBe(2);
      expect(await ler<unknown>("ValorCota", "valorDe", [2n, 1])).toEqual([dataDaFoto, BigInt(PRECO_ERRADO), 5_000_000n]);
      expect(await ler<unknown>("ValorCota", "valorDe", [2n, 2])).toEqual([dataDaFoto, 10_200_000n, 5_000_000n]);
      expect((await ler<string>("ValorCota", "motivoDe", [2n, 2])).length).toBeGreaterThan(10);
      expect((await executarSetup({ ...soValor(), valor: { snapshotId: 2, precoErradoUSD6: PRECO_ERRADO } })).transacoesEnviadas).toBe(0);

      const cache = await indexar({
        cliente: publico,
        rede: { chainId: 31337, nome: "Anvil", explorador: "" },
        contratos: setup.contratos,
        blocoInicial: setup.blocoInicial,
        geradoEm: "2026-12-01T00:00:00Z",
        tentativasRecusadas: setup.tentativasRecusadas,
        opcoesLeitura: { confirmacoes: 0 },
        opcoesAnomalias: { cadastradas: plano.cadastradas },
      });
      // o motivo da correção, como o setup escreveu no contrato, chega ao cache
      expect(cache.valores["2"]).toEqual({
        versao: 2,
        dataISO: dataDaFoto,
        precoCotaUSD6: "10200000",
        cambioBRLporUSD6: "5000000",
        corrigido: true,
        motivo: MOTIVO_DA_CORRECAO,
      });
      expect(await ler<string>("ValorCota", "motivoDe", [2n, 2])).toBe(MOTIVO_DA_CORRECAO);
      const chave = (a: { tipo: string; carteira?: string | null | undefined }) => `${a.tipo}|${a.carteira ?? ""}`;
      expect(cache.anomalias.map(chave).sort()).toEqual(esperado.anomalias.map(chave).sort());
      expect(cache.anomalias.filter((a) => a.tipo === "VALOR_DESATUALIZADO")).toHaveLength(1);
    }, 120_000);

    it("valor publicado por fora para a foto 3: o setup não repete", async () => {
      await enviar(setup.contratos.valorCota, artefatos!.ValorCota.abi as Abi, "publicar", [3n, dataDaFoto, 10_200_000n, 5_000_000n]);
      expect((await executarSetup({ ...soValor(), valor: { snapshotId: 3, dataISO: dataDaFoto } })).transacoesEnviadas).toBe(0);
    }, 120_000);
  });

  // ---------------------------------------------------------------- Anvil reiniciado (fica por último: publica tudo de novo)

  it("Anvil reiniciado: o estado de uma rede que não existe mais é recusado; --recomecar guarda o antigo e refaz tudo", async () => {
    // Reinicia o Anvil de verdade (pelo PID, na mesma porta): a rede volta do zero, com o mesmo chainId.
    const antigo = estado();
    await anvil.reiniciar();
    expect(await publico.getBlockNumber()).toBe(0n);
    await expect(executarSetup(opcoes)).rejects.toThrow(/não existe nesta rede.*--recomecar/);
    expect(await publico.getBlockNumber()).toBe(0n);

    const refeito = await executarSetup({ ...opcoes, recomecar: true });
    expect(refeito.conferido).toBe(true);
    expect(refeito.transacoesEnviadas).toBeGreaterThan(100);
    expect(JSON.parse(readFileSync(join(pasta, "estado.anterior.json"), "utf8"))).toEqual(antigo);
    // sem a corrida pela impressão desta vez, ninguém precisou de segundo segredo além de quem troca
    const cadeados = estado().cadeados;
    expect(Object.values(cadeados).filter((c) => c.tentativa > 0)).toHaveLength(1);
    // fora do Anvil, --recomecar é recusado antes de qualquer coisa
    await expect(
      executarSetup({ ...opcoes, ...CONTAS_NAO_PUBLICAS, chainId: 11155111, redePublicaConfirmada: 11155111, sementeDosSegredos: SEMENTE_PUBLICA, recomecar: true, pastaDeSaida: join(pasta, "outra") }),
    ).rejects.toThrow(/o RPC está na rede 31337/);
  }, 120_000);
});

// O caminho que vai rodar na Sepolia: rede que NÃO é o Anvil local. Aqui é um Anvil com outro
// chainId e blocos por tempo (um a cada 0,2 s), para o setup não poder usar os atalhos da rede
// local: os lotes saem em rajada, cada recibo espera uma confirmação, e a trava --confirmo-rede vale.
describe.skipIf(!comFoundry).each(HARDFORKS)("setup numa rede que não é o Anvil local (chainId 1337, blocos por tempo, hardfork %s)", (hardfork) => {
  const CHAIN = 1337;
  let anvil: Anvil;
  let url: string;
  let pasta: string;
  let opcoes: OpcoesDoSetup;

  beforeAll(async () => {
    execFileSync("forge", ["build"], { cwd: PASTA_CONTRATOS, stdio: "ignore" });
    anvil = await subirAnvil({ hardfork, chainId: CHAIN, blocoACada: 0.2 });
    url = anvil.url;
    pasta = mkdtempSync(join(tmpdir(), "setup-1337-"));
    opcoes = {
      url,
      chainId: CHAIN,
      redePublicaConfirmada: CHAIN,
      chaveDoAdmin: CHAVE_ANVIL,
      mnemonico: MNEMONICO_ANVIL,
      sementeDosSegredos: SEMENTE_PUBLICA,
      pastaDeSaida: pasta,
      pastaDosContratos: PASTA_CONTRATOS,
      intervaloMs: 50,
      log: () => {},
    };
  }, 120_000);

  afterAll(() => {
    anvil?.parar(); // pelo PID, nunca pelo nome
    if (pasta) rmSync(pasta, { recursive: true, force: true });
  });

  it("sem --confirmo-rede, com semente fraca, com --recomecar ou com gás caro, não envia nada", async () => {
    const publico = createPublicClient({ transport: http(url), cacheTime: 0 });
    const conta = privateKeyToAccount(CHAVE_ANVIL).address;
    await expect(executarSetup({ ...opcoes, redePublicaConfirmada: undefined })).rejects.toThrow(/--confirmo-rede 1337/);
    await expect(executarSetup({ ...opcoes, sementeDosSegredos: "semente-comprida-mas-sem-128-bits" })).rejects.toThrow(/32 algarismos hexadecimais/);
    await expect(executarSetup({ ...opcoes, recomecar: true })).rejects.toThrow(/só vale no Anvil/);
    await expect(executarSetup({ ...opcoes, tetoDoGasWei: 1n })).rejects.toThrow(/passou do preço máximo/);
    // carteira de quem publica sem moeda de teste para o pior caso: para antes de assinar qualquer coisa
    const pobre = generatePrivateKey();
    await expect(executarSetup({ ...opcoes, chaveDoAdmin: pobre, pastaDeSaida: join(pasta, "sem-fundos") })).rejects.toThrow(/faltam fundos.*tem 0 ETH e este plano pode precisar de/s);
    expect(JSON.parse(readFileSync(join(pasta, "sem-fundos", "estado.json"), "utf8")).passos).toEqual({});
    expect(await publico.getTransactionCount({ address: conta })).toBe(0);
    expect(readdirSync(pasta).filter((n) => n === "estado.json")).toEqual([]);
  }, 120_000);

  it("roda inteiro, confere a rede e, na segunda vez, não envia nada", async () => {
    const publico = createPublicClient({ transport: http(url), cacheTime: 0 });
    const primeira = await executarSetup(opcoes);
    expect(primeira.conferido).toBe(true);
    expect(primeira.transacoesEnviadas).toBe(primeira.transacoesNoEstado);
    expect(primeira.grupos!.sessentaMil).toBeGreaterThanOrEqual(5);
    expect(primeira.grupos!.umMilhao).toBeGreaterThanOrEqual(5);

    const plano = montarPlano({ mnemonico: MNEMONICO_ANVIL, admin: privateKeyToAccount(CHAVE_ANVIL).address });
    const contas = [plano.admin, plano.emissor.endereco, plano.compliance.endereco, ...plano.carteiras.map((c) => c.endereco)];
    const nonces = () => Promise.all(contas.map((address) => publico.getTransactionCount({ address })));
    const antes = await nonces();
    expect(antes.reduce((s, n) => s + n, 0)).toBe(primeira.transacoesNoEstado);

    const segunda = await executarSetup(opcoes);
    expect(segunda.transacoesEnviadas).toBe(0);
    expect(segunda.conferido).toBe(true);
    expect(await nonces()).toEqual(antes);

    // o enderecos.json leva o nome da rede pelo chainId, e aceita o nome e o explorador informados
    expect(JSON.parse(readFileSync(join(pasta, "enderecos.json"), "utf8")).rede).toEqual({ chainId: CHAIN, nome: "Rede local de teste", explorador: "" });
    await executarSetup({ ...opcoes, nomeDaRede: "Rede de teste", explorador: "https://explorador.exemplo" });
    expect(JSON.parse(readFileSync(join(pasta, "enderecos.json"), "utf8")).rede).toEqual({
      chainId: CHAIN,
      nome: "Rede de teste",
      explorador: "https://explorador.exemplo",
    });
  }, 240_000);
});
