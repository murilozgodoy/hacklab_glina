# Página do projeto: textos da aba "Meu projeto" (rascunho)

Rascunho do Nader (B), de 30/11/2026. **Blocos de texto revistos pelo Murilo (C) em 01/12/2026**, com a `main` no commit `9528a5d`. Números de teste conferidos em 01/12: núcleo 596 de 596, site 98 de 98, contratos 192 de 192, circuito 39 de 39.

**Estado: não publicar ainda.** Vários trechos descrevem o que foi decidido construir e ainda não existe. A lista está na seção 6.

Como usar:
- Cada bloco de texto abaixo é um campo do formulário, pronto para copiar e colar. Os blocos são texto puro, sem Markdown, porque não sabemos se a plataforma formata.
- Todo trecho `[PENDENTE Pn: ...]` ainda não é fato. Antes de colar, troque pelo dado real ou corte a frase. O `Pn` aponta para a seção 6.
- Informação falsa ou incompleta desclassifica (Edital, item 18.1). Na dúvida, corte.
- O texto final vai para o Google Docs do time, e uma pessoa só cola na plataforma (seção 2.3 do `CLAUDE.md`).
- Os limites de 1.500 e de 15.000 caracteres vieram da live, não do Edital. Conferir na plataforma (P16).

---

## 1. Nome do projeto: PENDENTE (P1)

O time ainda não decidiu. Não pode ser "Cota Clara": um time do D-5 e um do D-2 já usam. Pela live, o nome do projeto é igual ao nome do time.

| Proposta | Por quê |
| --- | --- |
| **Selo e Cadeado** | Junta as duas imagens do projeto na ordem certa: o selo de cada frase do extrato (o produto) e o cadeado do comprovante (a continuação). Não tem palavra técnica e não começa com "Cota", então não se confunde com os outros times. |
| **Extrato Honesto** | Diz a promessa central do extrato: cada frase conta o que a blockchain prova e o que ela não prova. Põe o produto no nome, mas não cita o comprovante. |
| **Prove sem Mostrar** | É o título de trabalho do time e explica o diferencial em três palavras. Dois riscos: põe o comprovante na frente do extrato, e "prove" fica perto de "prova", palavra que decidimos não usar na tela principal. |

Recomendação desta sessão: "Selo e Cadeado". Antes de fechar, conferir na galeria do evento se nenhum time usa o nome escolhido.

---

## 2. Resumo

**Total em 01/12, 13h07: 1.503 caracteres com os 3 marcadores `[PENDENTE]`; 1.351 sem eles.** O limite informado na live é 1.500. Com os marcadores o texto passa do limite; sem eles cabe, com folga de 149 caracteres para o nome e o resultado do teste com pessoas. Contar de novo antes de colar.

```text
O investidor não sabe o que a cota tokenizada representa, como ela nasce, muda de mão e é resgatada, nem como conferir isso sozinho em uma rede pública. O registro é público, mas está escrito em código.

[PENDENTE P1: nome] é a página "verifique sua cota". Ela lê o saldo e as movimentações de um contrato em rede de teste e conta a história em frases simples e datadas, com link para a transação original. Cada parte da frase leva um selo: comprovado pela blockchain, informado pela gestora ou não foi possível confirmar. A página diz o que o registro não prova (pagamento, lastro, rendimento) e avisa quando um dado falta ou não bate.

A continuação: comprovar patrimônio sem mostrar o extrato. Quem vai alugar ou financiar imóvel mostra que tem pelo menos R$ 60 mil em cotas numa data, sem revelar a carteira, o saldo exato nem o histórico. O comprovante é gerado no próprio aparelho, e quem pediu confere contra o registro público, sem carta da gestora. A técnica já existe; o novo é levá-la ao investidor comum.

Evidência: [PENDENTE P8: x de 5 pessoas com mais de 50 anos entenderam o extrato; x de 5 geraram o comprovante sozinhas]. Testes automatizados: 732 de 732 na lógica, 192 de 192 nos contratos, 39 de 39 nas regras do comprovante. Gerar o comprovante leva de 69 a 136 ms no Chrome de um notebook [PENDENTE P7: celular].

Limites: rede de teste e dados fictícios. O comprovante mostra patrimônio, não renda. Não prova lastro, pagamento nem quem é a pessoa, e só cobre as cotas deste fundo.
```

Notas para o time:
- A primeira frase é o problema nas palavras do Edital (Anexo I), como está na seção 3.1 do `CLAUDE.md`. Conferir a redação no PDF antes de publicar (P16).
- "De 69 a 136 ms" junta as duas medidas do Chrome: de 69 a 77 ms com 8 threads e de 120 a 136 ms com uma.
- O resumo não usa palavra técnica. Os outros casos de uso (garantia de empréstimo e investidor qualificado) ficaram nos detalhes, por falta de espaço.
- Os números de testes são os da `main` de 01/12, 13h55, depois da integração do PR 41 (P14). Medir de novo na versão final.
- O marcador `[PENDENTE P3]` do segundo parágrafo saiu em 01/12: a demo publicada lê a rede de teste.

---

## 3. Links: PENDENTE

| Campo | Estado | O que falta |
| --- | --- | --- |
| Vídeo (até 3 minutos) | PENDENTE (P9) | Gravar pelo roteiro da seção 14 do `CLAUDE.md`, com legendas, mostrando a demo de verdade. Subir como não listado no YouTube, nunca privado, e abrir em aba anônima. Na quarta à noite entra um vídeo rascunho para garantir o selo "Projeto enviado"; na sexta ele é trocado pelo final. Sem link neste campo, o selo não aparece. |
| Repositório público | https://github.com/murilozgodoy/hacklab_glina | Abre sem login (conferido em 01/12). README com os 11 itens da seção 15, ADR 0018 conferido na Vercel, nenhuma chave nem `.env` no histórico. Arquivo `LICENSE` (MIT, em nome dos três integrantes) na raiz desde 01/12. |
| Demo | https://hacklab-glina.vercel.app | No ar desde 01/12 (Vercel, raiz `web/`, lendo a Sepolia). Conferido em 01/12: todas as páginas abrem sem login; isolamento só em `/provar`, `/verificar` e `/diagnostico`; ciclo do comprovante 36 de 36 e jornada do extrato 6 de 6 num navegador de verdade. Falta: celular, link no WhatsApp, e congelar o deploy na sexta às 20h. |

---

## 4. Detalhes do projeto

**Total em 01/12, 17h34: 15.204 caracteres com os 6 marcadores `[PENDENTE]`; 14.874 sem eles.** O limite informado na live é 15.000. Os endereços dos contratos já estão no texto. Sem os marcadores sobram 126 caracteres para o endereço da demo e o resultado do teste com pessoas: se faltar espaço, encurtar a lista de testes. Contar de novo antes de colar.

```text
O QUE FAZ

O problema. O investidor não sabe o que a cota tokenizada representa, como ela nasce, muda de mão e é resgatada, nem como conferir isso sozinho em uma rede pública. O registro é público, mas está escrito em código. E quem precisa provar patrimônio hoje manda o extrato inteiro.

O projeto tem duas partes. A primeira é o produto. A segunda é a continuação dela.

1. O EXTRATO: a página "verifique sua cota"
- A pessoa toca numa carteira de exemplo ou digita um endereço.
- A página lê o saldo e os eventos do contrato na rede de teste e monta uma linha do tempo em português simples: emissão, transferência, bloqueio, desbloqueio e resgate, em ordem, com data, quantidade e contraparte.
- Cada frase tem o link "ver registro original", que abre a transação no explorador da rede.
- Cada parte da frase leva um selo. Em "Sua carteira foi bloqueada", o fato sai comprovado e o motivo sai informado pela gestora:
  . Comprovado pela blockchain: o próprio contrato garante. Vale para saldo e movimentações.
  . Informado pela gestora: a gestora publicou e a blockchain só guardou. Vale para preço da cota, câmbio, motivo de bloqueio e valor em reais. Estar gravado não torna a informação verdadeira.
  . Não foi possível confirmar: algo falta ou não bate.
- A página separa o que o registro prova (a carteira tem as cotas, e por onde elas passaram) do que ele não prova (que houve pagamento, que o fundo tem lastro, quanto vai render).
- Dados ausentes ou inconsistentes aparecem e são explicados: emissão sem referência de pagamento, cotas vindas de endereço desconhecido, saldo que não bate com o histórico, tentativa recusada em carteira bloqueada, evento repetido, valor da cota desatualizado ou corrigido. Saldo zero e erro de consulta são respostas diferentes.
- A página mostra quem pode emitir, bloquear e administrar as cotas. A página inicial explica como a cota nasce, muda de mão e é resgatada.

2. O COMPROVANTE: mostrar patrimônio sem mostrar o extrato
No fim do extrato há o botão "Comprovar meu patrimônio sem mostrar meu extrato". Exemplo: a Maria, de 55 anos, vai alugar um apartamento e a imobiliária pede prova de reserva.
- A imobiliária escolhe o motivo (aluguel) e o valor (pelo menos R$ 60 mil) e manda um link de pedido.
- A Maria abre o link. O navegador dela confere se o pedido é coerente: se ele mostra R$ 60 mil, não pode exigir mais por baixo. Depois gera o comprovante ali mesmo, no aparelho.
- A imobiliária abre o link de resposta e lê: "Confirmado: tem pelo menos R$ 60 mil em cotas em [data]. Motivo: aluguel." Ela não vê a carteira, o saldo exato nem o histórico.
É como mostrar a foto da turma e provar que você está nela, sem apontar qual rosto é o seu.
O mesmo serve para a entrada de um financiamento, para garantia de empréstimo e, em segundo plano, como reforço da autodeclaração de investidor qualificado (mais de R$ 1 milhão). O comprovante mostra patrimônio numa data. Não mostra renda.

A técnica não é invenção nossa: corretoras de criptoativos provam reservas assim, e o projeto Semaphore usa o mesmo mecanismo. O que fizemos foi levá-la a cotas tokenizadas e ao investidor comum, numa tela sem palavra técnica. E descrevemos o mecanismo como padrão aberto, no repositório, para qualquer gestora adotar.

COMO O COMPROVANTE FUNCIONA (na demo, fica atrás de "Como isso funciona?")
- Cadeado. Os saldos são públicos: se bastasse a carteira, qualquer pessoa comprovaria o saldo de outra. Por isso cada investidor guarda um segredo no aparelho e registra no contrato a "impressão" dele, um número do qual ninguém volta ao segredo.
- Foto do dia. A gestora publica a lista "cadeado e saldo" de uma data, e só o resumo dela, a raiz, vai para o contrato. O navegador baixa a lista inteira, refaz a conta e só segue se der o mesmo resultado. Como ele acha sozinho a linha do investidor, nenhum servidor fica sabendo quem está comprovando.
- O comprovante é uma prova de conhecimento zero. Mostra quatro coisas sem revelar o segredo, o saldo nem a posição na lista: quem gerou conhece o segredo de um cadeado; esse cadeado está na foto com aquele saldo; o saldo é maior ou igual ao mínimo; e o comprovante foi feito para aquele pedido.
- Quem recebe confere cinco coisas: a prova é válida; a raiz é a publicada para aquela data; o código do pedido é o que ele gerou; o mínimo é igual ao que ele mesmo recalcula com o preço e o câmbio publicados; e se aquele comprovante já foi apresentado para o mesmo pedido.
- De reais para cotas. A conta usa só números inteiros e arredonda para cima: nunca confirma quem ficou abaixo. Exemplo com valores fictícios: com a cota a US$ 10,20 e o câmbio a R$ 5,00, R$ 60 mil são 1.176,470589 cotas. Se a gestora corrigir o preço depois do pedido, o comprovante honesto continua valendo e quem confere recebe um aviso.
- Sem servidor próprio. O pedido e o comprovante viajam na parte do link que o navegador não envia a servidor (depois do #).

POR QUE NÃO UMA CARTA ASSINADA PELA GESTORA?
1. O comprovante não depende de a gestora estar disponível nem disposta a emitir.
2. A gestora não fica sabendo quem pediu, para quem, nem para quê.
3. Qualquer pessoa confere contra o registro público, sem precisar confiar na assinatura de ninguém.

COMO TESTAR EM 1 MINUTO

Não precisa instalar nada, criar conta nem informar dado pessoal. Funciona no celular e no computador.
1. Abra https://hacklab-glina.vercel.app
2. Toque em "Ver o extrato de uma carteira": abre o extrato de uma carteira de exemplo. Leia a linha do tempo e os selos.
3. Em qualquer frase, toque em "Ver registro original". A transação abre no explorador da rede de teste.
4. Em "Consultar outra carteira", troque de carteira de exemplo: há uma com bloqueio, uma zerada e uma com pontos de atenção. Digite um endereço inválido para ver a mensagem de erro.
5. Abra "Conferir um comprovante", peça aluguel, pelo menos R$ 60 mil, e toque em "Gerar pedido" e em "Fazer as duas partes nesta tela". Escolha a carteira, toque em "Gerar comprovante" e em "Abrir como quem pediu, nesta tela". Veja o "Confirmado".
6. Repita com a carteira de exemplo que tem menos que isso. A página explica que nada foi gerado. Ou comece pelo fim do extrato, em "Comprovar meu patrimônio sem mostrar meu extrato".
7. Abra "Como isso funciona?" para ver o cadeado, a foto do dia e a conta de reais para cotas. Em /pt/auditar, refaça a conta da foto e tente fraudar o comprovante de quatro jeitos.
Para trocar o idioma, use o seletor no topo. Para repetir os testes automatizados, siga o README do repositório.

TECNOLOGIAS

- Contratos em Solidity, com OpenZeppelin Contracts 5.7.0 e Foundry 1.10.1. CotaToken: ERC-20 com 6 casas decimais, papéis EMISSOR, COMPLIANCE e ADMIN, e eventos próprios de emissão, bloqueio, desbloqueio e resgate. Cadeados: os cadeados e as raízes das fotos. ValorCota: preço da cota e câmbio por data, com correções numeradas que nunca apagam o histórico. Os três foram publicados na rede de teste em 01/12. [PENDENTE P2: confirmar pelos links que o código aparece verificado no Etherscan]
- Rede de teste Sepolia, chainId 11155111, explorador sepolia.etherscan.io. CotaToken 0xbd22b28d7c385d2beff628c93584759f0abee8b4; Cadeados 0x76e7269f982f2a831fd6edaeab3e512d6bc24a71; ValorCota 0x368afce9cc7bfbd7f19acc38fa58b610cc4fd004; bloco inicial 12249860.
- Comprovante: circuito em Noir 1.0.0, com 3.790 portas, provado com Barretenberg (UltraHonk) pelo bb.js 6.0.0, dentro do navegador. O hash é o Poseidon2.
- Núcleo único em TypeScript 6.0.3, com viem 2.58.8: a mesma lógica roda nos scripts e no site e é testada uma vez só.
- Site em Next.js 16.4.6, React 19.3.1 e next-intl 4.16.2, publicado na Vercel, em português, inglês e espanhol.

TESTES FEITOS

Números medidos em 30/11 e 01/12/2026. Nenhum é estimativa. [PENDENTE P14: medir de novo na versão final]
- Regras do comprovante (circuito): 40 de 40 testes. Aceita o válido e o saldo igual ao mínimo; recusa uma unidade abaixo, segredo errado, saldo maior que o da foto, raiz de outra foto e caminho ou posição adulterados. O principal: quem sabe a carteira, a impressão e o saldo, mas não o segredo, é recusado. O circuito e o TypeScript calculam os mesmos números.
- Contratos: 192 de 192. Núcleo: 732 de 732. Scripts: 268 de 268. Site: 232 passam, e 11 dependem de rede local ou do texto final.
- Extrato: 208 testes do núcleo cobrem a tradução de cada evento, o saldo refeito pelo histórico, as anomalias, a foto do dia e a auditoria. Consultar de novo não duplica, e erro de consulta não vira zero.
- Na demo publicada, num navegador em largura de celular, lendo a rede de teste: ciclo do comprovante 37 de 37, do extrato ao confirmado 8 de 8, pedido por WhatsApp e e-mail 15 de 15, auditar e tentar fraudar 16 de 16. Comprovante adulterado, saldo abaixo do pedido e pedido alterado são recusados; as 4 tentativas de fraude da página /auditar são barradas.
- Comprovante: 12 testes fazem o ciclo inteiro com comprovante de verdade e recusam raiz não publicada, foto de outra data ou adulterada, comprovante de outro pedido, mínimo menor que o recalculado, preço ausente e prova alterada em 1 caractere. A conversão é testada no limite.
- Teste dos testes: quebramos o código de propósito em 6 pontos e os testes acusaram os 6 (6 de 6).
- Acessibilidade (axe-core, WCAG 2.1 AA), na demo, em largura de celular: 0 problemas em 6 páginas e 5 estados de uso.
- Desempenho no Chrome de um notebook: gerar o comprovante leva de 69 a 136 ms e conferir, de 19 a 28 ms; ele tem 14.656 bytes. Gerar e conferir não fazem requisição a nenhum domínio além do site e da rede de teste.
- [PENDENTE P7: nada foi medido em celular.]
- [PENDENTE P8: teste com 5 pessoas com mais de 50 anos, de fora do time. Resultados como "x de 5".]
- Na rede de teste, só lendo: o saldo refeito pelo histórico é igual ao do contrato em 35 de 35 carteiras, e a auditoria da foto 1 refez a raiz publicada: 28 de 28 linhas iguais.

LIMITAÇÕES

O que este comprovante não mostra:
- não prova lastro, nem que os ativos por trás da cota existem ou foram auditados;
- não prova que houve pagamento pelas cotas;
- não prova renda, só patrimônio numa data;
- não prova o patrimônio fora deste fundo;
- não prova quem é a pessoa: prova que quem gerou conhece o segredo de um cadeado registrado. Quem apresenta o comprovante pode não ser quem o gerou;
- preço e câmbio são os publicados pela gestora para aquela data, e são fictícios nesta demo.

Outras limitações:
- Rede de teste e dados fictícios. Nada aqui é investimento real, recomendação nem promessa de retorno.
- O cadastro do cadeado é público. O comprovante não revela qual cadeado foi usado, mas qualquer um vê quais carteiras têm cadeado.
- A privacidade depende do tamanho do grupo. Se poucas pessoas têm aquele valor, o comprovante aponta para poucas. A tela avisa quando são menos de 5.
- Ter o cadeado é conhecer o segredo. Quem roubar o segredo do aparelho comprova no lugar do dono, até ele trocar o cadeado.
- O comprovante não é ligado à pessoa. Quem tem o segredo pode, por vontade própria, gerar um comprovante para um pedido feito a outra pessoa. Num produto real, quem pede ligaria o pedido a uma sessão identificada.
- O código contra reuso só percebe repetição dentro do mesmo pedido. Não é um sistema de identidade.
- Quem pediu confere no mesmo navegador em que fez o pedido, que fica guardado ali por 24 horas.
- O extrato é montado no servidor: o endereço consultado em /cota fica nos registros da hospedagem, que poderiam ligá-lo pelo IP ao uso de /provar.
- A foto é feita pela gestora. Qualquer pessoa refaz a conta com os dados públicos, mas o comprovante vale para a data da foto, não para agora.
- Na demo, os segredos das carteiras de exemplo vêm embutidos no site, para o avaliador testar sem cadastro. Os cadeados foram cadastrados por script: não há tela de cadastro com carteira real.
- A página não descobre sozinha tentativas recusadas, porque transação que falha não deixa evento. As que aparecem vêm de uma lista publicada pelo nosso script de preparação.
- Cabem no máximo 256 cadeados em cada foto. Só entra carteira com cadeado e saldo maior que zero; carteira bloqueada não entra.
- O link de volta do comprovante é longo (cerca de 23,7 mil caracteres) e não cabe num QR code. A alternativa é copiar e colar. [PENDENTE P15: testar o link no WhatsApp]
- Na primeira vez, abrir um pedido e gerar o comprovante baixa cerca de 6 MB.
- As datas da linha do tempo são as reais da rede de teste: a história das carteiras de exemplo acontece na semana do evento.
- A demo depende de terceiros: a rede de teste, os pontos públicos de acesso a ela e a hospedagem. Se a rede não responder, a página mostra uma cópia guardada, com a data.
- O contrato da cota recusa movimentações de valor zero, o que foge do padrão ERC-20. É de propósito: impede que um estranho grave "enviou 0 cotas" no histórico de outra carteira.

DADOS FICTÍCIOS

Tudo é fictício e roda só em rede de teste.
- As carteiras de exemplo e todas as movimentações foram criadas por nós. As transações existem de verdade na rede de teste, mas a história é inventada: 36 carteiras e 120 transações, 5 delas recusadas de propósito.
- O preço da cota, o câmbio, os motivos de bloqueio e as referências de pagamento são inventados e publicados por nós, no papel de gestora.
- A Maria é uma personagem. As pessoas do teste aparecem como P01 a P05, sem identificação. [PENDENTE P8]
- Os segredos de demonstração das carteiras de exemplo estão no site de propósito. As chaves privadas ficam fora do repositório.
- Os exemplos não descrevem produtos, taxas ou políticas reais da Glina.

COMPONENTES DE TERCEIROS E LICENÇAS

Nosso código: licença MIT (arquivo LICENSE no repositório).
No site e nos contratos:
- Next.js 16.4.6, React 19.3.1, next-intl 4.16.2, viem 2.58.8 e @aztec-foundation/bb.js 6.0.0: MIT.
- @noir-lang/noir_js 1.0.0: MIT ou Apache-2.0.
- noir-lang/poseidon v0.4.0 (o Poseidon2 do circuito): Apache-2.0.
- OpenZeppelin Contracts 5.7.0: MIT.
Só no desenvolvimento:
- forge-std 1.17.0: MIT ou Apache-2.0. TypeScript 6.0.3: Apache-2.0. vitest 5.1.2 e tsx 4.23.15: MIT.
- Foundry 1.10.1 e nargo 1.0.0 (MIT ou Apache-2.0) e bb 6.0.0 (Apache-2.0).
Arquivos que não são código:
- web/public/crs/bn254_g1.dat (524.288 bytes) e web/public/crs/bn254_g2.dat (128 bytes), com o sha256 de cada um no README. São parâmetros públicos de criptografia, de uma cerimônia pública, servidos pelo site para a demo não depender de outro domínio. Origem: crs.aztec-cdn.foundation, os mesmos bytes que o bb.js baixa sozinho. Não têm licença escrita: se a organização preferir, apagamos a pasta e a demo volta a baixá-los da Aztec.
- Lina (web/public/lina/, 6 poses): personagem da Glina, do kit oficial do evento. As imagens foram só reduzidas. Não é nossa nem está sob a licença MIT do repositório.
Retirados da instalação por causa da licença: sharp (traz a libvips, LGPL) e lightningcss (MPL-2.0). O projeto não usa nenhum dos dois.
O verificador de licenças não lista GPL, AGPL, LGPL nem MPL (resultado no README). Não usamos Circom, snarkjs nem web3.js, que têm licença de reciprocidade.
Inspiração: o Semaphore, pelo padrão de segredo, árvore e código contra reuso. Não é dependência do projeto.
```

Notas para o time:
- Folga: sem os marcadores sobram 1.049 caracteres para os endereços dos contratos e os resultados do teste com pessoas. Se faltar espaço, encurtar primeiro "Como o comprovante funciona", que também está na demo e no README.
- Nomes de botões conferidos nos catálogos da `main` em 01/12: "Ver o extrato de uma carteira", "Conferir um comprovante", "Ver registro original", "Comprovar meu patrimônio sem mostrar meu extrato", "Gerar pedido", "Fazer as duas partes nesta tela", "Usar este pedido", "Gerar comprovante", "Abrir como quem pediu, nesta tela" e "Como isso funciona?". Conferir de novo na demo publicada.
- As licenças dos pacotes foram lidas em `node_modules` nesta sessão. O relatório completo, com as dependências indiretas, é a pendência P11.
- Os arquivos do CRS estão declarados com origem, tamanho e sha256, como manda o ADR 0024.

---

## 5. Declaração de uso de IA

**Total: 2.515 caracteres**, com os marcadores. Sem eles: 2.280. Não sabemos se este campo tem limite (P16).

```text
Usamos IA no desenvolvimento. No site, nenhuma IA escreve frase nem calcula número. Há um conector opcional (padrão aberto MCP, código nosso) que entrega as mesmas frases do extrato ao assistente de IA que a pessoa escolher; o nosso servidor não chama nenhum modelo, e o que o assistente responde é gerado na conta da pessoa. Abaixo, o que a IA fez e o que ficou com as pessoas.

FERRAMENTAS
- Claude Code e Claude (claude.ai), da Anthropic, usados pelos três integrantes. [PENDENTE P17: cada integrante confirma as ferramentas e os modelos que usou, e se usou alguma outra]

PARA QUE USAMOS
- Entender o desafio: ler e resumir o Edital, o enunciado e o guia do D-5, e manter o documento de contexto do time (o arquivo CLAUDE.md do repositório).
- Escrever código, testes e documentação: contratos, circuito, núcleo em TypeScript e site. Pedimos os testes antes da implementação.
- Revisar: contratos e circuito passam por uma revisão independente, feita por uma sessão nova do Claude, sem o histórico de quem escreveu e instruída a tentar quebrar o código. Dois achados de revisão: o circuito fazia duas contas onde bastava uma (caiu de 4.357 para 3.790 portas), e o contrato da cota deixava um estranho gravar uma transferência de valor zero no histórico de outra carteira. A revisão do circuito, em 01/12, não achou como comprovar o que não é verdade, e as duas lacunas de teste que apontou foram fechadas.
- Rascunhar os textos desta página e do README.
- Traduzir o site para inglês e espanhol, num lote só, a partir do texto em português e do glossário do projeto. A tradução é conferida por teste automático (mesmas chaves e parâmetros nos três idiomas). [PENDENTE P12: revisão de uma pessoa do time]

O QUE FOI DECISÃO E VERIFICAÇÃO DAS PESSOAS
- As decisões: o desafio, os casos de uso, a rede, o que entra e o que fica de fora, e cada escolha técnica. Cada uma tem um registro em docs/adr/ no repositório, com o nome de quem decidiu, o contexto e as alternativas descartadas. São 26 registros até 30/11/2026. A IA ajuda a redigir o registro; a decisão é de quem assina.
- O teste com 5 pessoas com mais de 50 anos, conduzido pelos integrantes. [PENDENTE P8]
- A conferência final: cada integrante roda os testes da sua parte, confere os números desta página e sabe explicar o que entregou. [PENDENTE P17: cada integrante escreve aqui o que conferiu pessoalmente]

O QUE A IA NÃO FAZ
Na demo, nenhuma IA gera texto nem calcula números. As frases do extrato e do comprovante vêm de modelos fixos e testados.
```

---

## 6. O que ainda falta para este texto ficar verdadeiro

### Atualização de 01/12/2026, 12h41 (Murilo)

- **P6 (demo): no ar** em https://hacklab-glina.vercel.app, com o deploy feito pelo Murilo. Na demo, lendo a Sepolia: ciclo do comprovante 36 de 36 e jornada do extrato 6 de 6 num navegador de verdade, e todos os nomes de botão do roteiro de 1 minuto conferidos. Saíram os marcadores da P6 no roteiro e nas tecnologias. Fica o de "outras limitações", para conferir na versão final.
- **P12 (idiomas):** o inglês e o espanhol existem (Nader, 01/12). Falta só a revisão de uma pessoa do time.
- **P10 (repositório): resolvida (17h34).** Arquivo `LICENSE` criado: MIT, em nome de Gabriel Rosa, Murilo Godoy e Nader Taha, com o ok do Murilo. O README ganhou a seção "Licença", que diz o que não está sob ela (bibliotecas, Lina, parâmetros de criptografia).
- **P6 (demo): conferida (14h22).** Cada item de "Outras limitações" foi conferido na demo publicada. O link de volta tem 23.747 caracteres (formato `r2`). Gerar o primeiro comprovante baixou 6,06 MB: 4,43 MB só para abrir o pedido, a maior parte do motor de prova. Entrou a limitação do pedido guardado no navegador de quem pediu (PR 41). O aviso de grupo menor que 5 existe nas duas telas.
- **P3 (extrato): resolvida (13h07).** A demo publicada lê a Sepolia; saíram os marcadores do resumo e da parte 1.
- **P17, em parte:** a revisão independente do circuito foi feita pelo Nader em 01/12 (`docs/revisoes/circuito-01-12.md`: nenhum defeito que permita comprovar o que não é verdade). Continuam os dois marcadores de cada integrante confirmar ferramentas e o que conferiu.
- **P11 (licenças): resolvida.** Conferido na Vercel: o primeiro deploy instalou sem o `sharp` e sem o `lightningcss` (ADR 0018). Licenças das ferramentas, conferidas nos repositórios: Foundry e nargo MIT ou Apache-2.0, bb Apache-2.0. Saíram os dois marcadores da P11.

### Atualização de 01/12/2026, 12h05 (Murilo)

- **P5 (foto e auditoria): resolvida.** O Gabriel publicou a foto 1 na Sepolia (bloco 12249980, 28 cadeados, 18 e 9 nos grupos) e corrigiu o preço de US$ 10,02 para US$ 10,20 com motivo. A auditoria, refeita só lendo em outra máquina, aprovou com 28 de 28 linhas iguais. Os dois marcadores da P5 saíram do texto.
- **P3 (extrato):** o `cache.json` real está na `main`, agora com o `historicoValor`. Falta só o site publicado (P6, Vercel, com o Murilo).

### Atualização de 01/12/2026, 09h28 (Murilo)

Os blocos de texto acima já foram reescritos com o que mudou. Conferido na `main` no commit `a6783bf`:

- **P2 (contratos): resolvida, falta só uma conferência.** Os três contratos foram publicados na Sepolia pelo setup do Gabriel em 01/12: 36 carteiras, 120 transações (5 recusadas de propósito), 30 cadeados, e 18 carteiras com pelo menos R$ 60 mil e 9 com mais de R$ 1 milhão. Endereços e bloco inicial já estão nos detalhes e no README. Falta confirmar, abrindo os links, que o código aparece verificado no Etherscan (o commit do setup diz que sim; daqui a página não abre para leitura automática).
- **P3 (extrato): falta o site ler a Sepolia.** O indexador rodou na Sepolia, só lendo, e bateu com o setup: 35 de 35 carteiras com o saldo do contrato. Falta o Gabriel rodar a cadeia na máquina dele, o `cache.json` entrar no repositório e o site ser publicado.
- **P5 (foto e auditoria):** falta a primeira foto na Sepolia, que o Gabriel publica pelo `docs/entrega/rodar-na-sepolia.md`. Os 11 defeitos da revisão independente estão corrigidos, inclusive os 2 que tinham ficado em parte.
- **P14 (números dos testes):** núcleo 597 de 597, scripts 249 de 249, site 132 passam e 17 pulados, contratos 192 de 192, circuito 39 de 39 (01/12, 09h20). Os blocos de texto já usam estes números.
- **P10 (repositório), parte das chaves: conferida.** Nenhum `.env` entrou no histórico, só o `.env.example`. A única chave privada que aparece em qualquer commit é a de desenvolvimento do Anvil, que é pública. Nas saídas do setup na Sepolia, a semente dos segredos aparece só como resumo (hash), e há segredo só nas 6 carteiras de exemplo (5 delas com segredo). Continuam pendentes o arquivo `LICENSE` e a abertura em aba anônima.
- **As outras:** sem mudança desde a atualização das 02h, logo abaixo.

### Atualização de 01/12/2026, 02h (Murilo)

O Nader parou em 30/11 à noite, e o Murilo (C) assumiu este texto e as telas do comprovante. **Os blocos de texto acima ainda não foram reescritos:** continuam valendo os marcadores `[PENDENTE Pn]`. O que mudou em cada pendência, conferido na `main` no commit `9e19c08`:

- **P2 (contratos):** os três contratos estão na `main`, com 192 de 192 testes. **Ainda não publicados na Sepolia.** O script de preparação do Gabriel passou numa rede local e está em revisão.
- **P3 (extrato e motor):** a tela `/cota` e o explicador da página inicial estão na `main`. O motor de dados, o indexador e o cache estão prontos e testados com os três contratos de verdade numa rede local. Falta rodar na Sepolia.
- **P4 (telas do comprovante): feitas.** `/provar` e `/verificar` estão na `main`, com o modo "fazer as duas partes nesta tela", o "Como isso funciona?", o bloco "O que este comprovante não mostra" e o aviso de grupo pequeno. O ciclo foi clicado num navegador de verdade: 36 de 36 com dados de desenvolvimento e 13 de 13 com as telas lendo os contratos numa rede local. **Não testado:** Safari do iPhone, Android (P7) e o link no WhatsApp (P15).
- **P5 (foto e auditoria): scripts feitos.** `snapshot` e `auditar-raiz` rodaram de ponta a ponta numa rede local, com a raiz e o preço publicados nos contratos. Falta a primeira raiz na Sepolia.
- **P13 (só citar o que existe):** a leitura em duas camadas e "quem pode emitir, bloquear e administrar" agora existem na tela `/cota`. A conferência à vista continua sem decisão: não citar.
- **P14 (números dos testes):** núcleo 596 de 596, site 98 de 98, contratos 192 de 192, circuito 39 de 39 (medidos em 01/12, 04h00, com a `main` em `9528a5d`). Os blocos de texto já usam estes números; conferir de novo no commit final.
- **P11 (licenças): resolvida no código, falta a Vercel.** O `sharp` e o `lightningcss` saíram da instalação (ADR 0018), e o verificador não lista GPL, AGPL, LGPL nem MPL. O bloco de texto foi reescrito com isso. Falta conferir se a instalação passa na Vercel e a licença do Foundry, do nargo e do bb.
- **P13 (Lina):** as imagens estão no explicador da página inicial, declaradas no README com origem e sha256 do kit. O bloco de texto diz isso. Conferir na demo publicada.
- **P5 (foto e auditoria), complemento:** os comandos passaram por uma revisão independente antes da Sepolia (11 defeitos; 9 corrigidos por inteiro, entre eles os 3 que podiam publicar uma foto errada, e 2 em parte). Passo a passo para a rede de teste: `docs/entrega/rodar-na-sepolia.md`.
- **P18 (decisões):** cada parte da frase tem o próprio selo (`complementos`, fechado em 30/11): o fato sai ✅ e o motivo de um bloqueio sai 🟡. Carteira bloqueada não entra na foto (01/12).
- **P6 a P12, P15 a P17 e P19:** sem mudança.

O README já tem a parte do comprovante, os testes com números e a saída do verificador de licenças, e pode servir de fonte para reescrever os blocos.


Estado conferido no repositório em 30/11/2026, às 22h35 (`main`, commit `d93ad12`, e seção 13 do `CLAUDE.md`). Donos conforme o ADR 0020: A = Gabriel, B = Nader, C = Murilo.

O que impede publicar hoje:

- **P1. Nome do projeto e do time.** Dono: todos. Sem decisão. Entra no campo 1 e na segunda frase do resumo.
- **P2. Contratos publicados e verificados na Sepolia, e o script de preparação.** Dono: A. Em 30/11, às 23h, o `CotaToken` já está na `main`; `Cadeados` e `ValorCota` estão escritos e testados em branches. Falta: merge desses dois, publicação, verificação no Etherscan, endereços, bloco inicial, carteiras de exemplo com transações reais e cadeados cadastrados, e pelo menos 5 carteiras acima de cada valor usado na demo. Sem isso, não valem: a seção de tecnologias, os dados fictícios, o roteiro de teste e a limitação do valor zero.
- **P3. Extrato `/cota`, página inicial e motor de dados.** Donos: A (site) e C (motor, indexador e cache). O motor entrou na `main` às 22h25: saldos, tradutor e anomalias testados com eventos de exemplo; a leitura dos eventos só foi testada com um cliente de mentira, e o teste contra o contrato está desligado. Hoje `/cota` mostra só "A linha do tempo das suas cotas aparece aqui". É o produto: sem a tela lendo a rede de teste, o resumo e a parte 1 dos detalhes não são verdade.
- **P4. Telas de `/provar` e `/verificar`.** Dono: B. Na `main` as duas páginas são só um título; o trabalho está em andamento. A lógica está pronta no `nucleo/`. Falta: o ciclo completo no navegador, o modo "fazer as duas partes nesta tela", o "Como isso funciona?", o bloco "o que este comprovante não mostra", o aviso de grupo pequeno, e a leitura dos contratos no lugar dos dados de desenvolvimento de `web/public/dev/`.
- **P5. Foto do dia, raiz publicada e `auditar-raiz`.** Dono: C. A árvore já está na `main`; faltam os scripts de snapshot e de auditoria, e a primeira raiz no contrato.
- **P6. Demo na Vercel.** Dono: A. Sem endereço. Depois de publicar: conferir em `/pt/diagnostico` "Página isolada: sim" e "Parâmetros de criptografia: servidos pelo site", abrir em aba anônima e no celular.
- **P7. Medida no celular.** Dono: B. Nada foi medido em celular. Medir no Safari do iPhone e num Android, com várias threads e com uma só, e escrever os tempos no resumo e nos detalhes.
- **P8. Teste com 5 pessoas com mais de 50 anos.** Donos: A e B conduzem 2 cada, C conduz 1 e junta. Não começou. O resumo, os testes e o vídeo dependem dos resultados, sempre como "x de 5".
- **P9. Vídeo.** Dono: A. Sem roteiro final nem gravação. Sem link no campo, não há selo.
- **P10. Repositório.** Confirmar o link público, criar o `LICENSE` (os `package.json` dizem MIT; ADR 0017), completar o README (seção 15) e conferir que não há chave nem `.env` no histórico.
- **P11. Licenças.** Decidir o ADR 0018 (`sharp`/libvips, LGPL) e reescrever o item nos detalhes. Conferir a licença do Foundry, do nargo e do bb. Rodar o verificador de licenças na versão final e colar o resumo.
- **P12. Inglês e espanhol.** Dono: A. Hoje `en.json` e `es.json` estão vazios e o site mostra português. Previsto para quinta, depois de congelar o `pt.json`.

O que precisa ser conferido antes de colar:

- **P13. Só citar o que existir na demo.** A Lina, a leitura em duas camadas e a conferência à vista ainda são propostas (ADR 0019). O texto não cita as duas últimas. A leitura em duas camadas já tem teste no tradutor, mas não tem tela. "Quem pode emitir, bloquear e administrar" também é proposta: cortar a frase se não entrar.
- **P14. Números dos testes.** O texto usa os da `main` no commit `d93ad12`, como registrados na seção 13: núcleo 242 de 242, mais 1 desligado, e circuito 26 de 26 (15 de regras e 11 do vetor cruzado). A contagem mudou três vezes na noite de 30/11: 128 de 128 e 15 de 15 antes do vetor cruzado, 171 de 171 depois dele, 242 de 242 depois do motor de dados. Esta sessão conferiu as contagens lendo os arquivos de teste, sem rodar. Rodar `npm test` no commit congelado e atualizar. Reconferir também os números que vieram dos ADRs: 6 de 6 e 19.692 caracteres (ADR 0025), 5,7 MB (ADR 0024) e 4.357 para 3.790 portas (seção 13).
- **P15. Link longo no WhatsApp.** O teste proposto pelo Murilo não foi feito. O link de resposta tem quase 20 mil caracteres.
- **P16. Conferir fora do repositório.** A frase do problema no Anexo I do Edital, palavra por palavra. Os limites de caracteres de cada campo e se a plataforma aceita Markdown. Se o nome do projeto precisa ser igual ao do time. O texto da Resolução CVM 30, art. 12, antes de manter "investidor qualificado (mais de R$ 1 milhão)".
- **P17. Declaração de IA.** Cada integrante confirma as ferramentas e os modelos que usou e escreve o que conferiu pessoalmente. Fazer a revisão independente do circuito, que ainda é o próximo passo na seção 13. Se alguém usar o servidor MCP da Etherscan (ADR 0021), declarar. Conferir se os termos de uso da Anthropic permitem ceder ou licenciar o resultado à Glina (Edital, item 9.4).
- **P18. Decisões que o texto trata como fechadas e ainda são proposta.** Sem servidor próprio (ADR 0012), raiz recalculada no navegador e cadastro por script (0013), selo amarelo para tudo o que a gestora publica (0014), tentativas recusadas vindas do script (0015), sem IA na demo (0016) e cache como fonte principal do histórico (0026). Se alguma mudar, o texto muda junto.
- **P19. Selo "Projeto enviado".** Todos os campos preenchidos na quarta à noite, com o vídeo rascunho. Limite: quinta, 22h. A versão final é a que estiver salva na sexta às 23h59.
