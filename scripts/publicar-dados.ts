// Publica no site os dados que o setup gravou: copia de scripts/saida/<chainId>/ para web/public/
// os arquivos que o site e o indexador leem de lá. Dono: A (Gabriel). Seção 5.2.
//
//   exemplos.json               carteiras de exemplo, com o segredo de demonstração do cadeado.
//                               Lido pela /cota (rótulo e carteira, no build: import estático) e
//                               pelo /provar e /verificar (no navegador, /exemplos.json)
//   enderecos.json              rede, contratos e bloco inicial. Lido pelo indexador
//                               (scripts/indexador.ts), quando COTA_TOKEN_ADDRESS não está no .env
//   tentativas-recusadas.json   tentativas recusadas do setup (seção 6.2). Lido pelo indexador
//
// Nunca toca web/public/cache.json (do indexador) nem web/public/fotos/ (do snapshot).
// Confere o formato de cada arquivo ANTES de copiar qualquer um: com um errado, nada é copiado.
// Confere também que os três são da mesma execução do setup: o exemplos.json não é de antes dos
// contratos do enderecos.json, e a lista de tentativas é a do setup.json da mesma pasta (a lista
// sozinha não diz de que rede é).
// Recusa as redes locais (31337 do Anvil e 1337) sem --local: dado de teste não vai para o site por engano.
//
// Uso: npm run publicar-dados -w scripts -- --rede 11155111
//      npm run publicar-dados -w scripts -- --rede 31337 --local      (só para ver no computador)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gravarAtomico } from "./setup/arquivos";
import { CHAIN_ID_ANVIL, conferirRedePermitida } from "./setup/rede";

/** Redes locais: só com --local. */
const REDES_LOCAIS: ReadonlySet<number> = new Set([CHAIN_ID_ANVIL, 1337]);

export const ARQUIVOS = ["exemplos.json", "enderecos.json", "tentativas-recusadas.json"] as const;
export type Arquivo = (typeof ARQUIVOS)[number];

const ENDERECO = /^0x[0-9a-f]{40}$/;
const HASH = /^0x[0-9a-f]{64}$/;
const INTEIRO_TEXTO = /^(0|[1-9]\d*)$/;
const ROTULOS_DO_SITE = ["aportes", "bloqueio", "sem-movimentacao", "zerada", "atencao", "acima-de-1-milhao"];

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const inteiro = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;

function exigir(condicao: boolean, arquivo: Arquivo, oQue: string): void {
  if (!condicao) throw new Error(`${arquivo}: ${oQue}. Nada foi copiado.`);
}

/** Confere o formato de cada arquivo. Lança com o primeiro problema achado. */
export function conferirFormato(arquivo: Arquivo, json: unknown, chainId: number, local: boolean): void {
  if (arquivo === "exemplos.json") {
    exigir(objeto(json), arquivo, "não é um objeto");
    const j = json as Record<string, unknown>;
    exigir(j["chainId"] === chainId, arquivo, `é da rede ${String(j["chainId"])}, e o pedido é da rede ${chainId}`);
    exigir(typeof j["aviso"] === "string" && /FICTÍCIO/.test(j["aviso"]), arquivo, "falta o aviso de dados FICTÍCIOS");
    exigir(inteiro(j["bloco"]), arquivo, "falta o bloco da conferência");
    exigir(Array.isArray(j["exemplos"]) && j["exemplos"].length > 0, arquivo, "não tem carteiras de exemplo");
    const rotulos = new Set<string>();
    for (const e of j["exemplos"] as unknown[]) {
      exigir(objeto(e), arquivo, "um exemplo não é um objeto");
      const x = e as Record<string, unknown>;
      exigir(typeof x["rotulo"] === "string" && !rotulos.has(x["rotulo"]), arquivo, `rótulo inválido ou repetido: ${String(x["rotulo"])}`);
      rotulos.add(x["rotulo"] as string);
      exigir(typeof x["carteira"] === "string" && ENDERECO.test(x["carteira"]), arquivo, `carteira inválida no exemplo ${String(x["rotulo"])}`);
      exigir(x["segredo"] === null || (typeof x["segredo"] === "string" && HASH.test(x["segredo"])), arquivo, `segredo inválido no exemplo ${String(x["rotulo"])}`);
      exigir(typeof x["saldo"] === "string" && INTEIRO_TEXTO.test(x["saldo"]), arquivo, `saldo inválido no exemplo ${String(x["rotulo"])}`);
      exigir(Array.isArray(x["rotulosComprovante"]) && x["rotulosComprovante"].every((r) => typeof r === "string"), arquivo, `rotulosComprovante inválido no exemplo ${String(x["rotulo"])}`);
    }
    const faltam = ROTULOS_DO_SITE.filter((r) => !rotulos.has(r));
    exigir(faltam.length === 0, arquivo, `faltam os exemplos ${faltam.join(", ")}`);
    return;
  }
  if (arquivo === "enderecos.json") {
    exigir(objeto(json) && objeto(json["rede"]) && objeto(json["contratos"]), arquivo, "falta rede ou contratos");
    const j = json as { rede: Record<string, unknown>; contratos: Record<string, unknown>; blocoInicial: unknown };
    exigir(j.rede["chainId"] === chainId, arquivo, `é da rede ${String(j.rede["chainId"])}, e o pedido é da rede ${chainId}`);
    exigir(typeof j.rede["nome"] === "string" && j.rede["nome"] !== "", arquivo, "falta o nome da rede");
    const explorador = j.rede["explorador"];
    // A /cota faz link para o explorador em toda frase: fora da rede local, só https.
    exigir(typeof explorador === "string" && (local ? explorador === "" || /^https:\/\/[^\s"'<>]+$/.test(explorador) : /^https:\/\/[^\s"'<>]+$/.test(explorador)), arquivo, `explorador inválido (precisa ser https): ${String(explorador)}`);
    for (const nome of ["cotaToken", "cadeados", "valorCota"]) {
      exigir(typeof j.contratos[nome] === "string" && ENDERECO.test(j.contratos[nome] as string), arquivo, `endereço inválido do contrato ${nome}`);
    }
    exigir(inteiro(j.blocoInicial), arquivo, "bloco inicial inválido");
    return;
  }
  exigir(Array.isArray(json), arquivo, "não é uma lista");
  for (const t of json as unknown[]) {
    exigir(objeto(t), arquivo, "uma tentativa não é um objeto");
    const x = t as Record<string, unknown>;
    const ou = (v: unknown) => v === null || (typeof v === "string" && ENDERECO.test(v));
    exigir(
      typeof x["txHash"] === "string" && HASH.test(x["txHash"]) && inteiro(x["bloco"]) && inteiro(x["timestamp"]) && ou(x["de"]) && ou(x["para"]) &&
        typeof x["quantidade"] === "string" && INTEIRO_TEXTO.test(x["quantidade"]) && typeof x["carteira"] === "string" && ENDERECO.test(x["carteira"]) &&
        typeof x["motivo"] === "string" && typeof x["fonte"] === "string",
      arquivo,
      `tentativa fora do formato da seção 6.2: ${JSON.stringify(t).slice(0, 120)}`,
    );
  }
}

/**
 * Os três arquivos são da mesma execução do setup, nesta rede. O exemplos.json não pode ser de antes
 * dos contratos (sobra de uma publicação anterior). A lista de tentativas não diz de que rede é: ela
 * precisa ser exatamente a do setup.json da mesma pasta, que diz a rede e os contratos.
 */
function conferirMesmaExecucao(
  origem: string,
  chainId: number,
  d: { exemplos: { bloco: number }; enderecos: { contratos: Record<string, string>; blocoInicial: number }; tentativas: { bloco: number }[] },
): void {
  if (d.exemplos.bloco < d.enderecos.blocoInicial) {
    throw new Error(
      `exemplos.json: a conferência é do bloco ${d.exemplos.bloco}, antes do bloco inicial ${d.enderecos.blocoInicial} dos contratos do enderecos.json. ` +
        "Os segredos de demonstração são de outra publicação dos contratos. Nada foi copiado.",
    );
  }
  const caminho = join(origem, "setup.json");
  if (!existsSync(caminho)) {
    throw new Error(`falta ${caminho}, que diz de que rede são as tentativas recusadas (a lista sozinha não diz). Rode o setup nesta rede. Nada foi copiado.`);
  }
  let setup: unknown;
  try {
    setup = JSON.parse(readFileSync(caminho, "utf8"));
  } catch {
    throw new Error("setup.json: não é um JSON válido. Nada foi copiado.");
  }
  if (!objeto(setup)) throw new Error("setup.json: não é um objeto. Nada foi copiado.");
  if (setup["chainId"] !== chainId) throw new Error(`setup.json: é da rede ${String(setup["chainId"])}, e o pedido é da rede ${chainId}. Nada foi copiado.`);
  const contratos = setup["contratos"];
  if (!objeto(contratos) || ["cotaToken", "cadeados", "valorCota"].some((n) => contratos[n] !== d.enderecos.contratos[n])) {
    throw new Error("setup.json: os contratos não são os do enderecos.json (arquivos de execuções diferentes). Nada foi copiado.");
  }
  if (JSON.stringify(setup["tentativasRecusadas"]) !== JSON.stringify(d.tentativas)) {
    throw new Error("tentativas-recusadas.json não é a lista do setup.json da mesma pasta (arquivos de execuções diferentes). Nada foi copiado.");
  }
  const antiga = d.tentativas.find((t) => t.bloco < d.enderecos.blocoInicial);
  if (antiga !== undefined) {
    throw new Error(`tentativas-recusadas.json: tentativa do bloco ${antiga.bloco}, antes do bloco inicial ${d.enderecos.blocoInicial} dos contratos. Nada foi copiado.`);
  }
}

export type OpcoesDaPublicacao = {
  chainId: number;
  /** scripts/saida/<chainId> */
  origem: string;
  /** web/public */
  destino: string;
  /** Aceita as redes locais (31337 do Anvil e 1337). */
  local?: boolean;
  log?: (m: string) => void;
};

/** Confere os três arquivos e só então copia. Devolve os caminhos gravados. */
export function publicarDados(o: OpcoesDaPublicacao): string[] {
  const log = o.log ?? ((m: string) => console.log(m));
  conferirRedePermitida(o.chainId);
  if (REDES_LOCAIS.has(o.chainId) && o.local !== true) {
    throw new Error(`a rede ${o.chainId} é uma rede local de teste: dado dela não vai para web/public/ sem --local. Nada foi copiado.`);
  }
  const lidos = new Map<Arquivo, { texto: string; json: unknown }>();
  for (const nome of ARQUIVOS) {
    const caminho = join(o.origem, nome);
    if (!existsSync(caminho)) {
      throw new Error(`falta ${caminho}. Rode o setup até o fim nesta rede (o exemplos.json só sai depois da conferência). Nada foi copiado.`);
    }
    const texto = readFileSync(caminho, "utf8");
    let json: unknown;
    try {
      json = JSON.parse(texto);
    } catch {
      throw new Error(`${nome}: não é um JSON válido. Nada foi copiado.`);
    }
    conferirFormato(nome, json, o.chainId, o.local === true);
    lidos.set(nome, { texto: texto.endsWith("\n") ? texto : `${texto}\n`, json });
  }
  conferirMesmaExecucao(o.origem, o.chainId, {
    exemplos: lidos.get("exemplos.json")!.json as { bloco: number },
    enderecos: lidos.get("enderecos.json")!.json as { contratos: Record<string, string>; blocoInicial: number },
    tentativas: lidos.get("tentativas-recusadas.json")!.json as { bloco: number }[],
  });
  const gravados: string[] = [];
  for (const [nome, { texto }] of lidos) {
    const caminho = join(o.destino, nome);
    gravarAtomico(caminho, texto);
    gravados.push(caminho);
    log(`publicar-dados: ${join(o.origem, nome)} -> ${caminho}`);
  }
  log("publicar-dados: web/public/cache.json e web/public/fotos/ não foram tocados (são do indexador e do snapshot).");
  log("publicar-dados: a /cota lê o exemplos.json no build; publique o site de novo para ela ver as carteiras.");
  return gravados;
}

function principal(): void {
  const args = process.argv.slice(2);
  let rede: string | undefined;
  let local = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--rede") rede = args[++i];
    else if (args[i] === "--local") local = true;
    else throw new Error(`argumento desconhecido: ${args[i]}. Use --rede <chainId> e, só para as redes locais (31337 e 1337), --local`);
  }
  if (rede === undefined || !/^\d+$/.test(rede)) throw new Error("informe a rede: --rede <chainId> (ex.: --rede 11155111)");
  const chainId = Number(rede);
  publicarDados({
    chainId,
    origem: fileURLToPath(new URL(`./saida/${chainId}`, import.meta.url)),
    destino: fileURLToPath(new URL("../web/public", import.meta.url)),
    local,
  });
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    principal();
  } catch (erro) {
    console.error(`publicar-dados: PAROU. ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exitCode = 1;
  }
}
