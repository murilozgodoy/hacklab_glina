// Formatação para a tela, sem ponto flutuante: os valores chegam em BigInt com 6 casas
// (reais, dólares e cotas) e só a parte inteira passa pelo Intl. Dono: C (Murilo).

/** Idioma do site -> idioma do Intl. */
export function idiomaIntl(locale: string): string {
  return locale === "pt" ? "pt-BR" : locale;
}

/**
 * Valor com `casas` decimais guardado em inteiro -> texto no formato do idioma.
 * Zeros à direita somem, mas ficam pelo menos `minimoDeCasas`: 10200000 (6 casas) vira "10,20".
 */
export function formatarUnidades(valor: bigint, locale: string, casas = 6, minimoDeCasas = 0): string {
  const idioma = idiomaIntl(locale);
  const negativo = valor < 0n;
  const absoluto = negativo ? -valor : valor;
  const base = 10n ** BigInt(casas);
  const inteiro = new Intl.NumberFormat(idioma).format(absoluto / base);
  let fracao = (absoluto % base).toString().padStart(casas, "0").replace(/0+$/, "");
  if (fracao.length < minimoDeCasas) fracao = fracao.padEnd(minimoDeCasas, "0");
  if (fracao === "") return `${negativo ? "-" : ""}${inteiro}`;
  const virgula = new Intl.NumberFormat(idioma).formatToParts(1.5).find((p) => p.type === "decimal")?.value ?? ".";
  return `${negativo ? "-" : ""}${inteiro}${virgula}${fracao}`;
}

/** Reais com 6 casas -> "R$ 60.000" (sem centavos quando são zero) ou "R$ 60.000,50". */
export function formatarReais(valorBRL6: bigint, locale: string): string {
  const centavos = (valorBRL6 % 1_000_000n) / 10_000n;
  return `R$ ${formatarUnidades(valorBRL6 - (valorBRL6 % 10_000n), locale, 6, centavos === 0n ? 0 : 2)}`;
}

/** "2026-11-30" -> data curta no idioma, sem mudar de dia por causa do fuso. */
export function formatarData(dataISO: string, locale: string): string {
  const instante = new Date(`${dataISO}T00:00:00Z`);
  if (Number.isNaN(instante.getTime())) return dataISO;
  return new Intl.DateTimeFormat(idiomaIntl(locale), { dateStyle: "short", timeZone: "UTC" }).format(instante);
}

/** Tira o código de um link colado: fica o que vem depois do "#", ou o texto inteiro. */
export function extrairCodigo(texto: string): string {
  const limpo = texto.trim();
  const marca = limpo.lastIndexOf("#");
  return marca >= 0 ? limpo.slice(marca + 1).trim() : limpo;
}
