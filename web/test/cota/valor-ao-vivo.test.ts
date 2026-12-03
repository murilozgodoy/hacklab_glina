// Valor ao vivo na /cota (02/12): preço da gestora e saldo relidos na rede a cada minuto.
import { describe, expect, it } from "vitest";
import { lerAgora, moedaPadrao, type LeitorDoValor } from "../../app/[locale]/cota/valorAgora";

const CARTEIRA = "0xb57008298531c3b24c2f747b43eac31e1d0eabcd" as const;

function leitor(sobre: Partial<LeitorDoValor> = {}): LeitorDoValor {
  return {
    chainId: async () => 11155111,
    ultimoSnapshot: async () => 2n,
    versaoAtual: async () => 1,
    valorDe: async () => ["2026-12-02", 10_230_000n, 5_020_000n],
    saldoDe: async () => 1_500_000_000n,
    ...sobre,
  };
}

describe("lerAgora", () => {
  it("lê a foto mais recente, a versão atual do preço e o saldo", async () => {
    await expect(lerAgora([leitor()], 11155111, CARTEIRA)).resolves.toEqual({
      snapshotId: 2,
      versao: 1,
      dataISO: "2026-12-02",
      precoCotaUSD6: 10_230_000n,
      cambioBRLporUSD6: 5_020_000n,
      saldo: 1_500_000_000n,
      fonte: 0,
    });
  });

  it("se a primeira fonte falha ou é de outra rede, usa a segunda", async () => {
    const quebrado = leitor({ ultimoSnapshot: () => Promise.reject(new Error("fora do ar")) });
    const outraRede = leitor({ chainId: async () => 1 });
    for (const primeira of [quebrado, outraRede]) {
      await expect(lerAgora([primeira, leitor()], 11155111, CARTEIRA)).resolves.toMatchObject({ fonte: 1 });
    }
  });

  it("nenhuma foto, preço zerado ou data ilegível não viram valor; todas falhando dá null", async () => {
    expect(await lerAgora([leitor({ ultimoSnapshot: async () => 0n })], 11155111, CARTEIRA)).toBeNull();
    expect(await lerAgora([leitor({ valorDe: async () => ["", 0n, 0n] })], 11155111, CARTEIRA)).toBeNull();
    expect(await lerAgora([leitor({ valorDe: async () => ["ontem", 10n, 10n] })], 11155111, CARTEIRA)).toBeNull();
    expect(await lerAgora([leitor({ chainId: () => Promise.reject(new Error("x")) })], 11155111, CARTEIRA)).toBeNull();
    expect(await lerAgora([], 11155111, CARTEIRA)).toBeNull();
  });
});

describe("moedaPadrao", () => {
  it("real em português (pelo câmbio da gestora), dólar em inglês, euro em espanhol", () => {
    expect(moedaPadrao("pt")).toBe("BRL");
    expect(moedaPadrao("en")).toBe("USD");
    expect(moedaPadrao("es")).toBe("EUR");
    expect(moedaPadrao("xx")).toBe("BRL");
  });
});
