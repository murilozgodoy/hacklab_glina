// Orçamento de gás e de moeda de teste (scripts/setup/orcamento.ts). Funções puras, sem rede.
import { describe, expect, it } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import { comAssinatura, comRecibo, estadoNovo } from "../setup/estado";
import {
  calibrar,
  emEth,
  GAS_MEDIDO,
  gasDaTentativa,
  gasPrevisto,
  gasQueFalta,
  limiteComMargem,
  TETO_POR_TRANSACAO,
  MARGEM_MAXIMA,
  precoMaximoPadrao,
  SEM_CALIBRACAO,
  UM_GWEI,
  weiQueFalta,
} from "../setup/orcamento";
import { montarPlano } from "../setup/plano";

const CHAVE_ANVIL = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const FRASE = "test test test test test test test test test test test junk";
const plano = montarPlano({ mnemonico: FRASE, admin: privateKeyToAccount(CHAVE_ANVIL).address });

// Medido na Sepolia em 01/12/2026, 00h30, só com eth_estimateGas (nada enviado).
const SEPOLIA = { contaNova: 207_391n, CotaToken: 7_178_566n, Cadeados: 4_854_543n, ValorCota: 7_390_579n, taxaBase: 8n };

describe("limite de gás e preço máximo", () => {
  it("margem de 25% sobre a estimativa, no máximo 1 milhão de gás, sem passar do limite do bloco", () => {
    expect(limiteComMargem(238_087n)).toBe(297_608n);
    expect(limiteComMargem(7_178_566n)).toBe(7_178_566n + MARGEM_MAXIMA);
    expect(limiteComMargem(7_178_566n, 7_500_000n)).toBe(7_500_000n);
    expect(limiteComMargem(0n)).toBe(0n);
    // Teto por transação (EIP-7825, 2^24 de gás): nem a margem passa dele, mesmo com bloco maior.
    expect(TETO_POR_TRANSACAO).toBe(16_777_216n);
    expect(limiteComMargem(16_000_000n)).toBe(16_777_216n);
    expect(limiteComMargem(16_000_000n, 60_000_000n)).toBe(16_777_216n);
    expect(limiteComMargem(15_000_000n, 15_500_000n)).toBe(15_500_000n);
    expect(limiteComMargem(15_000_000n)).toBe(16_000_000n);
  });

  it("preço máximo padrão: 3x a taxa-base, no mínimo 1 gwei, no máximo o teto (50 gwei)", () => {
    expect(precoMaximoPadrao(SEPOLIA.taxaBase)).toBe(UM_GWEI);
    expect(precoMaximoPadrao(2n * UM_GWEI)).toBe(6n * UM_GWEI);
    expect(precoMaximoPadrao(40n * UM_GWEI)).toBe(50n * UM_GWEI);
    expect(precoMaximoPadrao(40n * UM_GWEI, 200n * UM_GWEI)).toBe(120n * UM_GWEI);
  });
});

describe("tabela de gás (Anvil --hardfork amsterdam) contra a Sepolia", () => {
  it("a tabela fica a menos de 2% das estimativas da Sepolia, e a calibração cobre a diferença", () => {
    const perto = (a: bigint, b: bigint) => Number(((a > b ? a - b : b - a) * 10_000n) / b) / 100;
    expect(perto(GAS_MEDIDO.fundos, SEPOLIA.contaNova)).toBeLessThan(2);
    expect(perto(GAS_MEDIDO["publicar:CotaToken"], SEPOLIA.CotaToken)).toBeLessThan(2);
    expect(perto(GAS_MEDIDO["publicar:Cadeados"], SEPOLIA.Cadeados)).toBeLessThan(2);
    expect(perto(GAS_MEDIDO["publicar:ValorCota"], SEPOLIA.ValorCota)).toBeLessThan(2);
    const c = calibrar({ publicarCotaToken: SEPOLIA.CotaToken, fundosContaNova: SEPOLIA.contaNova });
    // calibrada, a previsão de cada publicação cobre a estimativa da Sepolia
    for (const [tipo, sepolia] of [["publicar:CotaToken", SEPOLIA.CotaToken], ["publicar:Cadeados", SEPOLIA.Cadeados], ["publicar:ValorCota", SEPOLIA.ValorCota], ["fundos", SEPOLIA.contaNova]] as const) {
      expect(gasPrevisto(tipo, c), tipo).toBeGreaterThanOrEqual(sepolia);
    }
  });

  it("a calibração nunca baixa a tabela (rede mais barata não reduz o orçamento)", () => {
    expect(calibrar({ publicarCotaToken: 1_075_070n, fundosContaNova: 21_000n })).toEqual(SEM_CALIBRACAO);
    expect(calibrar({ publicarCotaToken: null, fundosContaNova: null })).toEqual(SEM_CALIBRACAO);
    expect(calibrar({ publicarCotaToken: null, fundosContaNova: 2n * GAS_MEDIDO.fundos })).toEqual({ num: 2n * GAS_MEDIDO.fundos, den: GAS_MEDIDO.fundos });
    const dobro = calibrar({ publicarCotaToken: 2n * GAS_MEDIDO["publicar:CotaToken"], fundosContaNova: GAS_MEDIDO.fundos });
    expect(gasPrevisto("registrar", dobro)).toBe(limiteComMargem(2n * GAS_MEDIDO.registrar));
  });

  it("a tentativa recusada orça como a ação que ela tenta", () => {
    expect(gasDaTentativa("emitir")).toBe(gasPrevisto("emitir"));
    expect(gasDaTentativa("transferir")).toBe(gasPrevisto("transferir"));
  });
});

describe("gás que falta e moeda de teste por carteira", () => {
  it("com o estado vazio, cada carteira recebe o orçamento dos próprios passos; quem não assina não aparece", () => {
    const gas = gasQueFalta(plano, estadoNovo(31337, "0x"));
    const w = (nome: string) => plano.carteiras.find((c) => c.nome === nome)!.endereco;
    // aportes: 3 transferências e 1 resgate (+2 tentativas de transferência), registro com reserva
    expect(gas.get(w("sem-movimentacao"))).toBeUndefined();
    expect(gas.get(w("aportes"))).toBe(
      2n * gasPrevisto("transferir") + gasPrevisto("resgatar") + 1n * gasPrevisto("transferir") + 2n * gasPrevisto("registrar"),
    );
    // quem troca de cadeado tem a troca no orçamento
    const troca = plano.carteiras.find((c) => c.trocaCadeado)!;
    expect(gas.get(troca.endereco)).toBe(2n * gasPrevisto("registrar") + gasPrevisto("trocarCadeado"));
    // a carteira que publica paga as três publicações e um abastecimento por carteira que assina
    const fundos = plano.passos.filter((p) => p.tipo === "fundos").length;
    expect(gas.get(plano.admin)).toBe(
      gasPrevisto("publicar:CotaToken") + gasPrevisto("publicar:Cadeados") + gasPrevisto("publicar:ValorCota") + BigInt(fundos) * gasPrevisto("fundos"),
    );
  });

  it("passo feito sai do orçamento", () => {
    const primeiro = plano.passos[0]!;
    let e = comAssinatura(estadoNovo(31337, "0x"), primeiro.id, { situacao: "assinada", de: plano.admin, nonce: 0, hash: `0x${"11".repeat(32)}`, bruta: "0x02", esperado: "success" });
    const antes = gasQueFalta(plano, e).get(plano.admin)!;
    e = comRecibo(e, primeiro.id, { bloco: 1, timestamp: 1, status: "success", gasUsado: "1", precoDoGas: "1" });
    expect(gasQueFalta(plano, e).get(plano.admin)).toBe(antes - gasPrevisto("publicar:CotaToken"));
  });

  it("manda só o que falta: gás x preço máximo, menos o saldo; o mínimo configurado vale se for maior", () => {
    expect(weiQueFalta({ gas: 1_000_000n, precoMaximo: UM_GWEI, saldo: 0n })).toBe(1_000_000n * UM_GWEI);
    expect(weiQueFalta({ gas: 1_000_000n, precoMaximo: UM_GWEI, saldo: 400_000n * UM_GWEI })).toBe(600_000n * UM_GWEI);
    expect(weiQueFalta({ gas: 1_000_000n, precoMaximo: UM_GWEI, saldo: 10n ** 18n })).toBe(0n);
    expect(weiQueFalta({ gas: 1n, precoMaximo: 1n, saldo: 0n, minimo: 500n })).toBe(500n);
  });

  it("emEth escreve wei como ETH com vírgula", () => {
    expect(emEth(0n)).toBe("0 ETH");
    expect(emEth(10n ** 18n)).toBe("1 ETH");
    expect(emEth(38_004_517n * UM_GWEI)).toBe("0,038004517 ETH");
    expect(emEth(304_036n)).toBe("0,000000000000304036 ETH");
  });
});
