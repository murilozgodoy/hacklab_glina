// Auditoria da foto do dia: qualquer pessoa recalcula a raiz com os dados públicos e compara
// com a raiz que está no contrato (seção 5.2 e seção 8, item 8). Dono: C (Murilo).
// A lógica está em nucleo/src/snapshot.ts (auditarFoto); aqui só entram os arquivos e a rede.
//
// Uso: npm run auditar-raiz -w scripts -- <snapshotId>
// Lê web/public/fotos/<snapshotId>.json e a raiz no contrato Cadeados (variáveis do .env:
// CHAIN_ID, SEPOLIA_RPC_URL, SEPOLIA_RPC_URL_RESERVA, CADEADOS_ADDRESS, VALOR_COTA_ADDRESS).
// Confere:
//   1. a raiz recalculada a partir das linhas da foto é a que está no contrato;
//   2. o número da foto, o bloco, a quantidade de linhas e a data do arquivo são os do contrato
//      (a data certa é o dia em Brasília do bloco da foto). A raiz só cobre as linhas;
//   3. com o cache do indexador NO MESMO BLOCO da foto: a foto refeita a partir dos saldos e dos
//      cadeados tem as mesmas linhas. O snapshot guarda esse cache ao lado da foto
//      (<snapshotId>.cache.json), e a auditoria o usa sozinha se ele existir.
// Opcionais:
//   FOTOS_PASTA      outra pasta das fotos (a mesma variável do snapshot)
//   FOTO_ARQUIVO     outro caminho para a foto
//   CACHE_ARQUIVO    outro cache.json, no mesmo bloco da foto
//   FONTES_ARQUIVO   lê a raiz de um arquivo no formato de web/public/dev/fontes.json, no
//                    lugar da rede (dados de desenvolvimento, enquanto não há contrato publicado).
//                    Aí o item 2 fica só no número da foto: não há bloco nem data para comparar.
// Sai com código 0 se a foto foi aprovada e 1 se foi reprovada ou não pôde ser conferida.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient } from "viem";
import { transporteDosComandos } from "./rpc";
import {
  auditarFoto,
  diaEmBrasilia,
  criarFontesDaRede,
  criarLeitoresPublicos,
  fontesDeDados,
  type Cache,
  type Endereco,
  type Fontes,
} from "@hacklab/nucleo";

function variavel(nome: string): string {
  const valor = process.env[nome]?.trim();
  if (!valor) throw new Error(`falta a variável ${nome} no .env (ver .env.example)`);
  return valor;
}

async function principal(): Promise<boolean> {
  const snapshotId = Number(process.argv[2]);
  if (!Number.isSafeInteger(snapshotId) || snapshotId < 1) {
    throw new Error("informe o número da foto: npm run auditar-raiz -w scripts -- 1");
  }
  const pasta = process.env["FOTOS_PASTA"]?.trim() || fileURLToPath(new URL("../web/public/fotos", import.meta.url));
  const arquivoDaFoto = process.env["FOTO_ARQUIVO"]?.trim() || `${pasta}/${snapshotId}.json`;
  if (!existsSync(arquivoDaFoto)) throw new Error(`não achei a foto em ${arquivoDaFoto}`);
  const foto: unknown = JSON.parse(readFileSync(arquivoDaFoto, "utf8"));

  // Cache do mesmo bloco da foto: o que foi informado ou, sem isso, a cópia que o snapshot guarda ao lado da foto.
  const copiaDoSnapshot = `${pasta}/${snapshotId}.cache.json`;
  const arquivoDoCache = process.env["CACHE_ARQUIVO"]?.trim() || (existsSync(copiaDoSnapshot) ? copiaDoSnapshot : undefined);
  const cache = arquivoDoCache ? (JSON.parse(readFileSync(arquivoDoCache, "utf8")) as Cache) : undefined;

  let raizPublicada: bigint | null;
  let publicada: { bloco: number; nFolhas: number } | undefined;
  let dataISO: string | undefined;
  let origem: string;
  const arquivoDeFontes = process.env["FONTES_ARQUIVO"]?.trim();
  if (arquivoDeFontes) {
    const fontes: Fontes = fontesDeDados(JSON.parse(readFileSync(arquivoDeFontes, "utf8")));
    raizPublicada = await fontes.raizPublicada(snapshotId);
    origem = `arquivo ${arquivoDeFontes} (NÃO é a rede)`;
  } else {
    const chainId = Number(variavel("CHAIN_ID"));
    const cadeados = variavel("CADEADOS_ADDRESS").toLowerCase() as Endereco;
    // Um cache de outra rede ou de outro contrato refaria uma foto que não é esta.
    if (cache && (cache.rede?.chainId !== chainId || cache.contratos?.cadeados?.toLowerCase() !== cadeados)) {
      throw new Error(`o cache ${arquivoDoCache} é de outra rede ou de outro contrato Cadeados`);
    }
    const aprovacaoDoAmbiente = process.env["APROVACAO_ADDRESS"]?.trim().toLowerCase();
    if (cache && aprovacaoDoAmbiente && cache.contratos?.aprovacao?.toLowerCase() !== aprovacaoDoAmbiente) {
      throw new Error(`o .env tem APROVACAO_ADDRESS e o cache ${arquivoDoCache} não leu esse contrato (ADR 0028)`);
    }
    const urls = [variavel("SEPOLIA_RPC_URL"), process.env["SEPOLIA_RPC_URL_RESERVA"]?.trim()].filter((u): u is string => !!u);
    const fontes = criarFontesDaRede({
      leitores: criarLeitoresPublicos(urls, chainId),
      enderecos: { cadeados, valorCota: variavel("VALOR_COTA_ADDRESS") as Endereco },
    });
    origem = `contrato Cadeados ${cadeados}`;
    // Falha de consulta lança erro aqui: "não foi possível consultar" nunca vira "raiz não publicada".
    const completa = await fontes.raizCompleta(snapshotId);
    raizPublicada = completa?.raiz ?? null;
    if (completa) {
      publicada = { bloco: completa.bloco, nFolhas: completa.nFolhas };
      // A data certa da foto é o dia em Brasília do bloco que o contrato guarda.
      let hora: bigint | undefined;
      let ultimoErro: unknown;
      for (const url of urls) {
        try {
          const cliente = createPublicClient({ transport: transporteDosComandos(url) });
          if ((await cliente.getChainId()) !== chainId) throw new Error(`o RPC não está na rede ${chainId}`);
          hora = (await cliente.getBlock({ blockNumber: BigInt(completa.bloco) })).timestamp;
          break;
        } catch (erro) {
          ultimoErro = erro;
        }
      }
      if (hora === undefined) throw new Error(`não foi possível ler a hora do bloco ${completa.bloco}: ${ultimoErro instanceof Error ? ultimoErro.message.split("\n")[0] : String(ultimoErro)}`);
      dataISO = diaEmBrasilia(Number(hora));
    }
  }

  const a = await auditarFoto({
    foto,
    raizPublicada,
    ...(cache ? { cache } : {}),
    ...(publicada ? { publicada } : {}),
    esperado: { snapshotId, ...(dataISO ? { dataISO } : {}) },
  });

  console.log(`auditar-raiz: foto ${a.snapshotId}, bloco ${a.bloco}, ${a.folhas} cadeados (${arquivoDaFoto})`);
  console.log(`  raiz recalculada: ${a.raizCalculada}`);
  console.log(`  raiz publicada:   ${a.raizPublicada ?? "nenhuma raiz publicada para esta foto"}  [${origem}]`);
  console.log(`  a raiz ${a.raizBate ? "BATE" : "NÃO BATE"}`);
  const nomes = { snapshotId: "número da foto", bloco: "bloco", nFolhas: "quantidade de linhas", dataISO: "data" } as const;
  if (a.diferencas.length === 0) {
    console.log(`  número, bloco, quantidade de linhas e data do arquivo: ${publicada ? "iguais aos do contrato" : "só o número foi conferido (sem a rede)"}`);
  }
  for (const d of a.diferencas) console.log(`  ${nomes[d.campo]} DIFERENTE: no arquivo ${d.naFoto}, o certo é ${d.esperado}`);
  if (a.refeita === null) {
    console.log("  foto refeita a partir dos saldos e cadeados: não conferido (informe CACHE_ARQUIVO)");
  } else if (a.refeita.igual) {
    console.log(`  foto refeita a partir dos saldos e cadeados: ${a.folhas} de ${a.folhas} linhas iguais (cache: ${arquivoDoCache})`);
  } else {
    console.log("  foto refeita a partir dos saldos e cadeados: DIFERENTE");
    for (const [impressao, saldo] of a.refeita.faltando) console.log(`    falta na foto:  ${impressao} com saldo ${saldo}`);
    for (const [impressao, saldo] of a.refeita.sobrando) console.log(`    sobra na foto:  ${impressao} com saldo ${saldo}`);
  }
  console.log(a.aprovada ? "auditar-raiz: APROVADA" : "auditar-raiz: REPROVADA");
  return a.aprovada;
}

principal().then(
  (aprovada) => {
    process.exitCode = aprovada ? 0 : 1;
  },
  (erro: unknown) => {
    console.error(`auditar-raiz: não foi possível conferir. ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exitCode = 1;
  },
);
