// De onde as telas /provar e /verificar leem a foto, a raiz publicada e o preço da cota.
// Dono: C (Murilo), sobre a interface Fontes do núcleo (ADR 0025).
//
// Três situações:
// - "rede": com NEXT_PUBLIC_CADEADOS_ADDRESS e NEXT_PUBLIC_VALOR_COTA_ADDRESS no ambiente, lê os
//   contratos por RPC público (principal e reserva) e a foto em /fotos/<id>.json;
// - "desenvolvimento": sem esses endereços, e só em desenvolvimento ou com NEXT_PUBLIC_DADOS_DEV=1,
//   lê os arquivos FICTÍCIOS de /dev (scripts/dev-foto.ts). A tela avisa que são de desenvolvimento;
// - sem dados: em produção, sem os endereços, a tela diz que os dados ainda não foram publicados.
//   É a mesma regra da tela /cota: produção nunca mostra dados fictícios como se fossem da rede.
//
// Privacidade (seção 5.2): nenhum pedido daqui leva carteira, impressão ou saldo de quem está
// comprovando. A foto é baixada inteira e a linha da pessoa é achada no aparelho.
// Só cliente: o núcleo entra por import dinâmico, como em lib/motor.ts.
import type { Endereco, Fontes } from "@hacklab/nucleo";

export type OrigemDosDados = "rede" | "desenvolvimento";

/** Carteira de exemplo com o segredo de demonstração (declarado no README como fictício). */
export type Exemplo = { rotulo: string; carteira: string; segredo: string; saldo: string };

export type DadosDoComprovante = {
  origem: OrigemDosDados;
  fontes: Fontes;
  /** Número da foto mais recente. `null`: nenhuma foto publicada ainda. Lança se a consulta falhar. */
  fotoAtual(): Promise<number | null>;
  /** A foto pública como veio, ainda sem conferir contra a raiz publicada. Lança se não baixar. */
  foto(snapshotId: number): Promise<unknown>;
  exemplos(): Promise<Exemplo[]>;
};

/** Em produção, sem os endereços dos contratos: não há o que ler, e dado fictício não entra. */
export class SemDadosPublicados extends Error {
  constructor() {
    super("os dados ainda não foram publicados na rede de teste");
    this.name = "SemDadosPublicados";
  }
}

export function ehSemDados(erro: unknown): boolean {
  return (erro as { name?: unknown })?.name === "SemDadosPublicados";
}

async function baixarJson(caminho: string): Promise<unknown> {
  const resposta = await fetch(caminho, { cache: "no-store" });
  if (!resposta.ok) throw new Error(`${caminho} respondeu ${resposta.status}`);
  return resposta.json();
}

function lerExemplos(json: unknown): Exemplo[] {
  const lista = (json as { exemplos?: unknown })?.exemplos;
  if (!Array.isArray(lista)) return [];
  return lista.filter(
    (e): e is Exemplo =>
      typeof e?.rotulo === "string" && typeof e?.carteira === "string" && typeof e?.segredo === "string" && typeof e?.saldo === "string",
  );
}

async function criar(): Promise<DadosDoComprovante> {
  const cadeados = process.env.NEXT_PUBLIC_CADEADOS_ADDRESS?.trim();
  const valorCota = process.env.NEXT_PUBLIC_VALOR_COTA_ADDRESS?.trim();
  const deDesenvolvimento = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_DADOS_DEV === "1";
  if (!(cadeados && valorCota) && !deDesenvolvimento) throw new SemDadosPublicados();
  const nucleo = await import("@hacklab/nucleo");

  if (cadeados && valorCota) {
    const urls = [process.env.NEXT_PUBLIC_RPC_URL, process.env.NEXT_PUBLIC_RPC_URL_RESERVA]
      .map((u) => u?.trim())
      .filter((u): u is string => !!u);
    const fontes = nucleo.criarFontesDaRede({
      leitores: nucleo.criarLeitoresPublicos(urls, Number(process.env.NEXT_PUBLIC_CHAIN_ID)),
      enderecos: { cadeados: cadeados as Endereco, valorCota: valorCota as Endereco },
    });
    return {
      origem: "rede",
      fontes,
      fotoAtual: () => fontes.ultimoSnapshot(),
      foto: (snapshotId) => baixarJson(`/fotos/${snapshotId}.json`),
      exemplos: async () => lerExemplos(await baixarJson("/exemplos.json")),
    };
  }

  const fontes = nucleo.fontesDeDados(await baixarJson("/dev/fontes.json"));
  const exemplos = await baixarJson("/dev/exemplos.json");
  const fotoDosExemplos = (exemplos as { snapshotId?: unknown })?.snapshotId;
  return {
    origem: "desenvolvimento",
    fontes,
    fotoAtual: async () => (typeof fotoDosExemplos === "number" ? fotoDosExemplos : null),
    foto: (snapshotId) => baixarJson(`/dev/foto-${snapshotId}.json`),
    exemplos: async () => lerExemplos(exemplos),
  };
}

let unico: Promise<DadosDoComprovante> | undefined;

/** Os dados desta página. Falha não fica guardada: a próxima chamada tenta de novo. */
export function obterDados(): Promise<DadosDoComprovante> {
  if (typeof window === "undefined") return Promise.reject(new Error("obterDados só roda no navegador"));
  if (unico === undefined) {
    const promessa = criar();
    unico = promessa;
    promessa.catch(() => {
      if (unico === promessa) unico = undefined;
    });
  }
  return unico;
}

/** O armazenamento do navegador, ou `null` quando ele não deixa usar (modo privado, bloqueio). */
/**
 * Este navegador deixa guardar o pedido? (aba anônima com bloqueio, armazenamento cheio ou
 * desligado). Sem isso, o modo "fazer as duas partes" não fecha: quem confere não acha o pedido.
 */
export function podeGuardarNesteNavegador(): boolean {
  try {
    const teste = "glina-d5.teste";
    window.localStorage.setItem(teste, "1");
    window.localStorage.removeItem(teste);
    return true;
  } catch {
    return false;
  }
}

export function armazenamentoLocal(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
