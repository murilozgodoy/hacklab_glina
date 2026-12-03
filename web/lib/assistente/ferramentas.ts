// As ferramentas do conector: nome, formato dos argumentos e o que cada uma faz. Todas só leem.
// A rota MCP, a página "experimente" e os testes chamam `executarFerramenta`, a mesma porta.
//
// Regras (seção 4.10 do CLAUDE.md): nenhuma ferramenta recebe segredo, senha, telefone ou e-mail;
// argumento desconhecido é recusado; nada é escrito em registro (log); erro nunca vira zero.
import { z } from "zod";
import type { Motivo } from "@hacklab/nucleo";
import { carregarDados } from "@/app/[locale]/cota/dados";
import { consultarCarteira, montarHistoricoDoValor } from "@/app/[locale]/cota/extrato";
import { idiomaDosNumeros } from "@/app/[locale]/cota/formatar";
import { ehIdioma, tradutorDe } from "./catalogo";
import { nomeDoExemplo, resolverConta } from "./contas";
import { blocosDaExplicacao, TEMAS } from "./explicacoes";
import { fotoDoDia, lerPedidoRecebido, prepararPedido } from "./pedido";
import {
  blocoAviso,
  blocoDeErro,
  blocoDoHistoricoDoValor,
  blocoDosPapeis,
  blocosDoExtrato,
  blocosDoRegistro,
  blocosSemEventos,
  erroDaFonte,
  type Escrita,
} from "./texto";
import { IDIOMAS, type Bloco, type Contexto, type Idioma, type Saida } from "./tipos";

export { TEMAS };

const PARTES = ["valor", "papeis", "tudo"] as const;
/** Os motivos do formulário da /pedir (web/lib/link-do-pedir.ts), na mesma ordem. */
const MOTIVOS = ["ALUGUEL", "FINANCIAMENTO", "EMPRESTIMO", "INVESTIDOR_QUALIFICADO", "OUTRO"] as const satisfies readonly Motivo[];
/** Reais inteiros, até 12 algarismos: o máximo do campo de valor da /pedir. */
const MAX_REAIS = 999_999_999_999;

/** Formato dos argumentos de cada ferramenta. `d` devolve a descrição do parâmetro no idioma. */
function esquemas(d: (parametro: string) => string) {
  const idioma = z.enum(IDIOMAS).optional().describe(d("idioma"));
  const conta = z.string().min(1).max(200).describe(d("conta"));
  return {
    listar_contas_de_exemplo: z.strictObject({ idioma }),
    consultar_extrato: z.strictObject({ conta, idioma }),
    ver_registro_original: z.strictObject({ conta, movimentacao: z.number().int().min(1).max(100000).describe(d("movimentacao")), idioma }),
    consultar_fundo: z.strictObject({ parte: z.enum(PARTES).optional().describe(d("parte")), idioma }),
    explicar: z.strictObject({ tema: z.enum(TEMAS).describe(d("tema")), idioma }),
    // Pedido de comprovação: o assistente só entrega links. Nenhuma destas recebe conta, segredo,
    // telefone ou e-mail, e nenhuma recebe conta e pedido juntos: o servidor não fica sabendo quem comprova.
    preparar_pedido_de_comprovacao: z.strictObject({
      motivo: z.enum(MOTIVOS).describe(d("motivo")),
      valor_reais: z.number().int().min(1).max(MAX_REAIS).describe(d("valor_reais")),
      idioma,
    }),
    ler_pedido_recebido: z.strictObject({ pedido: z.string().min(1).max(600).describe(d("pedido")), idioma }),
    foto_do_dia: z.strictObject({ foto: z.number().int().min(1).max(100000).optional().describe(d("foto")), idioma }),
  };
}

type Esquemas = ReturnType<typeof esquemas>;
export type NomeDaFerramenta = keyof Esquemas;
type Args<N extends NomeDaFerramenta> = z.infer<Esquemas[N]>;

const ok = (blocos: Bloco[]): Saida => ({ erro: false, blocos });
const falha = (blocos: Bloco[]): Saida => ({ erro: true, blocos });

function escrita(ctx: Contexto, idioma: Idioma): Escrita {
  return { t: tradutorDe(idioma), idioma, intl: idiomaDosNumeros(idioma), origemDoSite: ctx.origemDoSite };
}

/** Do texto digitado até o extrato: resolve a conta, carrega os dados e consulta. Cada falha tem a sua resposta. */
async function consultar(e: Escrita, ctx: Contexto, digitado: string) {
  const conta = resolverConta(digitado, ctx.fonte.exemplos);
  if (conta.tipo === "VAZIA") return { ok: false, falha: falha([blocoDeErro(e, "erro", e.t("extrato.busca.uma"), e.t("assistente.conta.vazia"))]) } as const;
  if (conta.tipo === "PARECE_SEGREDO") {
    return { ok: false, falha: falha([blocoDeErro(e, "erro", e.t("extrato.erro.ENDERECO_INVALIDO.titulo"), e.t("assistente.conta.pareceSegredo"))]) } as const;
  }
  if (conta.tipo === "NAO_ENCONTRADA") {
    const nomes = ctx.fonte.exemplos.map((x) => nomeDoExemplo(x.chave, e.idioma) ?? x.chave).join(", ");
    return { ok: false, falha: falha([blocoDeErro(e, "erro", e.t("extrato.busca.uma"), e.t("assistente.conta.naoEncontrada", { nomes }))]) } as const;
  }
  const carga = await carregarDados(ctx.fonte);
  if (!carga.ok) return { ok: false, falha: falha([erroDaFonte(e, carga.erro)]) } as const;
  const consulta = consultarCarteira(carga.dados, conta.carteira, ctx.hojeISO());
  switch (consulta.tipo) {
    case "VAZIO":
      return { ok: false, falha: falha([blocoDeErro(e, "erro", e.t("extrato.busca.uma"), e.t("assistente.conta.vazia"))]) } as const;
    case "ENDERECO_INVALIDO":
    case "ENDERECO_COM_ERRO_DE_DIGITACAO":
    case "ENDERECO_ZERO":
    case "DADOS_INVALIDOS":
      return {
        ok: false,
        falha: falha([blocoDeErro(e, "erro", e.t(`extrato.erro.${consulta.tipo}.titulo`), e.t(`extrato.erro.${consulta.tipo}.texto`))]),
      } as const;
    default:
      return { ok: true, consulta, exemplo: conta.exemplo, dados: carga.dados } as const;
  }
}

const EXECUTORES: { [N in NomeDaFerramenta]: (args: Args<N>, e: Escrita, ctx: Contexto) => Promise<Saida> } = {
  async listar_contas_de_exemplo(_args, e, ctx) {
    return ok([
      blocoAviso(e, false),
      {
        id: "contas",
        titulo: e.t("assistente.contas.titulo"),
        itens: [
          ...ctx.fonte.exemplos.map((x) => ({
            texto: e.t("assistente.contas.item", {
              nome: e.t(`extrato.exemplo.${x.chave}.nome`),
              situacao: e.t(`extrato.exemplo.${x.chave}.situacao`),
              carteira: x.carteira,
            }),
          })),
          { texto: e.t("assistente.contas.como") },
        ],
      },
    ]);
  },

  async consultar_extrato(args, e, ctx) {
    const r = await consultar(e, ctx, args.conta);
    if (!r.ok) return r.falha;
    if (r.consulta.tipo === "SEM_EVENTOS") return ok(blocosSemEventos(e, r.consulta.carteira, r.exemplo, r.dados));
    return ok(blocosDoExtrato(e, r.consulta.extrato, r.exemplo, r.dados));
  },

  async ver_registro_original(args, e, ctx) {
    const r = await consultar(e, ctx, args.conta);
    if (!r.ok) return r.falha;
    const titulo = e.t("extrato.bruto.abrir");
    if (r.consulta.tipo === "SEM_EVENTOS") return falha([blocoDeErro(e, "erro", titulo, e.t("assistente.bruto.semMovimentacoes"))]);
    const { frases } = r.consulta.extrato;
    if (frases.length === 0) return falha([blocoDeErro(e, "erro", titulo, e.t("assistente.bruto.semMovimentacoes"))]);
    const frase = frases[args.movimentacao - 1];
    if (frase === undefined) return falha([blocoDeErro(e, "erro", titulo, e.t("assistente.bruto.foraDaLista", { total: frases.length }))]);
    return ok(blocosDoRegistro(e, frase, args.movimentacao, r.dados.cache.decimals));
  },

  async consultar_fundo(args, e, ctx) {
    const carga = await carregarDados(ctx.fonte);
    if (!carga.ok) return falha([erroDaFonte(e, carga.erro)]);
    const { dados } = carga;
    const parte = args.parte ?? "tudo";
    const blocos: Bloco[] = [blocoAviso(e, false)];
    if (parte !== "papeis") {
      const explorador = dados.cache.rede.explorador.replace(/\/+$/, "");
      blocos.push(blocoDoHistoricoDoValor(e, montarHistoricoDoValor(dados.cache.historicoValor, explorador, dados.blocoSeguro)));
    }
    if (parte !== "valor") blocos.push(blocoDosPapeis(e, dados));
    return ok(blocos);
  },

  async explicar(args, e) {
    return ok(blocosDaExplicacao(e, args.tema));
  },

  async preparar_pedido_de_comprovacao(args, e, ctx) {
    return prepararPedido(e, ctx, args);
  },

  async ler_pedido_recebido(args, e, ctx) {
    return lerPedidoRecebido(e, ctx, args.pedido);
  },

  async foto_do_dia(args, e, ctx) {
    return fotoDoDia(e, ctx, args.foto);
  },
};

export const FERRAMENTAS: { nome: NomeDaFerramenta }[] = (Object.keys(EXECUTORES) as NomeDaFerramenta[]).map((nome) => ({ nome }));

const ANOTACOES = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

/** Título, descrição e formato de cada ferramenta, no idioma pedido. É o que o assistente vê na lista. */
export function descreverFerramentas(idioma: Idioma) {
  const t = tradutorDe(idioma);
  const formatos = esquemas((parametro) => t(`assistente.parametro.${parametro}`));
  return FERRAMENTAS.map(({ nome }) => ({
    nome,
    titulo: t(`assistente.ferramenta.${nome}.titulo`),
    descricao: t(`assistente.ferramenta.${nome}.descricao`),
    esquema: formatos[nome],
    anotacoes: ANOTACOES,
  }));
}

const FORMATOS = esquemas(() => "");

/**
 * Executa uma ferramenta. Argumento fora do formato (inclusive chave desconhecida) lança erro, sem
 * repetir o valor. Qualquer outra falha vira uma resposta de erro dita com todas as letras.
 */
export async function executarFerramenta(nome: string, argumentos: unknown, ctx: Contexto, idiomaPadrao: Idioma = "pt"): Promise<Saida> {
  if (!(nome in EXECUTORES)) throw new Error("ferramenta desconhecida");
  const n = nome as NomeDaFerramenta;
  const lido = FORMATOS[n].safeParse(argumentos ?? {});
  if (!lido.success) throw new Error("argumentos fora do formato");
  const args = lido.data as Args<typeof n> & { idioma?: unknown };
  const idioma = ehIdioma(args.idioma) ? args.idioma : idiomaPadrao;
  const e = escrita(ctx, idioma);
  try {
    return await (EXECUTORES[n] as (a: unknown, e: Escrita, c: Contexto) => Promise<Saida>)(args, e, ctx);
  } catch {
    return falha([blocoDeErro(e, "erro", e.t("extrato.erro.FONTE_INDISPONIVEL.titulo"), e.t("assistente.erro.interno"))]);
  }
}
