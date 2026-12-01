// Cenários de falha do setup, cada um num Anvil próprio com --hardfork amsterdam (o mais perto da
// Sepolia de hoje). Cada teste reproduz um defeito achado na revisão de 01/12 e confere que o setup
// para antes de enviar, ou se recupera sem repetir nenhum passo.
// Nunca toca rede pública: Anvil local, com a chave e a frase PÚBLICAS de desenvolvimento.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Endereco } from "@hacklab/nucleo";
import { abiCotaToken } from "@hacklab/nucleo/abis";
import { createPublicClient, createTestClient, createWalletClient, http, keccak256, stringToBytes, type Hex } from "viem";
import { generatePrivateKey, mnemonicToAccount, privateKeyToAccount } from "viem/accounts";
import type { Estado } from "../setup/estado";
import { executarSetup, type OpcoesDoSetup } from "../setup/executar";
import { FASES, montarPlano, type Fase } from "../setup/plano";
import { HARDFORK_PADRAO, subirAnvil, subirIntermediario, temFoundry, type Anvil } from "./apoio/anvil";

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
    await expect(executarSetup(opcoes)).rejects.toThrow(/tem \d+ transações na rede.*cópia velha.*Nada foi enviado/s);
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

  it("a vez (nonce) de um passo assinado foi tomada por outra transação: para sem reenviar, e o passo volta a ser novo", async () => {
    const { anvil, opcoes, estado } = await preparar();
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
    // Outra transação do EMISSOR, de fora do setup, ocupa a vez 0.
    const emissor = createWalletClient({ account: conta(plano.emissor.indice), transport: http(anvil.url) });
    const publico = createPublicClient({ transport: http(anvil.url), cacheTime: 0 });
    await publico.waitForTransactionReceipt({ hash: await emissor.sendTransaction({ chain: null, to: conta(31).address, value: 1n, nonce: 0 }) });
    const intermediario = await subirIntermediario(anvil.url);
    limpar.push(() => intermediario.fechar());
    await expect(executarSetup({ ...opcoes, url: intermediario.url })).rejects.toThrow(new RegExp(`passo ${id}: a transação ${r.hash} \\(nonce 0\\) não tem recibo.*tomou o lugar`, "s"));
    expect(intermediario.contagem.get("eth_sendRawTransaction") ?? 0).toBe(0);
    expect(estado().passos[id]).toBeUndefined();
    // A transação antiga nunca vai entrar em bloco (a vez dela foi usada). Na próxima execução o
    // passo é assinado de novo, numa vez livre, e o cenário termina sem nenhuma cópia.
    const r2 = await executarSetup({ ...opcoes, url: intermediario.url });
    expect(r2.conferido).toBe(true);
    const refeito = estado().passos[id]!;
    expect(refeito).toMatchObject({ situacao: "minerada", status: "success" });
    expect(refeito.nonce).toBeGreaterThan(0);
    expect(refeito.hash).not.toBe(r.hash);
    expect(await publico.getTransactionCount({ address: plano.emissor.endereco })).toBe(
      1 + Object.values(estado().passos).filter((x) => x.de === plano.emissor.endereco).length,
    );
  }, 120_000);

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
