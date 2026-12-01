# ADR 0007: Três idiomas, com o português feito primeiro

- **Situação:** Aceita (os três idiomas). O processo de custo reduzido foi decidido pelo Nader e falta o ok do time
- **Data:** 30/11/2026
- **Quem:** time; processo pelo Nader
- **No CLAUDE.md:** seção 4.9

## Contexto
A organização citou o site em 3 idiomas como exemplo de "pensar grande". Mas traduzir durante a semana inteira custaria caro.

## Decisão
- Idiomas `pt` (padrão), `en` e `es`, nas rotas `/pt`, `/en` e `/es`.
- Nenhum texto fixo em componente: tudo vem de `web/messages/*.json`.
- Até quarta, só existe o `pt.json`. `en` e `es` caem no português quando falta a chave.
- Quinta, às 14h: o `pt.json` congela, e o `en.json` e o `es.json` são gerados por IA, num lote só, e revisados por uma pessoa.
- Testes: a tradução dos eventos é testada em português. Para `en` e `es`, valem a paridade de chaves e um teste de fumaça.

## Consequências
- Já implementado no esqueleto (`web/i18n/request.ts` mescla o `pt` por baixo). Conferido: `/en` mostra o texto em português.
- O uso de IA na tradução vai para a declaração de IA.
