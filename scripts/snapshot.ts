// Snapshot: monta a foto do dia a partir do cache do indexador, grava
// web/public/fotos/<id>.json e publica a raiz no contrato Cadeados (seções 5.2 e 6.3, ADR 0023).
// Dono: C (Murilo). A lógica está em nucleo/src/snapshot.ts e nucleo/src/cadeados-rede.ts.
//
// Uso:
//   npm run indexador -w scripts                 (antes: a foto sai do cache.json)
//   npm run snapshot -w scripts                  ensaio: mostra a foto e NÃO publica nada
//   npm run snapshot -w scripts -- --publicar    grava a foto e publica a raiz
//   (--mesmo-bloco permite uma segunda foto do mesmo bloco da anterior; em geral é engano)
//
// UMA FOTO PUBLICADA NÃO SE CORRIGE: só a foto seguinte a substitui. Por isso o padrão é o
// ensaio, e a foto só sai de um bloco que não muda mais (o cache do indexador vai até o bloco
// finalizado). Confira o ensaio antes de publicar.
//
// Variáveis (.env): CHAIN_ID, SEPOLIA_RPC_URL, CADEADOS_ADDRESS e, para publicar,
//   ADMIN_PRIVATE_KEY (ou DEPLOYER_PRIVATE_KEY, se quem publicou os contratos é o ADMIN).
//   A chave nunca é impressa nem gravada.
// Opcionais: CACHE_ARQUIVO (padrão web/public/cache.json), FOTOS_PASTA (padrão web/public/fotos).
//
// Preço e câmbio da foto (contrato ValorCota): com PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6 no
// ambiente (inteiros com 6 casas: 10200000 é US$ 10,20; 5000000 é R$ 5,00), o snapshot publica
// também o valor da foto, logo depois da raiz, com a mesma data. Precisa de VALOR_COTA_ADDRESS.
// Sem as duas variáveis, publica só a raiz e avisa que falta o valor. PREÇO E CÂMBIO SÃO FICTÍCIOS.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  ABI_CADEADOS,
  ABI_VALOR_COTA_LEITURA,
  GRUPO_MINIMO_DE_ANONIMATO,
  auditarFoto,
  diaEmBrasilia,
  gruposPorFaixa,
  prepararSnapshot,
  ultimoSnapshotComValor,
  unidadesParaCotas,
  type Cache,
  type Endereco,
} from "@hacklab/nucleo";

function variavel(nome: string): string {
  const valor = process.env[nome]?.trim();
  if (!valor) throw new Error(`falta a variável ${nome} no .env (ver .env.example)`);
  return valor;
}

async function principal(): Promise<void> {
  const publicar = process.argv.includes("--publicar");
  const arquivoDoCache = process.env["CACHE_ARQUIVO"]?.trim() || fileURLToPath(new URL("../web/public/cache.json", import.meta.url));
  const pastaDasFotos = process.env["FOTOS_PASTA"]?.trim() || fileURLToPath(new URL("../web/public/fotos", import.meta.url));
  if (!existsSync(arquivoDoCache)) throw new Error(`não achei o cache em ${arquivoDoCache}: rode o indexador antes`);
  const cache = JSON.parse(readFileSync(arquivoDoCache, "utf8")) as Cache;
  // O site guarda um marcador nesse caminho ({ semDados: true }) até o indexador gravar o cache real.
  if (!cache.rede || !cache.contratos || !Array.isArray(cache.eventos)) {
    throw new Error(`o arquivo ${arquivoDoCache} ainda não é um cache do indexador: rode o indexador antes`);
  }

  const chainId = Number(variavel("CHAIN_ID"));
  const cadeados = variavel("CADEADOS_ADDRESS").toLowerCase() as Endereco;
  if (cache.rede.chainId !== chainId || cache.contratos.cadeados.toLowerCase() !== cadeados) {
    throw new Error("o cache é de outra rede ou de outro contrato Cadeados: rode o indexador com este .env");
  }

  const transporte = http(variavel("SEPOLIA_RPC_URL"), { timeout: 30_000 });
  const publico = createPublicClient({ transport: transporte, cacheTime: 0 });
  if ((await publico.getChainId()) !== chainId) throw new Error(`o RPC não está na rede ${chainId}`);

  // O contrato exige que o bloco da foto já tenha passado.
  const ponta = await publico.getBlockNumber();
  if (BigInt(cache.blocoFinal) >= ponta) {
    throw new Error(`o bloco da foto (${cache.blocoFinal}) ainda é a ponta da rede (${ponta}): espere mais um bloco`);
  }
  const bloco = await publico.getBlock({ blockNumber: BigInt(cache.blocoFinal) });
  const dataISO = diaEmBrasilia(Number(bloco.timestamp));

  const p = await prepararSnapshot({ leitor: publico, cadeados, cache, dataISO });
  const [snapshotId, raiz, blocoDaFoto, nFolhas] = p.argumentos;

  // O contrato aceita duas fotos do mesmo bloco, mas isso quase sempre é engano: publicar duas
  // vezes sem rodar o indexador no meio. Só passa com --mesmo-bloco.
  if (snapshotId > 1n && !process.argv.includes("--mesmo-bloco")) {
    const anterior = (await publico.readContract({ address: cadeados, abi: ABI_CADEADOS, functionName: "raizDe", args: [snapshotId - 1n] })) as readonly [Hex, bigint, number];
    if (anterior[1] === blocoDaFoto) {
      throw new Error(`a foto ${snapshotId - 1n} já é do bloco ${blocoDaFoto}: rode o indexador para avançar (ou use --mesmo-bloco)`);
    }
  }

  console.log(`snapshot: foto ${snapshotId}, bloco ${blocoDaFoto}, data ${dataISO} (dia em Brasília), ${nFolhas} cadeados`);
  console.log(`  raiz: ${raiz}`);
  const total = p.foto.folhas.reduce((soma, [, saldo]) => soma + BigInt(saldo), 0n);
  console.log(`  soma dos saldos na foto: ${unidadesParaCotas(total, cache.decimals)} cotas`);
  const motivos = new Map<string, number>();
  for (const f of p.fora) motivos.set(f.motivo, (motivos.get(f.motivo) ?? 0) + 1);
  console.log(`  ficaram fora: ${p.fora.length} carteiras${p.fora.length ? ` (${[...motivos].map(([m, n]) => `${n} ${m}`).join(", ")})` : ""}`);
  if (nFolhas < GRUPO_MINIMO_DE_ANONIMATO) {
    console.log(`  AVISO: menos de ${GRUPO_MINIMO_DE_ANONIMATO} cadeados na foto. Qualquer comprovante desta foto terá privacidade fraca.`);
  }

  // Preço e câmbio da foto, se vieram no ambiente. Tudo é conferido ANTES de publicar a raiz,
  // para não ficar uma foto com raiz e sem valor por causa de um número errado.
  const textoPreco = process.env["PRECO_COTA_USD6"]?.trim();
  const textoCambio = process.env["CAMBIO_BRL_POR_USD6"]?.trim();
  let valor: { contrato: Endereco; preco: bigint; cambio: bigint } | undefined;
  if (textoPreco || textoCambio) {
    if (!textoPreco || !textoCambio || !/^[1-9]\d*$/.test(textoPreco) || !/^[1-9]\d*$/.test(textoCambio)) {
      throw new Error("PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6 precisam vir juntos, como inteiros maiores que zero (6 casas)");
    }
    const contrato = variavel("VALOR_COTA_ADDRESS").toLowerCase() as Endereco;
    const comValor = await ultimoSnapshotComValor(publico, contrato);
    if (BigInt(comValor + 1) !== snapshotId) {
      throw new Error(
        `o ValorCota tem valor publicado até a foto ${comValor}, e esta é a foto ${snapshotId}: os dois contratos precisam andar juntos`,
      );
    }
    valor = { contrato, preco: BigInt(textoPreco), cambio: BigInt(textoCambio) };
    console.log(
      `  valor da foto (FICTÍCIO): cota a US$ ${unidadesParaCotas(valor.preco, 6)}, câmbio a R$ ${unidadesParaCotas(valor.cambio, 6)} por dólar`,
    );
    // Grupo de anonimato por faixa de valor: foto com muitos cadeados ainda pode ter pouca gente acima de um valor alto.
    for (const g of gruposPorFaixa(p.foto, { precoCotaUSD6: valor.preco, cambioBRLporUSD6: valor.cambio })) {
      const rotulo = `${g.estrito ? "mais de" : "pelo menos"} R$ ${unidadesParaCotas(g.valorBRL6, 6)}`;
      console.log(`  grupo de anonimato para ${rotulo}: ${g.cadeados} cadeados${g.pequeno ? `  AVISO: menos de ${GRUPO_MINIMO_DE_ANONIMATO}, privacidade fraca nessa faixa` : ""}`);
    }
  } else {
    console.log("  valor da foto: não informado (PRECO_COTA_USD6 e CAMBIO_BRL_POR_USD6); só a raiz será publicada");
  }

  // Conferência antes de publicar: a foto refeita a partir do cache precisa bater linha a linha.
  const auditoria = await auditarFoto({ foto: p.foto, raizPublicada: p.raiz, cache });
  if (!auditoria.aprovada) throw new Error("a foto não passou na própria auditoria; nada foi publicado");

  if (!publicar) {
    console.log("snapshot: ENSAIO. Nada foi gravado nem publicado. Para publicar: npm run snapshot -w scripts -- --publicar");
    return;
  }

  const chave = (process.env["ADMIN_PRIVATE_KEY"]?.trim() || variavel("DEPLOYER_PRIVATE_KEY")) as Hex;
  const conta = privateKeyToAccount(chave);
  const carteira = createWalletClient({ account: conta, transport: transporte });

  // Grava a foto antes de publicar. Se a publicação falhar, o arquivo é apagado; se o processo
  // cair no meio, rodar de novo regrava o mesmo número de foto.
  mkdirSync(pastaDasFotos, { recursive: true });
  const arquivoDaFoto = `${pastaDasFotos}/${snapshotId}.json`;
  writeFileSync(arquivoDaFoto, JSON.stringify(p.foto, null, 2) + "\n");
  try {
    const { request } = await publico.simulateContract({
      account: conta,
      address: cadeados,
      abi: ABI_CADEADOS,
      functionName: "publicarRaiz",
      args: p.argumentos,
    });
    const hash = await carteira.writeContract({ ...request, chain: null });
    const recibo = await publico.waitForTransactionReceipt({ hash });
    if (recibo.status !== "success") throw new Error(`a transação ${hash} foi recusada`);
    console.log(`snapshot: raiz publicada na transação ${hash}`);
  } catch (erro) {
    rmSync(arquivoDaFoto, { force: true });
    throw erro;
  }

  // Lê de volta do contrato: o que ficou publicado é o que foi gravado no arquivo?
  const publicada = (await publico.readContract({ address: cadeados, abi: ABI_CADEADOS, functionName: "raizDe", args: [snapshotId] })) as readonly [Hex, bigint, number];
  if (publicada[0].toLowerCase() !== raiz.toLowerCase()) throw new Error("a raiz lida do contrato é diferente da publicada");
  console.log(`snapshot: foto gravada em ${arquivoDaFoto}`);

  if (valor === undefined) {
    console.log(`snapshot: FALTA publicar o preço e o câmbio da foto ${snapshotId}, com a data ${dataISO}, no ValorCota`);
    return;
  }
  const { request } = await publico.simulateContract({
    account: conta,
    address: valor.contrato,
    abi: ABI_VALOR_COTA_LEITURA,
    functionName: "publicar",
    args: [snapshotId, dataISO, valor.preco, valor.cambio],
  });
  const hashDoValor = await carteira.writeContract({ ...request, chain: null });
  const reciboDoValor = await publico.waitForTransactionReceipt({ hash: hashDoValor });
  if (reciboDoValor.status !== "success") {
    throw new Error(`a raiz foi publicada, mas a transação do valor (${hashDoValor}) foi recusada: publique o valor da foto ${snapshotId} à parte`);
  }
  console.log(`snapshot: valor da foto ${snapshotId} publicado na transação ${hashDoValor}`);
}

principal().catch((erro: unknown) => {
  // Erro do viem vem com várias linhas técnicas: fica só a primeira, que diz o motivo.
  const curto = (erro as { shortMessage?: unknown }).shortMessage;
  const mensagem = typeof curto === "string" ? curto : erro instanceof Error ? erro.message.split("\n")[0] : String(erro);
  console.error(`snapshot: NÃO publicou. ${mensagem}`);
  process.exitCode = 1;
});
