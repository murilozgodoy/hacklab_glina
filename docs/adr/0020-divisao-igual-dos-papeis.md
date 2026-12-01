# ADR 0020: Divisão igual do trabalho entre A, B e C

- **Situação:** Proposta, falta o ok do time
- **Data:** 30/11/2026
- **Quem:** Nader
- **No CLAUDE.md:** seções 5.1, 10, 12 e 13

## Contexto
Na divisão original, A tinha contratos, setup, indexador e snapshot; B tinha o ZK; e C tinha o site e toda a entrega (vídeo, página, teste com pessoas). C ficava sem peça técnica difícil, e a entrega pesava em uma pessoa só. Os três usam o Claude no plano Max, então tanto a parte técnica quanto a de documentação andam rápido. O time quer o trabalho dividido igualmente.

## Decisão proposta
Cada pessoa tem **uma peça técnica difícil + uma peça da entrega + uma parte do teste com pessoas**.

| | Técnico | Entrega | Teste com pessoas |
| --- | --- | --- | --- |
| **A** | Contratos (`CotaToken`, `Cadeados`, `ValorCota`) e setup; depois o site: `/cota`, explicador, idiomas, Vercel | **Vídeo:** roteiro, edição, legendas, upload | Conduz 2 |
| **B** | Circuito Noir, conversão reais → cotas, `gerarComprovante` e `verificarComprovante`, telas de `/provar` e `/verificar` | **Página do projeto:** resumo, detalhes, declaração de IA, selo | Conduz 2 |
| **C** | Motor de dados no `nucleo/` (eventos, saldos, anomalias, tradutor), indexador, árvore de Merkle em TS, snapshot, `auditar-raiz`, conferência à vista | **README** e relatório de licenças | Conduz 1 e junta os resultados |

Regras que valem para os três:
- Cada um grava no vídeo a parte da demo que construiu e escreve no README a seção do que fez.
- Cada um sabe explicar o que entregou (a live avisou que "100% IA" pega mal).

## Pontos de encontro
- **B e C:** o teste de vetor cruzado (C calcula no TypeScript, B confere no Noir), até terça.
- **A e C:** o `nucleo/` (seção 6.2). O site chama o núcleo e não reimplementa lógica.
- **A e B:** os links para `/provar` e `/verificar` são `<a href>` (ADR 0011).
- **Todos:** o texto da página do projeto e o roteiro do vídeo saem do mesmo Google Docs.

## Consequências
- Enquanto o setup de A não termina, C testa contra um `anvil` local.
- Se o ZK não fechar até terça às 23h, B passa para o plano B e ajuda A no site e C no motor.
