# Hacklab Glina 2026 · D-5

Extrato claro da cota tokenizada, com selos de confiança, e comprovante de patrimônio mínimo sem mostrar o extrato. Rede de teste Sepolia. Todos os dados são **FICTÍCIOS**.

> Projeto em construção. As seções completas do README (seção 15 do `CLAUDE.md`) entram até sexta, 04/12.

## Estrutura

| Pasta | O que é | Tecnologia |
| --- | --- | --- |
| `contracts/` | `CotaToken`, `Cadeados`, `ValorCota` | Solidity, Foundry, OpenZeppelin 5.7.0 |
| `circuits/` | circuito do comprovante | Noir 1.0.0 |
| `nucleo/` | lógica compartilhada: eventos, saldos, anomalias, tradutor, árvore, conversão | TypeScript |
| `scripts/` | setup, indexador, snapshot, auditar-raiz | TypeScript (tsx) |
| `web/` | site em pt, en e es | Next.js 16, next-intl |

## Como rodar

Pré-requisitos: Node 22 ou mais novo, Foundry (`foundryup`), Noir 1.0.0 (`noirup`) e bb 6.0.0 (`bbup`).

```bash
git clone --recurse-submodules <repo>
cp .env.example .env        # preencher
npm install
npm run dev                 # site em http://localhost:3000
npm test                    # núcleo, contratos e circuito
```

## Versões fixadas

- `nargo` 1.0.0, `bb` 6.0.0, `@aztec-foundation/bb.js` 6.0.0, `@noir-lang/noir_js` 1.0.0. As três precisam andar juntas (seção 5.2 do `CLAUDE.md`).
- Foundry 1.10.1, forge-std v1.17.0, OpenZeppelin Contracts v5.7.0.
