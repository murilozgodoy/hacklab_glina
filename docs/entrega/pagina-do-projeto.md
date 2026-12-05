# Página do projeto: textos dos campos de envio

Textos da aba "Meu projeto" da plataforma do Hacklab Glina (Edital, item 9.2). Cada bloco abaixo é o conteúdo de um campo.

Limites informados na live de abertura: resumo com até 1.500 caracteres e detalhes com até cerca de 15.000.

## 1. Nome do projeto

```text
VELO
```

## 2. Resumo

```text
"Cota tokenizada" ainda afasta mais do que atrai: o registro das cotas é público, mas está escrito em código, e o investidor não consegue conferir sozinho o que tem.

VELO é a página "verifique sua cota". Ela lê o saldo e as movimentações de um contrato e conta a história em frases simples e datadas, a um toque da transação original. Cada parte da frase leva um selo: comprovado pela blockchain, informado pela gestora ou não foi possível confirmar. A página diz o que o registro não prova (pagamento, lastro, rendimento) e avisa quando um dado falta ou não bate.

A continuação: comprovar patrimônio sem mostrar o extrato. Quem vai alugar ou financiar um imóvel mostra que tem pelo menos R$ 60 mil em cotas, sem revelar a carteira, o saldo exato nem o histórico. O comprovante é gerado no próprio aparelho, e quem pediu confere contra o registro público, sem carta da gestora. A técnica já existe; o novo é levá-la ao investidor comum.

Por que importa: transparência que o investidor entende e privacidade que ele controla.

Evidência: 4 contratos publicados e verificados; 791 de 791 testes na lógica, 209 de 209 nos contratos e 40 de 40 nas regras do comprovante; qualquer pessoa refaz a conta do dia e tenta fraudar um comprovante; de 5 pessoas que usaram a demo, entre elas um professor de blockchain, 4 entenderam e conseguiram usar.

Limites: rede de teste e dados fictícios. O comprovante mostra patrimônio, não renda; não prova lastro, pagamento nem quem é a pessoa.
```

## 3. Links

| Campo | Link |
| --- | --- |
| Vídeo (até 3 minutos) | informado na plataforma |
| Repositório público | https://github.com/murilozgodoy/hacklab_glina |
| Demo | https://hacklab-glina.vercel.app |

## 4. Detalhes do projeto

```text
O DESAFIO

"Cota tokenizada" ainda afasta mais do que atrai. O registro das cotas é público, mas está escrito em código, e o investidor não consegue conferir sozinho o que tem. E quem precisa provar patrimônio, para alugar ou financiar um imóvel, hoje manda o extrato inteiro.

A SOLUÇÃO, EM DUAS PARTES

1. O extrato: a página "verifique sua cota" traduz o registro público em frases simples, com a prova original a um toque.
2. O comprovante: a pessoa mostra que tem pelo menos um valor em cotas, sem mostrar o extrato.

POR QUE IMPORTA

- Para o investidor: conferir sozinho, numa língua que ele entende, e não entregar a vida financeira para provar que tem reserva.
- Para a gestora e seus parceiros: cliente e assessor veem a mesma posição, no mesmo registro. O comprovante não depende dela, e ela não fica sabendo quem pediu, para quem, nem para quê.
- Para o mercado: o mecanismo está descrito como padrão aberto, no repositório, para qualquer gestora adotar. O site está em português, inglês e espanhol.

1. O EXTRATO: a página "verifique sua cota"

- A pessoa digita o endereço de uma carteira ou escolhe uma conta de exemplo. A consulta acontece na mesma página.
- A página lê o saldo e os eventos do contrato na rede de teste e monta uma linha do tempo em português simples: emissão, transferência, bloqueio, desbloqueio e resgate, com data, quantidade e contraparte.
- Cada movimentação tem "Ver registro original", que abre a transação no explorador da rede, e "Ver detalhes", com o registro bruto, campo a campo.
- Cada parte da frase leva um selo. Em "Sua carteira foi bloqueada", o fato sai comprovado e o motivo sai informado pela gestora:
  . Comprovado pela blockchain: o próprio contrato garante. Vale para saldo e movimentações.
  . Informado pela gestora: a gestora publicou e a blockchain só guardou. Vale para preço da cota, câmbio, motivo de bloqueio e valor em reais. Estar gravado não torna a informação verdadeira.
  . Não foi possível confirmar: algo falta ou não bate.
- A página separa o que o registro prova (a carteira tem as cotas, e por onde elas passaram) do que ele não prova (que houve pagamento, que o fundo tem lastro, quanto vai render).
- Dados ausentes ou inconsistentes aparecem e são explicados: emissão sem referência de pagamento, cotas vindas de endereço desconhecido, saldo que não bate com o histórico, tentativa recusada em carteira bloqueada, evento repetido, valor da cota desatualizado ou corrigido. Saldo zero e erro de consulta são respostas diferentes, e as mensagens de erro podem ser testadas na própria página.
- O valor da cota é publicado por dia num contrato, com histórico e correção com motivo, e cada publicação vira uma frase na linha do tempo. A posição aparece em reais e, se a pessoa quiser, em outra moeda.
- A página mostra quem pode emitir, bloquear e administrar as cotas. "Como a cota funciona" explica como a cota nasce, muda de mão e é resgatada, e cada passo abre uma consulta com a movimentação de verdade em evidência.

2. O COMPROVANTE: mostrar patrimônio sem mostrar o extrato

No extrato há o botão "Comprovar patrimônio". Exemplo: a Maria vai alugar um apartamento e a imobiliária pede prova de reserva.
- A imobiliária escolhe o motivo (aluguel) e o valor (pelo menos R$ 60 mil) e manda o pedido por WhatsApp ou e-mail.
- A Maria abre o link. O navegador dela confere se o pedido é coerente e gera o comprovante ali mesmo, no aparelho, até com a internet desligada.
- A imobiliária abre o link de resposta e lê: "Confirmado: tem pelo menos R$ 60 mil em cotas em [data]. Motivo: aluguel." Ela não vê a carteira, o saldo exato nem o histórico.
O mesmo serve para a entrada de um financiamento, para garantia de empréstimo e, em segundo plano, como reforço da autodeclaração de investidor qualificado (mais de R$ 1 milhão). O comprovante mostra patrimônio numa data. Não mostra renda.

O QUE É NOVO

A técnica não é invenção nossa: corretoras de criptoativos provam reservas assim, e o projeto Semaphore usa o mesmo mecanismo. O novo é levá-la a cotas tokenizadas e ao investidor comum, numa tela sem palavra técnica. Também são nossos o selo em cada parte da frase e a página /auditar, em que qualquer pessoa refaz a conta da foto do dia e tenta fraudar um comprovante de quatro jeitos.

ONDE ESTÁ CADA NÍVEL DO DESAFIO

- Fácil: o explicador "Como a cota funciona", com exemplos de verdade.
- Médio: a página "verifique sua cota", lendo saldo e eventos do contrato a partir do endereço, com link para a transação original.
- Difícil: indexador próprio com cache, saldo atual comparado ao histórico, inconsistências sinalizadas, testes da tradução de cada tipo de evento e o valor diário da cota num contrato, com histórico e correção auditável, refletido na linha do tempo.

COMO O COMPROVANTE FUNCIONA

- Cadeado. Os saldos são públicos: se bastasse a carteira, qualquer pessoa comprovaria o saldo de outra. Por isso cada investidor guarda um segredo no aparelho e registra no contrato a "impressão" dele, um número do qual ninguém volta ao segredo. A gestora aprova os cadeados num contrato à parte, depois do cadastro do cliente, sem pôr nome nem documento na blockchain.
- Foto do dia. A gestora publica a lista "cadeado e saldo" de uma data, e só o resumo dela, a raiz, vai para o contrato. O navegador baixa a lista inteira, refaz a conta e só segue se der o mesmo resultado. Como ele acha sozinho a linha do investidor, nenhum servidor fica sabendo quem está comprovando.
- O comprovante é uma prova de conhecimento zero. Mostra, sem revelar o segredo, o saldo nem a posição na lista: quem gerou conhece o segredo de um cadeado; esse cadeado está na foto com aquele saldo; o saldo é maior ou igual ao mínimo; e o comprovante foi feito para aquele pedido.
- Quem recebe confere cinco coisas: a prova é válida; a raiz é a publicada para aquela data; o código do pedido é o que ele gerou; o mínimo é igual ao que ele mesmo recalcula com o preço e o câmbio publicados; e se aquele comprovante já foi apresentado para o mesmo pedido.
- De reais para cotas. A conta usa só números inteiros e arredonda para cima: nunca confirma quem ficou abaixo.
- Sem servidor próprio para o comprovante. O pedido e o comprovante viajam na parte do link que o navegador não envia a servidor (depois do #).

COMO TESTAR EM 1 MINUTO

Não precisa instalar nada, criar conta nem informar dado pessoal. Funciona no celular e no computador.
1. Abra https://hacklab-glina.vercel.app e toque em "Ver o extrato". Toque em "Maria: vários aportes" (o endereço dela vai para o campo) e em "Ver o extrato". Toque numa movimentação: aparecem a frase, o selo, "Ver registro original" e "Ver detalhes".
2. Em "Consultar outra carteira" há contas com bloqueio, com pontos de atenção, zerada e sem movimentação. No fim do extrato, "Testar as mensagens de erro" mostra endereço inválido, carteira sem movimentação, rede errada e registro fora do ar.
3. Na página inicial, "Ver a demonstração guiada": em 4 passos, a imobiliária pede "pelo menos R$ 60 mil", a Maria gera o comprovante e a imobiliária vê "Confirmado".
4. Em "Gerar um comprovante", toque em "Continuar", espere o pedido abrir, desligue a internet e toque em "Gerar comprovante": funciona.
5. Em /pt/auditar, refaça a conta da foto do dia e tente fraudar o comprovante.

TECNOLOGIAS

- Quatro contratos em Solidity (OpenZeppelin Contracts 5.7.0, Foundry 1.10.1), publicados na rede de teste, com o código verificado no explorador. CotaToken: ERC-20 com 6 casas decimais, papéis EMISSOR, COMPLIANCE e ADMIN e eventos próprios de emissão, bloqueio, desbloqueio e resgate. Cadeados: os cadeados e as raízes das fotos. ValorCota: preço e câmbio por data, com correções numeradas. AprovacaoGestora: cadeados aprovados e revogados.
- Rede de teste Sepolia, chainId 11155111, explorador sepolia.etherscan.io. CotaToken 0xbd22b28d7c385d2beff628c93584759f0abee8b4; Cadeados 0x76e7269f982f2a831fd6edaeab3e512d6bc24a71; ValorCota 0x368afce9cc7bfbd7f19acc38fa58b610cc4fd004; AprovacaoGestora 0x3f4da56d3af960c502501d4e8ee3bfc948598a52; bloco inicial 12249860.
- Comprovante: circuito em Noir 1.0.0, com 3.790 portas, provado com Barretenberg (UltraHonk) pelo bb.js 6.0.0, dentro do navegador.
- Núcleo único em TypeScript 6.0.3, com viem 2.58.8: a mesma lógica roda nos scripts (indexador, foto do dia, auditoria) e no site, e é testada uma vez só.
- Site em Next.js 16.4.6, React 19.3.1 e next-intl 4.16.2, publicado na Vercel, em três idiomas.

TESTES FEITOS

Números medidos até 04/12/2026. Nenhum é estimativa.
- Contratos: 209 de 209. Regras do comprovante (circuito): 40 de 40. Núcleo: 791 de 791. Scripts: 268 de 268. Site: 502 passam, e 13 ficam desligados (5 pedem uma rede local preparada; 8 só valem para catálogo de idioma vazio).
- O circuito aceita o saldo igual ao mínimo e recusa uma unidade abaixo, segredo errado, raiz de outra foto e caminho adulterado. O principal: quem sabe a carteira, a impressão e o saldo, mas não o segredo, é recusado.
- Extrato: os testes cobrem a tradução de cada evento, o saldo refeito pelo histórico, as anomalias, a foto do dia e a auditoria. Consultar de novo não duplica, e erro de consulta não vira zero.
- Na demo publicada, num navegador em largura de celular, lendo a rede de teste: consulta do extrato 28 de 28, do extrato ao confirmado 8 de 8, ciclo do comprovante 40 de 40, pedido por WhatsApp e e-mail 15 de 15, auditar e tentar fraudar 16 de 16. Comprovante adulterado, saldo abaixo do pedido e pedido alterado são recusados; o comprovante é gerado com a rede desligada.
- Na rede de teste, só lendo: o saldo refeito pelo histórico é igual ao do contrato em 35 de 35 carteiras, e a auditoria refez a raiz publicada das três fotos do dia: 28 de 28 linhas iguais em cada uma.
- Desempenho num notebook: gerar o comprovante leva de 1 a 2 segundos; ele tem 14.656 bytes.
- Teste com pessoas: 5 sessões informais, sem cronômetro. Cada pessoa usou a demo e viu o vídeo: um professor de ciência da computação que dá aula de blockchain (professor de integrantes do time), familiares e colegas de graduação, de idades diferentes. 4 de 5 entenderam a proposta e usaram a plataforma; a quinta, sem contato anterior com o assunto, só entendeu pelo vídeo. O professor recomendou, para um produto, ligar o CPF à carteira e trocar a chave; a aprovação dos cadeados pela gestora nasceu dessa conversa. O teste cronometrado com pessoas leigas, previsto no roteiro do repositório, não foi feito.

LIMITAÇÕES

O que este comprovante não mostra:
- não prova lastro, nem que os ativos por trás da cota existem ou foram auditados;
- não prova que houve pagamento pelas cotas;
- não prova renda, só patrimônio numa data;
- não prova o patrimônio fora deste fundo;
- não prova quem é a pessoa: prova que quem gerou conhece o segredo de um cadeado registrado;
- preço e câmbio são os publicados pela gestora para aquela data, e são fictícios nesta demo.

Outras limitações:
- Rede de teste e dados fictícios. Nada aqui é investimento real, recomendação nem promessa de retorno.
- O cadastro do cadeado é público: qualquer um vê quais carteiras têm cadeado, mas não qual foi usado.
- A privacidade depende do tamanho do grupo. Se poucas pessoas têm aquele valor, o comprovante aponta para poucas. A tela avisa quando são menos de 5. Quem pede também pode estreitar o saldo com vários pedidos de valores diferentes.
- Ter o cadeado é conhecer o segredo. Quem roubar o segredo do aparelho comprova no lugar do dono, até ele trocar o cadeado. E quem tem o segredo pode gerar um comprovante para um pedido feito a outra pessoa.
- Quem pediu confere no mesmo navegador em que fez o pedido, que fica guardado ali por 24 horas.
- O extrato é montado no servidor: o endereço consultado fica nos registros da hospedagem.
- A foto é feita pela gestora. Qualquer pessoa refaz a conta com os dados públicos, mas o comprovante vale para a data da foto, não para agora, e a gestora pode tirar alguém das próximas fotos, o que fica público.
- Na demo, os segredos das carteiras de exemplo vêm embutidos no site, para o avaliador testar sem cadastro. Não há tela de cadastro com carteira real. A aprovação da gestora está no contrato (os 28 cadeados da foto de 04/12 estão aprovados), mas a foto do dia ainda não filtra por ela e as telas não a mostram.
- A página não descobre sozinha tentativas recusadas, porque transação que falha não deixa evento: elas vêm de uma lista publicada pelo nosso script.
- O link de volta do comprovante é longo (cerca de 23,7 mil caracteres) e não cabe num QR code. A alternativa é copiar e colar.
- O valor em outra moeda usa um câmbio de mercado, de um serviço de fora, e não o da gestora.
- A demo depende de terceiros: a rede de teste, os pontos públicos de acesso a ela e a hospedagem. Se a rede não responder, a página mostra uma cópia guardada, com a data.
- O contrato da cota recusa movimentações de valor zero. Foge do padrão ERC-20, de propósito: impede que um estranho grave um envio de 0 cotas no histórico de outra carteira.

DADOS FICTÍCIOS

Tudo é fictício e roda só em rede de teste.
- As carteiras e todas as movimentações foram criadas por nós. As transações existem de verdade na rede de teste, mas a história é inventada: 36 carteiras e 120 transações, 5 delas recusadas de propósito. As datas são as reais da rede: a história acontece na semana do evento.
- O preço da cota, o câmbio, os motivos de bloqueio e as referências de pagamento são inventados e publicados por nós, no papel de gestora.
- Os segredos de demonstração das carteiras de exemplo estão no site de propósito. As chaves privadas ficam fora do repositório.
- Os exemplos não descrevem produtos, taxas ou políticas reais da Glina.

COMPONENTES DE TERCEIROS E LICENÇAS

Nosso código: licença MIT (arquivo LICENSE no repositório).
- No site e nos contratos: Next.js 16.4.6, React 19.3.1, next-intl 4.16.2, viem 2.58.8, zod 4.6.7, @aztec-foundation/bb.js 6.0.0 e OpenZeppelin Contracts 5.7.0 (MIT); @noir-lang/noir_js 1.0.0 (MIT ou Apache-2.0); noir-lang/poseidon v0.4.0 e @modelcontextprotocol/server 2.4.0, do conector opcional (Apache-2.0).
- Só no desenvolvimento: forge-std 1.17.0, Foundry 1.10.1 e nargo 1.0.0 (MIT ou Apache-2.0); TypeScript 6.0.3 e bb 6.0.0 (Apache-2.0); vitest 5.1.2 e tsx 4.23.15 (MIT).
- web/public/crs/ (bn254_g1.dat, 524.288 bytes, e bn254_g2.dat, 128 bytes; sha256 no README): parâmetros públicos de criptografia, servidos pelo site para a demo não depender de outro domínio. Origem: crs.aztec-cdn.foundation. Não têm licença escrita: se a organização preferir, apagamos a pasta e a demo volta a baixá-los de lá.
- Lina (web/public/lina/): personagem da Glina, do kit oficial do evento. As imagens foram só reduzidas. Não é nossa nem está sob a licença do repositório.
- Retirados da instalação por causa da licença: sharp (traz a libvips, LGPL) e lightningcss (MPL-2.0). O verificador de licenças não lista GPL, AGPL, LGPL nem MPL.
```

## 5. Declaração de uso de IA

```text
Usamos IA no desenvolvimento. No site, nenhuma IA escreve frase nem calcula número. Há um conector opcional (padrão aberto MCP, código nosso) que entrega as mesmas frases do extrato ao assistente de IA que a pessoa escolher; o nosso servidor não chama nenhum modelo, e o que o assistente responde é gerado na conta da pessoa. Abaixo, o que a IA fez e o que ficou com as pessoas.

FERRAMENTAS
- Claude Code e Claude (claude.ai), da Anthropic, usados pelos três integrantes.
- ElevenLabs, só no vídeo: a voz da Lina é sintética. O vídeo avisa isso no rodapé.

COMO TRABALHAMOS COM A IA
A IA escreveu código, testes e documentação sob a nossa direção, e revisou o trabalho como auditora. As ideias, as decisões e a palavra final são nossas. Discordamos dela muitas vezes. Exemplos:
- Chatbot. A IA tende a propor um chatbot dentro do site. Recusamos, porque uma IA que escreve números pode inventar. No lugar, fizemos um conector aberto, que entrega as frases já testadas ao assistente que a pessoa escolher.
- Servidor de repasse. Um serviço para levar o pedido e o comprovante chegou a ser feito e foi retirado no mesmo dia: sem servidor, a promessa de privacidade fica literal.
- Menos é mais. Deixamos de fora a certidão da cota e o verificador on-chain, para a base ficar bem feita.
- Telas. O extrato e a consulta foram redesenhados depois de o time usar a demo como um investidor usaria.

PARA QUE USAMOS
- Entender o desafio: ler e resumir o Edital, o enunciado e o guia do D-5, e manter o documento de contexto do projeto (o arquivo CLAUDE.md do repositório).
- Escrever código, testes e documentação: contratos, circuito, núcleo em TypeScript e site. Os testes vêm antes da implementação.
- Revisar: contratos e circuito passam por uma revisão independente, feita por uma sessão nova do Claude, sem o histórico de quem escreveu e instruída a tentar quebrar o código. Dois achados de revisão: o circuito fazia duas contas onde bastava uma (caiu de 4.357 para 3.790 portas), e o contrato da cota deixava um estranho gravar uma transferência de valor zero no histórico de outra carteira. A revisão do circuito não achou como comprovar o que não é verdade, e as duas lacunas de teste que apontou foram fechadas.
- Rascunhar os textos desta página e do README.
- Produzir o vídeo, com uma skill de vídeo do Claude, a partir do roteiro e do planejamento feitos pelo time, e refinado com o retorno de quem viu a demo.
- Traduzir o site para inglês e espanhol, a partir do texto em português e do glossário do projeto. A tradução é conferida por teste automático (mesmas chaves e parâmetros nos três idiomas). Uma segunda passada de revisão, também com IA, corrigiu 13 pontos no inglês e 24 no espanhol; não houve revisão humana linha a linha.

O QUE FOI DECISÃO E VERIFICAÇÃO DAS PESSOAS
- As decisões: o desafio, os casos de uso, a rede, o que entra e o que fica de fora, e cada escolha técnica. Cada uma tem um registro em docs/adr/ no repositório, com o contexto e as alternativas descartadas. São 28 registros. A IA ajuda a redigir o registro; a decisão é de quem assina.
- As 5 sessões com pessoas de fora do time, conduzidas pelos integrantes.
- A conferência final: cada integrante roda os testes da sua parte, confere os números desta página e sabe explicar o que entregou.

O QUE A IA NÃO FAZ
No site, nenhuma IA gera texto nem calcula números. As frases do extrato e do comprovante vêm de modelos fixos e testados.
```
