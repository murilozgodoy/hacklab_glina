// Blocos -> texto simples, que é o que o assistente lê. Sem tradução aqui: o texto de cada selo e o
// rótulo de cada link já vêm prontos nos blocos.
import type { Item, Saida } from "./tipos";

function linhasDoItem(item: Item, recuo: string): string[] {
  // Quando o texto do item é o próprio rótulo do link, o endereço vai na mesma linha (sem repetir).
  const soOLink = item.links?.length === 1 && item.links[0]!.rotulo === item.texto ? item.links[0]! : null;
  const linhas = [soOLink ? `${recuo}- ${item.texto}: ${soOLink.href}` : `${recuo}- ${item.texto}`];
  if (item.seloTexto) linhas.push(`${recuo}  ${item.seloTexto}`);
  for (const link of soOLink ? [] : (item.links ?? [])) linhas.push(`${recuo}  ${link.rotulo}: ${link.href}`);
  for (const sub of item.sub ?? []) linhas.push(...linhasDoItem(sub, `${recuo}  `));
  return linhas;
}

export function emTexto(saida: Saida): string {
  return saida.blocos
    .map((bloco) => [...(bloco.titulo ? [`## ${bloco.titulo}`] : []), ...bloco.itens.flatMap((i) => linhasDoItem(i, ""))].join("\n"))
    .join("\n\n");
}
