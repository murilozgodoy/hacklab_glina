# Revisão adversarial do circuito, 01/12/2026

Sessão nova do Claude, a pedido do Nader (B), para cumprir a regra da seção 7.2: tentar quebrar o circuito
antes da demo, sem confiar nos comentários do código nem na seção 13.

**Lido:** `circuits/src/*.nr`; `nucleo/src/comprovante.ts`, `pedido.ts`, `conferencia.ts`, `foto.ts`,
`arvore.ts`, `poseidon.ts`, `conversao.ts`, `constantes.ts`; ADRs 0004, 0022 e 0025; o código do
`@aztec-foundation/bb.js` 6.0.0 instalado (`dest/browser/barretenberg/backend.js`).

**Resultado:** nenhum defeito que permita comprovar o que não é verdade. Duas lacunas de teste, as duas
fechadas com teste novo. O circuito não mudou (`main.nr` igual; só `testes.nr` ganhou um teste).

## Achados

| # | Achado | Gravidade | Situação |
| --- | --- | --- | --- |
| 1 | O vetor cruzado só comparava `src/arvore.ts` com o Noir numa árvore de 3 folhas, na posição 2. Um `caminho()` que ignorasse o bit 7 do índice passava em `vetores.test.ts`. As provas reais de `comprovante.test.ts` nas posições 85, 170 e 255 usam uma árvore escrita no próprio teste, não a de `src/arvore.ts`. | Média (o site montaria caminhos errados para posições 128 a 255, e o comprovante dessas pessoas falharia; nunca aceitaria um falso) | **Corrigido.** `nucleo/test/arvore-cheia.test.ts` (4 testes) confere `folha`, `caminho` e `raizPeloCaminho` de produção contra a raiz e o caminho da posição 213 calculados pelo Noir (`ARVORE_CHEIA_RAIZ` e `ARVORE_CHEIA_CAMINHO_213` em `testes.nr`, lidos do arquivo pelo teste TS). Estragado de propósito (bit 7 ignorado): `vetores.test.ts` passou, o teste novo falhou 2 de 4. |
| 2 | A privacidade depende de a prova ser gerada **com conhecimento zero**. No bb.js 6.0.0 isso é o padrão (`disableZk: false` sem opção). Mas nenhum teste percebia se ele fosse desligado: com uma opção `{ keccak: true }` ou `verifierTarget: "...-no-zk"`, a prova continua válida e passa em todos os testes antigos, só que deixa de esconder o testemunho. | Média (perda silenciosa de privacidade numa troca de opção ou de versão) | **Teste novo.** `nucleo/test/comprovante-zk.test.ts` confere que a **prova é aleatorizada**: duas provas do mesmo testemunho saem diferentes, e as duas valem. A aleatorização é o sinal de que o bb.js está mascarando o testemunho. O teste não prova o conhecimento zero; ele percebe quando a opção é desligada. O controle mostra que, sem conhecimento zero, as duas provas saem idênticas. Estragado de propósito (`verifierTarget: "noir-recursive-no-zk"` no motor): o teste falhou. |
| 3 | O circuito aceita `minimo = 0` (qualquer cadeado da foto comprova "≥ 0"). | Baixa | **Não corrigido, de propósito.** O circuito fica genérico; quem impede é o TypeScript: `valorBRL6 > 0` e o arredondamento para cima dão mínimo ≥ 1, e o `/verificar` recalcula o mínimo e recusa outro (`MINIMO_DO_PEDIDO_DIFERENTE`, já testado). Pôr `minimo > 0` no circuito mudaria o compilado e os vetores perto da entrega, para defender algo que já é defendido. |
| 4 | Folha e nó interno usam o mesmo `Poseidon2` de 2 entradas, sem constante de domínio. | Informativa | **Não corrigido.** Não é explorável aqui: a profundidade é fixa (8), então uma folha nunca pode ser lida como nó de outro nível; e a folha exige conhecer o segredo de uma impressão registrada. Mudar isso trocaria todas as raízes. Registrar se a árvore algum dia tiver profundidade variável. |
| 5 | Um verificador mal-intencionado pode mandar vários pedidos com valores crescentes para descobrir o saldo por tentativa. | Informativa (limitação) | **Não corrigido.** Cada pedido mostra o valor em reais e o investidor confere antes de gerar (`conferirPedido`). Vale declarar junto das limitações da seção 11: "cada comprovante revela que o saldo passa daquele valor; vários pedidos revelam mais". |

## O que foi atacado e resistiu

- **Índice.** É `u8` na entrada do circuito, e o Noir restringe o tipo: não há bits acima do 8º. Cada um dos 8 bits escolhe o lado num nível; trocar só o bit 7 já é recusado (`indice_com_o_bit_mais_alto_trocado_e_recusado`, e o teste TS novo).
- **Saldo e mínimo.** Os dois são `u64`, comparados como inteiro. `saldo as Field` não dá a volta. Mínimo público fora de `u64` não tem prova possível (a restrição de tipo vale para entrada pública). Limites 2^32, 2^63 e 2^64 − 1 testados no Noir e com prova real.
- **"Mais de" = piso + 1.** `converterBRLparaCotas` com `estrito` e o teste de conta exata em `conversao.test.ts`.
- **Nullifier.** `Poseidon2(2, segredo, desafio)`, com o `desafio` público. Uma prova feita para outro pedido, outro mínimo ou outra raiz não verifica (mudar qualquer entrada pública invalida a prova; testado com prova real). O `desafio` amarra motivo, valor, foto e versão do preço.
- **Entradas públicas no `/verificar`.** `conferirResposta` verifica a prova com os públicos da resposta e, além disso, exige raiz = a lida do contrato para o `snapshotId` do pedido, desafio = o do pedido (recalculado dos campos) e mínimo = o recalculado com o preço da `versaoValor`. Não confia no que vem dentro do comprovante. A chave de verificação sai do circuito compilado local, não da resposta.
- **Separação de domínio.** Impressão `H2(1, s)`, nullifier `H3(2, s, d)`, desafio `H5(...)`: o Poseidon2 do bb.js e o do `noir-lang/poseidon` põem o tamanho da mensagem no vetor inicial, então hashes de tamanhos diferentes não colidem; e 1 ≠ 2.
- **Posição vazia.** Folha zero exigiria `Poseidon2(Poseidon2(1, s), saldo) = 0`. Testado (`posicao_vazia_nao_abre_com_segredo_zero_e_saldo_zero`).
- **Conhecimento zero.** Conferido no código do bb.js 6.0.0 (é o padrão). O teste do achado 2 confere que a prova é aleatorizada, o que deixa de acontecer se alguém desligar a opção.

## Números

- Circuito: 40 de 40 no `nargo test` (eram 39; +1 da árvore cheia).
- Núcleo: os dois arquivos novos, 6 de 6. Suíte inteira em 01/12, com as tarefas 2 e 3 da mesma sessão e o "comprovante incompleto": 634 de 634.
- Recompilado para conferir: `bytecode` e ABI iguais aos de `circuits/compilado/` (só `hash`, `debug_symbols` e `file_map` mudam, porque o compilado guarda o texto de `testes.nr`). O compilado versionado não foi trocado.
