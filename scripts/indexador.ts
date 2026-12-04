// Indexador: lê a rede com o nucleo/ e grava web/public/cache.json (seções 5.2 e 6.2, ADR 0026).
// Dono: C (Murilo). A lógica toda está em nucleo/src/indexar.ts; aqui só entram as variáveis
// de ambiente, a escolha do RPC e a gravação do arquivo.
//
// Uso: npm run indexador -w scripts        (lê o .env da raiz; ver .env.example)
// O RPC vem sempre do .env: SEPOLIA_RPC_URL e SEPOLIA_RPC_URL_RESERVA.
// Rede, contratos e bloco inicial vêm de UM destes dois lugares:
//   1. do .env: CHAIN_ID, EXPLORADOR_URL, COTA_TOKEN_ADDRESS, CADEADOS_ADDRESS,
//      VALOR_COTA_ADDRESS, BLOCO_INICIAL (APROVACAO_ADDRESS, opcional, ADR 0028) (e REDE_NOME, padrão "Sepolia"); ou,
//   2. se COTA_TOKEN_ADDRESS não estiver no .env, do arquivo web/public/enderecos.json, que o
//      script de setup grava:
//      { "rede": { "chainId", "nome", "explorador" },
//        "contratos": { "cotaToken", "cadeados", "valorCota" }, "blocoInicial" }
// Tentativas recusadas: lidas de web/public/tentativas-recusadas.json (lista no formato da
//   seção 6.2, gravada pelo setup) e conferidas campo a campo. O arquivo é a lista inteira: o que
//   sai dele sai do cache. Sem o arquivo, ficam as do cache anterior.
// Carteiras cadastradas: lidas de web/public/cadastradas.json, se existir (o setup grava
//   { chainId, cadastradas: [...] } com as carteiras da estrutura; só essa lista conta, e arquivo de
//   outra rede é recusado). Sem ela, vale só a regra "já recebeu emissão direta", que acusa
//   "destino sem cadastro" numa transferência entre duas carteiras da estrutura.
// Opcionais: TAMANHO_FAIXA (blocos por consulta; padrão 2000. Com o thirdweb, que aceita 1.000 e
//   limita as chamadas seguidas, use 1000 para não gastar chamada com faixa recusada);
//   CONFIRMACOES (número; sem ela, lê só até o bloco finalizado; no Anvil use 0). NÃO use em
//   rede de verdade: o cache passaria do bloco final, e o snapshot recusa foto de bloco que não é final;
//   CACHE_SAIDA, ENDERECOS_ARQUIVO, TENTATIVAS_ARQUIVO e CADASTRADAS_ARQUIVO (outros caminhos).
//
// Se o arquivo já existe para a mesma rede e os mesmos contratos, a leitura continua de onde
// parou e nada é duplicado. Se a leitura falhar, o arquivo antigo fica como estava.
// O histórico lido é conferido com o contrato (total de cotas, bloqueios, papéis). Se a
// continuação não fechar (cache anterior com evento a menos, ou com evento que a rede descartou),
// o indexador lê tudo de novo, do bloco inicial; se ainda assim não fechar, não grava nada.
// Cadeados e valores são lidos dos contratos a cada rodada, no mesmo bloco dos saldos.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient } from "viem";
import { cadastradasDoArquivo, comoParou } from "./indexador-apoio";
import { transporteDosComandos } from "./rpc";
import { ErroDeLeitura, indexar, lerTentativasRecusadas, type Cache, type Endereco, type SobreALeitura, type TentativaRecusada } from "@hacklab/nucleo";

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

/** Tentativas recusadas gravadas pelo setup, conferidas campo a campo. Sem o arquivo, valem as do cache anterior. */
function lerTentativas(anteriores: readonly TentativaRecusada[]): TentativaRecusada[] {
  const arquivo = process.env["TENTATIVAS_ARQUIVO"]?.trim() || publico("tentativas-recusadas.json");
  if (!existsSync(arquivo)) return lerTentativasRecusadas([...anteriores]);
  try {
    return lerTentativasRecusadas(JSON.parse(readFileSync(arquivo, "utf8")));
  } catch (erro) {
    throw new Error(`arquivo ${arquivo}: ${erro instanceof Error ? erro.message : String(erro)}`);
  }
}

/** As carteiras da estrutura, da lista que o setup grava (só a lista `cadastradas`, da mesma rede). */
function lerCadastradas(chainId: number): string[] {
  const arquivo = process.env["CADASTRADAS_ARQUIVO"]?.trim() || publico("cadastradas.json");
  if (!existsSync(arquivo)) return [];
  try {
    return cadastradasDoArquivo(JSON.parse(readFileSync(arquivo, "utf8")), chainId);
  } catch (erro) {
    throw new Error(`arquivo ${arquivo}: ${erro instanceof Error ? erro.message : String(erro)}`);
  }
}

/**
 * AprovacaoGestora (ADR 0028), opcional: com APROVACAO_ADDRESS no .env, o cache diz de cada cadeado se a
 * gestora aprovou, e o snapshot deixa de fora os não aprovados ou revogados. Sem ela, nada muda.
 */
function comAprovacao(implantacao: Implantacao): Implantacao {
  if (!process.env["APROVACAO_ADDRESS"]?.trim()) return implantacao;
  return { ...implantacao, contratos: { ...implantacao.contratos, aprovacao: endereco("APROVACAO_ADDRESS") } };
}

/** Os contratos de onde vêm os eventos. A AprovacaoGestora é lida a cada rodada e não muda a continuação. */
const contratosDosEventos = (c: Cache["contratos"]) => JSON.stringify({ cotaToken: c.cotaToken, cadeados: c.cadeados, valorCota: c.valorCota });

async function principal(): Promise<void> {
  const { rede, contratos, blocoInicial } = comAprovacao(lerImplantacao());
  const cadastradas = lerCadastradas(rede.chainId);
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
      lido.contratos !== undefined &&
      contratosDosEventos(lido.contratos) === contratosDosEventos(contratos);
    if (mesmo) anterior = lido;
    else console.log("indexador: o cache existente é de outra rede ou de outros contratos; lendo do início");
  }

  const tentativasRecusadas = lerTentativas(anterior?.tentativasRecusadas ?? []);
  if (confirmacoes !== "finalizado" && rede.chainId !== 31337 && rede.chainId !== 1337) {
    console.log(`indexador: AVISO: CONFIRMACOES=${confirmacoes} numa rede de verdade. O cache vai passar do bloco final, e o snapshot recusa foto de bloco que não é final.`);
  }

  let ultimoErro: unknown;
  for (const [i, url] of urls.entries()) {
    try {
      // cacheTime 0: o viem guarda o número do bloco por 4 s, e o indexador pode rodar logo depois do setup.
      const cliente = createPublicClient({ transport: transporteDosComandos(url), cacheTime: 0 });
      let sobre: SobreALeitura | undefined;
      const ler = (partida: Cache | undefined) =>
        indexar({
          cliente,
          rede,
          contratos,
          blocoInicial,
          geradoEm: new Date().toISOString().slice(0, 19) + "Z",
          ...(partida ? { anterior: partida } : {}),
          tentativasRecusadas,
          opcoesLeitura: { confirmacoes, ...(tamanhoFaixa === undefined ? {} : { tamanhoFaixa }) },
          opcoesAnomalias: { cadastradas },
          aoLer: (lido) => (sobre = lido),
        });
      const naoFecha = (c: Cache) => Object.values(c.carteiras).some((carteira) => !carteira.consistente);
      let cache: Cache;
      try {
        cache = await ler(anterior);
        if (anterior && naoFecha(cache)) throw new ErroDeLeitura("a continuação do cache anterior deixou saldo divergente", { codigo: "HISTORICO_INCOMPLETO" });
      } catch (erro) {
        // O cache anterior pode ter evento a menos ou evento que a rede descartou: lê tudo de novo antes de desistir.
        if (!anterior || !(erro instanceof ErroDeLeitura) || erro.codigo !== "HISTORICO_INCOMPLETO") throw erro;
        console.log(`indexador: a continuação do cache anterior não fechou com o contrato (${erro.message.split(". ")[0]}); lendo tudo de novo, do bloco ${blocoInicial}`);
        cache = await ler(undefined);
      }
      writeFileSync(saida, JSON.stringify(cache, null, 2) + "\n");
      const divergentes = Object.values(cache.carteiras).filter((c) => !c.consistente).length;
      console.log(`indexador: blocos ${cache.blocoInicial} a ${cache.blocoFinal}, ${cache.eventos.length} eventos, ${Object.keys(cache.carteiras).length} carteiras`);
      if (sobre) console.log(`indexador: ${comoParou(sobre, confirmacoes)}`);
      console.log(`indexador: ${divergentes} carteiras com saldo divergente, ${cache.anomalias.length} anomalias, ${cache.tentativasRecusadas.length} tentativas recusadas`);
      console.log(`indexador: ${cadastradas.length} carteiras cadastradas informadas pelo setup`);
      console.log(`indexador: arquivo em ${saida}`);
      if (divergentes > 0) {
        console.log("indexador: ATENÇÃO: há saldo que não bate com o histórico. Num contrato de verdade isso quer dizer evento faltando ou sobrando. O snapshot recusa este cache.");
      }
      return;
    } catch (erro) {
      ultimoErro = erro;
      const codigo = erro instanceof ErroDeLeitura ? erro.codigo : "ERRO";
      console.error(`indexador: RPC ${i + 1} de ${urls.length} falhou (${codigo}): ${erro instanceof Error ? erro.message : String(erro)}`);
      // Endereço sem contrato ou com outro contrato é configuração: outro RPC da mesma rede não resolve.
      // (Histórico que não fecha pode ser um RPC atrasado, que devolveu lista incompleta: aí vale tentar o outro.)
      if (erro instanceof ErroDeLeitura && (erro.codigo === "SEM_CONTRATO" || erro.codigo === "CONTRATO_ERRADO")) break;
    }
  }
  throw ultimoErro;
}

principal().catch((erro: unknown) => {
  console.error(`indexador: NÃO gravou o cache. ${erro instanceof Error ? erro.message : String(erro)}`);
  process.exitCode = 1;
});
