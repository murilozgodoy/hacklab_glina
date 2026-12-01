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
//   npm run setup -w scripts -- --gerar-semente           (uma vez: imprime uma semente nova para o .env)
//   npm run setup -w scripts -- --confirmo-rede 11155111
// Sem --confirmo-rede com o número da rede, o setup se recusa a sair do Anvil. Só roda nas redes
// 31337 (Anvil), 1337 (local), 11155111 (Sepolia) e 84532 (Base Sepolia); a rede principal (1) e
// qualquer outra são recusadas sempre. Em rede pública a semente precisa de 32 algarismos
// hexadecimais ou mais (use --gerar-semente).
//
// ANTES DE ENVIAR QUALQUER COISA, o setup: trava a pasta de saída (uma execução por vez); confere
// que cada carteira tem na rede exatamente as transações que o estado.json registra (cópia velha
// do estado, ou outra execução, é recusada); e faz o orçamento: gás dos passos que faltam x preço
// máximo (3x a taxa-base, no mínimo 1 gwei, no máximo 50 gwei), e quanto a carteira que publica
// precisa ter. Faltando, para sem enviar nada.
//
// PODE RODAR DE NOVO À VONTADE. Cada passo minerado fica em scripts/saida/<chainId>/estado.json
// com o hash e o bloco; rodar de novo continua de onde parou e não repete nada. Transação presa
// porque a taxa-base subiu é reassinada com a mesma vez (nonce) e preço maior; passo que sumiu da
// rede (bloco descartado) é reenviado com a mesma vez. Não apague o estado.json de uma rede
// pública (faça commit dele logo depois de cada execução): sem ele, o setup se recusa a continuar.
//
// CONFLITO. Um passo assinado cuja vez (nonce) já foi usada na rede, sem nenhuma transação dele
// achada (recibo e transação procurados em cada RPC, sozinho), fica em CONFLITO no estado.json, com
// todos os hashes, e o setup para sem enviar mais nada. A mensagem lista os hashes, a carteira e o
// passo a passo no explorador. Em resumo:
//   - uma das transações aparece minerada: é atraso do RPC. Rode de novo mais tarde (ou com outro
//     RPC): o setup acha o recibo, grava o passo como feito e segue, sem reenviar nada;
//   - nenhuma aparece: na página da carteira, ache a transação com o Nonce do passo, copie o hash
//     dela, espere ela ficar num bloco finalizado (uns 15 minutos na Sepolia) e rode com
//       --resolver-conflito <passo> --nao-minerou <hash>
//     O setup confere o hash em cada RPC (mesma carteira, mesma vez, bloco finalizado). Se é a MESMA
//     chamada do passo (outra execução do setup com as mesmas chaves), o passo fica feito com esse
//     hash e nada é reenviado. Se é outra chamada, o passo é assinado de novo numa vez nova, uma vez
//     só, e o registro antigo fica em conflitosResolvidos no estado.json. Em rede pública, isso exige
//     dois RPCs diferentes (o principal e a reserva). Nunca há vez nova sem este pedido.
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
//   --preco-maximo-wei <wei> preço máximo do gás desta execução, em wei: vai nas transações e no
//                           orçamento de cada carteira (padrão: 3x a taxa-base, entre 1 gwei e o teto)
//   --gerar-semente         só imprime uma semente nova (32 bytes aleatórios) para SETUP_SEGREDO_SEMENTE
//                           e sai. Não grava nada em disco
//   --confirmacoes <n>      blocos de espera depois de cada recibo (padrão: 0 no Anvil, 1 fora)
//   --recomecar             só no Anvil: guarda o estado antigo (estado.anterior.json) e começa
//                           do zero. Use depois de reiniciar o Anvil
//   --resolver-conflito <passo> --nao-minerou <hash>
//                           só depois de conferir no explorador (ver CONFLITO acima). <hash> é a
//                           transação que ocupa a vez do passo. Mesma chamada: passo feito com
//                           esse hash. Outra chamada: o passo é assinado de novo, uma vez só
//
// VARIÁVEIS (.env da raiz; ver .env.example):
//   CHAIN_ID                 rede esperada; o setup confere com o RPC antes de enviar
//   SEPOLIA_RPC_URL          RPC (SETUP_RPC_URL, se existir, tem preferência; é o que o setup:anvil usa)
//   SEPOLIA_RPC_URL_RESERVA  reserva de SEPOLIA_RPC_URL, de outro provedor. Opcional, mas obrigatória
//                            para --resolver-conflito em rede pública
//   SETUP_RPC_URL_RESERVA    reserva de SETUP_RPC_URL. Cada URL só anda com a sua reserva: com
//                            SETUP_RPC_URL, a SEPOLIA_RPC_URL_RESERVA não é usada (o setup avisa)
//   O setup confere o chainId de CADA RPC (principal e reserva) antes de enviar qualquer coisa.
//   DEPLOYER_PRIVATE_KEY     publica os contratos, vira o ADMIN e distribui moeda de teste
//   SETUP_MNEMONIC           frase das carteiras de teste (EMISSOR, COMPLIANCE e investidores)
//   SETUP_SEGREDO_SEMENTE    semente dos segredos dos cadeados (em rede pública: --gerar-semente)
//   Opcionais: SETUP_N_CARTEIRAS (30 a 50, padrão 36), SETUP_WEI_POR_CARTEIRA e
//   SETUP_WEI_POR_PAPEL (mínimos; sem eles, cada carteira recebe o orçamento dos próprios passos),
//   PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6 (os mesmos do snapshot; padrão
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
import { emEth } from "./setup/orcamento";
import { FASES, type Fase } from "./setup/plano";
import { ocultarUrls } from "./setup/rede";
import { gerarSemente } from "./setup/segredos";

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

const COM_VALOR = [
  "--fase",
  "--snapshot",
  "--data",
  "--preco-errado",
  "--confirmo-rede",
  "--teto-gas-wei",
  "--preco-maximo-wei",
  "--confirmacoes",
  "--resolver-conflito",
  "--nao-minerou",
];

const SEM_VALOR = ["--recomecar", "--gerar-semente"];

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
  if (args.has("--gerar-semente")) {
    // Só imprime. Nada vai para o disco: quem roda copia para o .env.
    console.log(gerarSemente());
    console.log("Copie a linha acima para o .env da raiz como SETUP_SEGREDO_SEMENTE=<semente> e guarde-a: quem a conhece refaz os segredos dos cadeados.");
    return;
  }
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
  const precoMaximo = args.get("--preco-maximo-wei");
  if (precoMaximo !== undefined && !/^[1-9]\d*$/.test(precoMaximo)) throw new Error(`--preco-maximo-wei precisa ser um inteiro positivo em wei: ${precoMaximo}`);

  const conflito = args.get("--resolver-conflito");
  const hashDaVez = args.get("--nao-minerou");
  if ((conflito === undefined) !== (hashDaVez === undefined)) {
    throw new Error(
      "--resolver-conflito <passo> e --nao-minerou <hash> vão sempre juntos, e só depois de conferir no explorador que nenhuma " +
        "transação do passo entrou em bloco e de achar a transação que ocupa a vez dele (a mensagem de CONFLITO ensina)",
    );
  }
  if (hashDaVez !== undefined && !/^0x[0-9a-fA-F]{64}$/.test(hashDaVez)) {
    throw new Error(`--nao-minerou precisa do hash da transação que ocupa a vez do passo: 0x e mais 64 algarismos hexadecimais (veio ${hashDaVez})`);
  }

  // Cada URL anda com a sua reserva. Nunca misturar: a reserva da Sepolia atrás de um RPC de teste
  // (ou o contrário) seria conferida contra a rede errada.
  const comSetupUrl = opcional("SETUP_RPC_URL") !== undefined;
  const urlReserva = comSetupUrl ? opcional("SETUP_RPC_URL_RESERVA") : opcional("SEPOLIA_RPC_URL_RESERVA");
  if (comSetupUrl && urlReserva === undefined && opcional("SEPOLIA_RPC_URL_RESERVA") !== undefined) {
    console.error(
      "setup: ATENÇÃO: SETUP_RPC_URL está definida, então SEPOLIA_RPC_URL_RESERVA NÃO é usada: esta execução roda com um RPC só, sem reserva. " +
        "Para ter reserva junto com SETUP_RPC_URL, defina SETUP_RPC_URL_RESERVA.",
    );
  }

  const opcoes: OpcoesDoSetup = {
    url: opcional("SETUP_RPC_URL") ?? variavel("SEPOLIA_RPC_URL"),
    urlReserva,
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
    precoMaximoWei: precoMaximo === undefined ? undefined : BigInt(precoMaximo),
    confirmacoes: confirmacoes === undefined ? undefined : inteiro(confirmacoes, "--confirmacoes"),
    recomecar: args.has("--recomecar"),
    resolverConflito: conflito === undefined || hashDaVez === undefined ? undefined : { passo: conflito, hashDaVez: hashDaVez.toLowerCase() as Hex },
  };

  const r = await executarSetup(opcoes);
  const gas = BigInt(r.gasTotal);
  console.log(`setup: pronto em ${(r.duracaoMs / 1000).toFixed(1)} s.`);
  console.log(`  gás de todas as transações mineradas: ${gas} (pago até aqui: ${emEth(BigInt(r.custoWei))})`);
  console.log(`  o mesmo gás custaria ${emEth(gas * 8n)} a 8 wei, ${emEth(gas * 1_000_000_000n)} a 1 gwei e ${emEth(gas * 10_000_000_000n)} a 10 gwei`);
  if (!r.conferido) console.log("  ATENÇÃO: o cenário não está completo; rode as fases que faltam.");
}

principal().catch((erro: unknown) => {
  // Nunca imprime variáveis de ambiente: a mensagem do erro não carrega chave, frase nem semente,
  // e as URLs dos RPCs (que podem ter chave de API) saem escondidas.
  const urls = [process.env["SETUP_RPC_URL"], process.env["SETUP_RPC_URL_RESERVA"], process.env["SEPOLIA_RPC_URL"], process.env["SEPOLIA_RPC_URL_RESERVA"]];
  const limpo = (t: string) => ocultarUrls(t, urls);
  console.error(`setup: PAROU. ${limpo(erro instanceof Error ? erro.message : String(erro))}`);
  let causa = erro instanceof Error ? erro.cause : undefined;
  for (let i = 0; causa instanceof Error && i < 3; i++, causa = causa.cause) {
    console.error(`  causa: ${limpo(causa.message.split("\n")[0] ?? "")}`);
  }
  process.exitCode = 1;
});
