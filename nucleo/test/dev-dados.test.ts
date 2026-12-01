// Dados de desenvolvimento gerados por scripts/dev-foto.ts em web/public/dev/. Dono: B (Nader).
// Se este teste falhar por arquivo ausente: npm run dev-foto -w scripts
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { conferirFoto, fontesDeDados } from "../src/conferencia";
import { converterBRLparaCotas, precoECambio } from "../src/conversao";
import { campoParaHex, grupoDeAnonimato, hexParaCampo, localizarNaFoto, raizDaFoto, validarFoto } from "../src/foto";
import { criarPedido, prepararEntrada } from "../src/pedido";
import { impressao } from "../src/poseidon";

const AVISO = "DADOS DE DESENVOLVIMENTO, FICTÍCIOS";

function ler(nome: string) {
  return JSON.parse(readFileSync(new URL(`../../web/public/dev/${nome}`, import.meta.url), "utf8"));
}

type Exemplo = { rotulo: string; carteira: string; segredo: string; saldo: string };

describe("dados de desenvolvimento (web/public/dev)", () => {
  const fotoJson = ler("foto-1.json");
  const fontesJson = ler("fontes.json");
  const exemplosJson = ler("exemplos.json");
  const foto = validarFoto(fotoJson);
  const fontes = fontesDeDados(fontesJson);
  const exemplo = (rotulo: string) => (exemplosJson.exemplos as Exemplo[]).find((e) => e.rotulo === rotulo)!;

  it("os três arquivos dizem que são fictícios", () => {
    for (const json of [fotoJson, fontesJson, exemplosJson]) expect(json.aviso).toBe(AVISO);
  });

  it("a raiz em fontes.json é a raizDaFoto de foto-1.json", async () => {
    const raiz = await raizDaFoto(foto);
    expect(fontesJson.raizes["1"]).toBe(campoParaHex(raiz));
    expect(await fontes.raizPublicada(1)).toBe(raiz);
    expect(await conferirFoto(fotoJson, await fontes.raizPublicada(1))).toBe(true);
  });

  it("preço e câmbio ilustrativos da seção 4.5, versão 1", async () => {
    expect(await fontes.versaoAtual(1)).toBe(1);
    expect(await fontes.valor(1, 1)).toEqual({
      versao: 1,
      dataISO: foto.dataISO,
      precoCotaUSD6: "10200000",
      cambioBRLporUSD6: "5000000",
      corrigido: false,
    });
  });

  it("tem de 12 a 16 cadeados e pelo menos 5 acima de cada valor da demo", async () => {
    expect(foto.folhas.length).toBeGreaterThanOrEqual(12);
    expect(foto.folhas.length).toBeLessThanOrEqual(16);
    const preco = precoECambio(await fontes.valor(1, 1));
    const minimo60Mil = converterBRLparaCotas({ valorBRL6: 60_000_000_000n, ...preco });
    const minimo1Milhao = converterBRLparaCotas({ valorBRL6: 1_000_000_000_000n, ...preco, estrito: true });
    expect(minimo60Mil).toBe(1_176_470_589n);
    expect(minimo1Milhao).toBe(19_607_843_138n);
    expect(grupoDeAnonimato(foto, minimo60Mil)).toBeGreaterThanOrEqual(5);
    expect(grupoDeAnonimato(foto, minimo1Milhao)).toBeGreaterThanOrEqual(5);
    // os números redondos da tarefa: 1.177 cotas e 19.608 cotas
    expect(grupoDeAnonimato(foto, 1_177_000_000n)).toBeGreaterThanOrEqual(5);
    expect(grupoDeAnonimato(foto, 19_608_000_000n)).toBeGreaterThanOrEqual(5);
  });

  it("as três carteiras de exemplo estão na foto com o saldo declarado", async () => {
    expect((exemplosJson.exemplos as Exemplo[]).map((e) => e.rotulo)).toEqual([
      "passa-60-mil",
      "nao-passa",
      "passa-1-milhao",
    ]);
    expect(exemplo("passa-60-mil").saldo).toBe("1500000000");
    expect(exemplo("nao-passa").saldo).toBe("150000000");
    expect(exemplo("passa-1-milhao").saldo).toBe("25000000000");
    for (const e of exemplosJson.exemplos as Exemplo[]) {
      expect(e.carteira).toMatch(/^0x[0-9a-f]{40}$/);
      const posicao = await localizarNaFoto(foto, await impressao(hexParaCampo(e.segredo)!));
      expect(posicao?.saldo).toBe(BigInt(e.saldo));
    }
  });

  it("cada exemplo passa ou não passa como o rótulo diz", async () => {
    const valor = (await fontes.valor(1, 1))!;
    const aluguel = await criarPedido({ motivo: "ALUGUEL", valorBRL6: 60_000_000_000n, snapshotId: 1, valor });
    const qualificado = await criarPedido({
      motivo: "INVESTIDOR_QUALIFICADO",
      valorBRL6: 1_000_000_000_000n,
      snapshotId: 1,
      valor,
    });
    const situacao = async (rotulo: string, pedido: typeof aluguel) =>
      (await prepararEntrada({ segredo: hexParaCampo(exemplo(rotulo).segredo)!, foto, pedido })).situacao;

    expect(await situacao("passa-60-mil", aluguel)).toBe("PRONTO");
    expect(await situacao("passa-60-mil", qualificado)).toBe("SALDO_INSUFICIENTE");
    expect(await situacao("nao-passa", aluguel)).toBe("SALDO_INSUFICIENTE");
    expect(await situacao("passa-1-milhao", aluguel)).toBe("PRONTO");
    expect(await situacao("passa-1-milhao", qualificado)).toBe("PRONTO");
  });
});
