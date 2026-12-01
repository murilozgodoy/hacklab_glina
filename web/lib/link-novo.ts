// /provar e /verificar leem o pedido ou o comprovante do "#" uma vez, ao abrir. Um link novo colado na
// mesma aba só troca o "#", e o navegador não recarrega: a tela ficaria com o resultado velho. Dono: C.

/**
 * A troca do "#" pede recarregar a página? Sim, quando o "#" novo não é vazio nem uma âncora desta
 * página (como o "#conteudo" do atalho de pular para o conteúdo): então é um link de pedido, de
 * comprovante ou de carteira, que a tela só lê ao abrir. Vale para qualquer formato de código.
 */
export function trocaPedeRecarga(hash: string, ehAncora: (id: string) => boolean): boolean {
  const alvo = hash.replace(/^#/, "");
  if (alvo === "") return false;
  let id = alvo;
  try {
    id = decodeURIComponent(alvo);
  } catch {
    // "#" malformado não é âncora de ninguém
  }
  return !ehAncora(id);
}
