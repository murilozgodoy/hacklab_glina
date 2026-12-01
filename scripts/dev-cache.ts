// Cache de DESENVOLVIMENTO para a tela /cota, enquanto os contratos não estão publicados.
// Dono: C (Murilo). Gera, sempre igual (sem relógio e sem sorteio), web/public/dev/cache.json,
// no formato da seção 6.2 do CLAUDE.md, com as MESMAS carteiras de exemplo de
// web/public/dev/exemplos.json (geradas por dev-foto.ts): o saldo final de cada uma bate
// com a foto de desenvolvimento, então o caminho /cota -> /provar funciona com estes dados.
// TUDO FICTÍCIO: não há contrato, transação nem carteira real aqui. A demo final lê a rede de teste.
// Uso: npm run dev-cache -w scripts   (depois de npm run dev-foto -w scripts)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  campoParaHex,
  hexParaCampo,
  impressao,
  montarCache,
  reconstruirSaldos,
  type Endereco,
  type Evento,
  type TentativaRecusada,
} from "@hacklab/nucleo";

const AVISO = "DADOS DE DESENVOLVIMENTO, FICTÍCIOS";
const PASTA = fileURLToPath(new URL("../web/public/dev/", import.meta.url));

type Exemplo = { rotulo: string; carteira: Endereco; segredo: string; saldo: string };
const exemplos = (JSON.parse(readFileSync(PASTA + "exemplos.json", "utf8")) as { exemplos: Exemplo[] }).exemplos;
function exemplo(rotulo: string): Exemplo {
  const achado = exemplos.find((e) => e.rotulo === rotulo);
  if (achado === undefined) throw new Error(`exemplo ${rotulo} não está em exemplos.json: rode npm run dev-foto -w scripts`);
  return achado;
}

// As três carteiras de exemplo do dev-foto e duas inventadas (ninguém tem a chave delas).
const A = exemplo("passa-60-mil").carteira; // normal, com aportes
const B = exemplo("nao-passa").carteira; // emissão sem referência, bloqueio e resgate
const C = exemplo("passa-1-milhao").carteira; // acima de R$ 1 milhão
const ZERADA = `0x${"d0".repeat(20)}` as Endereco; // recebeu e resgatou tudo
const SEM_CADASTRO = `0x${"e0".repeat(20)}` as Endereco; // nunca recebeu emissão

// 27/11/2026, 12h00 UTC, um bloco a cada 12 s. A história termina antes da foto de 30/11.
const BLOCO_0 = 9_500_000;
const HORA_0 = 1795780800;
const DIA = 7200; // blocos por dia
const cotas = (n: number) => (BigInt(n) * 1_000_000n).toString();
const ref = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;
const SEM_REF = ref(0);

let proximaTx = 1;
function novaTx(): Endereco {
  return `0xd5${(proximaTx++).toString(16).padStart(62, "0")}`;
}

const eventos: Evento[] = [];
function log(txHash: Endereco, bloco: number, logIndex: number, resto: Omit<Evento, "id" | "bloco" | "logIndex" | "timestamp" | "txHash">): void {
  eventos.push({
    id: `${txHash}:${logIndex}`,
    bloco: BLOCO_0 + bloco,
    logIndex,
    timestamp: HORA_0 + bloco * 12,
    txHash,
    ...resto,
  });
}

// Cada movimento como na rede: emissão e resgate são dois logs vizinhos (Transfer, depois o evento próprio).
function emitir(bloco: number, logIndex: number, para: Endereco, quantidade: string, refPagamento: string): void {
  const tx = novaTx();
  log(tx, bloco, logIndex, { tipo: "TRANSFERENCIA", de: null, para, quantidade });
  log(tx, bloco, logIndex + 1, { tipo: "EMISSAO", de: null, para, quantidade, extra: { refPagamento } });
}
function resgatar(bloco: number, logIndex: number, de: Endereco, quantidade: string): void {
  const tx = novaTx();
  log(tx, bloco, logIndex, { tipo: "TRANSFERENCIA", de, para: null, quantidade });
  log(tx, bloco, logIndex + 1, { tipo: "RESGATE", de, para: null, quantidade });
}
function transferir(bloco: number, logIndex: number, de: Endereco, para: Endereco, quantidade: string): void {
  log(novaTx(), bloco, logIndex, { tipo: "TRANSFERENCIA", de, para, quantidade });
}

// Dia 1 (27/11): três emissões no mesmo bloco, uma delas sem referência de pagamento.
emitir(10, 0, A, cotas(1000), ref(1001));
emitir(10, 2, B, cotas(200), SEM_REF);
emitir(10, 4, C, cotas(25000), ref(1003));
emitir(40, 0, ZERADA, cotas(80), ref(1004));
// Dia 2 (28/11): novo aporte, transferência entre carteiras de exemplo, envio a carteira sem cadastro.
emitir(DIA + 15, 0, A, cotas(600), ref(1005));
transferir(DIA + 90, 0, A, B, cotas(100));
transferir(DIA + 300, 3, C, SEM_CADASTRO, cotas(40));
log(novaTx(), DIA + 500, 0, { tipo: "BLOQUEIO", de: null, para: B, quantidade: "0", extra: { motivo: "revisão cadastral" } });
// Com a carteira bloqueada, B tenta enviar 20 cotas a A: a transação é recusada e não deixa evento.
const tentativa: TentativaRecusada = {
  txHash: novaTx(),
  bloco: BLOCO_0 + DIA + 800,
  timestamp: HORA_0 + (DIA + 800) * 12,
  de: B,
  para: A,
  quantidade: cotas(20),
  carteira: B,
  motivo: "CARTEIRA_BLOQUEADA",
  fonte: "script de setup (dados de desenvolvimento)",
};
// Dia 3 (29/11): devolução vinda da carteira sem cadastro, desbloqueio e dois resgates.
transferir(2 * DIA + 20, 1, SEM_CADASTRO, C, cotas(40));
log(novaTx(), 2 * DIA + 200, 0, { tipo: "DESBLOQUEIO", de: null, para: B, quantidade: "0" });
resgatar(2 * DIA + 260, 0, B, cotas(150));
resgatar(2 * DIA + 400, 2, ZERADA, cotas(80));

async function principal(): Promise<void> {
  // Saldo "do contrato" = saldo do histórico: nestes dados de desenvolvimento não há divergência.
  const saldosOnChain = reconstruirSaldos(eventos);
  for (const e of exemplos) {
    if (saldosOnChain[e.carteira] !== BigInt(e.saldo)) {
      throw new Error(`a história de ${e.rotulo} termina em ${saldosOnChain[e.carteira]}, e a foto diz ${e.saldo}`);
    }
  }

  const impressoes: Record<string, string> = {};
  for (const e of exemplos) {
    const segredo = hexParaCampo(e.segredo);
    if (segredo === null) throw new Error(`segredo inválido em exemplos.json: ${e.rotulo}`);
    impressoes[e.carteira] = campoParaHex(await impressao(segredo));
  }

  const cache = montarCache({
    rede: { chainId: 11155111, nome: "Sepolia", explorador: "https://sepolia.etherscan.io" },
    contratos: {
      cotaToken: `0x${"c0".repeat(20)}`,
      cadeados: `0x${"c1".repeat(20)}`,
      valorCota: `0x${"c2".repeat(20)}`,
    },
    blocoInicial: BLOCO_0,
    blocoFinal: BLOCO_0 + 3 * DIA,
    geradoEm: "2026-11-30T12:00:00Z",
    eventos,
    saldosOnChain,
    impressoes,
    // O mesmo preço e câmbio de web/public/dev/fontes.json (seção 4.5: cada cota vale R$ 51,00).
    valores: {
      "1": { versao: 1, dataISO: "2026-11-30", precoCotaUSD6: "10200000", cambioBRLporUSD6: "5000000", corrigido: false },
    },
    tentativasRecusadas: [tentativa],
  });

  writeFileSync(PASTA + "cache.json", JSON.stringify({ aviso: AVISO, ...cache }, null, 2) + "\n");
  console.log(`dev-cache: ${cache.eventos.length} eventos, ${Object.keys(cache.carteiras).length} carteiras`);
  console.log(`dev-cache: anomalias: ${cache.anomalias.map((a) => a.tipo).join(", ")}`);
  console.log(`dev-cache: arquivo em ${PASTA}cache.json`);
}

await principal();
