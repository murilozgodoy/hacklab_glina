// O catálogo em português tem texto para tudo o que as telas /provar e /verificar podem mostrar?
// Lê web/messages/pt.json. As listas abaixo são conferidas pelo TypeScript contra os tipos do
// núcleo: se a conferência ganhar um código novo, este arquivo deixa de compilar.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { Aviso, CodigoFalha, ItemConferido } from "../src/conferencia";
import type { Preparacao } from "../src/pedido";
import type { Motivo } from "../src/tipos";

type Arvore = { [chave: string]: string | Arvore };
const pt = JSON.parse(readFileSync(new URL("../../web/messages/pt.json", import.meta.url), "utf8")) as Arvore;
const no = (caminho: string): string | Arvore | undefined =>
  caminho.split(".").reduce<string | Arvore | undefined>((atual, parte) => (typeof atual === "object" ? atual[parte] : undefined), pt);

const FALHAS = {
  PEDIDO_MALFORMADO: 1, RESPOSTA_MALFORMADA: 1, COMPROVANTE_INCOMPLETO: 1, ERRO_INESPERADO: 1, PROVA_INVALIDA: 1, PROVA_NAO_CONFERIDA: 1,
  SNAPSHOT_DIFERENTE: 1, RAIZ_NAO_PUBLICADA: 1, RAIZ_DIFERENTE: 1, PEDIDO_ADULTERADO: 1, DESAFIO_DIFERENTE: 1,
  VALOR_AUSENTE: 1, VALOR_INVALIDO: 1, MINIMO_DO_PEDIDO_DIFERENTE: 1, MINIMO_DIFERENTE: 1, FONTE_INDISPONIVEL: 1,
} satisfies Record<CodigoFalha, 1>;
const AVISOS = {
  VALOR_CORRIGIDO_DEPOIS: 1, NULLIFIER_REPETIDO: 1, VERSAO_ATUAL_INDISPONIVEL: 1, REGISTRO_INDISPONIVEL: 1,
} satisfies Record<Aviso, 1>;
const ITENS = { PROVA: 1, RAIZ: 1, DESAFIO: 1, MINIMO: 1, NULLIFIER: 1 } satisfies Record<ItemConferido, 1>;
const MOTIVOS = { ALUGUEL: 1, FINANCIAMENTO: 1, EMPRESTIMO: 1, INVESTIDOR_QUALIFICADO: 1, OUTRO: 1 } satisfies Record<Motivo, 1>;
const SITUACOES = {
  FOTO_DE_OUTRA_DATA: 1, CADEADO_FORA_DA_FOTO: 1, SALDO_INSUFICIENTE: 1,
} satisfies Record<Exclude<Preparacao["situacao"], "PRONTO">, 1>;

function textos(arvore: string | Arvore | undefined, prefixo: string): [string, string][] {
  if (typeof arvore === "string") return [[prefixo, arvore]];
  return Object.entries(arvore ?? {}).flatMap(([chave, filho]) => textos(filho, `${prefixo}.${chave}`));
}

describe("catálogo das telas do comprovante (web/messages/pt.json)", () => {
  it("tem texto para cada falha, aviso, item conferido, motivo e situação", () => {
    const esperadas = [
      ...Object.keys(FALHAS).map((c) => `comprovante.falha.${c}`),
      ...["SEM_PEDIDO", "SEM_FOTO", "FOTO_NAO_CONFERE", "VALOR_DO_PEDIDO_INVALIDO", "VALOR_BAIXO_PARA_QUALIFICADO", "E_UM_PEDIDO", "E_UM_COMPROVANTE"].map(
        (c) => `comprovante.falha.${c}`,
      ),
      "comprovante.naoQuerDizerFalso",
      "verificar.naoConferido",
      ...Object.keys(AVISOS).map((c) => `comprovante.aviso.${c}`),
      ...Object.keys(ITENS).map((c) => `verificar.comoFunciona.item.${c}`),
      ...Object.keys(MOTIVOS).map((c) => `comprovante.motivo.${c}`),
      ...Object.keys(SITUACOES).map((c) => `provar.situacao.${c}`),
    ];
    for (const chave of esperadas) {
      const texto = no(chave);
      expect(typeof texto === "string" && texto.trim() !== "", chave).toBe(true);
    }
  });

  it("o bloco 'o que este comprovante não mostra' tem os 7 pontos da seção 4.7 (o sétimo, vários pedidos, entrou em 01/12)", () => {
    for (const ponto of ["titulo", "lastro", "pagamento", "renda", "foraDoFundo", "pessoa", "preco", "variosPedidos"]) {
      expect(typeof no(`comprovante.naoMostra.${ponto}`), ponto).toBe("string");
    }
  });

  it("fora de 'Como isso funciona?', nenhum texto usa as palavras técnicas proibidas (seção 4.2)", () => {
    const proibidas = /zero-knowledge|\bzk\b|merkle|\bprovas?\b|hash|nullifier|circuito|token|wallet/i;
    const daTelaPrincipal = [...textos(pt["comprovante"], "comprovante"), ...textos(pt["verificar"], "verificar"), ...textos(pt["provar"], "provar")].filter(
      ([chave]) => !chave.startsWith("verificar.comoFunciona."),
    );
    expect(daTelaPrincipal.length).toBeGreaterThan(60);
    for (const [chave, texto] of daTelaPrincipal) expect(texto, chave).not.toMatch(proibidas);
  });

  it("nunca diz 'renda' como coisa comprovada nem promete retorno", () => {
    for (const [chave, texto] of [...textos(pt["verificar"], "verificar"), ...textos(pt["provar"], "provar")]) {
      expect(texto, chave).not.toMatch(/comprovar renda|comprovante de renda|rentabilidade|vai render/i);
    }
  });
});
