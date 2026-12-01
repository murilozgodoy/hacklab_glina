// Proteções do setup que não dependem de rede: redes permitidas, URL de RPC escondida nas
// mensagens, qualidade da semente, trava da pasta de saída e gravação atômica.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { gravarAtomico, travarPasta } from "../setup/arquivos";
import { conferirRedePermitida, ehRedePublica, erroSemUrls, exploradorDaRede, nomeDaRede, ocultarUrls, REDES_PERMITIDAS } from "../setup/rede";
import { conferirSemente, gerarSemente, impressaoDaSemente } from "../setup/segredos";
import { conferirContasNaoPublicas } from "../setup/contas";
import { toHex } from "viem";
import { mnemonicToAccount } from "viem/accounts";

describe("redes em que o setup aceita rodar", () => {
  it("aceita só o Anvil (31337), a rede local 1337, a Sepolia e a Base Sepolia", () => {
    expect([...REDES_PERMITIDAS].sort((a, b) => a - b)).toEqual([1337, 31337, 84532, 11155111]);
    for (const id of REDES_PERMITIDAS) expect(() => conferirRedePermitida(id)).not.toThrow();
  });

  it("recusa a rede principal (1) e qualquer outra, sem exceção", () => {
    expect(() => conferirRedePermitida(1)).toThrow(/rede principal.*Nada foi enviado/s);
    for (const id of [5, 10, 137, 8453, 17000, 560048, 0, -1]) expect(() => conferirRedePermitida(id), String(id)).toThrow(/não está na lista/);
  });

  it("o nome e o explorador saem do chainId", () => {
    expect(nomeDaRede(31337)).toBe("Anvil");
    expect(nomeDaRede(11155111)).toBe("Sepolia");
    expect(nomeDaRede(84532)).toBe("Base Sepolia");
    expect(nomeDaRede(1337)).toMatch(/local/);
    expect(exploradorDaRede(11155111)).toBe("https://sepolia.etherscan.io");
    expect(exploradorDaRede(84532)).toBe("https://sepolia.basescan.org");
    expect(exploradorDaRede(31337)).toBe("");
  });
});

describe("URL do RPC nunca aparece em erro nem em log (pode carregar chave de API)", () => {
  const URL_COM_CHAVE = "https://eth-sepolia.g.alchemy.com/v2/CHAVE-SECRETA-123";

  it("esconde o caminho e a consulta da URL e as credenciais, e mantém o servidor", () => {
    const texto = `falhou em ${URL_COM_CHAVE} e em https://usuario:senha@rpc.exemplo.org/?apikey=XYZ987 (tente de novo)`;
    const limpo = ocultarUrls(texto);
    expect(limpo).not.toMatch(/CHAVE-SECRETA-123|XYZ987|usuario|senha/);
    expect(limpo).toContain("https://eth-sepolia.g.alchemy.com/***");
    expect(limpo).toContain("https://rpc.exemplo.org/***");
    expect(limpo).toContain("(tente de novo)");
  });

  it("esconde também uma URL informada que não parece URL (ex.: sem esquema)", () => {
    expect(ocultarUrls("erro em meu-no.exemplo/chave-abc", ["meu-no.exemplo/chave-abc"])).not.toContain("chave-abc");
  });

  it("erroSemUrls refaz a cadeia de causas sem a URL; erro sem URL volta como estava", () => {
    const causa = Object.assign(new Error("HTTP request failed."), { details: "fetch failed", url: URL_COM_CHAVE, shortMessage: `URL: ${URL_COM_CHAVE}` });
    const erro = new Error("não foi possível consultar a rede", { cause: causa });
    const limpo = erroSemUrls(erro, [URL_COM_CHAVE]) as Error;
    const tudo = [limpo.message, (limpo.cause as Error).message].join(" ");
    expect(tudo).not.toContain("CHAVE-SECRETA-123");
    expect(tudo).toContain("HTTP request failed.");
    expect(JSON.stringify(limpo, Object.getOwnPropertyNames(limpo))).not.toContain("CHAVE-SECRETA-123");
    class Proprio extends Error {}
    const semUrl = new Proprio("nada de URL aqui");
    expect(erroSemUrls(semUrl, [URL_COM_CHAVE])).toBe(semUrl);
  });
});

describe("semente dos segredos dos cadeados", () => {
  it("em rede pública exige pelo menos 32 algarismos hexadecimais (128 bits), sem repetição óbvia", () => {
    const boa = "9f3c1a7e5b2d4c6f8a0e1b3d5f7a9c2e";
    expect(() => conferirSemente(boa, true)).not.toThrow();
    expect(() => conferirSemente(`0x${boa}`, true)).not.toThrow();
    expect(() => conferirSemente("uma-semente-bem-comprida-mas-nao-hex", true)).toThrow(/32 algarismos hexadecimais/);
    expect(() => conferirSemente("9f3c1a7e5b2d4c6f8a0e1b3d5f7a9c", true)).toThrow(/32 algarismos hexadecimais/);
    for (const fraca of ["0".repeat(32), "ab".repeat(16), "0123456789abcdef".repeat(2), "deadbeef".repeat(4), "1111111122222222".repeat(2)]) {
      expect(() => conferirSemente(fraca, true), fraca).toThrow(/repetitiva|--gerar-semente/);
    }
  });

  it("no Anvil aceita qualquer semente que não seja vazia", () => {
    expect(() => conferirSemente("semente-publica-do-anvil", false)).not.toThrow();
    expect(() => conferirSemente("  ", false)).toThrow(/vazia/);
  });

  it("gerarSemente dá 64 algarismos hexadecimais aleatórios que passam na conferência", () => {
    const a = gerarSemente();
    const b = gerarSemente();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
    expect(() => conferirSemente(a, true)).not.toThrow();
  });

  it("--gerar-semente imprime uma semente nova e a instrução de colar no .env, sem gravar nada e sem precisar de .env", () => {
    const pasta = fileURLToPath(new URL("../", import.meta.url));
    const antes = readdirSync(pasta).sort();
    const ambiente = { PATH: process.env["PATH"] ?? "", HOME: process.env["HOME"] ?? "" };
    const r = spawnSync(process.execPath, ["--import", "tsx", "setup.ts", "--gerar-semente"], { cwd: pasta, env: ambiente, encoding: "utf8", timeout: 60_000 });
    expect(r.status, r.stderr).toBe(0);
    const linhas = r.stdout.trim().split("\n");
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toMatch(/^[0-9a-f]{64}$/);
    expect(() => conferirSemente(linhas[0]!, true)).not.toThrow();
    expect(linhas[1]).toMatch(/\.env.*SETUP_SEGREDO_SEMENTE=/);
    expect(readdirSync(pasta).sort()).toEqual(antes);
    const outra = spawnSync(process.execPath, ["--import", "tsx", "setup.ts", "--gerar-semente"], { cwd: pasta, env: ambiente, encoding: "utf8", timeout: 60_000 });
    expect(outra.stdout.split("\n")[0]).not.toBe(linhas[0]);
  }, 60_000);

  it("--resolver-conflito sem --nao-minerou <hash> (e o contrário), ou com hash malformado, para antes de qualquer rede", () => {
    const pasta = fileURLToPath(new URL("../", import.meta.url));
    // Chave PÚBLICA de desenvolvimento do Anvil; a URL não responde: se o setup tentasse a rede, o erro seria outro.
    const ambiente = {
      PATH: process.env["PATH"] ?? "",
      HOME: process.env["HOME"] ?? "",
      CHAIN_ID: "31337",
      DEPLOYER_PRIVATE_KEY: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
      SETUP_RPC_URL: "http://127.0.0.1:9/",
    };
    const hash = `0x${"ab".repeat(32)}`;
    const casos: [string[], RegExp][] = [
      [["--resolver-conflito", "movimentos:001:x"], /--resolver-conflito <passo> e --nao-minerou <hash> vão sempre juntos/],
      [["--nao-minerou", hash], /--resolver-conflito <passo> e --nao-minerou <hash> vão sempre juntos/],
      // o --nao-minerou antigo, sem o hash, não vale mais
      [["--resolver-conflito", "movimentos:001:x", "--nao-minerou"], /falta o valor de --nao-minerou/],
      [["--resolver-conflito", "movimentos:001:x", "--nao-minerou", "0x1234"], /--nao-minerou precisa do hash da transação que ocupa a vez do passo/],
    ];
    for (const [args, erro] of casos) {
      const r = spawnSync(process.execPath, ["--import", "tsx", "setup.ts", ...args], { cwd: pasta, env: ambiente, encoding: "utf8", timeout: 60_000 });
      expect(r.status, r.stderr).toBe(1);
      expect(r.stderr, args.join(" ")).toMatch(erro);
      expect(r.stderr).not.toMatch(/chainId|RPC/);
    }
  }, 60_000);

  it("com SETUP_RPC_URL, a SEPOLIA_RPC_URL_RESERVA não é usada, e o setup avisa em voz alta (sem mostrar a URL)", () => {
    const pasta = fileURLToPath(new URL("../", import.meta.url));
    const ambiente = {
      PATH: process.env["PATH"] ?? "",
      HOME: process.env["HOME"] ?? "",
      CHAIN_ID: "31337",
      DEPLOYER_PRIVATE_KEY: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
      // nenhuma das duas responde: o setup para no chainId, depois do aviso
      SETUP_RPC_URL: "http://127.0.0.1:9/",
      SEPOLIA_RPC_URL_RESERVA: "http://127.0.0.1:9/v2/CHAVE-DA-RESERVA",
      SETUP_MNEMONIC: "test test test test test test test test test test test junk",
      SETUP_SEGREDO_SEMENTE: "semente-publica-do-anvil",
    };
    const r = spawnSync(process.execPath, ["--import", "tsx", "setup.ts"], { cwd: pasta, env: ambiente, encoding: "utf8", timeout: 90_000 });
    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toMatch(/ATENÇÃO: SETUP_RPC_URL está definida, então SEPOLIA_RPC_URL_RESERVA NÃO é usada.*SETUP_RPC_URL_RESERVA/s);
    expect(r.stderr).toMatch(/o RPC principal não respondeu ao chainId/);
    expect(r.stderr).not.toMatch(/reserva não respondeu/);
    expect(r.stderr + r.stdout).not.toMatch(/CHAVE-DA-RESERVA/);
  }, 90_000);

  it("a impressão da semente é um hash com domínio próprio: muda com a semente e não a contém", () => {
    const s = gerarSemente();
    expect(impressaoDaSemente(s)).toMatch(/^0x[0-9a-f]{64}$/);
    expect(impressaoDaSemente(s)).toBe(impressaoDaSemente(s));
    expect(impressaoDaSemente(s)).not.toBe(impressaoDaSemente(gerarSemente()));
    expect(impressaoDaSemente(s)).not.toContain(s);
  });
});

describe("trava da pasta de saída e gravação atômica", () => {
  const pastas: string[] = [];
  const nova = () => {
    const p = mkdtempSync(join(tmpdir(), "protecoes-"));
    pastas.push(p);
    return p;
  };
  afterEach(() => {
    for (const p of pastas.splice(0)) rmSync(p, { recursive: true, force: true });
  });

  const conteudo = (pasta: string) => readFileSync(join(pasta, ".lock"), "utf8").trim();
  /** Momento de início do processo, como a trava grava (campo 22 de /proc/<pid>/stat). */
  const inicio = (pid: number) => {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
  };
  /** Um número de processo que acabou de morrer. */
  const pidMorto = () => {
    const r = spawnSync(process.execPath, ["-e", "console.log(process.pid)"], { encoding: "utf8" });
    return Number(r.stdout.trim());
  };

  it("a segunda execução na mesma pasta é recusada enquanto a primeira está viva; soltar libera", () => {
    const pasta = nova();
    const soltar = travarPasta(pasta);
    // número do processo e momento em que ele começou (contra número de processo reaproveitado)
    expect(conteudo(pasta)).toMatch(new RegExp(`^pid=${process.pid} inicio=${inicio(process.pid)} ficha=[0-9a-f]{16}$`));
    expect(() => travarPasta(pasta)).toThrow(new RegExp(`outra execução do setup \\(processo ${process.pid}\\)`));
    soltar.conferir();
    soltar();
    expect(existsSync(join(pasta, ".lock"))).toBe(false);
    travarPasta(pasta)();
    expect(readdirSync(pasta)).toEqual([]);
  });

  it("trava de um processo que já morreu é retomada (formato antigo, só o número, e o novo)", () => {
    for (const velha of [`${pidMorto()}\n`, `pid=${pidMorto()} inicio=123 ficha=00112233aabbccdd\n`]) {
      const pasta = nova();
      writeFileSync(join(pasta, ".lock"), velha);
      const soltar = travarPasta(pasta);
      expect(conteudo(pasta)).toMatch(new RegExp(`^pid=${process.pid} `));
      soltar();
      expect(readdirSync(pasta)).toEqual([]);
    }
  });

  it("número de processo reaproveitado: vivo, mas começou em outro momento, é trava velha", () => {
    const pasta = nova();
    writeFileSync(join(pasta, ".lock"), `pid=${process.pid} inicio=1 ficha=00112233aabbccdd\n`);
    const soltar = travarPasta(pasta);
    expect(conteudo(pasta)).toMatch(new RegExp(`^pid=${process.pid} inicio=${inicio(process.pid)} `));
    soltar();
  });

  it("conferir() acusa quando a trava deixou de ser desta execução; soltar não apaga a de outro", () => {
    const pasta = nova();
    const trava = travarPasta(pasta);
    writeFileSync(join(pasta, ".lock"), "pid=1 inicio=1 ficha=ffffffffffffffff\n");
    expect(() => trava.conferir()).toThrow(/não é mais desta execução.*Nada mais foi enviado/s);
    trava();
    expect(conteudo(pasta)).toBe("pid=1 inicio=1 ficha=ffffffffffffffff");
  });

  it("corrida pela trava, em processos separados: em 40 rodadas, um processo só fica com ela, em cada rodada", async () => {
    // Revisão 2, achado 2 (sondas corrida.mjs e trava.mts): a retomada de trava velha não era
    // atômica, e os dois processos ficavam com a trava em 38 de 40 rodadas.
    const filho = fileURLToPath(new URL("./apoio/trava-filho.ts", import.meta.url));
    const cwd = fileURLToPath(new URL("../", import.meta.url));
    const rodar = (pasta: string, hora: number) =>
      new Promise<string>((ok) => {
        const p = spawn(process.execPath, ["--import", "tsx", filho, pasta, String(hora), "1500"], { cwd, stdio: ["ignore", "pipe", "pipe"] });
        let saida = "";
        p.stdout.on("data", (d: Buffer) => (saida += d.toString()));
        p.stderr.on("data", (d: Buffer) => (saida += d.toString()));
        p.on("exit", () => ok(saida.trim()));
      });
    const tipos = ["sem trava", "velha, formato antigo", "velha, formato novo", "processo reaproveitado"] as const;
    const rodada = async (i: number) => {
      const pasta = nova();
      const tipo = tipos[i % tipos.length]!;
      if (tipo === "velha, formato antigo") writeFileSync(join(pasta, ".lock"), `${pidMorto()}\n`);
      if (tipo === "velha, formato novo") writeFileSync(join(pasta, ".lock"), `pid=${pidMorto()} inicio=99 ficha=0123456789abcdef\n`);
      if (tipo === "processo reaproveitado") writeFileSync(join(pasta, ".lock"), `pid=${process.pid} inicio=1 ficha=0123456789abcdef\n`);
      const hora = Date.now() + 3000;
      const r = await Promise.all([rodar(pasta, hora), rodar(pasta, hora), rodar(pasta, hora)]);
      return { i, tipo, r, sobra: readdirSync(pasta) };
    };
    const resultados: Awaited<ReturnType<typeof rodada>>[] = [];
    for (let i = 0; i < 40; i += 8) resultados.push(...(await Promise.all(Array.from({ length: 8 }, (_, k) => rodada(i + k)))));
    const comUmSo = resultados.filter((x) => x.r.filter((y) => y === "OK").length === 1 && x.r.filter((y) => y === "RECUSADA").length === 2);
    expect(resultados.filter((x) => !comUmSo.includes(x)), JSON.stringify(resultados.filter((x) => !comUmSo.includes(x)))).toEqual([]);
    expect(comUmSo).toHaveLength(40);
    // nada sobra na pasta: nem trava, nem temporário, nem marca de retomada
    for (const x of resultados) expect(x.sobra, `${x.i} ${x.tipo}`).toEqual([]);
  }, 180_000);

  // Revisão 3, mutante M3b (tirar a trava sem ler de novo se ainda é a velha) sobrevivia: a corrida
  // em processos separados só pega esse caso por sorte. Aqui o processo lento para num ponto exato
  // (ganchos da trava), e o outro age nesse meio. Sem dormir e torcer.
  it("retomada lenta, parada antes da marca: outro processo toma a trava velha e fica com uma nova; o lento, ao voltar, não apaga a nova", () => {
    const pasta = nova();
    const velha = `pid=${pidMorto()} inicio=99 ficha=0123456789abcdef\n`;
    writeFileSync(join(pasta, ".lock"), velha);
    let b: ReturnType<typeof travarPasta> | null = null;
    let parou = 0;
    // A: lê a trava velha e para. B (sem ganchos) toma a velha e fica com a dele. A volta.
    const a = () =>
      travarPasta(pasta, {
        depoisDeLerTravaVelha: () => {
          if (parou++ > 0) return;
          b = travarPasta(pasta);
          expect(conteudo(pasta)).not.toBe(velha.trim());
        },
      });
    expect(a).toThrow(new RegExp(`outra execução do setup \\(processo ${process.pid}\\)`));
    expect(parou).toBe(1);
    expect(b).not.toBeNull();
    // a trava de B continua sendo de B: A não a apagou nem pôs a dele no lugar
    expect(() => b!.conferir()).not.toThrow();
    b!();
    expect(readdirSync(pasta)).toEqual([]);
  });

  it("retomada lenta, parada depois da marca: o outro processo não consegue tomar a mesma trava velha; o lento termina e fica com ela", () => {
    const pasta = nova();
    writeFileSync(join(pasta, ".lock"), `pid=${pidMorto()} inicio=99 ficha=0123456789abcdef\n`);
    let erroDeB: unknown = null;
    let parou = 0;
    const a = travarPasta(pasta, {
      depoisDaMarca: () => {
        if (parou++ > 0) return;
        // B tenta enquanto A segura a marca desta trava velha: não tira a velha, desiste depois das tentativas
        try {
          travarPasta(pasta)();
        } catch (erro) {
          erroDeB = erro;
        }
      },
    });
    expect(parou).toBe(1);
    expect((erroDeB as Error).message).toMatch(/não consegui travar a pasta/);
    expect(() => a.conferir()).not.toThrow();
    expect(conteudo(pasta)).toMatch(new RegExp(`^pid=${process.pid} `));
    a();
    expect(readdirSync(pasta)).toEqual([]);
  }, 30_000);

  it("gravarAtomico escreve o arquivo inteiro e não deixa temporário para trás", () => {
    const pasta = nova();
    const caminho = join(pasta, "sub", "estado.json");
    gravarAtomico(caminho, "um");
    gravarAtomico(caminho, "dois");
    expect(readFileSync(caminho, "utf8")).toBe("dois");
    expect(readdirSync(join(pasta, "sub"))).toEqual(["estado.json"]);
  });
});

describe("frase e chave públicas do Anvil fora da rede local", () => {
  const FRASE_ANVIL = "test test test test test test test test test test test junk";
  const CHAVE_ANVIL_0 = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
  const CHAVE_ANVIL_1 = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
  const FRASE_VETOR = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
  // Frase gerada uma vez (viem, generateMnemonic) só para estes testes: não é de nenhuma ferramenta.
  const FRASE_PRIVADA = "popular universe soon scheme skull lens truck time enroll lounge hill else";
  const CHAVE_PRIVADA = "0x1111111111111111111111111111111111111111111111111111111111111111";
  // Frases de teste conhecidas de outras ferramentas e dos vetores do BIP39 (revisão de 01/12).
  const FRASES_CONHECIDAS = [
    FRASE_ANVIL,
    "candy maple cake sugar pudding cream honey rich smooth crumble sweet treat", // Ganache
    "myth like bonus scare over problem client lizard pioneer submit female collect", // Hardhat e Truffle
    "legal winner thank year wave sausage worth useful legal winner thank yellow", // vetor do BIP39
    "zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo wrong", // vetor do BIP39
    FRASE_VETOR,
  ];
  const chaveDa = (frase: string, indice: number) => toHex(mnemonicToAccount(frase, { addressIndex: indice }).getHdKey().privateKey!);

  it("em rede pública recusa cada frase de teste conhecida (Anvil, Ganache, Hardhat, Truffle, vetores do BIP39)", () => {
    for (const frase of FRASES_CONHECIDAS) {
      expect(() => conferirContasNaoPublicas(frase, CHAVE_PRIVADA, true), frase.split(" ")[0]).toThrow(/SETUP_MNEMONIC.*pública.*Nada foi enviado/s);
    }
  });

  it("em rede pública recusa como DEPLOYER_PRIVATE_KEY as 20 primeiras contas de cada frase (o Hardhat cria 20), e não a 21ª", () => {
    for (const frase of FRASES_CONHECIDAS) {
      for (const indice of [0, 9, 10, 19]) {
        expect(() => conferirContasNaoPublicas(FRASE_PRIVADA, chaveDa(frase, indice), true), `${frase.split(" ")[0]} ${indice}`).toThrow(/DEPLOYER_PRIVATE_KEY.*pública.*Nada foi enviado/s);
      }
      expect(() => conferirContasNaoPublicas(FRASE_PRIVADA, chaveDa(frase, 20), true), `${frase.split(" ")[0]} 20`).not.toThrow();
    }
  });

  it("na rede local (31337 e 1337) nada disso é barrado: o setup:anvil usa a frase e a chave do Anvil", () => {
    for (const chainId of [31337, 1337]) {
      expect(ehRedePublica(chainId)).toBe(false);
      for (const frase of FRASES_CONHECIDAS) expect(() => conferirContasNaoPublicas(frase, chaveDa(frase, 19), ehRedePublica(chainId))).not.toThrow();
    }
    expect(ehRedePublica(11155111)).toBe(true);
  });

  it("em rede pública recusa a frase do Anvil e a dos vetores do BIP39, mesmo com espaços diferentes", () => {
    for (const frase of [FRASE_ANVIL, `  ${FRASE_ANVIL.replaceAll(" ", "   ")} `, FRASE_VETOR]) {
      expect(() => conferirContasNaoPublicas(frase, CHAVE_PRIVADA, true)).toThrow(/SETUP_MNEMONIC.*pública.*Nada foi enviado/s);
    }
  });

  it("em rede pública recusa como DEPLOYER_PRIVATE_KEY qualquer das contas que o Anvil cria", () => {
    for (const chave of [CHAVE_ANVIL_0, CHAVE_ANVIL_1, CHAVE_ANVIL_0.toUpperCase().replace("0X", "0x")]) {
      expect(() => conferirContasNaoPublicas(FRASE_PRIVADA, chave as `0x${string}`, true)).toThrow(/DEPLOYER_PRIVATE_KEY.*pública.*Nada foi enviado/s);
    }
  });

  it("a mensagem não mostra a frase nem a chave", () => {
    for (const [frase, chave] of [[FRASE_ANVIL, CHAVE_PRIVADA], [FRASE_PRIVADA, CHAVE_ANVIL_0]] as const) {
      try {
        conferirContasNaoPublicas(frase, chave, true);
        expect.unreachable();
      } catch (e) {
        const texto = String((e as Error).message);
        expect(texto).not.toContain("junk");
        expect(texto).not.toContain(CHAVE_ANVIL_0.slice(2, 12));
      }
    }
  });

  it("aceita frase e chave que não são públicas em rede pública, e tudo na rede local", () => {
    expect(() => conferirContasNaoPublicas(FRASE_PRIVADA, CHAVE_PRIVADA, true)).not.toThrow();
    expect(() => conferirContasNaoPublicas(FRASE_ANVIL, CHAVE_ANVIL_0, false)).not.toThrow();
  });
});

describe("o comando do setup recusa a frase do Anvil na Sepolia antes de tocar a rede", () => {
  it("SETUP_MNEMONIC do Anvil com --confirmo-rede 11155111: sai com erro, sem RPC, sem mostrar a frase", () => {
    const pasta = fileURLToPath(new URL("../", import.meta.url));
    // A URL não responde: se o setup tentasse a rede, o erro seria outro. A carteira de publicação é fictícia.
    const ambiente = {
      PATH: process.env["PATH"] ?? "",
      HOME: process.env["HOME"] ?? "",
      CHAIN_ID: "11155111",
      DEPLOYER_PRIVATE_KEY: `0x${"11".repeat(32)}`,
      SETUP_MNEMONIC: "test test test test test test test test test test test junk",
      SETUP_SEGREDO_SEMENTE: gerarSemente(),
      SETUP_RPC_URL: "http://127.0.0.1:9/",
      SETUP_RPC_URL_RESERVA: "http://127.0.0.2:9/",
    };
    // A pasta de saída da Sepolia não pode ganhar nada (nem trava): a recusa vem antes de tudo.
    const pastaDaRede = join(pasta, "saida", "11155111");
    const antes = existsSync(pastaDaRede) ? readdirSync(pastaDaRede).sort() : null;
    const r = spawnSync(process.execPath, ["--import", "tsx", "setup.ts", "--confirmo-rede", "11155111"], {
      cwd: pasta, env: ambiente, encoding: "utf8", timeout: 60_000,
    });
    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toMatch(/SETUP_MNEMONIC é uma frase pública.*Nada foi enviado/s);
    expect(r.stderr + r.stdout).not.toContain("junk");
    expect(r.stderr).not.toMatch(/fetch failed|ECONNREFUSED|chainId/);
    expect(existsSync(pastaDaRede) ? readdirSync(pastaDaRede).sort() : null).toEqual(antes);
  }, 60_000);
});
