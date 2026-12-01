// Indexador: lê a rede com o nucleo/ e grava web/public/cache.json (seções 5.2 e 6.2, ADR 0026).
// Dono: C (Murilo). A lógica toda está em nucleo/src/indexar.ts; aqui só entram as variáveis
// de ambiente, a escolha do RPC e a gravação do arquivo.
//
// Uso: npm run indexador -w scripts        (lê o .env da raiz; ver .env.example)
// Variáveis: CHAIN_ID, SEPOLIA_RPC_URL, SEPOLIA_RPC_URL_RESERVA, EXPLORADOR_URL,
//   COTA_TOKEN_ADDRESS, CADEADOS_ADDRESS, VALOR_COTA_ADDRESS, BLOCO_INICIAL.
// Opcionais: REDE_NOME (padrão "Sepolia"); CONFIRMACOES (número; sem ela, lê só até o bloco
//   finalizado; no Anvil use 0); CACHE_SAIDA (outro caminho para o arquivo).
//
// Se o arquivo já existe para a mesma rede e os mesmos contratos, a leitura continua de onde
// parou e nada é duplicado. Se a leitura falhar, o arquivo antigo fica como estava.
// Ainda não lê cadeados nem valores: entram quando os contratos Cadeados e ValorCota chegarem.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient, http } from "viem";
import { ErroDeLeitura, indexar, type Cache, type Endereco } from "@hacklab/nucleo";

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

async function principal(): Promise<void> {
  const rede = { chainId: inteiro("CHAIN_ID"), nome: process.env["REDE_NOME"]?.trim() || "Sepolia", explorador: variavel("EXPLORADOR_URL") };
  const contratos = {
    cotaToken: endereco("COTA_TOKEN_ADDRESS"),
    cadeados: endereco("CADEADOS_ADDRESS"),
    valorCota: endereco("VALOR_COTA_ADDRESS"),
  };
  const blocoInicial = inteiro("BLOCO_INICIAL");
  const urls = [variavel("SEPOLIA_RPC_URL"), process.env["SEPOLIA_RPC_URL_RESERVA"]?.trim()].filter((u): u is string => !!u);
  const confirmacoes = process.env["CONFIRMACOES"]?.trim() ? inteiro("CONFIRMACOES") : ("finalizado" as const);
  const saida = process.env["CACHE_SAIDA"]?.trim() || fileURLToPath(new URL("../web/public/cache.json", import.meta.url));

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
        ...(anterior ? { anterior, valores: anterior.valores, tentativasRecusadas: anterior.tentativasRecusadas } : {}),
        opcoesLeitura: { confirmacoes },
      });
      writeFileSync(saida, JSON.stringify(cache, null, 2) + "\n");
      const divergentes = Object.values(cache.carteiras).filter((c) => !c.consistente).length;
      console.log(`indexador: blocos ${cache.blocoInicial} a ${cache.blocoFinal}, ${cache.eventos.length} eventos, ${Object.keys(cache.carteiras).length} carteiras`);
      console.log(`indexador: ${divergentes} carteiras com saldo divergente, ${cache.anomalias.length} anomalias`);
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
