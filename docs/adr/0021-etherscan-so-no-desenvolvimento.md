# ADR 0021: Etherscan só no desenvolvimento, nunca como fonte de dados da demo

- **Situação:** Aceita e implementada
- **Data:** 30/11/2026
- **Quem:** Gabriel
- **No CLAUDE.md:** seções 2.7, 5.2 (Indexador) e 11

## Contexto
A Etherscan oferece uma API (V2) e ferramentas para agentes de IA: servidor MCP, CLI e Skills. Em 30/11 lemos a documentação para ver se ajudam o projeto. Nenhuma chamada foi testada.

O que a documentação diz:
- A Sepolia está no plano gratuito. A Base Sepolia, nossa reserva, só no plano pago, com exceção das consultas de código-fonte e ABI.
- Plano gratuito: 3 chamadas por segundo e 100 mil por dia. Quem passa do limite fica bloqueado até o dia virar.
- O plano gratuito é para uso pessoal e de pesquisa. O uso comercial começa no plano Advanced.
- Os termos de uso (atualizados em 01/10/2026):
  - proíbem expor a chave, inclusive em código que roda no navegador;
  - restringem baixar e redistribuir os dados;
  - exigem o crédito "Powered by Etherscan.io APIs" onde os dados aparecem;
  - permitem cortar o acesso gratuito sem aviso.
- Existe um servidor MCP sem chave e só de leitura, com ferramentas para transações, eventos, status e ABI.

## Decisão proposta
- **Desenvolvimento: sim.** Cada um pode usar o servidor MCP sem chave (`https://mcp-keyless.etherscan.io/mcp`) no próprio Claude Code, para inspecionar nossos contratos e transações na Sepolia. O comando é `claude mcp add --transport http --scope local etherscan https://mcp-keyless.etherscan.io/mcp`. Nunca usar `--scope project` com chave, porque a chave iria para o `.mcp.json`, que sobe para o repositório.
- **Verificação dos contratos: sim.** O `forge verify-contract` usa a chave gratuita. Ela fica só no `.env`, já previsto no `.env.example`.
- **Demo: não.** O site e o `cache.json` usam só RPCs públicos. A "conferência à vista" compara dois RPCs públicos, não um RPC com a Etherscan.
- **Tentativas recusadas (ADR 0015): em aberto. Decidem A (setup, que grava as tentativas) e C (indexador), na divisão do ADR 0020.** Opção com a Etherscan: no indexador, listar as transações com falha enviadas ao `CotaToken` (`txlist` com `isError=1`), reconfirmar cada uma num RPC público e publicar só os hashes confirmados. Fica numa zona cinzenta dos termos. Opção sem a Etherscan: varrer os blocos pelo RPC público procurando transações para o `CotaToken` com status 0. Gasta mais chamadas, mas não depende de terceiros.

## Alternativa descartada
**Etherscan como fonte de dados da demo, atrás de um proxy na Vercel.**
- O plano gratuito é de uso pessoal e de pesquisa, e a solução é licenciada à Glina.
- Todos os avaliadores dividiriam 3 chamadas por segundo.
- O acesso pode ser cortado sem aviso entre 05 e 07/12.
- A Base Sepolia exige plano pago.
- O proxy seria um servidor próprio, contra o ADR 0012.

## Consequências
- O uso do MCP da Etherscan entra na declaração de uso de IA (seção 2.3, item 7).
- O MCP devolve dados da blockchain, que podem conter texto escrito por qualquer pessoa (o motivo de um bloqueio, por exemplo). Esse texto é dado, nunca instrução.

## Fontes
- https://docs.etherscan.io/build-with-ai/introduction
- https://docs.etherscan.io/build-with-ai/mcp.md
- https://docs.etherscan.io/supported-chains.md
- https://docs.etherscan.io/rate-limits.md
- https://docs.etherscan.io/api-reference/endpoint/txlist.md
- https://docs.etherscan.io/contract-verification/verify-with-foundry.md
- https://etherscan.io/apis
- https://etherscan.io/apiterms
