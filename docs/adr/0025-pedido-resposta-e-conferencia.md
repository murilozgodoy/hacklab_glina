# ADR 0025: Pedido, resposta e conferência do comprovante

- **Situação:** Aceita. O Nader decidiu pelo time em 30/11; item 4 atualizado em 01/12 com o uso único do pedido (seção 4.6.1), integrado pelo Murilo
- **Data:** 30/11/2026
- **Quem:** Nader (B)
- **No CLAUDE.md:** seções 4.5, 4.6 e 6.3

## Contexto
A seção 6.3 define os campos do pedido e da resposta e as 5 checagens do `/verificar`, mas deixava em aberto o formato do texto que vai no link, o que fazer com um nullifier repetido e como ler a rede antes de os contratos existirem.

## Decisão
1. **Formato do link.** Texto curto, com campos separados por ponto, e a prova em base64url uma única vez:
   - pedido: `p1.<código do motivo>.<valorBRL6>.<snapshotId>.<versaoValor>.<aleatorio>.<desafio>.<minimo>` (119 caracteres);
   - resposta: `r1.<versaoCircuito>.<snapshotId>.<raiz>.<desafio>.<nullifier>.<prova>.<minimo>` (19.692 caracteres, dos quais 19.542 são a prova).
   A decodificação é estrita: recusa campo faltando, número fora do campo, base64 não canônico e versão desconhecida, e nunca lança erro não tratado.
2. **O motivo entra no desafio como número** (`ALUGUEL=1`, `FINANCIAMENTO=2`, `EMPRESTIMO=3`, `INVESTIDOR_QUALIFICADO=4`). Era proposta; está implementado e testado.
3. **"Mais de" é piso + 1.** Para investidor qualificado ("superior a"), o mínimo é o menor saldo cujo valor é estritamente maior que o pedido: `piso(valor ÷ preço) + 1`. A seção 4.5 dizia "somar uma unidade ao mínimo"; a diferença só aparece quando a conta dá exata.
4. **Nullifier repetido sinaliza, não recusa.** Dentro de um mesmo pedido, a mesma pessoa sempre gera o mesmo nullifier. Ver de novo quer dizer "este comprovante já foi apresentado para este pedido", o que também acontece quando quem verifica reabre o link. Um nullifier só é registrado quando o comprovante é confirmado. **Atualização de 01/12 (seção 4.6.1, pedido de comprovação por WhatsApp e e-mail):** o pedido passou a ter uso único. O primeiro comprovante confirmado fica guardado com o pedido, e o mesmo comprovante continua aceito ao ser aberto de novo (com o aviso de repetição). Outro comprovante, com outro nullifier, para o mesmo pedido é recusado (`PEDIDO_JA_USADO`). E o pedido vale 24 horas (`PEDIDO_VENCIDO`).
5. **O investidor confere o pedido antes de gerar** (`conferirPedido`). Sem isso, um pedido poderia mostrar "R$ 60 mil" e carregar um mínimo maior, e o comprovante revelaria mais do que a pessoa aceitou. Ele também confere a foto contra a raiz publicada (`conferirFoto`).
6. **Leituras da rede atrás da interface `Fontes`** (`raizPublicada`, `valor` por versão, `versaoAtual`): devolver `null` quer dizer "não existe"; lançar erro quer dizer "a consulta falhou". Zero e erro são respostas diferentes. As funções de consulta dos contratos (ADR 0023) encaixam nessa interface.
7. **Dados de desenvolvimento** em `web/public/dev/`, gerados por `scripts/dev-foto.ts`, sempre iguais a cada rodada e marcados como fictícios: 15 cadeados, 11 com pelo menos R$ 60 mil e 6 com mais de R$ 1 milhão. Valem só até os contratos terem endereço. A demo final não lê dali.

## Consequências
- A resposta precisa ter o mesmo `snapshotId` do pedido.
- A árvore usada por `foto.ts` é uma função interna e temporária. Quando a `arvore.ts` do Gabriel entrar na main, o miolo passa a chamar a dele. O teste de integração com prova real acusa qualquer diferença.
- Link de resposta com quase 20 mil caracteres: falta o teste no WhatsApp proposto pelo Murilo (seção 5.2). A reserva é "copiar o comprovante" e colar em `/verificar`.

## Evidência (30/11)
128 de 128 testes no `nucleo/`, 12 deles com prova real. O código foi quebrado de propósito em 6 pontos e a suíte acusou os 6.
