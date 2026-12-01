// Leitura on-chain atrás da interface Fontes (ADR 0023, ADR 0025 item 6 e ADR 0026). Dono: B (Nader).
// É o que /provar e /verificar usam no lugar dos dados de desenvolvimento (fontesDeDados):
// as quatro funções de consulta dos contratos Cadeados e ValorCota, lidas com uma chamada simples
// (eth_call), sem varrer blocos.
//
// REGRA CENTRAL: "não existe" vira null; "a consulta falhou" vira exceção (ErroDeFonte).
// Zero e erro são respostas diferentes. Um erro de RPC (histórico podado, limite estourado, tempo
// esgotado, resposta sem sentido) nunca vira null, porque null faria a tela dizer "foto não
// publicada" ou "valor ausente" quando a verdade é "não foi possível consultar".
//
// Privacidade: as chamadas levam só o endereço dos contratos, o número da foto e a versão do valor.
// Nenhuma leva carteira, impressão ou saldo de quem está comprovando.
//
// Roda no navegador e no Node. Sem API exclusiva do Node.
import { createPublicClient, http, isAddress, parseAbi, type HttpTransportConfig } from "viem";
import type { Fontes } from "./conferencia";
import { MODULO_BN254 } from "./constantes";
import type { Endereco, ValorPublicado } from "./tipos";

// ABIs mínimas das quatro funções de consulta (seção 6.1 do CLAUDE.md, ADR 0023).
// Passam a vir de ./abis.ts (@hacklab/nucleo/abis) quando o dono dos contratos publicar esse arquivo.
const ABI_CADEADOS = parseAbi([
  "function raizDe(uint64 snapshotId) view returns (bytes32 raiz, uint64 bloco, uint32 nFolhas)",
  "function ultimoSnapshot() view returns (uint64)",
]);
const ABI_VALOR_COTA = parseAbi([
  "function versaoAtual(uint64 snapshotId) view returns (uint32)",
  "function valorDe(uint64 snapshotId, uint32 versao) view returns (string dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6)",
]);

/** O que as fontes pedem a um leitor: uma função de consulta de um contrato. */
export type ChamadaDeLeitura = {
  address: Endereco;
  abi: readonly unknown[];
  functionName: string;
  args?: readonly unknown[];
};

/**
 * O pedaço do cliente público do viem que a leitura usa. Um `createPublicClient(...)` serve direto.
 * A resposta vem como o viem entrega: função com várias saídas devolve uma lista, na ordem das saídas;
 * uint64 e uint256 vêm como bigint, uint32 como number, bytes32 como texto "0x...".
 * O tempo máximo de cada chamada é responsabilidade do leitor (criarLeitoresPublicos já define um).
 */
export type LeitorDeContrato = {
  readContract(chamada: ChamadaDeLeitura): Promise<unknown>;
};

export type CodigoErroDeFonte =
  /** Leitores, endereços ou opções errados. Lançado na hora de criar, não na leitura. */
  | "CONFIGURACAO_INVALIDA"
  /** snapshotId ou versão que não é inteiro não negativo seguro. Nenhuma consulta é feita. */
  | "ENTRADA_INVALIDA"
  /** Nenhum leitor conseguiu responder. */
  | "FONTE_INDISPONIVEL"
  /** Todos os leitores responderam, mas com algo que o contrato nunca devolveria. */
  | "RESPOSTA_INVALIDA"
  /** Todos os leitores estão em outra rede (chainId diferente do esperado). */
  | "REDE_ERRADA";

/** O que um leitor respondeu de errado numa tentativa. `leitor` é a posição na lista (0 é o principal). */
export type FalhaDeLeitor = { leitor: number; tentativa: number; erro: unknown };

/** A consulta falhou. É diferente de "não existe", que devolve null. */
export class ErroDeFonte extends Error {
  readonly codigo: CodigoErroDeFonte;
  /** Uma entrada por tentativa que falhou, na ordem. Vazio nos erros de configuração e de entrada. */
  readonly falhas: readonly FalhaDeLeitor[];
  constructor(codigo: CodigoErroDeFonte, detalhe?: string, opcoes: { falhas?: readonly FalhaDeLeitor[]; cause?: unknown } = {}) {
    super(detalhe ? `${codigo}: ${detalhe}` : codigo, "cause" in opcoes ? { cause: opcoes.cause } : undefined);
    this.name = "ErroDeFonte";
    this.codigo = codigo;
    this.falhas = opcoes.falhas ?? [];
  }
}

/** A foto como o contrato Cadeados guarda (evento RaizPublicada). */
export type RaizCompleta = { raiz: bigint; bloco: number; nFolhas: number };

/** As Fontes da conferência, mais o que as telas precisam para achar e mostrar a foto do dia. */
export type FontesDaRede = Fontes & {
  /** Número da última foto publicada. null: nenhuma foto ainda. As fotos são sequenciais a partir de 1. */
  ultimoSnapshot(): Promise<number | null>;
  /** Raiz, bloco e quantidade de folhas da foto. null: foto não publicada. */
  raizCompleta(snapshotId: number): Promise<RaizCompleta | null>;
};

export type OpcoesFontesDaRede = {
  /** Em ordem: o principal e as reservas. A reserva só é chamada quando o anterior falha. */
  leitores: readonly LeitorDeContrato[];
  enderecos: { cadeados: Endereco; valorCota: Endereco };
  /** Quantas vezes insistir em cada leitor antes de passar para o próximo. De 1 a 10. Padrão: 1. */
  tentativasPorLeitor?: number;
};

export const TENTATIVAS_POR_LEITOR_PADRAO = 1;
const MAX_TENTATIVAS_POR_LEITOR = 10;

const MAX_U32 = 2n ** 32n - 1n;
const MAX_U256 = 2n ** 256n - 1n;
const MAX_SEGURO = BigInt(Number.MAX_SAFE_INTEGER);
const HEX_32_BYTES = /^0x[0-9a-fA-F]{64}$/;
const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

function invalida(detalhe: string): never {
  throw new ErroDeFonte("RESPOSTA_INVALIDA", detalhe);
}

/** Inteiro não negativo vindo da rede: bigint, ou number inteiro seguro. Qualquer outra coisa é lixo. */
function inteiroDaRede(v: unknown, campo: string, maximo: bigint): bigint {
  let n: bigint;
  if (typeof v === "bigint") n = v;
  else if (typeof v === "number" && Number.isSafeInteger(v)) n = BigInt(v);
  else return invalida(`${campo} não é um número inteiro`);
  if (n < 0n || n > maximo) return invalida(`${campo} fora da faixa`);
  return n;
}

function listaDaRede(v: unknown, tamanho: number, funcao: string): unknown[] {
  if (!Array.isArray(v) || v.length !== tamanho) return invalida(`${funcao} não devolveu ${tamanho} valores`);
  return v;
}

/** AAAA-MM-DD de um dia que existe no calendário. */
function dataExiste(texto: string): boolean {
  const partes = DATA_ISO.exec(texto);
  if (!partes) return false;
  const ano = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const bissexto = (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
  const diasDoMes = [31, bissexto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1];
  return diasDoMes !== undefined && dia >= 1 && dia <= diasDoMes;
}

// Cadeados.raizDe: raiz zero quer dizer foto não publicada.
function interpretarRaiz(bruto: unknown): RaizCompleta | null {
  const [raizHex, blocoBruto, folhasBruto] = listaDaRede(bruto, 3, "raizDe");
  if (typeof raizHex !== "string" || !HEX_32_BYTES.test(raizHex)) return invalida("raiz não tem 32 bytes em hexadecimal");
  const raiz = BigInt(raizHex);
  const bloco = inteiroDaRede(blocoBruto, "bloco", MAX_SEGURO);
  const nFolhas = inteiroDaRede(folhasBruto, "nFolhas", MAX_U32);
  if (raiz === 0n) {
    // Foto não publicada vem inteira em zero. Raiz zero com bloco ou folhas não é resposta do contrato.
    if (bloco !== 0n || nFolhas !== 0n) return invalida("raiz zero com bloco ou folhas preenchidos");
    return null;
  }
  if (raiz >= MODULO_BN254) return invalida("raiz fora do campo");
  return { raiz, bloco: Number(bloco), nFolhas: Number(nFolhas) };
}

// Cadeados.ultimoSnapshot: zero quer dizer nenhuma foto.
function interpretarUltimoSnapshot(bruto: unknown): number | null {
  const n = inteiroDaRede(bruto, "ultimoSnapshot", MAX_SEGURO);
  return n === 0n ? null : Number(n);
}

// ValorCota.versaoAtual: zero quer dizer nada publicado.
function interpretarVersaoAtual(bruto: unknown): number | null {
  const n = inteiroDaRede(bruto, "versaoAtual", MAX_U32);
  return n === 0n ? null : Number(n);
}

// ValorCota.valorDe: ("", 0, 0) quer dizer que a versão não existe. Preço e câmbio publicados nunca são zero.
function interpretarValor(bruto: unknown, versao: number): ValorPublicado | null {
  const [dataISO, precoBruto, cambioBruto] = listaDaRede(bruto, 3, "valorDe");
  if (typeof dataISO !== "string") return invalida("dataISO não é texto");
  const preco = inteiroDaRede(precoBruto, "precoCotaUSD6", MAX_U256);
  const cambio = inteiroDaRede(cambioBruto, "cambioBRLporUSD6", MAX_U256);
  if (dataISO === "" && preco === 0n && cambio === 0n) return null;
  // Daqui para baixo, qualquer pedaço faltando é resposta incoerente: erro, não null.
  if (!dataExiste(dataISO)) return invalida("dataISO não é uma data AAAA-MM-DD");
  if (preco === 0n) return invalida("preço zero num valor publicado");
  if (cambio === 0n) return invalida("câmbio zero num valor publicado");
  return {
    versao,
    dataISO,
    precoCotaUSD6: preco.toString(),
    cambioBRLporUSD6: cambio.toString(),
    corrigido: versao > 1,
  };
}

function lerSnapshotId(v: unknown): bigint {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) {
    throw new ErroDeFonte("ENTRADA_INVALIDA", "snapshotId precisa ser um inteiro não negativo seguro");
  }
  return BigInt(v);
}

function lerVersao(v: unknown): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0 || BigInt(v) > MAX_U32) {
    throw new ErroDeFonte("ENTRADA_INVALIDA", "versão precisa ser um inteiro de 0 a 4294967295");
  }
  return v;
}

function conferirOpcoes(o: OpcoesFontesDaRede): { leitores: LeitorDeContrato[]; tentativas: number } {
  const recusar = (detalhe: string): never => {
    throw new ErroDeFonte("CONFIGURACAO_INVALIDA", detalhe);
  };
  if (typeof o !== "object" || o === null) return recusar("faltam as opções");
  if (!Array.isArray(o.leitores) || o.leitores.length === 0) return recusar("é preciso pelo menos um leitor");
  for (const leitor of o.leitores as unknown[]) {
    if (typeof (leitor as LeitorDeContrato | null)?.readContract !== "function") return recusar("leitor sem readContract");
  }
  const { cadeados, valorCota } = (o.enderecos ?? {}) as Partial<OpcoesFontesDaRede["enderecos"]>;
  if (typeof cadeados !== "string" || !isAddress(cadeados)) return recusar("endereço do contrato Cadeados");
  if (typeof valorCota !== "string" || !isAddress(valorCota)) return recusar("endereço do contrato ValorCota");
  if (cadeados.toLowerCase() === valorCota.toLowerCase()) return recusar("os dois contratos têm o mesmo endereço");
  const tentativas = o.tentativasPorLeitor ?? TENTATIVAS_POR_LEITOR_PADRAO;
  if (!Number.isInteger(tentativas) || tentativas < 1 || tentativas > MAX_TENTATIVAS_POR_LEITOR) {
    return recusar(`tentativasPorLeitor precisa ser um inteiro de 1 a ${MAX_TENTATIVAS_POR_LEITOR}`);
  }
  return { leitores: [...o.leitores], tentativas };
}

// Um código só quando todos falharam do mesmo jeito; senão, o genérico "não foi possível consultar".
function erroDeTodos(funcao: string, falhas: FalhaDeLeitor[], nLeitores: number): ErroDeFonte {
  const codigos = new Set(
    falhas.map(({ erro }): CodigoErroDeFonte =>
      erro instanceof ErroDeFonte && (erro.codigo === "RESPOSTA_INVALIDA" || erro.codigo === "REDE_ERRADA")
        ? erro.codigo
        : "FONTE_INDISPONIVEL",
    ),
  );
  const [primeiro] = codigos;
  const codigo = codigos.size === 1 && primeiro !== undefined ? primeiro : "FONTE_INDISPONIVEL";
  return new ErroDeFonte(codigo, `${funcao} falhou em ${nLeitores} de ${nLeitores} leitores`, {
    falhas,
    cause: falhas[falhas.length - 1]?.erro,
  });
}

/**
 * Fontes que leem dos contratos publicados. Cada leitura tenta os leitores na ordem e para no primeiro
 * que der uma resposta válida. "Não existe" é resposta válida: devolve null e não chama a reserva.
 * Resposta incoerente (raiz fora do campo, data vazia com preço) conta como falha daquele leitor.
 * Se todos falham, lança ErroDeFonte. Entre uma tentativa e outra não há espera.
 *
 * Limite conhecido: as fontes confiam no primeiro leitor que responde. Um RPC atrasado pode dizer
 * "não existe" para uma foto recém-publicada, e um RPC desonesto pode mentir. Comparar dois RPCs é
 * o reforço "conferência à vista" (seção 4.8 do CLAUDE.md), que não está aqui.
 *
 * @throws ErroDeFonte("CONFIGURACAO_INVALIDA") na hora de criar, se as opções estiverem erradas.
 */
export function criarFontesDaRede(opcoes: OpcoesFontesDaRede): FontesDaRede {
  const { leitores, tentativas } = conferirOpcoes(opcoes);
  const { cadeados, valorCota } = opcoes.enderecos;

  async function consultar<T>(chamada: ChamadaDeLeitura, interpretar: (bruto: unknown) => T): Promise<T> {
    const falhas: FalhaDeLeitor[] = [];
    for (const [posicao, leitor] of leitores.entries()) {
      for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
        try {
          // interpretar fica dentro do try: lixo de um leitor é falha dele, e o próximo é tentado.
          return interpretar(await leitor.readContract(chamada));
        } catch (erro) {
          falhas.push({ leitor: posicao, tentativa, erro });
        }
      }
    }
    throw erroDeTodos(chamada.functionName, falhas, leitores.length);
  }

  async function raizCompleta(snapshotId: number): Promise<RaizCompleta | null> {
    const id = lerSnapshotId(snapshotId);
    return consultar({ address: cadeados, abi: ABI_CADEADOS, functionName: "raizDe", args: [id] }, interpretarRaiz);
  }

  return {
    raizCompleta,
    raizPublicada: async (snapshotId) => (await raizCompleta(snapshotId))?.raiz ?? null,
    ultimoSnapshot: async () =>
      consultar({ address: cadeados, abi: ABI_CADEADOS, functionName: "ultimoSnapshot" }, interpretarUltimoSnapshot),
    versaoAtual: async (snapshotId) => {
      const id = lerSnapshotId(snapshotId);
      return consultar(
        { address: valorCota, abi: ABI_VALOR_COTA, functionName: "versaoAtual", args: [id] },
        interpretarVersaoAtual,
      );
    },
    valor: async (snapshotId, versao) => {
      const id = lerSnapshotId(snapshotId);
      const v = lerVersao(versao);
      return consultar({ address: valorCota, abi: ABI_VALOR_COTA, functionName: "valorDe", args: [id, v] }, (bruto) =>
        interpretarValor(bruto, v),
      );
    },
  };
}

export type OpcoesLeitoresPublicos = {
  /** Tempo máximo de cada pedido ao RPC, em milissegundos. Padrão: 8000. */
  timeoutMs?: number;
  /** Troca o fetch do navegador. Serve aos testes, que não usam a rede. */
  fetchFn?: HttpTransportConfig["fetchFn"];
};

export const TEMPO_MAXIMO_PADRAO_MS = 8_000;

/**
 * Monta um leitor por endereço de RPC público, na ordem dada (principal primeiro), para entregar a
 * criarFontesDaRede. O que cada leitor faz além do cliente público do viem:
 *  - confere uma vez que o RPC está na rede esperada (eth_chainId). Em outra rede, toda leitura falha
 *    com REDE_ERRADA e nenhuma chamada aos contratos é feita ali. Sem isso, um RPC de outra rede em
 *    que os mesmos endereços existam responderia dados de outro lugar sem ninguém perceber;
 *  - não repete o pedido por conta própria (retryCount 0) e desiste depois de `timeoutMs`. Quem
 *    insiste e troca de RPC é criarFontesDaRede, para a reserva entrar logo.
 * O pedido vai sem `credentials: 'include'`: o publicnode responde com `*` no CORS e o navegador
 * bloquearia a resposta (ADR 0026).
 *
 * @throws ErroDeFonte("CONFIGURACAO_INVALIDA") se a lista, o chainId ou o tempo estiverem errados.
 */
export function criarLeitoresPublicos(
  urls: readonly string[],
  chainId: number,
  opcoes: OpcoesLeitoresPublicos = {},
): LeitorDeContrato[] {
  const timeout = opcoes.timeoutMs ?? TEMPO_MAXIMO_PADRAO_MS;
  if (!Array.isArray(urls) || urls.length === 0 || !urls.every((u) => typeof u === "string" && /^https?:\/\/\S+$/.test(u))) {
    throw new ErroDeFonte("CONFIGURACAO_INVALIDA", "é preciso pelo menos um endereço de RPC, todos http(s)");
  }
  if (!Number.isSafeInteger(chainId) || chainId <= 0) {
    throw new ErroDeFonte("CONFIGURACAO_INVALIDA", "chainId precisa ser um inteiro positivo");
  }
  if (!Number.isSafeInteger(timeout) || timeout <= 0) {
    throw new ErroDeFonte("CONFIGURACAO_INVALIDA", "timeoutMs precisa ser um inteiro positivo");
  }

  return urls.map((url): LeitorDeContrato => {
    const cliente = createPublicClient({
      transport: http(url, { timeout, retryCount: 0, fetchFn: opcoes.fetchFn }),
    });
    const leitor: LeitorDeContrato = cliente;

    // Rede certa fica guardada; rede errada também (o RPC não muda de rede). Só a falha da própria
    // consulta é esquecida, para a leitura seguinte tentar de novo.
    let rede: Promise<void> | null = null;
    const conferirRede = (): Promise<void> => {
      if (rede === null) {
        const conferencia: Promise<void> = cliente.getChainId().then(
          (id) => {
            if (id !== chainId) throw new ErroDeFonte("REDE_ERRADA", `esperada ${chainId}, o RPC respondeu ${id}`);
          },
          (erro: unknown) => {
            if (rede === conferencia) rede = null;
            throw erro;
          },
        );
        rede = conferencia;
      }
      return rede;
    };

    return {
      async readContract(chamada) {
        await conferirRede();
        return leitor.readContract(chamada);
      },
    };
  });
}
