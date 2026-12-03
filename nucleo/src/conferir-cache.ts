// Conferência do cache contra a rede, no bloco do cache. É o último passo antes de publicar uma
// foto, que não se corrige: o snapshot monta a foto a partir do cache.json, e este arquivo pode
// estar velho, ter sido gerado por outra versão do indexador, ter sido editado, ou trazer eventos
// que a rede descartou. Aqui relemos do contrato tudo o que decide a foto e comparamos.
// Roda no navegador: nada de APIs do Node aqui.
import { abiCotaToken } from "./abis";
import { lerAprovacoes } from "./aprovacao-rede";
import { lerImpressoes } from "./cadeados-rede";
import { ErroDeLeitura } from "./eventos";
import { lerSaldosNoContrato, type LeitorDeSaldo } from "./indexar";
import type { Cache, Endereco } from "./tipos";

export type DiferencaDoCache = {
  /** `null`: a diferença é do contrato inteiro (total de cotas), e não de uma carteira. */
  carteira: Endereco | null;
  campo: "totalDeCotas" | "saldo" | "cadeado" | "bloqueio" | "aprovacao";
  noCache: string;
  naRede: string;
};

/**
 * Relê, no `blocoFinal` do cache: o total de cotas do contrato e, de cada carteira do cache, o
 * saldo, o cadeado e o bloqueio. Devolve as diferenças, em ordem de carteira; lista vazia quer
 * dizer que o cache é o retrato fiel daquele bloco.
 * O total de cotas é o que denuncia carteira que tem cotas e não está no cache.
 * Consulta que falha lança `ErroDeLeitura`: "não consegui conferir" nunca vira "está igual".
 */
export async function conferirCacheNaRede(leitor: LeitorDeSaldo, cache: Cache): Promise<DiferencaDoCache[]> {
  const bloco = BigInt(cache.blocoFinal);
  const { cotaToken, cadeados } = cache.contratos;
  const ler = async (functionName: string, args: readonly unknown[]): Promise<unknown> => {
    try {
      return await leitor.readContract({ address: cotaToken, abi: abiCotaToken, functionName, args, blockNumber: bloco });
    } catch (causa) {
      throw new ErroDeLeitura(`não foi possível consultar ${functionName} no CotaToken no bloco ${bloco}`, { cause: causa });
    }
  };

  const diferencas: DiferencaDoCache[] = [];
  const oferta = await ler("totalSupply", []);
  if (typeof oferta !== "bigint") throw new ErroDeLeitura("resposta inesperada de totalSupply", { codigo: "RESPOSTA_INVALIDA" });
  const somaDoCache = Object.values(cache.carteiras).reduce((soma, c) => soma + BigInt(c.saldoOnChain), 0n);
  if (somaDoCache !== oferta) {
    diferencas.push({ carteira: null, campo: "totalDeCotas", noCache: somaDoCache.toString(), naRede: oferta.toString() });
  }

  const carteiras = (Object.keys(cache.carteiras) as Endereco[]).sort();
  const saldos = await lerSaldosNoContrato(leitor, cotaToken, carteiras, bloco);
  const semSaldo = carteiras.filter((c) => saldos[c] === null || saldos[c] === undefined);
  if (semSaldo.length > 0) {
    throw new ErroDeLeitura(`não foi possível ler o saldo de ${semSaldo.length} de ${carteiras.length} carteiras no bloco ${bloco}`);
  }
  const impressoes = await lerImpressoes(leitor, cadeados, carteiras, bloco);
  const bloqueadas: Record<string, boolean> = {};
  for (let i = 0; i < carteiras.length; i += 4) {
    await Promise.all(
      carteiras.slice(i, i + 4).map(async (carteira) => {
        const resposta = await ler("bloqueada", [carteira]);
        if (typeof resposta !== "boolean") throw new ErroDeLeitura(`resposta inesperada de bloqueada(${carteira})`, { codigo: "RESPOSTA_INVALIDA" });
        bloqueadas[carteira] = resposta;
      }),
    );
  }

  // Aprovação pela gestora (ADR 0028): só quando o cache conhece o contrato.
  const aprovacao = cache.contratos.aprovacao;
  const aprovacoes =
    aprovacao === undefined
      ? null
      : await lerAprovacoes(leitor, aprovacao, Object.values(impressoes).filter((i): i is string => i !== null), bloco);

  for (const carteira of carteiras) {
    const c = cache.carteiras[carteira]!;
    const saldo = saldos[carteira]!;
    if (BigInt(c.saldoOnChain) !== saldo) {
      diferencas.push({ carteira, campo: "saldo", noCache: c.saldoOnChain, naRede: saldo.toString() });
    }
    const noCache = c.impressao === null ? null : c.impressao.toLowerCase();
    const naRede = impressoes[carteira] ?? null;
    if (noCache !== naRede) {
      diferencas.push({ carteira, campo: "cadeado", noCache: noCache ?? "sem cadeado", naRede: naRede ?? "sem cadeado" });
    }
    if (aprovacoes !== null && naRede !== null) {
      const texto = (b: boolean | undefined) => (b === true ? "aprovada" : b === false ? "não aprovada" : "sem informação");
      const naRedeAprovada = aprovacoes[naRede] === true;
      if (c.aprovada !== naRedeAprovada) {
        diferencas.push({ carteira, campo: "aprovacao", noCache: texto(c.aprovada), naRede: texto(naRedeAprovada) });
      }
    }
    if (c.bloqueada !== bloqueadas[carteira]) {
      const texto = (b: boolean | undefined) => (b ? "bloqueada" : "desbloqueada");
      diferencas.push({ carteira, campo: "bloqueio", noCache: texto(c.bloqueada), naRede: texto(bloqueadas[carteira]) });
    }
  }
  return diferencas;
}
