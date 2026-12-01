// Só para os testes: transforma o plano do setup na lista de eventos que a rede geraria
// (formato da seção 6.2, um item por log), sem rede nenhuma. Serve para conferir o plano
// contra o motor de dados do nucleo/ antes de gastar uma transação.
//
// Cada passo vira uma transação num bloco novo; passos do mesmo lote caem no mesmo bloco.
// Emissão e resgate são dois logs vizinhos: Transfer no logIndex k e o evento próprio no k+1 (ADR 0023).
import type { Endereco, Evento, TentativaRecusada, ValorPublicado } from "@hacklab/nucleo";
import type { Passo, Plano } from "../../setup/plano";

/** 01/12/2026, 12h00 UTC. Cada bloco soma 12 segundos. */
const HORA_0 = 1796126400;
const BLOCO_0 = 100;

export type Simulacao = {
  eventos: Evento[];
  tentativasRecusadas: TentativaRecusada[];
  valores: Record<string, ValorPublicado>;
  /** Bloco em que cada passo "entrou". */
  blocoDoPasso: Record<string, number>;
};

export function simular(plano: Plano): Simulacao {
  const eventos: Evento[] = [];
  const tentativasRecusadas: TentativaRecusada[] = [];
  const valores: Record<string, ValorPublicado> = {};
  const blocoDoPasso: Record<string, number> = {};

  let bloco = BLOCO_0;
  let logIndex = 0;
  let loteAtual: string | null = null;
  let n = 0;

  for (const passo of plano.passos) {
    if (passo.lote === null || passo.lote !== loteAtual) {
      bloco++;
      logIndex = 0;
    }
    loteAtual = passo.lote;
    n++;
    const txHash = `0x${n.toString(16).padStart(64, "0")}` as Endereco;
    const timestamp = HORA_0 + (bloco - BLOCO_0) * 12;
    blocoDoPasso[passo.id] = bloco;
    const log = (resto: Pick<Evento, "tipo" | "de" | "para" | "quantidade"> & { extra?: Record<string, string> }) => {
      eventos.push({ id: `${txHash}:${logIndex}`, bloco, logIndex, timestamp, txHash, ...resto });
      logIndex++;
    };
    aplicar(passo, log, { txHash, bloco, timestamp, tentativasRecusadas, valores });
  }
  return { eventos, tentativasRecusadas, valores, blocoDoPasso };
}

function aplicar(
  passo: Passo,
  log: (resto: Pick<Evento, "tipo" | "de" | "para" | "quantidade"> & { extra?: Record<string, string> }) => void,
  onde: {
    txHash: Endereco;
    bloco: number;
    timestamp: number;
    tentativasRecusadas: TentativaRecusada[];
    valores: Record<string, ValorPublicado>;
  },
): void {
  switch (passo.tipo) {
    case "emitir":
      log({ tipo: "TRANSFERENCIA", de: null, para: passo.para, quantidade: passo.quantidade });
      log({ tipo: "EMISSAO", de: null, para: passo.para, quantidade: passo.quantidade, extra: { refPagamento: passo.refPagamento } });
      return;
    case "transferir":
      log({ tipo: "TRANSFERENCIA", de: passo.de, para: passo.para, quantidade: passo.quantidade });
      return;
    case "resgatar":
      log({ tipo: "TRANSFERENCIA", de: passo.de, para: null, quantidade: passo.quantidade });
      log({ tipo: "RESGATE", de: passo.de, para: null, quantidade: passo.quantidade });
      return;
    case "bloquear":
      log({ tipo: "BLOQUEIO", de: null, para: passo.carteira, quantidade: "0", extra: { motivo: passo.motivo } });
      return;
    case "desbloquear":
      log({ tipo: "DESBLOQUEIO", de: null, para: passo.carteira, quantidade: "0" });
      return;
    case "tentativa":
      onde.tentativasRecusadas.push({
        txHash: onde.txHash,
        bloco: onde.bloco,
        timestamp: onde.timestamp,
        de: passo.de,
        para: passo.para,
        quantidade: passo.quantidade,
        carteira: passo.bloqueada,
        motivo: "CARTEIRA_BLOQUEADA",
        fonte: "script de setup",
      });
      return;
    case "publicarValor":
      onde.valores[String(passo.snapshotId)] = {
        versao: 1,
        dataISO: passo.dataISO,
        precoCotaUSD6: passo.precoCotaUSD6,
        cambioBRLporUSD6: passo.cambioBRLporUSD6,
        corrigido: false,
      };
      return;
    case "corrigirValor": {
      const anterior = onde.valores[String(passo.snapshotId)];
      if (anterior === undefined) throw new Error(`correção sem publicação: foto ${passo.snapshotId}`);
      onde.valores[String(passo.snapshotId)] = {
        versao: anterior.versao + 1,
        dataISO: anterior.dataISO,
        precoCotaUSD6: passo.precoCotaUSD6,
        cambioBRLporUSD6: passo.cambioBRLporUSD6,
        corrigido: true,
      };
      return;
    }
    case "publicar":
    case "fundos":
      return; // não geram evento do extrato
  }
}
