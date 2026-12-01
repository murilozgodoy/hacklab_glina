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

## Componentes de terceiros que não são pacotes

| Arquivo | O que é | Origem | Licença |
| --- | --- | --- | --- |
| `web/public/crs/bn254_g1.dat` (524.288 bytes, sha256 `d5701a8cefb13111ea71576314c1d5687c6f63efac8ef0f8055316f20d6fbaa0`) | Parâmetros públicos de criptografia (CRS): os primeiros 8.192 pontos, sem compressão | `crs.aztec-cdn.foundation`, os mesmos bytes que o `bb.js` baixa sozinho | Sem licença escrita. Parâmetros públicos de uma cerimônia (ADR 0024) |
| `web/public/crs/bn254_g2.dat` (128 bytes, sha256 `01797bfc4de5a96f0e516a9ea4537d18786dc30cb991aca4274c95822b69c32f`) | Idem, ponto G2 | Idem | Idem |
| `noir-lang/poseidon` v0.4.0 | Poseidon2 do circuito, baixado pelo `nargo` | github.com/noir-lang/poseidon | Apache-2.0 |

## Dados fictícios

Tudo é fictício e roda só em rede de teste. Enquanto os contratos não têm endereço, as telas de `/provar` e `/verificar` leem dados de desenvolvimento em `web/public/dev/` (gerados por `scripts/dev-foto.ts`), que incluem os segredos de demonstração das carteiras de exemplo. Preço da cota e câmbio também são fictícios.
