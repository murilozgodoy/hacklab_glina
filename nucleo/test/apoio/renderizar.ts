// Monta a frase em português a partir da chave e dos parâmetros, só para os testes.
// Entende o que o catálogo usa do formato ICU (o mesmo do next-intl): {nome} e
// {nome, plural, one {...} other {...}} com "#". No site, quem faz isso é o next-intl.
import catalogo from "./pt-eventos.json";

export function textoDaChave(chave: string): string {
  let no: unknown = catalogo;
  for (const parte of chave.split(".")) {
    if (typeof no !== "object" || no === null || !(parte in no)) {
      throw new Error(`chave sem texto no catálogo: ${chave}`);
    }
    no = (no as Record<string, unknown>)[parte];
  }
  if (typeof no !== "string") throw new Error(`chave sem texto no catálogo: ${chave}`);
  return no;
}

export function todasAsChaves(no: unknown = catalogo, prefixo = ""): string[] {
  if (typeof no === "string") return [prefixo];
  return Object.entries(no as Record<string, unknown>).flatMap(([nome, filho]) =>
    todasAsChaves(filho, prefixo ? `${prefixo}.${nome}` : nome),
  );
}

function fimDoBloco(texto: string, inicio: number): number {
  let nivel = 0;
  for (let i = inicio; i < texto.length; i++) {
    if (texto[i] === "{") nivel++;
    if (texto[i] === "}" && --nivel === 0) return i;
  }
  throw new Error(`chave sem fechar em: ${texto}`);
}

function argumento(corpo: string, params: Record<string, string>, idioma: string): string {
  const m = corpo.match(/^\s*(\w+)\s*(?:,\s*plural\s*,([\s\S]*))?$/);
  if (!m) throw new Error(`argumento não entendido: {${corpo}}`);
  const nome = m[1]!;
  const valor = params[nome];
  if (valor === undefined) throw new Error(`parâmetro ausente: ${nome}`);
  if (m[2] === undefined) return valor;

  const opcoes: Record<string, string> = {};
  const resto = m[2];
  for (let i = 0; i < resto.length; ) {
    const abre = resto.indexOf("{", i);
    if (abre < 0) break;
    const fecha = fimDoBloco(resto, abre);
    opcoes[resto.slice(i, abre).trim()] = resto.slice(abre + 1, fecha);
    i = fecha + 1;
  }
  const categoria = new Intl.PluralRules(idioma).select(Number(valor));
  const escolhida = opcoes[categoria] ?? opcoes["other"];
  if (escolhida === undefined) throw new Error(`plural sem "other": {${corpo}}`);
  // O texto com casas decimais vai direto para o Intl, sem virar número de ponto flutuante.
  const numero = new Intl.NumberFormat(idioma, { maximumFractionDigits: 6 }).format(
    valor as unknown as number,
  );
  return renderizar(escolhida.replaceAll("#", numero), params, idioma);
}

export function renderizar(texto: string, params: Record<string, string>, idioma = "pt-BR"): string {
  let saida = "";
  for (let i = 0; i < texto.length; ) {
    if (texto[i] !== "{") {
      saida += texto[i];
      i++;
      continue;
    }
    const fim = fimDoBloco(texto, i);
    saida += argumento(texto.slice(i + 1, fim), params, idioma);
    i = fim + 1;
  }
  return saida;
}

export function frasePt(frase: { chave: string; params: Record<string, string> }): string {
  return renderizar(textoDaChave(frase.chave), frase.params);
}
