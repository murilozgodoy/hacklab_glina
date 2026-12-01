// publicar-dados (scripts/publicar-dados.ts): copia as saídas do setup para web/public/, conferindo
// o formato antes. Tudo em pastas temporárias: nunca toca o web/public/ de verdade.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { ARQUIVOS, publicarDados } from "../publicar-dados";

const SEPOLIA = 11155111;
const end = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;
const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;

function saidasDoSetup(chainId: number, explorador = "https://sepolia.etherscan.io") {
  const rotulos = ["aportes", "bloqueio", "sem-movimentacao", "zerada", "atencao", "acima-de-1-milhao"];
  return {
    "exemplos.json": {
      aviso: "DADOS FICTÍCIOS, só rede de teste. Nada aqui é investimento real. Os segredos abaixo são de demonstração e vão embutidos no site.",
      chainId,
      bloco: 120,
      exemplos: rotulos.map((rotulo, i) => ({
        rotulo,
        carteira: end(100 + i),
        segredo: rotulo === "sem-movimentacao" ? null : hash(500 + i),
        saldo: rotulo === "zerada" || rotulo === "sem-movimentacao" ? "0" : "1500000000",
        rotulosComprovante: rotulo === "aportes" ? ["passa-60-mil"] : [],
      })),
    },
    "enderecos.json": { rede: { chainId, nome: "Sepolia", explorador }, contratos: { cotaToken: end(1), cadeados: end(2), valorCota: end(3) }, blocoInicial: 7 },
    "tentativas-recusadas.json": tentativas(),
    // Não é copiado: diz de que rede e de que contratos são as tentativas recusadas (a lista não diz).
    "setup.json": { aviso: "DADOS FICTÍCIOS", chainId, contratos: { cotaToken: end(1), cadeados: end(2), valorCota: end(3) }, blocoInicial: 7, tentativasRecusadas: tentativas() },
  } as Record<string, unknown>;
}
function tentativas() {
  return [
    { txHash: hash(9), bloco: 30, timestamp: 1796126400, de: end(104), para: end(100), quantidade: "10000000", carteira: end(104), motivo: "CARTEIRA_BLOQUEADA", fonte: "script de setup" },
    { txHash: hash(10), bloco: 31, timestamp: 1796126412, de: null, para: end(104), quantidade: "100000000", carteira: end(104), motivo: "CARTEIRA_BLOQUEADA", fonte: "script de setup" },
  ];
}

describe("publicar-dados: as saídas do setup vão para web/public/", () => {
  const pastas: string[] = [];
  afterEach(() => {
    for (const p of pastas.splice(0)) rmSync(p, { recursive: true, force: true });
  });
  /** origem (scripts/saida/<rede>) e destino (web/public, com cache.json e fotos/ do indexador e do snapshot). */
  function preparar(conteudo: Record<string, unknown>) {
    const base = mkdtempSync(join(tmpdir(), "publicar-dados-"));
    pastas.push(base);
    const origem = join(base, "saida");
    const destino = join(base, "public");
    mkdirSync(origem);
    mkdirSync(join(destino, "fotos"), { recursive: true });
    writeFileSync(join(destino, "cache.json"), '{"do":"indexador"}\n');
    writeFileSync(join(destino, "fotos", "1.json"), '{"do":"snapshot"}\n');
    writeFileSync(join(destino, "exemplos.json"), '{"semDados":true,"exemplos":[]}\n');
    for (const [nome, json] of Object.entries(conteudo)) writeFileSync(join(origem, nome), JSON.stringify(json, null, 2));
    return { origem, destino };
  }
  const intocados = (destino: string) => {
    expect(readFileSync(join(destino, "cache.json"), "utf8")).toBe('{"do":"indexador"}\n');
    expect(readdirSync(join(destino, "fotos"))).toEqual(["1.json"]);
    expect(readFileSync(join(destino, "fotos", "1.json"), "utf8")).toBe('{"do":"snapshot"}\n');
  };

  it("copia os três arquivos que o site e o indexador leem, diz o que copiou, e não toca cache.json nem fotos/", () => {
    const dados = saidasDoSetup(SEPOLIA);
    const { origem, destino } = preparar(dados);
    const linhas: string[] = [];
    const gravados = publicarDados({ chainId: SEPOLIA, origem, destino, log: (m) => linhas.push(m) });
    expect(gravados).toEqual(ARQUIVOS.map((n) => join(destino, n)));
    expect(existsSync(join(destino, "setup.json"))).toBe(false);
    for (const nome of ARQUIVOS) {
      expect(JSON.parse(readFileSync(join(destino, nome), "utf8")), nome).toEqual(dados[nome]);
      expect(linhas.some((l) => l.includes(join(origem, nome)) && l.includes(join(destino, nome))), nome).toBe(true);
    }
    expect(readdirSync(destino).sort()).toEqual(["cache.json", "enderecos.json", "exemplos.json", "fotos", "tentativas-recusadas.json"]);
    intocados(destino);
  });

  it("recusa o Anvil (31337) sem --local; com --local aceita, e explorador vazio vale só aí", () => {
    const { origem, destino } = preparar(saidasDoSetup(31337, ""));
    expect(() => publicarDados({ chainId: 31337, origem, destino, log: () => {} })).toThrow(/31337.*--local.*Nada foi copiado/s);
    expect(JSON.parse(readFileSync(join(destino, "exemplos.json"), "utf8"))).toEqual({ semDados: true, exemplos: [] });
    publicarDados({ chainId: 31337, origem, destino, local: true, log: () => {} });
    expect(JSON.parse(readFileSync(join(destino, "exemplos.json"), "utf8")).chainId).toBe(31337);
    intocados(destino);
  });

  it("a rede local 1337 também precisa de --local", () => {
    const { origem, destino } = preparar(saidasDoSetup(1337, ""));
    expect(() => publicarDados({ chainId: 1337, origem, destino, log: () => {} })).toThrow(/1337.*--local.*Nada foi copiado/s);
    expect(readdirSync(destino).sort()).toEqual(["cache.json", "exemplos.json", "fotos"]);
    publicarDados({ chainId: 1337, origem, destino, local: true, log: () => {} });
    expect(JSON.parse(readFileSync(join(destino, "enderecos.json"), "utf8")).rede.chainId).toBe(1337);
  });

  it("recusa a rede principal e redes fora da lista", () => {
    const { origem, destino } = preparar(saidasDoSetup(1));
    expect(() => publicarDados({ chainId: 1, origem, destino, local: true, log: () => {} })).toThrow(/rede principal/);
    expect(() => publicarDados({ chainId: 10, origem, destino, local: true, log: () => {} })).toThrow(/não está na lista/);
  });

  it("um arquivo fora do formato (ou de outra rede, ou faltando) não deixa copiar nenhum", () => {
    const casos: [string, (d: Record<string, any>) => void, RegExp][] = [
      ["exemplos de outra rede", (d) => (d["exemplos.json"].chainId = 84532), /exemplos.json: é da rede 84532/],
      ["sem o aviso FICTÍCIO", (d) => (d["exemplos.json"].aviso = "dados"), /aviso de dados FICTÍCIOS/],
      ["segredo malformado", (d) => (d["exemplos.json"].exemplos[0].segredo = "0x12"), /segredo inválido no exemplo aportes/],
      ["saldo com vírgula", (d) => (d["exemplos.json"].exemplos[0].saldo = "1,5"), /saldo inválido/],
      ["falta um rótulo da tela", (d) => d["exemplos.json"].exemplos.pop(), /faltam os exemplos acima-de-1-milhao/],
      ["rótulo repetido", (d) => (d["exemplos.json"].exemplos[1].rotulo = "aportes"), /rótulo inválido ou repetido/],
      ["explorador http", (d) => (d["enderecos.json"].rede.explorador = "http://sepolia.etherscan.io"), /explorador inválido/],
      ["explorador vazio fora do Anvil", (d) => (d["enderecos.json"].rede.explorador = ""), /explorador inválido/],
      ["contrato malformado", (d) => (d["enderecos.json"].contratos.cadeados = "0x1"), /endereço inválido do contrato cadeados/],
      ["endereços de outra rede", (d) => (d["enderecos.json"].rede.chainId = 1), /enderecos.json: é da rede 1/],
      ["tentativa sem hash", (d) => delete d["tentativas-recusadas.json"][0].txHash, /tentativa fora do formato/],
      ["tentativas não é lista", (d) => (d["tentativas-recusadas.json"] = {}), /não é uma lista/],
      ["falta um arquivo", (d) => delete d["tentativas-recusadas.json"], /falta .*tentativas-recusadas.json/],
      ["exemplos de antes dos contratos", (d) => (d["exemplos.json"].bloco = 6), /exemplos.json: a conferência é do bloco 6, antes do bloco inicial 7 dos contratos/],
      ["falta o setup.json", (d) => delete d["setup.json"], /falta .*setup.json.*de que rede são as tentativas/s],
      ["setup.json de outra rede", (d) => (d["setup.json"].chainId = 84532), /setup.json: é da rede 84532/],
      ["setup.json de outros contratos", (d) => (d["setup.json"].contratos.cotaToken = end(9)), /setup.json: os contratos não são os do enderecos.json/],
      ["tentativas de outra execução", (d) => d["tentativas-recusadas.json"].pop(), /tentativas-recusadas.json não é a lista do setup.json/],
      ["tentativa de antes dos contratos", (d) => {
        d["tentativas-recusadas.json"][0].bloco = 3;
        d["setup.json"].tentativasRecusadas[0].bloco = 3;
      }, /tentativa do bloco 3, antes do bloco inicial 7/],
    ];
    for (const [nome, estragar, erro] of casos) {
      const dados = structuredClone(saidasDoSetup(SEPOLIA)) as Record<string, any>;
      estragar(dados);
      const { origem, destino } = preparar(dados);
      expect(() => publicarDados({ chainId: SEPOLIA, origem, destino, log: () => {} }), nome).toThrow(erro);
      expect(readdirSync(destino).sort(), nome).toEqual(["cache.json", "exemplos.json", "fotos"]);
      expect(JSON.parse(readFileSync(join(destino, "exemplos.json"), "utf8")), nome).toEqual({ semDados: true, exemplos: [] });
      intocados(destino);
    }
    const { origem, destino } = preparar({});
    writeFileSync(join(origem, "exemplos.json"), "{ quebrado");
    writeFileSync(join(origem, "enderecos.json"), "{}");
    writeFileSync(join(origem, "tentativas-recusadas.json"), "[]");
    expect(() => publicarDados({ chainId: SEPOLIA, origem, destino, log: () => {} })).toThrow(/não é um JSON válido/);
    expect(existsSync(join(destino, "enderecos.json"))).toBe(false);
  });

  it("na linha de comando: sem --rede, com rede 1 ou com 31337 sem --local, para com código 1", () => {
    const pasta = fileURLToPath(new URL("../", import.meta.url));
    const rodar = (...args: string[]) =>
      spawnSync(process.execPath, ["--import", "tsx", "publicar-dados.ts", ...args], { cwd: pasta, env: { PATH: process.env["PATH"] ?? "" }, encoding: "utf8", timeout: 60_000 });
    for (const [args, erro] of [[[], /informe a rede/], [["--rede", "1"], /rede principal/], [["--rede", "31337"], /--local/], [["--xyz"], /argumento desconhecido/]] as const) {
      const r = rodar(...args);
      expect(r.status, r.stderr).toBe(1);
      expect(r.stderr).toMatch(erro);
    }
  }, 60_000);
});
