# ADR 0008: Rede de teste Sepolia, com Base Sepolia de reserva

- **Situação:** Aceita
- **Data:** 30/11/2026
- **Quem:** Gabriel; mantida e justificada pelo Nader
- **No CLAUDE.md:** seção 11.1

## Contexto
A Ethereum Foundation anunciou o fim de vida da Sepolia, mas em outubro de 2026 ela ainda funcionava. A Glamsterdam entrou nela em 06/10/2026 e mudou o custo de gás. A Base Sepolia é mais barata.

## Decisão
- **Sepolia** (chainId 11155111). Reserva: **Base Sepolia** (chainId 84532).
- Motivos: o Etherscan é o explorador que a banca reconhece. O setup e o extrato cabem com folga no custo. A Base Sepolia depende da Sepolia, então trocar de rede não elimina o risco.
- Usar versões atuais de Foundry e viem.

## Consequências
- chainId, RPC e explorador ficam em variáveis (`.env.example`), para trocar de rede sem mexer no código.
- Antes de publicar: testar dois faucets, um deploy verificado e um `eth_getLogs` no RPC público. Se algo falhar, vai a Base Sepolia.
