# ADR 0014: Selos da linha do tempo, com o amarelo para tudo o que a gestora publica

- **Situação:** Os três selos estão aceitos. A regra do amarelo é proposta
- **Data:** 30/11/2026
- **Quem:** time; regra do amarelo pelo Murilo
- **No CLAUDE.md:** seção 4.1

## Decisão
| Código | Selo | Quando |
| --- | --- | --- |
| `COMPROVADO` | ✅ Comprovado pela blockchain | Saldo e movimentações garantidos pelo contrato |
| `INFORMADO` | 🟡 Informado pela gestora | O que a gestora publica (preço, câmbio, motivo de bloqueio), **mesmo on-chain**, e o que é calculado a partir disso (posição em reais) |
| `NAO_CONFIRMADO` | ⚠️ Não foi possível confirmar | Algo não bate ou ficou faltando |

## Por quê
Estar gravado na blockchain não torna uma informação verdadeira. O registro prova posse e movimentação, mas não prova pagamento, lastro nem rendimento.
