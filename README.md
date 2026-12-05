# VELO · "O que é a minha cota, afinal?"

**Hacklab Glina 2026 · Desafio D-5 · Time: Gabriel Rosa, Murilo Godoy e Nader Taha**

VELO é a página "verifique sua cota". Ela lê as cotas de um fundo tokenizado na rede de teste Sepolia e conta a história em português simples: cada frase com data, com um selo que diz o que a blockchain comprova e o que ela não comprova, e com o link da transação original. No fim do extrato, a investidora pode comprovar a uma imobiliária que tem pelo menos um valor em cotas, sem mostrar o extrato. Todos os dados são **FICTÍCIOS**.

> **Demo: https://hacklab-glina.vercel.app** · sem login, sem instalar nada, no celular ou no computador · português, inglês e espanhol.

<table>
  <tr>
    <td align="center"><img src="docs/img/extrato.png" alt="Extrato da conta de exemplo: valor em reais com o selo de informado pela gestora e 1.500 cotas com o selo de comprovado pela blockchain" width="240"></td>
    <td align="center"><img src="docs/img/movimentacao.png" alt="Uma emissão aberta: a frase, um selo para cada parte, o link do registro original e a explicação da Lina" width="240"></td>
    <td align="center"><img src="docs/img/confirmado.png" alt="Último passo da demonstração guiada: a imobiliária vê só a confirmação" width="240"></td>
  </tr>
  <tr>
    <td align="center"><b>O extrato</b><br>o que a pessoa tem, com um selo em cada número</td>
    <td align="center"><b>Cada movimentação</b><br>a frase, o selo de cada parte e o registro original</td>
    <td align="center"><b>O comprovante</b><br>quem pediu vê só a confirmação</td>
  </tr>
</table>

Telas da demo publicada, capturadas em 05/12/2026 num navegador com largura de celular.

**Neste README:** [Como testar](#como-testar-em-1-minuto) · [O que o desafio pede](#o-que-o-desafio-pede-e-onde-está) · [Números](#números) · [O tamanho do problema](#o-tamanho-do-problema) · [English · Español](#summary-in-english--resumen-en-español) · [Estrutura](#estrutura) · [Como rodar](#como-rodar) · [Do registro à frase](#do-registro-à-frase-o-motor-de-dados) · [O comprovante](#o-comprovante-provar-sem-mostrar) · [Próximos passos](#próximos-passos-ainda-não-construídos) · [Rede e endereços](#rede-e-endereços) · [Audite e tente fraudar](#audite-e-tente-fraudar-no-navegador) · [Conector para assistentes](#pergunte-ao-seu-assistente-conector-opcional) · [Como reproduzir](#como-reproduzir-o-extrato-a-foto-e-a-auditoria) · [Testes e resultados](#testes-e-resultados) · [Limitações](#limitações-do-extrato-e-da-foto) · [Time](#time) · [Licenças](#licença) · [Dados fictícios](#dados-fictícios) · [Uso de IA](#uso-de-ia) · [Fontes](#fontes)

## Como testar em 1 minuto

1. **Extrato.** Na página inicial, toque em **"Ver o extrato"**. O campo de endereço fica no alto: toque em "Maria: vários aportes" (o endereço dela vai para o campo) e em **"Ver o extrato"**. Aparecem o saldo, o valor em reais e as movimentações, a mais recente primeiro. Toque numa linha: aparecem o selo, a explicação, **"Ver registro original"** (a transação no Etherscan da Sepolia) e **"Ver detalhes"**, com o registro como a rede o guarda, campo a campo.
2. **Outras contas.** Em "Consultar outra carteira", no alto do extrato, toque em outra conta e em "Ver o extrato": o resultado troca na mesma página. Há João (bloqueado), Ana (pontos de atenção), Carlos (resgatou tudo), Lúcia (sem movimentação) e Roberto (mais de R$ 1 milhão). Na página inicial, cada passo de "Como a cota funciona" abre uma consulta com a movimentação daquele passo em evidência.
3. **Erros.** No fim do extrato, **"Testar as mensagens de erro"** abre, com um toque cada: endereço inválido, carteira sem movimentação, dados de outra rede e registro fora do ar (os dois últimos simulados, e a página avisa).
4. **Comprovante.** Na página inicial, **"Ver a demonstração guiada"**: em 4 passos, a imobiliária pede "pelo menos R$ 60 mil", a Maria gera o comprovante no aparelho e a imobiliária vê "✓ Confirmado", sem a carteira, o saldo exato nem o histórico.
5. **Auditar.** Em https://hacklab-glina.vercel.app/pt/auditar, refaça no seu aparelho a conta da foto do dia e compare com o contrato; depois tente fraudar um comprovante de quatro jeitos.
6. **Nada sai do aparelho.** Em "Gerar um comprovante", toque em "Continuar", desligue a internet (modo avião) e toque em "Gerar comprovante": funciona. Ligue a internet de novo para enviar.

## O que o desafio pede e onde está

| Pedido (enunciado e guia do D-5) | Onde ver |
| --- | --- |
| Página "verifique sua cota", lendo saldo e eventos de um contrato em rede de teste, a partir de uma carteira fictícia | `/pt/cota`. Saldo lido do contrato e conferido com a soma dos eventos, também ao vivo no navegador |
| Linha do tempo em português simples, com link para a transação original | Cada movimentação, com "Ver registro original" |
| Dados ausentes ou inconsistentes | Pontos de atenção: emissão sem referência de pagamento, origem ou destino fora do cadastro, tentativa recusada por bloqueio, saldo divergente, preço corrigido ou atrasado. Erros distintos para endereço inválido, rede errada, carteira sem eventos e registro fora do ar; zero nunca é confundido com erro |
| Emissão, transferência, bloqueio e resgate | Eventos próprios no `CotaToken` (`Emissao`, `Bloqueio`, `Desbloqueio`, `Resgate`), além do `Transfer` do ERC-20. [Mapa de eventos](#mapa-de-eventos) |
| Separar cota, registro, carteira e documento de direitos; dizer o que o registro não prova | Blocos "O que é cada coisa" e "O que o registro público confirma e o que ele não tem como confirmar", na `/cota` e em `/pt/entenda` |
| Leitura em duas camadas | "Ver detalhes" em cada movimentação: o registro bruto, com o campo que vira cada trecho da frase e a conta das unidades mínimas (`decimals` 6) |
| Quem pode mexer nas cotas | Papéis `ADMIN`, `EMISSOR` e `COMPLIANCE`, lidos dos eventos do contrato (OpenZeppelin 5.7.0) |
| Id estável, bloco confirmado, repetidos e reorganizações | Id `txHash:logIndex`; o indexador só grava até o bloco final da rede; consulta repetida não duplica (testado) |
| Valor da cota (oráculo) com moeda, data, origem fictícia, histórico e correção auditável | Contrato `ValorCota`: uma foto por dia, preço e câmbio com data, correção com motivo e versão. Na linha do tempo, cada publicação e correção vira uma frase. A página avisa quando o preço tem mais de 1 dia útil |
| chainId, endereços, ABI, bloco inicial, `decimals`; reproduzir sem chave privada | [Rede e endereços](#rede-e-endereços) e [Como reproduzir](#como-reproduzir-o-extrato-a-foto-e-a-auditoria) |

**Além do pedido:** o comprovante de patrimônio mínimo (prova de conhecimento zero gerada no navegador, conferida contra uma raiz publicada na rede), a auditoria no navegador e o site em três idiomas.

| Extra | Onde ver |
| --- | --- |
| Pedido de comprovante em outra moeda e com o motivo "Outros" | Em "Gerar um comprovante" e em `/pedir`: o valor em euro, dólar etc. vira reais na hora do pedido (câmbio de mercado, arredondando para cima); o comprovante continua conferindo o valor em reais, e a tela mostra os dois |
| Valor da posição na moeda que a pessoa escolher, conferido o tempo todo | Bloco "Em outra moeda" na `/cota`: preço e saldo relidos no contrato a cada minuto; câmbio de mercado real (Banco Central Europeu), com a fonte e a data |

## Números

| O que | Resultado |
| --- | --- |
| Contratos na Sepolia | 4, com o código verificado no Etherscan; 36 carteiras de teste e 122 transações reais, 5 delas recusadas de propósito |
| Fotos do dia publicadas | 01/12 (com preço corrigido), 02/12 e 04/12; auditoria aprovada nas três, 28 de 28 linhas |
| Testes automatizados (04/12) | contratos 209 de 209; circuito 40 de 40; núcleo 791 de 791; scripts 268 de 268 no Linux; site 502 passam e 13 ficam pulados |
| Comprovante | cerca de 19.700 caracteres, gerado em 1 a 2 segundos num computador; grupo de 18 pessoas no pedido de R$ 60 mil |
| Teste de uso com pessoas | 5 pessoas de fora do time, em sessões livres, sem roteiro fixo nem cronômetro; cada uma usou a demo e viu o vídeo: 4 de 5 entenderam a proposta e usaram a plataforma; a quinta, sem contato anterior com o assunto, não conseguiu usar sozinha e entendeu pelo vídeo. Entre as 5, um professor que dá aula de blockchain: da recomendação dele nasceu a aprovação dos cadeados pela gestora (ADR 0028). Não foi o teste cronometrado do roteiro (`docs/entrega/teste-com-pessoas.md`, seção 9) |

## O tamanho do problema

- **Quem aluga precisa comprovar reserva.** O Brasil tem 18,9 milhões de domicílios alugados, 23,8% do total e 54,1% a mais que em 2016 (IBGE, PNAD Contínua 2025, divulgada em 17/04/2026). Hoje, comprovar quer dizer mandar o extrato inteiro.
- **Quem investe precisa entender o que tem.** 60,6 milhões de pessoas têm algum investimento financeiro, 36% da população com 16 anos ou mais (ANBIMA e Datafolha, Raio X do Investidor Brasileiro, 9ª edição, de 23/04/2026).

Esses números medem o universo de quem aluga e de quem investe no país, não o de quem já tem cotas tokenizadas. O projeto roda só em rede de teste. As fontes estão em [Fontes](#fontes).

## Summary in English · Resumen en español

**In English.** A plain-language statement for tokenized fund shares: the page reads balances and events from a contract on the Sepolia testnet and tells the story in dated sentences, each part labeled as proven by the blockchain, reported by the fund manager, or not confirmed, with a link to the original transaction. From the statement, the investor can prove to a landlord or a bank that she holds at least a given amount in fund shares on a date, without revealing her wallet, exact balance or history: a zero-knowledge proof generated in her own browser, checked against a root published on-chain. It proves holdings on a date, not income, payment or backing. Testnet only; all data is fictitious. The site is available in English at https://hacklab-glina.vercel.app/en.

**En español.** Un extracto claro para cuotas tokenizadas: la página lee saldos y eventos de un contrato en la red de prueba Sepolia y cuenta la historia en frases con fecha, cada parte con un sello (comprobado por la blockchain, informado por la gestora o no se pudo confirmar) y un enlace a la transacción original. Desde el extracto, la inversora puede demostrar a una inmobiliaria o a un banco que tiene al menos cierto monto en cuotas en una fecha, sin revelar su cuenta, su saldo exacto ni su historial: una prueba de conocimiento cero generada en su propio navegador y verificada contra una raíz publicada en la red. Demuestra patrimonio en una fecha, no ingresos, pago ni respaldo. Solo red de prueba; todos los datos son ficticios. El sitio está en español en https://hacklab-glina.vercel.app/es.

## Estrutura

| Pasta | O que é | Tecnologia |
| --- | --- | --- |
| `contracts/` | `CotaToken`, `Cadeados`, `ValorCota`, `AprovacaoGestora` | Solidity, Foundry, OpenZeppelin 5.7.0 |
| `circuits/` | circuito do comprovante | Noir 1.0.0 |
| `nucleo/` | lógica compartilhada: eventos, saldos, anomalias, tradutor, árvore, conversão | TypeScript |
| `scripts/` | setup, indexador, snapshot, auditar-raiz | TypeScript (tsx) |
| `web/` | site em pt, en e es | Next.js 16, next-intl |

### Como as peças se ligam

```text
Rede de teste Sepolia
  CotaToken   cotas, movimentações, bloqueios e papéis
  Cadeados    o cadeado de cada carteira e a raiz de cada foto
  ValorCota   preço da cota e câmbio de cada foto, com correções numeradas
  AprovacaoGestora  cadeados aprovados e revogados pela gestora (ADR 0028)
      │ eventos e consultas
      ▼
scripts/indexador.ts ──► web/public/cache.json ──► /cota: o extrato, que o navegador confere ao vivo na rede
scripts/snapshot.ts  ──► web/public/fotos/<id>.json, raiz no Cadeados e valor no ValorCota
scripts/auditar-raiz.ts  qualquer pessoa refaz a raiz com os dados públicos
      │ foto pública + raiz na rede
      ▼
/provar      o navegador acha a linha da carteira na foto e gera o comprovante no aparelho
/verificar   confere o comprovante, a raiz, o código do pedido e o mínimo recalculado na rede
```

A lógica fica num pacote só, `nucleo/`, usado pelos scripts e pelo site: o que o indexador confere e o que a página confere sozinha é o mesmo código, testado uma vez. Não há servidor próprio para pedidos e comprovantes: eles viajam no link, depois do `#`, que o navegador não envia a servidor.

## Como rodar

Pré-requisitos: Node 22 ou mais novo, Foundry (`foundryup`), Noir 1.0.0 (`noirup`) e bb 6.0.0 (`bbup`).

```bash
git clone --recurse-submodules https://github.com/murilozgodoy/hacklab_glina.git && cd hacklab_glina
cp .env.example .env        # preencher
npm install
npm run dev                 # site em http://localhost:3000
npm test                    # contratos, núcleo e circuito, nesta ordem
```

**O `forge build` vem antes dos testes do núcleo.** O `nucleo/test/abis.test.ts` compara as ABIs de
`nucleo/src/abis.ts` com os contratos compilados em `contracts/out/`, que só existem depois do
`forge build`. Numa máquina recém-clonada, `npm test -w nucleo` sozinho falha nesses 3 testes. Por isso
o `npm test` da raiz roda os contratos primeiro (o `forge test` também compila), e o `npm run test:nucleo`
faz o `forge build` antes. Rodando à mão: `cd contracts && forge build`, depois `npm test -w nucleo`.

## Versões fixadas

- `nargo` 1.0.0, `bb` 6.0.0, `@aztec-foundation/bb.js` 6.0.0, `@noir-lang/noir_js` 1.0.0. As três precisam andar juntas (seção 5.2 do `CLAUDE.md`).
- Foundry 1.10.1, forge-std v1.17.0, OpenZeppelin Contracts v5.7.0.

## Do registro à frase: o motor de dados

O registro público existe, mas está escrito em código. O motor de dados (`nucleo/`, TypeScript, roda no Node e no navegador) transforma os eventos do contrato em frases datadas, cada uma com um selo que diz o que a blockchain comprova.

```
contrato CotaToken ──► lerEventos ──► lista de eventos (um item por log, id txHash:logIndex)
                                          │
              reconstruirSaldos ◄─────────┼────────► traduzir ──► frases da carteira (chave + parâmetros + selo)
                      │                   │
   balanceOf no mesmo bloco ──► montarCache ──► cache.json ──► detectarAnomalias
                                          │
                               fotoDoCache ──► foto.json ──► raiz publicada no contrato Cadeados
```

- **Só blocos que não mudam mais.** A leitura vai até o bloco finalizado da rede (cerca de 17 minutos atrás da ponta na Sepolia). Se o RPC não informar esse bloco, usa uma margem fixa de 96 blocos.
- **Zero é diferente de erro.** Carteira sem eventos, saldo zero, RPC fora do ar, rede errada e endereço sem contrato são respostas distintas. Uma consulta que falha nunca vira zero nem lista vazia.
- **O saldo é conferido.** O saldo reconstruído pelos eventos é comparado com o `balanceOf` lido no mesmo bloco em que a leitura parou. Se não bate, a carteira é marcada como divergente.
- **Consultar de novo não duplica.** Cada evento tem um id estável (hash da transação + índice do log).
- **O texto não mora no código.** O tradutor devolve uma chave de mensagem com parâmetros; a frase fica nos catálogos de idioma.

### Mapa de eventos

Quantidades são gravadas em unidades mínimas. O contrato tem `decimals = 6`, então `1000000` é 1 cota e `100000000` são 100 cotas. Na tela aparece a quantidade em cotas; ao abrir a frase, aparece o valor bruto.

| No contrato | Campos | Frase na linha do tempo (português) | Selo |
| --- | --- | --- | --- |
| `Transfer` vindo do endereço zero + `Emissao`, na mesma transação | `para`, `qtd` (unidades mínimas), `refPagamento` | "Você recebeu 100 cotas emitidas neste contrato." | ✅ Comprovado |
| Idem, com `refPagamento` preenchido | idem | complemento: "A gestora informou uma referência de pagamento. O registro não comprova que houve pagamento." | 🟡 Informado pela gestora |
| Idem, com `refPagamento` zerado | idem | complemento: "A emissão veio sem referência de pagamento." | ⚠️ Não foi possível confirmar |
| `Transfer` | `from`, `to`, `value` (unidades mínimas) | "Você enviou 30 cotas para a carteira 0x…" ou "Você recebeu 30 cotas da carteira 0x…" | ✅ Comprovado |
| `Transfer` com `from` igual a `to` | idem | "Você enviou 5 cotas para a sua própria carteira. O saldo não mudou." | ✅ Comprovado |
| `Bloqueio` | `carteira`, `motivo` (texto) | "Sua carteira foi bloqueada." | ✅ Comprovado |
| Idem, com motivo | idem | complemento: "Motivo informado pela gestora: revisão cadastral." | 🟡 Informado pela gestora |
| Idem, com motivo vazio | idem | complemento: "O motivo não foi informado." | ⚠️ Não foi possível confirmar |
| `Desbloqueio` | `carteira` | "Sua carteira foi desbloqueada." | ✅ Comprovado |
| `Transfer` para o endereço zero + `Resgate`, na mesma transação | `carteira`, `qtd` (unidades mínimas) | "Você resgatou 40 cotas." | ✅ Comprovado |
| Transação recusada por bloqueio (não deixa evento) | lista publicada pelo script de setup: `de`, `para`, `quantidade`, `carteira` bloqueada | "Você tentou enviar 7 cotas para a carteira 0x…, mas a sua carteira estava bloqueada. Nada foi movido." | 🟡 Informado pela gestora |

- **Um selo para cada parte.** A frase diz o fato que o contrato garante, com o selo ✅. O que a gestora informou (motivo de um bloqueio, referência de pagamento) ou o que ficou faltando aparece logo abaixo, como complemento, com o próprio selo. Estar gravado na blockchain não torna uma informação verdadeira.
- **Evidência:** toda frase traz o link `<explorador>/tx/<hash da transação>` e a lista dos campos brutos do log, cada um apontando o trecho da frase que ele explica.
- **Emissão e resgate são dois logs e uma frase só.** O `Transfer` vem no índice k e o evento próprio no k+1; o tradutor junta os dois.
- **Só o `Transfer` mexe no saldo.** Um registro de emissão sem o `Transfer` vizinho não soma e aparece com ⚠️.
- **`Transfer` de valor zero é ignorado** no saldo, na linha do tempo e nas anomalias. O contrato já recusa esse movimento; esta é a segunda barreira.
- As frases acima são as que o tradutor produz hoje nos testes, com o formatador do próprio site.

### O que o registro comprova e o que não comprova

- **Comprova:** que a carteira tem as cotas e por onde elas passaram.
- **Não comprova:** que houve pagamento, que o fundo tem lastro, nem quanto vai render. Uma emissão, sozinha, não quer dizer que alguém pagou ou que os ativos foram auditados.

### Anomalias que a página percebe

| Tipo | Quando aparece |
| --- | --- |
| `EMISSAO_SEM_REFERENCIA` | Cotas criadas sem referência de pagamento |
| `DESTINO_SEM_CADASTRO` | Cotas enviadas a uma carteira que nunca tinha recebido emissão direta |
| `ORIGEM_DESCONHECIDA` | Cotas recebidas de uma carteira que nunca tinha recebido emissão direta |
| `TENTATIVA_COM_BLOQUEIO` | Transação recusada porque a carteira estava bloqueada |
| `SALDO_DIVERGENTE` | O saldo lido do contrato difere do reconstruído pelos eventos |
| `EVENTO_DUPLICADO` | O mesmo evento apareceu mais de uma vez nos dados |
| `VALOR_DESATUALIZADO` | O valor da cota foi corrigido, está atrasado ou não foi publicado |

## O comprovante: provar sem mostrar

O mecanismo inteiro (cadeado, foto do dia, pedido, comprovante, conferência e auditoria) está descrito como padrão aberto em [`docs/padrao-do-comprovante.md`](docs/padrao-do-comprovante.md), com os formatos e os parâmetros fixos, para outra gestora adotar ou para alguém conferir um comprovante sem confiar neste site.

No fim do extrato, a pessoa pode comprovar que tem pelo menos um valor em cotas, sem mostrar a carteira, o saldo exato nem o histórico. Quem pediu vê uma frase só: "✓ Confirmado: tem pelo menos R$ 60.000 em cotas em 30/11/2026. Motivo: aluguel."

**Como funciona, sem a matemática**
1. **Quem pede** (uma imobiliária, um banco) abre `/pedir`, escolhe o motivo e o valor em reais e recebe um link para enviar.
2. **Quem comprova** abre o link em `/provar`. O aparelho dela baixa a foto pública do dia, acha sozinho a linha dela e gera o comprovante. Nenhum pedido de rede leva a carteira, o saldo ou o cadeado dela.
3. **Quem pediu** recebe um link de volta. A tela dele confere cinco coisas, todas no próprio aparelho: o comprovante é válido; a foto é a publicada no contrato; o comprovante foi feito para este pedido; o mínimo em cotas é o recalculado ali, com o preço e o câmbio publicados; e se o comprovante já foi apresentado antes.

**Por que só o dono consegue comprovar.** Os saldos são públicos. Por isso cada carteira registra no contrato um cadeado, cujo segredo fica só com o dono. A foto diária guarda "cadeado → saldo". O comprovante mostra que quem o gerou conhece o segredo de um cadeado que tinha pelo menos aquele saldo na foto, sem dizer qual cadeado é. Saber a carteira e o saldo de alguém não basta: sem o segredo, não sai comprovante.

**De reais para cotas.** O mínimo em cotas sai do preço da cota e do câmbio publicados pela gestora para a data da foto, com aritmética inteira e arredondando para cima. Quem confere recalcula o mínimo sozinho; o pedido guarda a versão do preço, para uma correção posterior não derrubar um comprovante honesto.

**A gestora aprova os cadeados (ADR 0028).** O cliente faz o cadastro na gestora, fora da blockchain. O celular dele gera o segredo e mostra só o cadeado (a impressão); a gestora aprova esse cadeado no contrato `AprovacaoGestora`. A foto do dia só inclui cadeados aprovados e não revogados. Por isso, um comprovante aceito também quer dizer "cliente verificado pela gestora", sem nome, CPF ou documento na blockchain ou na prova. A tabela "cliente → cadeado" fica só com a gestora.

**O que já está no ar e o que ainda não.** O contrato `AprovacaoGestora` está publicado e verificado na Sepolia desde 03/12 (`0x3f4da56d3af960c502501d4e8ee3bfc948598a52`), com os 30 cadeados do cache aprovados numa transação. As fotos 1 e 2 foram publicadas antes dele e não filtram por aprovação. A foto 3 (04/12) também foi gerada sem o filtro; os 28 cadeados dela estão aprovados no contrato (28 de 28, conferido em 04/12, só lendo a rede). O filtro vale a partir da primeira foto gerada com `APROVACAO_ADDRESS` configurado; a foto automática do dia ainda não tem essa variável. As telas ainda não mostram "verificado pela gestora".

**Modelo de confiança.** A gestora sabe qual cadeado é de qual cliente, mas não sabe quando, para quem nem para quê ele gera um comprovante: o comprovante é feito no aparelho dele e não passa por ela. Ela pode tirar um cliente das próximas fotos (revogando), e isso fica público. Ela já era de confiança para publicar a raiz e o preço; a aprovação torna explícito e auditável quem ela pôs na foto.

**Troca de cadeado.** Serve para celular perdido ou segredo vazado, não para "renovar" a chave por prazo: a criptografia não se desgasta com o uso. A gestora revoga o cadeado antigo, o cliente registra um novo e a gestora aprova o novo. Revogado não volta: a partir da foto seguinte, o segredo antigo não gera comprovante aceito. Comando: `npm run gestora -w scripts -- revogar <impressao> <MOTIVO>` (sem `--enviar`, só ensaio).

**Por que não uma carta da gestora?** O comprovante não depende de a gestora estar disponível; a gestora não fica sabendo quem pediu, para quem, nem para quê; e qualquer pessoa confere contra o registro público.

**O que este comprovante não mostra**
- Não mostra que os ativos por trás da cota existem ou foram auditados.
- Não mostra que houve pagamento pelas cotas.
- Não mostra renda. Mostra só o patrimônio em cotas numa data.
- Não mostra o patrimônio fora deste fundo.
- Não mostra quem é a pessoa: mostra que quem gerou conhece o segredo de um cadeado registrado. Quem apresenta o comprovante pode não ser quem o gerou.
- O preço da cota e o câmbio são os publicados pela gestora para aquela data. Nesta demonstração, são fictícios.

**Limitações do comprovante**
- **O cadastro do cadeado é público.** O comprovante não diz qual cadeado foi usado, mas qualquer um vê quais carteiras têm cadeado.
- **A privacidade depende do tamanho do grupo.** A tela de conferência mostra quantos cadeados tinham aquele mínimo na foto e avisa quando são menos de 5.
- **Posse é conhecer o segredo.** Quem roubar o segredo do aparelho comprova no lugar do dono, até ele trocar o cadeado.
- **Na demonstração, as carteiras de exemplo já trazem o segredo embutido no site.** Não há conexão de carteira, de propósito: a demo roda sem instalar nada.
- **O comprovante não é ligado à pessoa.** Quem tem o segredo pode gerar um comprovante para o pedido feito a outra pessoa.
- **A repetição só é percebida no navegador de quem conferiu,** e só dentro do mesmo pedido.
- **Quem pediu confere no mesmo navegador em que fez o pedido.** O pedido fica guardado ali por 24 horas; aberto em outro aparelho, ou depois de limpar os dados do site, o comprovante não é conferido.
- **Quem pede pode estreitar o saldo com vários pedidos.** Cada comprovante mostra só que o saldo passa daquele valor, mas vários pedidos com valores diferentes, respondidos um a um, revelam mais. A pessoa vê o valor pedido e confere o pedido antes de gerar.
- **O link de volta é longo** (cerca de 23,7 mil caracteres) e não cabe num QR code. A alternativa é copiar o comprovante e colar em `/verificar`.
- **Vale para a data da foto,** não para agora. Carteira bloqueada não entra na foto.
- **A gestora pode excluir alguém da foto.** Revogar um cadeado é público e não apaga fotos antigas, mas depende de a gestora agir de boa-fé, como já dependia a publicação da raiz.
- **Risco quântico (próximo passo).** A prova usa a curva BN254, que um computador quântico grande o bastante quebraria, permitindo forjar provas no futuro. A saída é trocar o sistema de prova por um pós-quântico (baseado em hash, como os STARKs) quando houver ferramenta madura no Noir. Numa demo em rede de teste, não se aplica hoje.

A ideia de compromisso de identidade, árvore de Merkle e marca de repetição segue o padrão do [Semaphore](https://semaphore.pse.dev/). Não é inédita no mundo; o que este projeto faz é levá-la a cotas tokenizadas e ao investidor comum.

## Próximos passos (ainda não construídos)

Nada desta seção está na demonstração. São os passos seguintes, com o que já existe de base.

**1. A gestora como emissora dos cadeados, depois do cadastro (KYC).** Hoje cada carteira registra o próprio cadeado no `Cadeados`, e a gestora só aprova ou revoga em um contrato à parte (`AprovacaoGestora`). O desenho final: o cliente faz o cadastro na gestora, com CPF e documentos, fora da blockchain; o celular dele gera o segredo e entrega só a impressão; e só a gestora registra cadeados. O CPF fica com a gestora e nunca entra na blockchain nem na prova. Exige republicar o `Cadeados` e o `ValorCota`, por isso ficou para depois da entrega (ADR 0028).

**2. Revogação e troca de cadeado nas telas.** O contrato já revoga (sem volta) e o `Cadeados` já troca o cadeado (`trocarCadeado`). Falta o fluxo na tela: pedir a troca por celular perdido ou segredo vazado, e mostrar a quem confere que o comprovante saiu de um cadeado aprovado e não revogado.

**3. Comprovar e travar: cotas como garantia de aluguel.** A Lei do Inquilinato (Lei 8.245/1991, art. 37, IV) aceita a cessão fiduciária de quotas de fundo de investimento como garantia de locação. A ideia: a Maria comprova, sem mostrar o extrato, que tem cotas suficientes; a imobiliária usa isso para a triagem; e, ao fechar o contrato, as cotas ficam travadas como garantia. Três pontos honestos:
- **O contrato atual não faz isso.** O `CotaToken` só bloqueia a carteira inteira (`bloquear(carteira, motivo)`, um sim ou não por carteira), sem quantidade e sem prazo, e só o papel `COMPLIANCE` desbloqueia, à mão. Travar só parte das cotas, com prazo e beneficiário, pede um contrato novo.
- **A execução da garantia acontece fora da blockchain,** pela administradora do fundo, nos termos do contrato de locação. A trava on-chain só reflete o que foi combinado.
- **A prova anônima serve à triagem.** Para fechar a garantia, a identidade aparece: a cessão fiduciária é um contrato com nome, entre a Maria, a imobiliária e a administradora.

**4. Prova pós-quântica.** Ver "Risco quântico" acima.

## Rede e endereços

| Item | Valor |
| --- | --- |
| Rede | Sepolia (rede de teste), chainId 11155111 |
| Explorador | https://sepolia.etherscan.io |
| `decimals` da cota | 6 |
| `CotaToken` | [`0xbd22b28d7c385d2beff628c93584759f0abee8b4`](https://sepolia.etherscan.io/address/0xbd22b28d7c385d2beff628c93584759f0abee8b4) |
| `Cadeados` (cadeados e raízes das fotos) | [`0x76e7269f982f2a831fd6edaeab3e512d6bc24a71`](https://sepolia.etherscan.io/address/0x76e7269f982f2a831fd6edaeab3e512d6bc24a71) |
| `ValorCota` (preço da cota e câmbio de cada foto) | [`0x368afce9cc7bfbd7f19acc38fa58b610cc4fd004`](https://sepolia.etherscan.io/address/0x368afce9cc7bfbd7f19acc38fa58b610cc4fd004) |
| `AprovacaoGestora` (cadeados aprovados e revogados pela gestora) | [`0x3f4da56d3af960c502501d4e8ee3bfc948598a52`](https://sepolia.etherscan.io/address/0x3f4da56d3af960c502501d4e8ee3bfc948598a52) |
| Bloco inicial (publicação do `CotaToken`) | 12249860 |
| ABI | `nucleo/src/abis.ts` (`abiCotaToken`, `abiCadeados`, `abiValorCota`, `abiAprovacaoGestora`), gerado a partir do `forge build` por `npm run gerar-abis -w scripts` |

O `CotaToken`, o `Cadeados` e o `ValorCota` foram publicados pelo script de setup em 01/12/2026, e o `AprovacaoGestora` em 03/12/2026 (bloco 12262788). Os quatro têm o código-fonte verificado no Etherscan (dá para conferir pelos links; conferido de novo em 05/12). Num segundo explorador, independente, o Blockscout da Sepolia (`eth-sepolia.blockscout.com`), os três primeiros aparecem verificados com os nomes certos (conferido em 01/12). O setup criou 36 carteiras de teste e fez 122 transações (`transacoesMineradas` em `scripts/saida/11155111/setup.json`), entre elas 5 tentativas recusadas de propósito. Tudo o que ele gravou está em `scripts/saida/11155111/`: endereços, transações, a lista de tentativas recusadas, as carteiras da estrutura e as carteiras de exemplo. Antes disso, tudo foi testado numa rede local (Anvil, do Foundry), com os mesmos contratos.

## Audite e tente fraudar, no navegador

A página `/auditar` deixa qualquer pessoa conferir o que este README afirma, sem instalar nada:

- **Audite a foto do dia.** Um toque baixa a lista pública (cadeado e saldo), refaz a raiz no aparelho e mostra, lado a lado, a raiz refeita e a que o contrato guarda, com o link da transação. É a mesma função do comando `auditar-raiz`.
- **Tente fraudar.** A página gera um comprovante de verdade (aluguel, pelo menos R$ 60.000, com uma carteira de exemplo) e oferece quatro tentativas: gerar sem o segredo, com a linha, o saldo e a raiz verdadeiros; trocar um bit do comprovante; apresentar o comprovante em outro pedido; aumentar um saldo na lista pública. Cada resultado vem da conferência de verdade (`nucleo/src/fraudes.ts`): se uma fraude passasse, a tela diria que passou. O teste `fraudes.test.ts` (8 de 8, com prova real) inclui esse caso, com um motor que aceita tudo.

Conferido em 01/12 num navegador de 390 px (`web/testes-navegador/auditar-e-fraudar.mjs`, 15 de 15): a raiz refeita é a publicada, as 4 tentativas são barradas, nenhum pedido de rede leva carteira ou segredo, e com a fonte fora do ar a página não diz "iguais". Acessibilidade (axe-core) em pt, en e es: 0 problemas. Contra a demo publicada, lendo a Sepolia (01/12): 16 de 16. A raiz refeita no navegador para a foto 1 (28 linhas) é `0x04ca7011…5cc9`, a mesma que o comando `auditar-raiz` confere no contrato.

## Pergunte ao seu assistente (conector opcional)

Quem já usa um assistente de IA pode ligar o extrato a ele e perguntar com as próprias palavras. O site continua sem IA: o conector entrega ao assistente as **mesmas frases, selos e links** da página `/cota`, vindos do mesmo código, e o assistente só conversa. É um extra: não é preciso para usar nem para testar a demo.

**Para ver sem conta nenhuma:** abra `/pt/assistente` e toque numa pergunta pronta. A página mostra o que o assistente recebe.

**Para ligar a um assistente:** adicione um conector personalizado, sem login, com o endereço `https://hacklab-glina.vercel.app/api/mcp?cartao=1` (em inglês ou espanhol, acrescente `&idioma=en` ou `&idioma=es`). Com `?cartao=1`, o extrato aparece como um cartão dentro da conversa, nos assistentes que mostram cartões; sem ele, só em texto. A página `/assistente` mostra os dois endereços. Isso exige uma conta no serviço do assistente, que é de terceiros. No Claude Code: `claude mcp add --transport http extrato-cotas <endereço do site>/api/mcp`.

O conector segue o padrão aberto MCP (Model Context Protocol), não guarda estado e só lê. São oito ferramentas:

| Ferramenta | O que devolve |
| --- | --- |
| `listar_contas_de_exemplo` | Nome, situação e endereço das contas de exemplo |
| `consultar_extrato` | Saldo, valor estimado, bloqueio, movimentações com selo e link, o saldo de cada linha em reais pelo preço publicado (selo da gestora; não é o valor pago), pontos de atenção, e o que o registro não tem como confirmar |
| `ver_registro_original` | Uma movimentação ao lado do registro como ele é, campo por campo |
| `consultar_fundo` | Histórico do valor da cota e quem pode emitir, bloquear e mudar regras |
| `explicar` | Textos fixos da página: selos, ciclo da cota, limites, comprovante, privacidade |
| `preparar_pedido_de_comprovacao` | Prévia da conversão de reais para cotas e o link da `/pedir` já preenchida |
| `ler_pedido_recebido` | O que um pedido recebido pede e se o mínimo em cotas bate com o preço publicado |
| `foto_do_dia` | Data, linhas e links da foto do dia; a conta é refeita no aparelho, em `/auditar` |

Além das ferramentas, o conector oferece cinco **perguntas prontas** para quem não sabe por onde começar ("Ver o extrato de uma conta de exemplo", "Ela pagou por essas cotas?", "Pedir a alguém que comprove um patrimônio", "Recebi um pedido de comprovação", "Como conferir tudo sozinho"). Na página inicial, um botão no canto leva à página `/assistente`. O ícone é nosso: o logo do Claude é marca da Anthropic e só pode ser usado com aprovação prévia.

O que o conector não faz, por decisão (ADR 0027):

- **Não gera, não recebe e não confere comprovante.** O segredo nunca é parâmetro. O assistente entrega um link, e o aparelho gera o comprovante, como na demo.
- **Não chama IA e não tem chave de IA.** O servidor só responde com frases dos catálogos.
- **Não consulta a rede.** As ferramentas leem a cópia do registro e as fotos que já saem com o site.
- **Não recebe telefone nem e-mail.** O link de um pedido pode trazer o contato de quem pediu; a ferramenta corta o texto antes de ler essa parte.
- **Não guarda nem registra as consultas.**

Limitações, ditas com todas as letras:

- **O que o assistente escreve em volta das frases é dele**, e nós não testamos. Ele pode resumir mal ou trocar um número. Vale a página e o registro original, a um clique.
- **Privacidade:** quem usa o conector mostra ao fornecedor do assistente e ao nosso servidor a conta consultada e as perguntas.
- **Conferido em 02/12:** a rota no build de produção local, com a cópia real da Sepolia, e uma conversa no Claude Code ("mostre o extrato da Maria"), que repetiu o saldo, o valor e os selos da página. Depois, na Vercel: o conector ligado ao aplicativo do Claude no celular funcionou (02/12). O cartão dentro do chat é um experimento, só no endereço `/api/mcp?cartao=1`.

Código em `web/lib/assistente/` e `web/app/api/mcp/`, textos em `web/messages/assistente/`, testes em `web/test/mcp/`: um deles compara, frase por frase e nos três idiomas, a saída da ferramenta com a da tela; outro garante que nenhuma resposta traz as palavras técnicas que a tela principal evita, nem os segredos de demonstração.

## Audite a foto você mesmo, no terminal

Qualquer pessoa confere, só com dados públicos, que a raiz publicada no contrato é a da foto que o site usa. Não precisa de chave, de carteira nem de Foundry, só de Node 22 ou mais novo:

```bash
git clone https://github.com/murilozgodoy/hacklab_glina.git && cd hacklab_glina
npm install
cp .env.example .env          # traz os endereços da Sepolia e RPCs públicos; nenhuma chave
npm run auditar-raiz -w scripts -- 1
```

Tem de terminar em `APROVADA`: a raiz recalculada é a publicada no contrato `Cadeados`, e as linhas da foto batem com as refeitas a partir dos saldos e dos cadeados. Em 01/12, num clone limpo: 28 de 28 linhas iguais.

## Como reproduzir o extrato, a foto e a auditoria

Os contratos, as carteiras de teste, as movimentações e os cadeados foram criados pelo script de setup (`scripts/setup.ts`; as variáveis estão no `.env.example` e no cabeçalho do script). Numa rede local: `anvil` num terminal e `npm run setup:anvil -w scripts` em outro. Numa rede de teste pública: `npm run setup -w scripts -- --gerar-semente` uma vez e depois `npm run setup -w scripts -- --confirmo-rede 11155111`. Ele pode rodar de novo à vontade: continua de onde parou e não repete transação.

Com os contratos publicados e o `.env` preenchido (ver `.env.example`):

```bash
npm run indexador -w scripts                  # lê eventos, saldos e cadeados; grava web/public/cache.json
npm run snapshot -w scripts                   # ensaio: mostra a foto do dia e não publica nada
# publicar: grava web/public/fotos/<id>.json, publica a raiz e, com o preço e o câmbio (fictícios), o valor da foto
PRECO_COTA_USD6=10200000 CAMBIO_BRL_POR_USD6=5000000 npm run snapshot -w scripts -- --publicar
npm run auditar-raiz -w scripts -- 1          # recalcula a raiz da foto 1 e compara com o contrato
```

A ordem completa, depois de publicar os contratos e criar as carteiras: `indexador`, `snapshot` (ensaio), `snapshot -- --publicar`, `auditar-raiz` e `indexador` de novo (para o cache trazer o preço da foto). O passo a passo para a rede de teste, com o que conferir em cada saída e o que fazer se algo parar no meio, está em [`docs/entrega/rodar-na-sepolia.md`](docs/entrega/rodar-na-sepolia.md). Numa rede local (chainId 31337), o indexador lê só até o bloco confirmado: use `CONFIRMACOES=1` e espere um bloco entre cada passo.

- **O indexador** tenta o RPC principal e depois o de reserva. Se a leitura falha, não grava nada. Rodar de novo continua de onde parou. Antes de gravar, confere o histórico com o contrato, no mesmo bloco: a soma dos saldos tem de ser o total de cotas (`totalSupply`), e o bloqueio e os papéis têm de ser os que o contrato responde. Se não fechar (bloco inicial errado, RPC que devolveu a lista incompleta), não grava. Endereço de outro contrato também é recusado.
- **O snapshot** só publica com `--publicar`, porque uma foto publicada não se corrige. Entram na foto as carteiras com cadeado registrado, saldo maior que zero e sem bloqueio, até 256. Antes de publicar, ele exige que o bloco da foto seja final na rede, relê da rede o total de cotas e o saldo, o cadeado e o bloqueio de cada carteira, confere se quem assina tem o papel nos dois contratos e ensaia as duas transações. Se parar depois de enviar uma transação, diz em que ponto parou e não apaga nada; rodado de novo, termina só o que faltou.
- **A auditoria** pode ser feita por qualquer pessoa, só com dados públicos. Ela recalcula a raiz e confere o número da foto, o bloco, a quantidade de linhas e a data do arquivo com o contrato. O snapshot guarda ao lado de cada foto o cache usado (`web/public/fotos/<id>.cache.json`); com ele, a auditoria também refaz a foto a partir dos saldos e dos cadeados e compara linha a linha.

Sem contratos publicados, dá para ver o formato dos dados com os arquivos de desenvolvimento: `npm run dev-foto -w scripts` e `npm run dev-cache -w scripts`.

## Testes e resultados

Conferidos em 04/12/2026, no Linux (WSL), com Anvil e Foundry instalados.

| Onde | Comando | Resultado |
| --- | --- | --- |
| Núcleo (TypeScript) | `cd contracts && forge build`, depois `npm test -w nucleo` | 791 de 791 no Linux. Num Mac sem Anvil, os que pedem um Anvil ficam pulados |
| Scripts: setup, indexador e transporte de RPC (TypeScript) | `npm test -w scripts` | 268 de 268 no Linux (WSL). No macOS, 3 testes da trava do setup falham porque leem `/proc`, que só existe no Linux |
| Site (TypeScript) | `npm test -w web` | 502 passam e 13 ficam pulados: 5 da conferência ao vivo, que rodam só com uma rede local preparada, e 8 que só valem para catálogo de idioma vazio |
| Contratos (Solidity) | `cd contracts && forge test` | 209 de 209 |
| Circuito (Noir) | `cd circuits && nargo test` | 40 de 40 |

Entre os testes do núcleo, estes são os do motor de dados (contagem de 01/12):

| Arquivo | O que confere | Resultado |
| --- | --- | --- |
| `saldos.test.ts` | saldo pelos eventos; zero diferente de carteira sem eventos; evento repetido; vários eventos no mesmo bloco | 20 de 20 |
| `tradutor.test.ts` | uma frase por tipo de evento, em português; um selo para cada parte; quantidade exata; tentativas recusadas; catálogo sem palavras técnicas | 36 de 36 |
| `anomalias.test.ts` | cada tipo de anomalia, e a história normal sem nenhuma | 16 de 16 |
| `eventos.test.ts` | faixas de blocos, bloco finalizado (e se ele veio da rede ou da margem fixa), sem duplicar, RPC fora do ar como erro | 25 de 25 |
| `indexar.test.ts` | saldo, cadeado e preço lidos no mesmo bloco; rede errada, endereço sem contrato, endereço de outro contrato e consulta que falha como erros distintos; histórico que não fecha com o contrato (bloco inicial errado, lista de eventos incompleta, cache anterior furado, bloqueio ou papel diferente) não vira cache; aviso de até onde leu; histórico do valor da cota | 22 de 22 |
| `historico-valor.test.ts` | publicações e correções do valor da cota em ordem, com a data da publicação na correção; continuar sem repetir; histórico que não fecha com o valor atual de cada foto é acusado | 7 de 7 |
| `cache.test.ts` e `dev-cache.test.ts` | formato do `cache.json`; divergência proposital detectada | 13 de 13 |
| `snapshot.test.ts` | foto só com cadeado e saldo; 257 cadeados recusados; foto adulterada reprovada; carteira bloqueada fora; arquivo com número, bloco, linhas ou data diferentes do contrato reprovado; saldo divergente em qualquer carteira recusa a foto | 23 de 23 |
| `conferir-cache.test.ts` | o cache relido da rede no bloco da foto: carteira com cotas que não está no cache, saldo, cadeado ou bloqueio diferentes; consulta que falha não vira "está igual" | 4 de 4 |
| `tentativas.test.ts` | lista de tentativas recusadas conferida campo a campo | 3 de 3 |
| `papeis.test.ts` | quem pode emitir, bloquear e administrar, pelos eventos de papéis | 4 de 4 |
| `registro-local.test.ts` e `catalogo-comprovante.test.ts` | memória de quem verifica; textos das telas do comprovante completos e sem jargão | 12 de 12 |
| `eventos.anvil.test.ts` | os três contratos de verdade numa rede local (abaixo) | 10 de 10 |
| `comandos.anvil.test.ts` | os comandos do indexador, do snapshot e da auditoria, rodados de verdade numa rede local (abaixo) | 13 de 13 |

**Com os contratos de verdade, numa rede local.** O teste `eventos.anvil.test.ts` publica o `CotaToken`, o `Cadeados` e o `ValorCota` deste repositório no Anvil e faz o ciclo inteiro: emissão com e sem referência, transferência, transferência para si mesmo, bloqueio, tentativa recusada, desbloqueio e resgate. Depois indexa, monta a foto, publica a raiz e o preço, corrige o preço e roda a auditoria. Confere, entre outras coisas, que o saldo reconstruído é igual ao `balanceOf` (2 de 2 carteiras), que a auditoria aprova a foto publicada e que reprova uma cópia com um saldo trocado. Sem `anvil` e `forge` instalados, esse teste é pulado.

**Os comandos que publicam, rodados de verdade.** O teste `comandos.anvil.test.ts` roda `scripts/indexador.ts`, `scripts/snapshot.ts` e `scripts/auditar-raiz.ts` como quem opera rodaria, contra os três contratos numa rede local. Cada caso veio de um defeito achado por uma revisão independente em 01/12 (11 defeitos, 3 deles capazes de publicar uma foto errada, todos corrigidos: 9 no mesmo dia e os 2 que tinham ficado em parte, a leitura da lista de carteiras da estrutura e dois testes fracos, logo depois). O que ele confere: bloco inicial errado, endereço trocado e lista de tentativas malformada não gravam cache; cache com um saldo trocado à mão, cache lido além do bloco final, falta de preço e chave sem o papel no `ValorCota` não publicam nada; transação enviada e não confirmada a tempo não apaga a foto, e a rodada seguinte publica só o valor que faltou, sem publicar uma segunda foto; a auditoria aprova as 2 fotos publicadas (7 de 7 linhas iguais em cada uma) e reprova 3 de 3 cópias com bloco, data ou número trocados. A chave de teste nunca aparece na saída. Na Sepolia, os três rodaram em 01/12 (abaixo).

**As telas num navegador de verdade.** Os roteiros clicam nas telas num Chromium sem janela, com largura de celular, contra o build de produção do site (pasta `web/testes-navegador/`, fora do `npm test`). O navegador fica numa pasta fora do repositório: `web/testes-navegador/preparar-navegador.sh <pasta>` instala o Playwright e o Chromium lá, sem `sudo`, e diz como rodar cada roteiro. Na última rodada, em 02/12, à noite, os quatro passaram no build local lendo a rede de teste (40 de 40, 8 de 8, 15 de 15 e 16 de 16, este último o `auditar-e-fraudar.mjs`):

| Roteiro | O que faz | Resultado |
| --- | --- | --- |
| `ciclo-comprovante.mjs` | pedido (em `/pedir`), comprovante e conferência com os dados de desenvolvimento; comprovante com um caractere trocado; comprovante colado no meio de uma mensagem; saldo abaixo do pedido; "mais de R$ 1.000.000"; outro navegador sem o pedido; pedido com o valor trocado; valor digitado com centavos; fonte fora do ar; recarregar e trocar o idioma; **comprovante gerado com a rede desligada** depois de aberto o pedido, sem nenhum pedido de rede tentado, e confirmado por quem pediu; nenhum pedido de rede com carteira ou segredo | 40 de 40 |
| `jornada-do-extrato.mjs` | do botão do extrato ao "confirmado", sem colar nada: o botão leva a carteira depois do `#`, um toque em "Continuar" abre o pedido já preenchido, a carteira do extrato continua escolhida | 8 de 8 |
| `consulta-do-extrato.mjs` | a consulta do extrato, no celular e no computador, só com os dados da rede de teste: campo de endereço no alto; a conta de exemplo só preenche o campo; "Ver o extrato" troca o resultado na mesma página, sem recarregar; o passo de "Como a cota funciona" com a carteira consultada e a movimentação em evidência; seta de cada linha dentro da linha | 28 de 28 |
| `pedido-de-comprovacao.mjs` | o pedido de comprovação por WhatsApp e e-mail (`/pedir`): mensagens prontas, link que o WhatsApp não quebra, contato que não vai a servidor, comprovante devolvido pelo mesmo canal, pedido já usado e pedido vencido dos dois lados | 15 de 15 |
| `rede/rodar.sh` | o mesmo ciclo com as telas lendo os três contratos de verdade numa rede local, com a foto e a raiz publicadas pelo snapshot; RPC fora do ar | 13 de 13, mais o caso do RPC fora do ar |

**Na demo publicada.** Com `DADOS=rede`, os roteiros rodam contra o site lendo os contratos (`web/testes-navegador/dados-do-site.mjs` acha as carteiras de exemplo e a data da foto mais recente). Na versão final, contra https://hacklab-glina.vercel.app, lendo a Sepolia:

| Roteiro | 04/12 | 05/12, antes da entrega |
| --- | --- | --- |
| `consulta-do-extrato.mjs` | 28 de 28 | 28 de 28 |
| `jornada-do-extrato.mjs` (do extrato ao confirmado) | 8 de 8 | 8 de 8 |
| `ciclo-comprovante.mjs` | 40 de 40 | 40 de 40 |
| `pedido-de-comprovacao.mjs` (WhatsApp e e-mail) | 15 de 15 | 15 de 15 |
| `auditar-e-fraudar.mjs` | 16 de 16 | 16 de 16 |
| `assistente.mjs` | 52 de 53: a conferência que falhou, o endereço do conector em espanhol, passou 3 de 3 ao ser repetida | 53 de 53 |

Em 04/12, o comprovante (19.692 caracteres) foi gerado em 1,8 segundo, com grupo de anonimato de 18 cadeados. Dos 697 pedidos de rede, nenhum levou carteira ou segredo, nem no endereço nem no corpo das chamadas ao RPC, e nenhum saiu do site além dos dois RPCs públicos.

<details>
<summary>Rodadas anteriores contra a demo (01/12 e 02/12)</summary>

Em 01/12, contra https://hacklab-glina.vercel.app, lendo a Sepolia: `ciclo-comprovante.mjs` 36 de 36 e `jornada-do-extrato.mjs` 6 de 6. O ciclo ganhou depois dois passos (outro link aberto na mesma aba troca o resultado; o atalho `#conteudo` não recarrega) e passou a ter 38 conferências. Depois da integração do pedido por WhatsApp e e-mail (01/12, tarde), os três roteiros rodaram de novo contra a demo, lendo a Sepolia: ciclo 38 de 38, jornada 6 de 6 e `pedido-de-comprovacao.mjs` 15 de 15. Na `/cota` da carteira de aportes, as 11 movimentações mostravam o selo e o link do registro original sem abrir nada. **Em 02/12, depois do redesenho das telas** (o pedido passou a nascer em `/pedir`, e `/verificar` só confere), os roteiros foram atualizados e rodaram de novo contra a demo, lendo a Sepolia: ciclo 37 de 37, jornada 8 de 8, `pedido-de-comprovacao.mjs` 15 de 15 e `auditar-e-fraudar.mjs` 16 de 16. O ciclo perdeu uma conferência: a tela `/pedir` não traz de volta o último pedido quando a página é recarregada, como o `/verificar` antigo fazia. No extrato novo, a linha fechada mostra o título, a hora e a quantidade; a frase e o link do registro original aparecem depois de um toque na linha. **Comprovante sem rede (02/12, noite):** ao abrir o pedido, a tela guarda a foto pública já conferida e carrega o motor; depois disso, "Gerar comprovante" funciona com a internet desligada. Contra a demo, lendo a Sepolia, com a foto 2: ciclo 40 de 40, e gerar sem rede não tentou nenhum pedido de rede.

</details>

**Acessibilidade.** O axe-core (WCAG 2.1 A e AA) rodou na demo publicada, num navegador de 390 px, em 6 páginas (inicial, extrato com e sem carteira, `/provar`, `/verificar`, `/pedir`) e em 5 estados de uso (pedido pronto, pedido aberto, comprovante pronto, "Confirmado" com os detalhes abertos, extrato com os detalhes abertos). Em 01/12: 0 problemas, depois de corrigir o único achado, o nome acessível do seletor de idioma. A ferramenta (licença MPL-2.0) ficou só na pasta temporária, fora do projeto.

Medido nesses testes: comprovante de 19.692 caracteres, gerado em 1 a 2 segundos num computador. No modo de rede, a página só chama `eth_chainId` e `eth_call` no RPC, e nenhuma chamada leva carteira, segredo ou cadeado.

**Leitura na rede de teste, só para conferência.** `npm run conferir-leitura -w scripts` lê eventos pelos dois RPCs públicos, sem chave e sem transação. Em 01/12, com um contrato ERC-20 público da Sepolia, as duas fontes devolveram os mesmos 1.163 eventos, parando no bloco finalizado (72 blocos atrás da ponta). No mesmo dia, uma consulta de estado em bloco antigo (`totalSupply` de um contrato público) foi respondida pelo publicnode no bloco final e em 200 blocos atrás, e recusada em 1.000 blocos atrás; o thirdweb respondeu até 100.000 blocos atrás. O indexador e o snapshot leem o estado no bloco final, que os dois RPCs respondem.

**O indexador com os contratos deste projeto na Sepolia, só lendo (01/12).** Rodado logo depois do setup, sem chave e sem gravar nada no site: 87 eventos, 35 carteiras com saldo igual ao do contrato (35 de 35), soma dos saldos igual ao total de cotas, 30 cadeados, 5 de 5 tentativas recusadas, 3 de 3 papéis iguais aos do setup. Com o preço e o câmbio fictícios da demo, 28 carteiras entram na foto, 18 delas com pelo menos R$ 60 mil e 9 com mais de R$ 1 milhão, os mesmos números da conferência do setup. O ensaio mostrou um defeito, já corrigido: o RPC de reserva (thirdweb) recusa chamadas seguidas (HTTP 429, depois de umas 36 chamadas em 3,5 segundos, pedindo nova tentativa "em 0 segundos"), e o indexador e a releitura do snapshot falhavam com ele. Agora os três comandos esperam e repetem só nesse caso (`scripts/rpc.ts`, testado com um servidor local que imita o thirdweb), e com ele passaram 2 de 2 vezes cada, mais devagar (cerca de 40 segundos, contra 8 no publicnode). O terminal do indexador também diz se parou no bloco final informado pela rede ou na margem fixa.

**A foto 1 na Sepolia (01/12).** A foto 1 foi publicada pelo roteiro `docs/entrega/rodar-na-sepolia.md`: bloco 12249980, raiz `0x04ca7011c7ab175ef7c6a164221fce456a354ef1fe88145db45ab9abd56f5cc9`, 28 cadeados (ficaram fora 1 zerada, 5 sem cadeado e 1 bloqueada), 18 deles com pelo menos R$ 60 mil e 9 com mais de R$ 1 milhão. O preço da foto foi publicado com um erro de propósito (US$ 10,02) e corrigido para US$ 10,20, com o motivo, para a demo mostrar uma correção; o cache traz as duas versões em `historicoValor`. A auditoria, refeita só lendo a rede em outra máquina, aprovou: a raiz recalculada é a publicada e 28 de 28 linhas são iguais às refeitas a partir dos saldos e dos cadeados.

**Fora dos testes automáticos:** o time abriu e usou a demo em celular, e ela funcionou; os tempos de gerar e de conferir o comprovante não foram medidos em celular. O teste cronometrado com 5 pessoas leigas, planejado em `docs/entrega/teste-com-pessoas.md`, não foi feito; no lugar, houve o teste de uso com 5 pessoas, em sessões livres, sem roteiro fixo nem cronômetro (seção 9 desse arquivo).

## Limitações do extrato e da foto

- **"Em outra moeda" usa um câmbio de fora.** É a taxa de mercado do dia (Banco Central Europeu, ou a ExchangeRate-API se a primeira falhar), não o câmbio da gestora nem algo comprovado pela blockchain. O valor em reais do topo e o comprovante continuam usando o câmbio publicado pela gestora no contrato. Se as duas fontes falharem, a tela diz que não conseguiu, sem inventar valor.
- **O servidor vê o endereço consultado no extrato.** A tela `/cota` é montada no servidor, e a carteira vai no endereço da página, então fica nos registros de acesso da hospedagem (Vercel). A tela do comprovante não manda carteira nem segredo a servidor nenhum, mas quem lê esses registros poderia ligar os dois acessos do mesmo aparelho pelo IP.
- **A página não descobre sozinha as transações recusadas.** Uma tentativa recusada por bloqueio não deixa evento. Elas vêm de uma lista publicada pelo script de setup, com link para a transação no explorador, e por isso levam o selo 🟡.
- **A demo depende de terceiros:** a rede de teste, os dois RPCs públicos e a hospedagem. Se a rede não responder, a página mostra a cópia guardada, com a data.
- **O extrato mostra o que já é definitivo.** Eventos dos últimos minutos, acima do bloco finalizado, ficam de fora do cache.
- **"Carteira cadastrada" é uma regra nossa:** a que já recebeu emissão direta. O contrato não tem um cadastro de investidores.
- **A divergência de saldo não acontece com o contrato correto.** A detecção é demonstrada nos testes, com dados adulterados de propósito.
- **A foto vale para o bloco em que foi tirada,** não para agora. Carteira bloqueada não entra na foto, e a tela do extrato não oferece o comprovante a ela.
- **O contrato recusa movimentação de valor zero,** o que foge do padrão ERC-20. Foi de propósito, para ninguém gravar "enviou 0 cotas" no histórico de outra carteira.

## Time

Três pessoas, com a divisão registrada no ADR 0020 e na seção 5.1 do [`CLAUDE.md`](CLAUDE.md):

| Quem | O que fez |
| --- | --- |
| Gabriel Rosa | Contratos `CotaToken`, `Cadeados` e `ValorCota`; script de setup (carteiras, transações e cadeados); extrato (`/cota`) e explicador do ciclo da cota; árvore de Merkle em TypeScript e o teste cruzado com o circuito; conferência do saldo em dois RPCs; conector para assistentes |
| Murilo Godoy | Motor de dados (`nucleo/`): leitura de eventos, saldos, anomalias e tradutor; indexador e `cache.json`; foto do dia, publicação da raiz e `auditar-raiz`; telas `/provar` e `/verificar`; página `/auditar`; deploy |
| Nader Taha | Circuito do comprovante em Noir, conversão de reais para cotas e motor da prova no navegador; contrato `AprovacaoGestora`; `/pedir` (pedido por WhatsApp e e-mail); foto do dia automática; redesenho das telas; catálogos em inglês e espanhol |

Vídeo, página do projeto e conversas com pessoas de fora do time: os três.

## Licença

O código deste repositório está sob a licença MIT (arquivo [`LICENSE`](LICENSE)), em nome dos três integrantes do time: Gabriel Rosa, Murilo Godoy e Nader Taha.

Não estão sob essa licença, e seguem a de quem os fez: as bibliotecas instaladas (seção "Licenças: saída do verificador"), as bibliotecas em `contracts/lib/`, as imagens da Lina, que são da Glina, e os dois arquivos de parâmetros de criptografia em `web/public/crs/`. Os detalhes de cada um estão na tabela abaixo.

## Componentes de terceiros que não são pacotes

| Arquivo | O que é | Origem | Licença |
| --- | --- | --- | --- |
| `web/public/crs/bn254_g1.dat` (524.288 bytes, sha256 `d5701a8cefb13111ea71576314c1d5687c6f63efac8ef0f8055316f20d6fbaa0`) | Parâmetros públicos de criptografia (CRS): os primeiros 8.192 pontos, sem compressão | `crs.aztec-cdn.foundation`, os mesmos bytes que o `bb.js` baixa sozinho | Sem licença escrita. Parâmetros públicos de uma cerimônia (ADR 0024) |
| `web/public/crs/bn254_g2.dat` (128 bytes, sha256 `01797bfc4de5a96f0e516a9ea4537d18786dc30cb991aca4274c95822b69c32f`) | Idem, ponto G2 | Idem | Idem |
| `noir-lang/poseidon` v0.4.0 | Poseidon2 do circuito, baixado pelo `nargo` | github.com/noir-lang/poseidon | Apache-2.0 |
| Foundry 1.10.1 (`forge`, `anvil`, `cast`) | Ferramentas para compilar, testar e publicar os contratos; não vão no site | github.com/foundry-rs/foundry | MIT ou Apache-2.0 (os dois arquivos estão no repositório) |
| `nargo` 1.0.0 | Compilador e testes do circuito; não vai no site | github.com/noir-lang/noir | MIT ou Apache-2.0 (idem) |
| `bb` 6.0.0 (Barretenberg) | Ferramenta que gera e confere provas fora do navegador; no site vai o `@aztec-foundation/bb.js` (MIT) | github.com/AztecProtocol/aztec-packages, pasta `barretenberg` | Apache-2.0 |
| `web/public/lina/*.webp` (6 imagens, 75.014 bytes no total) | A Lina, personagem da Glina, no explicador da página inicial | Kit oficial dos participantes do Hacklab Glina 2026 (`Lina_kit_Hacklab_Glina.zip`, sha256 `f8edc2076a282d2c23f98f13afb3958dde50630db8a07f724b2eff8edf99e005`) | Não é código aberto e **não está sob a licença MIT deste repositório**. O kit permite usar a Lina no projeto do Hacklab, mantendo as proporções e as cores |

**Serviços de fora que a página chama (só a `/cota`, no bloco "Em outra moeda").** O preço da cota e o saldo vêm sempre do contrato; só a conversão do dólar para a moeda escolhida vem de fora. Nenhum pedido leva a carteira nem a página de origem (`referrerPolicy: no-referrer`, sem cookie):

| Serviço | O que dá | Termos |
| --- | --- | --- |
| [Frankfurter](https://frankfurter.dev) (`api.frankfurter.dev`), fonte principal | Taxas de referência do Banco Central Europeu, publicadas nos dias úteis | Serviço gratuito, sem chave; código aberto (MIT) |
| [ExchangeRate-API](https://www.exchangerate-api.com) (`open.er-api.com`), reserva | Taxas atualizadas uma vez por dia | Plano aberto, sem chave; pede o crédito "Rates By Exchange Rate API", que a tela mostra quando usa esta fonte |

A Lina não é do time. Usamos 6 das 10 poses do kit, reduzidas para WebP, sem cortar nem mudar proporções ou cores; os detalhes estão em `web/public/lina/ORIGEM.txt`.

## Dados fictícios

Tudo é fictício e roda só em rede de teste. As carteiras de exemplo da Sepolia, com os segredos de demonstração de cada uma, estão em `web/public/exemplos.json`: esses segredos vão embutidos no site de propósito, para a banca gerar um comprovante sem instalar nada, e só foram publicados depois de os cadeados estarem registrados na rede. Preço da cota, câmbio, motivos de bloqueio e referências de pagamento também são fictícios, publicados por nós no papel de gestora. As datas são as reais da rede de teste: a história foi gravada na semana do evento.

A demo publicada lê os contratos da Sepolia. Só no modo de desenvolvimento, sem os endereços dos contratos configurados, as telas leem os arquivos de `web/public/dev/` (gerados por `scripts/dev-foto.ts` e `scripts/dev-cache.ts`): um histórico inventado, com transações, endereços de contrato e hashes que não existem na rede, e segredos de demonstração de carteiras de exemplo.

## Licenças: saída do verificador

`npx license-checker --summary`, em 02/12/2026 e de novo em 05/12/2026 (mesmo resultado), no Linux, já com os três pacotes do conector (`@modelcontextprotocol/server` e `core`, Apache-2.0, e `zod`, MIT):

```
├─ MIT: 92
├─ Apache-2.0: 12
├─ UNLICENSED: 5
├─ (MIT OR Apache-2.0): 3
├─ BSD-3-Clause: 2
├─ (MIT AND Zlib): 2
├─ ISC: 2
├─ Apache-2.0 AND MIT: 1
├─ CC-BY-4.0: 1
├─ BlueOak-1.0.0: 1
└─ 0BSD: 1
```

**Não há GPL, AGPL, LGPL nem MPL.** O que não é licença permissiva comum, um por um:

| Pacote | Licença | Situação |
| --- | --- | --- |
| `@hacklab/nucleo`, `@hacklab/scripts`, `@hacklab/web` e os dois de `vendor/` | aparecem como `UNLICENSED` | São os pacotes deste repositório, marcados como privados |
| `caniuse-lite` | CC-BY-4.0 | Tabela de dados de navegadores, usada pelo `next` na compilação |
| `graceful-fs` | BlueOak-1.0.0 | Licença permissiva |

**Dois pacotes foram retirados da instalação por causa da licença** (`docs/adr/0018`):
- o `sharp`, que o `next` pede para otimizar imagens e que traz a libvips (LGPL-3.0-or-later). O projeto não usa essa função;
- o `lightningcss` (MPL-2.0), que a ferramenta de testes pede e os testes não usam.

No lugar deles há dois pacotes vazios em `vendor/`. Com isso, os testes, o build do site e o ciclo do comprovante no navegador continuam passando. Na Vercel, o primeiro deploy (01/12) instalou e fez o build; a mesma instalação, refeita num clone limpo dentro de `web/`, usa os pacotes vazios, sem a libvips (ADR 0018).

## Uso de IA

O time usou o Claude Code (Anthropic) no desenvolvimento e o ElevenLabs para a voz da Lina no vídeo. No site, nenhuma IA gera texto nem calcula números: as frases vêm de modelos fixos e testados. Há um conector opcional (protocolo MCP, código nosso) que entrega essas mesmas frases ao assistente de IA que o usuário escolher; o nosso servidor não chama nenhum modelo, e o que o assistente responde é gerado na conta do usuário, fora do que entregamos.

**Quem decide é o time.** A IA escreveu código, testes e documentação sob a nossa direção, e revisou o trabalho como auditora. As ideias, as decisões e a palavra final são nossas, e cada decisão tem um registro em [`docs/adr/`](docs/adr/README.md). Discordamos da IA muitas vezes. Alguns exemplos:

- **Chatbot.** A IA tende a propor um chatbot dentro do site. Recusamos: uma IA que escreve números pode inventar (ADR 0016). No lugar, fizemos um conector aberto (MCP), que entrega as frases já testadas ao assistente que a pessoa escolher (ADR 0027).
- **Servidor de repasse.** Um serviço para levar o pedido e o comprovante chegou a ser feito e foi retirado no mesmo dia: sem servidor, a promessa de privacidade fica literal (ADR 0012).
- **Menos é mais.** Deixamos de fora a certidão da cota e o verificador on-chain, para a base ficar bem feita (ADR 0019).
- **Telas.** O extrato e a consulta foram redesenhados depois de o time usar a demo como um investidor usaria.

O que a IA fez, por parte:


- **Conector para assistentes e página `/assistente` (Gabriel):** código e testes escritos com o Claude Code, com os testes antes do código, em sessões paralelas coordenadas por uma sessão principal. A sessão principal leu o trecho que corta o contato do link do pedido e conferiu o build de produção antes de gravar.

- **Telas `/provar` e `/verificar` (Murilo):** escritas com o Claude Code sobre a lógica do comprovante que já estava testada, e conferidas num navegador sem janela, com capturas de tela. Uma sessão independente do Claude revisou as telas tentando quebrar e achou 18 defeitos, todos corrigidos; o mais sério fazia um valor digitado com centavos virar cem vezes maior.
- **Motor de dados, indexador, snapshot, auditoria e esta parte do README (Murilo):** código e testes escritos com o Claude Code, com os testes antes do código. Duas sessões independentes do Claude, sem o histórico de quem escreveu, revisaram o trabalho tentando quebrar; uma delas achou 9 pontos, dos quais 6 foram corrigidos. Uma terceira sessão independente tentou quebrar o indexador, o snapshot e a auditoria numa rede local, antes de eles rodarem na rede de teste, e achou 11 defeitos; todos foram corrigidos, com teste: 9 no mesmo dia e os 2 restantes (a leitura da lista de carteiras cadastradas e dois testes fracos) logo depois. As decisões de interface e de produto foram tomadas pelo time e estão em `docs/adr/`.
- **Vídeo:** produzido com o Claude, por meio de uma skill de vídeo, a partir do roteiro e do planejamento feitos pelo time (`docs/entrega/roteiro-do-video.md`), e refinado com o retorno de quem viu a demo. A voz da Lina é sintética, gerada com o ElevenLabs, e o vídeo avisa isso no rodapé.
- **Traduções (Nader e Murilo):** os catálogos em inglês e espanhol do site e os resumos em inglês e espanhol no topo deste README foram gerados com o Claude a partir do texto em português, seguindo o glossário do projeto (`CLAUDE.md`, seção 4.9). Nos catálogos, um teste confere que os três idiomas têm as mesmas chaves e os mesmos parâmetros; em 04/12, uma segunda passada de revisão, também feita com o Claude, corrigiu 13 pontos no inglês e 24 no espanhol (o principal: "conta", no sentido de cálculo, tinha virado "cuenta"). Não houve revisão humana linha a linha.

## Fontes

- Edital nº 01/2026 do Hacklab Glina, versão 2, revisada em 30/11/2026: https://www.hacklabglina.com/assets/docs/Edital_Hacklab_Glina_2026.pdf
- Site do evento, com o enunciado e os recursos do desafio D-5: https://www.hacklabglina.com/#desafios
- Catálogo dos desafios: https://www.hacklabglina.com/assets/docs/desafios-v3.pdf?v=2
- Guia oficial do D-5: https://www.hacklabglina.com/assets/recursos/05-guia.md
- Kit da Lina: https://www.hacklabglina.com/assets/img/lina/Lina_kit_Hacklab_Glina.zip
- ERC-20 (EIP-20): https://eips.ethereum.org/EIPS/eip-20
- OpenZeppelin Contracts 5.x, controle de acesso: https://docs.openzeppelin.com/contracts/5.x/access-control
- Semaphore, inspiração do padrão do comprovante: https://semaphore.pse.dev/
- IBGE, PNAD Contínua 2025, características dos domicílios (domicílios alugados): https://agenciadenoticias.ibge.gov.br/pt/agencia-noticias/46449-domicilios-alugados-cresceram-mais-de-50-desde-2016.html. Os números foram lidos na reprodução do portal Bora Investir, da B3: https://borainvestir.b3.com.br/noticias/casa-alugada-e-a-principal-opcao-de-moradia-para-o-brasileiro-mostra-ibge/
- ANBIMA e Datafolha, Raio X do Investidor Brasileiro, 9ª edição (23/04/2026): https://www.anbima.com.br/pt_br/noticias/anbima-lanca-a-nona-edicao-do-raio-x-do-investidor-brasileiro-36-da-populacao-aplica-em-produtos-financeiros.htm
- Resolução CVM 30/2021, art. 12 (investidor qualificado) e Lei 8.245/1991, art. 37, IV (garantias de locação), citadas nos casos de uso.

O contexto completo do projeto (o que o desafio pede, as decisões e as interfaces) está em [`CLAUDE.md`](CLAUDE.md), e cada decisão tem um registro em [`docs/adr/`](docs/adr/README.md).

## Créditos

- **Lina:** personagem da Glina, do kit oficial do evento. Não é do time e não está sob a licença deste repositório.
- **Semaphore:** o comprovante segue o mesmo padrão (compromisso de identidade, árvore de Merkle e marca de repetição). É inspiração, não dependência: nenhum código do Semaphore está aqui.
- **Guia oficial do D-5:** o exemplo da leitura em duas camadas ("Você recebeu 100 cotas emitidas neste contrato", que abre o registro original) vem dos recursos do desafio.
