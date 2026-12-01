// Conferência ao vivo de ponta a ponta, contra o Anvil com os contratos de verdade (ADR 0026).
// Usa o mesmo código que o navegador executa (cota/rede.ts). Só roda com:
//   COTA_ANVIL_RPC=http://127.0.0.1:<porta>   Anvil depois do setup (scripts/setup.ts)
//   COTA_ANVIL_CACHE=<caminho do cache.json>  gerado pelo indexador nesse Anvil
// O teste MUDA a rede: faz uma transferência e um bloqueio. Rode num Anvil descartável.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createWalletClient, http } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import type { Cache, Endereco } from "@hacklab/nucleo";
import { abiCotaToken } from "@hacklab/nucleo/abis";
import { eventosDaCarteira } from "../../app/[locale]/cota/aoVivo";
import { conferirNaRede, type PedidoDeConferencia } from "../../app/[locale]/cota/rede";

const RPC = process.env["COTA_ANVIL_RPC"];
const CAMINHO = process.env["COTA_ANVIL_CACHE"];
// Frase PÚBLICA de desenvolvimento do Anvil: não guarda nada de valor e só serve na rede local.
const FRASE = "test test test test test test test test test test test junk";
const MORTO = "http://127.0.0.1:9"; // porta sem ninguém: RPC fora do ar

describe.skipIf(!RPC || !CAMINHO)("conferência ao vivo no Anvil", () => {
  const cache = JSON.parse(readFileSync(CAMINHO ?? "/dev/null", "utf8") || "{}") as Cache;
  const conta = (i: number) => mnemonicToAccount(FRASE, { addressIndex: i });
  const APORTES = conta(3).address.toLowerCase() as Endereco;
  const COMPLIANCE = conta(2);

  function pedido(carteira: Endereco, rpcs: string[], chainId = cache.rede?.chainId): PedidoDeConferencia {
    const estado = cache.carteiras[carteira]!;
    return {
      rpcs,
      chainIdEsperado: chainId,
      carteira,
      cotaToken: cache.contratos.cotaToken,
      explorador: cache.rede.explorador,
      decimals: cache.decimals,
      copia: { saldo: estado.saldoOnChain, bloqueada: estado.bloqueada, blocoFinal: cache.blocoFinal },
      daCopia: eventosDaCarteira(cache.eventos, carteira),
    };
  }

  const escritor = (i: number) =>
    createWalletClient({ account: i === 2 ? COMPLIANCE : conta(i), transport: http(RPC) });

  it("(a) cópia em dia: IGUAL, nas duas fontes", async () => {
    expect(await conferirNaRede(pedido(APORTES, [RPC!, RPC!]))).toMatchObject({ tipo: "IGUAL", fontes: 2 });
  });

  it("(c) uma fonte fora: confere com a outra; as duas fora: INDISPONIVEL, nunca zero", async () => {
    expect(await conferirNaRede(pedido(APORTES, [MORTO, RPC!]))).toMatchObject({ tipo: "IGUAL", fontes: 1 });
    expect(await conferirNaRede(pedido(APORTES, [RPC!, MORTO]))).toMatchObject({ tipo: "IGUAL", fontes: 1 });
    expect(await conferirNaRede(pedido(APORTES, [MORTO, MORTO]))).toEqual({ tipo: "INDISPONIVEL" });
  });

  it("rede errada: o RPC responde de outra rede", async () => {
    expect(await conferirNaRede(pedido(APORTES, [RPC!], 11155111))).toEqual({ tipo: "REDE_ERRADA" });
  });

  it("(b) transferência depois da cópia: MUDOU, com o saldo de agora e a frase nova", async () => {
    const destino = conta(5).address;
    const antes = BigInt(cache.carteiras[APORTES]!.saldoOnChain);
    await escritor(3).writeContract({
      chain: null,
      address: cache.contratos.cotaToken,
      abi: abiCotaToken,
      functionName: "transfer",
      args: [destino, 5_000_000n],
    });
    const r = await conferirNaRede(pedido(APORTES, [RPC!, RPC!]));
    expect(r).toMatchObject({ tipo: "MUDOU", fontes: 2, saldo: (antes - 5_000_000n).toString(), bloqueada: false });
    if (r.tipo !== "MUDOU" || !r.novidades.ok) throw new Error(JSON.stringify(r));
    expect(r.novidades.valor.map((f) => [f.chave, f.params["quantidade"], f.selo])).toEqual([
      ["evento.transferencia.enviada", "5", "COMPROVADO"],
    ]);
    expect(r.novidades.valor[0]!.params["saldoDepois"]).toBe(((antes - 5_000_000n) / 1_000_000n).toString());

    // Principal fora do ar: a mudança e as frases novas vêm da reserva (achado 1 da revisão de 01/12).
    const soReserva = await conferirNaRede(pedido(APORTES, [MORTO, RPC!]));
    expect(soReserva).toMatchObject({ tipo: "MUDOU", fontes: 1, de: 2, novidades: { ok: true } });
    if (soReserva.tipo !== "MUDOU" || !soReserva.novidades.ok) throw new Error(JSON.stringify(soReserva));
    expect(soReserva.novidades.valor.map((f) => f.chave)).toEqual(["evento.transferencia.enviada"]);
  });

  it("(d) carteira bloqueada depois da cópia: MUDOU, bloqueada, com a frase do bloqueio", async () => {
    const alvo = conta(6).address.toLowerCase() as Endereco;
    if (!cache.carteiras[alvo]) throw new Error(`a carteira ${alvo} não está na cópia`);
    await escritor(2).writeContract({
      chain: null,
      address: cache.contratos.cotaToken,
      abi: abiCotaToken,
      functionName: "bloquear",
      args: [alvo, "teste da leitura ao vivo"],
    });
    const r = await conferirNaRede(pedido(alvo, [RPC!]));
    expect(r).toMatchObject({ tipo: "MUDOU", bloqueada: true });
    if (r.tipo !== "MUDOU" || !r.novidades.ok) throw new Error(JSON.stringify(r));
    expect(r.novidades.valor.map((f) => [f.chave, f.params["motivo"]])).toEqual([
      ["evento.bloqueio.comMotivo", "teste da leitura ao vivo"],
    ]);
  });
});
