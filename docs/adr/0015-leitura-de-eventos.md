# ADR 0015: Leitura de eventos, com só confirmados e tentativas recusadas vindas do setup

- **Situação:** Aceita e implementada
- **Data:** 30/11/2026
- **Quem:** time
- **No CLAUDE.md:** seções 3.2 e 5.2 (Indexador)

## Decisão proposta
- Id estável de cada evento: `txHash:logIndex`. Ordem por bloco e por `logIndex`. Sem duplicar.
- **Contra reorgs:** o indexador só grava eventos com algumas confirmações. A tela mostra "aguardando confirmação" nos mais recentes.
- **Tentativas recusadas:** uma transferência de carteira bloqueada reverte e não gera evento. O script de setup grava os hashes das tentativas que ele mesmo fez em `tentativasRecusadas`.
- Mostrar na tela quem pode mexer nas cotas (`EMISSOR`, `COMPLIANCE`, `ADMIN`).

## Consequências
- Dizer na tela e no README que a página não descobre tentativas recusadas de carteiras arbitrárias.
