// Foto pública do dia: lista "cadeado -> saldo" e a árvore que sai dela
// (seções 5.2 Snapshot e Árvore, e 6.3 do CLAUDE.md). Dono: B (Nader).
// O navegador baixa a foto inteira, recalcula a raiz e acha sozinho a posição do investidor.
import { poseidon2, paraBytes32 } from "./poseidon";
import { MAX_FOLHAS, MODULO_BN254, PROFUNDIDADE_ARVORE } from "./constantes";
import type { Foto } from "./tipos";

export type CodigoErroFoto =
  | "FORMATO_INVALIDO"
  | "PROFUNDIDADE_INVALIDA"
  | "FOLHAS_DEMAIS"
  | "IMPRESSAO_INVALIDA"
  | "IMPRESSAO_FORA_DO_CAMPO"
  | "FORA_DE_ORDEM"
  | "IMPRESSAO_DUPLICADA"
  | "SALDO_INVALIDO";

export class ErroFoto extends Error {
  readonly codigo: CodigoErroFoto;
  constructor(codigo: CodigoErroFoto, detalhe?: string) {
    super(detalhe ? `${codigo}: ${detalhe}` : codigo);
    this.name = "ErroFoto";
    this.codigo = codigo;
  }
}

/** Posição de um cadeado na foto: tudo o que o comprovante precisa além do segredo. */
export type PosicaoNaFoto = { indice: number; saldo: bigint; caminho: bigint[]; raiz: bigint };

const HEX_32_BYTES = /^0x[0-9a-fA-F]{64}$/;
const DECIMAL = /^(0|[1-9][0-9]{0,19})$/;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const LIMITE_U64 = 2n ** 64n;

/** Elemento do campo como texto: "0x" e 64 algarismos hexadecimais minúsculos (32 bytes). */
export function campoParaHex(valor: bigint): string {
  return "0x" + Array.from(paraBytes32(valor), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** O inverso de campoParaHex. Devolve null se o texto não tem 32 bytes em hexadecimal ou não é menor que o módulo. */
export function hexParaCampo(texto: unknown): bigint | null {
  if (typeof texto !== "string" || !HEX_32_BYTES.test(texto)) return null;
  const valor = BigInt(texto);
  return valor < MODULO_BN254 ? valor : null;
}

function inteiroNaoNegativo(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}

type FotoLida = { foto: Foto; impressoes: bigint[]; saldos: bigint[] };

// Uma passada só: valida e já devolve os números, para ninguém converter texto duas vezes.
function lerFoto(json: unknown): FotoLida {
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new ErroFoto("FORMATO_INVALIDO", "a foto não é um objeto");
  }
  const { snapshotId, bloco, dataISO, profundidade, folhas } = json as Record<string, unknown>;
  if (profundidade !== PROFUNDIDADE_ARVORE) throw new ErroFoto("PROFUNDIDADE_INVALIDA", String(profundidade));
  if (!inteiroNaoNegativo(snapshotId)) throw new ErroFoto("FORMATO_INVALIDO", "snapshotId");
  if (!inteiroNaoNegativo(bloco)) throw new ErroFoto("FORMATO_INVALIDO", "bloco");
  if (typeof dataISO !== "string" || !DATA_ISO.test(dataISO)) throw new ErroFoto("FORMATO_INVALIDO", "dataISO");
  if (!Array.isArray(folhas)) throw new ErroFoto("FORMATO_INVALIDO", "folhas");
  if (folhas.length > MAX_FOLHAS) throw new ErroFoto("FOLHAS_DEMAIS", `${folhas.length} cadeados`);

  const impressoes: bigint[] = [];
  const saldos: bigint[] = [];
  const limpas: [string, string][] = [];
  for (let i = 0; i < folhas.length; i++) {
    const par: unknown = folhas[i];
    if (!Array.isArray(par) || par.length !== 2) throw new ErroFoto("FORMATO_INVALIDO", `folha ${i}`);
    const [textoImpressao, textoSaldo] = par as [unknown, unknown];

    if (typeof textoImpressao !== "string" || !HEX_32_BYTES.test(textoImpressao)) {
      throw new ErroFoto("IMPRESSAO_INVALIDA", `folha ${i}`);
    }
    const imp = BigInt(textoImpressao);
    if (imp === 0n) throw new ErroFoto("IMPRESSAO_INVALIDA", `folha ${i}: impressão zero`);
    if (imp >= MODULO_BN254) throw new ErroFoto("IMPRESSAO_FORA_DO_CAMPO", `folha ${i}`);

    if (typeof textoSaldo !== "string" || !DECIMAL.test(textoSaldo)) {
      throw new ErroFoto("SALDO_INVALIDO", `folha ${i}`);
    }
    const saldo = BigInt(textoSaldo);
    if (saldo >= LIMITE_U64) throw new ErroFoto("SALDO_INVALIDO", `folha ${i}: não cabe em u64`);

    // Ordem estritamente crescente como inteiro: garante também que não há duplicata.
    const anterior = impressoes[i - 1];
    if (anterior !== undefined) {
      if (imp === anterior) throw new ErroFoto("IMPRESSAO_DUPLICADA", `folha ${i}`);
      if (imp < anterior) throw new ErroFoto("FORA_DE_ORDEM", `folha ${i}`);
    }

    impressoes.push(imp);
    saldos.push(saldo);
    limpas.push([textoImpressao, textoSaldo]);
  }

  return { foto: { snapshotId, bloco, dataISO, profundidade: 8, folhas: limpas }, impressoes, saldos };
}

/**
 * Confere o formato da foto (seção 6.3) e devolve só os campos conhecidos.
 * Estrita: profundidade 8, no máximo 256 folhas, impressões em ordem estritamente crescente como
 * inteiro, diferentes de zero e menores que o campo, saldos em u64. Lança ErroFoto.
 */
export function validarFoto(json: unknown): Foto {
  return lerFoto(json).foto;
}

// Árvore de profundidade fixa 8, completada com zeros (seção 5.2, Árvore; ADR 0010).
// niveis[0] são as 256 posições; niveis[8] tem só a raiz. Sempre 255 hashes.
// TODO: o miolo passa a chamar nucleo/src/arvore.ts (montarArvore, caminho, raiz) quando ele
// entrar na main. Enquanto isso fica aqui, pequeno e interno; o teste de integração com prova
// real garante que o resultado é o que o circuito espera.
async function niveisDaArvore(impressoes: bigint[], saldos: bigint[]): Promise<bigint[][]> {
  let nivel: bigint[] = new Array<bigint>(MAX_FOLHAS).fill(0n);
  for (let i = 0; i < impressoes.length; i++) {
    nivel[i] = await poseidon2([impressoes[i]!, saldos[i]!]); // folha = Poseidon2(impressao, saldo)
  }
  const niveis = [nivel];
  for (let k = 0; k < PROFUNDIDADE_ARVORE; k++) {
    const acima: bigint[] = [];
    for (let i = 0; i < nivel.length; i += 2) acima.push(await poseidon2([nivel[i]!, nivel[i + 1]!]));
    niveis.push(acima);
    nivel = acima;
  }
  return niveis;
}

/** Raiz da árvore da foto. É o número que precisa ser igual à raiz publicada on-chain. Lança ErroFoto se a foto é malformada. */
export async function raizDaFoto(foto: Foto): Promise<bigint> {
  const { impressoes, saldos } = lerFoto(foto);
  const niveis = await niveisDaArvore(impressoes, saldos);
  return niveis[PROFUNDIDADE_ARVORE]![0]!;
}

/**
 * Acha o cadeado na foto e devolve o que o comprovante precisa: posição, saldo, caminho e raiz.
 * Devolve null se a impressão não está na foto. Tudo acontece no aparelho: nada é enviado a servidor.
 */
export async function localizarNaFoto(foto: Foto, impressao: bigint): Promise<PosicaoNaFoto | null> {
  const { impressoes, saldos } = lerFoto(foto);
  const indice = impressoes.indexOf(impressao);
  if (indice < 0) return null;

  const niveis = await niveisDaArvore(impressoes, saldos);
  const caminho: bigint[] = [];
  // No nível k, a irmã é a posição vizinha: troca o último bit.
  for (let k = 0, pos = indice; k < PROFUNDIDADE_ARVORE; k++, pos >>= 1) caminho.push(niveis[k]![pos ^ 1]!);
  return { indice, saldo: saldos[indice]!, caminho, raiz: niveis[PROFUNDIDADE_ARVORE]![0]! };
}

/**
 * Quantos cadeados da foto têm saldo maior ou igual ao mínimo (o grupo de anonimato, seção 4.7).
 * Com menos de 5, a tela mostra o aviso de privacidade fraca.
 */
export function grupoDeAnonimato(foto: Foto, minimo: bigint): number {
  return lerFoto(foto).saldos.filter((saldo) => saldo >= minimo).length;
}

/** Abaixo disto, o comprovante aponta para poucas pessoas (seção 4.7). */
export const GRUPO_MINIMO_DE_ANONIMATO = 5;
