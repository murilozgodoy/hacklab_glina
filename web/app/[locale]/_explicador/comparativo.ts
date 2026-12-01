// Bloco "Cota de sempre × cota no registro público" do explicador (rota /). O card do D-5 cita
// o comparativo lado a lado entre a cota tradicional (planilha do administrador) e a cota no
// registro público. Só a estrutura fica aqui; os textos estão em web/messages/explicador/<idioma>.json.

/** As perguntas do comparativo, na ordem da tela. Cada uma tem `pergunta`, `sempre` e `registro`. */
export const LINHAS_DO_COMPARATIVO = ["onde", "quem", "como", "mexer"] as const;
export type LinhaDoComparativo = (typeof LINHAS_DO_COMPARATIVO)[number];

/** O que o registro público não tem como mostrar (seção 3.3): `naoMuda.<item>`. */
export const O_QUE_NAO_MUDA = ["pagamento", "lastro", "rendimento"] as const;
