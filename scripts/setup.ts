// Setup do fundo FICTÍCIO: publica os três contratos e povoa a rede com carteiras, movimentações
// normais e anômalas, tentativas recusadas e cadeados, para o indexador, o snapshot e o site
// terem dados de verdade na rede de teste. Dono: A (Gabriel). CLAUDE.md, seção 5.2 (Setup).
// TUDO FICTÍCIO: só rede de teste, nenhuma cota, preço ou câmbio é real.
//
// A lógica está em scripts/setup/: plano.ts (o cenário, função pura), estado.ts (o que já foi
// feito), executor.ts (envio com recibo) e executar.ts (as fases). Aqui só entram as variáveis
// de ambiente e os argumentos.
//
// ANTES: `forge build` na pasta contracts/ (o setup usa a ABI e o bytecode de contracts/out/).
//
// USO NO ANVIL (rede local, chainId 31337), com `anvil` rodando em outro terminal:
//   npm run setup:anvil -w scripts
//   npm run setup:anvil -w scripts -- --fase valor --snapshot 2 --preco-errado 10020000
//   npm run setup:anvil -w scripts -- --recomecar        (depois de reiniciar o Anvil)
//   SETUP_RPC_URL=http://127.0.0.1:8546 npm run setup:anvil -w scripts   (Anvil em outra porta)
// O `setup:anvil` passa a chave e a frase PÚBLICAS de desenvolvimento do Anvil (todo mundo as
// conhece; não guardam nada de valor e só servem na rede local).
//
// USO EM REDE PÚBLICA (só com o ok do time, seção 11.1): lê o .env da raiz.
//   npm run setup -w scripts -- --confirmo-rede 11155111
// Sem --confirmo-rede com o número da rede, o setup se recusa a sair do Anvil.
//
// PODE RODAR DE NOVO À VONTADE. Cada passo minerado fica em scripts/saida/<chainId>/estado.json
// com o hash e o bloco; rodar de novo continua de onde parou e não repete nada. Não apague o
// estado.json de uma rede pública: sem ele, o setup publicaria tudo outra vez.
//
// FASES, nesta ordem (--fase a,b roda só as escolhidas):
//   contratos     publica CotaToken, Cadeados e ValorCota (o ADMIN é quem publica)
//   papeis        confere ADMIN, EMISSOR e COMPLIANCE (os papéis são dados na publicação)
//   fundos        distribui moeda de teste para quem vai assinar alguma coisa
//   movimentos    emissões com e sem referência, transferências, resgates
//   bloqueios     um bloqueio com motivo e um sem
//   tentativas    transações que o contrato recusa (ficam no bloco com status 0 e sem eventos)
//   desbloqueios  desbloqueia a carteira do bloqueio sem motivo
//   cadeados      cada carteira registra o próprio cadeado; uma troca de cadeado
//   valor         OPCIONAL, fora do padrão: só roda com --snapshot. Publica preço e câmbio de
//                 uma foto no ValorCota. No dia a dia quem faz isso é o snapshot, que publica a
//                 raiz e o valor da foto num comando só (PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6
//                 com `npm run snapshot -w scripts -- --publicar`). Use a fase valor para o caso
//                 do preço publicado errado e corrigido (--preco-errado), ou para completar uma
//                 foto que ficou só com a raiz. Se a foto já tem o mesmo valor, nada é enviado
//
// ARGUMENTOS:
//   --fase <lista>          fases separadas por vírgula (padrão: todas)
//   --snapshot <n>          liga a fase valor: número da foto
//   --data <AAAA-MM-DD>     fase valor: dia em Brasília do bloco da foto. Dispensável se a foto
//                           já está no Cadeados (a data sai dela); se vier, precisa bater
//   --preco-errado <usd6>   fase valor: publica este preço errado e corrige em seguida, com
//                           motivo. É o que faz a página mostrar "valor corrigido"
//   --confirmo-rede <id>    obrigatório fora do Anvil: repita o chainId
//   --teto-gas-wei <wei>    não envia nada se o preço máximo do gás passar disto (padrão: 50 gwei)
//   --confirmacoes <n>      blocos de espera depois de cada recibo (padrão: 0 no Anvil, 1 fora)
//   --recomecar             só no Anvil: guarda o estado antigo (estado.anterior.json) e começa
//                           do zero. Use depois de reiniciar o Anvil
//
// VARIÁVEIS (.env da raiz; ver .env.example):
//   CHAIN_ID                 rede esperada; o setup confere com o RPC antes de enviar
//   SEPOLIA_RPC_URL          RPC (SETUP_RPC_URL, se existir, tem preferência; é o que o setup:anvil usa)
//   SEPOLIA_RPC_URL_RESERVA  opcional
//   DEPLOYER_PRIVATE_KEY     publica os contratos, vira o ADMIN e distribui moeda de teste
//   SETUP_MNEMONIC           frase das carteiras de teste (EMISSOR, COMPLIANCE e investidores)
//   SETUP_SEGREDO_SEMENTE    semente dos segredos dos cadeados
//   Opcionais: SETUP_N_CARTEIRAS (30 a 50, padrão 36), SETUP_WEI_POR_CARTEIRA,
//   SETUP_WEI_POR_PAPEL, PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6 (os mesmos do snapshot; padrão
//   10200000 e 5000000), EXPLORADOR_URL e REDE_NOME (vão para o enderecos.json).
//   ADMIN_ADDRESS, EMISSOR_ADDRESS e COMPLIANCE_ADDRESS são dos scripts do forge: o setup não os usa.
//
// SAÍDAS, em scripts/saida/<chainId>/:
//   estado.json                 cada passo com hash, bloco e status. Sem segredos
//   setup.json                  contratos, blocos de publicação, papéis, carteiras, transações
//   cadastradas.json            endereços da estrutura, para o detectarAnomalias do nucleo/
//   enderecos.json              rede, contratos e bloco inicial, no formato que o indexador lê
//   tentativas-recusadas.json   lista no formato da seção 6.2, que o indexador lê
//   exemplos.json               carteiras de exemplo COM o segredo de demonstração do cadeado.
//                               Só sai depois dos registros conferidos na rede. Os segredos das
//                               outras carteiras não são gravados em lugar nenhum
// DEPOIS DO SETUP, a cadeia do indexador e do snapshot lê estas saídas (caminhos a partir de scripts/):
//   ENDERECOS_ARQUIVO=saida/<chainId>/enderecos.json
//   TENTATIVAS_ARQUIVO=saida/<chainId>/tentativas-recusadas.json
// e segue: indexador, snapshot (ensaio), snapshot -- --publicar, indexador, auditar-raiz -- 1.
// O teste scripts/test/setup.anvil.test.ts roda essa cadeia inteira no Anvil.
import { fileURLToPath } from "node:url";
import type { Hex } from "viem";
import { executarSetup, type OpcoesDoSetup } from "./setup/executar";
import { FASES, type Fase } from "./setup/plano";

function variavel(nome: string): string {
  const valor = process.env[nome]?.trim();
  if (!valor) throw new Error(`falta a variável ${nome} (ver .env.example e o cabeçalho de scripts/setup.ts)`);
  return valor;
}
const opcional = (nome: string): string | undefined => process.env[nome]?.trim() || undefined;

function inteiro(texto: string, nome: string): number {
  if (!/^\d+$/.test(texto) || !Number.isSafeInteger(Number(texto))) throw new Error(`${nome} precisa ser um número inteiro: ${texto}`);
  return Number(texto);
}

const COM_VALOR = ["--fase", "--snapshot", "--data", "--preco-errado", "--confirmo-rede", "--teto-gas-wei", "--confirmacoes"];

const SEM_VALOR = ["--recomecar"];

function lerArgumentos(lista: readonly string[]): Map<string, string> {
  const argumentos = new Map<string, string>();
  for (let i = 0; i < lista.length; i++) {
    const nome = lista[i]!;
    if (SEM_VALOR.includes(nome)) {
      argumentos.set(nome, "sim");
      continue;
    }
    if (!COM_VALOR.includes(nome)) throw new Error(`argumento desconhecido: ${nome}. Os aceitos são: ${[...COM_VALOR, ...SEM_VALOR].join(", ")}`);
    const valor = lista[++i];
    if (valor === undefined || valor.startsWith("--")) throw new Error(`falta o valor de ${nome}`);
    argumentos.set(nome, valor);
  }
  return argumentos;
}

async function principal(): Promise<void> {
  const args = lerArgumentos(process.argv.slice(2));
  const chainId = inteiro(variavel("CHAIN_ID"), "CHAIN_ID");
  const chave = variavel("DEPLOYER_PRIVATE_KEY");
  if (!/^0x[0-9a-fA-F]{64}$/.test(chave)) throw new Error("DEPLOYER_PRIVATE_KEY precisa ser 0x seguido de 64 algarismos hexadecimais");

  const fases = args.get("--fase")?.split(",").map((f) => f.trim());
  for (const f of fases ?? []) if (!(FASES as readonly string[]).includes(f)) throw new Error(`fase desconhecida: ${f}. As fases são: ${FASES.join(", ")}`);

  const snapshot = args.get("--snapshot");
  if (snapshot === undefined && (args.has("--data") || args.has("--preco-errado"))) throw new Error("--data e --preco-errado só valem junto com --snapshot");
  const nCarteiras = opcional("SETUP_N_CARTEIRAS");
  const confirmacoes = args.get("--confirmacoes");
  const confirmada = args.get("--confirmo-rede");
  const teto = args.get("--teto-gas-wei");
  if (teto !== undefined && !/^[1-9]\d*$/.test(teto)) throw new Error(`--teto-gas-wei precisa ser um inteiro positivo em wei: ${teto}`);

  const opcoes: OpcoesDoSetup = {
    url: opcional("SETUP_RPC_URL") ?? variavel("SEPOLIA_RPC_URL"),
    urlReserva: opcional("SETUP_RPC_URL") === undefined ? opcional("SEPOLIA_RPC_URL_RESERVA") : undefined,
    chainId,
    redePublicaConfirmada: confirmada === undefined ? undefined : inteiro(confirmada, "--confirmo-rede"),
    chaveDoAdmin: chave as Hex,
    mnemonico: variavel("SETUP_MNEMONIC"),
    sementeDosSegredos: variavel("SETUP_SEGREDO_SEMENTE"),
    nCarteiras: nCarteiras === undefined ? undefined : inteiro(nCarteiras, "SETUP_N_CARTEIRAS"),
    weiPorCarteira: opcional("SETUP_WEI_POR_CARTEIRA"),
    weiPorPapel: opcional("SETUP_WEI_POR_PAPEL"),
    precoCotaUSD6: opcional("PRECO_COTA_USD6"),
    cambioBRLporUSD6: opcional("CAMBIO_BRL_POR_USD6"),
    fases: fases as Fase[] | undefined,
    valor:
      snapshot === undefined
        ? undefined
        : { snapshotId: inteiro(snapshot, "--snapshot"), dataISO: args.get("--data"), precoErradoUSD6: args.get("--preco-errado") },
    pastaDeSaida: fileURLToPath(new URL(`./saida/${chainId}`, import.meta.url)),
    pastaDosContratos: fileURLToPath(new URL("../contracts", import.meta.url)),
    nomeDaRede: opcional("REDE_NOME"),
    explorador: opcional("EXPLORADOR_URL"),
    tetoDoGasWei: teto === undefined ? undefined : BigInt(teto),
    confirmacoes: confirmacoes === undefined ? undefined : inteiro(confirmacoes, "--confirmacoes"),
    recomecar: args.has("--recomecar"),
  };

  const r = await executarSetup(opcoes);
  const eth = (wei: bigint) => `${wei / 10n ** 18n},${(wei % 10n ** 18n).toString().padStart(18, "0")} ETH`;
  const gas = BigInt(r.gasTotal);
  console.log(`setup: pronto em ${(r.duracaoMs / 1000).toFixed(1)} s.`);
  console.log(`  gás de todas as transações mineradas: ${gas} (pago até aqui: ${eth(BigInt(r.custoWei))})`);
  console.log(`  o mesmo gás custaria ${eth(gas * 1_000_000_000n)} a 1 gwei e ${eth(gas * 20_000_000_000n)} a 20 gwei`);
  if (!r.conferido) console.log("  ATENÇÃO: o cenário não está completo; rode as fases que faltam.");
}

principal().catch((erro: unknown) => {
  // Nunca imprime variáveis de ambiente: a mensagem do erro não carrega chave, frase nem semente.
  console.error(`setup: PAROU. ${erro instanceof Error ? erro.message : String(erro)}`);
  let causa = erro instanceof Error ? erro.cause : undefined;
  for (let i = 0; causa instanceof Error && i < 3; i++, causa = causa.cause) {
    console.error(`  causa: ${causa.message.split("\n")[0]}`);
  }
  process.exitCode = 1;
});
