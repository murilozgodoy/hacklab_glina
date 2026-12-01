// Parte pura da tela /cota: cache + endereço digitado -> o que a tela mostra.
// Sem React, sem rede e sem texto de tela: devolve códigos, chaves e números em texto.
// A lógica de eventos, saldos e anomalias é do núcleo (pessoa C); aqui só se junta e se escolhe.
import { getAddress } from "viem";
import {
  lerDetalhe,
  normalizarEndereco,
  precoECambio,
  traduzir,
  unidadesParaCotas,
  valorEmBRL6,
  type Anomalia,
  type Cache,
  type Endereco,
  type FraseTraduzida,
  type Selo,
  type TipoAnomalia,
} from "@hacklab/nucleo";

/** Papéis do contrato (ADR 0023). `null`: esta fonte ainda não diz quem tem cada papel. */
export type Papeis = Record<"ADMIN" | "EMISSOR" | "COMPLIANCE", Endereco[]>;

/** De onde vieram os dados: cópia gravada pelo indexador ou leitura ao vivo da rede. */
export type Origem = { tipo: "COPIA"; geradoEm: string } | { tipo: "AO_VIVO"; lidoEm: string };

/** Tudo o que a fonte de dados entrega à tela (ver dados.ts). */
export type DadosDaCota = {
  cache: Cache;
  origem: Origem;
  /** Último bloco confirmado. Eventos acima dele aparecem como "aguardando confirmação". */
  blocoSeguro: number;
  papeis: Papeis | null;
};

export type FraseNaTela = FraseTraduzida & {
  bloco: number;
  /** false: o bloco ainda pode ser descartado pela rede. */
  confirmada: boolean;
  /** ids dos pontos de atenção ligados a esta frase. */
  anomalias: string[];
};

export type AnomaliaNaTela = {
  id: string;
  tipo: TipoAnomalia;
  /** Detalhe já lido ("a=1;b=2" -> objeto). Quantidades em cotas, texto exato. */
  params: Record<string, string>;
  /** Transação no explorador, quando existe. */
  linkProva: string | null;
  /** id do elemento da frase na linha do tempo, quando ela aparece lá. */
  ancora: string | null;
};

export type Valor =
  | {
      situacao: "PUBLICADO";
      selo: "INFORMADO";
      /** Valor da posição em reais, com 6 casas, arredondado para baixo. */
      brl6: string;
      dataISO: string;
      snapshotId: number;
      versao: number;
      precoCotaUSD6: string;
      cambioBRLporUSD6: string;
      corrigido: boolean;
      /** Dias entre a data do preço e hoje. Acima de 1, a tela avisa. */
      diasDeAtraso: number;
    }
  | { situacao: "AUSENTE"; selo: "NAO_CONFIRMADO" };

export type Extrato = {
  carteira: Endereco;
  saldo: {
    /** Saldo lido do contrato, em unidades mínimas. */
    unidades: string;
    cotas: string;
    reconstruidoCotas: string;
    confereHistorico: boolean;
    selo: Selo;
  };
  valor: Valor;
  /** Bloqueada agora, com o motivo informado no último bloqueio. */
  bloqueio: { motivo: string | null } | null;
  frases: FraseNaTela[];
  anomalias: AnomaliaNaTela[];
  podeComprovar: boolean;
};

export type Consulta =
  | { tipo: "VAZIO" }
  | { tipo: "ENDERECO_INVALIDO" }
  | { tipo: "ENDERECO_COM_ERRO_DE_DIGITACAO" }
  | { tipo: "SEM_EVENTOS"; carteira: Endereco }
  | { tipo: "EXTRATO"; extrato: Extrato };

const INTEIRO = /^\d+$/;

function diasEntre(deISO: string, ateISO: string): number {
  const ler = (iso: string) => {
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  };
  return Math.round((ler(ateISO) - ler(deISO)) / 86_400_000);
}

function valorDaPosicao(cache: Cache, unidades: bigint, hojeISO: string): Valor {
  const ausente: Valor = { situacao: "AUSENTE", selo: "NAO_CONFIRMADO" };
  const ultimo = Object.entries(cache.valores)
    .filter(([id]) => INTEIRO.test(id))
    .sort(([a], [b]) => Number(b) - Number(a))[0];
  if (ultimo === undefined) return ausente;
  const [snapshotId, v] = ultimo;
  let preco: { precoCotaUSD6: bigint; cambioBRLporUSD6: bigint };
  try {
    preco = precoECambio(v);
  } catch {
    return ausente;
  }
  const dias = diasEntre(v.dataISO, hojeISO);
  if (Number.isNaN(dias)) return ausente;
  return {
    situacao: "PUBLICADO",
    selo: "INFORMADO",
    brl6: valorEmBRL6(unidades, preco.precoCotaUSD6, preco.cambioBRLporUSD6).toString(),
    dataISO: v.dataISO,
    snapshotId: Number(snapshotId),
    versao: v.versao,
    precoCotaUSD6: v.precoCotaUSD6,
    cambioBRLporUSD6: v.cambioBRLporUSD6,
    corrigido: v.corrigido,
    diasDeAtraso: Math.max(0, dias),
  };
}

function ancoraDe(eventoId: string): string {
  return `evento-${eventoId}`;
}

function anomaliaNaTela(a: Anomalia, frases: readonly FraseNaTela[], explorador: string, decimals: number): AnomaliaNaTela {
  const params = lerDetalhe(a.detalhe);
  if (a.tipo === "SALDO_DIVERGENTE") {
    for (const nome of ["onChain", "reconstruido"]) {
      const v = params[nome];
      if (v !== undefined && /^-?\d+$/.test(v)) params[nome] = unidadesParaCotas(BigInt(v), decimals);
    }
  }
  // A frase ligada: pelo id do evento, ou pela transação da tentativa recusada.
  const alvo = a.eventoId ?? params["txHash"];
  const frase = alvo === undefined ? undefined : frases.find((f) => f.eventoId.toLowerCase() === alvo.toLowerCase());
  const txHash = params["txHash"] ?? a.eventoId?.split(":")[0];
  return {
    id: a.id,
    tipo: a.tipo,
    params,
    linkProva: frase?.linkProva ?? (txHash ? `${explorador}/tx/${txHash}` : null),
    ancora: frase ? ancoraDe(frase.eventoId) : null,
  };
}

/** Lê o endereço digitado e monta o extrato daquela carteira. `hojeISO`: hoje em Brasília (AAAA-MM-DD). */
export function consultarCarteira(dados: DadosDaCota, digitado: string, hojeISO: string): Consulta {
  const texto = digitado.trim();
  if (texto === "") return { tipo: "VAZIO" };
  if (!/^0x[0-9a-fA-F]{40}$/.test(texto)) return { tipo: "ENDERECO_INVALIDO" };
  // Maiúsculas e minúsculas misturadas carregam uma verificação (EIP-55): se não bate, houve erro de
  // digitação. Tudo minúsculo ou tudo maiúsculo não tem verificação e vale como está.
  const hex = texto.slice(2);
  const semVerificacao = hex === hex.toLowerCase() || hex === hex.toUpperCase();
  if (!semVerificacao && getAddress(texto) !== texto) return { tipo: "ENDERECO_COM_ERRO_DE_DIGITACAO" };

  const { cache } = dados;
  const carteira = normalizarEndereco(texto);
  const explorador = cache.rede.explorador.replace(/\/+$/, "");
  const decimals = cache.decimals;

  const traduzidas = traduzir(cache.eventos, {
    carteira,
    explorador,
    decimals,
    tentativasRecusadas: cache.tentativasRecusadas,
  });
  if (traduzidas.length === 0) return { tipo: "SEM_EVENTOS", carteira };

  const minhas = cache.anomalias.filter((a) => a.carteira === undefined || normalizarEndereco(a.carteira) === carteira);

  const frases: FraseNaTela[] = traduzidas.map((f) => {
    const bloco = Number(f.bruto.find((b) => b.campo === "bloco")?.valor ?? NaN);
    const ligadas = minhas.filter((a) => {
      const alvo = a.eventoId ?? lerDetalhe(a.detalhe)["txHash"];
      return alvo !== undefined && alvo.toLowerCase() === f.eventoId.toLowerCase();
    });
    return {
      ...f,
      bloco,
      confirmada: Number.isFinite(bloco) && bloco <= dados.blocoSeguro,
      anomalias: ligadas.map((a) => a.id),
    };
  });

  // Carteira que só aparece em tentativas recusadas não está em `carteiras`: sem Transfer, o saldo é zero.
  const estado = cache.carteiras[carteira] ?? {
    saldoOnChain: "0",
    saldoReconstruido: "0",
    consistente: true,
    bloqueada: false,
    impressao: null,
  };
  const unidades = INTEIRO.test(estado.saldoOnChain) ? BigInt(estado.saldoOnChain) : 0n;
  const reconstruido = /^-?\d+$/.test(estado.saldoReconstruido) ? BigInt(estado.saldoReconstruido) : 0n;
  const confere = INTEIRO.test(estado.saldoOnChain) && estado.consistente && unidades === reconstruido;

  const ultimoBloqueio = [...frases].reverse().find((f) => f.chave.startsWith("evento.bloqueio."));

  return {
    tipo: "EXTRATO",
    extrato: {
      carteira,
      saldo: {
        unidades: unidades.toString(),
        cotas: unidadesParaCotas(unidades, decimals),
        reconstruidoCotas: unidadesParaCotas(reconstruido, decimals),
        confereHistorico: confere,
        selo: confere ? "COMPROVADO" : "NAO_CONFIRMADO",
      },
      valor: valorDaPosicao(cache, unidades, hojeISO),
      bloqueio: estado.bloqueada ? { motivo: ultimoBloqueio?.params["motivo"] ?? null } : null,
      frases,
      anomalias: minhas.map((a) => anomaliaNaTela(a, frases, explorador, decimals)),
      podeComprovar: confere && unidades > 0n,
    },
  };
}
