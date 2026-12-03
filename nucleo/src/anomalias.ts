// Anomalias que a página percebe e explica (seções 5.2 e 6.2). Função pura.
//
// `detalhe` não é texto para a tela: são pares "chave=valor" separados por ";", sem idioma,
// para o site montar a frase a partir do catálogo. `lerDetalhe` transforma em objeto.
import {
  enderecoOuNull,
  montarMovimentos,
  normalizarEndereco,
  organizarEventos,
  temReferencia,
} from "./movimentos";
import { diasUteisEntre } from "./dias-uteis";
import type { Anomalia, Endereco, Evento, TentativaRecusada, TipoAnomalia, ValorPublicado } from "./tipos";

export type SaldoParaConferir = {
  /** `null`: a consulta falhou; sem ela não se afirma divergência. */
  saldoOnChain: string | null;
  saldoReconstruido: string;
};

export type OpcoesAnomalias = {
  /**
   * Carteiras conhecidas da estrutura, além das que já receberam emissão direta.
   * Ex.: carteiras da gestora ou com cadeado registrado.
   */
  cadastradas?: readonly string[];
  /** Data de hoje (AAAA-MM-DD). Sem ela, não se confere se o valor da cota está atrasado. */
  hojeISO?: string;
  /** Quantos dias úteis o último valor publicado pode ter. Padrão: 1 (valor diário, em dias úteis). */
  diasValidadeValor?: number;
};

function detalhe(pares: Record<string, string | number>): string {
  return Object.entries(pares)
    .map(([chave, valor]) => `${chave}=${String(valor).replaceAll(";", ",")}`)
    .join(";");
}

/** "a=1;b=2" -> { a: "1", b: "2" } */
export function lerDetalhe(texto: string): Record<string, string> {
  const pares: Record<string, string> = {};
  for (const parte of texto.split(";")) {
    const igual = parte.indexOf("=");
    if (igual > 0) pares[parte.slice(0, igual)] = parte.slice(igual + 1);
  }
  return pares;
}

function diasEntre(deISO: string, ateISO: string): number {
  const ler = (iso: string) => {
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  };
  return (ler(ateISO) - ler(deISO)) / 86_400_000;
}

type SemId = Omit<Anomalia, "id">;

/**
 * Regras:
 * - EMISSAO_SEM_REFERENCIA: cotas criadas sem referência de pagamento (ou sem o evento Emissao).
 * - DESTINO_SEM_CADASTRO / ORIGEM_DESCONHECIDA: transferência para, ou vinda de, carteira que
 *   até aquele momento nunca tinha recebido emissão direta e não está em `opcoes.cadastradas`.
 *   A anomalia fica na carteira do outro lado (quem enviou ou quem recebeu).
 * - EVENTO_DUPLICADO: o mesmo id apareceu mais de uma vez na lista.
 * - TENTATIVA_COM_BLOQUEIO: uma por transação de `tentativasRecusadas` (lista do script de setup),
 *   na carteira que estava bloqueada.
 * - SALDO_DIVERGENTE: o saldo lido do contrato difere do reconstruído pelos eventos.
 * - VALOR_DESATUALIZADO: valor da cota corrigido, atrasado ou ausente (ver `situacao` no detalhe).
 *
 * Transfer de valor zero não gera anomalia: qualquer pessoa consegue gravar um na carteira dos outros.
 * Os ids (A1, A2...) seguem uma ordem fixa: eventos em ordem cronológica, depois tentativas,
 * saldos (por endereço) e valores (por foto).
 */
export function detectarAnomalias(
  eventos: readonly Evento[],
  saldos: Readonly<Record<string, SaldoParaConferir>>,
  valores: Readonly<Record<string, ValorPublicado>>,
  tentativasRecusadas: readonly TentativaRecusada[],
  opcoes: OpcoesAnomalias = {},
): Anomalia[] {
  // 1. Ligadas a eventos, em ordem cronológica.
  const ordemDoTipo: TipoAnomalia[] = [
    "EMISSAO_SEM_REFERENCIA",
    "DESTINO_SEM_CADASTRO",
    "ORIGEM_DESCONHECIDA",
    "EVENTO_DUPLICADO",
  ];
  const porEvento: { bloco: number; logIndex: number; anomalia: SemId }[] = [];
  const cadastradas = new Set<Endereco>((opcoes.cadastradas ?? []).map(normalizarEndereco));

  for (const m of montarMovimentos(eventos)) {
    const onde = { bloco: m.bloco, logIndex: m.logIndex };
    if (m.transfer === null || m.quantidade === 0n) continue;

    if (m.tipo === "EMISSAO" && m.para !== null) {
      cadastradas.add(m.para);
      if (!temReferencia(m.proprio?.extra?.["refPagamento"])) {
        porEvento.push({
          ...onde,
          anomalia: { tipo: "EMISSAO_SEM_REFERENCIA", eventoId: m.id, carteira: m.para, detalhe: "" },
        });
      }
    }

    if (m.tipo === "TRANSFERENCIA" && m.de !== null && m.para !== null && m.de !== m.para) {
      if (!cadastradas.has(m.para)) {
        porEvento.push({
          ...onde,
          anomalia: {
            tipo: "DESTINO_SEM_CADASTRO",
            eventoId: m.id,
            carteira: m.de,
            detalhe: detalhe({ contraparte: m.para }),
          },
        });
      }
      if (!cadastradas.has(m.de)) {
        porEvento.push({
          ...onde,
          anomalia: {
            tipo: "ORIGEM_DESCONHECIDA",
            eventoId: m.id,
            carteira: m.para,
            detalhe: detalhe({ contraparte: m.de }),
          },
        });
      }
    }
  }

  for (const d of organizarEventos(eventos).duplicados) {
    const carteira = enderecoOuNull(d.evento.para) ?? enderecoOuNull(d.evento.de);
    porEvento.push({
      bloco: d.evento.bloco,
      logIndex: d.evento.logIndex,
      anomalia: {
        tipo: "EVENTO_DUPLICADO",
        eventoId: d.evento.id,
        ...(carteira === null ? {} : { carteira }),
        detalhe: detalhe({ ocorrencias: d.ocorrencias, conteudo: d.conteudoIgual ? "IGUAL" : "DIFERENTE" }),
      },
    });
  }

  porEvento.sort(
    (a, b) =>
      a.bloco - b.bloco ||
      a.logIndex - b.logIndex ||
      ordemDoTipo.indexOf(a.anomalia.tipo) - ordemDoTipo.indexOf(b.anomalia.tipo),
  );
  const achadas: SemId[] = porEvento.map((p) => p.anomalia);

  // 2. Tentativas recusadas (a página não as descobre sozinha: vêm do script de setup).
  const tentativasVistas = new Set<string>();
  for (const t of tentativasRecusadas) {
    const hash = t.txHash.toLowerCase();
    if (tentativasVistas.has(hash)) continue; // a mesma transação listada duas vezes conta uma vez
    tentativasVistas.add(hash);
    achadas.push({
      tipo: "TENTATIVA_COM_BLOQUEIO",
      carteira: normalizarEndereco(t.carteira),
      detalhe: detalhe({ txHash: t.txHash, fonte: t.fonte }),
    });
  }

  // 3. Saldo do contrato x saldo do histórico.
  // Uma linha por carteira (maiúsculas e minúsculas são a mesma). Saldo que não é inteiro em
  // texto conta como "não foi possível consultar": não vira zero nem derruba a lista.
  const inteiro = (texto: unknown) => typeof texto === "string" && /^-?\d+$/.test(texto);
  const conferidos = [
    ...new Map(Object.entries(saldos).map(([carteira, s]) => [normalizarEndereco(carteira), s] as const)),
  ].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [carteira, s] of conferidos) {
    if (s.saldoOnChain === null || !inteiro(s.saldoOnChain) || !inteiro(s.saldoReconstruido)) continue;
    if (BigInt(s.saldoOnChain) !== BigInt(s.saldoReconstruido)) {
      achadas.push({
        tipo: "SALDO_DIVERGENTE",
        carteira,
        detalhe: detalhe({ onChain: s.saldoOnChain, reconstruido: s.saldoReconstruido }),
      });
    }
  }

  // 4. Valor da cota: corrigido, atrasado ou ausente.
  const fotos = Object.entries(valores).sort(([a], [b]) => Number(a) - Number(b));
  for (const [snapshotId, v] of fotos) {
    if (v.corrigido) {
      achadas.push({
        tipo: "VALOR_DESATUALIZADO",
        detalhe: detalhe({ situacao: "CORRIGIDO", snapshotId, versao: v.versao }),
      });
    }
  }
  if (opcoes.hojeISO !== undefined) {
    if (Number.isNaN(diasEntre(opcoes.hojeISO, opcoes.hojeISO))) {
      throw new RangeError(`hojeISO precisa ser uma data AAAA-MM-DD: ${opcoes.hojeISO}`);
    }
    const ultimo = fotos.reduce<(typeof fotos)[number] | undefined>(
      (maior, atual) => (maior === undefined || atual[1].dataISO >= maior[1].dataISO ? atual : maior),
      undefined,
    );
    if (ultimo === undefined) {
      achadas.push({ tipo: "VALOR_DESATUALIZADO", detalhe: detalhe({ situacao: "AUSENTE" }) });
    } else {
      const [snapshotId, v] = ultimo;
      const dias = diasUteisEntre(v.dataISO, opcoes.hojeISO);
      if (Number.isNaN(dias)) {
        achadas.push({
          tipo: "VALOR_DESATUALIZADO",
          detalhe: detalhe({ situacao: "DATA_INVALIDA", snapshotId, dataISO: v.dataISO }),
        });
      } else if (dias > (opcoes.diasValidadeValor ?? 1)) {
        achadas.push({
          tipo: "VALOR_DESATUALIZADO",
          detalhe: detalhe({ situacao: "ATRASADO", snapshotId, dataISO: v.dataISO, dias }),
        });
      }
    }
  }

  return achadas.map((a, i) => ({ id: `A${i + 1}`, ...a }));
}
