# ADR 0026: RPCs públicos da Sepolia: o que medimos e como ler com segurança

- **Situação:** Proposta. As medições são fatos de 30/11; as regras de leitura dependem do ok de C (indexador) e de B (telas).
- **Data:** 30/11/2026
- **Quem:** Gabriel (A)
- **No CLAUDE.md:** seções 3.2, 5.2 (Indexador e Site), 11 e 11.1

## Contexto
A demo lê os contratos direto do navegador, por RPCs públicos, e precisa funcionar sozinha de 05 a 07/12. Em 30/11, por volta das 22h, medimos os RPCs só com chamadas de leitura, sem chave e sem transação. Nenhum teste foi feito num navegador de verdade.

## O que medimos

| RPC | Funciona | Maior faixa do `eth_getLogs` | `finalized` e `safe` | Aceita o navegador (CORS) | Limite de uso |
| --- | --- | --- | --- | --- | --- |
| `ethereum-sepolia-rpc.publicnode.com` | Sim, 0,2 a 0,6 s | Teto de 50 mil blocos; exige o endereço do contrato. Com histórico antigo, falha às vezes (ver abaixo) | Sim | Sim | 40 chamadas seguidas sem recusa |
| `sepolia.drpc.org` | **Não** | — | — | — | Responde "chain is not available on free plan" |
| `11155111.rpc.thirdweb.com` | Sim | 1.000 blocos | Sim | Sim | Recusa depois de umas 4 buscas de eventos seguidas. Guarda o estado antigo |
| `eth-sepolia.api.onfinality.io/public` | Sim, lento (1,5 a 9 s) | 10 mil em contrato movimentado; 50 mil em contrato quieto | Sim | Sim | Rígido: recusou 19 de 20 chamadas em rajada |
| `1rpc.io/sepolia` | Instável | 50 blocos | Sim | Sim | Falhas intermitentes |
| `sepolia.base.org` (Base Sepolia) | Sim | **200 blocos** | Sim | Sim | 20 de 20 |

Outros fatos:
- **A Sepolia está saudável:** um bloco a cada 12,5 s, em média. A fonte mais nova que achamos (eth-clients/hoodi, PR 30, aceita em 13/10/2026) diz que ela segue com suporte durante 2026. Não vemos risco de parar até 07/12.
- **Histórico podado no publicnode.** Nem toda máquina dele guarda o histórico inteiro. Buscas de eventos com mais de uns 10 mil blocos de idade (cerca de 35 horas) às vezes falham com o erro `4444 pruned history unavailable`, e às vezes passam ao repetir. Quando respondeu, a contagem bateu com a de outro RPC; não vimos resposta vazia silenciosa.
- **Finalidade na Sepolia:** `safe` fica cerca de 54 blocos atrás da ponta (11 min) e `finalized`, cerca de 85 blocos (17 min).
- **Transação revertida:** o recibo traz `status 0x0` e nenhum evento. O motivo não vem no recibo; para obtê-lo é preciso repetir a chamada num RPC que ainda guarde o estado daquele bloco.
- **Base Sepolia:** hoje sai um bloco a cada 0,2 s, e não a cada 2 s, como diz a seção 11.1. Com faixas de 200 blocos, seis dias de histórico seriam cerca de 13 mil chamadas.
- **Página isolada (COEP `require-corp`):** pelos cabeçalhos, a chamada do navegador ao RPC passa, porque é um pedido CORS aprovado. Nunca usar `credentials: 'include'`, porque o publicnode responde com `*` e o navegador bloquearia.

### Gás na Sepolia, medido em 01/12 (só `eth_estimateGas`, nada enviado)
A atualização ativada em 06/10/2026 (Glamsterdam; `eth_config` mostra a ativação no timestamp 1791294816) encareceu muito tudo o que cria estado novo:

| Operação | Gás na Sepolia hoje | Antes, pelo Anvil padrão |
| --- | --- | --- |
| Mandar ETH para uma carteira nova | 207.391 | 21.000 |
| Mandar ETH para um endereço que já existe | 19.653 | 21.000 |
| Publicar o `CotaToken` | 7.178.566 | cerca de 1 milhão |
| Publicar o `Cadeados` | 4.854.543 | cerca de 0,8 milhão |
| Publicar o `ValorCota` | 7.390.579 | cerca de 1 milhão |

- A taxa base estava em 8 wei, então o custo em ETH continua irrisório. O problema são os **limites fixos de gás**: o `registrar` passou de uns 150 mil para uns 238 mil (medido num Anvil com `--hardfork amsterdam`).
- **Regra para todo script que envia transação na Sepolia:** estimar o gás de cada chamada e aplicar uma margem, nunca usar limite fixo herdado do Anvil padrão. Testar também com `anvil --hardfork amsterdam`.

## O que isso muda

1. **O `cache.json` deixa de ser reserva e vira a fonte principal do histórico.** Durante a avaliação, os eventos de 01 a 03/12 terão de 2 a 6 dias, bem dentro da faixa em que o publicnode falha. Proposta: a página monta a linha do tempo a partir do cache e busca ao vivo só os blocos **depois** do `blocoFinal` do cache. O selo "ao vivo" ou "cópia de dd/mm hh:mm" continua.
2. **Saldo, raiz e valor por consulta (`eth_call`) não sofrem com a poda,** porque leem o estado atual. Isso confirma a decisão do ADR 0023 de oferecer `raizDe`, `valorDe` e `versaoAtual`.
3. **Erro nunca vira zero.** O erro 4444 e o estouro de limite precisam aparecer como "não foi possível consultar", com nova tentativa e troca de RPC. É a regra "zero e erro são respostas diferentes" da seção 3.2.
4. **Trocar a reserva.** O dRPC não atende mais a Sepolia no plano gratuito. Proposta: principal `publicnode`; reserva `thirdweb`, que guarda o estado antigo; para eventos antigos no indexador, `onfinality`, com poucas chamadas.
5. **Indexador (C):** faixas de 2.000 blocos, cortando pela metade quando der erro; 1.000 se usar o thirdweb.
6. **Confirmação (C):** gravar só eventos com bloco até o `finalized` (`eth_getBlockByNumber("finalized")`). Acima disso, a tela mostra "aguardando confirmação". Se o RPC não aceitar a etiqueta, usar margem fixa de 96 blocos.
7. **Tentativas recusadas (A):** o setup grava, junto do hash, o motivo já decodificado no momento do envio, porque dias depois o RPC pode não ter mais o estado para repetir a chamada.
8. **A Base Sepolia fica muito pior como reserva** do que a seção 11.1 supõe: ler eventos no navegador nela só funciona com cache. A reserva continua existindo, mas trocar de rede custaria mais.

## O que não foi testado
- A chamada num navegador de verdade com a página isolada, inclusive no Safari.
- A estabilidade ao longo de vários dias e os limites aplicados aos endereços da Vercel.
- Os nossos contratos, que ainda não foram publicados.

## Fontes
- https://blog.ethereum.org/2025/03/18/hoodi-holesky
- https://github.com/eth-clients/hoodi/pull/30
- https://github.com/eth-clients/sepolia
- https://blog.ethereum.org/2026/09/17/glamsterdam-testnet-announcement
