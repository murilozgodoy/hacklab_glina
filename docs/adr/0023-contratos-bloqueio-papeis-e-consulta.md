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
4. **Nenhuma movimentação de valor zero é aceita:** emissão, resgate, `transfer` e `transferFrom` de zero revertem com `QuantidadeZero()`. A regra fica num ponto só, o `_update`. **É um desvio consciente do padrão ERC-20**, que manda tratar a transferência de zero como normal (ver "Por que recusar o zero", abaixo).
5. **Bloquear o que já está bloqueado é recusado**, e desbloquear o que não está também. Assim a linha do tempo nunca mostra "bloqueada" duas vezes seguidas.
6. **Motivo de bloqueio e referência de pagamento podem vir vazios.** São os casos "metadado ausente" e "emissão sem referência" da página.
7. Leitura pública do estado: `bloqueada(address) → bool`.
8. **Na mesma transação, o `Transfer` vem antes do evento próprio** (`Emissao` ou `Resgate`).
9. **Compilador fixado** (`solc_version` no `foundry.toml`), para a verificação no Etherscan ser reproduzível.

### Eventos de papéis
O site usa os eventos do OpenZeppelin para mostrar "quem pode mexer nas cotas": `RoleGranted`, `RoleRevoked` e `RoleAdminChanged`. Eles passam a constar da seção 6.1.

### Leitura on-chain: eventos e funções de consulta
- Os eventos da seção 6.1 continuam e servem ao histórico, ao indexador e à auditoria.
- Entram as funções de consulta abaixo (a lista completa e atual está na seção 6.1; depois vieram `motivoDe` e o `ultimoSnapshot` do `ValorCota`), para o navegador ler com uma chamada simples (`eth_call`), sem varrer blocos no RPC público:
  - `Cadeados.raizDe(uint64 snapshotId) → (bytes32 raiz, uint64 bloco, uint32 nFolhas)`. Raiz zero quer dizer foto não publicada.
  - `Cadeados.ultimoSnapshot() → uint64`. Zero quer dizer nenhuma foto. Para isso ficar bem definido, as fotos são sequenciais a partir de 1: o `publicarRaiz` só aceita `snapshotId == ultimoSnapshot() + 1`, sem buracos e sem fora de ordem.
  - `ValorCota.versaoAtual(uint64 snapshotId) → uint32`. Zero quer dizer nada publicado.
  - `ValorCota.valorDe(uint64 snapshotId, uint32 versao) → (string dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6)`. Devolve zeros se a versão não existe; nunca reverte.

### `ValorCota`: regras da publicação e da correção (aprovadas em 30/11)
- **Toda correção exige um motivo.** O enunciado pede "correção auditável".
- **Correção igual à versão atual é recusada.** Senão a página avisaria de uma correção que não mudou nada. Voltar aos valores de uma versão antiga é permitido e vira versão nova.
- **A data tem exatamente 10 caracteres, no formato `AAAA-MM-DD`, e precisa existir no calendário.** Navegadores tratam datas como "30 de fevereiro" de jeitos diferentes. A correção mantém a data original.
- **As fotos são sequenciais a partir de 1, como no `Cadeados`.** O `publicar` só aceita `ultimoSnapshot() + 1`; zero e buracos são recusados com `SnapshotForaDeOrdem`. Motivo: a publicação acontece uma vez só e a data não muda depois. Sem a sequência, digitar 20 no lugar de 2 gravaria para sempre a data e o preço da foto 20, e o único conserto seria publicar o contrato de novo.
- **O motivo de cada correção fica guardado e é lido por `motivoDe(snapshotId, versao)`.** Antes ele só existia no evento, e ler evento antigo pelo RPC público falha às vezes (ADR 0026). A revisão independente e o Nader apontaram a mesma lacuna.
- **A `dataISO` é o dia em Brasília do bloco da foto.** Depois das 21h de Brasília, a data em UTC já é o dia seguinte; a Maria lê "foto de 02/12" no fuso dela. O script de setup tira o número da foto do `ultimoSnapshot()` e a data da própria foto.
- **A data continua imutável.** Corrigi-la exigiria mudar o evento `ValorCorrigido`, que o indexador já lê.
- **Sem teto para preço e câmbio.** Um teto não pegaria um erro realista de digitação, como uma casa decimal a mais. O limite que importa, o mínimo caber em `u64`, é checado na conversão do `nucleo/`, com teste.
- Preço e câmbio zero são recusados. Assim, zero na consulta só quer dizer "não existe".
- Só o `ADMIN` publica e corrige. O contrato não põe teto nos valores; quem guarda o limite de `u64` do mínimo é a conversão, no `nucleo/`.

### `Cadeados`: regras da publicação da raiz (aprovadas em 30/11)
- **Raiz maior ou igual ao módulo do BN254 é recusada.** O circuito nunca chegaria nela, e como não dá para sobrescrever, aquele número de foto ficaria perdido.
- **O número de folhas vai de 1 a 256.** Zero é recusado.
- **O bloco de cada foto é maior ou igual ao da foto anterior.** É uma proteção barata contra erro de quem publica e não impede duas fotos no mesmo bloco.
- Consultas extras, públicas como todo o cadastro: `impressaoDe(address)` e `impressaoUsada(bytes32)`.

### Limites conhecidos do `Cadeados` (revisão independente de 30/11)
- **Cópia de transação pendente.** Quem copia o `registrar(X)` de alguém e o envia antes fica com X. Não comprova nada, porque não conhece o segredo, mas a carteira certa precisa de outro segredo. Fechar isso exigiria calcular o Poseidon dentro do contrato ou um registro em duas etapas; nenhum dos dois cabe nesta versão. Fica declarado, e o setup tenta de novo com outro segredo.
- **Segredo publicado antes do registro.** Quem conhece um segredo registra a impressão dele. Por isso o site só recebe os segredos de demonstração depois dos registros confirmados.
- **Foto publicada é para sempre.** Não há correção de raiz; a foto seguinte substitui a errada. O contrato também não sabe se um bloco é definitivo; quem garante isso é o snapshot, usando um bloco finalizado.
- **Registros sem limite.** Qualquer carteira registra, e a árvore tem 256 posições. A defesa fica no snapshot: só carteiras com saldo maior que zero.

### `Cadeados`: validação da impressão
- `registrar` e `trocarCadeado` recusam a impressão zero, a impressão já usada por qualquer carteira (inclusive uma impressão antiga já trocada) e a impressão maior ou igual ao módulo do BN254.
- Cada carteira tem um cadeado. Para mudar, usa `trocarCadeado`.

### Por que recusar o zero
A pergunta que guiou a decisão: **o que um desconhecido consegue escrever nos nossos contratos públicos entre 05 e 07/12, enquanto a banca avalia?**

- **No `CotaToken`:** quem não tem cotas não consegue mover cotas. Mas o ERC-20 padrão aceita movimentar zero sem saldo e sem autorização. Com isso, qualquer pessoa gravaria `Transfer(maria, X, 0)` com `transferFrom`, ou `Transfer(estranho, maria, 0)` com `transfer`. A página mostraria "Você enviou 0 cotas" com o selo ✅, e o explorador mostraria a mesma coisa no link "ver registro original". É o golpe conhecido como envenenamento de endereço.
- **Zero é o único caminho aberto a estranhos.** As cotas só nascem pelo `EMISSOR`, e as chaves das carteiras de exemplo ficam fora do repositório. Ninguém de fora tem saldo para mandar nem uma fração.
- **Filtrar só no indexador não basta.** O registro falso continuaria no explorador, que é a "evidência a um clique" do enunciado. O indexador também ignora `Transfer` de valor zero, como segunda barreira.
- **Custo do desvio:** contratos de terceiros que mandam transferências de zero deixariam de funcionar com esta cota. Para uma cota de fundo com carteiras controladas, em rede de teste, isso não tira nada. Fica declarado no README.

### Os outros caminhos de escrita abertos
- **`ValorCota`:** só o `ADMIN` escreve.
- **`Cadeados.registrar`:** qualquer carteira pode registrar um cadeado, e a árvore só tem 256 posições. Com 257 carteiras novas, um desconhecido travaria todas as fotos seguintes. **Proposta para o snapshot (C decide):** só entram na foto as carteiras com cadeado **e saldo maior que zero**. Um desconhecido não consegue cotas, então não ocupa posição. Uma folha de saldo zero não comprova nada mesmo. A regra é pública, e o `auditar-raiz` aplica a mesma.

## Alternativas descartadas
- **Recusar só o `transferFrom` de zero sem autorização:** não fecha o `transfer(maria, 0)` vindo de um estranho, que suja o lado "você recebeu".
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
