# Indexador e foto do dia na Sepolia: passo a passo

**Para quem é.** Para quem vai rodar os comandos na rede de teste: Gabriel, na máquina dele, que é onde está a chave. Dá para seguir de ponta a ponta sem ter lido mais nada.

**O cuidado que manda em tudo.** Uma foto publicada não se corrige. Só a foto seguinte a substitui, e a errada fica no histórico para sempre. Por isso o comando recusa muita coisa. Quando ele recusar, não force: leia a mensagem e procure a linha dela na seção 5.

**De onde veio este roteiro.** Em 01/12 uma sessão independente do Claude tentou quebrar estes comandos numa rede local e achou 11 defeitos, 3 deles capazes de publicar uma foto errada. Os 3 e mais 6 foram corrigidos, com teste (`nucleo/test/comandos.anvil.test.ts`). Depois, o roteiro foi seguido do começo ao fim com o setup do Gabriel (branch `setup/anvil`), numa rede local que se apresentava como rede pública: 2 fotos publicadas, auditoria com 28 de 28 linhas iguais nas duas, preço corrigido lido pelo indexador. Na Sepolia, em 01/12, só o indexador rodou, num ensaio só de leitura com os contratos publicados pelo setup: os números bateram com a conferência do setup (35 de 35 carteiras consistentes; 18 e 9 cadeados nos grupos de R$ 60 mil e de mais de R$ 1 milhão). O snapshot e a auditoria **rodaram na Sepolia em 01/12**, na máquina do Gabriel: foto 1 no bloco 12249980, 28 linhas, auditoria com 28 de 28 linhas iguais. Antes disso, o roteiro inteiro foi ensaiado em 01/12 numa cópia local da Sepolia (um fork do Anvil, com os contratos e os dados de verdade; nada foi enviado à rede): foto 1 com 28 linhas, 18 e 9 cadeados nos grupos, auditoria com 28 de 28 linhas iguais, preço corrigido lido pelo indexador, uma segunda foto, a retomada depois de parar no meio e 5 de 5 comprovantes confirmados com os segredos das carteiras de exemplo. Gás medido: 354.520 na raiz e 579.033 no valor. Os 6 pontos que o ensaio mostrou já estão corrigidos neste texto.

---

## 1. Antes de começar

Conferir, nesta ordem:

1. **O setup terminou** e os três contratos estão publicados. Guarde a última linha de conferência dele, que é assim: `conferência: saldos, bloqueios e cadeados batem com o plano no bloco N; X cadeados com pelo menos R$ 60 mil e Y com mais de R$ 1 milhão`. Os três números (`N`, `X` e `Y`) são comparados com o indexador e com a foto.
2. **Os arquivos do setup foram copiados para o site:** `npm run publicar-dados -w scripts -- --rede 11155111`. É dali que o indexador lê as tentativas recusadas. Sem isso, o cache sai com 0 tentativas.
3. **O `.env` da raiz tem os endereços desta publicação:** `COTA_TOKEN_ADDRESS`, `CADEADOS_ADDRESS`, `VALOR_COTA_ADDRESS` e `BLOCO_INICIAL`.
   - Os quatro valores estão em `scripts/saida/11155111/enderecos.json`, que o setup grava (`contratos` e `blocoInicial`).
   - `BLOCO_INICIAL` é o bloco em que o `CotaToken` foi publicado, tirado do recibo da publicação. Não é "o bloco de agora". Se ele ficar depois da primeira emissão, o indexador recusa.
   - O `.env.example` já traz os quatro valores da publicação de 01/12: basta copiar as linhas.
   - Também precisam estar no `.env`: `CHAIN_ID`, `SEPOLIA_RPC_URL`, `SEPOLIA_RPC_URL_RESERVA` e `EXPLORADOR_URL`, com os valores do `.env.example`. Com `COTA_TOKEN_ADDRESS` preenchido, o indexador exige `CHAIN_ID` e `EXPLORADOR_URL`; o snapshot e a auditoria exigem `CHAIN_ID` e `SEPOLIA_RPC_URL`.
4. **A variável `CONFIRMACOES` não existe** no `.env` nem no terminal: `env | grep CONFIRMACOES` não pode mostrar nada. Ela só serve na rede local.
5. **O `web/public/cache.json` do repositório é só um marcador** (`{"semDados": true, ...}`), para o site conseguir montar. Não apague: o site lê esse arquivo na hora do build. Na primeira rodada, o indexador diz `o cache existente é de outra rede ou de outros contratos; lendo do início`. É o esperado, não é erro.
6. **A carteira que publica tem o papel `ADMIN` nos dois contratos** (`Cadeados` e `ValorCota`) e moeda de teste. O ensaio do passo 3 mostra isso numa linha.
7. **Passaram uns 15 minutos desde a última transação do setup.** O indexador só lê até o bloco final da rede, que na Sepolia fica cerca de 15 minutos atrás. Antes disso, ele grava um cache certo para um bloco do meio do setup, com menos carteiras e sem os cadeados. No ensaio numa rede local, rodar cedo demais deu "20 carteiras" no lugar de 35 e, no snapshot, `FOTO_VAZIA`.

---

## 2. Os comandos, em ordem

Todos rodam na raiz do repositório.

### Passo 1. Os RPCs respondem?

```
npm run conferir-leitura -w scripts
```

Só leitura, sem chave. Tem de mostrar os dois RPCs na rede 11155111 e "as duas fontes CONCORDAM".

O RPC de reserva (thirdweb) limita as chamadas: em 01/12 ele recusou (HTTP 429) depois de umas 36 chamadas em 3,5 segundos e voltou a responder 1,2 segundo depois. O indexador, o snapshot e a auditoria esperam e repetem sozinhos quando isso acontece, então ele serve de reserva, só que mais devagar: o indexador só com ele levou de 37 a 42 segundos, contra 8 no publicnode. Com ele, `TAMANHO_FAIXA=1000` poupa uma chamada, porque ele recusa consulta de mais de 1.000 blocos e o indexador teria de dividir a faixa.

### Passo 2. Indexador

```
CADASTRADAS_ARQUIVO=saida/11155111/cadastradas.json npm run indexador -w scripts
```

A variável aponta para a lista de carteiras da estrutura que o setup gravou (o caminho é a partir da pasta `scripts/`). Sem ela, toda transferência entre duas carteiras da estrutura aparece na tela como "destino sem cadastro". Use a mesma variável em todas as vezes que rodar o indexador.

Grava `web/public/cache.json`. Confira na saída:

- em `blocos A a B`, o `B` é maior ou igual ao bloco `N` da conferência do setup. Se for menor, é cedo demais: espere e rode de novo;
- `0 carteiras com saldo divergente`. Se não for zero, pare (seção 5);
- o número de tentativas recusadas é o do setup (5, no cenário de hoje), e `carteiras cadastradas informadas pelo setup` não é zero.

Se ele disser **"NÃO gravou o cache"**, nada mudou no disco. A mensagem diz o motivo.

**Rode os passos 2, 3 e 4 em seguida, em até uns 10 minutos.** O snapshot relê a rede no bloco do cache, e o publicnode só guarda o estado de blocos recentes. O cache já nasce uns 70 blocos atrás da ponta (o bloco final), e num ensaio de 01/12 o publicnode recusou algumas consultas de uns 150 blocos atrás. Se o passo 3 ou o 4 disser `NÃO publicou nada` com "não foi possível consultar", rode o indexador de novo e, logo em seguida, o snapshot.

### Passo 3. Ensaio da foto

```
PRECO_COTA_USD6=10200000 CAMBIO_BRL_POR_USD6=5000000 npm run snapshot -w scripts
```

Não grava e não publica nada. Os dois números são inteiros com 6 casas: `10200000` é US$ 10,20 e `5000000` é R$ 5,00. São fictícios.

Leia a saída inteira antes de seguir:

| Linha | O que conferir |
| --- | --- |
| `cache conferido com a rede no bloco N` | Tem de aparecer. É a releitura do total de cotas, do saldo, do cadeado e do bloqueio de cada carteira |
| `foto 1, bloco B, data AAAA-MM-DD, K cadeados` | O número da foto é o esperado. `K` é o número de carteiras com cadeado do setup, menos as bloqueadas e as zeradas (no cenário de hoje: 30 cadeados, 28 na foto) |
| `soma dos saldos na foto` e `total de cotas do contrato` | A diferença entre as duas é o saldo de quem ficou fora |
| `ficaram fora` | Os motivos fazem sentido: `SEM_CADEADO`, `SALDO_ZERO`, `BLOQUEADA` |
| `grupo de anonimato para pelo menos R$ 60000` e `para mais de R$ 1000000` | São os números `X` e `Y` da conferência do setup (18 e 9, no cenário de hoje), sem "AVISO: menos de 5". Com o aviso, a demo mostraria privacidade fraca nessa faixa |
| `quem publica: 0x… (ADMIN no Cadeados: sim; no ValorCota: sim; saldo: …)` | Os dois "sim" e saldo maior que zero |

### Passo 4. Publicar

O mesmo comando do ensaio, com `-- --publicar`:

```
PRECO_COTA_USD6=10200000 CAMBIO_BRL_POR_USD6=5000000 npm run snapshot -w scripts -- --publicar
```

Ele grava `web/public/fotos/1.json`, guarda ao lado o cache usado (`1.cache.json`), publica a raiz no `Cadeados` e o valor no `ValorCota`. Tem de terminar com:

```
snapshot: raiz publicada na transação 0x…
snapshot: foto gravada em …
snapshot: valor da foto 1 publicado na transação 0x…
```

Se parar antes disso, vá para a seção 3. **Não rode o indexador.**

### Passo 5. Auditoria

```
npm run auditar-raiz -w scripts -- 1
```

Tem de terminar com `APROVADA`, com "a raiz BATE", "iguais aos do contrato" e "X de X linhas iguais".

### Passo 6. Indexador de novo, 15 minutos depois

```
CADASTRADAS_ARQUIVO=saida/11155111/cadastradas.json npm run indexador -w scripts
```

É para o cache trazer o preço da foto. O valor só entra no cache depois que o bloco dele vira final, por isso a espera. Confira no arquivo que `valores` tem a foto 1.

### Passo 7. Publicar os arquivos

Commit de `web/public/cache.json`, `web/public/fotos/1.json` e `web/public/fotos/1.cache.json`, junto com os arquivos que o `publicar-dados` copiou, e novo deploy do site. O site só mostra dados novos depois do deploy.

---

## 3. Se o `snapshot --publicar` parar no meio

A última linha diz em qual destes cinco casos você está.

| O que apareceu | O que quer dizer | O que fazer |
| --- | --- | --- |
| `NÃO publicou nada.` | Nenhuma transação foi enviada. Se o contrato recusou, a mensagem diz o nome da recusa (`O contrato recusou: …`) | Resolver o motivo da mensagem e rodar de novo |
| `PAROU NO MEIO.` com `nada foi enviado nesta rodada, porque o contrato recusaria a raiz (RaizJaPublicada(N))` | Uma rodada anterior enviou a raiz desta mesma foto, e ela ainda não entrou num bloco | Esperar um minuto e rodar **o mesmo comando** de novo. Não rode o indexador |
| `PAROU NO MEIO.` com `a transação da RAIZ … foi enviada … e ainda não foi confirmada` | A transação pode entrar num bloco a qualquer momento | Esperar um minuto e rodar **o mesmo comando** de novo |
| `PAROU NO MEIO.` com `o envio da transação da RAIZ … falhou, e não dá para saber se ela chegou à rede` (ou `O envio da transação do VALOR falhou`) | O envio deu erro, e a transação pode ter chegado | Esperar um minuto e rodar **o mesmo comando** de novo. Se ela não chegou, o comando publica; se chegou, ele reconhece e só termina o que faltou |
| `PAROU NO MEIO.` com `a RAIZ da foto N ESTÁ PUBLICADA` | A foto está publicada; faltou o valor | Rodar **o mesmo comando** de novo, com o preço e o câmbio |

Nos dois casos de "parou no meio":

- **Não rode o indexador.** A foto é refeita a partir do cache daquele bloco. Se o cache andar, o comando não reconhece mais a foto publicada.
- **Não apague nada** em `web/public/fotos/`.
- Ao rodar de novo, o comando diz `a foto N JÁ ESTÁ PUBLICADA com esta mesma raiz. Retomando só o que faltou` e termina o que faltou. Rodar mais uma vez depois disso não publica nada de novo.
- Se a rodada que publicou a raiz caiu antes de gravar o hash da transação na foto (`txRaiz`), a retomada procura a transação pelo evento `RaizPublicada` e acrescenta o campo (`txRaiz acrescentado à foto N`). Se não achar, avisa e segue sem ele; um `txRaiz` que já está na foto nunca é trocado.
- **Retome logo.** A retomada relê o estado do bloco da foto, e o RPC principal (publicnode) só guarda o estado de blocos recentes. Em 01/12 a resposta variou: ele recusou algumas consultas de uns 150 blocos atrás (30 minutos) e respondeu outras de 256 blocos atrás; de 1.000 blocos atrás, recusou sempre. Se passaram mais de 20 minutos desde o indexador, ou se aparecer "não foi possível consultar", rode o comando com o RPC de reserva (thirdweb), que respondeu até 100.000 blocos atrás: `SEPOLIA_RPC_URL=https://11155111.rpc.thirdweb.com` na frente do comando. Ele demora mais, porque limita as chamadas e o comando espera; a releitura de 35 carteiras levou cerca de 36 segundos em 01/12.

Para ver com os próprios olhos o que está na rede:

```
cast call 0x76e7269f982f2a831fd6edaeab3e512d6bc24a71 "ultimoSnapshot()(uint64)" --rpc-url https://ethereum-sepolia-rpc.publicnode.com
cast call 0x368afce9cc7bfbd7f19acc38fa58b610cc4fd004 "ultimoSnapshot()(uint64)" --rpc-url https://ethereum-sepolia-rpc.publicnode.com
```

Os dois números precisam ficar iguais. (Os endereços são os da publicação de 01/12; numa publicação nova, troque pelos de `scripts/saida/11155111/enderecos.json`. As variáveis do `.env` não valem aqui: só os comandos `npm run` leem esse arquivo.)

---

## 4. A segunda foto e a correção de preço

**Foto seguinte.** Repetir os passos 2 a 7. O número da foto sai sozinho (`ultimoSnapshot() + 1`). O comando recusa uma segunda foto do mesmo bloco da anterior: rode o indexador antes, depois de a rede andar.

**Preço corrigido (a demo terá um).** O snapshot publica o preço; a correção é feita à mão, e exige um motivo:

```
cast send 0x368afce9cc7bfbd7f19acc38fa58b610cc4fd004 "corrigir(uint64,uint256,uint256,string)" 1 10250000 5000000 "preço digitado errado" --rpc-url https://ethereum-sepolia-rpc.publicnode.com --interactive
```

O `--interactive` pede a chave do ADMIN na hora, sem mostrá-la e sem deixá-la no histórico do terminal. Corrija o preço **para cima** (como aqui, de US$ 10,20 para US$ 10,25): assim os grupos de anonimato só crescem. No ensaio de 01/12, a correção gastou 368.211 de gás.

Depois, esperar 15 minutos e rodar o indexador, com o `CADASTRADAS_ARQUIVO` do passo 2: o cache passa a trazer a versão 2, `corrigido: true` e o motivo. Um pedido de comprovante feito antes da correção continua valendo e mostra o aviso "preço corrigido depois".

A **data** de um valor não se corrige. Por isso o valor de uma foto deve ser publicado pelo snapshot, que usa a data do bloco da foto, e não à mão.

**O que já foi feito na Sepolia (01/12):** a foto 1 tem a raiz publicada e o valor com uma correção: versão 1 a US$ 10,02, versão 2 a US$ 10,20, com o motivo "Erro de digitação no preço da cota (dado fictício)". A correção foi feita pela fase `valor` do setup (`--preco-errado 10020000`), depois de publicar só a raiz com `--sem-valor`.

### A foto do dia: o valor diário (02, 03 e 04/12)

O nível difícil do desafio pede "o valor **diário**, com histórico e correção auditável, refletido na linha do tempo". Por isso, uma foto com o valor por dia, até a entrega. A ordem é sempre a mesma, na máquina do Gabriel (a chave do ADMIN fica no `.env` dele):

1. `CADASTRADAS_ARQUIVO=saida/11155111/cadastradas.json npm run indexador -w scripts`
2. **Logo em seguida** (o publicnode só guarda o estado de uns 40 minutos): `PRECO_COTA_USD6=<preço> CAMBIO_BRL_POR_USD6=<câmbio> npm run snapshot -w scripts`. É o ensaio; conferir os grupos (sem "AVISO: menos de 5").
3. O mesmo comando com `-- --publicar`.
4. **Logo em seguida, commit de `web/public/fotos/<foto>.json` e `web/public/fotos/<foto>.cache.json` e deploy novo na Vercel.** O site lê do contrato qual é a foto mais recente e baixa o arquivo dela do próprio site. Entre publicar e esse deploy, o `/provar` não acha a foto nova e falha (revisão de 01/12). Por isso: não publicar perto da mentoria nem da gravação, e fazer este passo sem esperar o resto.
5. `npm run auditar-raiz -w scripts -- <foto>`: tem de dar APROVADA.
6. Uns 15 minutos depois, o indexador de novo, para o cache trazer o valor e o histórico; commit de `web/public/cache.json` e um segundo deploy. Até ele, a `/cota` mostra a cópia anterior, com a data dela, o que é correto.

Preços fictícios combinados, perto dos de 01/12 e conferidos para manter os grupos em 18 (pelo menos R$ 60 mil) e 9 (mais de R$ 1 milhão) nos quatro dias. Em 03/12, o câmbio é R$ 4,99, e não R$ 4,98: com R$ 4,98, a carteira de 19.700 cotas sairia do grupo de mais de R$ 1 milhão (revisão de 01/12):

| Dia | Foto | Preço da cota (`PRECO_COTA_USD6`) | Câmbio (`CAMBIO_BRL_POR_USD6`) |
| --- | --- | --- | --- |
| 01/12 | 1 | US$ 10,20 (`10200000`), já publicado e corrigido | R$ 5,00 (`5000000`) |
| 02/12 | 2 | US$ 10,23 (`10230000`) | R$ 5,02 (`5020000`) |
| 03/12 | 3 | US$ 10,18 (`10180000`) | R$ 4,99 (`4990000`) |
| 04/12 | 4 | US$ 10,25 (`10250000`) | R$ 5,01 (`5010000`) |

**Agendamento automático (02/12).** O arquivo `.github/workflows/foto-do-dia.yml` faz os passos 1 a 6 acima sozinho, às 10h de Brasília, de segunda a sexta, nos dias que têm preço em `scripts/precos-do-dia.json` (03 e 04/12). Ele precisa do segredo `ADMIN_PRIVATE_KEY` no GitHub (Settings > Secrets and variables > Actions). Na aba Actions, "Run workflow" roda à mão: sem marcar "publicar", é só o ensaio. Quem publicar à mão no mesmo dia faz o agendamento parar sem publicar nada (uma foto por dia). Para parar o agendamento: Actions > "Foto do dia na Sepolia" > "..." > Disable workflow.

**Uma foto por dia.** O snapshot recusa uma segunda foto no mesmo dia (em Brasília) da anterior, porque ela deslocaria esta tabela: a foto 3 deixaria de ser a de 03/12. Se a foto do dia ficou para depois da meia-noite, ela é do dia seguinte, e a tabela anda junto. Só com a opção `--mesmo-dia` (no fim do comando, depois do `--`) o snapshot aceita uma segunda foto no mesmo dia; usar só depois de conversar, e corrigir a tabela.

A foto do dia precisa sair **antes** de gravar o vídeo final e antes de alguém gerar um pedido para a demonstração. Um pedido guarda a foto e a versão do preço; uma foto nova não o invalida. Em 04/12, fazer a foto do dia de manhã e congelar o deploy às 20h, como manda o cronograma. Entre 05 e 07/12 não se publica nada.

---

## 5. Quando o comando recusa

| Mensagem | Causa provável | O que fazer |
| --- | --- | --- |
| `o histórico lido não fecha com o contrato … o contrato tem X cotas no total e o histórico soma Y` | `BLOCO_INICIAL` depois da publicação do contrato, ou um RPC que devolveu a lista de eventos incompleta | Conferir `BLOCO_INICIAL` no recibo da publicação. Se estiver certo, rodar de novo: o indexador tenta o RPC de reserva |
| `CONTRATO_ERRADO … não responde como o contrato …` | Endereços trocados no `.env` | Conferir os três endereços |
| `a continuação do cache anterior não fechou … lendo tudo de novo` | O cache antigo tinha evento a menos ou a mais | Nada: ele lê tudo de novo sozinho. Só é erro se terminar com "NÃO gravou" |
| `ATENÇÃO: há saldo que não bate com o histórico` | Evento faltando ou sobrando | Apagar `web/public/cache.json` e rodar o indexador de novo. Não publicar foto enquanto aparecer |
| `tentativa recusada malformada, item N: o campo …` | O arquivo `tentativas-recusadas.json` do setup está fora do formato da seção 6.2 do `CLAUDE.md` | Corrigir o arquivo. Todos os campos são obrigatórios, e a quantidade é texto |
| `o bloco da foto ainda não é final` | O cache foi lido com `CONFIRMACOES`, ou a rede ainda não finalizou | Apagar o cache, tirar a variável e rodar o indexador |
| `o cache não é o retrato do bloco N` | Cache velho, editado ou de outra versão | Apagar o cache e rodar o indexador |
| `… não é o contrato do cache` | O `.env` mudou depois do indexador | Rodar o indexador com este `.env` |
| `a carteira 0x… não tem o papel ADMIN no …` | A chave do `.env` não é a do ADMIN daquele contrato | Usar a chave certa em `ADMIN_PRIVATE_KEY` |
| `sem preço e câmbio, a foto ficaria sem valor em reais` | Faltaram as duas variáveis | Informar as duas. `--sem-valor` só se for mesmo para publicar o valor depois |
| `o ValorCota só tem valor até a foto K … falta o valor da foto K+1` | Uma foto anterior ficou sem valor | Publicar o valor que falta antes: rodar o snapshot de novo com o cache daquela foto (`CACHE_ARQUIVO=web/public/fotos/<K+1>.cache.json`), com o preço e com o RPC de reserva (`SEPOLIA_RPC_URL=https://11155111.rpc.thirdweb.com`), que guarda o estado de blocos antigos |
| `a foto N já é do dia AAAA-MM-DD …, o mesmo desta` | A foto de hoje já foi publicada (ou o indexador rodou de novo no mesmo dia) | Nada a fazer: a foto do dia já existe. Só com `--mesmo-dia`, depois de conversar, sai uma segunda foto hoje |
| `RPC … descartado: está na rede X, e a esperada é a 11155111` | Um dos RPCs (`SEPOLIA_RPC_URL` ou `SEPOLIA_RPC_URL_RESERVA`) é de outra rede | O snapshot segue pelo outro, se ele estiver certo. Corrigir a URL no `.env`. Se o errado é o principal, `--publicar` é recusado, porque a transação iria por ele |
| `AVISO: não achei a transação da raiz da foto N … segue sem o txRaiz` | Retomada: a foto ficou sem o `txRaiz` e o RPC não achou o evento `RaizPublicada` | A raiz está publicada; o comando não falha. Rodar o mesmo comando de novo mais tarde (ou com `SEPOLIA_RPC_URL=https://11155111.rpc.thirdweb.com`) acrescenta o campo |
| `o ValorCota já tem o valor da foto N com a data …` | Alguém publicou o valor à mão com outra data | Parar e conversar. A data errada fica para sempre; `--aceitar-data-do-valor` publica a raiz mesmo assim |
| `não foi possível ler o saldo …` ou `não foi possível consultar …` | O RPC não respondeu, ou não guarda mais o estado daquele bloco | Foto nova: rodar o indexador de novo e, logo em seguida, o snapshot. Retomada: rodar o mesmo comando com `SEPOLIA_RPC_URL=https://11155111.rpc.thirdweb.com` na frente |

---

## 6. O que os comandos não protegem

- **Publicar à mão, com `cast`, uma raiz ou um valor.** O comando confere o que ele mesmo publica. Uma publicação à mão com data, número ou raiz errados fica no contrato.
- **A chave.** Ela fica só no `.env` ou no terminal de quem roda. Os comandos não a imprimem nem a gravam. Com `ADMIN_PRIVATE_KEY` vazia, o snapshot assina com a `DEPLOYER_PRIVATE_KEY`.
- **O arquivo `cadastradas.json`.** Todo endereço que aparecer nele conta como carteira da estrutura. Ele deve ter só as carteiras cadastradas.
- **Rodar `tsx` direto.** Só `npm run … -w scripts` carrega o `.env` da raiz.
- **Dois `--publicar` ao mesmo tempo.** Um por vez, numa máquina só.
- **O site.** Ele não lê arquivo novo sozinho: depois de cada foto, commit e deploy (passo 7).
