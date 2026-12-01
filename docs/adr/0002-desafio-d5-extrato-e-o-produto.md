# ADR 0002: Desafio D-5, com o extrato como produto

- **Situação:** Aceita
- **Data:** 30/11/2026
- **Quem:** time
- **No CLAUDE.md:** seções 1, 3 e 12

## Contexto
O D-5 pede uma página "verifique sua cota" que lê saldo e eventos de um contrato em rede de teste e monta uma linha do tempo em português simples, com link para a transação original e tratamento de dados ausentes ou inconsistentes (Edital, Anexo I). Nada no Edital, no card ou nos recursos fala em comprovante ou ZK.

## Decisão
- Desafio escolhido: **D-5**.
- **O extrato com selos é o produto.** Cada frase da linha do tempo leva um selo que diz o que a blockchain prova e o que não prova.
- O **comprovante de patrimônio sem mostrar o extrato** (ZK) é a continuação natural e o diferencial, nunca o centro.
- O explicador visual do ciclo de vida da cota (rota `/`) é parte central, porque responde à pergunta do card. *(Este último ponto ainda é proposta.)*

## Consequências
- A base obrigatória (linha do tempo, selos, link de prova) fica pronta até quarta, 02/12, às 18h.
- Se o ZK não fechar até terça, 01/12, às 23h, entra o plano B (ADR 0004).
- Completude e usabilidade contam em Relevância, que tem piso de 12. O ZK não compensa extrato fraco.
