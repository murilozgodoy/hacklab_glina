// Leitura da AprovacaoGestora para o indexador e a conferência do cache (ADR 0028).
// Roda no navegador: nada de APIs do Node aqui.
import { abiAprovacaoGestora } from "./abis";
import { ErroDeLeitura } from "./eventos";
import type { LeitorDeSaldo } from "./indexar";
import type { Endereco } from "./tipos";

/**
 * Para cada impressão, se está aprovada pela gestora e não revogada, NUM BLOCO CERTO.
 * Falha de consulta não vira `false` (que tiraria o cadeado da foto em silêncio): lança `ErroDeLeitura`.
 */
export async function lerAprovacoes(
  leitor: LeitorDeSaldo,
  aprovacao: Endereco,
  impressoes: readonly string[],
  bloco: bigint,
  opcoes: { emParalelo?: number } = {},
): Promise<Record<string, boolean>> {
  const unicas = [...new Set(impressoes.map((i) => i.toLowerCase()))].sort();
  const resultado: Record<string, boolean> = {};
  const lote = Math.max(1, opcoes.emParalelo ?? 4);
  for (let i = 0; i < unicas.length; i += lote) {
    await Promise.all(
      unicas.slice(i, i + lote).map(async (impressao) => {
        let resposta: unknown;
        try {
          resposta = await leitor.readContract({
            address: aprovacao,
            abi: abiAprovacaoGestora,
            functionName: "aprovada",
            args: [impressao],
            blockNumber: bloco,
          });
        } catch (causa) {
          throw new ErroDeLeitura(`não foi possível ler a aprovação do cadeado ${impressao} no bloco ${bloco}`, { cause: causa });
        }
        if (typeof resposta !== "boolean") {
          throw new ErroDeLeitura(`resposta inesperada ao ler a aprovação do cadeado ${impressao}`, { codigo: "RESPOSTA_INVALIDA" });
        }
        resultado[impressao] = resposta;
      }),
    );
  }
  return resultado;
}
