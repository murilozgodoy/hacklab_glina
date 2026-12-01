// Conferência ao vivo da /cota (ADR 0026 e seção 4.8): o extrato vem da cópia; depois, o
// navegador confere a cópia na rede, em até dois RPCs.
//
// Barato primeiro: saldo e bloqueio por consulta (eth_call), que lê o estado atual e não sofre
// com o histórico podado dos RPCs públicos. Só se algo mudou é que se leem as movimentações
// depois do `blocoFinal` da cópia. Falha nunca vira zero: sem resposta, a tela fica na cópia e avisa.
//
// Função pura: a rede entra por parâmetro (LeitorDaRede), para testar sem rede.
import type { Endereco, Evento, FraseTraduzida } from "@hacklab/nucleo";
// Subcaminhos leves: o caminho principal do núcleo traria o motor do comprovante ao navegador.
import { juntarEventos } from "@hacklab/nucleo/eventos";
import { traduzir } from "@hacklab/nucleo/tradutor";

/** O que a conferência pergunta a um RPC. */
export type LeitorDaRede = {
  chainId(): Promise<number>;
  blocoAtual(): Promise<bigint>;
  /** Saldo (unidades mínimas) e bloqueio da carteira, os dois no MESMO bloco. */
  lerCarteira(carteira: Endereco, bloco: bigint): Promise<{ saldo: bigint; bloqueada: boolean }>;
};

/** O que a cópia diz da carteira. `saldo` nulo: a cópia não tem o saldo do contrato. */
export type Copia = { saldo: string | null; bloqueada: boolean; blocoFinal: number };

export type Conferencia<N> =
  /** Saldo e bloqueio iguais aos da cópia. `fontes` responderam, de `de` consultadas. */
  | { tipo: "IGUAL"; fontes: 1 | 2; de: 1 | 2; bloco: number }
  /** Algo mudou depois da cópia. `novidades`: as movimentações novas, se deu para ler. */
  | {
      tipo: "MUDOU";
      fontes: 1 | 2;
      de: 1 | 2;
      bloco: number;
      saldo: string;
      bloqueada: boolean;
      novidades: { ok: true; valor: N } | { ok: false };
    }
  /** A cópia não tinha o saldo desta carteira: não dá para dizer se mudou, só o que é agora. */
  | { tipo: "COPIA_SEM_SALDO"; fontes: 1 | 2; de: 1 | 2; bloco: number; saldo: string; bloqueada: boolean }
  /** Os dois RPCs responderam coisas diferentes: a tela não escolhe um lado. */
  | { tipo: "FONTES_DISCORDAM"; bloco: number; saldos: [string, string]; bloqueios: [boolean, boolean] }
  | { tipo: "REDE_ERRADA" }
  | { tipo: "INDISPONIVEL" };

type Pronto = { indice: number; leitor: LeitorDaRede; bloco: bigint };

/** chainId e bloco atual de um RPC; `"REDE_ERRADA"` ou `null` (falhou) quando não serve. */
async function preparar(indice: number, leitor: LeitorDaRede, chainIdEsperado: number): Promise<Pronto | "REDE_ERRADA" | null> {
  try {
    if ((await leitor.chainId()) !== chainIdEsperado) return "REDE_ERRADA";
    return { indice, leitor, bloco: await leitor.blocoAtual() };
  } catch {
    return null;
  }
}

export async function conferirAoVivo<N>(e: {
  principal: LeitorDaRede;
  reserva?: LeitorDaRede;
  chainIdEsperado: number;
  carteira: Endereco;
  copia: Copia;
  /**
   * Lê e traduz as movimentações de `deBloco` até `ateBloco` (o mesmo bloco do saldo), na fonte
   * `fonte` (0 principal, 1 reserva), que é uma das que responderam. Só é chamada se algo mudou.
   */
  lerNovidades?: (q: { deBloco: number; ateBloco: number; fonte: number }) => Promise<N>;
}): Promise<Conferencia<N>> {
  const leitores = [e.principal, e.reserva].filter((l): l is LeitorDaRede => l !== undefined);
  const de = leitores.length as 1 | 2;
  const preparados = await Promise.all(leitores.map((l, i) => preparar(i, l, e.chainIdEsperado)));
  // Fonte cuja ponta ainda não chegou ao fim da cópia está atrasada: lê-la mostraria um saldo de
  // antes da cópia como se fosse de agora.
  const validos = preparados.filter(
    (p): p is Pronto => p !== null && p !== "REDE_ERRADA" && p.bloco >= BigInt(e.copia.blocoFinal),
  );
  if (validos.length === 0) {
    return preparados.includes("REDE_ERRADA") ? { tipo: "REDE_ERRADA" } : { tipo: "INDISPONIVEL" };
  }

  // O mesmo bloco nas duas fontes: o menor dos dois, que ambas já conhecem.
  const bloco = validos.reduce((menor, p) => (p.bloco < menor ? p.bloco : menor), validos[0]!.bloco);
  const respostas = await Promise.allSettled(validos.map((p) => p.leitor.lerCarteira(e.carteira, bloco)));
  const lidas = validos.flatMap((p, i) => {
    const r = respostas[i]!;
    return r.status === "fulfilled" ? [{ indice: p.indice, ...r.value }] : [];
  });
  if (lidas.length === 0) return { tipo: "INDISPONIVEL" };

  const [a, b] = lidas;
  if (b !== undefined && (a!.saldo !== b.saldo || a!.bloqueada !== b.bloqueada)) {
    return {
      tipo: "FONTES_DISCORDAM",
      bloco: Number(bloco),
      saldos: [a!.saldo.toString(), b.saldo.toString()],
      bloqueios: [a!.bloqueada, b.bloqueada],
    };
  }

  const fontes = lidas.length as 1 | 2;
  const agora = a!;
  const lido = { fontes, de, bloco: Number(bloco), saldo: agora.saldo.toString(), bloqueada: agora.bloqueada };
  if (e.copia.saldo === null) return { tipo: "COPIA_SEM_SALDO", ...lido };
  if (BigInt(e.copia.saldo) === agora.saldo && e.copia.bloqueada === agora.bloqueada) {
    return { tipo: "IGUAL", fontes, de, bloco: Number(bloco) };
  }

  let novidades: { ok: true; valor: N } | { ok: false } = { ok: false };
  if (e.lerNovidades) {
    try {
      novidades = {
        ok: true,
        valor: await e.lerNovidades({ deBloco: e.copia.blocoFinal + 1, ateBloco: Number(bloco), fonte: agora.indice }),
      };
    } catch {
      novidades = { ok: false };
    }
  }
  return { tipo: "MUDOU", ...lido, novidades };
}

/** Os eventos da cópia que envolvem a carteira: bastam para o tradutor continuar o saldo. */
export function eventosDaCarteira(eventos: readonly Evento[], carteira: string): Evento[] {
  const c = carteira.toLowerCase();
  return eventos.filter((e) => e.de?.toLowerCase() === c || e.para?.toLowerCase() === c);
}

export type FraseNova = FraseTraduzida & { bloco: number; confirmada: boolean };

/**
 * Frases das movimentações depois da cópia, com o mesmo tradutor da /cota. O saldo de cada frase
 * continua o da cópia; acima do `blocoSeguro`, a frase fica "aguardando confirmação".
 */
export function frasesDepoisDaCopia(e: {
  daCopia: readonly Evento[];
  novos: readonly Evento[];
  blocoFinalDaCopia: number;
  blocoSeguro: number;
  carteira: string;
  explorador: string;
  decimals: number;
}): FraseNova[] {
  const todas = traduzir(juntarEventos(e.daCopia, e.novos), {
    carteira: e.carteira,
    explorador: e.explorador,
    decimals: e.decimals,
  });
  return todas
    .map((f) => ({
      ...f,
      linkProva: e.explorador === "" ? "" : f.linkProva, // rede local, sem explorador
      bloco: Number(f.bruto.find((b) => b.campo === "bloco")?.valor ?? NaN),
    }))
    .filter((f) => f.bloco > e.blocoFinalDaCopia)
    .map((f) => ({ ...f, confirmada: f.bloco <= e.blocoSeguro }));
}
