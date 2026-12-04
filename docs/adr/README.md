# Registro de decisões (ADR)

Cada arquivo registra uma decisão: o contexto, o que foi decidido, o que foi descartado e as consequências. Como usar: ADR 0001.

**Regra:** mudou uma decisão, atualize o ADR, a seção 12 do `CLAUDE.md` e esta tabela no mesmo commit.

## Decisões

| # | Decisão | Situação |
| --- | --- | --- |
| [0001](0001-registrar-decisoes-em-adr.md) | Registrar decisões em ADRs | Aceita |
| [0002](0002-desafio-d5-extrato-e-o-produto.md) | Desafio D-5; o extrato é o produto, o comprovante é a continuação | Aceita |
| [0003](0003-casos-de-uso-aluguel-e-financiamento.md) | Aluguel e financiamento como casos principais; patrimônio, não renda | Aceita |
| [0004](0004-cadeado-pedido-e-nullifier.md) | Cadeado, código de pedido e nullifier; carta da gestora como plano B | Aceita |
| [0005](0005-tela-sem-jargao.md) | Tela principal sem jargão técnico | Aceita |
| [0006](0006-valor-em-reais-valorcota.md) | Valor em reais pelo `ValorCota`, arredondando para cima | Aceita |
| [0007](0007-tres-idiomas.md) | pt, en e es, com o português primeiro | Aceita |
| [0008](0008-rede-sepolia.md) | Sepolia, com Base Sepolia de reserva | Aceita |
| [0009](0009-nucleo-unico-typescript.md) | Núcleo único em TypeScript, sem Python | Aceita e implementada |
| [0010](0010-arvore-escrita-a-mao.md) | Árvore escrita à mão e teste de vetor cruzado | Aceita e implementada |
| [0011](0011-coop-coep-carregamento-completo.md) | COOP/COEP só em `/provar` e `/verificar` | Aceita e implementada |
| [0012](0012-sem-servidor-proprio.md) | Sem servidor próprio; comprovante no fragmento da URL | Aceita e implementada |
| [0013](0013-foto-raiz-e-cadeados.md) | Raiz recalculada no navegador; cadeados por script | Aceita e implementada |
| [0014](0014-selos-da-linha-do-tempo.md) | Selos ✅ 🟡 ⚠️; amarelo para tudo o que a gestora publica | Aceita, com a regra do amarelo implementada |
| [0015](0015-leitura-de-eventos.md) | Só eventos confirmados; tentativas recusadas vindas do setup | Aceita e implementada |
| [0016](0016-sem-ia-em-tempo-de-execucao.md) | Sem IA gerando texto na demo | Aceita e implementada |
| [0017](0017-estrutura-do-monorepo.md) | Estrutura do monorepo e versões fixadas | Aceita |
| [0018](0018-dependencias-com-licenca-nao-permissiva.md) | `sharp`/libvips (LGPL) e `lightningcss` (MPL) fora da instalação | Aplicada em 01/12 |
| [0019](0019-reforcos-propostos.md) | Reforços da seção 4.8 | Três feitos; certidão da cota não feita |
| [0020](0020-divisao-igual-dos-papeis.md) | Divisão igual dos papéis: A = Gabriel, B = Nader, C = Murilo | Aceita |
| [0021](0021-etherscan-so-no-desenvolvimento.md) | Etherscan só no desenvolvimento (MCP sem chave e verificação), nunca na demo | Aceita e implementada |
| [0022](0022-poseidon2-e-constantes-de-dominio.md) | Poseidon2 do `noir-lang/poseidon` v0.4.0 e do `bb.js` 6.0.0; `DOM_IMPRESSAO = 1`, `DOM_NULLIFIER = 2`, conferidos por teste | Aceita |
| [0023](0023-contratos-bloqueio-papeis-e-consulta.md) | Contratos: bloqueio nos dois sentidos, papéis, leitura por consulta (`raizDe`, `versaoAtual`, `valorDe`) e validação da impressão | Aceita |
| [0024](0024-crs-servido-pelo-site.md) | Parâmetros de criptografia (CRS) servidos pelo próprio site, mantidos no repositório e declarados | Aceita |
| [0025](0025-pedido-resposta-e-conferencia.md) | Formato do link do pedido e da resposta, "mais de" = piso + 1, nullifier repetido sinaliza, investidor confere o pedido | Aceita; item 4 atualizado em 01/12 com o uso único do pedido (seção 4.6.1) |
| [0026](0026-rpcs-publicos-da-sepolia.md) | RPCs públicos da Sepolia medidos: cache como fonte do histórico, leitura até o bloco `finalized`, reserva trocada | Aceita e implementada |
| [0027](0027-conector-para-assistentes.md) | Conector para assistentes de IA (MCP), opcional e só de leitura; o site segue sem IA e o comprovante não passa por ele | Aplicada |
| [0028](0028-gestora-aprova-cadeados.md) | A gestora aprova os cadeados; cadeado revogado não volta (contrato à parte, sem republicar) | Aceita, na Sepolia desde 03/12 |

## Ainda sem decisão (sem ADR)

- Nome do projeto e do time (não usar "Cota Clara")
- Carteira bloqueada entra na foto?
- Na tela: "carteira" ou "conta"?
- Glossário em inglês e espanhol

Quando uma dessas for decidida, ela ganha o próximo número.
