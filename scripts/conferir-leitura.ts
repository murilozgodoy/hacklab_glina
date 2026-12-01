// Conferência, SÓ DE LEITURA, do leitor de eventos contra os RPCs públicos (ADR 0026).
// Dono: C (Murilo). Não envia transação e não usa chave. Serve para saber, antes de rodar o
// indexador numa rede de verdade, se o RPC principal e o de reserva respondem, quanto o bloco
// finalizado fica atrás da ponta, e se as duas fontes devolvem os mesmos eventos.
//
// Uso: npm run conferir-leitura -w scripts -- [endereço do contrato] [quantos blocos]
//   Sem endereço, usa COTA_TOKEN_ADDRESS do .env e, sem ele, o CotaToken de web/public/enderecos.json
//   (ou de ENDERECOS_ARQUIVO), que o setup grava. Para testar antes de publicar os contratos,
//   passe o endereço de qualquer ERC-20 público da rede (só os eventos Transfer aparecem).
//   Padrão: os últimos 3.000 blocos.
// Variáveis: SEPOLIA_RPC_URL e, se houver, SEPOLIA_RPC_URL_RESERVA.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPublicClient, http } from "viem";
import { ErroDeLeitura, lerEventos, type Endereco } from "@hacklab/nucleo";

/** O CotaToken do enderecos.json do setup, quando não veio por argumento nem pelo .env. */
function doArquivoDeEnderecos(): string {
  const arquivo = process.env["ENDERECOS_ARQUIVO"]?.trim() || fileURLToPath(new URL("../web/public/enderecos.json", import.meta.url));
  if (!existsSync(arquivo)) return "";
  try {
    const lido = JSON.parse(readFileSync(arquivo, "utf8")) as { contratos?: { cotaToken?: unknown } };
    return typeof lido.contratos?.cotaToken === "string" ? lido.contratos.cotaToken : "";
  } catch {
    return "";
  }
}

const endereco = (process.argv[2] || process.env["COTA_TOKEN_ADDRESS"]?.trim() || doArquivoDeEnderecos()).trim().toLowerCase();
const textoQuantos = (process.argv[3] ?? "3000").trim();
if (!/^[1-9]\d{0,8}$/.test(textoQuantos)) {
  console.error("conferir-leitura: a quantidade de blocos precisa ser um número inteiro maior que zero");
  process.exit(1);
}
const quantos = BigInt(textoQuantos);
// Se o .env diz a rede, um RPC de outra rede é erro (os mesmos endereços podem existir lá).
const redeEsperada = process.env["CHAIN_ID"]?.trim() ? Number(process.env["CHAIN_ID"]) : undefined;
if (!/^0x[0-9a-f]{40}$/.test(endereco)) {
  console.error("conferir-leitura: informe o endereço do contrato (ou COTA_TOKEN_ADDRESS no .env, ou um web/public/enderecos.json)");
  process.exit(1);
}
const urls = [process.env["SEPOLIA_RPC_URL"], process.env["SEPOLIA_RPC_URL_RESERVA"]].map((u) => u?.trim()).filter((u): u is string => !!u);
if (urls.length === 0) {
  console.error("conferir-leitura: falta SEPOLIA_RPC_URL no .env");
  process.exit(1);
}

const resumos: { url: string; ids: string }[] = [];
let falhas = 0;
for (const url of urls) {
  const cliente = createPublicClient({ transport: http(url, { timeout: 20_000, retryCount: 0 }), cacheTime: 0 });
  try {
    const chainId = await cliente.getChainId();
    if (redeEsperada !== undefined && chainId !== redeEsperada) {
      throw new ErroDeLeitura(`o RPC está na rede ${chainId}, e o CHAIN_ID do .env é ${redeEsperada}`, { codigo: "REDE_ERRADA" });
    }
    // Endereço sem contrato responde "nenhum evento" sem erro: confere antes.
    const codigoDoContrato = await cliente.getCode({ address: endereco as Endereco });
    if (codigoDoContrato === undefined || codigoDoContrato === "0x") {
      throw new ErroDeLeitura(`não há contrato no endereço ${endereco} nesta rede`, { codigo: "SEM_CONTRATO" });
    }
    const ponta = await cliente.getBlockNumber();
    const inicio = performance.now();
    const leitura = await lerEventos(cliente, { cotaToken: endereco as Endereco }, ponta > quantos ? ponta - quantos : 0n);
    const ms = Math.round(performance.now() - inicio);
    console.log(`${url}`);
    const limite = leitura.origemDoBlocoSeguro === "FINALIZADO" ? "bloco final informado pela rede" : "o RPC NÃO informou o bloco final; vale a margem fixa";
    console.log(`  rede ${chainId}, ponta no bloco ${ponta}; ${limite}: ${leitura.blocoSeguro} (${Number(ponta) - leitura.blocoSeguro} blocos atrás)`);
    console.log(`  ${leitura.eventos.length} eventos e ${leitura.eventosDePapel.length} mudanças de papel lidos até o bloco ${leitura.ateBloco}, em ${ms} ms`);
    resumos.push({ url, ids: leitura.eventos.filter((e) => e.bloco <= leitura.ateBloco).map((e) => e.id).join(",") + `|${leitura.ateBloco}` });
  } catch (erro) {
    falhas++;
    const codigo = erro instanceof ErroDeLeitura ? erro.codigo : "ERRO";
    console.log(`${url}\n  NÃO respondeu (${codigo}): ${erro instanceof Error ? erro.message : String(erro)}`);
  }
}

if (resumos.length === 2) {
  // As duas leituras param no bloco finalizado de cada RPC; só dá para comparar se pararam no mesmo.
  const [a, b] = resumos as [(typeof resumos)[number], (typeof resumos)[number]];
  const mesmoBloco = a.ids.split("|")[1] === b.ids.split("|")[1];
  console.log(mesmoBloco ? `as duas fontes ${a.ids === b.ids ? "CONCORDAM" : "DISCORDAM"}` : "as duas fontes pararam em blocos diferentes: rode de novo para comparar");
  if (mesmoBloco && a.ids !== b.ids) falhas++;
}
process.exit(falhas === 0 ? 0 : 1);
