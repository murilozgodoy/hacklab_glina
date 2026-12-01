// Auditoria da foto do dia: qualquer pessoa recalcula a raiz com os dados públicos e compara
// com a raiz que está no contrato (seção 5.2 e seção 8, item 8). Dono: C (Murilo).
// A lógica está em nucleo/src/snapshot.ts (auditarFoto); aqui só entram os arquivos e a rede.
//
// Uso: npm run auditar-raiz -w scripts -- <snapshotId>
// Lê web/public/fotos/<snapshotId>.json e a raiz no contrato Cadeados (variáveis do .env:
// CHAIN_ID, SEPOLIA_RPC_URL, SEPOLIA_RPC_URL_RESERVA, CADEADOS_ADDRESS, VALOR_COTA_ADDRESS).
// Opcionais:
//   FOTO_ARQUIVO     outro caminho para a foto
//   FONTES_ARQUIVO   lê a raiz de um arquivo no formato de web/public/dev/fontes.json, no
//                    lugar da rede (dados de desenvolvimento, enquanto não há contrato publicado)
//   CACHE_ARQUIVO    cache.json do indexador NO MESMO BLOCO da foto: aí a auditoria também
//                    refaz a foto a partir dos saldos e dos cadeados e compara linha a linha
// Sai com código 0 se a foto foi aprovada e 1 se foi reprovada ou não pôde ser conferida.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  auditarFoto,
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
  const arquivoDaFoto =
    process.env["FOTO_ARQUIVO"]?.trim() || fileURLToPath(new URL(`../web/public/fotos/${snapshotId}.json`, import.meta.url));
  const foto: unknown = JSON.parse(readFileSync(arquivoDaFoto, "utf8"));

  let fontes: Fontes;
  let origem: string;
  const arquivoDeFontes = process.env["FONTES_ARQUIVO"]?.trim();
  if (arquivoDeFontes) {
    fontes = fontesDeDados(JSON.parse(readFileSync(arquivoDeFontes, "utf8")));
    origem = `arquivo ${arquivoDeFontes} (NÃO é a rede)`;
  } else {
    const urls = [variavel("SEPOLIA_RPC_URL"), process.env["SEPOLIA_RPC_URL_RESERVA"]?.trim()].filter((u): u is string => !!u);
    fontes = criarFontesDaRede({
      leitores: criarLeitoresPublicos(urls, Number(variavel("CHAIN_ID"))),
      enderecos: { cadeados: variavel("CADEADOS_ADDRESS") as Endereco, valorCota: variavel("VALOR_COTA_ADDRESS") as Endereco },
    });
    origem = `contrato Cadeados ${variavel("CADEADOS_ADDRESS")}`;
  }

  const arquivoDoCache = process.env["CACHE_ARQUIVO"]?.trim();
  const cache = arquivoDoCache ? (JSON.parse(readFileSync(arquivoDoCache, "utf8")) as Cache) : undefined;

  // Falha de consulta lança erro aqui: "não foi possível consultar" nunca vira "raiz não publicada".
  const raizPublicada = await fontes.raizPublicada(snapshotId);
  const a = await auditarFoto({ foto, raizPublicada, ...(cache ? { cache } : {}) });

  console.log(`auditar-raiz: foto ${a.snapshotId}, bloco ${a.bloco}, ${a.folhas} cadeados (${arquivoDaFoto})`);
  console.log(`  raiz recalculada: ${a.raizCalculada}`);
  console.log(`  raiz publicada:   ${a.raizPublicada ?? "nenhuma raiz publicada para esta foto"}  [${origem}]`);
  console.log(`  a raiz ${a.raizBate ? "BATE" : "NÃO BATE"}`);
  if (a.refeita === null) {
    console.log("  foto refeita a partir dos saldos e cadeados: não conferido (informe CACHE_ARQUIVO)");
  } else if (a.refeita.igual) {
    console.log(`  foto refeita a partir dos saldos e cadeados: ${a.folhas} de ${a.folhas} linhas iguais`);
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
