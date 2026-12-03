// Junta dois catálogos de mensagens: o que está em `sobre` vale por cima de `base`, chave por chave.
// Usado pelo i18n/request.ts (telas) e pelo conector para assistentes (lib/assistente/catalogo.ts),
// para os dois lerem exatamente os mesmos textos.
export type Mensagens = { [chave: string]: string | Mensagens };

export function mesclar(base: Mensagens, sobre: Mensagens): Mensagens {
  const saida: Mensagens = { ...base };
  for (const [chave, valor] of Object.entries(sobre)) {
    const atual = saida[chave];
    saida[chave] = typeof valor === "object" && typeof atual === "object" ? mesclar(atual, valor) : valor;
  }
  return saida;
}
