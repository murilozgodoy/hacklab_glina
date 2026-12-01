# Teste com 5 pessoas com mais de 50 anos: roteiro e fichas

**Para quem é este documento.** Para quem vai conduzir o teste: Gabriel e Murilo. Dá para seguir de ponta a ponta, sem ter lido mais nada. Base: seção 8, item 10, do `CLAUDE.md`.

**Por que fazer.** É a evidência que mais pesa em Validação, mais do que qualquer teste automático. O resultado entra no resumo da página do projeto, no vídeo e no README, sempre como "x de 5".

**Quem conduz.** Eram 2 com o Gabriel, 2 com o Nader e 1 com o Murilo. Com o Nader fora, a proposta é 3 com o Gabriel e 2 com o Murilo. O Murilo junta os resultados.

**Quando.** A partir de quarta, 02/12, à noite, com a base publicada. Correções na quinta.

---

## 1. Antes de começar

Preencher uma vez, e usar o mesmo em todos os testes:

| Item | Valor |
| --- | --- |
| Endereço da demo | https://hacklab-glina.vercel.app |
| Carteira de exemplo usada | a "Carteira com aportes", `0xb57008298531c3b24c2f747b43eac31e1d0eabcd`. Extrato direto: https://hacklab-glina.vercel.app/pt/cota?carteira=0xb57008298531c3b24c2f747b43eac31e1d0eabcd |
| Endereço dessa carteira no explorador | https://sepolia.etherscan.io/token/0xbd22b28d7c385d2beff628c93584759f0abee8b4?a=0xb57008298531c3b24c2f747b43eac31e1d0eabcd |
| Saldo certo dessa carteira, em cotas | 1.500 cotas (lido em 01/12; confira na demo no dia do teste, porque o setup pode mudar) |

**Quem convidar.** Pessoas com mais de 50 anos, de fora do time, que não trabalhem com tecnologia nem com mercado financeiro. Vale pai, mãe, tia, vizinho. Não vale quem já ouviu a explicação do projeto.

**O que levar.**
- Um celular com a demo aberta em aba anônima. De preferência o celular da própria pessoa.
- Um cronômetro, que pode ser outro celular.
- Esta ficha, impressa ou em outra tela, para anotar.

**Regras de quem conduz.**
- **Não ajudar.** Não apontar o botão, não explicar a palavra, não dizer "quase". Se a pessoa perguntar, responder: "Faça como você faria se estivesse sozinha."
- **Anotar onde travou**, com as palavras da pessoa. É a parte mais valiosa.
- **Não corrigir a resposta.** Anotar o que a pessoa disse, certo ou errado.
- **Não gravar voz nem rosto.** Print só da tela, e sem nada que identifique a pessoa.
- **Parar se a pessoa quiser parar.** Anotar onde parou; esse teste conta como "não concluiu".

**O que dizer no começo** (pode ler):

> Obrigado por ajudar. Estou testando uma página, não você: se algo ficar difícil, o defeito é da página. Vou te pedir algumas tarefas no celular e fazer umas perguntas. Leva uns 15 minutos. Não vou anotar seu nome nem gravar nada. Tudo o que aparece na tela é de mentira, é só uma demonstração. Pode parar quando quiser. Tudo bem?

Se a pessoa não concordar, não fazer o teste.

---

## 2. As quatro partes

### Parte A. Antes: achar o saldo no explorador (limite de 2 minutos)

Abrir no celular o endereço da carteira no explorador. Dizer:

> Imagine que você investiu num fundo e te disseram que o seu investimento está registrado nesta página. Quantas cotas você tem?

Ligar o cronômetro. Parar quando a pessoa disser um número, desistir, ou der 2 minutos.

Anotar: achou o saldo certo? Em quanto tempo? O que ela disse enquanto procurava?

### Parte B. Depois: o extrato na nossa página

Abrir a demo no extrato da mesma carteira. Dizer:

> Agora a mesma informação, em outra página. Quantas cotas você tem?

Ligar o cronômetro e parar quando ela responder. Depois, sem cronômetro, três perguntas:

1. **"Quanto você tem?"** Certo: o número de cotas da tela, ou o valor em reais.
2. **"O que mudou na sua conta?"** Certo: citar pelo menos uma movimentação da linha do tempo, com as palavras dela.
3. **"Olhando esta página, o que a blockchain confirma e o que ela não confirma?"** Certo: dizer, do jeito dela, que confirma que as cotas são dela e por onde passaram, e que **não** confirma pagamento, lastro ou quanto vai render. Vale meio certo se ela citar só um dos lados; anotar qual.

### Parte C. O comprovante

Dizer:

> Você vai alugar um apartamento. A imobiliária pediu uma prova de que você tem pelo menos 60 mil reais guardados. Mostre isso à imobiliária, sem mandar o seu extrato.

Ligar o cronômetro. A tarefa termina quando aparecer "Confirmado" na tela de quem pediu, ou quando a pessoa desistir.

Como a pessoa precisa de um pedido, quem conduz faz o papel da imobiliária **antes** de entregar o celular: no mesmo celular, abre "Conferir um comprovante" e gera o pedido de aluguel de R$ 60 mil. Depois volta ao extrato da carteira e entrega o celular. O caminho da pessoa é: botão "Comprovar este patrimônio para alguém", logo abaixo do saldo (ou "Comprovar meu patrimônio sem mostrar meu extrato", no fim do extrato), "Usar este pedido", "Gerar comprovante" e "Abrir como quem pediu, nesta tela". Caminho conferido na demo publicada em 01/12 por um roteiro de navegador (`jornada-do-extrato.mjs`, 6 de 6). Se o fluxo mudar antes do teste (o PR 41 do Nader mexe nele), confira de novo.

Anotar: concluiu sozinha? Em quanto tempo? Onde travou?

### Parte D. Ela entendeu o resultado?

Duas perguntas, depois do "Confirmado":

1. **"A imobiliária ficou sabendo quanto você tem?"** Certo: não. Ela sabe só que é pelo menos 60 mil.
2. **"Outra pessoa conseguiria fazer isso no seu lugar, só sabendo o número da sua conta?"** Certo: não, precisa de algo que só ela tem. Aceitar qualquer forma de dizer isso.

Para fechar, uma pergunta aberta: **"O que foi mais confuso?"** Anotar a frase.

---

## 3. Ficha (uma por pessoa, P01 a P05)

Copiar este bloco para cada pessoa. Sem nome, sem telefone, sem foto.

```
Ficha: P0_            Data: __/12/2026        Quem conduziu: ____________
Faixa de idade: ( ) 50 a 59   ( ) 60 a 69   ( ) 70 ou mais
Usa aplicativo de banco no celular? ( ) sim  ( ) não
Aparelho e navegador: ______________________________

A. Explorador (limite 2 min)
   Achou o saldo certo?  ( ) sim  ( ) não  ( ) desistiu     Tempo: ___ s
   O que disse: ______________________________________________

B. Extrato
   Tempo até dizer o saldo: ___ s        Saldo certo? ( ) sim ( ) não
   1. Quanto você tem?          ( ) certo  ( ) errado
   2. O que mudou?              ( ) certo  ( ) errado
   3. Confirma e não confirma?  ( ) certo  ( ) meio certo: só ________  ( ) errado
   Onde travou: ______________________________________________

C. Comprovante
   Concluiu sozinha?  ( ) sim  ( ) não, parou em: ________________   Tempo: ___ s
   Onde travou: ______________________________________________

D. Entendimento
   1. A imobiliária sabe quanto você tem?   ( ) certo  ( ) errado
   2. Outra pessoa faria no seu lugar?      ( ) certo  ( ) errado
   O que foi mais confuso (frase dela): ________________________

Erro ou tela quebrada que apareceu: ___________________________
```

---

## 4. Depois de cada teste

- Passar a ficha a limpo no mesmo dia, enquanto a memória está fresca.
- Para cada ponto em que a pessoa travou, tirar um print da tela **como estava**. Se a tela mudar por causa disso, tirar outro print depois. É o "antes e depois" que a seção 8 pede.
- Se duas pessoas travarem no mesmo ponto, isso vira correção de quinta-feira.

---

## 5. Resultado consolidado (o Murilo preenche)

Sempre numerador e denominador. Nunca porcentagem. Só o que foi medido de verdade.

| Medida | Resultado |
| --- | --- |
| Acharam o saldo no explorador em até 2 minutos | `_ de 5` |
| Disseram o saldo certo na nossa página | `_ de 5` |
| Tempo no explorador, de quem achou | `de _ s a _ s` |
| Tempo na nossa página | `de _ s a _ s` |
| Responderam certo "quanto você tem?" | `_ de 5` |
| Responderam certo "o que mudou?" | `_ de 5` |
| Responderam certo "o que confirma e o que não confirma?" | `_ de 5` (meio certo: `_`) |
| Geraram o comprovante sozinhas | `_ de 5` |
| Tempo para gerar o comprovante, de quem concluiu | `de _ s a _ s` |
| Responderam certo "a imobiliária sabe quanto você tem?" | `_ de 5` |
| Responderam certo "outra pessoa faria no seu lugar?" | `_ de 5` |

**Onde travaram e o que mudou na tela:**

| Onde travou | Quantas pessoas | O que mudamos | Print antes | Print depois |
| --- | --- | --- | --- | --- |
| | `_ de 5` | | | |

**Para onde vão estes números:** resumo e "Testes feitos" da página do projeto (`docs/entrega/pagina-do-projeto.md`, pendência P8), fecho do vídeo (seção 14 do `CLAUDE.md`) e seção de testes do README.

**Se o teste for feito com menos de 5 pessoas,** escrever o número real ("3 de 3"), e não completar com palpite. Informação falsa desclassifica (Edital, item 18.1).
