// A gestora aprova e revoga cadeados na AprovacaoGestora (ADR 0028).
//
// Sem --enviar é só o ensaio: lê a rede e mostra o que faria, sem enviar nada.
//
//   npm run gestora -w scripts -- aprovar [--enviar]
//       Aprova, numa transação só, todo cadeado registrado no Cadeados (lido do cache.json) que ainda
//       não foi aprovado nem revogado. Na demo, faz o papel do "cadastro conferido" da gestora.
//   npm run gestora -w scripts -- revogar <impressao> <MOTIVO> [--enviar]
//       Revoga um cadeado (celular perdido, segredo vazado). O MOTIVO é um código curto e público
//       (ex.: CELULAR_PERDIDO), nunca dado pessoal. Revogado não volta: o cliente registra outro
//       cadeado (trocarCadeado, no Cadeados) e a gestora aprova o novo. Vale a partir da próxima foto.
//
// Variáveis (.env): CHAIN_ID, SEPOLIA_RPC_URL, APROVACAO_ADDRESS e, para enviar, ADMIN_PRIVATE_KEY
// (ou DEPLOYER_PRIVATE_KEY; a carteira da gestora, com o papel EMISSOR). A chave nunca é impressa nem gravada.
// Opcional: CACHE_ARQUIVO (padrão web/public/cache.json).
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, keccak256, toHex, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { lerAprovacoes, type Cache, type Endereco } from "@hacklab/nucleo";
import { abiAprovacaoGestora } from "@hacklab/nucleo/abis";
import { transporteDosComandos } from "./rpc";
import { limiteComMargem } from "./setup/orcamento";

function variavel(nome: string): string {
  const valor = process.env[nome]?.trim();
  if (!valor) throw new Error(`falta a variável ${nome} no .env (ver .env.example)`);
  return valor;
}

const HEX_32 = /^0x[0-9a-f]{64}$/;
const MOTIVO = /^[A-Z][A-Z0-9_]{2,40}$/;

async function principal(): Promise<void> {
  const [comando, ...resto] = process.argv.slice(2).filter((a) => a !== "--enviar");
  const enviar = process.argv.includes("--enviar");
  const chainId = Number(variavel("CHAIN_ID"));
  const aprovacao = variavel("APROVACAO_ADDRESS").toLowerCase() as Endereco;
  const transporte = transporteDosComandos(variavel("SEPOLIA_RPC_URL"));
  const publico = createPublicClient({ transport: transporte, cacheTime: 0 });
  if ((await publico.getChainId()) !== chainId) throw new Error(`o RPC não é da rede ${chainId}`);

  let chamada: { functionName: "aprovar"; args: readonly [readonly Hex[]] } | { functionName: "revogar"; args: readonly [Hex, string] };
  if (comando === "aprovar") {
    const arquivo = process.env["CACHE_ARQUIVO"]?.trim() || fileURLToPath(new URL("../web/public/cache.json", import.meta.url));
    if (!existsSync(arquivo)) throw new Error(`não achei o cache em ${arquivo}: rode o indexador antes`);
    const cache = JSON.parse(readFileSync(arquivo, "utf8")) as Cache;
    if (cache.rede?.chainId !== chainId) throw new Error("o cache é de outra rede");
    const impressoes = [...new Set(Object.values(cache.carteiras).map((c) => c.impressao).filter((i): i is Endereco => i !== null))]
      .map((i) => i.toLowerCase())
      .sort();
    const bloco = await publico.getBlockNumber();
    const situacao = await lerAprovacoes(publico, aprovacao, impressoes, bloco);
    // `aprovada` só diz "aprovada agora"; revogada também volta false. A situação separa as duas.
    const pendentes: Hex[] = [];
    for (const impressao of impressoes) {
      if (situacao[impressao]) continue;
      const s = (await publico.readContract({ address: aprovacao, abi: abiAprovacaoGestora, functionName: "situacaoDe", args: [impressao as Hex] })) as number;
      if (s === 0) pendentes.push(impressao as Hex);
    }
    console.log(`gestora: ${impressoes.length} cadeados no cache, ${impressoes.length - pendentes.length} já aprovados ou revogados, ${pendentes.length} para aprovar`);
    if (pendentes.length === 0) return;
    chamada = { functionName: "aprovar", args: [pendentes] };
  } else if (comando === "revogar") {
    const [impressao, motivo] = resto;
    if (!impressao || !HEX_32.test(impressao.toLowerCase())) throw new Error("uso: revogar <impressao 0x + 64 algarismos> <MOTIVO>");
    if (!motivo || !MOTIVO.test(motivo)) throw new Error("o MOTIVO é um código curto em maiúsculas (ex.: CELULAR_PERDIDO), nunca dado pessoal");
    chamada = { functionName: "revogar", args: [impressao.toLowerCase() as Hex, motivo] };
  } else {
    throw new Error("uso: gestora aprovar [--enviar] | gestora revogar <impressao> <MOTIVO> [--enviar]");
  }

  // Como o snapshot: sem ADMIN_PRIVATE_KEY, vale a chave de quem publicou os contratos, se ela for a gestora.
  const chave = (process.env["ADMIN_PRIVATE_KEY"]?.trim() || process.env["DEPLOYER_PRIVATE_KEY"]?.trim()) as Hex | undefined;
  const conta = chave ? privateKeyToAccount(chave) : undefined;
  if (conta) {
    const emissor = keccak256(toHex("EMISSOR"));
    const tem = await publico.readContract({ address: aprovacao, abi: abiAprovacaoGestora, functionName: "hasRole", args: [emissor, conta.address] });
    console.log(`gestora: quem envia ${conta.address} (EMISSOR: ${tem ? "sim" : "NÃO"})`);
    if (!tem) throw new Error("a carteira da chave não tem o papel EMISSOR na AprovacaoGestora");
    // A simulação pega qualquer recusa do contrato antes de enviar.
    await publico.simulateContract({ account: conta, address: aprovacao, abi: abiAprovacaoGestora, ...chamada } as never);
  }
  if (!enviar) {
    console.log(`gestora: ensaio de ${chamada.functionName}; nada foi enviado. Para enviar: --enviar`);
    return;
  }
  if (!conta) throw new Error("falta ADMIN_PRIVATE_KEY (ou DEPLOYER_PRIVATE_KEY) no .env para enviar");
  const gas = limiteComMargem(await publico.estimateContractGas({ account: conta, address: aprovacao, abi: abiAprovacaoGestora, ...chamada } as never));
  const carteira = createWalletClient({ account: conta, transport: transporte });
  const hash = await carteira.writeContract({ address: aprovacao, abi: abiAprovacaoGestora, ...chamada, gas, chain: null } as never);
  console.log(`gestora: ${chamada.functionName} enviado, transação ${hash}`);
  const recibo = await publico.waitForTransactionReceipt({ hash, timeout: 600_000 });
  if (recibo.status !== "success") throw new Error(`a transação ${hash} foi recusada pela rede`);
  console.log(`gestora: confirmado no bloco ${recibo.blockNumber}`);
}

principal().catch((erro: unknown) => {
  console.error(`gestora: ${erro instanceof Error ? erro.message : String(erro)}`);
  process.exitCode = 1;
});
