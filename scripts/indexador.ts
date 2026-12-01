// Indexador: lê a rede com o nucleo/ e grava web/public/cache.json (seções 5.2 e 6.2, ADR 0026).
// Dono: C (Murilo). A lógica toda está em nucleo/src/indexar.ts; aqui só entram as variáveis
// de ambiente, a escolha do RPC e a gravação do arquivo.
//
// Uso: npm run indexador -w scripts        (lê o .env da raiz; ver .env.example)
// O RPC vem sempre do .env: SEPOLIA_RPC_URL e SEPOLIA_RPC_URL_RESERVA.
// Rede, contratos e bloco inicial vêm de UM destes dois lugares:
//   1. do .env: CHAIN_ID, EXPLORADOR_URL, COTA_TOKEN_ADDRESS, CADEADOS_ADDRESS,
//      VALOR_COTA_ADDRESS, BLOCO_INICIAL (e REDE_NOME, padrão "Sepolia"); ou,
//   2. se COTA_TOKEN_ADDRESS não estiver no .env, do arquivo web/public/enderecos.json, que o
//      script de setup grava:
//      { "rede": { "chainId", "nome", "explorador" },
//        "contratos": { "cotaToken", "cadeados", "valorCota" }, "blocoInicial" }
// Tentativas recusadas: lidas de web/public/tentativas-recusadas.json (lista no formato da
//   seção 6.2, gravada pelo setup), somadas às do cache anterior, sem repetir transação.
// Carteiras cadastradas: lidas de web/public/cadastradas.json, se existir (o setup grava a lista
//   das carteiras da estrutura). Sem ela, vale só a regra "já recebeu emissão direta", que acusa
//   "destino sem cadastro" numa transferência entre duas carteiras da estrutura.
// Opcionais: TAMANHO_FAIXA (blocos por consulta; padrão 2000. Com o thirdweb, que aceita 1.000 e
//   limita as chamadas seguidas, use 1000 para não gastar chamada com faixa recusada);
//   CONFIRMACOES (número; sem ela, lê só até o bloco finalizado; no Anvil use 0);
//   CACHE_SAIDA, ENDERECOS_ARQUIVO, TENTATIVAS_ARQUIVO e CADASTRADAS_ARQUIVO (outros caminhos).
//
// Se o arquivo já existe para a mesma rede e os mesmos contratos, a leitura continua de onde
// parou e nada é duplicado. Se a leitura falhar, o arquivo antigo fica como estava.
// Cadeados e valores são lidos dos contratos a cada rodada, no mesmo bloco dos saldos.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient, http } from "viem";
import { ErroDeLeitura, indexar, type Cache, type Endereco, type TentativaRecusada } from "@hacklab/nucleo";

function variavel(nome: string): string {
  const valor = process.env[nome]?.trim();
  if (!valor) throw new Error(`falta a variável ${nome} no .env (ver .env.example)`);
  return valor;
}
function endereco(nome: string): Endereco {
  const valor = variavel(nome);
  if (!/^0x[0-9a-fA-F]{40}$/.test(valor)) throw new Error(`${nome} não é um endereço: ${valor}`);
  return valor.toLowerCase() as Endereco;
}
function inteiro(nome: string): number {
  const valor = Number(variavel(nome));
  if (!Number.isSafeInteger(valor) || valor < 0) throw new Error(`${nome} precisa ser um inteiro: ${process.env[nome]}`);
  return valor;
}

const publico = (nome: string) => fileURLToPath(new URL(`../web/public/${nome}`, import.meta.url));

type Implantacao = Pick<Cache, "rede" | "contratos" | "blocoInicial">;

/** Rede, contratos e bloco inicial: do .env ou, sem COTA_TOKEN_ADDRESS no .env, do arquivo do setup. */
function lerImplantacao(): Implantacao {
  if (process.env["COTA_TOKEN_ADDRESS"]?.trim()) {
    return {
      rede: { chainId: inteiro("CHAIN_ID"), nome: process.env["REDE_NOME"]?.trim() || "Sepolia", explorador: variavel("EXPLORADOR_URL") },
      contratos: {
        cotaToken: endereco("COTA_TOKEN_ADDRESS"),
        cadeados: endereco("CADEADOS_ADDRESS"),
        valorCota: endereco("VALOR_COTA_ADDRESS"),
      },
      blocoInicial: inteiro("BLOCO_INICIAL"),
    };
  }
  const arquivo = process.env["ENDERECOS_ARQUIVO"]?.trim() || publico("enderecos.json");
  if (!existsSync(arquivo)) {
    throw new Error(`sem COTA_TOKEN_ADDRESS no .env e sem o arquivo ${arquivo}: não sei quais contratos ler`);
  }
  const lido = JSON.parse(readFileSync(arquivo, "utf8")) as Partial<Implantacao>;
  const hex = /^0x[0-9a-fA-F]{40}$/;
  const c = lido.contratos;
  if (
    !lido.rede || !Number.isSafeInteger(lido.rede.chainId) || typeof lido.rede.nome !== "string" || typeof lido.rede.explorador !== "string" ||
    !c || !hex.test(c.cotaToken ?? "") || !hex.test(c.cadeados ?? "") || !hex.test(c.valorCota ?? "") ||
    !Number.isSafeInteger(lido.blocoInicial) || (lido.blocoInicial as number) < 0
  ) {
    throw new Error(`o arquivo ${arquivo} não está no formato esperado (ver o cabeçalho de scripts/indexador.ts)`);
  }
  return {
    rede: lido.rede,
    contratos: {
      cotaToken: c.cotaToken.toLowerCase() as Endereco,
      cadeados: c.cadeados.toLowerCase() as Endereco,
      valorCota: c.valorCota.toLowerCase() as Endereco,
    },
    blocoInicial: lido.blocoInicial as number,
  };
}

/** Tentativas recusadas gravadas pelo setup, somadas às do cache anterior, uma por transação. */
function lerTentativas(anteriores: readonly TentativaRecusada[]): TentativaRecusada[] {
  const arquivo = process.env["TENTATIVAS_ARQUIVO"]?.trim() || publico("tentativas-recusadas.json");
  const doArquivo: unknown = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, "utf8")) : [];
  if (!Array.isArray(doArquivo)) throw new Error(`o arquivo ${arquivo} precisa ser uma lista (seção 6.2)`);
  const porTransacao = new Map<string, TentativaRecusada>();
  for (const t of [...anteriores, ...(doArquivo as TentativaRecusada[])]) {
    if (typeof t?.txHash !== "string" || typeof t.carteira !== "string") throw new Error(`tentativa malformada em ${arquivo}`);
    porTransacao.set(t.txHash.toLowerCase(), t);
  }
  return [...porTransacao.values()].sort((a, b) => (a.bloco ?? 0) - (b.bloco ?? 0) || (a.txHash < b.txHash ? -1 : 1));
}

/** Todo endereço que aparece no arquivo de cadastradas, em qualquer formato (lista, objeto, com rótulos). */
function lerCadastradas(): string[] {
  const arquivo = process.env["CADASTRADAS_ARQUIVO"]?.trim() || publico("cadastradas.json");
  if (!existsSync(arquivo)) return [];
  const achados = new Set<string>();
  const visitar = (no: unknown): void => {
    if (typeof no === "string") {
      if (/^0x[0-9a-fA-F]{40}$/.test(no)) achados.add(no.toLowerCase());
    } else if (Array.isArray(no)) no.forEach(visitar);
    else if (typeof no === "object" && no !== null) {
      for (const [chave, valor] of Object.entries(no)) {
        visitar(chave);
        visitar(valor);
      }
    }
  };
  visitar(JSON.parse(readFileSync(arquivo, "utf8")));
  return [...achados].sort();
}

async function principal(): Promise<void> {
  const { rede, contratos, blocoInicial } = lerImplantacao();
  const cadastradas = lerCadastradas();
  const urls = [variavel("SEPOLIA_RPC_URL"), process.env["SEPOLIA_RPC_URL_RESERVA"]?.trim()].filter((u): u is string => !!u);
  const confirmacoes = process.env["CONFIRMACOES"]?.trim() ? inteiro("CONFIRMACOES") : ("finalizado" as const);
  const saida = process.env["CACHE_SAIDA"]?.trim() || publico("cache.json");
  const tamanhoFaixa = process.env["TAMANHO_FAIXA"]?.trim() ? BigInt(Math.max(1, inteiro("TAMANHO_FAIXA"))) : undefined;

  // Cache anterior só vale se for da mesma rede e dos mesmos contratos.
  let anterior: Cache | undefined;
  if (existsSync(saida)) {
    const lido = JSON.parse(readFileSync(saida, "utf8")) as Cache;
    const mesmo =
      lido.rede?.chainId === rede.chainId &&
      lido.blocoInicial === blocoInicial &&
      JSON.stringify(lido.contratos) === JSON.stringify(contratos);
    if (mesmo) anterior = lido;
    else console.log("indexador: o cache existente é de outra rede ou de outros contratos; lendo do início");
  }

  const tentativasRecusadas = lerTentativas(anterior?.tentativasRecusadas ?? []);

  let ultimoErro: unknown;
  for (const [i, url] of urls.entries()) {
    try {
      // cacheTime 0: o viem guarda o número do bloco por 4 s, e o indexador pode rodar logo depois do setup.
      const cliente = createPublicClient({ transport: http(url, { timeout: 30_000 }), cacheTime: 0 });
      const cache = await indexar({
        cliente,
        rede,
        contratos,
        blocoInicial,
        geradoEm: new Date().toISOString().slice(0, 19) + "Z",
        ...(anterior ? { anterior } : {}),
        tentativasRecusadas,
        opcoesLeitura: { confirmacoes, ...(tamanhoFaixa === undefined ? {} : { tamanhoFaixa }) },
        opcoesAnomalias: { cadastradas },
      });
      writeFileSync(saida, JSON.stringify(cache, null, 2) + "\n");
      const divergentes = Object.values(cache.carteiras).filter((c) => !c.consistente).length;
      console.log(`indexador: blocos ${cache.blocoInicial} a ${cache.blocoFinal}, ${cache.eventos.length} eventos, ${Object.keys(cache.carteiras).length} carteiras`);
      console.log(`indexador: ${divergentes} carteiras com saldo divergente, ${cache.anomalias.length} anomalias, ${cache.tentativasRecusadas.length} tentativas recusadas`);
      console.log(`indexador: ${cadastradas.length} carteiras cadastradas informadas pelo setup`);
      console.log(`indexador: arquivo em ${saida}`);
      return;
    } catch (erro) {
      ultimoErro = erro;
      const codigo = erro instanceof ErroDeLeitura ? erro.codigo : "ERRO";
      console.error(`indexador: RPC ${i + 1} de ${urls.length} falhou (${codigo}): ${erro instanceof Error ? erro.message : String(erro)}`);
      // Rede errada ou endereço sem contrato é configuração: outro RPC da mesma rede não resolve o segundo caso.
      if (erro instanceof ErroDeLeitura && erro.codigo === "SEM_CONTRATO") break;
    }
  }
  throw ultimoErro;
}

principal().catch((erro: unknown) => {
  console.error(`indexador: NÃO gravou o cache. ${erro instanceof Error ? erro.message : String(erro)}`);
  process.exitCode = 1;
});
