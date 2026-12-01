# ADR 0023: Contratos: regras do bloqueio, papéis e leitura por consulta

- **Situação:** Aceita
- **Data:** 30/11/2026
- **Quem:** Gabriel (A). A leitura por consulta foi pedida pelo Nader (B), e a validação dos cadeados veio da revisão independente do vetor cruzado.
- **No CLAUDE.md:** seções 5.2 (Contratos), 6.1, 8 e 12

## Contexto
O `CotaToken` ficou pronto na branch `contratos/cota-token`: 34 de 34 testes e o ciclo inteiro conferido no Anvil. A especificação não dizia o que fazer em vários casos. Além disso:
- o Nader precisa ler on-chain, em `/provar` e `/verificar`, a raiz de cada foto e o preço e o câmbio de cada versão;
- a revisão do vetor cruzado mostrou que uma impressão inválida ou repetida faz o `montarArvore` recusar a foto inteira, e aí ninguém consegue comprovar.

## Decisão

### `CotaToken`
1. **O bloqueio vale nos dois sentidos.** A carteira bloqueada não envia nem recebe, não resgata, não recebe emissão e não move cotas de terceiros com `transferFrom`. O erro é `CarteiraBloqueada(address carteira)`, seletor `0xb68e07ad`.
2. **`approve` continua permitido**, porque não move cotas.
3. **Papéis:**
   - `ADMIN` é o `DEFAULT_ADMIN_ROLE` do OpenZeppelin (`0x00`) e administra `EMISSOR` e `COMPLIANCE`;
   - `EMISSOR = keccak256("EMISSOR")` e `COMPLIANCE = keccak256("COMPLIANCE")`;
   - o construtor recusa o endereço zero.
4. **Emitir ou resgatar zero é recusado.** A transferência de zero fica como no ERC-20 padrão.
5. **Bloquear o que já está bloqueado é recusado**, e desbloquear o que não está também. Assim a linha do tempo nunca mostra "bloqueada" duas vezes seguidas.
6. **Motivo de bloqueio e referência de pagamento podem vir vazios.** São os casos "metadado ausente" e "emissão sem referência" da página.
7. Leitura pública do estado: `bloqueada(address) → bool`.
8. **Na mesma transação, o `Transfer` vem antes do evento próprio** (`Emissao` ou `Resgate`).
9. **Compilador fixado** (`solc_version` no `foundry.toml`), para a verificação no Etherscan ser reproduzível.

### Eventos de papéis
O site usa os eventos do OpenZeppelin para mostrar "quem pode mexer nas cotas": `RoleGranted`, `RoleRevoked` e `RoleAdminChanged`. Eles passam a constar da seção 6.1.

### Leitura on-chain: eventos e funções de consulta
- Os eventos da seção 6.1 continuam e servem ao histórico, ao indexador e à auditoria.
- Entram quatro funções de consulta, para o navegador ler com uma chamada simples (`eth_call`), sem varrer blocos no RPC público:
  - `Cadeados.raizDe(uint64 snapshotId) → (bytes32 raiz, uint64 bloco, uint32 nFolhas)`. Raiz zero quer dizer foto não publicada.
  - `Cadeados.ultimoSnapshot() → uint64`. Zero quer dizer nenhuma foto. Para isso ficar bem definido, as fotos são sequenciais a partir de 1: o `publicarRaiz` só aceita `snapshotId == ultimoSnapshot() + 1`, sem buracos e sem fora de ordem.
  - `ValorCota.versaoAtual(uint64 snapshotId) → uint32`. Zero quer dizer nada publicado.
  - `ValorCota.valorDe(uint64 snapshotId, uint32 versao) → (string dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6)`. Devolve zeros se a versão não existe; nunca reverte.

### `Cadeados`: validação da impressão
- `registrar` e `trocarCadeado` recusam a impressão zero, a impressão já usada por qualquer carteira (inclusive uma impressão antiga já trocada) e a impressão maior ou igual ao módulo do BN254.
- Cada carteira tem um cadeado. Para mudar, usa `trocarCadeado`.

## Alternativas descartadas
- **Só eventos:** o navegador dependeria do `eth_getLogs` no RPC público, que tem limite de faixa e às vezes falha. Seria justamente na hora da avaliação.
- **Só funções de consulta:** perde a trilha auditável que o enunciado pede para o oráculo (valor diário com histórico e correção).
- **Bloqueio só para enviar:** deixa entrar cotas numa carteira que a gestora bloqueou, o que contraria a ideia do bloqueio.
- **Filtrar impressões inválidas só no snapshot:** continua valendo como defesa extra, mas a regra mora no contrato, onde ninguém consegue contornar.

## Consequências
- **B (Nader):** lê a raiz e o valor por `eth_call`, com as quatro funções (`web/lib/fontes.ts`).
- **C (Murilo):** o snapshot lê o `ultimoSnapshot()` e publica o seguinte.
- **C (Murilo):** reconstrói o histórico pelos eventos.
- **A (Gabriel):** o setup ganha mais casos de "tentativa recusada", porque também dá para tentar enviar para uma carteira bloqueada.
- Os testes de `Cadeados` e `ValorCota` cobrem cada regra acima (seção 8, itens 7 e 8).
