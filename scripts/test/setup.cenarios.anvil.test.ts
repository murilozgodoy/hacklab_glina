// Cenários de falha do setup, cada um num Anvil próprio com --hardfork amsterdam (o mais perto da
// Sepolia de hoje). Cada teste reproduz um defeito achado na revisão de 01/12 e confere que o setup
// para antes de enviar, ou se recupera sem repetir nenhum passo.
// Nunca toca rede pública: Anvil local, com a chave e a frase PÚBLICAS de desenvolvimento.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Endereco } from "@hacklab/nucleo";
import { abiCotaToken } from "@hacklab/nucleo/abis";
import { createPublicClient, createTestClient, createWalletClient, http, keccak256, parseTransaction, stringToBytes, type Hex } from "viem";
import { generatePrivateKey, mnemonicToAccount, privateKeyToAccount } from "viem/accounts";
import type { Estado } from "../setup/estado";
import { executarSetup, type OpcoesDoSetup } from "../setup/executar";
import { FASES, montarPlano, type Fase } from "../setup/plano";
import { HARDFORK_PADRAO, subirAnvil, subirIntermediario, temFoundry, type Anvil } from "./apoio/anvil";

// Frase e chave que não são públicas, para os casos que simulam a Sepolia passarem da trava
// contra as contas do Anvil e chegarem à conferência que testam. Nada é enviado com elas.
// A frase foi gerada uma vez (viem, generateMnemonic) só para os testes: não é de nenhuma ferramenta
// (a "legal winner …" dos vetores do BIP39 passou a ser barrada pela trava, revisão de 01/12).
const CONTAS_NAO_PUBLICAS = { mnemonico: "popular universe soon scheme skull lens truck time enroll lounge hill else", chaveDoAdmin: `0x${"11".repeat(32)}` as const };

const CHAVE_ANVIL = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const FRASE = "test test test test test test test test test test test junk";
const PASTA_CONTRATOS = fileURLToPath(new URL("../../contracts/", import.meta.url));
const ATE_DESBLOQUEIOS: Fase[] = ["contratos", "papeis", "fundos", "movimentos", "bloqueios", "tentativas", "desbloqueios"];

const comFoundry = temFoundry();
const plano = montarPlano({ mnemonico: FRASE, admin: privateKeyToAccount(CHAVE_ANVIL).address });
const todas = [plano.admin, plano.emissor.endereco, plano.compliance.endereco, ...plano.carteiras.map((c) => c.endereco)];
const conta = (indice: number) => mnemonicToAccount(FRASE, { addressIndex: indice });

describe.skipIf(!comFoundry)(`cenários de falha do setup (Anvil, hardfork ${HARDFORK_PADRAO})`, () => {
  const limpar: (() => void)[] = [];
  beforeAll(() => {
    execFileSync("forge", ["build"], { cwd: PASTA_CONTRATOS, stdio: "ignore" });
  });
  afterEach(async () => {
    for (const f of limpar.splice(0).reverse()) await f();
  });

  /** Anvil próprio, pasta própria e as opções do setup para eles. */
  async function preparar(extra: Partial<OpcoesDoSetup> = {}) {
    const anvil: Anvil = await subirAnvil({ hardfork: HARDFORK_PADRAO });
    limpar.push(() => anvil.parar()); // pelo PID, nunca pelo nome
    const pasta = mkdtempSync(join(tmpdir(), "setup-cenario-"));
    limpar.push(() => rmSync(pasta, { recursive: true, force: true }));
    const linhas: string[] = [];
    const opcoes: OpcoesDoSetup = {
      url: anvil.url,
      chainId: 31337,
      chaveDoAdmin: CHAVE_ANVIL,
      mnemonico: FRASE,
      sementeDosSegredos: "semente-dos-cenarios",
      pastaDeSaida: pasta,
      pastaDosContratos: PASTA_CONTRATOS,
      log: (m) => linhas.push(m),
      ...extra,
    };
    const publico = createPublicClient({ transport: http(anvil.url), cacheTime: 0 });
    const teste = createTestClient({ mode: "anvil", transport: http(anvil.url) });
    const estado = () => JSON.parse(readFileSync(join(pasta, "estado.json"), "utf8")) as Estado;
    const nonces = () => Promise.all(todas.map((address) => publico.getTransactionCount({ address })));
    /** Nenhuma transação repetida: cada carteira usou exatamente as vezes que o estado registra. */
    const semRepeticao = async () => {
      const e = estado();
      const naRede = await nonces();
      todas.forEach((de, i) => {
        const registros = Object.values(e.passos).filter((r) => r.de === de);
        const inicial = de === plano.admin ? (e.nonceInicialDoAdmin ?? 0) : 0;
        expect(naRede[i], de).toBe(inicial + registros.length);
        expect(new Set(registros.map((r) => r.nonce)).size, de).toBe(registros.length);
      });
    };
    return { anvil, pasta, opcoes, publico, teste, estado, nonces, semRepeticao, linhas };
  }

  it("chainId 1 (rede principal) é recusado antes de qualquer contato com a rede, seja qual for a confirmação", async () => {
    // URL que não responde: se o setup tentasse a rede, o erro seria outro.
    const base = { url: "http://127.0.0.1:9/", chaveDoAdmin: CHAVE_ANVIL as Hex, mnemonico: FRASE, sementeDosSegredos: "9f3c1a7e5b2d4c6f8a0e1b3d5f7a9c2e", pastaDeSaida: "/nao/existe", pastaDosContratos: PASTA_CONTRATOS, log: () => {} };
    await expect(executarSetup({ ...base, chainId: 1, redePublicaConfirmada: 1 })).rejects.toThrow(/rede principal.*Nada foi enviado/s);
    await expect(executarSetup({ ...base, chainId: 137, redePublicaConfirmada: 137 })).rejects.toThrow(/não está na lista/);
  });

  it("a URL do RPC nunca aparece no erro nem no log (pode ter chave de API dentro)", async () => {
    const linhas: string[] = [];
    const erro = await executarSetup({
      url: "http://127.0.0.1:9/v2/CHAVE-SECRETA-DO-RPC",
      urlReserva: "http://127.0.0.1:9/?apikey=OUTRA-CHAVE",
      chainId: 31337,
      chaveDoAdmin: CHAVE_ANVIL,
      mnemonico: FRASE,
      sementeDosSegredos: "semente",
      pastaDeSaida: "/nao/existe",
      pastaDosContratos: PASTA_CONTRATOS,
      log: (m) => linhas.push(m),
    }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(Error);
    let texto = "";
    for (let e: unknown = erro; e instanceof Error; e = e.cause) texto += `${e.message}\n${e.stack ?? ""}\n${JSON.stringify(e)}\n`;
    texto += linhas.join("\n");
    expect(texto).toMatch(/não foi possível consultar o chainId/);
    expect(texto).not.toMatch(/CHAVE-SECRETA-DO-RPC|OUTRA-CHAVE/);
  }, 60_000);

  it("--fase fora de ordem é recusada sem enviar nada (bloquear antes das movimentações travaria o plano)", async () => {
    const { opcoes, publico } = await preparar();
    await expect(executarSetup({ ...opcoes, fases: ["movimentos"] })).rejects.toThrow(/a fase movimentos depende das fases contratos, fundos.*Nada foi enviado/s);
    await expect(executarSetup({ ...opcoes, fases: ["contratos", "bloqueios"] })).rejects.toThrow(/a fase bloqueios depende das fases fundos, movimentos/);
    expect(await publico.getBlockNumber()).toBe(0n);
    // em ordem, cada uma depois da anterior, vai
    await executarSetup({ ...opcoes, fases: ["contratos"] });
    await executarSetup({ ...opcoes, fases: ["papeis", "fundos"] });
    await expect(executarSetup({ ...opcoes, fases: ["bloqueios"] })).rejects.toThrow(/depende da fase movimentos/);
  }, 120_000);

  it("falta de gás no registro do cadeado para o setup na hora, sem nova rodada; a execução seguinte termina", async () => {
    const { opcoes, estado, semRepeticao } = await preparar();
    await executarSetup({ ...opcoes, fases: ATE_DESBLOQUEIOS });
    // Limite pequeno de propósito: o registro precisa de ~238 mil de gás no amsterdam (~68 mil no padrão).
    const erro = await executarSetup({ ...opcoes, ganchos: { limiteDeGas: (id, g) => (id.startsWith("cadeados:registrar") ? 50_000n : g) } }).catch((e: unknown) => e);
    expect((erro as Error).message).toMatch(/foram recusados pela rede, e não por ImpressaoJaUsada.*sem tentar de novo nesta execução/s);
    expect((erro as Error).message).toMatch(/falta de gás: usou todo o limite/);
    const registros = Object.entries(estado().passos).filter(([id]) => id.startsWith("cadeados:registrar"));
    // um lote só (8), todos com o primeiro segredo, todos recusados por falta de gás; nenhuma segunda rodada
    expect(registros).toHaveLength(8);
    for (const [id, r] of registros) {
      expect(id).toMatch(/:t0$/);
      expect(r).toMatchObject({ situacao: "minerada", status: "reverted", gas: "50000", gasUsado: "50000" });
    }
    expect(registros.every(([, r]) => r.recusa === "SEM_GAS")).toBe(true);
    // corrigida a causa, a próxima execução usa outro segredo para quem ficou sem gás e termina
    const r = await executarSetup(opcoes);
    expect(r.conferido).toBe(true);
    const e = estado();
    for (const [id] of registros) expect(e.passos[id.replace(/:t0$/, ":t1")]?.status, id).toBe("success");
    await semRepeticao();
  }, 180_000);

  it("uma cópia velha do estado.json é recusada sem enviar nada (repetiria passos já minerados)", async () => {
    const { opcoes, pasta, publico, nonces } = await preparar();
    await executarSetup({ ...opcoes, fases: ["contratos", "papeis", "fundos"] });
    copyFileSync(join(pasta, "estado.json"), join(pasta, "estado-velho.json"));
    await executarSetup({ ...opcoes, fases: ["movimentos"] });
    const antes = await nonces();
    const bloco = await publico.getBlockNumber();
    copyFileSync(join(pasta, "estado-velho.json"), join(pasta, "estado.json"));
    const erro = (await executarSetup(opcoes).catch((e: unknown) => e)) as Error;
    // A mensagem diz a carteira exata, a vez na rede, a conta do estado e a causa provável, sem prometer que rodar de novo resolve.
    // Quatro carteiras são conferidas em paralelo: a primeira a acusar varia, mas é sempre uma das que andaram, pelo nome.
    const acusada = /trava de vez \(nonce\), carteira (0x[0-9a-f]{40}) \(([^)]+)\): na rede ela tem (\d+) transações em bloco/.exec(erro.message);
    expect(acusada, erro.message).not.toBeNull();
    const [, endereco, nome, naRede] = acusada!;
    expect(nome).toBe(endereco === plano.emissor.endereco ? "EMISSOR" : endereco === plano.compliance.endereco ? "COMPLIANCE" : plano.carteiras.find((w) => w.endereco === endereco)!.nome);
    expect(Number(naRede)).toBe(antes[todas.indexOf(endereco as Endereco)]);
    expect(erro.message).toMatch(/o estado.json registra 0 \(0 mineradas, 0 assinadas sem recibo\).*cópia velha.*Nada foi enviado/s);
    expect(erro.message).not.toMatch(/rode de novo/i);
    expect(await nonces()).toEqual(antes);
    expect(await publico.getBlockNumber()).toBe(bloco);
  }, 120_000);

  it("frase de teste já usada fora do setup (estado novo, carteira com transações) é recusada sem enviar nada", async () => {
    const { opcoes, anvil, publico } = await preparar();
    const carteira = createWalletClient({ account: conta(1), transport: http(anvil.url) });
    await publico.waitForTransactionReceipt({ hash: await carteira.sendTransaction({ chain: null, to: conta(2).address, value: 1n }) });
    const bloco = await publico.getBlockNumber();
    await expect(executarSetup(opcoes)).rejects.toThrow(/estado novo, e a carteira já foi usada/);
    expect(await publico.getBlockNumber()).toBe(bloco);
  }, 60_000);

  it("a carteira que publica pode ter transações de antes (um deploy de teste): o estado conta a partir delas", async () => {
    const { opcoes, anvil, publico, estado, semRepeticao } = await preparar();
    const admin = createWalletClient({ account: privateKeyToAccount(CHAVE_ANVIL), transport: http(anvil.url) });
    for (let i = 0; i < 2; i++) await publico.waitForTransactionReceipt({ hash: await admin.sendTransaction({ chain: null, to: conta(30).address, value: 1n }) });
    const r = await executarSetup(opcoes);
    expect(r.conferido).toBe(true);
    expect(estado().nonceInicialDoAdmin).toBe(2);
    await semRepeticao();
  }, 120_000);

  it("nó atrasado que devolve a vez (nonce) antiga não faz o setup reusar uma vez nem travar", async () => {
    const { anvil, opcoes, semRepeticao } = await preparar();
    let mentiras = 0;
    const intermediario = await subirIntermediario(anvil.url, (pedido, resposta) => {
      // uma em cada três respostas de vez maior que zero volta uma a menos
      if (pedido.method === "eth_getTransactionCount" && typeof resposta.result === "string" && BigInt(resposta.result) > 0n && Math.random() < 0.34) {
        mentiras++;
        return { ...resposta, result: `0x${(BigInt(resposta.result) - 1n).toString(16)}` };
      }
      return resposta;
    });
    limpar.push(() => intermediario.fechar());
    const r = await executarSetup({ ...opcoes, url: intermediario.url });
    expect(mentiras).toBeGreaterThan(5);
    expect(r.conferido).toBe(true);
    await semRepeticao();
  }, 180_000);

  it("recibo atrasado na conferência final não é tomado por passo perdido: nada é reenviado", async () => {
    const { anvil, opcoes } = await preparar();
    await executarSetup(opcoes);
    let nulos = 0;
    const intermediario = await subirIntermediario(anvil.url, (pedido, resposta) => {
      if (pedido.method === "eth_getTransactionReceipt" && resposta.result !== null && nulos < 2) {
        nulos++;
        return { ...resposta, result: null };
      }
      return resposta;
    });
    limpar.push(() => intermediario.fechar());
    const r = await executarSetup({ ...opcoes, url: intermediario.url });
    expect(nulos).toBe(2);
    expect(r.transacoesEnviadas).toBe(0);
    expect(r.conferido).toBe(true);
    expect(intermediario.contagem.get("eth_sendRawTransaction") ?? 0).toBe(0);
  }, 180_000);

  it("passos minerados que sumiram da rede (bloco descartado) são achados e reenviados na mesma vez, sem repetir nada", async () => {
    const { opcoes, teste, estado, semRepeticao, pasta, publico } = await preparar();
    await executarSetup({ ...opcoes, fases: ["contratos", "papeis", "fundos", "movimentos", "bloqueios"] });
    const foto = await teste.snapshot();
    await executarSetup({ ...opcoes, fases: ["tentativas", "desbloqueios"] });
    const antes = estado();
    await teste.revert({ id: foto }); // os blocos das duas fases somem; o estado.json ainda diz "minerado"
    const r = await executarSetup(opcoes);
    expect(r.conferido).toBe(true);
    const depois = estado();
    for (const id of Object.keys(antes.passos).filter((x) => x.startsWith("tentativas:") || x.startsWith("desbloqueios:"))) {
      const [a, d] = [antes.passos[id]!, depois.passos[id]!];
      expect(d.nonce, id).toBe(a.nonce); // a mesma vez
      expect(d.situacao, id).toBe("minerada");
      expect(d.hashesAnteriores ?? [], id).toContain(a.hash); // a transação antiga continua registrada
    }
    await semRepeticao();
    // a lista de tentativas recusadas aponta para as transações que estão na rede
    const tentativas = JSON.parse(readFileSync(join(pasta, "tentativas-recusadas.json"), "utf8")) as { txHash: Hex }[];
    expect(tentativas).toHaveLength(5);
    for (const t of tentativas) expect((await publico.getTransactionReceipt({ hash: t.txHash })).status).toBe("reverted");
  }, 180_000);

  it("taxa-base acima do preço máximo assinado: a transação é reassinada na mesma vez, com preço maior; vale a que entrar", async () => {
    const { opcoes, teste, publico, estado, semRepeticao, linhas } = await preparar();
    await executarSetup({ ...opcoes, fases: ["contratos", "papeis", "fundos"] });
    // Cai depois de assinar o primeiro lote de emissões, antes de enviar.
    await executarSetup({
      ...opcoes,
      ganchos: {
        depoisDeAssinar: (id) => {
          if (id.startsWith("movimentos:")) throw new Error("queda simulada");
        },
      },
    }).catch(() => {});
    const assinadas = Object.entries(estado().passos).filter(([, r]) => r.situacao === "assinada");
    expect(assinadas.length).toBeGreaterThan(1);
    const [id, original] = assinadas[0]!;
    // A taxa-base sobe para 20 gwei (o preço máximo assinado foi 3 gwei).
    await teste.setNextBlockBaseFeePerGas({ baseFeePerGas: 20_000_000_000n });
    await teste.mine({ blocks: 1 });
    expect((await publico.getBlock()).baseFeePerGas!).toBeGreaterThan(BigInt(original.precoMaximo!));
    const r = await executarSetup(opcoes);
    expect(r.conferido).toBe(true);
    const final = estado().passos[id]!;
    expect(final).toMatchObject({ situacao: "minerada", nonce: original.nonce });
    expect(final.hashesAnteriores).toContain(original.hash);
    expect(BigInt(final.precoMaximo!)).toBeGreaterThan(BigInt(original.precoMaximo!));
    expect(linhas.some((l) => l.includes(`${id}: reassinada com a mesma vez (nonce ${original.nonce})`))).toBe(true);
    await semRepeticao();
  }, 180_000);

  it("a semente mudou no meio do caminho: recusado, sem enviar nada, e a mensagem diz que foi a semente", async () => {
    const { opcoes, publico } = await preparar();
    await executarSetup({ ...opcoes, fases: ["contratos", "papeis", "fundos"] });
    const bloco = await publico.getBlockNumber();
    await expect(executarSetup({ ...opcoes, sementeDosSegredos: "outra-semente" })).rejects.toThrow(/plano mudou.*mudou a semente dos segredos \(SETUP_SEGREDO_SEMENTE\)/s);
    expect(await publico.getBlockNumber()).toBe(bloco);
    // e o estado.json não guarda a semente, só a impressão dela
    expect(readFileSync(join(opcoes.pastaDeSaida, "estado.json"), "utf8")).not.toContain("semente-dos-cenarios");
  }, 120_000);

  it("duas execuções ao mesmo tempo na mesma pasta: a trava deixa uma só", async () => {
    const { opcoes, semRepeticao } = await preparar();
    const [a, b] = await Promise.allSettled([executarSetup(opcoes), executarSetup(opcoes)]);
    const recusadas = [a, b].filter((x) => x.status === "rejected");
    expect(recusadas).toHaveLength(1);
    expect(String((recusadas[0] as PromiseRejectedResult).reason)).toMatch(/outra execução do setup \(processo \d+\) está usando/);
    expect([a, b].some((x) => x.status === "fulfilled" && x.value.conferido)).toBe(true);
    await semRepeticao();
  }, 180_000);

  it("orçamento sob o amsterdam: com exatamente o que o setup pede, quem publica termina tudo; com 1 wei a menos, nada é enviado", async () => {
    const { anvil, opcoes, teste, publico } = await preparar();
    const chave = generatePrivateKey();
    const admin = privateKeyToAccount(chave).address;
    // preço máximo fixo, para o pedido não depender da taxa-base do momento
    const comChave = { ...opcoes, chaveDoAdmin: chave, precoMaximoWei: 2_000_000_000n, log: () => {} };
    const erro = await executarSetup(comChave).catch((e: unknown) => e);
    const pede = /pode precisar de ([\d,]+) ETH/.exec((erro as Error).message)?.[1];
    expect(pede, (erro as Error).message).toBeDefined();
    const [inteiro, frac = ""] = pede!.split(",");
    const wei = BigInt(inteiro!) * 10n ** 18n + BigInt(frac.padEnd(18, "0"));
    await teste.setBalance({ address: admin, value: wei - 1n });
    await expect(executarSetup(comChave)).rejects.toThrow(/faltam fundos/);
    expect(await publico.getTransactionCount({ address: admin })).toBe(0);
    await teste.setBalance({ address: admin, value: wei });
    const r = await executarSetup(comChave);
    expect(r.conferido).toBe(true);
    expect(BigInt(r.orcamento.weiDoAdmin)).toBe(wei);
    void anvil;
  }, 180_000);

  it("motivo da tentativa conferido na simulação: recusa por outro motivo para tudo sem enviar a tentativa", async () => {
    const { anvil, opcoes, publico } = await preparar();
    await executarSetup({ ...opcoes, fases: ["contratos", "papeis", "fundos", "movimentos", "bloqueios"] });
    const setup = JSON.parse(readFileSync(join(opcoes.pastaDeSaida, "setup.json"), "utf8")) as { contratos: { cotaToken: Endereco } };
    // O ADMIN tira o papel EMISSOR: a tentativa de emitir para a bloqueada passa a ser recusada por AccessControl.
    const admin = createWalletClient({ account: privateKeyToAccount(CHAVE_ANVIL), transport: http(anvil.url) });
    const papel = keccak256(stringToBytes("EMISSOR"));
    const hash = await admin.writeContract({ chain: null, address: setup.contratos.cotaToken, abi: abiCotaToken, functionName: "revokeRole", args: [papel, plano.emissor.endereco] });
    expect((await publico.waitForTransactionReceipt({ hash })).status).toBe("success");
    const antes = await publico.getTransactionCount({ address: plano.emissor.endereco });
    await expect(executarSetup({ ...opcoes, fases: ["tentativas"] })).rejects.toThrow(/a simulação foi recusada por outro motivo \(AccessControlUnauthorizedAccount.*Nada foi enviado/s);
    expect(await publico.getTransactionCount({ address: plano.emissor.endereco })).toBe(antes);
  }, 120_000);

  it("recibo atrasado com a vez já usada (RPC com balanceador): CONFLITO, nada apagado, nenhuma emissão repetida; o RPC alcança e o setup resolve sozinho", async () => {
    // Revisão 2, achado 1 (sonda p1-dup): antes, o passo era apagado do estado e a emissão saía de novo numa vez nova.
    const { anvil, opcoes, teste, publico, estado, nonces, semRepeticao, linhas } = await preparar();
    await executarSetup({ ...opcoes, fases: ["contratos", "papeis", "fundos"] });
    // A primeira emissão de um lote é enviada; o setup cai logo depois, sem esperar o recibo.
    let primeiro: string | null = null;
    await executarSetup({
      ...opcoes,
      ganchos: {
        depoisDeEnviar: (id) => {
          if (id.startsWith("movimentos:") && primeiro === null) {
            primeiro = id;
            throw new Error("queda simulada depois do primeiro envio");
          }
        },
      },
    }).catch(() => {});
    await teste.mine({ blocks: 1 });
    const id = primeiro!;
    const original = estado().passos[id]!;
    expect(original).toMatchObject({ situacao: "assinada", de: plano.emissor.endereco });
    expect((await publico.getTransactionReceipt({ hash: original.hash })).status).toBe("success");
    const passo = plano.passos.find((p) => p.id === id)!;
    expect(passo.tipo).toBe("emitir");
    const para = (passo as { para: Endereco }).para;
    const emissoesPara = async () =>
      (await publico.getContractEvents({ abi: abiCotaToken, eventName: "Emissao", fromBlock: 0n })).filter((l) => (l.args as { para: Endereco }).para.toLowerCase() === para);
    const planejadas = plano.passos.filter((p) => p.tipo === "emitir" && p.para === para).length;
    expect(await emissoesPara()).toHaveLength(1);

    // O RPC (um nó atrasado atrás do balanceador) conta a vez certa, mas não conhece a transação.
    let modo: "recibo" | "tudo" | "nada" = "recibo";
    const nulo = new Set([original.hash.toLowerCase()]);
    const intermediario = await subirIntermediario(anvil.url, (pedido, resposta) => {
      const alvo = String(pedido.params?.[0] ?? "").toLowerCase();
      if (!nulo.has(alvo) || modo === "nada") return resposta;
      if (pedido.method === "eth_getTransactionReceipt") return { ...resposta, result: null };
      if (pedido.method === "eth_getTransactionByHash" && modo === "tudo") return { ...resposta, result: null };
      return resposta;
    });
    limpar.push(() => intermediario.fechar());
    const enviadas = () => intermediario.contagem.get("eth_sendRawTransaction") ?? 0;
    const noncesAntes = await nonces();

    // a) só o recibo falta, a transação aparece: não é conflito; para sem mexer no passo
    const a = (await executarSetup({ ...opcoes, url: intermediario.url }).catch((e: unknown) => e)) as Error;
    expect(a.message).toMatch(new RegExp(`passo ${id}: a transação ${original.hash} \\(nonce ${original.nonce}\\) aparece no RPC principal em bloco, mas ainda sem recibo`));
    expect(a.message).toMatch(/Nada foi apagado nem enviado/);
    expect(estado().passos[id]).toMatchObject({ situacao: "assinada", hash: original.hash, nonce: original.nonce });

    // b) nem recibo nem transação: CONFLITO gravado, com hash e vez; o setup para com a mensagem
    modo = "tudo";
    for (let vez = 0; vez < 2; vez++) {
      const b = (await executarSetup({ ...opcoes, url: intermediario.url }).catch((e: unknown) => e)) as Error;
      expect(b.name).toBe("ErroDeConflito");
      expect(b.message).toMatch(new RegExp(`CONFLITO no passo ${id}: a carteira ${plano.emissor.endereco} \\(EMISSOR\\) já usou a vez \\(nonce\\) ${original.nonce}`));
      expect(b.message).toContain(original.hash);
      expect(b.message).toContain(`--resolver-conflito ${id} --nao-minerou`);
      expect(b.message).toMatch(/Nada foi apagado/);
      const r = estado().passos[id]!;
      expect(r).toMatchObject({ situacao: "conflito", hash: original.hash, nonce: original.nonce });
      expect(r.conflito!.vezNaRede).toBeGreaterThan(original.nonce);
      expect(r.conflito!.motivo).toMatch(/principal: vez \d+/);
    }
    expect(enviadas()).toBe(0);
    expect(await nonces()).toEqual(noncesAntes);
    expect(await emissoesPara()).toHaveLength(1);
    expect(linhas.join("\n")).not.toMatch(/http:\/\/127/);

    // c) o RPC alcança: o CONFLITO sai sozinho, como minerado, e o cenário termina sem repetir nada
    modo = "nada";
    const r = await executarSetup({ ...opcoes, url: intermediario.url });
    expect(r.conferido).toBe(true);
    expect(linhas.some((l) => l.includes(`CONFLITO do passo ${id} resolvido sozinho: a transação ${original.hash} está minerada`))).toBe(true);
    expect(estado().passos[id]).toMatchObject({ situacao: "minerada", status: "success", hash: original.hash, nonce: original.nonce });
    expect(await emissoesPara()).toHaveLength(planejadas);
    await semRepeticao();
  }, 240_000);

  it("a vez de um passo assinado foi tomada por OUTRA chamada: CONFLITO, e vez nova só com --nao-minerou <hash> em bloco finalizado, uma vez só", async () => {
    const { anvil, opcoes, estado, publico, teste, linhas } = await preparar();
    await executarSetup({ ...opcoes, fases: ["contratos", "papeis", "fundos"] });
    await executarSetup({
      ...opcoes,
      ganchos: {
        depoisDeAssinar: (id) => {
          if (id.startsWith("movimentos:")) throw new Error("queda simulada");
        },
      },
    }).catch(() => {});
    const [id, r] = Object.entries(estado().passos).find(([, x]) => x.situacao === "assinada" && x.de === plano.emissor.endereco && x.nonce === 0)!;
    // Outra transação do EMISSOR, de fora do setup, ocupa a vez 0. A transação do passo nunca foi enviada.
    const emissor = createWalletClient({ account: conta(plano.emissor.indice), transport: http(anvil.url) });
    const deFora = await emissor.sendTransaction({ chain: null, to: conta(31).address, value: 1n, nonce: 0 });
    await publico.waitForTransactionReceipt({ hash: deFora });
    const intermediario = await subirIntermediario(anvil.url);
    limpar.push(() => intermediario.fechar());
    const enviadas = () => intermediario.contagem.get("eth_sendRawTransaction") ?? 0;
    const passo = plano.passos.find((p) => p.id === id) as { para: Endereco };
    const emissoesPara = async () =>
      (await publico.getContractEvents({ abi: abiCotaToken, eventName: "Emissao", fromBlock: 0n })).filter((l) => (l.args as { para: Endereco }).para.toLowerCase() === passo.para);

    // Sem o pedido da pessoa, nunca há vez nova: CONFLITO, de novo e de novo, sem enviar nada.
    for (let vez = 0; vez < 2; vez++) {
      await expect(executarSetup({ ...opcoes, url: intermediario.url })).rejects.toThrow(new RegExp(`CONFLITO no passo ${id}:.*${r.hash}`, "s"));
      expect(estado().passos[id]).toMatchObject({ situacao: "conflito", hash: r.hash, nonce: 0 });
    }
    expect(enviadas()).toBe(0);
    expect(await emissoesPara()).toHaveLength(0);
    // o pedido para um passo que não está em CONFLITO é recusado sem fazer nada
    await expect(executarSetup({ ...opcoes, url: intermediario.url, resolverConflito: { passo: "movimentos:999:nada", hashDaVez: deFora } })).rejects.toThrow(/não está em CONFLITO/);
    // a transação de fora ainda não está em bloco finalizado (no Anvil: 64 blocos para trás): espere
    await expect(executarSetup({ ...opcoes, url: intermediario.url, resolverConflito: { passo: id, hashDaVez: deFora } })).rejects.toThrow(
      /--nao-minerou 0x[0-9a-f]{64} recusado: a transação 0x[0-9a-f]{64} está no bloco \d+, e o último bloco finalizado no RPC principal é o \d+\. Espere/,
    );
    expect(estado().passos[id]).toMatchObject({ situacao: "conflito", hash: r.hash, nonce: 0 });
    expect(enviadas()).toBe(0);
    await teste.mine({ blocks: 70 });

    // A pessoa achou no explorador a transação que ocupa a vez: o setup confere e assina o passo de novo numa vez nova, uma vez só.
    const r2 = await executarSetup({ ...opcoes, url: intermediario.url, resolverConflito: { passo: id, hashDaVez: deFora } });
    expect(r2.conferido).toBe(true);
    expect(linhas.some((l) => l.includes(`CONFLITO do passo ${id} resolvido pela pessoa (--nao-minerou): a vez 0 é da transação ${deFora}`))).toBe(true);
    const e = estado();
    const refeito = e.passos[id]!;
    expect(refeito).toMatchObject({ situacao: "minerada", status: "success" });
    expect(refeito.nonce).toBeGreaterThan(0);
    expect(refeito.hash).not.toBe(r.hash);
    expect(e.conflitosResolvidos).toHaveLength(1);
    expect(e.conflitosResolvidos![0]).toMatchObject({ passo: id, como: "nao-minerou", hashDaVez: deFora, registro: { hash: r.hash, nonce: 0, situacao: "conflito" } });
    expect(await emissoesPara()).toHaveLength(plano.passos.filter((p) => p.tipo === "emitir" && p.para === passo.para).length);
    // a vez 0 foi da transação de fora; todas as outras são do estado
    expect(await publico.getTransactionCount({ address: plano.emissor.endereco })).toBe(1 + Object.values(e.passos).filter((x) => x.de === plano.emissor.endereco).length);
    // e o pedido não serve de novo: o passo já não está em CONFLITO
    await expect(executarSetup({ ...opcoes, resolverConflito: { passo: id, hashDaVez: deFora } })).rejects.toThrow(/não está em CONFLITO \(situação "minerada"\)/);
    // uma execução comum depois disso não envia nada
    expect((await executarSetup(opcoes)).transacoesEnviadas).toBe(0);
  }, 180_000);

  it("revisão 3, achado 1: outro operador assina o MESMO passo na mesma vez, com outra taxa, e a dele entra: --nao-minerou <hash dele> grava o passo como feito e a emissão não sai duas vezes", async () => {
    const { anvil, opcoes, estado, publico, teste, linhas, semRepeticao } = await preparar();
    await executarSetup({ ...opcoes, fases: ["contratos", "papeis", "fundos"] });
    await executarSetup({
      ...opcoes,
      ganchos: {
        depoisDeAssinar: (id) => {
          if (id.startsWith("movimentos:")) throw new Error("queda simulada");
        },
      },
    }).catch(() => {});
    const [id, r] = Object.entries(estado().passos).find(([, x]) => x.situacao === "assinada" && x.de === plano.emissor.endereco && x.nonce === 0)!;
    const passo = plano.passos.find((p) => p.id === id)!;
    expect(passo.tipo).toBe("emitir");
    const para = (passo as { para: Endereco }).para;
    const emissoesPara = async () =>
      (await publico.getContractEvents({ abi: abiCotaToken, eventName: "Emissao", fromBlock: 0n })).filter((l) => (l.args as { para: Endereco }).para.toLowerCase() === para);

    // O segundo operador (mesma frase, mesmo estado) assina a MESMA chamada na vez 0, com outra taxa, e a dele entra.
    const nossa = parseTransaction(r.bruta!);
    const dele = await conta(plano.emissor.indice).signTransaction({
      chainId: 31337,
      type: "eip1559",
      nonce: 0,
      gas: nossa.gas!,
      to: nossa.to!,
      data: nossa.data!,
      value: 0n,
      maxFeePerGas: nossa.maxFeePerGas! + 7n,
      maxPriorityFeePerGas: nossa.maxPriorityFeePerGas! + 1n,
    });
    const hashDele = await publico.sendRawTransaction({ serializedTransaction: dele });
    expect((await publico.waitForTransactionReceipt({ hash: hashDele })).status).toBe("success");
    expect(hashDele).not.toBe(r.hash);
    expect(await emissoesPara()).toHaveLength(1);

    const intermediario = await subirIntermediario(anvil.url);
    limpar.push(() => intermediario.fechar());
    const enviadas = () => intermediario.contagem.get("eth_sendRawTransaction") ?? 0;

    // A nossa transação nunca entra (a vez foi usada): CONFLITO, com o que comparar no explorador.
    const b = (await executarSetup({ ...opcoes, url: intermediario.url }).catch((e: unknown) => e)) as Error;
    expect(b.name).toBe("ErroDeConflito");
    expect(b.message).toContain(`To (destino): ${nossa.to!.toLowerCase()}`);
    expect(b.message).toContain(`Input Data (dados, em "View Input As > Original"): começando com ${nossa.data!.slice(0, 10)}`);
    expect(b.message).toContain(`npm run setup:anvil -w scripts -- --resolver-conflito ${id} --nao-minerou <hash>`);
    expect(estado().passos[id]).toMatchObject({ situacao: "conflito", hash: r.hash, nonce: 0 });

    // Antes de finalizar: espere. Hash de outra carteira (uma transação de quem publica): recusado.
    await expect(executarSetup({ ...opcoes, url: intermediario.url, resolverConflito: { passo: id, hashDaVez: hashDele } })).rejects.toThrow(/último bloco finalizado.*Espere/s);
    await teste.mine({ blocks: 70 });
    const deQuemPublica = Object.values(estado().passos).find((x) => x.de === plano.admin && x.situacao === "minerada")!.hash;
    await expect(executarSetup({ ...opcoes, url: intermediario.url, resolverConflito: { passo: id, hashDaVez: deQuemPublica } })).rejects.toThrow(
      new RegExp(`foi assinada pela carteira ${plano.admin}, e não pela carteira do passo`),
    );
    expect(estado().passos[id]).toMatchObject({ situacao: "conflito", hash: r.hash, nonce: 0 });
    expect(enviadas()).toBe(0);

    // O hash certo: é a MESMA chamada. O passo fica feito com o hash dele, nada é enviado, e o setup para avisando.
    const c = (await executarSetup({ ...opcoes, url: intermediario.url, resolverConflito: { passo: id, hashDaVez: hashDele } }).catch((e: unknown) => e)) as Error;
    expect(c.message).toMatch(/--nao-minerou não foi usado: a transação 0x[0-9a-f]{64}, que ocupa a vez \(nonce\) 0, é a MESMA chamada deste passo/);
    expect(c.message).toMatch(/outra execução do setup com as mesmas chaves/);
    expect(estado().passos[id]).toMatchObject({ situacao: "minerada", status: "success", hash: hashDele, hashesAnteriores: [r.hash], nonce: 0, assinadaFora: true });
    expect(estado().conflitosResolvidos).toBeUndefined();
    expect(enviadas()).toBe(0);
    expect(await emissoesPara()).toHaveLength(1);
    expect(linhas.some((l) => l.includes(`a transação ${hashDele} (vez 0`))).toBe(true);

    // Uma execução comum termina o cenário. A emissão deste passo não se repete.
    const fim = await executarSetup({ ...opcoes, url: intermediario.url });
    expect(fim.conferido).toBe(true);
    expect(await emissoesPara()).toHaveLength(plano.passos.filter((p) => p.tipo === "emitir" && p.para === para).length);
    await semRepeticao();
    expect((await executarSetup(opcoes)).transacoesEnviadas).toBe(0);
  }, 240_000);

  it("revisão 3, achado 3: reserva na rede errada (a Base Sepolia, com a mesma frase) é recusada na partida, antes de qualquer envio", async () => {
    const { anvil, opcoes, publico } = await preparar();
    const outraRede = await subirIntermediario(anvil.url, (p, r) => (p.method === "eth_chainId" ? { ...r, result: "0x14a34" } : r));
    limpar.push(() => outraRede.fechar());
    await expect(executarSetup({ ...opcoes, urlReserva: outraRede.url })).rejects.toThrow(
      /o RPC está na rede 84532 \(Base Sepolia, RPC reserva\), e a configuração \(CHAIN_ID\) pede a rede 31337 \(Anvil\)\. Confira a URL do RPC reserva\. Nada foi enviado/,
    );
    expect(await publico.getBlockNumber()).toBe(0n);
    expect(outraRede.contagem.get("eth_chainId")).toBeGreaterThan(0);
    expect(outraRede.contagem.get("eth_sendRawTransaction") ?? 0).toBe(0);
    // reserva fora do ar também para tudo, na partida
    await expect(executarSetup({ ...opcoes, urlReserva: "http://127.0.0.1:9/" })).rejects.toThrow(/o RPC reserva não respondeu ao chainId.*Nada foi enviado/s);
    expect(await publico.getBlockNumber()).toBe(0n);
    // reserva na rede certa: segue
    const certa = await subirIntermediario(anvil.url);
    limpar.push(() => certa.fechar());
    await executarSetup({ ...opcoes, urlReserva: certa.url, fases: ["contratos"] });
    expect(await publico.getBlockNumber()).toBeGreaterThan(0n);
  }, 120_000);

  it("revisão 3, achado 3: --resolver-conflito em rede pública exige dois RPCs diferentes; recusado antes de qualquer contato com a rede", async () => {
    const base: OpcoesDoSetup = {
      url: "http://127.0.0.1:9/v2/CHAVE",
      chainId: 11155111,
      redePublicaConfirmada: 11155111,
      ...CONTAS_NAO_PUBLICAS,
      sementeDosSegredos: "9f3c1a7e5b2d4c6f8a0e1b3d5f7a9c2e",
      pastaDeSaida: "/nao/existe",
      pastaDosContratos: PASTA_CONTRATOS,
      log: () => {},
      resolverConflito: { passo: "movimentos:001:x", hashDaVez: `0x${"ab".repeat(32)}` },
    };
    await expect(executarSetup(base)).rejects.toThrow(/precisa de dois RPCs diferentes.*Nada foi enviado/s);
    await expect(executarSetup({ ...base, urlReserva: " http://127.0.0.1:9/v2/CHAVE/ " })).rejects.toThrow(/a reserva é a mesma URL do principal/);
    // com dois diferentes, passa desta conferência e para no chainId (nenhum dos dois responde)
    await expect(executarSetup({ ...base, urlReserva: "http://127.0.0.1:9/outra" })).rejects.toThrow(/não respondeu ao chainId/);
    // no Anvil (rede local) um RPC só basta
    await expect(executarSetup({ ...base, chainId: 31337, redePublicaConfirmada: undefined, sementeDosSegredos: "x" })).rejects.toThrow(/o RPC principal não respondeu ao chainId/);
  }, 90_000);

  it("cópia velha do estado de ANTES dos passos fixos de quem publica é recusada (a carteira que publica só aceita transações de fora depois deles)", async () => {
    // Revisão 2, mutante M2 (passosFixosDoAdminFeitos sempre verdadeiro) sobrevivia: nenhum teste copiava o estado antes da fase fundos.
    const { opcoes, pasta, publico, nonces } = await preparar();
    await executarSetup({ ...opcoes, fases: ["contratos"] });
    copyFileSync(join(pasta, "estado.json"), join(pasta, "estado-velho.json"));
    await executarSetup({ ...opcoes, fases: ["papeis", "fundos"] });
    const antes = await nonces();
    const bloco = await publico.getBlockNumber();
    copyFileSync(join(pasta, "estado-velho.json"), join(pasta, "estado.json"));
    const erro = (await executarSetup(opcoes).catch((e: unknown) => e)) as Error;
    expect(erro.message).toMatch(new RegExp(`trava de vez \\(nonce\\), carteira ${plano.admin} \\(a carteira que publica, ADMIN\\)`));
    expect(erro.message).toMatch(/o estado.json registra 3 \(3 mineradas, 0 assinadas sem recibo\)/);
    expect(erro.message).toMatch(/cópia velha.*Nada foi enviado/s);
    expect(erro.message).not.toMatch(/rode de novo/i);
    expect(await nonces()).toEqual(antes);
    expect(await publico.getBlockNumber()).toBe(bloco);
  }, 120_000);

  it("transação pendente de fora na carteira que publica: o estado não nasce, espera assentar; a vez inicial sai das transações em bloco", async () => {
    const { anvil, opcoes, teste, publico, estado, semRepeticao, pasta } = await preparar();
    const admin = createWalletClient({ account: privateKeyToAccount(CHAVE_ANVIL), transport: http(anvil.url) });
    await teste.setAutomine(false);
    await admin.sendTransaction({ chain: null, to: conta(30).address, value: 1n });
    await expect(executarSetup(opcoes)).rejects.toThrow(/tem 1 transações pendentes, de fora do setup.*Espere/s);
    expect(existsSync(join(pasta, "estado.json"))).toBe(false);
    expect(await publico.getTransactionCount({ address: plano.admin, blockTag: "pending" })).toBe(1);
    await teste.setAutomine(true);
    await teste.mine({ blocks: 1 });
    const r = await executarSetup(opcoes);
    expect(r.conferido).toBe(true);
    expect(estado().nonceInicialDoAdmin).toBe(1);
    await semRepeticao();
    // depois dos passos fixos, pendente de fora também faz esperar (a vez nova sairia depois dela)
    await teste.setAutomine(false);
    await admin.sendTransaction({ chain: null, to: conta(30).address, value: 1n });
    await expect(executarSetup({ ...opcoes, fases: ["valor"], valor: { snapshotId: 1, dataISO: "2026-12-01" } })).rejects.toThrow(/transações pendentes que não são deste setup.*Nada foi enviado/s);
    await teste.setAutomine(true);
    await teste.mine({ blocks: 1 });
  }, 180_000);

  it("orçamento conta o gás das recargas: com o preço maior, exatamente o pedido basta para recarregar todas; 1 wei a menos, nada é enviado", async () => {
    const { opcoes, teste, publico } = await preparar();
    const chave = generatePrivateKey();
    const admin = privateKeyToAccount(chave).address;
    const base = { ...opcoes, chaveDoAdmin: chave, log: () => {} };
    await teste.setBalance({ address: admin, value: 10n ** 20n });
    await executarSetup({ ...base, precoMaximoWei: 2_000_000_000n, fases: ["contratos", "papeis", "fundos"] });
    // O preço máximo sobe: toda carteira já abastecida precisa de recarga (uma transação de quem publica cada).
    const caro = { ...base, precoMaximoWei: 4_000_000_000n, fases: ["fundos"] as Fase[] };
    await teste.setBalance({ address: admin, value: 0n });
    const erro = (await executarSetup(caro).catch((e: unknown) => e)) as Error;
    const pede = /pode precisar de ([\d,]+) ETH/.exec(erro.message)?.[1];
    expect(pede, erro.message).toBeDefined();
    const [inteiro, frac = ""] = pede!.split(",");
    const wei = BigInt(inteiro!) * 10n ** 18n + BigInt(frac.padEnd(18, "0"));
    const vez = await publico.getTransactionCount({ address: admin });
    await teste.setBalance({ address: admin, value: wei - 1n });
    await expect(executarSetup(caro)).rejects.toThrow(/faltam fundos/);
    expect(await publico.getTransactionCount({ address: admin })).toBe(vez);
    await teste.setBalance({ address: admin, value: wei });
    const r = await executarSetup(caro);
    expect(BigInt(r.orcamento.weiDoAdmin)).toBe(wei);
    expect(await publico.getTransactionCount({ address: admin })).toBeGreaterThan(vez + 10); // as recargas saíram
  }, 240_000);

  it("conferência final: a rede que não bate com o plano para o setup, mesmo com todos os passos feitos", async () => {
    const { anvil, opcoes, teste } = await preparar();
    expect((await executarSetup(opcoes)).conferido).toBe(true);
    // Alguém mexe nos saldos por fora (e a vez é posta de volta, para a trava de vez não pegar antes).
    const w = plano.carteiras.find((c) => c.nome === "investidor-04")!;
    const setup = JSON.parse(readFileSync(join(opcoes.pastaDeSaida, "setup.json"), "utf8")) as { contratos: { cotaToken: Endereco } };
    const publico = createPublicClient({ transport: http(anvil.url), cacheTime: 0 });
    const vez = await publico.getTransactionCount({ address: w.endereco });
    const carteira = createWalletClient({ account: conta(w.indice), transport: http(anvil.url) });
    const hash = await carteira.writeContract({ chain: null, address: setup.contratos.cotaToken, abi: abiCotaToken, functionName: "transfer", args: [conta(32).address, 1n] });
    expect((await publico.waitForTransactionReceipt({ hash })).status).toBe("success");
    await teste.setNonce({ address: w.endereco, nonce: vez });
    await expect(executarSetup(opcoes)).rejects.toThrow(/a rede não bate com o plano/);
  }, 120_000);

  it("as fases são as do plano, na ordem", () => {
    expect([...FASES]).toEqual(["contratos", "papeis", "fundos", "movimentos", "bloqueios", "tentativas", "desbloqueios", "cadeados", "valor"]);
  });
});
