# ADR 0020: Mais tarefas para a pessoa C

- **Situação:** Proposta, falta o ok do time
- **Data:** 30/11/2026
- **Quem:** Nader
- **No CLAUDE.md:** seções 5.1, 10 e 13

## Contexto
Na divisão original, C ficava com menos trabalho técnico do que A e B. Três tarefas estavam com A ou B, mas encostam direto no site.

## Decisão proposta
| Tarefa | Antes | Agora |
| --- | --- | --- |
| Tradutor de eventos (`traduzir` no `nucleo/`) e os testes de cada tipo de evento | A | **C** |
| Telas de `/provar` e `/verificar` (fluxo, link, copiar e baixar, nullifiers no navegador, `crossOriginIsolated`, barra de progresso, modo das duas partes) | B | **C** |
| README, declaração de IA e relatório de licenças | A (licenças) | **C** |

B continua dono do circuito, da árvore, da conversão e das funções `gerarComprovante` e `verificarComprovante` no `nucleo/`. É o motor que as telas de C usam.

## Consequências
- B fica com o caminho mais arriscado (o ZK) e com menos interface. Se o ZK não fechar até terça às 23h, B ajuda C nas telas.
- C passa a ser o papel mais carregado na quarta e na quinta. A, que termina os contratos na terça, ajuda C no teste com as 5 pessoas.
- A interface entre B e C é a assinatura das duas funções. Ela precisa ser combinada até terça e registrada na seção 6 do `CLAUDE.md`.
