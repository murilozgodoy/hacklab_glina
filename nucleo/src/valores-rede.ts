// Leitura e publicação no contrato ValorCota, para o indexador e o snapshot (seções 4.5, 5.2 e
// 6.1, ADR 0023). As telas leem o valor de uma foto por fontes-rede.ts; aqui o indexador lê o
// valor de TODAS as fotos, para o cache, e o snapshot confere a sequência antes de publicar.
// Roda no navegador: nada de APIs do Node aqui.
import { parseAbi } from "viem";
import { ErroDeLeitura } from "./eventos";
import type { LeitorDeSaldo } from "./indexar";
import type { Cache, Endereco, ValorPublicado } from "./tipos";

/** O que usamos do contrato ValorCota. Passa a vir de ./abis.ts quando esse arquivo chegar. */
export const ABI_VALOR_COTA_LEITURA = parseAbi([
  "function ultimoSnapshot() view returns (uint64)",
  "function versaoAtual(uint64 snapshotId) view returns (uint32)",
  "function valorDe(uint64 snapshotId, uint32 versao) view returns (string dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6)",
  "function motivoDe(uint64 snapshotId, uint32 versao) view returns (string)",
  "function publicar(uint64 snapshotId, string dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6)",
]);

async function consultar(leitor: LeitorDeSaldo, valorCota: Endereco, functionName: string, args: readonly unknown[], bloco?: bigint): Promise<unknown> {
  try {
    return await leitor.readContract({
      address: valorCota,
      abi: ABI_VALOR_COTA_LEITURA,
      functionName,
      args,
      ...(bloco === undefined ? {} : { blockNumber: bloco }),
    });
  } catch (causa) {
    throw new ErroDeLeitura(`não foi possível consultar ${functionName} no contrato ValorCota`, { cause: causa });
  }
}

/** Número da última foto com valor publicado. Zero: nenhuma. */
export async function ultimoSnapshotComValor(leitor: LeitorDeSaldo, valorCota: Endereco, bloco?: bigint): Promise<number> {
  const ultimo = await consultar(leitor, valorCota, "ultimoSnapshot", [], bloco);
  if (typeof ultimo !== "bigint" || ultimo < 0n || ultimo > 1_000_000n) {
    throw new ErroDeLeitura("resposta inesperada de ultimoSnapshot no ValorCota", { codigo: "RESPOSTA_INVALIDA" });
  }
  return Number(ultimo);
}

/**
 * Valor da cota de cada foto, na versão mais nova, como estava num bloco (o mesmo dos saldos).
 * `corrigido` é verdadeiro quando a versão é maior que 1: toda correção muda de fato o preço
 * ou o câmbio. Qualquer falha de consulta lança `ErroDeLeitura`: valor que não pôde ser lido
 * não some do cache em silêncio.
 */
export async function lerValores(leitor: LeitorDeSaldo, valorCota: Endereco, bloco?: bigint): Promise<Cache["valores"]> {
  const ultimo = await ultimoSnapshotComValor(leitor, valorCota, bloco);
  const valores: Cache["valores"] = {};
  for (let snapshotId = 1; snapshotId <= ultimo; snapshotId++) {
    const versao = await consultar(leitor, valorCota, "versaoAtual", [BigInt(snapshotId)], bloco);
    if (typeof versao !== "number" || !Number.isSafeInteger(versao) || versao < 1) {
      throw new ErroDeLeitura(`resposta inesperada de versaoAtual(${snapshotId})`, { codigo: "RESPOSTA_INVALIDA" });
    }
    const valor = await consultar(leitor, valorCota, "valorDe", [BigInt(snapshotId), versao], bloco);
    const [dataISO, preco, cambio] = Array.isArray(valor) ? (valor as unknown[]) : [];
    if (typeof dataISO !== "string" || typeof preco !== "bigint" || typeof cambio !== "bigint" || preco <= 0n || cambio <= 0n) {
      throw new ErroDeLeitura(`resposta inesperada de valorDe(${snapshotId}, ${versao})`, { codigo: "RESPOSTA_INVALIDA" });
    }
    const publicado: ValorPublicado = {
      versao,
      dataISO,
      precoCotaUSD6: preco.toString(),
      cambioBRLporUSD6: cambio.toString(),
      corrigido: versao > 1,
    };
    if (versao > 1) {
      // Motivo da correção, para a tela mostrar sem buscar o evento. É texto da gestora.
      const motivo = await consultar(leitor, valorCota, "motivoDe", [BigInt(snapshotId), versao], bloco);
      if (typeof motivo !== "string") {
        throw new ErroDeLeitura(`resposta inesperada de motivoDe(${snapshotId}, ${versao})`, { codigo: "RESPOSTA_INVALIDA" });
      }
      publicado.motivo = motivo;
    }
    valores[String(snapshotId)] = publicado;
  }
  return valores;
}
