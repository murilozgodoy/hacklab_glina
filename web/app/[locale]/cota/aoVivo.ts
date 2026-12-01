// Conferência ao vivo da /cota (ADR 0026 e seção 4.8): o extrato vem da cópia; depois, o
// navegador confere a cópia na rede, em até dois RPCs.
//
// Barato primeiro: saldo e bloqueio por consulta (eth_call), que lê o estado atual e não sofre
// com o histórico podado dos RPCs públicos. Só se algo mudou é que se leem as movimentações
// depois do `blocoFinal` da cópia. Falha nunca vira zero: sem resposta, a tela fica na cópia e avisa.
//
// Função pura: a rede entra por parâmetro (LeitorDaRede), para testar sem rede.
import type { Endereco } from "@hacklab/nucleo";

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
  /** Saldo e bloqueio iguais aos da cópia. */
  | { tipo: "IGUAL"; fontes: 1 | 2; bloco: number }
  /** Algo mudou depois da cópia. `novidades`: as movimentações novas, se deu para ler. */
  | {
      tipo: "MUDOU";
      fontes: 1 | 2;
      bloco: number;
      saldo: string;
      bloqueada: boolean;
      novidades: { ok: true; valor: N } | { ok: false };
    }
  /** Os dois RPCs responderam coisas diferentes: a tela não escolhe um lado. */
  | { tipo: "FONTES_DISCORDAM"; bloco: number; saldos: [string, string] }
  | { tipo: "REDE_ERRADA" }
  | { tipo: "INDISPONIVEL" };

type Pronto = { leitor: LeitorDaRede; bloco: bigint };

/** chainId e bloco atual de um RPC; `"REDE_ERRADA"` ou `null` (falhou) quando não serve. */
async function preparar(leitor: LeitorDaRede, chainIdEsperado: number): Promise<Pronto | "REDE_ERRADA" | null> {
  try {
    if ((await leitor.chainId()) !== chainIdEsperado) return "REDE_ERRADA";
    return { leitor, bloco: await leitor.blocoAtual() };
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
  /** Lê e traduz as movimentações a partir de `deBloco`. Só é chamada se algo mudou. */
  lerNovidades?: (deBloco: number) => Promise<N>;
}): Promise<Conferencia<N>> {
  const preparados = await Promise.all(
    [e.principal, e.reserva].filter((l): l is LeitorDaRede => l !== undefined).map((l) => preparar(l, e.chainIdEsperado)),
  );
  const validos = preparados.filter((p): p is Pronto => p !== null && p !== "REDE_ERRADA");
  if (validos.length === 0) {
    return preparados.includes("REDE_ERRADA") ? { tipo: "REDE_ERRADA" } : { tipo: "INDISPONIVEL" };
  }

  // O mesmo bloco nas duas fontes: o menor dos dois, que ambas já conhecem.
  const bloco = validos.reduce((menor, p) => (p.bloco < menor ? p.bloco : menor), validos[0]!.bloco);
  const respostas = await Promise.allSettled(validos.map((p) => p.leitor.lerCarteira(e.carteira, bloco)));
  const lidas = respostas.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (lidas.length === 0) return { tipo: "INDISPONIVEL" };

  const [a, b] = lidas;
  if (b !== undefined && (a!.saldo !== b.saldo || a!.bloqueada !== b.bloqueada)) {
    return { tipo: "FONTES_DISCORDAM", bloco: Number(bloco), saldos: [a!.saldo.toString(), b.saldo.toString()] };
  }

  const fontes = lidas.length as 1 | 2;
  const agora = a!;
  const igual = e.copia.saldo !== null && BigInt(e.copia.saldo) === agora.saldo && e.copia.bloqueada === agora.bloqueada;
  if (igual) return { tipo: "IGUAL", fontes, bloco: Number(bloco) };

  let novidades: { ok: true; valor: N } | { ok: false } = { ok: false };
  if (e.lerNovidades) {
    try {
      novidades = { ok: true, valor: await e.lerNovidades(e.copia.blocoFinal + 1) };
    } catch {
      novidades = { ok: false };
    }
  }
  return { tipo: "MUDOU", fontes, bloco: Number(bloco), saldo: agora.saldo.toString(), bloqueada: agora.bloqueada, novidades };
}
