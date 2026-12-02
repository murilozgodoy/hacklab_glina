// Modo demonstração (components/TrilhoDemo.tsx): entra com ?demo=1 e vale nesta aba até sair.
// sessionStorage: some ao fechar a aba; nenhum dado da pessoa é guardado, só a marca do modo.
const CHAVE = "glina-d5.demo";

export function emDemonstracao(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (new URLSearchParams(location.search).get("demo") === "1") sessionStorage.setItem(CHAVE, "1");
    return sessionStorage.getItem(CHAVE) === "1";
  } catch {
    return new URLSearchParams(location.search).get("demo") === "1";
  }
}

export function sairDaDemonstracao(): void {
  try {
    sessionStorage.removeItem(CHAVE);
  } catch {
    // sem sessionStorage, o modo só valia pela URL
  }
}

/** O endereço atual sem o ?demo=1, para sair do modo sem perder a carteira nem o #. */
export function enderecoSemDemo(): string {
  const url = new URL(location.href);
  url.searchParams.delete("demo");
  return url.pathname + url.search + url.hash;
}
