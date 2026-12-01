# ADR 0001: Registrar decisões em ADRs

- **Situação:** Aceita
- **Data:** 30/11/2026
- **Quem:** Nader
- **No CLAUDE.md:** seção 12

## Contexto
O time tem três pessoas trabalhando em paralelo, cada uma com sua sessão de Claude. As sessões não conversam entre si. O `CLAUDE.md` guarda o estado atual, mas não guarda o porquê de cada escolha nem o que foi descartado.

## Decisão
Cada decisão de arquitetura, escopo ou produto ganha um arquivo em `docs/adr/`, numerado e com situação:
- **Aceita:** o time fechou.
- **Decidida, falta o ok do time:** uma pessoa decidiu e os outros ainda não confirmaram.
- **Proposta:** sugestão ainda não aprovada.
- **Aberta:** precisa de decisão e ainda não há proposta fechada.
- **Substituída:** trocada por outro ADR (citar qual).

## Consequências
- Quem muda uma decisão atualiza o ADR, a tabela da seção 12 do `CLAUDE.md` e o índice (`docs/adr/README.md`) no mesmo commit.
- Um ADR aceito não é apagado. Se mudar, ganha a situação "Substituída" e aponta para o novo.
