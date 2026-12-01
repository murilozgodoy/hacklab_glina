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

/**
 * Reais com 6 casas -> "R$ 60.000" (sem centavos quando são zero) ou "R$ 60.000,50".
 * O símbolo e a posição dele vêm do Intl; o número, do BigInt.
 */
export function formatarReais(valorBRL6: bigint, locale: string): string {
  const centavos = (valorBRL6 % 1_000_000n) / 10_000n;
  const numero = formatarUnidades(valorBRL6 - (valorBRL6 % 10_000n), locale, 6, centavos === 0n ? 0 : 2);
  const partes = new Intl.NumberFormat(idiomaIntl(locale), { style: "currency", currency: "BRL", currencyDisplay: "narrowSymbol" }).formatToParts(1);
  const antes = partes.slice(0, partes.findIndex((p) => p.type === "integer")).map((p) => p.value).join("");
  let ultimoDoNumero = 0;
  partes.forEach((p, i) => {
    if (p.type === "integer" || p.type === "fraction") ultimoDoNumero = i;
  });
  const depois = partes.slice(ultimoDoNumero + 1).map((p) => p.value).join("");
  return `${antes}${numero}${depois}`.replace(/\u00a0/g, " ");
}

/** "2026-11-30" -> data no idioma, com o ano inteiro, sem mudar de dia por causa do fuso. */
export function formatarData(dataISO: string, locale: string): string {
  const instante = new Date(`${dataISO}T00:00:00Z`);
  if (Number.isNaN(instante.getTime())) return dataISO;
  // Mês por extenso nos três idiomas: "30 de novembro de 2026" e "November 30, 2026" não se confundem
  // entre dia/mês e mês/dia, como "11/30/2026" num vídeo brasileiro.
  return new Intl.DateTimeFormat(idiomaIntl(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(instante);
}

/** Milissegundos -> "1,3 segundo" / "1.3 seconds" / "1,3 segundos": uma casa, palavra do próprio Intl. */
export function formatarSegundos(ms: number, locale: string): string {
  return new Intl.NumberFormat(idiomaIntl(locale), {
    style: "unit",
    unit: "second",
    unitDisplay: "long",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(ms / 1000);
}

/**
 * Cotas com 6 casas -> número inteiro para a frase "pelo menos N cotas" / "mais de N cotas".
 * Arredonda para baixo: é um piso, então o número menor continua verdadeiro (quem tem pelo menos
 * 1.176,47 cotas tem pelo menos 1.176). O valor exato fica na linha da conversão.
 */
export function formatarCotasInteiras(unidades: bigint, locale: string): string {
  return new Intl.NumberFormat(idiomaIntl(locale)).format(unidades / 1_000_000n);
}

/**
 * As cotas inteiras de um pedido, no mesmo número no bloco do pedido e no resultado (revisão de
 * 01/12): o mínimo arredondado para baixo ("cerca de 1.176" e "pelo menos 1.176"). No "mais de",
 * o mínimo é o piso mais uma unidade (ADR 0025): a unidade sai antes, e fica 19.607.
 */
export function cotasInteirasDoPedido(minimo: bigint, estrito: boolean, locale: string): string {
  return formatarCotasInteiras(estrito ? minimo - 1n : minimo, locale);
}

/** Separadores do idioma da tela: pt e es, "." no milhar e "," nos centavos; en, o contrário. */
function separadores(locale: string): { milhar: string; decimal: string } {
  const partes = new Intl.NumberFormat(idiomaIntl(locale)).formatToParts(1234567.5);
  const milhar = partes.find((p) => p.type === "group")?.value;
  const decimal = partes.find((p) => p.type === "decimal")?.value;
  // Só os dois formatos conhecidos; qualquer outra coisa fica com o do Brasil.
  return milhar === "," && decimal === "." ? { milhar: ",", decimal: "." } : { milhar: ".", decimal: "," };
}

/**
 * O valor em reais como a pessoa escreve -> reais com 6 casas, no formato do idioma da tela:
 * em pt e es, "60000", "60.000" e "R$ 60.000,00"; em en, "60000", "60,000" e "R$ 60,000.00".
 * O milhar vem sempre em grupos de 3 e os centavos têm 1 ou 2 algarismos. O formato do outro
 * idioma é recusado, nunca adivinhado: em inglês, "60.000" seria sessenta ou sessenta mil.
 * O que não dá para entender devolve `null`: melhor recusar do que transformar "60.000,00" em
 * seis milhões.
 */
export function lerReais(texto: string, locale = "pt"): bigint | null {
  const { milhar, decimal } = separadores(locale);
  const m1 = `\\${milhar}`;
  const d1 = `\\${decimal}`;
  const limpo = texto.replace(/R\$/i, "").replace(/\s/g, "");
  const m = limpo.match(new RegExp(`^(\\d{1,3}(?:${m1}\\d{3})+|\\d+)(?:${d1}(\\d{1,2}))?$`));
  if (!m) return null;
  const inteiro = m[1]!.split(milhar).join("").replace(/^0+(?=\d)/, "");
  if (inteiro.length > 12) return null;
  const centavos = (m[2] ?? "").padEnd(2, "0");
  const valor = BigInt(inteiro) * 1_000_000n + BigInt(centavos || "0") * 10_000n;
  return valor > 0n ? valor : null;
}

export type CodigoColado = { tipo: "PEDIDO" | "RESPOSTA"; codigo: string };

/**
 * Acha o código de um pedido ("p1.…") ou de um comprovante ("r1.…") num texto colado: um link,
 * o código sozinho, ou uma mensagem com palavras antes e depois. Junta de volta o código que o
 * aplicativo de mensagens quebrou em linhas. Os dois formatos terminam em ".<número>", e é aí
 * que o código acaba. Devolve `null` quando o texto não tem código nenhum (ex.: "#conteudo").
 */
export function extrairCodigo(texto: string): CodigoColado | null {
  const inicio = texto.search(/(?:^|[\s#])(?:[pr][12])\./);
  if (inicio < 0) return null;
  const resto = texto.slice(inicio).replace(/^[\s#]/, "").replace(/\s+/g, "");
  // p2: o pedido só com algarismos e pontos, do link enviado por WhatsApp ou e-mail (núcleo, codificarPedidoParaLink).
  const p2 = resto.match(/^p2(?:\.\d+){7}/);
  if (p2) return { tipo: "PEDIDO", codigo: p2[0] };
  // r2: o comprovante só com letras maiúsculas e algarismos, do link de volta (núcleo, codificarRespostaParaLink).
  const r2 = resto.match(/^r2(?:\.\d+){5}\.[A-Z2-7]*\.\d+/);
  if (r2) return { tipo: "RESPOSTA", codigo: r2[0] };
  const m = resto.match(/^([pr])1\.[A-Za-z0-9_\-.]*\.\d+/);
  if (!m) return null;
  return { tipo: m[1] === "p" ? "PEDIDO" : "RESPOSTA", codigo: m[0] };
}
