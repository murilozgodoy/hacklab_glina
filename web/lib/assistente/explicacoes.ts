// Textos fixos de explicação, tirados dos catálogos das telas (já revistos e testados). O assistente
// recebe estes textos em vez de explicar com as próprias palavras.
import { LINHAS_DO_COMPARATIVO, O_QUE_NAO_MUDA } from "@/app/[locale]/_explicador/comparativo";
import { PASSOS } from "@/app/[locale]/_explicador/ciclo";
import { blocoLimites, type Escrita } from "./texto";
import type { Bloco, Item } from "./tipos";

export const TEMAS = [
  "selos",
  "ciclo",
  "limites",
  "glossario",
  "comparativo",
  "comprovante",
  "como_comprovar",
  "como_conferir",
  "link_seguro",
  "privacidade",
  "carta_da_gestora",
] as const;
export type Tema = (typeof TEMAS)[number];

const SELOS = ["COMPROVADO", "INFORMADO", "NAO_CONFIRMADO"] as const;
const NAO_MOSTRA = ["lastro", "pagamento", "renda", "foraDoFundo", "pessoa", "preco", "variosPedidos"] as const;

const lista = (e: Escrita, base: string, chaves: readonly string[]): Item[] => chaves.map((c) => ({ texto: e.t(`${base}.${c}`) }));

export function blocosDaExplicacao(e: Escrita, tema: Tema): Bloco[] {
  const { t } = e;
  const pagina = (caminho: string) => `${e.origemDoSite}/${e.idioma}${caminho}`;
  switch (tema) {
    case "selos":
      return [
        {
          id: "selos",
          titulo: t("explicador.selos.titulo"),
          itens: [
            { texto: t("explicador.selos.intro") },
            ...SELOS.map((s) => ({
              texto: `${t(`extrato.selo.${s}`)}: ${t(`explicador.selos.${s}`)}`,
              selo: s,
              seloTexto: t("assistente.rotulo.selo", { selo: t(`extrato.selo.${s}`) }),
            })),
          ],
        },
      ];
    case "ciclo":
      return [
        {
          id: "ciclo",
          titulo: t("explicador.ciclo.titulo"),
          itens: [
            { texto: t("explicador.ciclo.intro") },
            ...PASSOS.map((p) => ({ texto: `${t(`explicador.ciclo.passo.${p}.titulo`)}. ${t(`explicador.ciclo.passo.${p}.texto`)}` })),
          ],
        },
      ];
    case "limites":
      return [blocoLimites(e)];
    case "glossario":
      return [{ id: "glossario", titulo: t("extrato.glossario.titulo"), itens: lista(e, "extrato.glossario", ["cota", "registro", "carteira", "regulamento"]) }];
    case "comparativo": {
      const c = "explicador.comparativo";
      return [
        {
          id: "comparativo",
          titulo: t(`${c}.titulo`),
          itens: [
            { texto: t(`${c}.intro`) },
            ...LINHAS_DO_COMPARATIVO.map((l) => ({
              texto: t(`${c}.linhas.${l}.pergunta`),
              sub: [
                { texto: `${t(`${c}.colunas.sempre`)}: ${t(`${c}.linhas.${l}.sempre`)}` },
                { texto: `${t(`${c}.colunas.registro`)}: ${t(`${c}.linhas.${l}.registro`)}` },
              ],
            })),
          ],
        },
        {
          id: "naoMuda",
          titulo: t(`${c}.naoMuda.titulo`),
          itens: [{ texto: t(`${c}.naoMuda.explica`), sub: lista(e, `${c}.naoMuda`, O_QUE_NAO_MUDA) }, { texto: t(`${c}.naoMuda.direitos`) }],
        },
      ];
    }
    case "comprovante":
      return [
        {
          id: "comprovante",
          titulo: t("assistente.explicar.comprovante.titulo"),
          itens: lista(e, "assistente.explicar.comprovante", ["mostra", "naoViu"]),
        },
        { id: "naoMostra", titulo: t("comprovante.naoMostra.titulo"), itens: lista(e, "comprovante.naoMostra", NAO_MOSTRA) },
      ];
    case "como_comprovar": {
      const c = "assistente.explicar.comoComprovar";
      return [
        {
          id: "comoComprovar",
          titulo: t(`${c}.titulo`),
          itens: [
            ...lista(e, c, ["1", "2", "3"]),
            {
              texto: t(`${c}.semPedido`),
              links: [
                { rotulo: t(`${c}.linkPedir`), href: pagina("/pedir") },
                { rotulo: t(`${c}.linkExtrato`), href: pagina("/cota") },
              ],
            },
            { texto: t(`${c}.naoPeloAssistente`) },
          ],
        },
      ];
    }
    case "como_conferir": {
      const c = "assistente.explicar.comoConferir";
      const itens = lista(e, c, ["1", "2", "3", "4"]);
      itens[0]!.links = [{ rotulo: t(`${c}.link`), href: pagina("/verificar") }];
      return [{ id: "comoConferir", titulo: t(`${c}.titulo`), itens }];
    }
    case "link_seguro":
      return [{ id: "linkSeguro", titulo: t("pedir.seguro.titulo"), itens: lista(e, "pedir.seguro", ["senha", "carteira", "instalar", "extrato", "golpe"]) }];
    case "privacidade":
      return [
        {
          id: "privacidade",
          titulo: t("assistente.explicar.privacidade.titulo"),
          itens: lista(e, "assistente.explicar.privacidade", ["1", "2", "3", "4"]),
        },
      ];
    case "carta_da_gestora":
      return [
        {
          id: "cartaDaGestora",
          titulo: t("assistente.explicar.cartaDaGestora.titulo"),
          itens: lista(e, "assistente.explicar.cartaDaGestora", ["1", "2", "3"]),
        },
      ];
  }
}
