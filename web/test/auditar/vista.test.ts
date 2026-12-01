// Página /auditar: a função pura que decide o que cada tentativa mostra (revisão de 01/12).
// A promessa da página é "se uma fraude passasse, a tela diria". Estes testes garantem as três saídas
// com o catálogo de verdade: "passou" mostra o aviso; "nao_testada" nunca mostra "Barrada".
import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { TENTATIVAS, type MotivoNaoTestada, type ResultadoDaTentativa, type Tentativa } from "@hacklab/nucleo";
import pt from "../../messages/pt.json";
import en from "../../messages/en.json";
import es from "../../messages/es.json";
import { placarDasTentativas, textoDaTentativa, vistaDaTentativa } from "../../app/[locale]/auditar/vista";

const MOTIVOS: MotivoNaoTestada[] = ["REDE", "MOTOR", "OUTRA_RECUSA", "ERRO_INESPERADO"];

function tradutor(locale: string, messages: Record<string, unknown>) {
  return createTranslator({
    locale,
    messages,
    namespace: "auditar",
    onError: (erro) => {
      throw erro;
    },
  }) as unknown as (chave: string, valores?: Record<string, string | number>) => string;
}

const resultado = (tentativa: Tentativa, r: Partial<ResultadoDaTentativa>): ResultadoDaTentativa => ({
  tentativa,
  situacao: "barrada",
  onde: null,
  codigo: null,
  motivo: null,
  ...r,
});

const IDIOMAS = [
  ["pt", pt, "Barrada", "ATENÇÃO: esta tentativa passou"],
  ["en", en, "Blocked", "WARNING: this attempt went through"],
  ["es", es, "Bloqueada", "ATENCIÓN: este intento pasó"],
] as const;

describe("o que cada tentativa mostra na /auditar", () => {
  for (const [locale, mensagens, barrada, passou] of IDIOMAS) {
    const t = tradutor(locale, mensagens as Record<string, unknown>);
    const tudo = (x: { titulo: string; detalhe: string | null }) => `${x.titulo} ${x.detalhe ?? ""}`;

    for (const qual of TENTATIVAS) {
      it(`${locale} ${qual}: "passou" mostra o aviso e nunca "${barrada}"`, () => {
        const vista = vistaDaTentativa(resultado(qual, { situacao: "passou" }));
        const texto = textoDaTentativa(t, vista);
        expect(vista.situacao).toBe("passou");
        expect(tudo(texto)).toContain(passou);
        expect(tudo(texto)).not.toContain(barrada);
        expect(vista.dataBarrada).toBe("nao");
      });

      for (const motivo of MOTIVOS) {
        it(`${locale} ${qual}: "nao_testada" por ${motivo} nunca mostra "${barrada}" e oferece tentar de novo`, () => {
          const vista = vistaDaTentativa(resultado(qual, { situacao: "nao_testada", motivo, onde: "RAIZ", codigo: "FONTE_INDISPONIVEL" }));
          const texto = textoDaTentativa(t, vista);
          expect(vista.situacao).toBe("nao_testada");
          expect(tudo(texto)).not.toContain(barrada);
          expect(tudo(texto)).not.toContain(passou);
          expect(texto.detalhe).toBeTruthy();
          expect(vista.tentarDeNovo).toBe(true);
          expect(vista.dataBarrada).toBe("nao_testada");
        });
      }

      it(`${locale} ${qual}: "barrada" diz "${barrada}" e a explicação daquela tentativa`, () => {
        const vista = vistaDaTentativa(resultado(qual, { situacao: "barrada" }));
        const texto = textoDaTentativa(t, vista);
        expect(texto.titulo).toContain(barrada);
        expect(texto.detalhe).toBe(t(`tentativa.${qual}.resultado`));
        expect(vista.tentarDeNovo).toBe(false);
        expect(vista.dataBarrada).toBe("sim");
      });
    }

    it(`${locale}: o placar conta barradas e as não testadas`, () => {
      const r = [
        resultado("SEM_O_SEGREDO", { situacao: "barrada" }),
        resultado("UMA_LETRA_TROCADA", { situacao: "nao_testada", motivo: "REDE" }),
        resultado("OUTRO_PEDIDO", { situacao: "passou" }),
      ];
      const placar = placarDasTentativas(r);
      expect(placar).toEqual({ feitas: 3, barradas: 1, passaram: 1, naoTestadas: 1 });
      expect(t("fraude.placar", placar)).toMatch(/^1 \S+ 3 /);
    });
  }

  it("pt: o placar diz quantas não puderam ser testadas", () => {
    const t = tradutor("pt", pt as Record<string, unknown>);
    expect(t("fraude.placar", { feitas: 4, barradas: 4, passaram: 0, naoTestadas: 0 })).toBe("4 de 4 tentativas barradas.");
    expect(t("fraude.placar", { feitas: 4, barradas: 3, passaram: 0, naoTestadas: 1 })).toBe("3 de 4 tentativas barradas. 1 não pôde ser testada agora.");
  });
});
