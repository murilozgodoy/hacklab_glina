// Os COMANDOS que o operador roda (scripts/indexador.ts, snapshot.ts e auditar-raiz.ts), de ponta a
// ponta, contra os três contratos de verdade numa rede local (Anvil). Cada caso aqui veio de um
// defeito achado na revisão independente de 01/12: uma foto publicada não se corrige, então o que
// se testa é que o comando RECUSA o que não deve publicar e diz a verdade quando para no meio.
//
// O Anvil sobe com o chainId de uma rede de verdade (84532), porque em rede local (31337) o
// snapshot não exige bloco final. As contas são as de teste do próprio Anvil; a chave usada para
// publicar é lida da saída dele, e não há chave neste arquivo.
// Precisa de `anvil` e `forge`. Sem eles, o teste é pulado (e avisa).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, type Abi, type Hex } from "viem";
import { abiCadeados, abiCotaToken, abiValorCota } from "../src/abis";
import { campoParaHex } from "../src/foto";
import { impressao } from "../src/poseidon";
import type { Cache, Endereco, Foto } from "../src/tipos";

function temFoundry(): boolean {
  try {
    execFileSync("anvil", ["--version"], { stdio: "ignore" });
    execFileSync("forge", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const PORTA = 18561;
const CHAIN_ID = 84532;
const URL_RPC = `http://127.0.0.1:${PORTA}`;
const PASTA_CONTRATOS = fileURLToPath(new URL("../../contracts/", import.meta.url));
const PASTA_SCRIPTS = fileURLToPath(new URL("../../scripts/", import.meta.url));
const TSX = fileURLToPath(new URL("../../node_modules/.bin/tsx", import.meta.url));
const REF = `0x${"7f".repeat(32)}` as Hex;
const u = (n: number) => BigInt(n) * 1_000_000n;
const SALDOS = [1500, 150, 25000, 2000, 3000, 5000, 30000];
const PRECO = { PRECO_COTA_USD6: "10200000", CAMBIO_BRL_POR_USD6: "5000000" };

const comFoundry = temFoundry();
if (!comFoundry) console.warn("comandos.anvil.test.ts PULADO: anvil ou forge não encontrados");

describe.skipIf(!comFoundry)("comandos do indexador, do snapshot e da auditoria no Anvil", () => {
  let processo: ChildProcess;
  let pasta: string;
  let chave: string;
  let contas: Endereco[];
  let cotaToken: Endereco;
  let cadeados: Endereco;
  let valorCota: Endereco;
  let outroValorCota: Endereco;
  let blocoDepoisDasEmissoes: bigint;

  const publico = createPublicClient({ transport: http(URL_RPC), cacheTime: 0 });
  const carteira = createWalletClient({ transport: http(URL_RPC) });
  const rpc = (method: string, params: unknown[] = []) => publico.request({ method: method as never, params: params as never });
  const minerar = (n: number) => rpc("anvil_mine", [`0x${n.toString(16)}`]);

  async function publicarContrato(nome: string, args: unknown[]): Promise<Endereco> {
    const artefato = JSON.parse(readFileSync(`${PASTA_CONTRATOS}out/${nome}.sol/${nome}.json`, "utf8"));
    const hash = await carteira.deployContract({ abi: artefato.abi as Abi, bytecode: artefato.bytecode.object, args, account: contas[0]!, chain: null });
    return ((await publico.waitForTransactionReceipt({ hash })).contractAddress as string).toLowerCase() as Endereco;
  }
  async function enviar(de: Endereco, address: Endereco, abi: Abi, functionName: string, args: unknown[]): Promise<void> {
    const hash = await carteira.writeContract({ address, abi, functionName, args, account: de, chain: null });
    expect((await publico.waitForTransactionReceipt({ hash })).status, functionName).toBe("success");
  }
  const ultimaFoto = (address: Endereco) => publico.readContract({ address, abi: abiCadeados, functionName: "ultimoSnapshot" }) as Promise<bigint>;

  /** Roda um comando de scripts/ com um ambiente limpo: nada do .env de quem roda o teste entra aqui. */
  function rodar(script: string, args: string[] = [], ambiente: Record<string, string> = {}): { codigo: number | null; saida: string } {
    const r = spawnSync(TSX, [script, ...args], {
      cwd: PASTA_SCRIPTS,
      encoding: "utf8",
      timeout: 120_000,
      env: {
        PATH: process.env["PATH"] ?? "",
        HOME: process.env["HOME"] ?? "",
        CHAIN_ID: String(CHAIN_ID),
        REDE_NOME: "Anvil",
        SEPOLIA_RPC_URL: URL_RPC,
        EXPLORADOR_URL: "http://localhost",
        COTA_TOKEN_ADDRESS: cotaToken,
        CADEADOS_ADDRESS: cadeados,
        VALOR_COTA_ADDRESS: valorCota,
        BLOCO_INICIAL: "0",
        CACHE_SAIDA: join(pasta, "cache.json"),
        CACHE_ARQUIVO: join(pasta, "cache.json"),
        FOTOS_PASTA: join(pasta, "fotos"),
        ENDERECOS_ARQUIVO: join(pasta, "nao-existe-enderecos.json"),
        TENTATIVAS_ARQUIVO: join(pasta, "tentativas.json"),
        CADASTRADAS_ARQUIVO: join(pasta, "nao-existe-cadastradas.json"),
        ...ambiente,
      },
    });
    return { codigo: r.status, saida: `${r.stdout}\n${r.stderr}` };
  }
  const lerCache = (nome = "cache.json") => JSON.parse(readFileSync(join(pasta, nome), "utf8")) as Cache;
  const arquivoDaFoto = (id: number) => join(pasta, "fotos", `${id}.json`);

  beforeAll(async () => {
    execFileSync("forge", ["build"], { cwd: PASTA_CONTRATOS, stdio: "ignore" });
    pasta = mkdtempSync(join(tmpdir(), "comandos-anvil-"));

    processo = spawn("anvil", ["--port", String(PORTA), "--chain-id", String(CHAIN_ID)], { stdio: ["ignore", "pipe", "ignore"] });
    let saidaDoAnvil = "";
    processo.stdout!.on("data", (pedaco: Buffer) => {
      if (saidaDoAnvil.length < 20_000) saidaDoAnvil += pedaco.toString();
    });
    for (let tentativa = 0; ; tentativa++) {
      try {
        await publico.getBlockNumber();
        if (/Listening on/.test(saidaDoAnvil)) break;
      } catch (erro) {
        if (tentativa > 100) throw erro;
      }
      if (tentativa > 100) throw new Error("o Anvil não subiu");
      await new Promise((r) => setTimeout(r, 100));
    }
    // Chave da conta de teste 0, que o Anvil imprime ao subir. É pública e só vale nesta rede local.
    chave = /Private Keys[\s\S]*?\(0\)\s+(0x[0-9a-fA-F]{64})/.exec(saidaDoAnvil)?.[1] ?? "";
    expect(chave, "chave de teste do Anvil").not.toBe("");

    contas = ((await carteira.getAddresses()) as string[]).map((c) => c.toLowerCase() as Endereco);
    const admin = contas[0]!;
    cotaToken = await publicarContrato("CotaToken", [admin, admin, admin]);
    cadeados = await publicarContrato("Cadeados", [admin]);
    valorCota = await publicarContrato("ValorCota", [admin]);
    // Um segundo ValorCota, em que a conta que publica NÃO é ADMIN.
    outroValorCota = await publicarContrato("ValorCota", [contas[8]!]);

    for (const [i, saldo] of SALDOS.entries()) {
      const dono = contas[i + 1]!;
      await enviar(admin, cotaToken, abiCotaToken as Abi, "emitir", [dono, u(saldo), REF]);
      await enviar(dono, cadeados, abiCadeados as Abi, "registrar", [campoParaHex(await impressao(BigInt(100 + i)))]);
    }
    blocoDepoisDasEmissoes = await publico.getBlockNumber();
    await minerar(70); // o Anvil dá como final o bloco 64 atrás da ponta
  }, 120_000);

  afterAll(() => {
    processo?.kill();
    if (pasta) rmSync(pasta, { recursive: true, force: true });
  });

  it("indexador: bloco inicial depois das emissões não grava cache (antes gravava um cache 'consistente' sem as carteiras)", () => {
    const r = rodar("indexador.ts", [], { BLOCO_INICIAL: String(blocoDepoisDasEmissoes - 3n) });
    expect(r.codigo, r.saida).toBe(1);
    expect(r.saida).toMatch(/NÃO gravou o cache/);
    expect(r.saida).toMatch(/não fecha com o contrato/);
    expect(existsSync(join(pasta, "cache.json"))).toBe(false);
  });

  it("indexador: endereço de outro contrato no lugar do CotaToken não grava cache vazio", () => {
    const r = rodar("indexador.ts", [], { COTA_TOKEN_ADDRESS: cadeados });
    expect(r.codigo, r.saida).toBe(1);
    expect(r.saida).toMatch(/CONTRATO_ERRADO/);
    expect(existsSync(join(pasta, "cache.json"))).toBe(false);
  });

  it("indexador: tentativa recusada malformada não entra no cache", () => {
    writeFileSync(join(pasta, "tentativas.json"), JSON.stringify([{ txHash: `0x${"ab".repeat(32)}`, carteira: "nao-e-endereco", bloco: "abc", quantidade: 1.5 }]));
    const r = rodar("indexador.ts");
    expect(r.codigo, r.saida).toBe(1);
    expect(r.saida).toMatch(/item 1/);
    expect(existsSync(join(pasta, "cache.json"))).toBe(false);
    rmSync(join(pasta, "tentativas.json"));
  });

  it("indexador: lê até o bloco final e grava o cache; o ensaio do snapshot mostra a foto e não grava nem publica", async () => {
    const r = rodar("indexador.ts");
    expect(r.codigo, r.saida).toBe(0);
    const cache = lerCache();
    expect(Object.keys(cache.carteiras)).toHaveLength(7);
    expect(cache.blocoFinal).toBeGreaterThanOrEqual(Number(blocoDepoisDasEmissoes));

    const ensaio = rodar("snapshot.ts", [], { ...PRECO, ADMIN_PRIVATE_KEY: chave });
    expect(ensaio.codigo, ensaio.saida).toBe(0);
    expect(ensaio.saida).toMatch(/cache conferido com a rede/);
    expect(ensaio.saida).toMatch(/foto 1, bloco \d+, data \d{4}-\d{2}-\d{2} \(dia em Brasília\), 7 cadeados/);
    expect(ensaio.saida).toMatch(/total de cotas do contrato nesse bloco: 66650 cotas/);
    expect(ensaio.saida).toMatch(/ADMIN no Cadeados: sim; no ValorCota: sim/);
    expect(ensaio.saida).toMatch(/ENSAIO/);
    expect(ensaio.saida).not.toContain(chave);
    expect(existsSync(arquivoDaFoto(1))).toBe(false);
    expect(await ultimaFoto(cadeados)).toBe(0n);
  });

  it("snapshot: RPC que, como os públicos, devolve \"nó sem o estado\" a cada 3ª leitura, ou principal fora do ar com reserva: o ensaio passa", async () => {
    // Intermediário em outro processo (o comando roda com spawnSync, que trava este processo).
    const PORTA_INSTAVEL = PORTA + 7;
    const codigo = `
      const http = require("node:http"); let n = 0;
      http.createServer((req, res) => { let corpo = ""; req.on("data", (p) => (corpo += p)); req.on("end", () => {
        const pedido = JSON.parse(corpo);
        if (!Array.isArray(pedido) && pedido.method === "eth_call" && ++n % 3 === 0) {
          res.writeHead(200, { "content-type": "application/json" });
          return res.end(JSON.stringify({ jsonrpc: "2.0", id: pedido.id, error: { code: -32000, message: "missing trie node" } }));
        }
        const r = http.request("${URL_RPC}", { method: "POST", headers: { "content-type": "application/json" } }, (resp) => {
          res.writeHead(resp.statusCode, resp.headers); resp.pipe(res); });
        r.end(corpo);
      }); }).listen(${PORTA_INSTAVEL}, "127.0.0.1", () => console.log("pronto"));`;
    const intermediario = spawn(process.execPath, ["-e", codigo], { stdio: ["ignore", "pipe", "inherit"] });
    try {
      await new Promise<void>((pronto) => intermediario.stdout!.once("data", () => pronto()));
      const instavel = rodar("snapshot.ts", [], { ...PRECO, ADMIN_PRIVATE_KEY: chave, SEPOLIA_RPC_URL: `http://127.0.0.1:${PORTA_INSTAVEL}` });
      expect(instavel.codigo, instavel.saida).toBe(0);
      expect(instavel.saida).toMatch(/cache conferido com a rede.*foto 1, bloco \d+.*7 cadeados.*ENSAIO/s);

      const comReserva = rodar("snapshot.ts", [], { ...PRECO, ADMIN_PRIVATE_KEY: chave, SEPOLIA_RPC_URL: "http://127.0.0.1:9", SEPOLIA_RPC_URL_RESERVA: URL_RPC });
      expect(comReserva.codigo, comReserva.saida).toBe(0);
      expect(comReserva.saida).toMatch(/ENSAIO/);
    } finally {
      intermediario.kill();
    }
    expect(existsSync(arquivoDaFoto(1))).toBe(false);
    expect(await ultimaFoto(cadeados)).toBe(0n);
  }, 180_000);

  it("snapshot: RPC de OUTRA rede é descartado (revisão de 01/12): reserva de outra rede não responde, e principal de outra rede não envia", async () => {
    // Um segundo Anvil, com outro chainId, no papel do RPC errado.
    const PORTA_OUTRA = PORTA + 9;
    const outra = spawn("anvil", ["--port", String(PORTA_OUTRA), "--chain-id", "31337"], { stdio: ["ignore", "pipe", "ignore"] });
    try {
      const daOutra = createPublicClient({ transport: http(`http://127.0.0.1:${PORTA_OUTRA}`) });
      for (let t = 0; ; t++) {
        try {
          await daOutra.getBlockNumber();
          break;
        } catch (erro) {
          if (t > 100) throw erro;
          await new Promise((r) => setTimeout(r, 100));
        }
      }
      const URL_OUTRA = `http://127.0.0.1:${PORTA_OUTRA}`;
      // Principal fora do ar e reserva de outra rede: antes, o snapshot lia o bloco da foto da reserva.
      const soOutra = rodar("snapshot.ts", [], { ...PRECO, ADMIN_PRIVATE_KEY: chave, SEPOLIA_RPC_URL: "http://127.0.0.1:9", SEPOLIA_RPC_URL_RESERVA: URL_OUTRA });
      expect(soOutra.codigo, soOutra.saida).toBe(1);
      expect(soOutra.saida).toMatch(/descartado: está na rede 31337, e a esperada é a 84532/);
      expect(soOutra.saida).toMatch(/NÃO publicou nada/);

      // Principal de outra rede e reserva certa: o ensaio lê da reserva, mas publicar é recusado,
      // porque a transação iria para o principal.
      const principalErrado = { ...PRECO, ADMIN_PRIVATE_KEY: chave, SEPOLIA_RPC_URL: URL_OUTRA, SEPOLIA_RPC_URL_RESERVA: URL_RPC };
      const ensaio = rodar("snapshot.ts", [], principalErrado);
      expect(ensaio.codigo, ensaio.saida).toBe(0);
      expect(ensaio.saida).toMatch(/descartado: está na rede 31337/);
      expect(ensaio.saida).toMatch(/ENSAIO/);
      const publicar = rodar("snapshot.ts", ["--publicar"], principalErrado);
      expect(publicar.codigo, publicar.saida).toBe(1);
      expect(publicar.saida).toMatch(/NÃO publicou nada.*o RPC de envio \(SEPOLIA_RPC_URL\) está na rede 31337/s);
      expect(await daOutra.getBlockNumber()).toBe(0n); // nada foi enviado à outra rede
    } finally {
      outra.kill();
    }
    expect(existsSync(arquivoDaFoto(1))).toBe(false);
    expect(await ultimaFoto(cadeados)).toBe(0n);
  }, 180_000);

  it("snapshot: cache que não é o retrato do bloco (saldo trocado à mão) é recusado antes de qualquer coisa", () => {
    const cache = lerCache();
    const [carteira, estado] = Object.entries(cache.carteiras)[0]!;
    const trocado: Cache = { ...cache, carteiras: { ...cache.carteiras, [carteira]: { ...estado, saldoOnChain: "1", saldoReconstruido: "1" } } };
    writeFileSync(join(pasta, "trocado.json"), JSON.stringify(trocado));
    const r = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave, CACHE_ARQUIVO: join(pasta, "trocado.json") });
    expect(r.codigo, r.saida).toBe(1);
    expect(r.saida).toMatch(/não é o retrato do bloco/);
    expect(r.saida).toMatch(/NÃO publicou nada/);
  });

  it("snapshot: sem preço não publica (a não ser com --sem-valor); VALOR_COTA_ADDRESS diferente do cache é recusado", async () => {
    const semPreco = rodar("snapshot.ts", ["--publicar"], { ADMIN_PRIVATE_KEY: chave });
    expect(semPreco.codigo, semPreco.saida).toBe(1);
    expect(semPreco.saida).toMatch(/NÃO publicou nada.*--sem-valor/);

    const outroContrato = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave, VALOR_COTA_ADDRESS: outroValorCota });
    expect(outroContrato.codigo, outroContrato.saida).toBe(1);
    expect(outroContrato.saida).toMatch(/VALOR_COTA_ADDRESS.*não é o contrato do cache/);

    expect(await ultimaFoto(cadeados)).toBe(0n);
    expect(await ultimaFoto(outroValorCota)).toBe(0n);
    expect(existsSync(arquivoDaFoto(1))).toBe(false);
  });

  it("snapshot: quem publica não é ADMIN no ValorCota: nada é publicado (antes a raiz saía e o valor não)", async () => {
    // Cache indexado com o outro ValorCota, em que a conta 0 não tem o papel.
    const indexado = rodar("indexador.ts", [], { VALOR_COTA_ADDRESS: outroValorCota, CACHE_SAIDA: join(pasta, "cache-b.json") });
    expect(indexado.codigo, indexado.saida).toBe(0);
    const r = rodar("snapshot.ts", ["--publicar"], {
      ...PRECO,
      ADMIN_PRIVATE_KEY: chave,
      VALOR_COTA_ADDRESS: outroValorCota,
      CACHE_ARQUIVO: join(pasta, "cache-b.json"),
    });
    expect(r.codigo, r.saida).toBe(1);
    expect(r.saida).toMatch(/NÃO publicou nada.*ADMIN no ValorCota/);
    expect(await ultimaFoto(cadeados)).toBe(0n);
    expect(existsSync(arquivoDaFoto(1))).toBe(false);
  });

  it("snapshot: transação enviada e não confirmada a tempo: diz que parou no meio, NÃO apaga a foto, e a rodada seguinte termina o que faltou", async () => {
    await rpc("evm_setAutomine", [false]);
    const parou = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave, ESPERA_RECIBO_SEGUNDOS: "3" });
    expect(parou.codigo, parou.saida).toBe(1);
    expect(parou.saida).toMatch(/PAROU NO MEIO/);
    expect(parou.saida).toMatch(/a transação da RAIZ da foto 1 foi enviada \(0x[0-9a-f]{64}\) e ainda não foi confirmada/);
    expect(parou.saida).not.toMatch(/NÃO publicou nada/);
    expect(existsSync(arquivoDaFoto(1))).toBe(true);
    const hashDaRaiz1 = /a transação da RAIZ da foto 1 foi enviada \((0x[0-9a-f]{64})\)/.exec(parou.saida)?.[1];

    // Rodar de novo com a raiz ainda a caminho: o contrato recusaria (RaizJaPublicada, no estado pendente).
    // Nada é enviado nesta rodada, mas a mensagem NÃO diz "NÃO publicou nada" (que mandaria resolver o
    // motivo, talvez rodando o indexador): diz o nome da recusa, manda esperar e não rodar o indexador.
    const pendente = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave, ESPERA_RECIBO_SEGUNDOS: "3" });
    expect(pendente.codigo, pendente.saida).toBe(1);
    expect(pendente.saida).toMatch(/PAROU NO MEIO/);
    expect(pendente.saida).toMatch(/RaizJaPublicada\(1\)/);
    expect(pendente.saida).toMatch(/nada foi enviado nesta rodada/);
    expect(pendente.saida).toMatch(/NÃO rode o indexador/);
    expect(pendente.saida).not.toMatch(/NÃO publicou nada|não dá para saber|0x6bc26213/);
    expect(existsSync(arquivoDaFoto(1))).toBe(true);

    // A transação entra num bloco depois que o comando desistiu de esperar.
    await rpc("evm_mine");
    await rpc("evm_setAutomine", [true]);
    expect(await ultimaFoto(cadeados)).toBe(1n);
    expect(await ultimaFoto(valorCota)).toBe(0n);

    const retomou = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave });
    expect(retomou.codigo, retomou.saida).toBe(0);
    expect(retomou.saida).toMatch(/a foto 1 JÁ ESTÁ PUBLICADA com esta mesma raiz/);
    expect(retomou.saida).toMatch(/valor da foto 1 publicado na transação/);
    // A rodada que publicou a raiz parou antes de gravar o txRaiz: a retomada acha a transação pelo
    // evento RaizPublicada e acrescenta o campo (revisão de 01/12; antes a foto terminava sem ele).
    expect(retomou.saida).toMatch(/txRaiz acrescentado/);
    expect((JSON.parse(readFileSync(arquivoDaFoto(1), "utf8")) as { txRaiz?: string }).txRaiz).toBe(hashDaRaiz1);
    expect(await ultimaFoto(cadeados)).toBe(1n); // não publicou uma segunda foto
    expect(await ultimaFoto(valorCota)).toBe(1n);

    // O que ficou no contrato é o que está no arquivo, com a data do bloco da foto.
    const foto = JSON.parse(readFileSync(arquivoDaFoto(1), "utf8")) as Foto;
    const [, blocoPublicado, linhas] = (await publico.readContract({ address: cadeados, abi: abiCadeados, functionName: "raizDe", args: [1n] })) as [Hex, bigint, number];
    expect([foto.bloco, foto.folhas.length]).toEqual([Number(blocoPublicado), linhas]);
    const [dataDoValor] = (await publico.readContract({ address: valorCota, abi: abiValorCota, functionName: "valorDe", args: [1n, 1] })) as [string, bigint, bigint];
    expect(dataDoValor).toBe(foto.dataISO);

    // Rodar mais uma vez não publica nada de novo, e não mexe no txRaiz que já existe.
    const deNovo = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave });
    expect(deNovo.codigo, deNovo.saida).toBe(0);
    expect(deNovo.saida).not.toMatch(/txRaiz acrescentado|sem o txRaiz/);
    expect((JSON.parse(readFileSync(arquivoDaFoto(1), "utf8")) as { txRaiz?: string }).txRaiz).toBe(hashDaRaiz1);
    expect(await ultimaFoto(cadeados)).toBe(1n);
    expect(await ultimaFoto(valorCota)).toBe(1n);
  }, 120_000);

  it("auditoria: aprova a foto publicada, refazendo linha a linha com o cache guardado ao lado dela", () => {
    const r = rodar("auditar-raiz.ts", ["1"], { CACHE_ARQUIVO: "" });
    expect(r.codigo, r.saida).toBe(0);
    expect(r.saida).toMatch(/a raiz BATE/);
    expect(r.saida).toMatch(/iguais aos do contrato/);
    expect(r.saida).toMatch(/7 de 7 linhas iguais/);
    expect(r.saida).toMatch(/APROVADA/);
  });

  it("auditoria: arquivo com bloco, data ou número de foto trocados é reprovado, mesmo com a raiz certa", () => {
    const foto = JSON.parse(readFileSync(arquivoDaFoto(1), "utf8")) as Foto;
    const casos: [string, Partial<Foto>][] = [
      ["bloco DIFERENTE", { bloco: 1 }],
      ["data DIFERENTE", { dataISO: "2031-01-01" }],
      ["número da foto DIFERENTE", { snapshotId: 7 }],
    ];
    for (const [esperado, mudanca] of casos) {
      const arquivo = join(pasta, "foto-trocada.json");
      writeFileSync(arquivo, JSON.stringify({ ...foto, ...mudanca }));
      const r = rodar("auditar-raiz.ts", ["1"], { FOTO_ARQUIVO: arquivo, CACHE_ARQUIVO: "" });
      expect(r.codigo, `${esperado}\n${r.saida}`).toBe(1);
      expect(r.saida).toContain(esperado);
      expect(r.saida).toMatch(/REPROVADA/);
    }
    // Maiúsculas no hexadecimal não mudam a foto: continua aprovada, também linha a linha.
    const arquivo = join(pasta, "foto-maiuscula.json");
    writeFileSync(arquivo, JSON.stringify({ ...foto, folhas: foto.folhas.map(([i, saldo]) => [`0x${i.slice(2).toUpperCase()}`, saldo]) }));
    const r = rodar("auditar-raiz.ts", ["1"], { FOTO_ARQUIVO: arquivo, CACHE_ARQUIVO: "" });
    expect(r.codigo, r.saida).toBe(0);
  });

  it("snapshot: cache lido além do bloco final (CONFIRMACOES) é recusado, mesmo que o indexador tenha gravado", async () => {
    await enviar(contas[0]!, cotaToken, abiCotaToken as Abi, "emitir", [contas[1]!, u(10), REF]);
    await minerar(1);
    const indexado = rodar("indexador.ts", [], { CONFIRMACOES: "1", CACHE_SAIDA: join(pasta, "cache-c.json") });
    expect(indexado.codigo, indexado.saida).toBe(0);
    expect(indexado.saida).toMatch(/AVISO: CONFIRMACOES=1 numa rede de verdade/);
    const r = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave, CACHE_ARQUIVO: join(pasta, "cache-c.json") });
    expect(r.codigo, r.saida).toBe(1);
    expect(r.saida).toMatch(/NÃO publicou nada.*ainda não é final/);
    expect(await ultimaFoto(cadeados)).toBe(1n);
  }, 60_000); // roda dois comandos de verdade: sob carga (várias suítes ao mesmo tempo) passava dos 5 s padrão

  it("snapshot: segunda foto no MESMO DIA (em Brasília) da anterior é recusada, a não ser com --mesmo-dia (revisão de 01/12)", async () => {
    // Ela deslocaria a tabela dia → foto do roteiro (docs/entrega/rodar-na-sepolia.md, "A foto do dia").
    await minerar(70);
    const indexado = rodar("indexador.ts", [], { CACHE_SAIDA: join(pasta, "cache-d.json") });
    expect(indexado.codigo, indexado.saida).toBe(0);
    const mesmoDia = { ...PRECO, ADMIN_PRIVATE_KEY: chave, CACHE_ARQUIVO: join(pasta, "cache-d.json") };
    for (const args of [[], ["--publicar"]]) {
      const r = rodar("snapshot.ts", args, mesmoDia);
      expect(r.codigo, r.saida).toBe(1);
      expect(r.saida).toMatch(/NÃO publicou nada\. a foto 1 já é do dia \d{4}-\d{2}-\d{2}.*--mesmo-dia/);
    }
    // Com a opção, o ensaio passa e avisa (não publica aqui: a foto 2 dos testes seguintes é de outro dia).
    const comOpcao = rodar("snapshot.ts", ["--mesmo-dia"], mesmoDia);
    expect(comOpcao.codigo, comOpcao.saida).toBe(0);
    expect(comOpcao.saida).toMatch(/AVISO: --mesmo-dia: a foto 1 também é do dia/);
    expect(comOpcao.saida).toMatch(/foto 2, bloco/);
    expect(comOpcao.saida).toMatch(/ENSAIO/);
    expect(await ultimaFoto(cadeados)).toBe(1n);
    expect(existsSync(arquivoDaFoto(2))).toBe(false);
  }, 120_000);

  it("indexador: cache anterior com evento a menos não é continuado às cegas: lê tudo de novo e fecha", async () => {
    // Um dia depois: a foto 2 (teste seguinte) é a do dia seguinte, como no roteiro.
    await rpc("evm_increaseTime", [86_400]);
    await minerar(70);
    const antes = lerCache();
    const furado: Cache = { ...antes, eventos: antes.eventos.slice(2) }; // sem a primeira emissão
    writeFileSync(join(pasta, "cache.json"), JSON.stringify(furado));
    const r = rodar("indexador.ts");
    expect(r.codigo, r.saida).toBe(0);
    expect(r.saida).toMatch(/lendo tudo de novo/);
    const depois = lerCache();
    expect(depois.eventos.length).toBe(antes.eventos.length + 2); // as de antes e a emissão nova (2 logs)
    expect(Object.values(depois.carteiras).every((c) => c.consistente)).toBe(true);
    expect(depois.valores["1"]).toMatchObject({ versao: 1, precoCotaUSD6: PRECO.PRECO_COTA_USD6 });
  });

  it("segunda foto: publica raiz e valor de uma vez, e a auditoria aprova as duas", async () => {
    const r = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave });
    expect(r.codigo, r.saida).toBe(0);
    expect(r.saida).toMatch(/foto 2, bloco/);
    expect(r.saida).toMatch(/raiz publicada na transação/);
    // A foto pública guarda o hash da transação da raiz (txRaiz), para o /verificar levar direto a ela.
    const hashDaRaiz = /raiz publicada na transação (0x[0-9a-f]{64})/.exec(r.saida)?.[1];
    const foto2 = JSON.parse(readFileSync(arquivoDaFoto(2), "utf8")) as Foto & { txRaiz?: string };
    expect(foto2.txRaiz).toBe(hashDaRaiz);
    const recibo = await publico.getTransactionReceipt({ hash: hashDaRaiz as Hex });
    expect(recibo.to?.toLowerCase()).toBe(cadeados);
    expect(r.saida).toMatch(/valor da foto 2 publicado na transação/);
    expect(r.saida).not.toContain(chave);
    expect(await ultimaFoto(cadeados)).toBe(2n);
    expect(await ultimaFoto(valorCota)).toBe(2n);
    for (const id of ["1", "2"]) {
      const auditoria = rodar("auditar-raiz.ts", [id], { CACHE_ARQUIVO: "" });
      expect(auditoria.codigo, auditoria.saida).toBe(0);
      expect(auditoria.saida).toMatch(/7 de 7 linhas iguais/);
    }
  });

  it("txRaiz: a foto ficou sem o campo (o processo caiu entre o recibo e a gravação); rodar de novo o acrescenta, igual ao hash da publicação", () => {
    const comCampo = JSON.parse(readFileSync(arquivoDaFoto(2), "utf8")) as Foto & { txRaiz?: string };
    const hashDaPublicacao = comCampo.txRaiz;
    expect(hashDaPublicacao).toMatch(/^0x[0-9a-f]{64}$/);
    const { txRaiz: _tirado, ...semCampo } = comCampo;
    writeFileSync(arquivoDaFoto(2), JSON.stringify(semCampo, null, 2) + "\n");

    const r = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave });
    expect(r.codigo, r.saida).toBe(0);
    expect(r.saida).toMatch(/a foto 2 JÁ ESTÁ PUBLICADA/);
    expect(r.saida).toMatch(new RegExp(`txRaiz acrescentado à foto 2: ${hashDaPublicacao}`));
    const depois = JSON.parse(readFileSync(arquivoDaFoto(2), "utf8")) as Foto & { txRaiz?: string };
    expect(depois.txRaiz).toBe(hashDaPublicacao);
    expect({ ...depois, txRaiz: undefined }).toEqual({ ...semCampo, txRaiz: undefined });
  });

  it("txRaiz: se o RPC não acha o evento, a retomada segue sem o campo, diz isso e não falha", async () => {
    const comCampo = JSON.parse(readFileSync(arquivoDaFoto(2), "utf8")) as Foto & { txRaiz?: string };
    const { txRaiz: _tirado, ...semCampo } = comCampo;
    writeFileSync(arquivoDaFoto(2), JSON.stringify(semCampo, null, 2) + "\n");
    // Intermediário que recusa toda busca de eventos (eth_getLogs) e repassa o resto ao Anvil.
    const PORTA_SEM_LOGS = PORTA + 8;
    const codigo = `
      const http = require("node:http");
      http.createServer((req, res) => { let corpo = ""; req.on("data", (p) => (corpo += p)); req.on("end", () => {
        const pedido = JSON.parse(corpo);
        if (!Array.isArray(pedido) && pedido.method === "eth_getLogs") {
          res.writeHead(200, { "content-type": "application/json" });
          return res.end(JSON.stringify({ jsonrpc: "2.0", id: pedido.id, error: { code: -32000, message: "logs indisponíveis" } }));
        }
        const r = http.request("${URL_RPC}", { method: "POST", headers: { "content-type": "application/json" } }, (resp) => {
          res.writeHead(resp.statusCode, resp.headers); resp.pipe(res); });
        r.end(corpo);
      }); }).listen(${PORTA_SEM_LOGS}, "127.0.0.1", () => console.log("pronto"));`;
    const intermediario = spawn(process.execPath, ["-e", codigo], { stdio: ["ignore", "pipe", "inherit"] });
    try {
      await new Promise<void>((pronto) => intermediario.stdout!.once("data", () => pronto()));
      const r = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave, SEPOLIA_RPC_URL: `http://127.0.0.1:${PORTA_SEM_LOGS}` });
      expect(r.codigo, r.saida).toBe(0);
      expect(r.saida).toMatch(/AVISO: não achei a transação da raiz da foto 2.*segue sem o txRaiz/s);
      expect((JSON.parse(readFileSync(arquivoDaFoto(2), "utf8")) as { txRaiz?: string }).txRaiz).toBeUndefined();
    } finally {
      intermediario.kill();
    }
    // Com o RPC normal, o campo volta.
    const r = rodar("snapshot.ts", ["--publicar"], { ...PRECO, ADMIN_PRIVATE_KEY: chave });
    expect(r.codigo, r.saida).toBe(0);
    expect((JSON.parse(readFileSync(arquivoDaFoto(2), "utf8")) as { txRaiz?: string }).txRaiz).toBe(comCampo.txRaiz);
  }, 180_000);
});
