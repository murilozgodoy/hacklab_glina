// Memória de quem verifica, guardada no próprio navegador (ADR 0012: não há servidor).
// Guarda duas coisas: os pedidos que a pessoa fez, para reconhecer a resposta quando ela
// chegar, e os comprovantes já vistos em cada pedido, para avisar quando um se repete.
//
// O armazenamento vem de fora (no site, o `localStorage`), para a regra poder ser testada.
// O que está no navegador não é confiável: tudo é conferido de novo ao ler. Pedido malformado
// some; pedido de formato válido volta, e quem decide se ele é honesto é a conferência.
import type { RegistroDeNullifiers } from "./conferencia";
import { validarPedido } from "./pedido";
import type { Pedido } from "./tipos";

export type Armazenamento = { getItem(chave: string): string | null; setItem(chave: string, valor: string): void };

export const CHAVE_PEDIDOS = "glina-d5.pedidos.v1";
export const CHAVE_VISTOS = "glina-d5.comprovantes-vistos.v1";
export const MAX_PEDIDOS_GUARDADOS = 30;
const MAX_VISTOS_GUARDADOS = 500;

export type RegistroLocal = RegistroDeNullifiers & {
  /** Guarda o pedido (o mais novo na frente). `false`: o navegador não deixou guardar. */
  guardarPedido(pedido: Pedido): boolean;
  /** O pedido guardado com aquele código, ou `null`. Não lança erro. */
  pedidoDoDesafio(desafio: string): Pedido | null;
  /** Pedidos guardados, do mais novo para o mais antigo. Não lança erro. */
  pedidos(): Pedido[];
  /** Guarda até quando o pedido vale (segundos Unix). Não lança erro. */
  guardarValidade(desafio: string, validoAte: number): void;
  /** Até quando o pedido vale, ou `null` (pedido antigo, ou o navegador não guardou). */
  validadeDe(desafio: string): number | null;
  /** O comprovante (nullifier) que já foi aceito neste pedido, ou `null`. */
  usoDe(desafio: string): string | null;
  /** Marca o pedido como usado. O primeiro fica: devolve `false` se já havia outro, ou se não deu para guardar. */
  marcarUsado(desafio: string, nullifier: string): boolean;
};

/** Validade e uso de cada pedido (fluxo "pedido de comprovação"). Só códigos e números: nenhum contato. */
export const CHAVE_USO = "glina-d5.pedidos-uso.v1";
const HEX_32 = /^0x[0-9a-f]{64}$/;

export type SituacaoDoPedido = "LIVRE" | "VENCIDO" | "JA_USADO";

/**
 * O pedido ainda aceita este comprovante? O comprovante já aceito continua aceito (recarregar a tela,
 * ver de novo depois da validade). Fora isso: vencido depois da validade, e de uso único.
 */
export function situacaoDoPedido(a: { validoAte: number | null; usadoCom: string | null; nullifier: string; agoraS: number }): SituacaoDoPedido {
  const nullifier = a.nullifier.toLowerCase();
  if (a.usadoCom !== null && a.usadoCom.toLowerCase() === nullifier) return "LIVRE";
  if (a.validoAte !== null && a.agoraS > a.validoAte) return "VENCIDO";
  if (a.usadoCom !== null) return "JA_USADO";
  return "LIVRE";
}

/**
 * `jaVisto` e `registrar` LANÇAM erro quando o navegador não deixa ler ou gravar (modo
 * privado, armazenamento cheio ou bloqueado). É de propósito: a conferência transforma o erro
 * no aviso REGISTRO_INDISPONIVEL, em vez de dizer "nunca vi este comprovante" sem saber.
 */
export function criarRegistroLocal(armazenamento: Armazenamento | null | undefined): RegistroLocal {
  const ler = (chave: string): unknown[] => {
    if (!armazenamento) throw new Error("o navegador não oferece armazenamento");
    const texto = armazenamento.getItem(chave);
    if (texto === null) return [];
    try {
      const lido: unknown = JSON.parse(texto);
      return Array.isArray(lido) ? lido : [];
    } catch {
      return []; // conteúdo estragado: começa de novo
    }
  };
  const gravar = (chave: string, lista: unknown[]): void => {
    if (!armazenamento) throw new Error("o navegador não oferece armazenamento");
    armazenamento.setItem(chave, JSON.stringify(lista));
  };

  const vistos = (): string[] => ler(CHAVE_VISTOS).filter((v): v is string => typeof v === "string");
  const marca = (desafio: string, nullifier: string) => `${desafio.toLowerCase()}:${nullifier.toLowerCase()}`;

  const pedidosValidos = (): Pedido[] => {
    const validos: Pedido[] = [];
    for (const item of ler(CHAVE_PEDIDOS)) {
      try {
        validos.push(validarPedido(item));
      } catch {
        // malformado: fica de fora
      }
    }
    return validos;
  };

  type Uso = { validoAte?: number; usadoCom?: string };
  const lerUso = (): Record<string, Uso> => {
    try {
      const texto = armazenamento?.getItem(CHAVE_USO) ?? null;
      const lido: unknown = texto === null ? {} : JSON.parse(texto);
      if (typeof lido !== "object" || lido === null || Array.isArray(lido)) return {};
      const limpo: Record<string, Uso> = {};
      for (const [chave, valor] of Object.entries(lido as Record<string, unknown>)) {
        if (!HEX_32.test(chave) || typeof valor !== "object" || valor === null) continue;
        const v = valor as Record<string, unknown>;
        const uso: Uso = {};
        if (typeof v["validoAte"] === "number" && Number.isSafeInteger(v["validoAte"])) uso.validoAte = v["validoAte"];
        if (typeof v["usadoCom"] === "string" && HEX_32.test(v["usadoCom"])) uso.usadoCom = v["usadoCom"];
        limpo[chave] = uso;
      }
      return limpo;
    } catch {
      return {};
    }
  };
  const gravarUso = (desafio: string, mudar: (uso: Uso) => Uso): boolean => {
    try {
      if (!armazenamento) return false;
      const chave = desafio.toLowerCase();
      const todos = lerUso();
      todos[chave] = mudar(todos[chave] ?? {});
      // Fica só o mais recente: os pedidos vencem em 24 h.
      const entradas = Object.entries(todos).slice(-MAX_VISTOS_GUARDADOS);
      armazenamento.setItem(CHAVE_USO, JSON.stringify(Object.fromEntries(entradas)));
      return true;
    } catch {
      return false;
    }
  };

  return {
    guardarValidade: (desafio, validoAte) => {
      gravarUso(desafio, (uso) => ({ ...uso, validoAte }));
    },
    validadeDe: (desafio) => lerUso()[desafio.toLowerCase()]?.validoAte ?? null,
    usoDe: (desafio) => lerUso()[desafio.toLowerCase()]?.usadoCom ?? null,
    marcarUsado: (desafio, nullifier) => {
      const ja = lerUso()[desafio.toLowerCase()]?.usadoCom;
      if (ja !== undefined) return ja === nullifier.toLowerCase();
      return gravarUso(desafio, (uso) => ({ ...uso, usadoCom: nullifier.toLowerCase() }));
    },
    jaVisto: (desafio, nullifier) => vistos().includes(marca(desafio, nullifier)),
    registrar: (desafio, nullifier) => {
      const nova = marca(desafio, nullifier);
      const lista = vistos().filter((v) => v !== nova);
      gravar(CHAVE_VISTOS, [...lista, nova].slice(-MAX_VISTOS_GUARDADOS));
    },
    guardarPedido: (pedido) => {
      try {
        const limpo = validarPedido(pedido);
        const outros = pedidosValidos().filter((p) => p.desafio.toLowerCase() !== limpo.desafio.toLowerCase());
        gravar(CHAVE_PEDIDOS, [limpo, ...outros].slice(0, MAX_PEDIDOS_GUARDADOS));
        return true;
      } catch {
        return false;
      }
    },
    pedidoDoDesafio: (desafio) => {
      try {
        return pedidosValidos().find((p) => p.desafio.toLowerCase() === desafio.toLowerCase()) ?? null;
      } catch {
        return null;
      }
    },
    pedidos: () => {
      try {
        return pedidosValidos();
      } catch {
        return [];
      }
    },
  };
}
