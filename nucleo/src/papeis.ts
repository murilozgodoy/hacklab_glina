// "Quem pode mexer nas cotas" (seção 3.2 e ADR 0023): quem pode emitir, bloquear e mudar regras.
// O CotaToken usa os papéis do OpenZeppelin: ADMIN (o DEFAULT_ADMIN_ROLE, zero), EMISSOR e
// COMPLIANCE (keccak256 do nome). O estado sai dos eventos RoleGranted e RoleRevoked, que o
// lerEventos traz na mesma consulta dos outros eventos. Função pura.
//
// Bloquear uma carteira NÃO tira os papéis dela: quem tem papel continua tendo.
import { keccak256, toBytes } from "viem";
import { normalizarEndereco } from "./movimentos";
import type { Endereco, Papeis } from "./tipos";

export const PAPEL = {
  ADMIN: `0x${"00".repeat(32)}`,
  EMISSOR: keccak256(toBytes("EMISSOR")),
  COMPLIANCE: keccak256(toBytes("COMPLIANCE")),
} as const;

export type NomeDoPapel = keyof typeof PAPEL;

/** Um RoleGranted ou RoleRevoked já lido. `papel` é o identificador de 32 bytes, em hexadecimal. */
export type EventoDePapel = {
  /** `txHash:logIndex` */
  id: string;
  tipo: "CONCEDIDO" | "REVOGADO";
  papel: string;
  conta: string;
  bloco: number;
  logIndex: number;
  txHash: Endereco;
};

export function nomeDoPapel(identificador: string): NomeDoPapel | null {
  const id = identificador.toLowerCase();
  for (const nome of Object.keys(PAPEL) as NomeDoPapel[]) if (PAPEL[nome] === id) return nome;
  return null;
}

/**
 * Aplica os eventos, em ordem de bloco e logIndex, sobre um estado anterior (ou sobre o vazio).
 * Serve para reconstruir tudo desde o bloco inicial e para continuar de um cache.
 */
export function aplicarPapeis(anterior: Papeis | undefined, eventos: readonly EventoDePapel[]): Papeis {
  const contas: Record<NomeDoPapel, Set<Endereco>> = {
    ADMIN: new Set((anterior?.ADMIN ?? []).map(normalizarEndereco)),
    EMISSOR: new Set((anterior?.EMISSOR ?? []).map(normalizarEndereco)),
    COMPLIANCE: new Set((anterior?.COMPLIANCE ?? []).map(normalizarEndereco)),
  };
  const emOrdem = [...new Map(eventos.map((e) => [e.id.toLowerCase(), e] as const)).values()].sort(
    (a, b) => a.bloco - b.bloco || a.logIndex - b.logIndex,
  );
  for (const e of emOrdem) {
    const nome = nomeDoPapel(e.papel);
    if (nome === null) continue;
    const conta = normalizarEndereco(e.conta);
    if (e.tipo === "CONCEDIDO") contas[nome].add(conta);
    else contas[nome].delete(conta);
  }
  return {
    ADMIN: [...contas.ADMIN].sort(),
    EMISSOR: [...contas.EMISSOR].sort(),
    COMPLIANCE: [...contas.COMPLIANCE].sort(),
  };
}
