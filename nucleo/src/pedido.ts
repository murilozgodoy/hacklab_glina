// Pedido de quem verifica, resposta do investidor e o texto que viaja no link
// (seções 4.6 e 6.3 do CLAUDE.md). Dono: B (Nader).
// Sem servidor: o pedido e a resposta vão no fragmento da URL (#...), que nunca é enviado a servidor.
import { impressao, poseidon2, paraBytes32, deBytes32 } from "./poseidon";
import { CODIGO_MOTIVO, MODULO_BN254 } from "./constantes";
import { converterBRLparaCotas, precoECambio, MAX_U64 } from "./conversao";
import { campoParaHex, localizarNaFoto } from "./foto";
import type { Comprovante, EntradaComprovante } from "./comprovante";
import type { Foto, Motivo, Pedido, Resposta, ValorPublicado } from "./tipos";

export type CodigoErroFormato =
  | "NAO_E_TEXTO"
  | "TEXTO_GRANDE_DEMAIS"
  | "VERSAO_DESCONHECIDA"
  | "CAMPO_FALTANDO"
  | "LIXO_NO_FIM"
  | "TIPO_ERRADO"
  | "MOTIVO_DESCONHECIDO"
  | "FORA_DO_CAMPO"
  | "FORA_DE_U64"
  /** A prova é mais curta que a do circuito: o comprovante foi cortado no caminho (link, mensagem, cópia). */
  | "COMPROVANTE_INCOMPLETO";

/** Pedido, resposta ou texto de link malformado. `campo` diz onde, quando dá para saber. */
export class ErroDeFormato extends Error {
  readonly codigo: CodigoErroFormato;
  readonly campo: string | undefined;
  constructor(codigo: CodigoErroFormato, campo?: string) {
    super(campo ? `${codigo}: ${campo}` : codigo);
    this.name = "ErroDeFormato";
    this.codigo = codigo;
    this.campo = campo;
  }
}

/** Versão do circuito que este núcleo sabe conferir (campo versaoCircuito da resposta). */
export const VERSAO_CIRCUITO = "1";

/**
 * Tamanho da prova do circuito da versão VERSAO_CIRCUITO, em bytes. É fixo: o UltraHonk com
 * conhecimento zero gera sempre o mesmo tamanho para o mesmo circuito (medido em 30/11 e conferido
 * com prova real em test/comprovante-invalido.test.ts). Mudou o circuito, muda este número.
 */
export const TAMANHO_PROVA = 14_656;
/** A mesma prova em base64url, sem preenchimento: 19.542 caracteres. */
export const TAMANHO_PROVA_BASE64 = Math.ceil((TAMANHO_PROVA * 4) / 3);

const VERSAO_TEXTO_PEDIDO = "p1";
/** O mesmo pedido só com algarismos e pontos, para links enviados por WhatsApp e e-mail (o "_" vira itálico). */
const VERSAO_TEXTO_PEDIDO_LINK = "p2";
const VERSAO_TEXTO_RESPOSTA = "r1";
/** A mesma resposta só com letras maiúsculas e algarismos, para o link de volta por WhatsApp e e-mail. */
const VERSAO_TEXTO_RESPOSTA_LINK = "r2";
const MAX_TEXTO_PEDIDO = 512;
const MAX_TEXTO_RESPOSTA = 90_000; // folga larga: a resposta tem cerca de 19.700 caracteres

const MOTIVOS = Object.keys(CODIGO_MOTIVO) as Motivo[];
const MAX_VERSAO_VALOR = 2 ** 32 - 1; // uint32 no contrato ValorCota

const DECIMAL = /^(0|[1-9][0-9]{0,77})$/;
const HEX_32_BYTES = /^0x[0-9a-fA-F]{64}$/;

// ---------- base64url, sem preenchimento ----------

const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const VALOR_DO_CARACTERE = new Int8Array(128).fill(-1);
for (let i = 0; i < ALFABETO.length; i++) VALOR_DO_CARACTERE[ALFABETO.charCodeAt(i)] = i;

export function paraBase64Url(bytes: Uint8Array): string {
  const partes: string[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    let grupo = ALFABETO[b0 >> 2]! + ALFABETO[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)]!;
    if (b1 !== undefined) grupo += ALFABETO[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)]!;
    if (b2 !== undefined) grupo += ALFABETO[b2 & 63]!;
    partes.push(grupo);
  }
  return partes.join("");
}

/** Estrito: só o alfabeto base64url, sem "=", e só a forma canônica (bits de sobra zerados). Devolve null se não for. */
export function deBase64Url(texto: string): Uint8Array | null {
  if (typeof texto !== "string" || texto.length % 4 === 1) return null;
  const valores = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    const v = c < 128 ? VALOR_DO_CARACTERE[c]! : -1;
    if (v < 0) return null;
    valores[i] = v;
  }
  const bytes = new Uint8Array(Math.floor((texto.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < valores.length; i += 4) {
    const v0 = valores[i]!;
    const v1 = valores[i + 1]!; // existe sempre: o comprimento nunca deixa 1 caractere sozinho
    const tem2 = i + 2 < valores.length;
    const tem3 = i + 3 < valores.length;
    const v2 = tem2 ? valores[i + 2]! : 0;
    const v3 = tem3 ? valores[i + 3]! : 0;
    if (!tem2 && (v1 & 15) !== 0) return null;
    if (tem2 && !tem3 && (v2 & 3) !== 0) return null;
    bytes[o++] = (v0 << 2) | (v1 >> 4);
    if (tem2) bytes[o++] = ((v1 & 15) << 4) | (v2 >> 2);
    if (tem3) bytes[o++] = ((v2 & 3) << 6) | v3;
  }
  return bytes;
}

// ---------- base32 (RFC 4648, sem preenchimento): só A-Z e 2-7 ----------

const ALFABETO_32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** A prova em base32: 23.450 caracteres, só letras maiúsculas e algarismos. */
export const TAMANHO_PROVA_BASE32 = Math.ceil((TAMANHO_PROVA * 8) / 5);

export function paraBase32(bytes: Uint8Array): string {
  let saida = "";
  let acumulado = 0;
  let bits = 0;
  for (const b of bytes) {
    acumulado = ((acumulado << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      saida += ALFABETO_32[(acumulado >> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) saida += ALFABETO_32[(acumulado << (5 - bits)) & 31];
  return saida;
}

/** Estrito: só o alfabeto, comprimento possível e bits de sobra zerados. Devolve null se não for. */
export function deBase32(texto: string): Uint8Array | null {
  if (typeof texto !== "string" || [1, 3, 6].includes(texto.length % 8)) return null;
  const bytes = new Uint8Array(Math.floor((texto.length * 5) / 8));
  let acumulado = 0;
  let bits = 0;
  let o = 0;
  for (let i = 0; i < texto.length; i++) {
    const v = ALFABETO_32.indexOf(texto[i]!);
    if (v < 0) return null;
    acumulado = ((acumulado << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bytes[o++] = (acumulado >> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  if ((acumulado & ((1 << bits) - 1)) !== 0) return null;
  return bytes;
}

// ---------- leitura estrita de cada tipo de campo ----------

function exigir(v: unknown, campo: string): void {
  if (v === undefined || v === null) throw new ErroDeFormato("CAMPO_FALTANDO", campo);
}

function lerDecimal(v: unknown, campo: string): bigint {
  exigir(v, campo);
  if (typeof v !== "string" || !DECIMAL.test(v)) throw new ErroDeFormato("TIPO_ERRADO", campo);
  return BigInt(v);
}

function lerU64(v: unknown, campo: string): bigint {
  const n = lerDecimal(v, campo);
  if (n > MAX_U64) throw new ErroDeFormato("FORA_DE_U64", campo);
  return n;
}

function lerHexDoCampo(v: unknown, campo: string): bigint {
  exigir(v, campo);
  if (typeof v !== "string" || !HEX_32_BYTES.test(v)) throw new ErroDeFormato("TIPO_ERRADO", campo);
  const n = BigInt(v);
  if (n >= MODULO_BN254) throw new ErroDeFormato("FORA_DO_CAMPO", campo);
  return n;
}

function lerMotivo(v: unknown): Motivo {
  exigir(v, "motivo");
  if (typeof v !== "string") throw new ErroDeFormato("TIPO_ERRADO", "motivo");
  if (!MOTIVOS.includes(v as Motivo)) throw new ErroDeFormato("MOTIVO_DESCONHECIDO", "motivo");
  return v as Motivo;
}

function lerValorBRL6(n: bigint): bigint {
  if (typeof n !== "bigint" || n <= 0n) throw new ErroDeFormato("TIPO_ERRADO", "valorBRL6");
  if (n >= MODULO_BN254) throw new ErroDeFormato("FORA_DO_CAMPO", "valorBRL6");
  return n;
}

function lerSnapshotId(v: unknown): number {
  exigir(v, "snapshotId");
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) throw new ErroDeFormato("TIPO_ERRADO", "snapshotId");
  return v;
}

function lerVersaoValor(v: unknown): number {
  exigir(v, "versaoValor");
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > MAX_VERSAO_VALOR) {
    throw new ErroDeFormato("TIPO_ERRADO", "versaoValor");
  }
  return v;
}

function lerCampo(n: bigint, campo: string): bigint {
  if (typeof n !== "bigint" || n < 0n) throw new ErroDeFormato("TIPO_ERRADO", campo);
  if (n >= MODULO_BN254) throw new ErroDeFormato("FORA_DO_CAMPO", campo);
  return n;
}

const SO_BASE64URL = /^[A-Za-z0-9_-]+$/;

/**
 * O tamanho é conferido ANTES de decodificar. Só com caracteres de base64url e mais curta que a
 * prova do circuito: o comprovante foi cortado (COMPROVANTE_INCOMPLETO). Com outro caractere, ou
 * mais longa: ilegível (TIPO_ERRADO).
 */
function lerProva(v: unknown): Uint8Array {
  exigir(v, "prova");
  if (typeof v !== "string" || v.length === 0 || !SO_BASE64URL.test(v)) throw new ErroDeFormato("TIPO_ERRADO", "prova");
  if (v.length < TAMANHO_PROVA_BASE64) throw new ErroDeFormato("COMPROVANTE_INCOMPLETO", "prova");
  if (v.length > TAMANHO_PROVA_BASE64) throw new ErroDeFormato("TIPO_ERRADO", "prova");
  const bytes = deBase64Url(v);
  if (bytes === null || bytes.length !== TAMANHO_PROVA) throw new ErroDeFormato("TIPO_ERRADO", "prova");
  return bytes;
}

function objeto(v: unknown, nome: string): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new ErroDeFormato("TIPO_ERRADO", nome);
  return v as Record<string, unknown>;
}

// ---------- pedido ----------

/** O pedido com os números já lidos, para fazer conta. */
export type PedidoEmNumeros = {
  motivo: Motivo;
  valorBRL6: bigint;
  snapshotId: number;
  versaoValor: number;
  aleatorio: bigint;
  minimo: bigint;
  desafio: bigint;
};

/** Lê um pedido de origem desconhecida (link, localStorage). Estrito; lança ErroDeFormato. */
export function pedidoEmNumeros(pedido: unknown): PedidoEmNumeros {
  const p = objeto(pedido, "pedido");
  return {
    motivo: lerMotivo(p.motivo),
    valorBRL6: lerValorBRL6(lerDecimal(p.valorBRL6, "valorBRL6")),
    snapshotId: lerSnapshotId(p.snapshotId),
    versaoValor: lerVersaoValor(p.versaoValor),
    aleatorio: lerHexDoCampo(p.aleatorio, "aleatorio"),
    minimo: lerU64(p.minimo, "minimo"),
    desafio: lerHexDoCampo(p.desafio, "desafio"),
  };
}

function pedidoEmTexto(n: PedidoEmNumeros): Pedido {
  return {
    motivo: n.motivo,
    valorBRL6: n.valorBRL6.toString(),
    snapshotId: n.snapshotId,
    versaoValor: n.versaoValor,
    aleatorio: campoParaHex(n.aleatorio),
    minimo: n.minimo.toString(),
    desafio: campoParaHex(n.desafio),
  };
}

/** Confere o formato e devolve o pedido só com os campos conhecidos, na forma canônica. Lança ErroDeFormato. */
export function validarPedido(pedido: unknown): Pedido {
  return pedidoEmTexto(pedidoEmNumeros(pedido));
}

/** "Mais de" (investidor qualificado) em vez de "pelo menos" (seção 4.5). */
export function motivoEhEstrito(motivo: Motivo): boolean {
  return motivo === "INVESTIDOR_QUALIFICADO";
}

export type CamposDoDesafio = {
  motivo: Motivo;
  valorBRL6: bigint;
  snapshotId: number;
  versaoValor: number;
  aleatorio: bigint;
};

/**
 * Código de pedido: Poseidon2(código do motivo, valorBRL6, snapshotId, versaoValor, aleatorio).
 * Amarra o motivo, o valor e a versão do preço ao comprovante. Lança ErroDeFormato se algum campo é inválido.
 */
export async function calcularDesafio(c: CamposDoDesafio): Promise<bigint> {
  const motivo = lerMotivo(c.motivo);
  return poseidon2([
    CODIGO_MOTIVO[motivo],
    lerValorBRL6(c.valorBRL6),
    BigInt(lerSnapshotId(c.snapshotId)),
    BigInt(lerVersaoValor(c.versaoValor)),
    lerCampo(c.aleatorio, "aleatorio"),
  ]);
}

// 31 bytes: sempre menor que o módulo do campo (que tem quase 254 bits).
function sortearAleatorio(): bigint {
  const bytes = new Uint8Array(31);
  globalThis.crypto.getRandomValues(bytes);
  return deBytes32(bytes);
}

export type EntradaPedido = {
  motivo: Motivo;
  valorBRL6: bigint;
  snapshotId: number;
  /** Preço e câmbio publicados para o snapshot, na versão que vale agora. */
  valor: ValorPublicado;
  /** Só para testes. Sem ele, é sorteado com crypto.getRandomValues. */
  aleatorio?: bigint;
};

/**
 * Monta o pedido de quem verifica. O mínimo sai da conversão da seção 4.5 com o preço e o câmbio
 * de `valor`; investidor qualificado usa a conversão estrita.
 * Lança ErroConversao (preço ou câmbio ausente ou inválido) ou ErroDeFormato.
 */
export async function criarPedido(e: EntradaPedido): Promise<Pedido> {
  const motivo = lerMotivo(e.motivo);
  const valorBRL6 = lerValorBRL6(e.valorBRL6);
  const { precoCotaUSD6, cambioBRLporUSD6 } = precoECambio(e.valor);
  const minimo = converterBRLparaCotas({ valorBRL6, precoCotaUSD6, cambioBRLporUSD6, estrito: motivoEhEstrito(motivo) });
  const campos = {
    motivo,
    valorBRL6,
    snapshotId: e.snapshotId,
    versaoValor: e.valor.versao,
    aleatorio: e.aleatorio ?? sortearAleatorio(),
  };
  const desafio = await calcularDesafio(campos);
  return pedidoEmTexto({ ...campos, minimo, desafio });
}

// ---------- resposta ----------

export type RespostaEmNumeros = {
  snapshotId: number;
  raiz: bigint;
  minimo: bigint;
  desafio: bigint;
  nullifier: bigint;
  prova: Uint8Array;
};

/** Lê uma resposta de origem desconhecida. Estrita; lança ErroDeFormato. */
export function respostaEmNumeros(resposta: unknown): RespostaEmNumeros {
  const r = objeto(resposta, "resposta");
  exigir(r.versaoCircuito, "versaoCircuito");
  if (typeof r.versaoCircuito !== "string") throw new ErroDeFormato("TIPO_ERRADO", "versaoCircuito");
  if (r.versaoCircuito !== VERSAO_CIRCUITO) throw new ErroDeFormato("VERSAO_DESCONHECIDA", "versaoCircuito");
  return {
    snapshotId: lerSnapshotId(r.snapshotId),
    raiz: lerHexDoCampo(r.raiz, "raiz"),
    minimo: lerU64(r.minimo, "minimo"),
    desafio: lerHexDoCampo(r.desafio, "desafio"),
    nullifier: lerHexDoCampo(r.nullifier, "nullifier"),
    prova: lerProva(r.prova),
  };
}

function respostaEmTexto(n: RespostaEmNumeros): Resposta {
  return {
    versaoCircuito: VERSAO_CIRCUITO,
    snapshotId: n.snapshotId,
    raiz: campoParaHex(n.raiz),
    minimo: n.minimo.toString(),
    desafio: campoParaHex(n.desafio),
    nullifier: campoParaHex(n.nullifier),
    prova: paraBase64Url(n.prova),
  };
}

/** Confere o formato e devolve a resposta só com os campos conhecidos, na forma canônica. Lança ErroDeFormato. */
export function validarResposta(resposta: unknown): Resposta {
  return respostaEmTexto(respostaEmNumeros(resposta));
}

/** Do comprovante gerado pelo motor para a resposta que viaja (seção 6.3). A prova fica em base64url. */
export function montarResposta(comprovante: Comprovante, snapshotId: number): Resposta {
  const c = objeto(comprovante, "comprovante");
  const publicos = objeto(c.publicos, "publicos") as Comprovante["publicos"];
  if (!(c.prova instanceof Uint8Array) || c.prova.length !== TAMANHO_PROVA) {
    throw new ErroDeFormato("TIPO_ERRADO", "prova");
  }
  const minimo = lerCampo(publicos.minimo, "minimo");
  if (minimo > MAX_U64) throw new ErroDeFormato("FORA_DE_U64", "minimo");
  return respostaEmTexto({
    snapshotId: lerSnapshotId(snapshotId),
    raiz: lerCampo(publicos.raiz, "raiz"),
    minimo,
    desafio: lerCampo(publicos.desafio, "desafio"),
    nullifier: lerCampo(publicos.nullifier, "nullifier"),
    prova: c.prova,
  });
}

/** O inverso de montarResposta: o que o motor precisa para verificar. Lança ErroDeFormato. */
export function respostaParaComprovante(resposta: Resposta): Comprovante {
  const { prova, raiz, minimo, desafio, nullifier } = respostaEmNumeros(resposta);
  return { prova, publicos: { raiz, minimo, desafio, nullifier } };
}

// ---------- texto para o fragmento da URL ----------
// Campos separados por ".", só com caracteres de base64url. Números pequenos em decimal;
// elementos do campo em base64url de 32 bytes (43 caracteres); a prova em base64url, uma vez só.
// O último campo é sempre decimal, para o texto terminar em algarismo: aplicativos de mensagem
// costumam cortar "-", "_" e "." do fim de um link.
//   pedido:   p1.<motivo>.<valorBRL6>.<snapshotId>.<versaoValor>.<aleatorio>.<desafio>.<minimo>
//   resposta: r1.<versaoCircuito>.<snapshotId>.<raiz>.<desafio>.<nullifier>.<prova>.<minimo>

function campoParaBase64(valor: bigint): string {
  return paraBase64Url(paraBytes32(valor));
}

function base64ParaHex(texto: string, campo: string): string {
  const bytes = texto.length === 43 ? deBase64Url(texto) : null;
  if (bytes === null) throw new ErroDeFormato("TIPO_ERRADO", campo);
  const valor = deBytes32(bytes);
  if (valor >= MODULO_BN254) throw new ErroDeFormato("FORA_DO_CAMPO", campo);
  return campoParaHex(valor);
}

function decimalParaNumero(texto: string, campo: string): number {
  if (!/^(0|[1-9][0-9]{0,15})$/.test(texto)) throw new ErroDeFormato("TIPO_ERRADO", campo);
  return Number(texto);
}

function separar(texto: unknown, versao: string, campos: number, maximo: number): string[] {
  if (typeof texto !== "string") throw new ErroDeFormato("NAO_E_TEXTO");
  if (texto.length > maximo) throw new ErroDeFormato("TEXTO_GRANDE_DEMAIS");
  if (texto.length === 0) throw new ErroDeFormato("CAMPO_FALTANDO");
  const partes = texto.split(".");
  if (partes[0] !== versao) throw new ErroDeFormato("VERSAO_DESCONHECIDA");
  if (partes.length < campos) throw new ErroDeFormato("CAMPO_FALTANDO");
  if (partes.length > campos) throw new ErroDeFormato("LIXO_NO_FIM");
  return partes;
}

/** Texto do pedido para o link (cerca de 120 caracteres). Lança ErroDeFormato se o pedido é malformado. */
export function codificarPedido(pedido: Pedido): string {
  const n = pedidoEmNumeros(pedido);
  return [
    VERSAO_TEXTO_PEDIDO,
    CODIGO_MOTIVO[n.motivo].toString(),
    n.valorBRL6.toString(),
    n.snapshotId.toString(),
    n.versaoValor.toString(),
    campoParaBase64(n.aleatorio),
    campoParaBase64(n.desafio),
    n.minimo.toString(),
  ].join(".");
}

/**
 * O pedido para ir num link de mensagem (p2): os mesmos campos do p1, com o número aleatório e o
 * código do pedido em decimal. Só algarismos e pontos: nada que o WhatsApp formate ou corte.
 */
export function codificarPedidoParaLink(pedido: Pedido): string {
  const n = pedidoEmNumeros(pedido);
  return [
    VERSAO_TEXTO_PEDIDO_LINK,
    CODIGO_MOTIVO[n.motivo].toString(),
    n.valorBRL6.toString(),
    n.snapshotId.toString(),
    n.versaoValor.toString(),
    n.aleatorio.toString(),
    n.desafio.toString(),
    n.minimo.toString(),
  ].join(".");
}

function decimalDoCampoParaHex(texto: string, campo: string): string {
  if (!DECIMAL.test(texto)) throw new ErroDeFormato("TIPO_ERRADO", campo);
  const valor = BigInt(texto);
  if (valor >= MODULO_BN254) throw new ErroDeFormato("FORA_DO_CAMPO", campo);
  return campoParaHex(valor);
}

/**
 * O inverso de codificarPedido (p1) e de codificarPedidoParaLink (p2). Estrito: recusa campo faltando, tipo errado, número fora do campo,
 * lixo no fim e versão desconhecida. Para qualquer texto, ou devolve um pedido ou lança ErroDeFormato.
 * Só confere o formato: quem confere o conteúdo é conferirPedido (conferencia.ts).
 */
export function decodificarPedido(texto: string): Pedido {
  const ehLink = typeof texto === "string" && texto.startsWith(VERSAO_TEXTO_PEDIDO_LINK + ".");
  const p = separar(texto, ehLink ? VERSAO_TEXTO_PEDIDO_LINK : VERSAO_TEXTO_PEDIDO, 8, MAX_TEXTO_PEDIDO) as [
    string, string, string, string, string, string, string, string,
  ];
  const motivo = MOTIVOS.find((m) => CODIGO_MOTIVO[m].toString() === p[1]);
  if (motivo === undefined) throw new ErroDeFormato("MOTIVO_DESCONHECIDO", "motivo");
  return validarPedido({
    motivo,
    valorBRL6: p[2],
    snapshotId: decimalParaNumero(p[3], "snapshotId"),
    versaoValor: decimalParaNumero(p[4], "versaoValor"),
    aleatorio: ehLink ? decimalDoCampoParaHex(p[5], "aleatorio") : base64ParaHex(p[5], "aleatorio"),
    desafio: ehLink ? decimalDoCampoParaHex(p[6], "desafio") : base64ParaHex(p[6], "desafio"),
    minimo: p[7],
  });
}

/** Texto da resposta para o link. A prova aparece em base64url uma vez só. Lança ErroDeFormato. */
export function codificarResposta(resposta: Resposta): string {
  const n = respostaEmNumeros(resposta);
  return [
    VERSAO_TEXTO_RESPOSTA,
    VERSAO_CIRCUITO,
    n.snapshotId.toString(),
    campoParaBase64(n.raiz),
    campoParaBase64(n.desafio),
    campoParaBase64(n.nullifier),
    paraBase64Url(n.prova),
    n.minimo.toString(),
  ].join(".");
}

/**
 * A resposta para ir num link de mensagem (r2): os mesmos campos do r1, com os números em decimal e a
 * prova em base32. Só letras maiúsculas, algarismos e pontos: nada que o WhatsApp formate ou corte.
 */
export function codificarRespostaParaLink(resposta: Resposta): string {
  const n = respostaEmNumeros(resposta);
  return [
    VERSAO_TEXTO_RESPOSTA_LINK,
    VERSAO_CIRCUITO,
    n.snapshotId.toString(),
    n.raiz.toString(),
    n.desafio.toString(),
    n.nullifier.toString(),
    paraBase32(n.prova),
    n.minimo.toString(),
  ].join(".");
}

function decodificarRespostaDoLink(texto: string): Resposta {
  if (texto.length <= MAX_TEXTO_RESPOSTA && texto.split(".").length < 8) throw new ErroDeFormato("COMPROVANTE_INCOMPLETO");
  const p = separar(texto, VERSAO_TEXTO_RESPOSTA_LINK, 8, MAX_TEXTO_RESPOSTA) as [
    string, string, string, string, string, string, string, string,
  ];
  const prova = p[6];
  if (prova.length === 0 || !/^[A-Z2-7]+$/.test(prova)) throw new ErroDeFormato("TIPO_ERRADO", "prova");
  if (prova.length < TAMANHO_PROVA_BASE32) throw new ErroDeFormato("COMPROVANTE_INCOMPLETO", "prova");
  if (prova.length > TAMANHO_PROVA_BASE32) throw new ErroDeFormato("TIPO_ERRADO", "prova");
  const bytes = deBase32(prova);
  if (bytes === null || bytes.length !== TAMANHO_PROVA) throw new ErroDeFormato("TIPO_ERRADO", "prova");
  return validarResposta({
    versaoCircuito: p[1],
    snapshotId: decimalParaNumero(p[2], "snapshotId"),
    raiz: decimalDoCampoParaHex(p[3], "raiz"),
    desafio: decimalDoCampoParaHex(p[4], "desafio"),
    nullifier: decimalDoCampoParaHex(p[5], "nullifier"),
    prova: paraBase64Url(bytes),
    minimo: p[7],
  });
}

/** O inverso de codificarResposta (r1) e de codificarRespostaParaLink (r2), com as mesmas garantias de decodificarPedido. */
export function decodificarResposta(texto: string): Resposta {
  if (typeof texto === "string" && texto.startsWith(VERSAO_TEXTO_RESPOSTA_LINK + ".")) return decodificarRespostaDoLink(texto);
  // Começa como resposta, mas faltam campos: foi cortado no caminho (o fim do texto é a prova e o mínimo).
  if (typeof texto === "string" && texto.length <= MAX_TEXTO_RESPOSTA && texto.startsWith(VERSAO_TEXTO_RESPOSTA + ".")) {
    if (texto.split(".").length < 8) throw new ErroDeFormato("COMPROVANTE_INCOMPLETO");
  }
  const p = separar(texto, VERSAO_TEXTO_RESPOSTA, 8, MAX_TEXTO_RESPOSTA) as [
    string, string, string, string, string, string, string, string,
  ];
  return validarResposta({
    versaoCircuito: p[1],
    snapshotId: decimalParaNumero(p[2], "snapshotId"),
    raiz: base64ParaHex(p[3], "raiz"),
    desafio: base64ParaHex(p[4], "desafio"),
    nullifier: base64ParaHex(p[5], "nullifier"),
    prova: p[6],
    minimo: p[7],
  });
}

// ---------- do lado do investidor ----------

export type Preparacao =
  | { situacao: "PRONTO"; entrada: EntradaComprovante }
  | { situacao: "FOTO_DE_OUTRA_DATA" }
  | { situacao: "CADEADO_FORA_DA_FOTO" }
  | { situacao: "SALDO_INSUFICIENTE"; saldo: bigint; minimo: bigint };

/**
 * Junta o segredo, a foto e o pedido na entrada do motor. Tudo no aparelho do investidor.
 * Não lança quando o comprovante não é possível: devolve a situação, para a tela explicar.
 * Antes de chamar, a tela confere a foto (conferirFoto) e o pedido (conferirPedido).
 */
export async function prepararEntrada(e: { segredo: bigint; foto: Foto; pedido: Pedido }): Promise<Preparacao> {
  const pedido = pedidoEmNumeros(e.pedido);
  if (e.foto.snapshotId !== pedido.snapshotId) return { situacao: "FOTO_DE_OUTRA_DATA" };
  const posicao = await localizarNaFoto(e.foto, await impressao(e.segredo));
  if (posicao === null) return { situacao: "CADEADO_FORA_DA_FOTO" };
  if (posicao.saldo < pedido.minimo) {
    return { situacao: "SALDO_INSUFICIENTE", saldo: posicao.saldo, minimo: pedido.minimo };
  }
  return {
    situacao: "PRONTO",
    entrada: {
      segredo: e.segredo,
      saldo: posicao.saldo,
      indice: posicao.indice,
      caminho: posicao.caminho,
      raiz: posicao.raiz,
      minimo: pedido.minimo,
      desafio: pedido.desafio,
    },
  };
}
