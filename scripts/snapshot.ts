// Snapshot: monta a foto do dia a partir do cache do indexador, grava
// web/public/fotos/<id>.json e publica a raiz no contrato Cadeados (seções 5.2 e 6.3, ADR 0023).
// Dono: C (Murilo). A lógica está em nucleo/src/snapshot.ts, cadeados-rede.ts e conferir-cache.ts.
//
// Uso:
//   npm run indexador -w scripts                 (antes: a foto sai do cache.json)
//   npm run snapshot -w scripts                  ensaio: mostra a foto e NÃO publica nada
//   npm run snapshot -w scripts -- --publicar    grava a foto e publica a raiz e o valor
// Passo a passo para a rede de teste: docs/entrega/rodar-na-sepolia.md
//
// UMA FOTO PUBLICADA NÃO SE CORRIGE: só a foto seguinte a substitui. Por isso:
// - o padrão é o ensaio;
// - o bloco da foto precisa ser FINAL na rede (conferido aqui, e não só no indexador);
// - antes de publicar, tudo o que decide a foto (total de cotas, saldo, cadeado e bloqueio de
//   cada carteira) é relido da rede, no bloco da foto, e comparado com o cache;
// - as duas transações (raiz e valor) são ensaiadas antes de a primeira ser enviada.
//
// Se algo falhar DEPOIS de uma transação ser enviada, o script diz em que ponto parou e não apaga
// nada. Rode o MESMO comando de novo, SEM rodar o indexador: ele vê o que já está publicado e
// termina só o que faltou (grava a foto que faltou, publica o valor que faltou).
//
// Variáveis (.env): CHAIN_ID, SEPOLIA_RPC_URL (e SEPOLIA_RPC_URL_RESERVA, só para ler), CADEADOS_ADDRESS e, para publicar,
//   ADMIN_PRIVATE_KEY (ou DEPLOYER_PRIVATE_KEY, se quem publicou os contratos é o ADMIN).
//   A chave nunca é impressa nem gravada.
// Opcionais: CACHE_ARQUIVO (padrão web/public/cache.json), FOTOS_PASTA (padrão web/public/fotos),
//   ESPERA_RECIBO_SEGUNDOS (quanto esperar cada transação entrar num bloco; padrão 600).
//   COTA_TOKEN_ADDRESS e VALOR_COTA_ADDRESS, se estiverem no ambiente, precisam ser os do cache.
//
// Preço e câmbio da foto (contrato ValorCota): com PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6 no
// ambiente (inteiros com 6 casas: 10200000 é US$ 10,20; 5000000 é R$ 5,00), o snapshot publica
// também o valor da foto, logo depois da raiz, com a mesma data. PREÇO E CÂMBIO SÃO FICTÍCIOS.
// Sem as duas variáveis, só publica com --sem-valor (aí o valor fica para depois, rodando o
// mesmo comando de novo com as duas variáveis).
//
// Outras opções:
//   --mesmo-bloco             permite uma segunda foto do mesmo bloco da anterior (em geral é engano)
//   --mesmo-dia               permite uma segunda foto no mesmo dia (em Brasília) da anterior. Sem ela,
//                             é recusada: a tabela dia → foto do roteiro (uma foto por dia) se deslocaria.
//                             Uma foto do mesmo bloco é do mesmo dia: precisa das duas opções
//   --aceitar-data-do-valor   o valor desta foto já foi publicado à mão no ValorCota com outra data
//                             (a data do valor não se corrige): publica a raiz mesmo assim
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, formatEther, type Hex } from "viem";
import { nomeDaRecusa, transporteDosComandos } from "./rpc";
import { transporteTolerante } from "./rpc-tolerante";
import { limiteComMargem } from "./setup/orcamento";
import { privateKeyToAccount } from "viem/accounts";
import {
  ABI_CADEADOS,
  ABI_VALOR_COTA_LEITURA,
  GRUPO_MINIMO_DE_ANONIMATO,
  MARGEM_SEM_FINALIZADO_PADRAO,
  PAPEL,
  conferirCacheNaRede,
  diaEmBrasilia,
  fotoDoCache,
  gruposPorFaixa,
  prepararSnapshot,
  raizDaFoto,
  ultimoSnapshotComValor,
  unidadesParaCotas,
  validarFoto,
  type Cache,
  type Endereco,
  type Foto,
} from "@hacklab/nucleo";

function variavel(nome: string): string {
  const valor = process.env[nome]?.trim();
  if (!valor) throw new Error(`falta a variável ${nome} no .env (ver .env.example)`);
  return valor;
}

/** Redes locais de teste (Anvil, Hardhat): não têm bloco final de verdade. */
const REDES_LOCAIS = new Set([31337, 1337]);

/**
 * O que já foi para a rede, para a mensagem de erro dizer a verdade. "NÃO publicou nada" só é
 * dito enquanto nenhuma transação foi enviada; depois disso, cada passo atualiza este texto.
 */
let situacao: string | null = null;

async function principal(): Promise<void> {
  const publicar = process.argv.includes("--publicar");
  const semValor = process.argv.includes("--sem-valor");
  const mesmoBloco = process.argv.includes("--mesmo-bloco");
  const mesmoDia = process.argv.includes("--mesmo-dia");
  const aceitarData = process.argv.includes("--aceitar-data-do-valor");
  const arquivoDoCache = process.env["CACHE_ARQUIVO"]?.trim() || fileURLToPath(new URL("../web/public/cache.json", import.meta.url));
  const pastaDasFotos = process.env["FOTOS_PASTA"]?.trim() || fileURLToPath(new URL("../web/public/fotos", import.meta.url));
  if (!existsSync(arquivoDoCache)) throw new Error(`não achei o cache em ${arquivoDoCache}: rode o indexador antes`);
  const cache = JSON.parse(readFileSync(arquivoDoCache, "utf8")) as Cache;
  // O site guarda um marcador nesse caminho ({ semDados: true }) até o indexador gravar o cache real.
  if (!cache.rede || !cache.contratos || !Array.isArray(cache.eventos) || !cache.carteiras) {
    throw new Error(`o arquivo ${arquivoDoCache} ainda não é um cache do indexador: rode o indexador antes`);
  }

  // O cache e o ambiente falam dos mesmos contratos? O valor publicado num contrato que o cache e
  // o site não leem fica perdido, e a transação não volta.
  const chainId = Number(variavel("CHAIN_ID"));
  const cadeados = variavel("CADEADOS_ADDRESS").toLowerCase() as Endereco;
  if (cache.rede.chainId !== chainId || cache.contratos.cadeados.toLowerCase() !== cadeados) {
    throw new Error("o cache é de outra rede ou de outro contrato Cadeados: rode o indexador com este .env");
  }
  // AprovacaoGestora (ADR 0028): com APROVACAO_ADDRESS no .env, a foto só pode sair de um cache que
  // leu esse contrato; senão entrariam cadeados que a gestora não aprovou ou revogou.
  const aprovacaoDoAmbiente = process.env["APROVACAO_ADDRESS"]?.trim().toLowerCase();
  if (aprovacaoDoAmbiente && cache.contratos.aprovacao?.toLowerCase() !== aprovacaoDoAmbiente) {
    throw new Error("o .env tem APROVACAO_ADDRESS e o cache não leu esse contrato: rode o indexador com este .env");
  }
  for (const [nome, doCache] of [["COTA_TOKEN_ADDRESS", cache.contratos.cotaToken], ["VALOR_COTA_ADDRESS", cache.contratos.valorCota]] as const) {
    const doAmbiente = process.env[nome]?.trim().toLowerCase();
    if (doAmbiente && doAmbiente !== doCache.toLowerCase()) {
      throw new Error(`${nome} no ambiente (${doAmbiente}) não é o contrato do cache (${doCache}): rode o indexador com este .env`);
    }
  }
  const valorCota = cache.contratos.valorCota.toLowerCase() as Endereco;

  const esperaSegundos = Number(process.env["ESPERA_RECIBO_SEGUNDOS"]?.trim() || "600");
  if (!Number.isFinite(esperaSegundos) || esperaSegundos <= 0) throw new Error("ESPERA_RECIBO_SEGUNDOS precisa ser um número maior que zero");

  // Enviar: um RPC só, com a espera no 429 (scripts/rpc.ts). Ler: principal e reserva, com novas tentativas
  // também para os erros passageiros que não são 429 (scripts/rpc-tolerante.ts). Falha em tudo continua erro.
  const transporte = transporteDosComandos(variavel("SEPOLIA_RPC_URL"));
  // O transporte de leitura confere o chainId de cada RPC antes de usá-lo e descarta o de outra rede
  // (revisão de 01/12: um getBlock vindo de uma reserva de outra rede daria a data errada no ValorCota).
  const leitura = transporteTolerante([variavel("SEPOLIA_RPC_URL"), process.env["SEPOLIA_RPC_URL_RESERVA"]?.trim() ?? ""], chainId, {
    avisar: (texto) => console.log(`snapshot: AVISO: ${texto}`),
  });
  const publico = createPublicClient({ transport: leitura, cacheTime: 0 });
  if ((await publico.getChainId()) !== chainId) throw new Error(`o RPC não está na rede ${chainId}`);

  // O contrato exige que o bloco da foto já tenha passado.
  const ponta = await publico.getBlockNumber();
  const blocoDoCache = BigInt(cache.blocoFinal);
  if (blocoDoCache >= ponta) {
    throw new Error(`o bloco da foto (${cache.blocoFinal}) ainda é a ponta da rede (${ponta}): espere mais um bloco`);
  }

  // O bloco da foto precisa ser FINAL. O indexador já lê só até o bloco final, mas com a variável
  // CONFIRMACOES ele vai além, e o cache não guarda como foi lido: a conferência é feita aqui,
  // onde o passo sem volta acontece.
  if (REDES_LOCAIS.has(chainId)) {
    console.log("snapshot: rede local de teste, sem bloco final: essa conferência não se aplica");
  } else {
    let final: bigint | null;
    try {
      final = (await publico.getBlock({ blockTag: "finalized" })).number;
    } catch {
      final = null; // o RPC não informa: vale a margem de blocos, como no indexador
    }
    const limite = final ?? ponta - BigInt(MARGEM_SEM_FINALIZADO_PADRAO);
    if (blocoDoCache > limite) {
      throw new Error(
        `o bloco da foto (${cache.blocoFinal}) ainda não é final: ` +
          (final === null ? `o RPC não informa o bloco final, e a margem é de ${MARGEM_SEM_FINALIZADO_PADRAO} blocos (ponta ${ponta})` : `o último bloco final é o ${final}`) +
          ". Espere, ou apague o cache e rode o indexador sem a variável CONFIRMACOES",
      );
    }
  }
  const bloco = await publico.getBlock({ blockNumber: blocoDoCache });
  const dataISO = diaEmBrasilia(Number(bloco.timestamp));

  // O cache é o retrato fiel daquele bloco? Relê da rede tudo o que decide a foto.
  const diferencas = await conferirCacheNaRede(publico, cache);
  if (diferencas.length > 0) {
    for (const d of diferencas.slice(0, 20)) {
      console.error(`  ${d.campo}${d.carteira ? ` da carteira ${d.carteira}` : ""}: no cache ${d.noCache}, na rede ${d.naRede}`);
    }
    throw new Error(
      `o cache não é o retrato do bloco ${cache.blocoFinal} (${diferencas.length} diferenças): apague o cache e rode o indexador de novo`,
    );
  }
  console.log(`snapshot: cache conferido com a rede no bloco ${cache.blocoFinal} (total de cotas, saldo, cadeado e bloqueio de ${Object.keys(cache.carteiras).length} carteiras)`);

  let p = await prepararSnapshot({ leitor: publico, cadeados, cache, dataISO });
  let [snapshotId, raiz, blocoDaFoto, nFolhas] = p.argumentos;

  // A foto anterior é deste mesmo bloco? Ou é ESTA foto, já publicada numa rodada que parou no
  // meio (aí retomamos o que faltou), ou é engano: publicar duas vezes sem rodar o indexador.
  let retomada = false;
  if (snapshotId > 1n) {
    const anterior = (await publico.readContract({ address: cadeados, abi: ABI_CADEADOS, functionName: "raizDe", args: [snapshotId - 1n] })) as readonly [Hex, bigint, number];
    if (anterior[1] === blocoDaFoto) {
      const mesma = await fotoDoCache(cache, { snapshotId: Number(snapshotId - 1n), dataISO });
      const jaPublicada = mesma.raizHex.toLowerCase() === anterior[0].toLowerCase() && mesma.foto.folhas.length === anterior[2];
      if (jaPublicada && !mesmoBloco) {
        retomada = true;
        p = { ...mesma, argumentos: [snapshotId - 1n, mesma.raizHex as Hex, blocoDaFoto, mesma.foto.folhas.length] };
        [snapshotId, raiz, blocoDaFoto, nFolhas] = p.argumentos;
        console.log(`snapshot: a foto ${snapshotId} JÁ ESTÁ PUBLICADA com esta mesma raiz. Retomando só o que faltou.`);
      } else if (!mesmoBloco) {
        throw new Error(`a foto ${snapshotId - 1n} já é do bloco ${blocoDaFoto}: rode o indexador para avançar (ou use --mesmo-bloco)`);
      }
    }
  }

  // Uma foto por dia: a foto anterior é do mesmo dia em Brasília? Uma segunda foto no mesmo dia
  // deslocaria a tabela dia → foto do roteiro (revisão de 01/12). Na retomada, a "anterior" é esta mesma.
  if (snapshotId > 1n && !retomada) {
    const [, blocoAnterior] = (await publico.readContract({ address: cadeados, abi: ABI_CADEADOS, functionName: "raizDe", args: [snapshotId - 1n] })) as readonly [Hex, bigint, number];
    const diaAnterior = diaEmBrasilia(Number((await publico.getBlock({ blockNumber: blocoAnterior })).timestamp));
    if (diaAnterior === dataISO) {
      if (!mesmoDia) {
        throw new Error(
          `a foto ${snapshotId - 1n} já é do dia ${dataISO} (dia em Brasília do bloco ${blocoAnterior}), o mesmo desta: uma segunda foto no mesmo dia ` +
            "desloca a tabela dia → foto do roteiro. Espere o dia seguinte; se for mesmo uma segunda foto hoje, use --mesmo-dia",
        );
      }
      console.log(`  AVISO: --mesmo-dia: a foto ${snapshotId - 1n} também é do dia ${dataISO}`);
    }
  }

  console.log(`snapshot: foto ${snapshotId}, bloco ${blocoDaFoto}, data ${dataISO} (dia em Brasília), ${nFolhas} cadeados`);
  console.log(`  raiz: ${raiz}`);
  const total = p.foto.folhas.reduce((soma, [, saldo]) => soma + BigInt(saldo), 0n);
  console.log(`  soma dos saldos na foto: ${unidadesParaCotas(total, cache.decimals)} cotas`);
  const totalDeCotas = Object.values(cache.carteiras).reduce((soma, c) => soma + BigInt(c.saldoOnChain), 0n);
  console.log(`  total de cotas do contrato nesse bloco: ${unidadesParaCotas(totalDeCotas, cache.decimals)} cotas`);
  const motivos = new Map<string, number>();
  for (const f of p.fora) motivos.set(f.motivo, (motivos.get(f.motivo) ?? 0) + 1);
  console.log(`  ficaram fora: ${p.fora.length} carteiras${p.fora.length ? ` (${[...motivos].map(([m, n]) => `${n} ${m}`).join(", ")})` : ""}`);
  if (nFolhas < GRUPO_MINIMO_DE_ANONIMATO) {
    console.log(`  AVISO: menos de ${GRUPO_MINIMO_DE_ANONIMATO} cadeados na foto. Qualquer comprovante desta foto terá privacidade fraca.`);
  }

  // Preço e câmbio. O ValorCota anda em fila, como o Cadeados: os dois precisam ficar no mesmo número.
  const textoPreco = process.env["PRECO_COTA_USD6"]?.trim();
  const textoCambio = process.env["CAMBIO_BRL_POR_USD6"]?.trim();
  let informado: { preco: bigint; cambio: bigint } | undefined;
  if (textoPreco || textoCambio) {
    if (!textoPreco || !textoCambio || !/^[1-9]\d*$/.test(textoPreco) || !/^[1-9]\d*$/.test(textoCambio)) {
      throw new Error("PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6 precisam vir juntos, como inteiros maiores que zero (6 casas)");
    }
    informado = { preco: BigInt(textoPreco), cambio: BigInt(textoCambio) };
    if (informado.preco >= 2n ** 128n || informado.cambio >= 2n ** 128n) throw new Error("PRECO_COTA_USD6 ou CAMBIO_BRL_POR_USD6 grande demais");
  }
  const comValor = BigInt(await ultimoSnapshotComValor(publico, valorCota));
  let valorAPublicar: { preco: bigint; cambio: bigint } | undefined;
  let faltaValor = false;
  if (comValor >= snapshotId) {
    // O valor desta foto já está no ValorCota (rodada anterior, ou publicado à mão).
    const [dataDoValor] = (await publico.readContract({ address: valorCota, abi: ABI_VALOR_COTA_LEITURA, functionName: "valorDe", args: [snapshotId, 1] })) as readonly [string, bigint, bigint];
    console.log(`  valor da foto: já publicado no ValorCota, com a data ${dataDoValor}${informado ? " (o preço e o câmbio do ambiente foram ignorados; para mudar, use ValorCota.corrigir)" : ""}`);
    if (dataDoValor !== dataISO && !retomada && !aceitarData) {
      throw new Error(
        `o ValorCota já tem o valor da foto ${snapshotId} com a data ${dataDoValor}, e o bloco da foto é do dia ${dataISO}. ` +
          "A data do valor não se corrige. Confira; para publicar a raiz mesmo assim, use --aceitar-data-do-valor",
      );
    }
    if (dataDoValor !== dataISO) console.log(`  AVISO: a data do valor (${dataDoValor}) é diferente da data da foto (${dataISO})`);
  } else if (comValor < snapshotId - 1n) {
    throw new Error(
      `o ValorCota só tem valor até a foto ${comValor}, e esta é a foto ${snapshotId}: falta o valor da foto ${comValor + 1n}. ` +
        "Os dois contratos andam em fila; publique o valor que falta antes (docs/entrega/rodar-na-sepolia.md)",
    );
  } else if (informado) {
    valorAPublicar = informado;
    console.log(
      `  valor da foto (FICTÍCIO): cota a US$ ${unidadesParaCotas(informado.preco, 6)}, câmbio a R$ ${unidadesParaCotas(informado.cambio, 6)} por dólar`,
    );
    // Grupo de anonimato por faixa de valor: foto com muitos cadeados ainda pode ter pouca gente acima de um valor alto.
    for (const g of gruposPorFaixa(p.foto, { precoCotaUSD6: informado.preco, cambioBRLporUSD6: informado.cambio })) {
      const rotulo = `${g.estrito ? "mais de" : "pelo menos"} R$ ${unidadesParaCotas(g.valorBRL6, 6)}`;
      console.log(`  grupo de anonimato para ${rotulo}: ${g.cadeados} cadeados${g.pequeno ? `  AVISO: menos de ${GRUPO_MINIMO_DE_ANONIMATO}, privacidade fraca nessa faixa` : ""}`);
    }
  } else {
    faltaValor = true;
    console.log("  valor da foto: NÃO informado (PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6)");
  }

  // Quem vai assinar tem o papel nos dois contratos e moeda para o gás? Só com a chave no ambiente.
  const chave = (process.env["ADMIN_PRIVATE_KEY"]?.trim() || process.env["DEPLOYER_PRIVATE_KEY"]?.trim()) as Hex | undefined;
  const conta = chave ? privateKeyToAccount(chave) : undefined;
  if (conta) {
    const temPapel = (address: Endereco) => publico.readContract({ address, abi: ABI_CADEADOS, functionName: "hasRole", args: [PAPEL.ADMIN, conta.address] }) as Promise<boolean>;
    const [noCadeados, noValor, saldo] = [await temPapel(cadeados), await temPapel(valorCota), await publico.getBalance({ address: conta.address })];
    console.log(`  quem publica: ${conta.address} (ADMIN no Cadeados: ${noCadeados ? "sim" : "NÃO"}; no ValorCota: ${noValor ? "sim" : "NÃO"}; saldo: ${formatEther(saldo)} ETH de teste)`);
    if (!noCadeados && !retomada) throw new Error(`a carteira ${conta.address} não tem o papel ADMIN no Cadeados`);
    if (!noValor && valorAPublicar) throw new Error(`a carteira ${conta.address} não tem o papel ADMIN no ValorCota: a raiz seria publicada e o valor não`);
  } else {
    console.log("  quem publica: sem ADMIN_PRIVATE_KEY nem DEPLOYER_PRIVATE_KEY no ambiente (o ensaio não conferiu o papel nem o saldo)");
  }

  const arquivoDaFoto = `${pastaDasFotos}/${snapshotId}.json`;
  const copiaDoCache = `${pastaDasFotos}/${snapshotId}.cache.json`;
  const fotoNoDisco = await fotoGravada(arquivoDaFoto, p.foto, raiz);

  if (!publicar) {
    if (retomada) {
      const semTx = fotoNoDisco && !temTxRaiz(arquivoDaFoto);
      console.log(
        `  falta: ${[!fotoNoDisco && "gravar a foto", semTx && "acrescentar o txRaiz à foto", valorAPublicar && "publicar o valor", faltaValor && "informar e publicar o valor"].filter(Boolean).join("; ") || "nada"}`,
      );
    }
    console.log("snapshot: ENSAIO. Nada foi gravado nem publicado. Para publicar: npm run snapshot -w scripts -- --publicar");
    return;
  }
  if (faltaValor && !retomada && !semValor) {
    throw new Error("sem preço e câmbio, a foto ficaria sem valor em reais: informe PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6, ou use --sem-valor para publicar só a raiz");
  }
  if (!conta) throw new Error("falta a variável ADMIN_PRIVATE_KEY (ou DEPLOYER_PRIVATE_KEY) no .env");
  // As transações vão SÓ pelo principal: a leitura pode ter descartado o principal e seguido pela reserva.
  const redeDoEnvio = await createPublicClient({ transport: transporte }).getChainId();
  if (redeDoEnvio !== chainId) {
    throw new Error(`o RPC de envio (SEPOLIA_RPC_URL) está na rede ${redeDoEnvio}, e a esperada é a ${chainId}: confira CHAIN_ID e SEPOLIA_RPC_URL`);
  }
  const carteira = createWalletClient({ account: conta, transport: transporte });
  const esperar = (hash: Hex) => publico.waitForTransactionReceipt({ hash, timeout: esperaSegundos * 1000 });

  // Ensaia as duas transações ANTES de enviar a primeira: papel, sequência, formato da data e
  // limites dos números são conferidos pelo próprio contrato. O ValorCota não depende do Cadeados.
  const pedidoDaRaiz = retomada
    ? null
    : (await publico.simulateContract({ account: conta, address: cadeados, abi: ABI_CADEADOS, functionName: "publicarRaiz", args: p.argumentos })).request;
  const pedidoDoValor = valorAPublicar
    ? (
        await publico.simulateContract({
          account: conta,
          address: valorCota,
          abi: ABI_VALOR_COTA_LEITURA,
          functionName: "publicar",
          args: [snapshotId, dataISO, valorAPublicar.preco, valorAPublicar.cambio],
        })
      ).request
    : null;

  // Grava a foto e uma cópia do cache usado (para qualquer pessoa refazer a foto linha a linha
  // depois: o cache.json segue andando, e o deste bloco não dá para gerar de novo).
  mkdirSync(pastaDasFotos, { recursive: true });
  const desfazerFoto = gravarComVolta(arquivoDaFoto, JSON.stringify(p.foto, null, 2) + "\n", fotoNoDisco);
  const desfazerCopia =
    retomada && existsSync(copiaDoCache) ? () => {} : gravarComVolta(copiaDoCache, readFileSync(arquivoDoCache, "utf8"), false);
  const lerPublicada = () =>
    publico.readContract({ address: cadeados, abi: ABI_CADEADOS, functionName: "raizDe", args: [snapshotId] }) as Promise<readonly [Hex, bigint, number]>;

  if (pedidoDaRaiz) {
    // Gás estimado aqui, com a ABI inteira (o pedido que volta do simulateContract só traz a função, e a
    // recusa sairia sem nome) e com a margem do setup (25%, ADR 0026). Recusa nesta estimativa: nada foi enviado NESTA rodada.
    let gasDaRaiz: bigint;
    try {
      gasDaRaiz = limiteComMargem(await publico.estimateContractGas({ ...pedidoDaRaiz, abi: ABI_CADEADOS, account: conta }));
    } catch (erro) {
      if (fotoNoDisco) {
        // Uma rodada anterior gravou esta mesma foto e pode ter enviado a raiz, que ainda não entrou num
        // bloco (o contrato a enxerga no estado pendente). Não é "NÃO publicou nada": rodar o indexador
        // agora faria a foto do disco deixar de bater com a raiz que vai entrar.
        situacao = `nada foi enviado nesta rodada, porque o contrato recusaria a raiz${entreParenteses(nomeDaRecusa(erro))}. Uma rodada anterior gravou esta mesma foto em ${arquivoDaFoto} e pode ter enviado a transação da raiz, que ainda não entrou num bloco`;
      } else {
        desfazerFoto();
        desfazerCopia();
      }
      throw erro;
    }
    let hash: Hex;
    try {
      hash = await carteira.writeContract({ ...pedidoDaRaiz, abi: ABI_CADEADOS, gas: gasDaRaiz, chain: null });
    } catch (erro) {
      // O envio pode ter chegado à rede mesmo com erro na resposta: não dá para afirmar que não foi.
      situacao = `o envio da transação da RAIZ da foto ${snapshotId} falhou, e não dá para saber se ela chegou à rede. A foto ficou em ${arquivoDaFoto}`;
      throw erro;
    }
    situacao = `a transação da RAIZ da foto ${snapshotId} foi enviada (${hash}) e ainda não foi confirmada. A foto ficou em ${arquivoDaFoto}`;
    const recibo = await esperar(hash);
    if (recibo.status === "success") {
      console.log(`snapshot: raiz publicada na transação ${hash}`);
      // A foto pública guarda o hash da transação (txRaiz, seção 6.3): o /verificar leva direto a ela.
      // Campo opcional, fora da árvore: validarFoto e raizDaFoto o ignoram.
      writeFileSync(arquivoDaFoto, JSON.stringify({ ...p.foto, txRaiz: hash }, null, 2) + "\n");
    } else if ((await lerPublicada())[0].toLowerCase() === raiz.toLowerCase()) {
      // Recusada porque OUTRA transação (de uma rodada anterior que parecia perdida) publicou esta mesma foto antes.
      console.log(`snapshot: a transação ${hash} foi recusada porque a foto ${snapshotId} já tinha sido publicada, com esta mesma raiz, por uma transação anterior`);
    } else {
      // Recusada dentro de um bloco, e a foto não está no contrato: com certeza nada foi publicado.
      desfazerFoto();
      desfazerCopia();
      situacao = null;
      throw new Error(`a transação da raiz (${hash}) entrou num bloco e foi recusada pelo contrato`);
    }
  }
  situacao = `a RAIZ da foto ${snapshotId} ESTÁ PUBLICADA, e a foto está em ${arquivoDaFoto}`;

  // Lê de volta do contrato: o que ficou publicado é o que foi gravado no arquivo?
  const publicada = await lerPublicada();
  if (publicada[0].toLowerCase() !== raiz.toLowerCase() || publicada[1] !== blocoDaFoto || publicada[2] !== nFolhas) {
    throw new Error("o que o contrato guarda para esta foto (raiz, bloco ou quantidade de linhas) é diferente do que foi gravado no arquivo");
  }
  console.log(`snapshot: foto gravada em ${arquivoDaFoto} (cache usado: ${copiaDoCache})`);
  // Retomada, ou raiz publicada por uma transação de rodada anterior: a foto pode ter ficado sem o
  // txRaiz (o processo caiu entre o recibo e a gravação). Procura a transação pelo evento e acrescenta.
  await acrescentarTxRaiz(publico, cadeados, arquivoDaFoto, snapshotId, raiz, blocoDaFoto);

  if (!pedidoDoValor) {
    if (faltaValor) {
      console.log(`snapshot: FALTA publicar o preço e o câmbio da foto ${snapshotId}. Rode este comando de novo, SEM rodar o indexador, com PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6`);
    }
    return;
  }
  let gasDoValor: bigint;
  try {
    gasDoValor = limiteComMargem(await publico.estimateContractGas({ ...pedidoDoValor, abi: ABI_VALOR_COTA_LEITURA, account: conta }));
  } catch (erro) {
    situacao += `. A transação do VALOR não foi enviada nesta rodada, porque o contrato a recusaria${entreParenteses(nomeDaRecusa(erro))}; se uma rodada anterior a enviou, ela ainda pode entrar num bloco`;
    throw erro;
  }
  let hashDoValor: Hex;
  try {
    hashDoValor = await carteira.writeContract({ ...pedidoDoValor, abi: ABI_VALOR_COTA_LEITURA, gas: gasDoValor, chain: null });
  } catch (erro) {
    situacao += `. O envio da transação do VALOR falhou, e não dá para saber se ela chegou à rede`;
    throw erro;
  }
  const comRaiz = situacao;
  situacao = `${comRaiz}. A transação do VALOR foi enviada (${hashDoValor}) e ainda não foi confirmada`;
  const reciboDoValor = await esperar(hashDoValor);
  if (reciboDoValor.status !== "success") {
    // Pode ter sido recusada porque uma transação anterior já publicou o valor desta foto.
    const [dataLida, precoLido, cambioLido] = (await publico.readContract({ address: valorCota, abi: ABI_VALOR_COTA_LEITURA, functionName: "valorDe", args: [snapshotId, 1] })) as readonly [string, bigint, bigint];
    if (dataLida !== dataISO || precoLido !== valorAPublicar!.preco || cambioLido !== valorAPublicar!.cambio) {
      situacao = `${comRaiz}. O VALOR desta rodada NÃO foi publicado${dataLida ? ` (o ValorCota tem para esta foto: data ${dataLida}, preço ${precoLido}, câmbio ${cambioLido})` : ""}`;
      throw new Error(`a transação do valor (${hashDoValor}) entrou num bloco e foi recusada pelo contrato`);
    }
    console.log(`snapshot: a transação ${hashDoValor} foi recusada porque o valor da foto ${snapshotId} já tinha sido publicado, igual, por uma transação anterior`);
  } else {
    console.log(`snapshot: valor da foto ${snapshotId} publicado na transação ${hashDoValor}`);
  }
  situacao = null;
}

/** Blocos por consulta de eventos na busca do txRaiz (o thirdweb aceita até 1.000) e quantas consultas, no máximo. */
const FAIXA_DA_BUSCA = 1000n;
const CONSULTAS_DA_BUSCA = 100;

/** A foto no disco já tem um txRaiz? Arquivo ilegível conta como "não". */
function temTxRaiz(arquivo: string): boolean {
  try {
    const t = (JSON.parse(readFileSync(arquivo, "utf8")) as { txRaiz?: unknown }).txRaiz;
    return typeof t === "string" && t !== "";
  } catch {
    return false;
  }
}

/**
 * Acrescenta o txRaiz (seção 6.3) à foto do disco que não o tem: busca o evento RaizPublicada daquela
 * foto (snapshotId é indexado) em faixas, a partir do bloco da foto (a raiz só pode ser publicada
 * depois dele). Nunca apaga nem troca um txRaiz que já existe. Não achou: avisa e segue, sem falhar.
 */
async function acrescentarTxRaiz(
  publico: ReturnType<typeof createPublicClient>,
  cadeados: Endereco,
  arquivo: string,
  snapshotId: bigint,
  raiz: Hex,
  blocoDaFoto: bigint,
): Promise<void> {
  if (temTxRaiz(arquivo)) return;
  let achado: Hex | null = null;
  let porque = "";
  let ultimoLido = blocoDaFoto - 1n;
  try {
    const ponta = await publico.getBlockNumber();
    for (let de = blocoDaFoto, consulta = 0; de <= ponta && consulta < CONSULTAS_DA_BUSCA && achado === null; de += FAIXA_DA_BUSCA, consulta++) {
      const ate = de + FAIXA_DA_BUSCA - 1n < ponta ? de + FAIXA_DA_BUSCA - 1n : ponta;
      const logs = await publico.getContractEvents({ address: cadeados, abi: ABI_CADEADOS, eventName: "RaizPublicada", args: { snapshotId }, fromBlock: de, toBlock: ate, strict: true });
      for (const log of logs) {
        if (!log.removed && log.args.snapshotId === snapshotId && log.args.raiz.toLowerCase() === raiz.toLowerCase() && log.args.bloco === blocoDaFoto) {
          achado = log.transactionHash;
          break;
        }
      }
      ultimoLido = ate;
    }
    if (achado === null) porque = ` nos blocos ${blocoDaFoto} a ${ultimoLido}`;
  } catch (erro) {
    const curto = (erro as { shortMessage?: unknown }).shortMessage;
    porque = `: a busca de eventos falhou (${typeof curto === "string" ? curto : erro instanceof Error ? (erro.message.split("\n")[0] ?? "") : String(erro)})`;
  }
  if (achado === null) {
    console.log(
      `snapshot: AVISO: não achei a transação da raiz da foto ${snapshotId} (evento RaizPublicada)${porque}. A foto segue sem o txRaiz; ` +
        "a raiz está publicada, e rodar este comando de novo mais tarde tenta outra vez",
    );
    return;
  }
  // Relê o arquivo agora e só acrescenta o campo: o resto da foto fica como está.
  const naFoto = JSON.parse(readFileSync(arquivo, "utf8")) as Record<string, unknown>;
  writeFileSync(arquivo, JSON.stringify({ ...naFoto, txRaiz: achado }, null, 2) + "\n");
  console.log(`snapshot: txRaiz acrescentado à foto ${snapshotId}: ${achado} (achado pelo evento RaizPublicada)`);
}

/** O arquivo da foto já existe com a mesma raiz e os mesmos dados de cabeçalho? Arquivo ilegível conta como "não". */
async function fotoGravada(arquivo: string, foto: Foto, raiz: Hex): Promise<boolean> {
  if (!existsSync(arquivo)) return false;
  try {
    const lida = validarFoto(JSON.parse(readFileSync(arquivo, "utf8")));
    const raizLida = await raizDaFoto(lida);
    return raizLida === BigInt(raiz) && lida.snapshotId === foto.snapshotId && lida.bloco === foto.bloco && lida.dataISO === foto.dataISO;
  } catch {
    return false;
  }
}

/**
 * Grava o arquivo e devolve como desfazer: volta o conteúdo que havia, ou apaga se não havia nada.
 * Desfazer só é chamado quando é CERTO que a transação não publicou (foi recusada dentro de um bloco).
 */
function gravarComVolta(arquivo: string, conteudo: string, jaEstavaCerto: boolean): () => void {
  if (jaEstavaCerto) return () => {};
  const antes = existsSync(arquivo) ? readFileSync(arquivo) : null;
  writeFileSync(arquivo, conteudo);
  return () => {
    if (antes === null) rmSync(arquivo, { force: true });
    else writeFileSync(arquivo, antes);
  };
}

function entreParenteses(texto: string | undefined): string {
  return texto ? ` (${texto})` : "";
}

principal().catch((erro: unknown) => {
  // Erro do viem vem com várias linhas técnicas: fica só a primeira, que diz o motivo, mais o nome da
  // recusa do contrato, quando houver (ela não aparece na primeira linha).
  const curto = (erro as { shortMessage?: unknown }).shortMessage;
  const primeira = typeof curto === "string" ? curto : erro instanceof Error ? (erro.message.split("\n")[0] ?? "") : String(erro);
  const recusa = nomeDaRecusa(erro);
  const mensagem = recusa && !primeira.includes(recusa) ? `${primeira} O contrato recusou: ${recusa}.` : primeira;
  if (situacao === null) {
    console.error(`snapshot: NÃO publicou nada. ${mensagem}`);
  } else {
    console.error(`snapshot: PAROU NO MEIO. ${mensagem}`);
    console.error(`snapshot: SITUAÇÃO: ${situacao}.`);
    console.error("snapshot: NÃO rode o indexador agora. Espere um minuto e rode este mesmo comando de novo: ele confere o que já está publicado e termina só o que faltou.");
  }
  process.exitCode = 1;
});
