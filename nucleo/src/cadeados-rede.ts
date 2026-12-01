// Leitura do contrato Cadeados para o indexador e o snapshot (seções 5.2 e 6.1, ADR 0023).
// As telas /provar e /verificar leem a raiz por fontes-rede.ts; aqui fica o que o indexador e
// o snapshot precisam: o cadeado de cada carteira e os dados para publicar a próxima foto.
// Roda no navegador: nada de APIs do Node aqui.
import { parseAbi } from "viem";
import { ErroDeLeitura } from "./eventos";
import type { LeitorDeSaldo } from "./indexar";
import { normalizarEndereco } from "./movimentos";
import { ErroSnapshot, fotoDoCache, type FotoMontada } from "./snapshot";
import type { Cache, Endereco } from "./tipos";

/** O que usamos do contrato Cadeados. Passa a vir de ./abis.ts quando esse arquivo chegar. */
export const ABI_CADEADOS = parseAbi([
  "function impressaoDe(address carteira) view returns (bytes32)",
  "function ultimoSnapshot() view returns (uint64)",
  "function raizDe(uint64 snapshotId) view returns (bytes32 raiz, uint64 bloco, uint32 nFolhas)",
  "function publicarRaiz(uint64 snapshotId, bytes32 raiz, uint64 bloco, uint32 nFolhas)",
]);

const HEX_32_BYTES = /^0x[0-9a-fA-F]{64}$/;

/**
 * Cadeado de cada carteira NUM BLOCO CERTO (`impressaoDe`). Sem cadeado: `null`.
 * Aqui falha de consulta não pode virar `null`, porque `null` quer dizer "sem cadeado" e
 * tiraria a carteira da foto: qualquer falha lança `ErroDeLeitura`.
 */
export async function lerImpressoes(
  leitor: LeitorDeSaldo,
  cadeados: Endereco,
  carteiras: readonly string[],
  bloco: bigint,
  opcoes: { emParalelo?: number } = {},
): Promise<Record<Endereco, string | null>> {
  const unicas = [...new Set(carteiras.map(normalizarEndereco))].sort();
  const impressoes: Record<Endereco, string | null> = {};
  const lote = Math.max(1, opcoes.emParalelo ?? 4);
  for (let i = 0; i < unicas.length; i += lote) {
    await Promise.all(
      unicas.slice(i, i + lote).map(async (carteira) => {
        let resposta: unknown;
        try {
          resposta = await leitor.readContract({
            address: cadeados,
            abi: ABI_CADEADOS,
            functionName: "impressaoDe",
            args: [carteira],
            blockNumber: bloco,
          });
        } catch (causa) {
          throw new ErroDeLeitura(`não foi possível ler o cadeado da carteira ${carteira} no bloco ${bloco}`, { cause: causa });
        }
        if (typeof resposta !== "string" || !HEX_32_BYTES.test(resposta)) {
          throw new ErroDeLeitura(`resposta inesperada ao ler o cadeado da carteira ${carteira}`, { codigo: "RESPOSTA_INVALIDA" });
        }
        impressoes[carteira] = /^0x0+$/.test(resposta) ? null : resposta.toLowerCase();
      }),
    );
  }
  return impressoes;
}

export type SnapshotPreparado = FotoMontada & {
  /** Argumentos de `publicarRaiz(snapshotId, raiz, bloco, nFolhas)`, prontos para enviar. */
  argumentos: readonly [bigint, `0x${string}`, bigint, number];
};

/**
 * Prepara a próxima foto a partir do cache do indexador:
 * - o número da foto é `ultimoSnapshot() + 1` (o contrato só aceita em sequência);
 * - o bloco da foto é o `blocoFinal` do cache, que o indexador só avança até o bloco finalizado.
 *   Uma foto publicada não se corrige, então ela não pode sair de um bloco que ainda pode mudar;
 * - recusa se esse bloco for anterior ao da foto já publicada (o contrato também recusaria).
 * Não envia nada: quem publica é o scripts/snapshot.ts, com a chave do ADMIN.
 */
export async function prepararSnapshot(e: {
  leitor: LeitorDeSaldo;
  cadeados: Endereco;
  cache: Cache;
  /** Dia em Brasília do bloco da foto (`diaEmBrasilia`). */
  dataISO: string;
}): Promise<SnapshotPreparado> {
  const ler = async (functionName: string, args: readonly unknown[]): Promise<unknown> => {
    try {
      return await e.leitor.readContract({ address: e.cadeados, abi: ABI_CADEADOS, functionName, args });
    } catch (causa) {
      throw new ErroDeLeitura(`não foi possível consultar ${functionName} no contrato Cadeados`, { cause: causa });
    }
  };

  const ultimo = await ler("ultimoSnapshot", []);
  if (typeof ultimo !== "bigint") throw new ErroDeLeitura("resposta inesperada de ultimoSnapshot", { codigo: "RESPOSTA_INVALIDA" });
  if (ultimo > 0n) {
    const anterior = await ler("raizDe", [ultimo]);
    const blocoAnterior = Array.isArray(anterior) ? (anterior[1] as unknown) : undefined;
    if (typeof blocoAnterior !== "bigint") throw new ErroDeLeitura("resposta inesperada de raizDe", { codigo: "RESPOSTA_INVALIDA" });
    if (BigInt(e.cache.blocoFinal) < blocoAnterior) {
      throw new ErroSnapshot(
        "BLOCO_DIFERENTE",
        `o cache vai até o bloco ${e.cache.blocoFinal} e a foto ${ultimo} já é do bloco ${blocoAnterior}: rode o indexador antes`,
      );
    }
  }

  const montada = await fotoDoCache(e.cache, { snapshotId: Number(ultimo) + 1, dataISO: e.dataISO });
  return {
    ...montada,
    argumentos: [ultimo + 1n, montada.raizHex as `0x${string}`, BigInt(montada.foto.bloco), montada.foto.folhas.length],
  };
}
