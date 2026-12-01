// Conferência SÓ DE LEITURA do fontes-rede.ts (o que /provar e /verificar usam) nos contratos publicados.
// Dono: B (Nader). Sem chave, sem transação: só eth_chainId e eth_call.
//
//   npx tsx scripts/conferir-fontes.ts                # publicnode, endereços de web/public/enderecos.json
//   npx tsx scripts/conferir-fontes.ts <url-do-rpc>   # outro RPC
//
// Mostra chainId, ultimoSnapshot, versaoAtual e raizDe/valorDe da foto 1, e confere que "não existe"
// (null) e "a consulta falhou" (ErroDeFonte) continuam respostas diferentes contra a rede de verdade.
import { readFileSync } from "node:fs";
import { createPublicClient, http } from "viem";
import { criarFontesDaRede, criarLeitoresPublicos, ErroDeFonte } from "@hacklab/nucleo";

const PUBLICNODE = "https://ethereum-sepolia-rpc.publicnode.com";
const rpc = process.argv[2] ?? PUBLICNODE;

const arquivo = new URL("../web/public/enderecos.json", import.meta.url);
const { rede, contratos } = JSON.parse(readFileSync(arquivo, "utf8")) as {
  rede: { chainId: number; nome: string };
  contratos: { cadeados: `0x${string}`; valorCota: `0x${string}` };
};

const mostrar = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x));

async function ler(nome: string, f: () => Promise<unknown>): Promise<"valor" | "null" | "erro"> {
  try {
    const v = await f();
    console.log(`  ${nome.padEnd(28)} ${v === null ? "null (não existe)" : mostrar(v)}`);
    return v === null ? "null" : "valor";
  } catch (erro) {
    const codigo = erro instanceof ErroDeFonte ? erro.codigo : "?";
    console.log(`  ${nome.padEnd(28)} ERRO ${codigo}: ${erro instanceof Error ? erro.message : String(erro)}`);
    return "erro";
  }
}

async function main() {
  console.log(`Rede esperada: ${rede.nome} (${rede.chainId}). RPC: ${rpc}`);
  console.log(`Cadeados ${contratos.cadeados} · ValorCota ${contratos.valorCota}\n`);

  const chainId = await createPublicClient({ transport: http(rpc, { retryCount: 0 }) }).getChainId();
  console.log(`  ${"eth_chainId".padEnd(28)} ${chainId} ${chainId === rede.chainId ? "(ok)" : "(REDE ERRADA)"}`);

  const fontes = criarFontesDaRede({
    leitores: criarLeitoresPublicos([rpc], rede.chainId),
    enderecos: { cadeados: contratos.cadeados, valorCota: contratos.valorCota },
  });
  const r = {
    ultimo: await ler("ultimoSnapshot()", () => fontes.ultimoSnapshot()),
    versao: await ler("versaoAtual(1)", () => fontes.versaoAtual(1)),
    raiz: await ler("raizDe(1)", () => fontes.raizCompleta(1)),
    valor: await ler("valorDe(1, 1)", () => fontes.valor(1, 1)),
  };

  console.log("\nFalha de RPC precisa ser erro, nunca null:");
  // Mesmo RPC, mas esperando outra rede: o leitor recusa antes de chamar os contratos.
  const outraRede = criarFontesDaRede({
    leitores: criarLeitoresPublicos([rpc], 84532),
    enderecos: { cadeados: contratos.cadeados, valorCota: contratos.valorCota },
  });
  const e1 = await ler("rede errada: raizDe(1)", () => outraRede.raizPublicada(1));
  // RPC que não existe.
  const fora = criarFontesDaRede({
    leitores: criarLeitoresPublicos(["https://rpc.inexistente.invalid/"], rede.chainId, { timeoutMs: 3000 }),
    enderecos: { cadeados: contratos.cadeados, valorCota: contratos.valorCota },
  });
  const e2 = await ler("RPC fora do ar: raizDe(1)", () => fora.raizPublicada(1));
  // Endereço sem contrato (o nó devolve "0x").
  const semContrato = criarFontesDaRede({
    leitores: criarLeitoresPublicos([rpc], rede.chainId),
    enderecos: { cadeados: `0x${"0".repeat(39)}1`, valorCota: `0x${"0".repeat(39)}2` },
  });
  const e3 = await ler("sem contrato: raizDe(1)", () => semContrato.raizPublicada(1));

  const distintos = e1 === "erro" && e2 === "erro" && e3 === "erro";
  const naoErrouNaRede = Object.values(r).every((x) => x !== "erro");
  console.log(`\nLeituras na rede sem erro: ${Object.values(r).filter((x) => x !== "erro").length} de 4`);
  console.log(`Falhas que viraram erro (e não null): ${[e1, e2, e3].filter((x) => x === "erro").length} de 3`);
  process.exitCode = distintos && naoErrouNaRede ? 0 : 1;
}

main().catch((erro) => {
  console.error(erro);
  process.exitCode = 1;
});
