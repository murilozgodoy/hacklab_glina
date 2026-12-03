// Formatação da tela /cota. Tudo com Intl e BigInt: nada de ponto flutuante em valor.
import { formatarCotas, formatarDataLonga, formatarMoeda6, paramsParaTela } from "@hacklab/nucleo/tradutor";

const IDIOMAS_INTL: Record<string, string> = { pt: "pt-BR", en: "en-US", es: "es" };

/** Idioma da rota (pt, en, es) -> idioma do Intl. */
export function idiomaIntl(locale: string): string {
  return IDIOMAS_INTL[locale] ?? "pt-BR";
}

/**
 * Idiomas que têm os textos da /cota traduzidos: números e datas seguem o idioma dos textos.
 * Um idioma fora daqui cai no português, textos e números juntos, para a página não sair misturada
 * ("Cópia de 11/30/2026" no meio de frases em português). en e es entraram em 01/12 (PR 35).
 */
const TRADUZIDOS = new Set<string>(["pt", "en", "es"]);

/** Idioma do Intl para números e datas, sempre o mesmo dos textos que estão na tela. */
export function idiomaDosNumeros(locale: string): string {
  return TRADUZIDOS.has(locale) ? idiomaIntl(locale) : "pt-BR";
}

const FUSO = "America/Sao_Paulo";

/**
 * Valor com 6 casas decimais (texto, unidades mínimas) -> moeda formatada, com as casas exatas
 * da moeda (2 no real, 0 no iene) e arredondando para baixo. O Intl recebe só a parte inteira,
 * como BigInt; a fração é escrita à mão no lugar da do Intl.
 */
export function moeda6(valor6: string, moeda: string, idioma: string): string {
  if (!/^\d+$/.test(valor6)) return valor6;
  const v = BigInt(valor6);
  const formato = new Intl.NumberFormat(idioma, {
    style: "currency",
    currency: moeda,
    // Em espanhol o padrão escreve "BRL"; narrowSymbol dá "R$". O dólar fica "US$", sem ambiguidade.
    currencyDisplay: moeda === "BRL" ? "narrowSymbol" : "symbol",
  });
  const casas = Math.min(6, formato.resolvedOptions().maximumFractionDigits ?? 2);
  const inteiro = v / 1_000_000n;
  const fracao = ((v % 1_000_000n) / 10n ** BigInt(6 - casas)).toString().padStart(casas, "0");
  const partes = new Intl.NumberFormat(idioma, {
    style: "currency",
    currency: moeda,
    currencyDisplay: moeda === "BRL" ? "narrowSymbol" : "symbol",
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).formatToParts(inteiro);
  return partes.map((p) => (p.type === "fraction" ? fracao : p.value)).join("");
}

/** ISO (UTC) -> data e hora em Brasília, no formato do idioma. */
export function dataHoraEmBrasilia(iso: string, idioma: string): string {
  const d = new Date(iso);
  if (iso === "" || Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(idioma, {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** Hoje em Brasília, AAAA-MM-DD. */
export function hojeEmBrasilia(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    agora,
  );
}

/** "2026-11-30" -> "30/11/2026" (no formato do idioma). É um dia do calendário: não muda com o fuso. */
export function dataCurta(dataISO: string, idioma: string): string {
  const m = dataISO.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dataISO;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return new Intl.DateTimeFormat(idioma, { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
}

/** 0xe4973a…1743: o começo e o fim, que é o que as pessoas conferem de olho. */
export function encurtarEndereco(endereco: string): string {
  return endereco.length > 12 ? `${endereco.slice(0, 6)}…${endereco.slice(-4)}` : endereco;
}

/** ISO (UTC) -> "30 de novembro de 2026, 09:00" em Brasília. Para a linha do tempo. */
export function dataHoraLonga(iso: string, idioma: string): string {
  const d = new Date(iso);
  if (iso === "" || Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(idioma, {
    timeZone: FUSO,
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/**
 * Parâmetros da frase de variação do resumo (`extrato.valor.variacao.*`): a diferença em reais
 * inteiros (a frase diz "cerca de"), a data da foto em uso e a da foto anterior, por extenso.
 */
export function paramsDaVariacao(
  v: { brl6: string; dataISOAnterior: string },
  dataISO: string,
  idioma: string,
): Record<string, string> {
  return {
    variacao: formatarMoeda6(v.brl6, "BRL", idioma, { inteiro: true }),
    data: formatarDataLonga(dataISO, idioma),
    dataAnterior: formatarDataLonga(v.dataISOAnterior, idioma),
  };
}

/**
 * Parâmetros de uma frase da linha do tempo, prontos para o catálogo: quantidades no idioma e a
 * outra carteira encurtada. A tela (LinhaDoTempo) e o conector para assistentes usam esta mesma
 * função, para a frase sair igual nos dois.
 */
export function paramsDaFrase(params: Record<string, string>, idioma: string): Record<string, string | number> {
  const p = paramsParaTela(params, idioma);
  if (typeof params["contraparte"] === "string") p["contraparte"] = encurtarEndereco(params["contraparte"]);
  return p;
}

/** Parâmetros de um ponto de atenção, prontos para o catálogo `extrato.atencao.tipo`. A tela e o conector usam esta mesma função. */
export function paramsDaAnomalia(a: { params: Record<string, string> }, idioma: string): Record<string, string | number> {
  const p: Record<string, string | number> = { ...a.params };
  if (a.params["contraparte"]) p["contraparte"] = encurtarEndereco(a.params["contraparte"]);
  for (const nome of ["onChain", "reconstruido"]) {
    if (a.params[nome]) p[nome] = formatarCotas(a.params[nome], idioma);
  }
  // O catálogo escolhe a frase pela situação; "other" cobre qualquer valor novo.
  p["situacao"] = a.params["situacao"] ?? "other";
  p["dias"] = a.params["dias"] ?? "";
  return p;
}

/**
 * Texto gravado num bytes32 (a referência de pagamento da emissão), sem os zeros do fim.
 * Só devolve o texto se ele for todo legível (letras, algarismos e sinais comuns); senão, null.
 */
export function textoDeBytes32(hex: string): string | null {
  if (!/^0x[0-9a-fA-F]{64}$/.test(hex)) return null;
  const bytes = hex.slice(2).match(/../g)!.map((b) => parseInt(b, 16));
  let fim = bytes.length;
  while (fim > 0 && bytes[fim - 1] === 0) fim -= 1;
  if (fim === 0) return null;
  const uteis = bytes.slice(0, fim);
  if (!uteis.every((b) => b >= 0x20 && b <= 0x7e)) return null;
  return String.fromCharCode(...uteis);
}
