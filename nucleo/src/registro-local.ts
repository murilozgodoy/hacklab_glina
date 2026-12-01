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
};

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

  return {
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
