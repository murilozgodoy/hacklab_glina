// Comprovante no formato "r2": só letras maiúsculas e algarismos, para o link de volta sobreviver ao
// WhatsApp e ao e-mail (o "_" do base64url vira itálico no WhatsApp e quebra o link).
import { describe, expect, it } from "vitest";
import {
  ErroDeFormato,
  TAMANHO_PROVA,
  TAMANHO_PROVA_BASE32,
  codificarResposta,
  codificarRespostaParaLink,
  deBase32,
  decodificarResposta,
  paraBase32,
  paraBase64Url,
} from "../src/pedido";
import type { Resposta } from "../src/tipos";

const hex = (b: string) => `0x${b.repeat(32)}`;
function respostaDeExemplo(): Resposta {
  const prova = new Uint8Array(TAMANHO_PROVA);
  for (let i = 0; i < prova.length; i++) prova[i] = (i * 37 + 11) % 256;
  return { versaoCircuito: "1", snapshotId: 1, raiz: hex("01"), minimo: "1176470589", desafio: hex("02"), nullifier: hex("03"), prova: paraBase64Url(prova) };
}
const codigoDe = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e instanceof ErroDeFormato ? e.codigo : "OUTRO";
  }
  return null;
};

describe("base32", () => {
  it("vai e volta, para vários tamanhos", () => {
    for (const n of [0, 1, 2, 3, 4, 5, 6, 31, 32, 33, 100]) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 91 + 7) % 256);
      const t = paraBase32(b);
      expect(t).toMatch(/^[A-Z2-7]*$/);
      expect(deBase32(t)).toEqual(b);
    }
  });
  it("recusa caractere fora do alfabeto e forma não canônica", () => {
    expect(deBase32("ab")).toBeNull();
    expect(deBase32("A1")).toBeNull();
    expect(deBase32("AB")).toBeNull(); // bits de sobra diferentes de zero
    expect(deBase32("A")).toBeNull(); // comprimento impossível
  });
});

describe("codificarRespostaParaLink (r2)", () => {
  it("só tem letras maiúsculas, algarismos e pontos, e volta igual", () => {
    const r = respostaDeExemplo();
    const texto = codificarRespostaParaLink(r);
    expect(texto).toMatch(/^r2\.[0-9A-Z.]+$/);
    expect(texto.slice(2)).not.toMatch(/[_\-*~a-z]/);
    expect(decodificarResposta(texto)).toEqual(r);
  });
  it("a prova tem tamanho fixo em base32", () => {
    expect(TAMANHO_PROVA_BASE32).toBe(23_450);
    const partes = codificarRespostaParaLink(respostaDeExemplo()).split(".");
    expect(partes[6]).toHaveLength(TAMANHO_PROVA_BASE32);
  });
  it("o r1 continua valendo", () => {
    const r = respostaDeExemplo();
    expect(decodificarResposta(codificarResposta(r))).toEqual(r);
  });
  it("cortado no caminho é COMPROVANTE_INCOMPLETO, não falso", () => {
    const texto = codificarRespostaParaLink(respostaDeExemplo());
    expect(codigoDe(() => decodificarResposta(texto.slice(0, 5000)))).toBe("COMPROVANTE_INCOMPLETO");
    const partes = texto.split(".");
    partes[6] = partes[6]!.slice(0, 20_000);
    expect(codigoDe(() => decodificarResposta(partes.join(".")))).toBe("COMPROVANTE_INCOMPLETO");
  });
  it("lixo, letra minúscula, campo a mais ou prova longa demais são ilegíveis", () => {
    const texto = codificarRespostaParaLink(respostaDeExemplo());
    const partes = texto.split(".");
    const longa = [...partes];
    longa[6] = longa[6]! + "AAAAAAAA";
    const minuscula = [...partes];
    minuscula[6] = "a" + minuscula[6]!.slice(1);
    for (const ruim of [longa.join("."), minuscula.join("."), `${texto}.1`, texto.replace(/^r2\.1\./, "r2.9.")]) {
      expect(codigoDe(() => decodificarResposta(ruim))).not.toBeNull();
      expect(codigoDe(() => decodificarResposta(ruim))).not.toBe("COMPROVANTE_INCOMPLETO");
    }
  });
});
