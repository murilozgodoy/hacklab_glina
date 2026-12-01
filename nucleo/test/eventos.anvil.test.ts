// lerEventos contra o CotaToken DE VERDADE, numa rede local (Anvil, do Foundry).
// Publica o contrato de contracts/src/CotaToken.sol, faz o ciclo inteiro (emissão com e sem
// referência, transferência, transferência para si mesmo, bloqueio, tentativa recusada,
// desbloqueio, resgate) e confere a leitura, os saldos e a linha do tempo.
// Precisa de `anvil` e `forge` instalados. Sem eles, o teste é pulado (e avisa).
// As contas são as de teste do próprio Anvil, que assina por elas: não há chave neste arquivo.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, type Abi, type Hex } from "viem";
import { anvil } from "viem/chains";
import { montarCache } from "../src/cache";
import { ABI_CADEADOS, prepararSnapshot } from "../src/cadeados-rede";
import { criarFontesDaRede } from "../src/fontes-rede";
import { campoParaHex } from "../src/foto";
import { PAPEL } from "../src/papeis";
import { impressao } from "../src/poseidon";
import { auditarFoto, diaEmBrasilia } from "../src/snapshot";
import { ABI_VALOR_COTA_LEITURA, lerValores } from "../src/valores-rede";
import { ABI_EVENTOS_COTA_TOKEN, ErroDeLeitura, juntarEventos, lerEventos, type LeituraDeEventos } from "../src/eventos";
import { indexar } from "../src/indexar";
import { reconstruirBloqueios, reconstruirSaldos } from "../src/saldos";
import { traduzir } from "../src/tradutor";
import type { Endereco } from "../src/tipos";
import { frasePt } from "./apoio/renderizar";

function temFoundry(): boolean {
  try {
    execFileSync("anvil", ["--version"], { stdio: "ignore" });
    execFileSync("forge", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const PORTA = 18545;
const URL_RPC = `http://127.0.0.1:${PORTA}`;
const PASTA_CONTRATOS = fileURLToPath(new URL("../../contracts/", import.meta.url));
const REF = `0x${"7f".repeat(32)}` as Hex;
const SEM_REF = `0x${"00".repeat(32)}` as Hex;
const u = (n: number) => BigInt(n) * 1_000_000n;

const comFoundry = temFoundry();
if (!comFoundry) console.warn("eventos.anvil.test.ts PULADO: anvil ou forge não encontrados");

describe.skipIf(!comFoundry)("lerEventos contra o CotaToken no Anvil", () => {
  let processo: ChildProcess;
  let abi: Abi;
  let cotaToken: Endereco;
  let cadeados: Endereco;
  let valorCota: Endereco;
  let admin: Endereco;
  let abiCadeados: Abi;
  let maria: Endereco;
  let joao: Endereco;
  let leitura: LeituraDeEventos;
  let hashRecusada: Hex;
  let reciboRecusada: { blockNumber: bigint; status: string };

  // cacheTime 0: o viem guarda o número do bloco por 4 s, e aqui lemos logo depois de escrever.
  const publico = createPublicClient({ chain: anvil, transport: http(URL_RPC), cacheTime: 0 });
  const carteira = createWalletClient({ chain: anvil, transport: http(URL_RPC) });

  async function enviar(de: Endereco, functionName: string, args: unknown[]): Promise<Hex> {
    const hash = await carteira.writeContract({ address: cotaToken, abi, functionName, args, account: de });
    const recibo = await publico.waitForTransactionReceipt({ hash });
    expect(recibo.status, functionName).toBe("success");
    return hash;
  }
  const saldoNoContrato = (dono: Endereco) =>
    publico.readContract({ address: cotaToken, abi, functionName: "balanceOf", args: [dono] }) as Promise<bigint>;

  beforeAll(async () => {
    execFileSync("forge", ["build"], { cwd: PASTA_CONTRATOS, stdio: "ignore" });
    const artefato = JSON.parse(readFileSync(`${PASTA_CONTRATOS}out/CotaToken.sol/CotaToken.json`, "utf8"));
    abi = artefato.abi;

    processo = spawn("anvil", ["--port", String(PORTA), "--silent"], { stdio: "ignore" });
    for (let tentativa = 0; ; tentativa++) {
      try {
        await publico.getBlockNumber();
        break;
      } catch (erro) {
        if (tentativa > 100) throw erro;
        await new Promise((r) => setTimeout(r, 100));
      }
    }

    const [contaAdmin, contaMaria, contaJoao] = (await carteira.getAddresses()) as [Endereco, Endereco, Endereco];
    admin = contaAdmin;
    maria = contaMaria.toLowerCase() as Endereco;
    joao = contaJoao.toLowerCase() as Endereco;

    // Um endereço só faz os três papéis (ADMIN, EMISSOR, COMPLIANCE): basta para este teste.
    const publicacao = await carteira.deployContract({
      abi,
      bytecode: artefato.bytecode.object,
      args: [admin, admin, admin],
      account: admin,
    });
    cotaToken = (await publico.waitForTransactionReceipt({ hash: publicacao })).contractAddress as Endereco;

    const artefatoCadeados = JSON.parse(readFileSync(`${PASTA_CONTRATOS}out/Cadeados.sol/Cadeados.json`, "utf8"));
    abiCadeados = artefatoCadeados.abi;
    const publicacaoCadeados = await carteira.deployContract({
      abi: abiCadeados,
      bytecode: artefatoCadeados.bytecode.object,
      args: [admin],
      account: admin,
    });
    cadeados = (await publico.waitForTransactionReceipt({ hash: publicacaoCadeados })).contractAddress as Endereco;
    const artefatoValor = JSON.parse(readFileSync(`${PASTA_CONTRATOS}out/ValorCota.sol/ValorCota.json`, "utf8"));
    const publicacaoValor = await carteira.deployContract({
      abi: artefatoValor.abi,
      bytecode: artefatoValor.bytecode.object,
      args: [admin],
      account: admin,
    });
    valorCota = (await publico.waitForTransactionReceipt({ hash: publicacaoValor })).contractAddress as Endereco;

    // Só o João registra um cadeado (segredo 22). A Maria fica sem.
    const registro = await carteira.writeContract({
      address: cadeados,
      abi: abiCadeados,
      functionName: "registrar",
      args: [campoParaHex(await impressao(22n))],
      account: joao,
    });
    expect((await publico.waitForTransactionReceipt({ hash: registro })).status).toBe("success");

    await enviar(admin, "emitir", [maria, u(100), REF]);
    await enviar(admin, "emitir", [joao, u(50), SEM_REF]);
    await enviar(maria, "transfer", [joao, u(30)]);
    await enviar(maria, "transfer", [maria, u(5)]);
    await enviar(admin, "bloquear", [joao, "revisão cadastral"]);
    // Tentativa recusada: a carteira bloqueada tenta enviar. Vai para o bloco com status 0 e sem eventos.
    hashRecusada = await carteira.writeContract({
      address: cotaToken,
      abi,
      functionName: "transfer",
      args: [maria, u(1)],
      account: joao,
      gas: 200_000n,
    });
    reciboRecusada = await publico.waitForTransactionReceipt({ hash: hashRecusada });
    expect(reciboRecusada.status).toBe("reverted");
    await enviar(admin, "desbloquear", [joao]);
    await enviar(joao, "resgatar", [u(20)]);

    leitura = await lerEventos(publico, { cotaToken }, 0n, undefined, { confirmacoes: 0 });
  }, 120_000);

  afterAll(() => {
    processo?.kill();
  });

  it("os eventos que o núcleo lê têm a mesma assinatura no contrato compilado", () => {
    const doContrato = (abi as { type: string; name?: string; inputs?: { name: string; type: string; indexed?: boolean }[] }[]).filter(
      (item) => item.type === "event",
    );
    for (const esperado of ABI_EVENTOS_COTA_TOKEN) {
      const real = doContrato.find((e) => e.name === esperado.name);
      expect(real, esperado.name).toBeDefined();
      expect(real!.inputs!.map((i) => [i.name, i.type, i.indexed === true]), esperado.name).toEqual(
        esperado.inputs.map((i) => [i.name, i.type, "indexed" in i && i.indexed === true]),
      );
    }
  });

  it("lê um item por log, em ordem, com o Transfer logo antes do evento próprio", () => {
    expect(leitura.eventos.map((e) => e.tipo)).toEqual([
      "TRANSFERENCIA", // emissão para a Maria
      "EMISSAO",
      "TRANSFERENCIA", // emissão para o João
      "EMISSAO",
      "TRANSFERENCIA", // Maria -> João
      "TRANSFERENCIA", // Maria -> Maria
      "BLOQUEIO",
      "DESBLOQUEIO",
      "TRANSFERENCIA", // resgate do João
      "RESGATE",
    ]);
    const [transfer, emissao] = leitura.eventos;
    expect(emissao!.txHash).toBe(transfer!.txHash);
    expect(emissao!.logIndex).toBe(transfer!.logIndex + 1);
    expect(transfer).toMatchObject({ de: null, para: maria, quantidade: u(100).toString() });
    expect(emissao).toMatchObject({ para: maria, quantidade: u(100).toString(), extra: { refPagamento: REF } });
    expect(emissao!.id).toBe(`${emissao!.txHash}:${emissao!.logIndex}`);
    expect(leitura.eventos.find((e) => e.tipo === "BLOQUEIO")).toMatchObject({
      para: joao,
      extra: { motivo: "revisão cadastral" },
    });
    for (const e of leitura.eventos) expect(e.timestamp).toBeGreaterThan(1_600_000_000);
    // a tentativa recusada não deixa nenhum evento
    expect(leitura.eventos.some((e) => e.txHash === hashRecusada)).toBe(false);
  });

  it("o saldo reconstruído pelos eventos é igual ao balanceOf de cada carteira", async () => {
    const saldos = reconstruirSaldos(leitura.eventos);
    expect(saldos).toEqual({ [maria]: u(70), [joao]: u(60) });
    expect(await saldoNoContrato(maria)).toBe(saldos[maria]);
    expect(await saldoNoContrato(joao)).toBe(saldos[joao]);
    expect(reconstruirBloqueios(leitura.eventos)).toEqual({ [joao]: false });
    expect(await publico.readContract({ address: cotaToken, abi, functionName: "bloqueada", args: [joao] })).toBe(false);
  });

  it("a linha do tempo de cada carteira sai em português, com emissão e resgate numa frase só", () => {
    const explorador = "https://sepolia.etherscan.io";
    const daMaria = traduzir(leitura.eventos, { carteira: maria, explorador });
    expect(daMaria.map((f) => frasePt(f))).toEqual([
      "Você recebeu 100 cotas emitidas neste contrato.",
      `Você enviou 30 cotas para a carteira ${joao}.`,
      "Você enviou 5 cotas para a sua própria carteira. O saldo não mudou.",
    ]);
    expect(daMaria.map((f) => f.selo)).toEqual(["COMPROVADO", "COMPROVADO", "COMPROVADO"]);
    expect(daMaria[2]!.params["saldoDepois"]).toBe("70");

    const doJoao = traduzir(leitura.eventos, { carteira: joao, explorador });
    expect(doJoao.map((f) => frasePt(f))).toEqual([
      "Você recebeu 50 cotas emitidas neste contrato.",
      `Você recebeu 30 cotas da carteira ${maria}.`,
      "Sua carteira foi bloqueada.",
      "Sua carteira foi desbloqueada.",
      "Você resgatou 20 cotas.",
    ]);
    expect(doJoao[4]!.params["saldoDepois"]).toBe("60");
    // Com o contrato de verdade: o fato sai comprovado e a informação da gestora sai à parte, com o próprio selo.
    expect(doJoao.map((f) => [f.selo, ...(f.complementos ?? []).map((c) => `${c.selo}:${frasePt(c)}`)])).toEqual([
      ["COMPROVADO", "NAO_CONFIRMADO:A emissão veio sem referência de pagamento."],
      ["COMPROVADO"],
      ["COMPROVADO", "INFORMADO:Motivo informado pela gestora: revisão cadastral."],
      ["COMPROVADO"],
      ["COMPROVADO"],
    ]);
  });

  it("ler de novo não duplica, e ler em faixas pequenas dá o mesmo resultado", async () => {
    const deNovo = await lerEventos(publico, { cotaToken }, 0n, undefined, { confirmacoes: 0 });
    expect(juntarEventos(leitura.eventos, deNovo.eventos)).toEqual(leitura.eventos);
    const emFaixas = await lerEventos(publico, { cotaToken }, 0n, undefined, { confirmacoes: 0, tamanhoFaixa: 2n });
    expect(emFaixas.eventos).toEqual(leitura.eventos);
  });

  it("só blocos confirmados: com 2 confirmações, o resgate do último bloco fica de fora", async () => {
    const confirmada = await lerEventos(publico, { cotaToken }, 0n, undefined, { confirmacoes: 2 });
    expect(confirmada.ateBloco).toBe(leitura.blocoAtual - 2);
    expect(confirmada.eventos.some((e) => e.tipo === "RESGATE")).toBe(false);
    expect(confirmada.eventos).toEqual(leitura.eventos.filter((e) => e.bloco <= confirmada.ateBloco));
  });

  it("indexar: lê eventos e saldos da rede e monta o cache; endereço sem contrato é erro, não cache vazio", async () => {
    const base = {
      cliente: publico,
      rede: { chainId: anvil.id, nome: "Anvil", explorador: "" },
      blocoInicial: 0,
      geradoEm: "2026-12-01T00:00:00Z",
      opcoesLeitura: { confirmacoes: 0 },
      opcoesAnomalias: { cadastradas: [] },
    };
    const cache = await indexar({ ...base, contratos: { cotaToken, cadeados, valorCota } });
    expect(cache.blocoFinal).toBe(leitura.blocoAtual);
    expect(cache.eventos).toEqual(leitura.eventos);
    expect(cache.carteiras).toEqual({
      [joao]: {
        saldoOnChain: u(60).toString(),
        saldoReconstruido: u(60).toString(),
        consistente: true,
        bloqueada: false,
        impressao: campoParaHex(await impressao(22n)), // lido do contrato Cadeados
      },
      [maria]: { saldoOnChain: u(70).toString(), saldoReconstruido: u(70).toString(), consistente: true, bloqueada: false, impressao: null },
    });

    // Um bloco antes do resgate, o João ainda tinha 80: o saldo é lido no bloco em que a leitura parou.
    const antes = await indexar({
      ...base,
      contratos: { cotaToken, cadeados, valorCota },
      opcoesLeitura: { confirmacoes: 1 },
    });
    expect(antes.carteiras[joao]).toMatchObject({ saldoOnChain: u(80).toString(), consistente: true });

    const vazio = `0x${"12".repeat(20)}` as Endereco;
    const erro = await indexar({ ...base, contratos: { cotaToken: vazio, cadeados: vazio, valorCota: vazio } }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDeLeitura);
    expect((erro as ErroDeLeitura).codigo).toBe("SEM_CONTRATO");

    const redeErrada = await indexar({
      ...base,
      rede: { chainId: 11155111, nome: "Sepolia", explorador: "" },
      contratos: { cotaToken, cadeados, valorCota },
    }).catch((e: unknown) => e);
    expect((redeErrada as ErroDeLeitura).codigo).toBe("REDE_ERRADA");

    // Endereços trocados no .env: há contrato no endereço, mas não é o esperado. O erro vem do
    // contrato de verdade (função que não existe), e não pode virar "cache vazio".
    for (const trocados of [
      { cotaToken: cadeados, cadeados, valorCota },
      { cotaToken, cadeados: valorCota, valorCota },
      { cotaToken, cadeados, valorCota: cadeados },
    ]) {
      const trocado = await indexar({ ...base, contratos: trocados }).catch((e: unknown) => e);
      expect(trocado, JSON.stringify(trocados)).toBeInstanceOf(ErroDeLeitura);
      expect((trocado as ErroDeLeitura).codigo, JSON.stringify(trocados)).toBe("CONTRATO_ERRADO");
    }

    // Bloco inicial depois das emissões: o histórico fica sem elas, e a soma não fecha com o totalSupply.
    const tarde = await indexar({ ...base, contratos: { cotaToken, cadeados, valorCota }, blocoInicial: leitura.blocoAtual - 1 }).catch(
      (e: unknown) => e,
    );
    expect((tarde as ErroDeLeitura).codigo).toBe("HISTORICO_INCOMPLETO");
  });

  it("snapshot de ponta a ponta: indexa, monta a foto, publica a raiz no Cadeados e a auditoria aprova", async () => {
    // Um bloco a mais, para o bloco da foto já ter passado (o contrato exige).
    await publico.request({ method: "evm_mine" as never, params: [] as never });
    const cache = await indexar({
      cliente: publico,
      rede: { chainId: anvil.id, nome: "Anvil", explorador: "" },
      contratos: { cotaToken, cadeados, valorCota },
      blocoInicial: 0,
      geradoEm: "2026-12-01T00:00:00Z",
      opcoesLeitura: { confirmacoes: 1 },
    });
    const bloco = await publico.getBlock({ blockNumber: BigInt(cache.blocoFinal) });
    const preparado = await prepararSnapshot({ leitor: publico, cadeados, cache, dataISO: diaEmBrasilia(Number(bloco.timestamp)) });

    // Só o João tem cadeado e saldo: a foto tem uma linha, e a Maria fica fora por não ter cadeado.
    expect(preparado.foto).toMatchObject({ snapshotId: 1, bloco: cache.blocoFinal });
    expect(preparado.foto.folhas).toEqual([[campoParaHex(await impressao(22n)), u(60).toString()]]);
    expect(preparado.fora).toEqual([{ carteira: maria, motivo: "SEM_CADEADO" }]);

    const publicacao = await carteira.writeContract({
      address: cadeados,
      abi: ABI_CADEADOS,
      functionName: "publicarRaiz",
      args: preparado.argumentos,
      account: admin,
    });
    expect((await publico.waitForTransactionReceipt({ hash: publicacao })).status).toBe("success");

    // A auditoria lê a raiz do contrato pelo mesmo caminho das telas (fontes-rede.ts).
    const fontes = criarFontesDaRede({ leitores: [publico], enderecos: { cadeados, valorCota } });
    expect(await fontes.ultimoSnapshot()).toBe(1);
    const auditoria = await auditarFoto({ foto: preparado.foto, raizPublicada: await fontes.raizPublicada(1), cache });
    expect(auditoria).toMatchObject({ raizBate: true, aprovada: true, raizCalculada: preparado.raizHex });
    expect(auditoria.refeita).toEqual({ igual: true, faltando: [], sobrando: [] });

    // Foto adulterada contra a mesma raiz publicada: reprovada.
    const adulterada = { ...preparado.foto, folhas: [[preparado.foto.folhas[0]![0], u(61).toString()]] };
    expect((await auditarFoto({ foto: adulterada, raizPublicada: await fontes.raizPublicada(1) })).aprovada).toBe(false);

    // A foto seguinte é a 2, e um cache mais antigo que a foto 1 é recusado antes de publicar.
    const seguinte = await prepararSnapshot({ leitor: publico, cadeados, cache, dataISO: "2026-12-01" });
    expect(seguinte.argumentos[0]).toBe(2n);

    // Preço e câmbio da foto 1 no ValorCota de verdade, com a mesma data da foto; depois o indexador os lê.
    expect(await lerValores(publico, valorCota)).toEqual({});
    const valor = await carteira.writeContract({
      address: valorCota,
      abi: ABI_VALOR_COTA_LEITURA,
      functionName: "publicar",
      args: [1n, preparado.foto.dataISO, 10_200_000n, 5_000_000n],
      account: admin,
    });
    expect((await publico.waitForTransactionReceipt({ hash: valor })).status).toBe("success");
    const comValor = await indexar({
      cliente: publico,
      rede: { chainId: anvil.id, nome: "Anvil", explorador: "" },
      contratos: { cotaToken, cadeados, valorCota },
      blocoInicial: 0,
      geradoEm: "2026-12-01T00:00:00Z",
      opcoesLeitura: { confirmacoes: 0 },
    });
    expect(comValor.valores).toEqual({
      "1": { versao: 1, dataISO: preparado.foto.dataISO, precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false },
    });
    // e as telas leem o mesmo valor pelo fontes-rede.ts
    expect(await fontes.valor(1, 1)).toMatchObject({ precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000" });

    // A gestora corrige o preço: o cache passa a trazer a versão 2, marcada como corrigida, com o motivo.
    const artefatoValor = JSON.parse(readFileSync(`${PASTA_CONTRATOS}out/ValorCota.sol/ValorCota.json`, "utf8"));
    const correcao = await carteira.writeContract({
      address: valorCota,
      abi: artefatoValor.abi,
      functionName: "corrigir",
      args: [1n, 10_300_000n, 5_000_000n, "preço digitado errado"],
      account: admin,
    });
    expect((await publico.waitForTransactionReceipt({ hash: correcao })).status).toBe("success");
    const corrigido = await indexar({
      cliente: publico,
      rede: { chainId: anvil.id, nome: "Anvil", explorador: "" },
      contratos: { cotaToken, cadeados, valorCota },
      blocoInicial: 0,
      geradoEm: "2026-12-01T00:00:00Z",
      opcoesLeitura: { confirmacoes: 0 },
    });
    expect(corrigido.valores["1"]).toEqual({
      versao: 2,
      dataISO: preparado.foto.dataISO,
      precoCotaUSD6: "10300000",
      cambioBRLporUSD6: "5000000",
      corrigido: true,
      motivo: "preço digitado errado",
    });
    expect(corrigido.anomalias.map((a) => a.tipo)).toContain("VALOR_DESATUALIZADO");
    // o pedido feito antes da correção continua valendo com a versão 1 (seção 4.5)
    expect(await fontes.valor(1, 1)).toMatchObject({ precoCotaUSD6: "10200000" });
    await expect(
      prepararSnapshot({ leitor: publico, cadeados, cache: { ...cache, blocoFinal: cache.blocoFinal - 1 }, dataISO: "2026-12-01" }),
    ).rejects.toMatchObject({ name: "ErroSnapshot", codigo: "BLOCO_DIFERENTE", message: expect.stringContaining("rode o indexador antes") });
  });

  it("quem pode mexer nas cotas: os papéis do contrato de verdade, concedidos e revogados", async () => {
    const indexarAgora = () =>
      indexar({
        cliente: publico,
        rede: { chainId: anvil.id, nome: "Anvil", explorador: "" },
        contratos: { cotaToken, cadeados, valorCota },
        blocoInicial: 0,
        geradoEm: "2026-12-01T00:00:00Z",
        opcoesLeitura: { confirmacoes: 0 },
      });
    const adminMinusculo = admin.toLowerCase();
    // Na publicação, o mesmo endereço recebeu os três papéis.
    const antes = await indexarAgora();
    expect(antes.papeis).toEqual({ ADMIN: [adminMinusculo], EMISSOR: [adminMinusculo], COMPLIANCE: [adminMinusculo] });

    // O ADMIN dá o papel de EMISSOR à Maria e tira o próprio.
    const ehEmissor = (conta: Endereco) =>
      publico.readContract({ address: cotaToken, abi, functionName: "hasRole", args: [PAPEL.EMISSOR, conta] });
    await enviar(admin, "grantRole", [PAPEL.EMISSOR, maria]);
    await enviar(admin, "revokeRole", [PAPEL.EMISSOR, admin]);
    const depois = await indexar({
      cliente: publico, rede: antes.rede, contratos: antes.contratos, blocoInicial: 0, geradoEm: antes.geradoEm, anterior: antes, opcoesLeitura: { confirmacoes: 0 } });
    expect(depois.papeis).toEqual({ ADMIN: [adminMinusculo], EMISSOR: [maria], COMPLIANCE: [adminMinusculo] });
    // confere com o próprio contrato
    expect(await ehEmissor(maria)).toBe(true);
    expect(await ehEmissor(admin)).toBe(false);
    // e lendo tudo de novo, do início, dá o mesmo
    expect((await indexarAgora()).papeis).toEqual(depois.papeis);
  });

  it("o cache montado com os saldos do contrato sai consistente, com as anomalias esperadas", async () => {
    const cache = montarCache({
      rede: { chainId: anvil.id, nome: "Anvil", explorador: "" },
      contratos: { cotaToken, cadeados: cotaToken, valorCota },
      blocoInicial: 0,
      blocoFinal: leitura.ateBloco,
      geradoEm: "2026-12-01T00:00:00Z",
      eventos: leitura.eventos,
      saldosOnChain: { [maria]: await saldoNoContrato(maria), [joao]: await saldoNoContrato(joao) },
      tentativasRecusadas: [
        {
          txHash: hashRecusada,
          bloco: Number(reciboRecusada.blockNumber),
          timestamp: Number((await publico.getBlock({ blockNumber: reciboRecusada.blockNumber })).timestamp),
          de: joao,
          para: maria,
          quantidade: u(1).toString(),
          carteira: joao,
          motivo: "CARTEIRA_BLOQUEADA",
          fonte: "teste no Anvil",
        },
      ],
    });
    expect(Object.values(cache.carteiras).every((c) => c.consistente)).toBe(true);
    expect(cache.anomalias.map((a) => [a.tipo, a.carteira])).toEqual([
      ["EMISSAO_SEM_REFERENCIA", joao],
      ["TENTATIVA_COM_BLOQUEIO", joao],
    ]);

    // A tentativa entra na linha do tempo do João entre o bloqueio e o desbloqueio.
    const doJoao = traduzir(cache.eventos, { carteira: joao, explorador: "", tentativasRecusadas: cache.tentativasRecusadas });
    expect(doJoao.map((f) => f.chave)).toEqual([
      "evento.emissao.semReferencia",
      "evento.transferencia.recebida",
      "evento.bloqueio.comMotivo",
      "evento.tentativa.suaCarteiraBloqueada",
      "evento.desbloqueio.feito",
      "evento.resgate.feito",
    ]);
  });
});
