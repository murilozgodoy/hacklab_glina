// Tentativas recusadas (seção 6.2): transferência, emissão ou resgate que o contrato recusou por
// causa de um bloqueio. Não deixam evento, então não vêm da leitura da rede: quem as grava é o
// script de setup, num arquivo. Aqui esse arquivo é conferido campo a campo antes de entrar no
// cache, porque o que entra no cache vai para a tela. Roda no navegador: nada de APIs do Node.
import type { Endereco, TentativaRecusada } from "./tipos";

const HASH = /^0x[0-9a-f]{64}$/;
const ENDERECO = /^0x[0-9a-f]{40}$/;
const INTEIRO_EM_TEXTO = /^(0|[1-9]\d*)$/;

/**
 * Confere e normaliza a lista: endereços e hash em minúsculas, uma tentativa por transação (a
 * última vale), em ordem de bloco. Lança erro que diz o item (contando do 1) e o campo.
 */
export function lerTentativasRecusadas(json: unknown): TentativaRecusada[] {
  if (!Array.isArray(json)) throw new Error("as tentativas recusadas precisam ser uma lista (seção 6.2)");
  const porTransacao = new Map<string, TentativaRecusada>();
  json.forEach((item: unknown, i) => {
    const recusar = (campo: string, esperado: string): never => {
      throw new Error(`tentativa recusada malformada, item ${i + 1}: o campo ${campo} precisa ser ${esperado}`);
    };
    if (typeof item !== "object" || item === null || Array.isArray(item)) throw new Error(`tentativa recusada malformada, item ${i + 1}: não é um objeto`);
    const t = item as Record<string, unknown>;
    const minusculas = (v: unknown) => (typeof v === "string" ? v.toLowerCase() : v);
    const naturalSeguro = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
    const enderecoOuNulo = (campo: string): Endereco | null => {
      const v = minusculas(t[campo]);
      if (v === null) return null;
      if (typeof v !== "string" || !ENDERECO.test(v)) return recusar(campo, "um endereço ou null");
      return v as Endereco;
    };

    const txHash = minusculas(t["txHash"]);
    if (typeof txHash !== "string" || !HASH.test(txHash)) return recusar("txHash", "o hash da transação (0x e 64 algarismos hexadecimais)");
    if (!naturalSeguro(t["bloco"])) return recusar("bloco", "um número inteiro");
    if (!naturalSeguro(t["timestamp"])) return recusar("timestamp", "um número inteiro (segundos)");
    const de = enderecoOuNulo("de");
    const para = enderecoOuNulo("para");
    if (typeof t["quantidade"] !== "string" || !INTEIRO_EM_TEXTO.test(t["quantidade"])) {
      return recusar("quantidade", "um inteiro em texto, em unidades mínimas");
    }
    const carteira = minusculas(t["carteira"]);
    if (typeof carteira !== "string" || !ENDERECO.test(carteira)) return recusar("carteira", "um endereço");
    if (carteira !== de && carteira !== para) return recusar("carteira", "a carteira bloqueada: a mesma de `de` ou de `para`");
    if (t["motivo"] !== "CARTEIRA_BLOQUEADA") return recusar("motivo", '"CARTEIRA_BLOQUEADA"');
    if (typeof t["fonte"] !== "string" || t["fonte"].trim() === "") return recusar("fonte", "um texto que diga de onde veio a informação");

    porTransacao.set(txHash, {
      txHash: txHash as TentativaRecusada["txHash"],
      bloco: t["bloco"],
      timestamp: t["timestamp"],
      de,
      para,
      quantidade: t["quantidade"],
      carteira: carteira as Endereco,
      motivo: "CARTEIRA_BLOQUEADA",
      fonte: t["fonte"],
    });
  });
  return [...porTransacao.values()].sort((a, b) => a.bloco - b.bloco || (a.txHash < b.txHash ? -1 : 1));
}
