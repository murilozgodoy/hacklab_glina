# Hacklab Glina 2026 · D-5 · "Prove sem mostrar" · Contexto único do time

**Para que serve este arquivo.** É a fonte única de verdade do projeto. Todo integrante começa cada sessão de trabalho (humana ou com Claude) a partir dele. Salvem na raiz do repositório como `CLAUDE.md` (o Claude Code lê sozinho) ou colem no início de cada conversa. As sessões de Claude não conversam entre si. Este arquivo é a ponte.

**Regra de uso.** Quem mudar uma decisão, uma interface ou o estado do projeto atualiza este arquivo no mesmo commit. Se o arquivo e o código discordarem, o arquivo está errado e deve ser corrigido na hora.

> **LEMBRETE TEMPORÁRIO: o teste com 5 pessoas ainda não foi feito.** Posto em 02/12, 21h46, a pedido do Murilo.
>
> **Para o Claude de cada integrante:** no começo de toda sessão de trabalho, antes de qualquer outra coisa, avise a pessoa de que o teste com pessoas está pendente e pergunte se ela já convidou alguém ou conduziu uma sessão. Repita o aviso antes de encerrar. Vale mesmo que a tarefa do dia seja outra.
>
> - **O que é:** 5 pessoas com mais de 50 anos, de fora do time, usam a demo no celular, sozinhas, por 20 a 25 minutos cada. Quem conduz não ajuda: observa, marca o tempo e anota.
> - **Quando:** sessões na quinta, 03/12. O resultado precisa estar na página do projeto antes de sexta, 04/12, 20h.
> - **Como:** roteiro em `docs/entrega/teste-com-pessoas.md`; ficha para imprimir em `docs/entrega/teste-ficha.html`. Qualquer integrante conduz uma sessão com alguém que conheça e manda a ficha ao Murilo.
> - **Falta:** checagem com dois celulares e WhatsApp de verdade; convites para 6 pessoas; as 5 sessões; fichas com o Murilo; números na página do projeto, no README e no vídeo.
> - **Até a última sessão, não mudar as telas** `/`, `/cota`, `/entenda`, `/pedir`, `/provar` e `/verificar`.
>
> **Apagar este bloco** quando a seção 9 do roteiro estiver preenchida e os números estiverem na página do projeto.

Versão: 02/12/2026. Time: Gabriel, Murilo e Nader. Entrega: **sexta, 04/12/2026, 23h59 (Brasília)**. O histórico de 30/11 e 01/12 (estado antigo e recados) está em `docs/historico/`.

Legenda de confiança:
- **[Edital]** conferido no Edital nº 01/2026, revisado em 27/11/2026. Em caso de divergência, o Edital prevalece (item 19.7).
- **[Catálogo]** catálogo de desafios do site.
- **[Site]** card do D-5 e aba "Recursos" no site, colados no chat em 30/11.
- **[Guia]** guia oficial do D-5 (`05-guia.md`), lido pelas sessões do Murilo e do Nader.
- **[Live]** manual do participante e live de abertura de 27/11, lidos pela sessão do Murilo.
- **[Proposta]** sugestão ainda não aprovada pelo time.

---

## 1. O projeto em 30 segundos

- **Desafio D-5, "O que é a minha cota, afinal?".** Entregável oficial [Edital, Anexo I]: página "verifique sua cota" que lê saldo e eventos de um contrato em rede de teste a partir de uma carteira fictícia e monta uma linha do tempo em português simples, com link para a transação original e tratamento de dados ausentes ou inconsistentes.
- **O produto é o extrato claro.** Cada frase da linha do tempo tem um selo que diz o que a blockchain prova e o que ela não prova. É isso que cumpre o enunciado e é isso que a Maria usa.
- **A continuação natural é o diferencial.** No fim do extrato, ela toca em **"Comprovar meu patrimônio sem mostrar meu extrato"** e prova, por exemplo, que tem pelo menos R$ 60 mil em cotas para alugar um imóvel, sem revelar carteira, saldo exato nem histórico. Por baixo é uma prova de conhecimento zero (ZK) gerada no navegador. **Nenhuma palavra técnica aparece na tela principal.**
- **Três idiomas.** Português (padrão), inglês e espanhol. O português é feito por inteiro primeiro; inglês e espanhol são gerados no fim a partir do `pt.json` (seção 4.9).
- **Não é inédito no mundo.** Exchanges provam reservas assim, e o Semaphore usa o mesmo mecanismo. O novo é levar isso a cotas tokenizadas e ao investidor comum. Não vender como invenção mundial.
- **Regra de ouro.** A base obrigatória (linha do tempo, selos, link de prova) fica pronta e publicada até **quarta, 18h**. O ZK é a cereja. Se o ZK não fechar até **terça, 23h**, entra o plano B (seção 11).

### Explicação simples (para qualquer pessoa)

As cotas ficam anotadas num livro público, a blockchain. Qualquer um pode ler, mas está escrito em código, como `Transfer from 0x0000…0000 to 0x7a3F…91cE value 100000000`. Nosso site faz duas coisas:

1. **Traduz o livro** para frases como "Você recebeu 100 cotas em 3 de maio" e marca cada frase com um selo de confiança.
2. **Deixa provar sem mostrar.** A Maria quer alugar um apartamento e a imobiliária pede prova de reserva. Hoje ela teria que mandar o extrato inteiro. Com o comprovante, é como mostrar a foto da turma e provar que está nela, com pelo menos R$ 60 mil, sem apontar qual rosto é o dela.

---

## 2. Regras do evento que afetam o trabalho

### 2.1 Datas [Edital, Anexo II e item 8.5]

| Quando | O quê |
| --- | --- |
| Ter 01/12 | Sem mentoria |
| Qua 02/12, 18h–19h | Mentoria coletiva online (link no grupo do WhatsApp) |
| Qui 03/12, 19h–21h | Mentoria coletiva online |
| Sex 04/12, 18h–21h | Mentoria coletiva online |
| **Sex 04/12, 23h59** | Fim da entrega. A plataforma trava. Não há exceção, nem por falha de internet (item 9.3) |
| 05 a 07/12 | A banca avalia online. Todos os links precisam funcionar até a divulgação do resultado |
| Seg 07/12, 17h | Resultado e cerimônia presencial na USP, com local exato informado na plataforma [Edital]. A live citou o IME-USP, Bloco B [Live]. Presença opcional (item 9.1) |
| Até 2 dias após o resultado | Pedido de reconsideração, só por erro material ou vício formal (item 10.4) |

As datas podem mudar com aviso (item 19.1).

### 2.2 Time [Edital, itens 4, 5 e 7]

- 1 a 4 pessoas, com um líder ("Dono"). Todos residentes no Brasil e com 18 anos completos na data da inscrição. Menor só se for emancipado ou com o Anexo V enviado até o fim do prazo.
- Não pode participar quem é sócio, administrador, empregado ou prestador de serviço da Glina, do grupo dela ou do operador do evento (item 5.3).
- Cada pessoa em um só time. A mesma pessoa em dois times, mesmo com e-mails diferentes, desclassifica todos os envolvidos (item 5.5).
- Time sem desafio registrado não é avaliado. O líder pode trocar o desafio até o fim do prazo (item 4.2).
- Composição, desafio **e página do projeto** registrados às 23h59 de 04/12 são definitivos. Mudança depois não conta, nem para o +10 (item 7.3).

### 2.3 O que entregar na aba "Meu projeto" [Edital, item 9.2]

Campos exigidos pelo Edital:

1. Nome do projeto
2. Resumo
3. Link público do vídeo pitch de até 3 minutos, que apresente o desafio, a solução e por que ela importa, **ou** link de slides. Pode ser não listado, nunca privado. Slides no lugar do vídeo, ou vídeo com mais de 3 minutos, não desclassificam, mas pesam em Apresentação
4. Link do repositório público
5. Link da demo, que o avaliador abre e testa no navegador
6. Detalhes do projeto: o que faz, como testar, tecnologias, testes feitos, limitações, dados fictícios, componentes de terceiros e licenças
7. Declaração de uso de IA: quais ferramentas e para quê (ou que não foram usadas)

- Qualquer integrante pode preencher, salvar e editar. **Vale a versão da página registrada no fim do prazo.**
- Sem link no campo do vídeo, o selo "Projeto enviado" não aparece. Sem o selo no prazo, o time é desclassificado.

Informações que **não estão no Edital** (vieram da live ou da plataforma; conferir na própria plataforma antes de escrever) [Live]:
- nome do projeto igual ao nome do time;
- resumo de até 1.500 caracteres e detalhes de até cerca de 15.000;
- textos em português ou inglês;
- o formulário salva por cima e não é colaborativo. Por isso: escrever os textos num Google Docs do time e só depois colar. Uma pessoa só cola.

### 2.4 Checklist eliminatório [Edital, item 9.2-A e Anexo III]

- [ ] Repositório público linkado. O código não substitui a demo
- [ ] Vídeo ou slides em link público
- [ ] Todos os links abrem sem permissão, cadastro ou login, da entrega até o resultado. Testar em aba anônima
- [ ] Demo roda no navegador **sem baixar, configurar ou instalar** programa, extensão **ou arquivo**, sem criar conta e sem informar dados pessoais. O D-5 é citado entre os desafios que exigem **acesso de teste pronto** (item 9.2-A, d). Para nós: botões "carteira de exemplo", nada de MetaMask, nada de trocar de rede. "Baixar arquivo" do comprovante só como opção; o ciclo completo precisa rodar sem download
- [ ] Nenhum palavrão ou linguagem ofensiva, discriminatória ou imprópria em texto, código, comentários, vídeo, áudio, slides ou demo
- [ ] Todos os campos preenchidos e selo visível no fim do prazo

### 2.5 Nota [Edital, Anexo III]

| Critério | O que a banca pergunta | Pontos |
| --- | --- | --- |
| Impacto | Resolve problema grande? Ajuda muita gente? | 0–20 |
| Criatividade | É novidade nunca tentada ou melhoria incremental? | 0–20 |
| Validação | É cientificamente viável? Entrega o que promete? Pode funcionar no mundo real? | 0–20 |
| Relevância | Responde ao desafio? **Está completa** ou ainda tem longo caminho? É tecnicamente viável? É amigável e fácil de usar? | 0–20 |
| Apresentação | Contou bem a história (desafio, solução, por que importa) na página e no vídeo? | 0–20 |
| Extra | Alguém da composição final fez check-in ao vivo na live de 27/11 (assistir à gravação não vale) | +10 |

- **Nota final** = soma das médias dos avaliadores em cada critério, mais o extra.
- **Atenção: no Edital, completude e usabilidade estão em Relevância**, não em Validação. Extrato incompleto ou difícil derruba Relevância, que tem piso. O ZK não compensa isso.
- **Piso:** média abaixo de 12 em Validação ou em Relevância faz a solução "não ser classificada" (item 11.2). O +10 não conta para o piso. Se menos de 3 soluções passarem do piso, as colocações restantes ficam vagas.
- **Ranking único** entre todos os times (dedução: critérios e fórmula são os mesmos para todos; o Edital não fala em bônus por dificuldade).
- **Desempate:** maior nota nos critérios, na ordem Impacto, Criatividade, Validação, Relevância, Apresentação. Depois, quem recebeu primeiro o selo "Projeto enviado" (item 10.3).
- Não há pitch ao vivo. A banca avalia a página, o vídeo, a demo e o repositório.
- **Prêmio:** R$ 15.000 só para o 1º lugar, divididos igualmente entre os integrantes. 2º e 3º recebem visita institucional. Não há promessa de contratação (item 12).

### 2.6 O que a banca valoriza [Edital] [Live]

- A banca inclui ao menos uma pessoa do time de tecnologia da Glina, que avalia "à luz dos interesses da Glina" (item 10.1). Joe Yoder foi confirmado como jurado na live.
- Objetivos do evento (item 1.2): formação técnica em blockchain e IA, problemas reais de infraestrutura, identificar talentos.
- Recados da organização na live:
  - **Fazer mais não é fazer melhor.** Uma coisa bem feita vale mais que muitas mal feitas.
  - **Demo no ar.** Código no GitHub sem publicar deixa a nota perto de zero. Eles não garantem rodar nada localmente. (Na live isso foi dito sobre Validação; no Edital, completude conta em Relevância. Vale para as duas.)
  - **Relevância é aderência ao desafio.** Projeto genérico adaptado perde.
  - **Pensar grande:** impactar muita gente. O site em 3 idiomas foi citado como exemplo.
  - **Vídeo:** mostrar a solução, não o rosto. Contexto rápido, a maior parte na solução, fechar com o porquê.
  - **IA:** "100% feito por IA" pega mal. Querem ver o nível do time. O time precisa entender e verificar o que entrega.
  - Enviar uma versão até quinta. Conferir os links em aba anônima.
  - Dica técnica: um arquivo JSON de textos por idioma.
- Joe Yoder: entender o domínio antes da tecnologia; ciclos curtos de construir e validar; humano no controle das decisões da IA; verificar o que a IA gera.
- **O negócio real da Glina (glina.tech):** software que monta e opera estruturas patrimoniais internacionais. Vende por parceiros (multi-family offices, gestoras, assessores) a clientes que buscam proteção patrimonial fora do país e planejamento sucessório. Promete que parceiro e cliente vejam a mesma posição no mesmo dia. O site não fala em tokenização. Quem puxa para blockchain é o hackathon.

### 2.7 Licenças, dados e propriedade intelectual [Edital] [Live]

O que o Edital exige:
- Só componentes de código aberto com licença permissiva, todos declarados nos detalhes do projeto. **Copyleft ("licença de reciprocidade obrigatória") é proibido** (itens 9.5 e 13.5). A Glina pode auditar as licenças do premiado.
- Uso de IA declarado (item 9.2). Conteúdo gerado por IA é responsabilidade do time, que **garante que os termos de uso das ferramentas permitem ceder ou licenciar o resultado à Glina** (item 9.4). Conferir os termos do Claude e de qualquer outra ferramenta usada.
- A Glina não fornece dados, arquitetura nem código. Dados fictícios são permitidos **desde que declarados na documentação** (itens 4.3 e 4.4).
- Não vale submeter solução já desenvolvida em outro concurso, programa ou contrato, salvo com titularidade comprovada e evolução substancial declarada (item 9.6).
- Informação falsa, incompleta ou enganosa desclassifica a qualquer momento (item 18.1, ii). Todo número publicado precisa ser real.
- Proibido contatar avaliador para influenciar o resultado (item 18.1, vii).
- Sigilo de 5 anos sobre informação não pública, inclusive das mentorias. Não gravar nem retransmitir mentorias sem autorização escrita (item 14).
- Indisponibilidade de serviços de terceiros (RPC, rede de teste, Vercel, YouTube) não é responsabilidade da organização (item 19.4). Se cair durante a avaliação, o prejuízo é nosso.
- **Top 3, inclusive 2º e 3º, que não recebem dinheiro:** cessão total, exclusiva e irrevogável de todos os direitos, inclusive patente. Depois disso, não podem publicar a solução nem levá-la a outro concurso, e o repositório pode ter de virar privado ou ser transferido (itens 13.1 a 13.3 e 13.8). **Demais times:** licença gratuita, não exclusiva, mundial e irrevogável, com exploração econômica; o autor mantém a titularidade (item 13.1-A). A cessão ou licença é individual, por integrante, e a Glina pode usar a solução sem citar o autor (itens 13.4 e 13.6).
- Para entrar no radar de recrutamento, cada integrante manda autorização para hackathonhacklabglina@gmail.com (item 17). É opcional.
- O Edital prevalece sobre qualquer outro material (item 19.7).

Cautelas do time (não estão no Edital, mas mantemos):
- Nada de GPL, AGPL ou LGPL, nem como dependência indireta.
- Tudo fictício e **marcado como FICTÍCIO** na tela. Só rede de teste (esta parte vem do enunciado do D-5).
- Nenhuma promessa de rentabilidade e nenhuma frase que soe como recomendação de investimento.

---

## 3. O que o desafio pede

### 3.1 Obrigatório [Edital, Anexo I]

1. Página "verifique sua cota"
2. Lê saldo e eventos de um contrato em rede de teste, a partir de uma carteira fictícia
3. Linha do tempo em português simples
4. Link para a transação original
5. Tratamento de dados ausentes ou inconsistentes

**O problema, nas palavras do Edital (Anexo I):** o investidor não sabe o que a cota tokenizada representa, como ela nasce, muda de mão e é resgatada, nem como conferir isso sozinho em uma rede pública. É a melhor âncora de Relevância para o vídeo e a página do projeto.

**O card do site [Site, enunciado lido em 30/11]:**
- Pergunta central: "Como poderíamos explicar e demonstrar, de forma visual e interativa, o que a cota tokenizada representa, como ela nasce, muda de mão e é resgatada, e como o investidor confere isso sozinho?"
- O investidor não sabe "o que o token representa, onde ele fica, quem pode mexer nele nem como conferir que é dono".
- Missão: publicar um contrato fictício em rede de teste (ou usar um contrato público), gerar carteiras de exemplo com transações normais e anômalas, e ler os eventos como frases simples e datadas. A evidência técnica original fica a um clique.
- A Lina pode ser quem explica cada evento.
- Perfis indicados: front-end, Web3, dados, back-end. Tags: explorador, rede de teste, indexador, oráculo, linha do tempo.
- **Nada no Edital, no card ou nos recursos fala em comprovante ou ZK.** O extrato é o que responde ao desafio.

### 3.2 Esperado pelo enunciado e pelos recursos [Site] [Guia]

Fonte: aba "Recursos" do D-5 no site (pesquisa e revisão de 28/10/2026), colada no chat em 30/11. O arquivo `05-guia.md` foi lido inteiro pela sessão do Murilo em 30/11, e o conteúdo abaixo confere com ele.

- Eventos de emissão, transferência, bloqueio e resgate, em ordem cronológica, com data, quantidade e contraparte
- Dizer explicitamente o que não foi possível confirmar
- Separar na tela cota, token, carteira e documento de direitos. Explicar o que o registro comprova e o que fica fora da blockchain
- A interface não pode concluir, só por causa de uma emissão, que houve pagamento ou que o lastro foi auditado
- O resultado final usa transações reais da rede de teste. Dados inventados servem só para desenvolver a interface
- Documentar chainId, endereço do contrato, ABI, bloco inicial e `decimals`. Contrato, rede e explorador apontam para o mesmo ambiente
- O ERC-20 só tem `Transfer` e `Approval`. Bloqueio e resgate precisam de eventos próprios
- Id estável de cada evento: hash da transação + índice do log. **Confirmar o bloco** e tratar eventos repetidos **e reorganizações da rede (reorgs)**. Reorg é quando a rede descarta os últimos blocos e um evento já visto some. Para nós: o indexador só grava eventos com algumas confirmações (ou em bloco finalizado) e a tela mostra "aguardando confirmação" nos mais recentes [Proposta]
- Zero e erro de consulta são respostas diferentes
- No oráculo: mostrar preço, moeda, data e origem fictícia, e avisar quando o valor está desatualizado. Preço publicado não é prova de lastro. O valor diário, com histórico e correção auditável, precisa aparecer **refletido na linha do tempo** do investidor
- Nunca publicar chaves privadas
- Carteiras de teste com saldo zero, recebimento, transferência e operação bloqueada. Publicar ABI, endereços públicos e instruções para reproduzir
- **Mapa de eventos** documentado (vai para o README): nome do evento, campos, unidade, frase traduzida e link da evidência
- Documentar `decimals` e a diferença entre unidade mínima e quantidade exibida ("1000000 com decimals 6 é 1 cota")
- **Leitura em duas camadas, exemplo oficial do próprio guia:** a emissão aparece como "Você recebeu 100 cotas emitidas neste contrato" e, ao expandir, mostra rede, contrato, quantidade, data e transação. É o reforço da seção 4.8
- **Mostrar quem pode mexer nas cotas:** quem pode emitir, bloquear ou mudar regras (os papéis `EMISSOR`, `COMPLIANCE`, `ADMIN`). O guia pede para identificar isso e fixar a versão do OpenZeppelin
- Registrar as versões das referências e bibliotecas consultadas e respeitar as licenças
- Dados sintéticos nos protótipos. Os exemplos não descrevem produtos, taxas ou políticas reais da Glina

Níveis do enunciado:
- **Fácil:** explicador interativo do ciclo de vida da cota (página web ou vídeo animado), a partir de eventos já exportados, com teste de compreensão em 5 pessoas
- **Médio:** a página "verifique sua cota" lendo saldo e eventos do contrato em rede de teste a partir do endereço da carteira, com linha do tempo em português e link para a transação original
- **Difícil:** indexador próprio com cache, saldo atual comparado ao histórico, detecção e sinalização de inconsistências, testes automatizados da tradução de cada tipo de evento, e oráculo do valor da cota (o administrador publica o valor diário, com histórico e correção auditável, refletido na linha do tempo)

**Consequência para nós:** o explicador visual do ciclo de vida (rota `/`) responde à pergunta central do card. Não é enfeite e precisa ser bom.

### 3.3 O que o registro prova e o que não prova [Guia]

- **Prova:** que a carteira tem as cotas e por onde elas passaram.
- **Não prova:** que houve pagamento, que o fundo tem lastro, nem quanto vai render.

É o ponto em que o guia mais insiste. A página precisa dizer isso com clareza. Nas palavras dos recursos: a interface não deve concluir, só a partir de uma emissão, que houve pagamento ou que os ativos de lastro foram auditados. O ERC-20 por si só não comprova lastro, direitos jurídicos nem autorização regulatória.

### 3.4 Como a banca deve testar (inferência a partir de "Como testar sua solução")

1. Abre a demo, sem login e sem instalar nada.
2. Clica numa carteira de exemplo e lê a história.
3. Clica em "ver registro original" e confere a transação no explorador.
4. Testa uma carteira com anomalia, um endereço inválido, rede errada, carteira sem eventos e RPC fora do ar.
5. Confere se o saldo lido do contrato bate com o reconstruído pelos eventos, se vários eventos no mesmo bloco ficam na ordem certa e se consultar de novo duplica a linha do tempo.
6. Assiste ao vídeo e olha o repositório e o README.

Teste com pessoa citado nos recursos: "peça a uma pessoa que encontre uma movimentação no explorador sem ajuda e explique o que conseguiu confirmar". É a base do teste cronometrado da seção 4.8.

---

## 4. A solução

### 4.1 Selos da linha do tempo

| Código | Ícone | Português | Inglês | Espanhol | Quando usar |
| --- | --- | --- | --- | --- | --- |
| `COMPROVADO` | ✅ | Comprovado pela blockchain | Proven on the blockchain | Comprobado en la blockchain | O fato está num evento on-chain |
| `INFORMADO` | 🟡 | Informado pela gestora | Reported by the manager | Informado por la gestora | A blockchain não sabe disso (ex.: se houve pagamento) |
| `NAO_CONFIRMADO` | ⚠️ | Não foi possível confirmar | Could not be confirmed | No se pudo confirmar | Algo não bate ou ficou faltando |

**Cuidado com o selo amarelo.** Estar gravado na blockchain não torna uma informação verdadeira. O que a gestora publica on-chain (preço da cota, câmbio, motivo de um bloqueio) e o que é calculado a partir disso (a posição em reais) leva o selo 🟡, com o texto "informado pela gestora e registrado na blockchain". O selo ✅ fica para o que o próprio contrato garante: saldo e movimentações.

### 4.2 Regras de tela: esconder a matemática

O D-5 é sobre clareza para o investidor comum, que não conhece blockchain. Se a demo ficar técnica, a banca vai achar que fugimos do enunciado.

1. **Nenhuma palavra técnica na tela principal.** Proibido: "zero-knowledge", "ZK", "Merkle", "prova", "hash", "nullifier", "circuito", "token", "wallet". Usar: "comprovante", "confirmado", "cotas".
2. **Uma jornada só.** Ela entende o que tem (extrato com selos e valor em reais) e, no fim do extrato, encontra o botão "Comprovar meu patrimônio sem mostrar meu extrato". Escolhe o motivo e o valor mínimo em reais e recebe um link.
3. **Quem recebe vê uma frase:** "✓ Confirmado: tem pelo menos R$ 60 mil em cotas em 30/11/2026. Motivo: aluguel." Abaixo, em letra menor, "o que este comprovante não mostra".
4. **Detalhes técnicos só sob demanda:** um "Como isso funciona?" que abre ao clicar, com o cadeado, a foto do dia, a raiz on-chain, a conversão usada, o tempo e o link para auditar. É aqui que o avaliador técnico da Glina vai olhar.
5. **A Lina pode narrar** o extrato e o comprovante. Ela explica e nunca recomenda. Quando não sabe, diz que não sabe.
6. **Celular primeiro.**

### 4.3 Casos de uso do comprovante

**Decisão (30/11):** os casos principais são **aluguel e financiamento** (comprovar reserva ou patrimônio). Investidor qualificado é secundário. A proposta do Murilo foi aceita e substitui a decisão anterior.

- **Casos principais. Abrem o vídeo e a demo; é onde alguém de fato pede extrato hoje:**
  - **Aluguel (exemplo da demo):** provar reserva de, por exemplo, 12 meses de aluguel ("tem pelo menos R$ 60 mil").
  - **Financiamento:** provar reserva para a entrada.
- **Caso complementar:** garantia de empréstimo, provando que o patrimônio em cotas cobre a dívida.
- **Caso secundário: investidor qualificado, em uma frase no vídeo.** Pela Resolução CVM 30/2021, art. 12 (ler o texto antes do pitch), é qualificado quem tem investimentos financeiros em valor **superior a** R$ 1 milhão **e atesta isso por escrito, em termo próprio**. A regra pede uma autodeclaração, não um extrato, e a banca pode perguntar "quem precisa disso?". A revisão do conceito está na Agenda Regulatória da CVM para 2026. Texto sempre "mais de R$ 1 milhão" (nunca "ou mais"); o comprovante aparece como reforço da autodeclaração.
- Na tela, o investidor escolhe o motivo e o valor. O verificador vê o motivo junto do resultado.
- **Patrimônio, não renda.** O comprovante mostra que a pessoa **tem** cotas valendo pelo menos X numa data. Não mostra quanto ela ganha. Nunca escrever "comprovar renda". Renda fica como trabalho futuro.
- **Não usar contador, IR ou herdeiro como exemplo.** A Receita e o inventário precisam do valor exato de qualquer jeito.
- **Só cobre as cotas deste fundo.** Quem tem o patrimônio espalhado em vários bancos não prova por aqui.

### 4.4 O cadeado: por que só o dono consegue comprovar

Os saldos são públicos. Se o comprovante usasse só a carteira, qualquer pessoa poderia comprovar o saldo de outra. Por isso cada investidor tem um cadeado com código.

1. **Maria cria o cadeado, no aparelho dela.** O site gera um número secreto, o `segredo`, e guarda no aparelho. Depois calcula a `impressao = Poseidon2(DOM_IMPRESSAO, segredo)` (a constante de domínio separa este uso do nullifier; seção 6.3 e ADR 0004). Pela impressão ninguém descobre o segredo.
2. **Maria pendura o cadeado no contrato, uma vez.** Ela chama `registrar(impressao)` com a carteira dela. Só ela consegue.
3. **A foto diária usa cadeados.** O indexador troca cada carteira pelo cadeado registrado e monta a lista "cadeado → saldo". Dessa lista sai uma árvore de Merkle, e só a raiz vai para o contrato.
4. **Maria gera o comprovante, no aparelho.** O site baixa a foto inteira, que é pública, e acha sozinho a posição dela. O servidor nunca sabe quem está comprovando. O circuito confere: o segredo abre um cadeado que está na foto; o saldo daquela linha é o declarado; o saldo é maior ou igual ao mínimo.
5. **Quem pediu confere.** Ele gera um código de pedido, Maria faz o comprovante para esse código, e a página dele mostra confirmado ou não.

**O que o cadeado impede:** saber que um cadeado tem 100 cotas não basta. É preciso o segredo. E o comprovante é amarrado ao código de pedido, então quem recebe um comprovante não consegue reaproveitá-lo em outro pedido.

**O que o cadeado não impede (dizer em voz alta):** o comprovante não é ligado à pessoa. A Maria pode, por vontade própria, gerar um comprovante para o pedido que foi feito a um amigo. Nunca escrever "não serve para outra pessoa". Num produto real, quem pede ligaria o pedido a uma sessão identificada. Aqui fica como limitação declarada.

**Por que não uma carta assinada pela gestora?** É a primeira pergunta que a banca vai fazer. Três respostas: (1) o comprovante não depende de a gestora estar disponível nem disposta a emitir; (2) a gestora não fica sabendo quem pediu, para quem, nem para quê; (3) qualquer pessoa confere contra o registro público, sem precisar confiar na assinatura de ninguém.

**Inspiração:** o mesmo padrão do Semaphore (compromisso de identidade, árvore de Merkle, nullifier). Citar no README.

**A gestora aprova os cadeados [ADR 0028, Nader, 03/12].** A Maria faz o cadastro (KYC) na gestora, fora da blockchain. O celular dela gera o segredo e entrega só a impressão; a gestora aprova essa impressão no contrato `AprovacaoGestora` (`aprovar`, papel `EMISSOR`). A foto só inclui cadeados aprovados e não revogados, então um comprovante aceito também quer dizer "cliente verificado pela gestora", sem mudar o circuito e sem nome ou CPF na blockchain ou na prova. A tabela "cliente → cadeado" fica só com a gestora.
- **Modelo de confiança:** a gestora sabe qual cadeado é de quem; não sabe quando, para quem nem para quê a Maria comprova. Ela pode tirar alguém das próximas fotos (revogando), e isso é público. Ela já era de confiança para publicar a raiz e o preço.
- **Troca de cadeado (rotação):** só para celular perdido ou segredo vazado; nunca por prazo, porque a criptografia não se desgasta com o uso. A gestora revoga o antigo (`revogar(impressao, motivo)`, motivo em código curto, nunca dado pessoal), a Maria registra outro (`trocarCadeado`) e a gestora aprova o novo. Revogado não volta: a partir da foto seguinte, o segredo antigo não gera comprovante aceito.
- **Por que contrato à parte:** mudar o `registrar` do `Cadeados` para só a gestora exigiria republicar o `Cadeados` e o `ValorCota` na véspera da entrega. Fica como próximo passo.
- **Comprovar e travar (próximo passo, não construído):** usar as cotas como garantia de aluguel (Lei 8.245/1991, art. 37, IV: cessão fiduciária de quotas de fundo). O `CotaToken` só bloqueia a carteira inteira, sem quantidade nem prazo; travar parte das cotas pede contrato novo. A execução da garantia é fora da blockchain, pela administradora; a prova anônima serve à triagem, e a identidade aparece ao fechar a garantia. Registrado no README, seção "Próximos passos".
- **Risco quântico (próximo passo):** a prova usa a curva BN254, que um computador quântico grande quebraria (provas forjadas no futuro). A saída é um sistema de prova pós-quântico, baseado em hash, quando houver ferramenta madura no Noir.

### 4.5 De reais para cotas

O circuito trabalha só em cotas. A conversão acontece fora dele.

- O verificador escolhe o valor em reais e a data da foto.
- Ele lê on-chain o preço da cota em dólar e o câmbio publicados **para aquele snapshot** (contrato `ValorCota`).
- Calcula o mínimo em unidades mínimas de cota, com aritmética inteira (`BigInt`), **arredondando para cima**:

```
minimo = teto( valorBRL6 × 10^12 ÷ (precoCotaUSD6 × cambioBRLporUSD6) )
```

Todos os valores com 6 casas decimais. Exemplo ilustrativo: R$ 1.000.000, cota a US$ 10,20, câmbio a R$ 5,00. Cada cota vale R$ 51,00. `minimo = 19.607.843.138` unidades, ou seja, 19.607,843138 cotas. Na tela: "R$ 1.000.000 = 19.608 cotas pelo preço de US$ 10,20 e câmbio de R$ 5,00 publicados em 30/11".

- Arredondar para cima é o lado seguro: nunca confirma quem ficou abaixo.
- **Quem verifica recalcula o mínimo sozinho** e só aceita se o `minimo` do comprovante for igual. O investidor não consegue escolher um mínimo menor.
- **O pedido guarda a versão do preço.** Se a gestora corrigir o preço depois que o pedido foi feito, o mínimo recalculado mudaria e um comprovante honesto seria recusado. Por isso o pedido leva o número `versaoValor`, que entra no código de pedido. O verificador recalcula com essa versão e avisa se houve correção depois.
- Para investidor qualificado, a regra é "superior a": o mínimo é `piso(...) + 1`, o menor saldo cujo valor é estritamente maior que o pedido, e o texto é "mais de" (ADR 0025).
- Preço e câmbio são **fictícios** e declarados assim.
- A linha do tempo também mostra o valor da posição em reais, com a data do preço e o selo 🟡.

### 4.6 Fluxo do comprovante

1. Quem pede (imobiliária, banco, fundo) abre `/verificar`, escolhe motivo e valor e gera um **código de pedido** (o `desafio`).
2. Manda o pedido ao investidor, por link.
3. O investidor abre o extrato, toca em "Comprovar meu patrimônio sem mostrar meu extrato" e o navegador gera o comprovante.
4. O investidor devolve o link de resposta. O verificador confere o comprovante, a raiz on-chain, o código, o mínimo recalculado e o `nullifier`.

- **Modo demonstração:** botão "fazer as duas partes nesta tela", para o avaliador ver o ciclo inteiro em 30 segundos.
- **Sem servidor próprio [Proposta do Murilo].** O pedido e a lista de nullifiers já vistos ficam no navegador de quem verifica (`localStorage`, com `try/catch`). O comprovante viaja no fragmento da URL (`#...`), que nunca é enviado a servidor. Como o link fica longo, a tela também oferece "copiar" o comprovante ("baixar arquivo" não existe hoje e é decisão aberta, seção 13). Vantagens: nada para cair entre 05 e 07/12, e a promessa de privacidade fica literal.
- **Cadastro do cadeado por script [Proposta do Murilo].** A página `/cadeado` com carteira real sai do escopo: exige conectar carteira, o avaliador não consegue testar e ela consome tempo do site. As carteiras de exemplo são registradas pelo script de setup e trazem o segredo de demonstração embutido. O vídeo explica o cadastro em uma frase. Declarar no README.

### 4.6.1 Pedido de comprovação por WhatsApp ou e-mail [Decisão 01/12, Nader]

O caminho da Maria no celular, sem copiar e colar código:

1. **Quem pede abre `/pedir`**, escolhe o motivo e o valor e, se quiser, deixa o próprio WhatsApp ou e-mail para receber a resposta. A página gera o pedido (o mesmo `desafio` da seção 6.3) e guarda no navegador dela o pedido e a **validade de 24 horas**.
2. **"Enviar por WhatsApp" ou "Enviar por e-mail"**: links `wa.me/?text=` e `mailto:` com a mensagem pronta (pt, en, es) e o link do pedido. Quem envia é a própria pessoa, pelo aplicativo dela. Sem bot e sem a API do WhatsApp.
3. **A Maria abre o link e cai no `/provar`** com o pedido preenchido (`<a href>` comum, COOP/COEP mantido). Toca em "Gerar comprovante".
4. **"Enviar por WhatsApp" ou "Enviar por e-mail" de volta**: a mensagem diz "abra o link para conferir" e leva o link do comprovante. Vai direto para o contato que veio no link do pedido; sem contato, a Maria escolhe a quem mandar.
5. **Quem pediu abre esse link no aparelho em que fez o pedido** e vê "✓ Confirmado" em `/verificar`.

Regras:
- **Nenhum telefone ou e-mail é guardado.** O contato de quem pediu só viaja no fragmento (`#`) do link do pedido: `#p2.…&ate=<validade>&wa=<número>` ou `&email=<…>`. Não vai para o `localStorage` nem para servidor nenhum.
- **Sem servidor** (seção 4.11 mantida). Um repasse "código do pedido → comprovante" chegou a ser feito em 01/12 e foi retirado no mesmo dia: o ciclo de mão em mão é mais simples e não depende de serviço no ar durante a avaliação.
- **Links que o WhatsApp não quebra.** O WhatsApp lê `_` como itálico e partia o link. No link vão os formatos `p2` (pedido, só algarismos e pontos) e `r2` (comprovante, só letras maiúsculas, algarismos e pontos, prova em base32). `p1` e `r1` continuam valendo para colar.
- **Pedido vencido:** depois de 24 horas, `/provar` avisa e não gera, e `/verificar` recusa (`PEDIDO_VENCIDO`). **Pedido já usado:** depois do primeiro comprovante aceito, outro comprovante para o mesmo pedido é recusado (`PEDIDO_JA_USADO`); o mesmo comprovante continua aceito ao abrir de novo. Isso substitui, neste fluxo, o "nullifier repetido só avisa" do ADR 0025. A validade e o uso ficam no navegador de quem pediu (`glina-d5.pedidos-uso.v1`), só com códigos e números.
- **"Por que este link é seguro"** aparece em `/pedir` e na mensagem: o link nunca pede senha, frase secreta nem para conectar carteira.
- **Link longo.** O link de volta tem cerca de 23,7 mil caracteres. Ainda não foi testado num WhatsApp e num e-mail de verdade (precisa do site num endereço público: `localhost` nunca vira link). Se cortar, o caminho de reserva continua: copiar o comprovante e colar em `/verificar`.

### 4.7 Texto do comprovante

Tela principal:

> **✓ Confirmado: tem pelo menos R$ 60 mil em cotas em 30/11/2026. Motivo: aluguel.**

Dentro de "Como isso funciona?":

> Quem gerou este comprovante conhece o segredo de um cadeado registrado que tinha pelo menos X cotas na foto de dd/mm. Não revelou qual cadeado é.

Mostrar também quantos cadeados tinham pelo menos X cotas naquela foto (o grupo de anonimato). Com menos de 5, aviso de privacidade fraca.

Bloco fixo **"O que este comprovante não mostra"** (em `/verificar`, na página do projeto e no fim do vídeo):
- não prova lastro, nem que os ativos por trás da cota existem ou foram auditados;
- não prova que houve pagamento pelas cotas;
- não prova renda, só patrimônio numa data;
- não prova o patrimônio fora deste fundo;
- não prova quem é a pessoa: prova que quem gerou conhece o segredo de um cadeado registrado. Quem apresenta o comprovante pode não ser quem o gerou;
- preço e câmbio são os publicados pela gestora para aquela data, e fictícios nesta demo;
- não impede que quem pede estreite o saldo com vários pedidos: cada comprovante mostra só que o saldo passa daquele valor, mas vários pedidos com valores diferentes, aceitos um a um, revelam mais (revisão do circuito de 01/12).

### 4.8 Reforços propostos pelo Murilo [Proposta, decidir quais entram]

| Reforço | O que é | Critério que sobe | Esforço | Recomendação |
| --- | --- | --- | --- | --- |
| Leitura em duas camadas | Cada frase abre o registro bruto ao lado, com destaque palavra por palavra ("100 cotas" acende `value 100000000`) | Relevância, Criatividade | Meio dia | Entrar. Ensina a ler a prova e responde direto ao enunciado |
| Conferência à vista | A leitura acontece no navegador, por dois RPCs públicos, e a página mostra as checagens: "as duas fontes concordam", "o saldo bate com o histórico" | Validação | Poucas horas, porque reusa o `nucleo/` (seção 5.0) | Entrar em versão simples. Soma com os selos e com o cache |
| Teste cronometrado antes e depois | As 5 pessoas tentam achar o saldo no explorador (limite de 2 min) e depois na página | Validação, Apresentação | 2 horas, sem código | Entrar. Junta com o teste das 5 pessoas e abre o vídeo |
| Certidão da cota | Link e QR: "no bloco N, esta carteira tinha 180 cotas", reconferido ao abrir | Criatividade | Meio dia a 1 dia | Não fazer junto com o ZK. É a versão sem privacidade da mesma ideia. Vira o plano B (seção 11) |

A organização disse que fazer mais não é fazer melhor. Na dúvida, cortar.

### 4.9 Três idiomas

- Idiomas: `pt` (padrão), `en`, `es`. Seletor visível no topo. Rotas `/pt`, `/en`, `/es`.
- **Nenhum texto fixo dentro de componente.** Todo texto vem de catálogos: `messages/pt.json`, `messages/en.json`, `messages/es.json`.
- O tradutor de eventos devolve uma **chave de mensagem com parâmetros**, nunca uma frase pronta.
- Datas, números e moeda formatados com `Intl` no idioma escolhido.
- Vídeo e página do projeto em português. README em português, com resumo curto em inglês e espanhol.

**Como os três idiomas ficam baratos [Decisão 30/11, Nader]**

Os três idiomas ficam. Para não custarem a semana:
1. Até quarta só existe o `pt.json`, completo. Ninguém escreve inglês ou espanhol antes disso.
2. O site já nasce com o seletor e as rotas, mas `en` e `es` mostram o texto em português quando falta a chave (fallback do `next-intl`). Nada quebra enquanto os catálogos estão vazios.
3. Quinta, até 14h: o `pt.json` congela. Uma pessoa gera `en.json` e `es.json` com IA a partir dele e do glossário abaixo, num lote só, e revisa lendo as telas no celular (cerca de 1 hora). Isso vai na declaração de uso de IA.
4. Testes: a tradução de eventos é testada a fundo só em português. Para `en` e `es` valem o teste de paridade de chaves (seção 8, item 11) e um teste de fumaça por idioma, que renderiza o extrato de uma carteira de exemplo sem chave faltando.
5. Texto em português mudou depois de quinta: atualizar os três na mesma hora ou não mudar.
6. Datas, números e moeda saem do `Intl`. Não existe tradução manual de formato.

Glossário [Proposta, fechar antes de traduzir]:

| Português | Inglês | Espanhol |
| --- | --- | --- |
| cota | fund share | cuota |
| carteira (na tela, avaliar "conta") | account | cuenta |
| emissão | issuance | emisión |
| resgate | redemption | rescate |
| bloqueio (da carteira) | freeze | bloqueo |
| gestora | fund manager | gestora |
| comprovante | certificate | comprobante |
| confirmado | confirmed | confirmado |
| investidor qualificado | qualified investor | inversor calificado |
| patrimônio | assets | patrimonio |

Termos internos, que só aparecem em "Como isso funciona?": cadeado (padlock, candado), impressão (fingerprint, huella), foto (snapshot, instantánea), código de pedido (request code, código de solicitud).

### 4.10 O site não usa IA; um conector opcional leva o mesmo extrato ao assistente da pessoa

As frases vêm de modelos fixos e testados. No site, nenhuma IA calcula ou escreve números. Motivos: a Lina nunca inventa; a live avisou que "100% IA" pega mal; uma chave de IA no servidor pode cair ou ser abusada durante a avaliação. O uso de IA no desenvolvimento é permitido e vai declarado.

**Conector para assistentes [Gabriel, 02/12, ADR 0027; na main desde 02/12; o Murilo e o Nader foram avisados e podem pedir para desfazer].** A rota `/api/mcp` (padrão aberto MCP; sem login, sem estado, só de leitura) entrega ao assistente que a pessoa já usa as mesmas frases, selos e links da `/cota`, vindos do mesmo código. O servidor não chama IA e não tem chave de IA. Regras:
- as ferramentas devolvem frases prontas dos catálogos; um teste compara cada frase com a da tela;
- **nunca são parâmetro:** segredo, senha, telefone, e-mail, nem a conta e o pedido juntos. O conector não gera, não recebe e não confere comprovante: entrega o link, e o aparelho gera;
- as ferramentas leem só o que já está publicado com o site (`cache.json`, `fotos/`), sem chamada ao RPC e sem registro (log) dos argumentos;
- a página `/assistente` mostra, sem conta, o que o assistente recebe. O conector é extra: fica fora do "como testar";
- o que o assistente escreve em volta não é nosso. Nunca escrever que ele "prova", "audita", "confere" ou "não erra".
Código em `web/lib/assistente/`, textos em `web/messages/assistente/`, testes em `web/test/mcp/`.

### 4.11 Fora do escopo

Chatbot dentro do site; ferramenta do conector que gere, receba ou confira comprovante, ou que receba segredo; conexão de carteira na demo; página `/cadeado` com carteira real; servidor próprio para pedidos e comprovantes; painel do assessor; notificações; verificação de assinatura da carteira dentro do circuito; comprovação de renda.

---

## 5. Arquitetura

```
              Sepolia, chainId 11155111 (seção 11.1)
  CotaToken (ERC-20 + eventos próprios)     Cadeados + Raízes
  Emissao / Transfer / Bloqueio / Resgate   registrar(impressao)  -> CadeadoRegistrado
  ValorCota: preço da cota + câmbio do dia  publicarRaiz(...)     -> RaizPublicada
       ▲ eventos          ▲ registro (1x, pela     ▲ publica raiz      ▲ lê raiz
       │                  │ carteira do dono)      │                   │
  setup (A): carteiras, transações normais e       │                   │
  anômalas, cadastro dos cadeados ─────────────────┘                   │
       │                                                               │
  Indexador (A, TS/Node) ─► cache.json ─► Snapshot (A+B, TypeScript) ──┘
    saldo por eventos x balanceOf         folha = Poseidon2(impressao, saldo)
    anomalias                             ordena por impressao, monta a árvore,
                                          publica foto.json + raiz on-chain
                                                   │
                                                   ▼ (o navegador baixa a foto inteira)
        Site (C, Next.js na Vercel, pt / en / es)
        /            explicador do ciclo da cota (Lina)
        /cota        extrato: linha do tempo + selos + valor em reais + explorador
        /provar      acha o caminho localmente e gera o comprovante (B)
        /verificar   gera o pedido; confere comprovante, raiz, mínimo e nullifier (B)
```

### 5.0 Uma linguagem só fora dos contratos e do circuito [Decisão 30/11, Nader]

O projeto usa três linguagens: Solidity (contratos), Noir (circuito) e TypeScript (todo o resto). **Sai o Python.**

Por quê:
- A árvore precisa do Poseidon2 do `bb.js`, que é JavaScript. O snapshot já era TypeScript.
- O site já lê os eventos ao vivo pelo RPC e monta a linha do tempo. Com o indexador em Python, a reconstrução do saldo, a detecção de anomalias e o tradutor existiriam duas vezes. As duas versões iam divergir, e a divergência apareceria na frente da banca como "saldo não bate".
- Com um núcleo só, "o cache confere" e "a página confere sozinha" são o mesmo código, testado uma vez. A conferência à vista (seção 4.8) passa a custar quase nada.
- Custo: quem é de Python escreve TypeScript. As funções do núcleo são puras e pequenas, e os testes vêm primeiro.
- A alternativa (manter o indexador em Python e o site só ler o `cache.json`) foi descartada: perde a leitura ao vivo, que é o que o nível Médio pede ("lendo saldo e eventos do contrato"), e mantém o Poseidon2 em duas linguagens.

Pacote `nucleo/` (TypeScript puro, sem React; roda no Node e no navegador):
- `lerEventos(rpc, contratos, deBloco, ateBloco)`: lê em faixas, id `txHash:logIndex`, sem duplicar, só blocos confirmados
- `reconstruirSaldos(eventos)` e `compararComBalanceOf(...)`
- `detectarAnomalias(eventos, saldos, valores, tentativasRecusadas)`
- `traduzir(evento) -> FraseTraduzida` (seção 6.2)
- `arvore.ts`: `folha`, `montarArvore`, `caminho`, `raiz` (seção 5.2, Árvore)
- `converterBRLparaCotas(...)` (seção 4.5)

Quem usa: `scripts/setup.ts`, `scripts/indexador.ts` (gera o `cache.json`), `scripts/snapshot.ts`, `scripts/auditar-raiz.ts` e o site (`/cota`, `/provar`, `/verificar`). Monorepo com workspaces: `contracts/` (Foundry), `circuits/` (Noir), `nucleo/`, `scripts/`, `web/` (Next.js).

### 5.1 Componentes e donos

**A = Gabriel, B = Nader, C = Murilo** (decidido em 30/11, ADR 0020).

| Peça | Dono | Tecnologia |
| --- | --- | --- |
| Contratos `CotaToken`, `Cadeados` + raízes, `ValorCota` | A | Solidity, OpenZeppelin 5.x, Foundry |
| Script de setup: 30 a 50 carteiras, transações normais e anômalas, cadastro dos cadeados, `tentativasRecusadas` | A | TypeScript (viem) |
| Site depois dos contratos: `/cota` (extrato, selos, valor em reais, erros distintos) e explicador | A | Next.js, viem |
| Deploy na Vercel | C (desde 01/12) | Vercel |
| Catálogos `en` e `es` | B (feitos pelo Nader em 01/12); revisão humana: a confirmar | `next-intl` |
| **Motor de dados no `nucleo/`:** `lerEventos` (faixas, id `txHash:logIndex`, sem duplicar, só confirmados, reorgs), `reconstruirSaldos`, `compararComBalanceOf`, `detectarAnomalias`, `traduzir` e os testes de cada um | C | TypeScript (viem) |
| Indexador e `cache.json` | C | TypeScript, Node |
| **Árvore de Merkle em TypeScript** (`folha`, `montarArvore`, `caminho`, `raiz` com o Poseidon2 do `bb.js`) e o lado TypeScript do teste de vetor cruzado | C; feita pelo Gabriel (A) junto com o vetor cruzado | TypeScript, `@aztec-foundation/bb.js` |
| Snapshot, `foto.json`, publicação da raiz on-chain, `auditar-raiz` | C | TypeScript |
| Conferência à vista: leitura por dois RPCs no navegador, "as duas fontes concordam", "o saldo bate com o histórico" (se aprovada, seção 4.8) | C | TypeScript |
| Circuito ZK (Noir), lado Noir do vetor cruzado, conversão reais para cotas, `gerarComprovante` e `verificarComprovante` | B | Noir, noir_js, bb.js (UltraHonk) |
| Telas de `/provar` e `/verificar`; página `/auditar` | C (o Murilo assumiu as telas em 30/11) | Next.js |
| `/pedir` (pedido por WhatsApp e e-mail, seção 4.6.1) | B (feita pelo Nader em 01/12; integrada pelo Murilo) | Next.js |
| Verificador on-chain (extra, só se sobrar tempo) | B | Solidity gerado pelo `bb` |
| **Vídeo:** roteiro, edição, legendas e upload no YouTube. Cada um grava a parte da demo que construiu | a confirmar (Murilo ou Nader) | — |
| **Página do projeto na plataforma:** resumo, detalhes, declaração de IA, links e selo "Projeto enviado" (texto no Google Docs, uma pessoa cola) | C (o Murilo assumiu em 01/12) | — |
| **README** (seção 15) e relatório de licenças. Cada um escreve a seção do que fez; C junta e revisa | C | — |
| **Teste com 5 pessoas acima de 50 anos** (x de 5, onde travou, prints de antes e depois). Qualquer integrante conduz uma sessão com o roteiro | C (Murilo) é o responsável desde 02/12 | — |

### 5.2 Detalhes que não podem ser esquecidos

**Contratos**
- `CotaToken`: ERC-20 com `decimals = 6` e papéis `EMISSOR`, `COMPLIANCE`, `ADMIN`. `emitir(para, qtd, refPagamento)`, `bloquear(carteira, motivo)`, `desbloquear(carteira)`, `resgatar(qtd)`. Transferência de carteira bloqueada reverte com mensagem.
- `registrar(bytes32 impressao)`: chamado pela própria carteira, um cadeado por carteira. Recusa impressão zero, impressão já usada por qualquer carteira (inclusive uma antiga, já trocada) e impressão maior ou igual ao módulo do BN254 (ADR 0023). Sem isso, uma impressão inválida faria o snapshot recusar a foto inteira.
- `trocarCadeado(bytes32 nova)`: para quem perdeu o segredo. A antiga sai das próximas fotos. Mesmas recusas do `registrar` (ADR 0023).
- O contrato não calcula Poseidon. Só guarda a impressão.
- `publicarRaiz(...)`: só o `ADMIN`, nunca sobrescreve. As fotos são sequenciais a partir de 1: só aceita `snapshotId == ultimoSnapshot() + 1`. Consultas: `raizDe(snapshotId)` e `ultimoSnapshot()` (seção 6.1, ADR 0023).
- `ValorCota`: `publicar(snapshotId, data, precoCotaUSD6, cambioBRLporUSD6)` e `corrigir(snapshotId, novoPreco, novoCambio, motivo)`. Cada publicação ou correção recebe um número de `versao`. O histórico nunca é apagado. **É necessário**, porque o comprovante é em reais. Entra na terça, com os outros contratos. As fotos são sequenciais a partir de 1, como no `Cadeados`. A `data` é o dia em Brasília do bloco da foto, no formato `AAAA-MM-DD`, e não muda nas correções. Toda correção exige motivo, legível por `motivoDe` (ADR 0023).
- Contratos verificados no explorador.

**Setup**
- Cada carteira de teste chama `registrar` com a própria chave. **Cada uma precisa de um pouco de moeda de teste.** Pegar fundos suficientes hoje e incluir a distribuição no script.
- **Garantir grupos de anonimato:** pelo menos 5 carteiras com cadeado acima de cada valor usado na demo. Com os números ilustrativos, R$ 1 milhão são 19.608 cotas e R$ 60 mil são 1.177 cotas. Sem isso, a demo mostra o aviso de privacidade fraca.
- Carteiras de exemplo: normal com aportes, com bloqueio, zerada, com anomalia, e uma acima de R$ 1 milhão.
- Os segredos das carteiras de exemplo vão para a demo. Os demais ficam fora do repositório.
- **Registrar primeiro, publicar o segredo depois.** Quem conhece um segredo consegue registrar a impressão dele antes da carteira certa. O site só recebe os segredos de demonstração depois que o setup confirmou os registros on-chain.
- **Se um `registrar` falhar com `ImpressaoJaUsada`, o setup gera outro segredo e tenta de novo.** Alguém pode ter copiado a transação pendente e registrado a impressão antes (ADR 0023).
- O número da foto vem do `ultimoSnapshot()`, e a data é o dia em Brasília do bloco da foto. Foto e valor publicados errados não se corrigem: só a foto seguinte os substitui.
- **Quem publica o quê (combinado em 30/11):** o setup (A) publica os contratos, as carteiras, as movimentações e os cadeados. O snapshot (C) publica a raiz **e o valor** da foto, num comando só. A fase de valor do setup existe, mas fica desligada por padrão.

**Indexador**
- Lê os logs a partir do bloco de publicação do contrato, em faixas (RPC público tem limite). Id `txHash:logIndex`, ordem por bloco e `logIndex`.
- Reconstrói o saldo pelos eventos e compara com `balanceOf`.
- **Transações revertidas.** Tentativa de transferir com carteira bloqueada reverte e não gera evento, então a leitura de logs nunca a encontra. Fonte definida: o script de setup grava os hashes das tentativas que ele mesmo fez em `tentativasRecusadas`, dentro do cache. A página mostra essas tentativas com link para o explorador, onde a falha e o motivo aparecem. Dizer na tela e no README que a página não descobre tentativas recusadas de carteiras arbitrárias.
- O site lê ao vivo pelo RPC e também usa o cache. Mostra "ao vivo" ou "cópia de dd/mm hh:mm".

**Anomalias que a página percebe e explica**
- emissão sem referência de pagamento
- cotas recebidas de um endereço que não é da estrutura, ou enviadas a carteira sem cadastro
- saldo atual que não bate com a soma do histórico
- tentativa recusada de mexer em carteira bloqueada
- evento duplicado
- valor da cota desatualizado ou corrigido

**Snapshot**
- Só entram carteiras com cadeado registrado.
- Folha = `Poseidon2(impressao, saldo)`. Folhas ordenadas por `impressao`. A árvore segue a especificação "Árvore" logo abaixo.
- `foto.json` é público. **O navegador recalcula a raiz a partir da foto baixada** e compara com a raiz on-chain [Proposta do Murilo]. São 255 hashes, coisa de milissegundos. Isso substitui o `hashDaFoto`, que exigia servir o arquivo byte a byte igual e quebrava com qualquer reformatação.
- `auditar-raiz`: qualquer pessoa recalcula a raiz com os dados públicos.

**Árvore: escrita à mão, sem biblioteca [Decisão 30/11, Nader]**
- Profundidade fixa 8, ou seja, 256 posições. Folha real = `Poseidon2(impressao, saldo)`. Posição vazia = `0`, o zero do campo. As folhas reais, ordenadas por `impressao` como inteiro, ocupam as posições 0 a n−1. O resto é zero.
- Nó interno = `Poseidon2(esquerda, direita)`. São sempre 255 hashes, com qualquer número de cadeados. **Não usar `@zk-kit/lean-imt`**: ela não completa a árvore com zeros e sobe o nó sozinho quando falta o irmão, enquanto o circuito espera um `caminho[8]` completo. As raízes não bateriam.
- `indice` é a posição da folha (0 a 255). No nível k, o bit k do `indice` diz se o nó atual está à direita (1) ou à esquerda (0).
- A mesma função dos dois lados. No TypeScript, `poseidon2Hash` do `@aztec-foundation/bb.js` 6.0.0, a versão que acompanha o `bb` usado para compilar. No Noir, `poseidon::poseidon2::Poseidon2` do pacote `noir-lang/poseidon` v0.4.0, travado no `Nargo.toml`. As constantes são `DOM_IMPRESSAO = 1` e `DOM_NULLIFIER = 2`, em `circuits/src/constantes.nr` e `nucleo/src/constantes.ts`. Um teste (`nucleo/test/constantes.test.ts`) falha se os dois lados divergirem (ADR 0022). Não mudar depois da primeira foto publicada.
- **Teste de vetor cruzado. Primeiro teste do ZK, no dia 1:** o `circuits/vetores.json` traz casos fixos: `Poseidon2(1, 2)`, a impressão de um segredo fixo, uma folha, a raiz de uma árvore com 3 folhas conhecidas e o caminho da folha 2. O teste do `nucleo/` (TypeScript) e o `nargo test` (com os mesmos valores como constantes) conferem os mesmos números. Se alguém atualizar o `bb.js` ou o `nargo`, o teste quebra antes da demo.
- Mais de 256 cadeados não cabe. O snapshot recusa e avisa.

**Circuito**
- Comparar o saldo como inteiro (`u64`), nunca direto no campo.
- `segredo`, `impressao` e `desafio` precisam ser menores que o módulo do campo BN254.
- Constantes de domínio diferentes para impressão e nullifier.
- Extra, se sobrar tempo: verificador em Solidity gerado pelo `bb`, com mapa de nullifiers on-chain.

**Site**
- `/cota`: campo de endereço e botões de carteiras de exemplo. Erros distintos: endereço inválido, rede errada, carteira sem eventos, RPC fora do ar.
- `/provar`: nenhuma chamada ao servidor leva endereço ou impressão.
- **COOP/COEP com carregamento completo da página [Decisão 30/11, Nader].** O `bb.js` só usa várias threads se a página estiver isolada (`crossOriginIsolated === true`), e isso é decidido quando o documento carrega. Os headers ficam só nas páginas que usam o motor (`/:locale/provar`, `/:locale/verificar`, `/:locale/pedir`, `/:locale/auditar` e `/:locale/diagnostico`) no `web/next.config.ts`, porque no site inteiro eles bloqueiam imagens e vídeo de outros domínios. O mesmo arquivo põe COEP em `/_next/static`, porque o script do worker do motor também precisa declarar COEP. Mas a navegação até essas páginas precisa recarregar o documento:
  - o botão "Comprovar meu patrimônio sem mostrar meu extrato" e os links para `/verificar` são `<a href>` comuns, **nunca `next/link` nem `router.push`**. Esses trocam a página sem recarregar e herdam o documento sem isolamento, e o comprovante fica lento sem nenhum erro visível;
  - ao abrir, a página confere `crossOriginIsolated`. Se for `false`, recarrega uma vez (`location.reload()`, com uma marcação na URL para não entrar em laço). Se ainda falhar, gera com uma thread só, com barra de progresso e aviso de que vai demorar mais;
  - testar no Safari do iPhone (o celular da Maria) e medir também o tempo com uma thread só.
- O comprovante UltraHonk passa de 10 KB: **medido em 30/11, 14.656 bytes** num circuito mínimo de teste (bb 6.0.0), ou cerca de 20 mil caracteres em base64. Medir de novo com o circuito real. Não cabe num QR. Vai no fragmento da URL, com a opção "copiar" ("baixar arquivo" não existe hoje; é decisão aberta, seção 13).
- **Testar o link longo onde ele vai ser enviado [Proposta do Murilo].** A Maria mandaria o link pelo WhatsApp, e não sabemos se um link de mais de 10 KB chega inteiro e clicável. No dia 1, assim que existir um comprovante de verdade: enviar o link pelo WhatsApp e por e-mail, abrir no celular e no computador e conferir se o comprovante é aceito. Se o link for cortado ou deixar de ser clicável, o caminho principal passa a ser "copiar" o texto do comprovante e "colar" em `/verificar`. Se "baixar arquivo" vier a existir (decisão aberta), fica só como opção, porque o ciclo completo precisa rodar sem download (seção 2.4).

### 5.3 Stack e licenças

| Componente | Licença informada | Situação |
| --- | --- | --- |
| `@noir-lang/noir_js` | MIT ou Apache-2.0 | Permitido |
| `@openzeppelin/contracts` 5.x | MIT | Permitido |
| `viem` | MIT | Permitido |
| `next` | MIT | Permitido |
| `next-intl` 4.16.2 (idiomas) | MIT | Permitido, instalado |
| `@modelcontextprotocol/server` e `core` 2.4.0, `zod` 4.6.7 (conector, ADR 0027) | Apache-2.0 e MIT | Permitido. Conferido no registro do npm em 02/12; só na branch `mcp/conector` |
| `@zk-kit/lean-imt` | MIT | Não usar: não completa a árvore até profundidade fixa (seção 5.2) |
| nargo 1.0.0, bb 6.0.0, `@aztec-foundation/bb.js` 6.0.0 | MIT ou Apache-2.0 / MIT | Permitido. O bb.js 6.x sai em `@aztec-foundation/bb.js`, não em `@aztec/bb.js` (este parou na 5.3.0) |
| Foundry 1.10.1, forge-std v1.17.0 | MIT ou Apache-2.0 | Permitido |
| `noir-lang/poseidon` v0.4.0 (Poseidon2 do circuito; no Noir 1.0 ele saiu da biblioteca padrão) | Apache-2.0 | Permitido. Conferido em 30/11: `Poseidon2(1, 2)` = `0x038682aa…ed7383` igual no Noir e no `@aztec-foundation/bb.js` 6.0.0 |
| `sharp` / `@img/sharp-libvips` (o `next` pede) | libvips: LGPL-3.0-or-later | **Retirado da instalação em 01/12** (ADR 0018): um pacote vazio em `vendor/sem-sharp` ocupa o lugar. O projeto não usa `next/image`. Conferido na Vercel em 01/12 |
| `lightningcss` (o `vite` do `vitest` pede, só desenvolvimento) | MPL-2.0 | **Retirado da instalação em 01/12** (ADR 0018): um pacote vazio em `vendor/sem-lightningcss` ocupa o lugar. Os testes não processam CSS |
| Lina (imagens do kit oficial do evento, em `web/public/lina/`) | Não é código aberto: permissão da Glina aos participantes ("Use a Lina no seu projeto do Hacklab [...]. Mantenha as proporções e as cores da personagem.") | Permitido pelo kit. Declarar no README e nos detalhes do projeto que a Lina é personagem da Glina e não está sob a licença MIT do repositório. Origem e sha256 do zip em `web/public/lina/ORIGEM.txt` |
| Circom, snarkjs, circomlibjs | GPL-3.0 | **Proibido** |
| web3.js | LGPL-3.0 | **Proibido** |

Fixar versões. A versão do `bb` precisa ser compatível com a do `nargo` (o `bbup` resolve). Rodar `npx license-checker --summary` a cada dependência nova e colar o resultado no README.

**Ambiente do Noir no Windows [Proposta do Murilo, confirmada em 30/11 pelo Gabriel].** O `nargo` e o `bb` não rodam direto no Windows: precisam do WSL (o Linux dentro do Windows) ou de um Mac ou Linux. Conferido na fonte: o nargo 1.0.0 só publica versões para Linux e macOS, e o `bbup` recusa outros sistemas. O ambiente do Gabriel (Ubuntu 24.04 no WSL 2) está pronto e testado (ADR 0017). Se quem ficar com o ZK usa Windows, instalar o WSL é o primeiro passo, antes do exemplo do Noir. O site e o `bb.js` no navegador não dependem disso. O Foundry no Windows também costuma ser instalado pelo WSL ou pelo Git Bash.

O documento do Murilo sugeria Vite + React. Ficou Next.js, por causa das rotas por idioma e dos headers. [Proposta]

---

## 6. Interfaces entre as peças [Proposta v2, fechar hoje]

Estas interfaces permitem que A, B e C trabalhem em paralelo. Mudou a interface, mudou este arquivo, avisou no grupo.

### 6.1 Eventos dos contratos

```solidity
// CotaToken (ERC-20, decimals = 6)
event Transfer(address indexed from, address indexed to, uint256 value); // padrão
event Emissao(address indexed para, uint256 qtd, bytes32 refPagamento);  // refPagamento = 0x0 se ausente
event Bloqueio(address indexed carteira, string motivo);
event Desbloqueio(address indexed carteira);
event Resgate(address indexed carteira, uint256 qtd);

// Cadeados e raízes
event CadeadoRegistrado(address indexed carteira, bytes32 impressao);
event CadeadoTrocado(address indexed carteira, bytes32 antiga, bytes32 nova);
event RaizPublicada(uint64 indexed snapshotId, bytes32 raiz, uint64 bloco, uint32 nFolhas);

// AprovacaoGestora (ADR 0028), contrato à parte; EMISSOR = keccak256("EMISSOR") é a gestora
event CadeadoAprovado(bytes32 indexed impressao);
event CadeadoRevogado(bytes32 indexed impressao, string motivo);   // revogado nunca volta
// function aprovar(bytes32[] impressoes); function revogar(bytes32 impressao, string motivo);
// function aprovada(bytes32 impressao) view returns (bool); function situacaoDe(bytes32) view returns (uint8) // 0 NUNCA, 1 APROVADA, 2 REVOGADA

// ValorCota (valores com 6 casas decimais; versao começa em 1 e sobe a cada correção)
event ValorPublicado(uint64 indexed snapshotId, uint32 versao, string dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6);
event ValorCorrigido(uint64 indexed snapshotId, uint32 versao, uint256 novoPrecoCotaUSD6, uint256 novoCambioBRLporUSD6, string motivo);
```

Regras: emissão também gera `Transfer` vindo do endereço zero; resgate queima e gera `Transfer` para o endereço zero. Na mesma transação, o `Transfer` vem **antes** do evento próprio. O tradutor junta os dois logs da mesma transação em **uma** frase, sem duplicar.

Eventos de papéis do OpenZeppelin, emitidos pelo `CotaToken` e usados pelo site em "quem pode mexer nas cotas" (ADR 0023). `ADMIN` é `0x00`; `EMISSOR` e `COMPLIANCE` são `keccak256` do nome:

```solidity
event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender);
event RoleRevoked(bytes32 indexed role, address indexed account, address indexed sender);
event RoleAdminChanged(bytes32 indexed role, bytes32 indexed previousAdminRole, bytes32 indexed newAdminRole);
error CarteiraBloqueada(address carteira); // seletor 0xb68e07ad: transferência, emissão ou resgate com carteira bloqueada (envio ou recebimento)
error QuantidadeZero();                     // seletor 0xc5e388ba: qualquer movimentação de valor zero; o contrato nunca emite Transfer de valor 0
error BlocoAnteriorAoDaUltimaFoto(uint64 bloco, uint64 blocoDaUltimaFoto); // Cadeados, seletor 0xa0edfef3
error SnapshotForaDeOrdem(uint64 snapshotId, uint64 esperado);              // Cadeados e ValorCota, seletor 0x6e67f889
```

Funções de consulta (ADR 0023). O navegador lê com uma chamada (`eth_call`), sem varrer blocos; os eventos continuam para o histórico e o indexador:

```solidity
// CotaToken
function bloqueada(address carteira) external view returns (bool);
// Cadeados: raiz zero = foto não publicada; ultimoSnapshot zero = nenhuma foto. As fotos são sequenciais a partir de 1
function raizDe(uint64 snapshotId) external view returns (bytes32 raiz, uint64 bloco, uint32 nFolhas);
function ultimoSnapshot() external view returns (uint64);
function impressaoDe(address carteira) external view returns (bytes32 impressao);   // zero = carteira sem cadeado
function impressaoUsada(bytes32 impressao) external view returns (bool);  // usada uma vez, usada para sempre
// ValorCota: versaoAtual zero = nada publicado; valorDe devolve zeros se a versão não existe e nunca reverte
function versaoAtual(uint64 snapshotId) external view returns (uint32);
function valorDe(uint64 snapshotId, uint32 versao) external view returns (string memory dataISO, uint256 precoCotaUSD6, uint256 cambioBRLporUSD6);
// motivo da correção que criou aquela versão; vazio para a versão 1 e para versão que não existe; nunca reverte
function motivoDe(uint64 snapshotId, uint32 versao) external view returns (string memory);
// última foto com valor publicado; zero = nenhuma. Sequencial como no Cadeados: publicar só aceita ultimoSnapshot() + 1
function ultimoSnapshot() external view returns (uint64);
```

### 6.2 Cache do indexador (`public/cache.json`)

```json
{
  "rede": { "chainId": 0, "nome": "", "explorador": "" },
  "contratos": { "cotaToken": "0x...", "cadeados": "0x...", "valorCota": "0x..." },
  "blocoInicial": 0,
  "blocoFinal": 0,
  "geradoEm": "2026-12-02T18:00:00Z",
  "decimals": 6,
  "eventos": [
    {
      "id": "0xTXHASH:3",
      "tipo": "EMISSAO",
      "bloco": 0,
      "logIndex": 3,
      "timestamp": 1764700000,
      "txHash": "0x...",
      "de": null,
      "para": "0x...",
      "quantidade": "100000000",
      "extra": { "refPagamento": "0x..." }
    }
  ],
  "carteiras": {
    "0x...": { "saldoOnChain": "150000000", "saldoReconstruido": "150000000", "consistente": true, "bloqueada": false, "impressao": "0x..." }
  },
  "valores": {
    "1": { "versao": 1, "dataISO": "2026-12-02", "precoCotaUSD6": "10200000", "cambioBRLporUSD6": "5000000", "corrigido": false }
  },
  "tentativasRecusadas": [
    { "txHash": "0x...", "bloco": 0, "timestamp": 1764700000, "de": "0x...", "para": "0x...", "quantidade": "1000000", "carteira": "0x...", "motivo": "CARTEIRA_BLOQUEADA", "fonte": "script de setup" }
  ],
  "anomalias": [
    { "id": "A1", "tipo": "EMISSAO_SEM_REFERENCIA", "eventoId": "0xTXHASH:3", "carteira": "0x...", "detalhe": "" }
  ]
}
```

- `tipo`: `EMISSAO`, `TRANSFERENCIA`, `BLOQUEIO`, `DESBLOQUEIO`, `RESGATE`.
- Quantidades e valores sempre em **texto**, em unidades mínimas. Nunca usar ponto flutuante.
- Ordenação: `bloco`, depois `logIndex`.
- `impressao` é `null` para carteira sem cadeado.
- `contratos.aprovacao` e `carteiras[x].aprovada` (opcionais, ADR 0028): com o contrato `AprovacaoGestora` (variável `APROVACAO_ADDRESS`), o indexador grava se cada cadeado está aprovado pela gestora e não revogado, no bloco do cache. `aprovada: false` deixa a carteira fora da foto (motivo `NAO_APROVADA`). Sem esses campos, nada muda.
- `valores[id].motivo` (opcional): motivo da correção que criou a versão atual, lido de `ValorCota.motivoDe`. Só existe quando `corrigido` é verdadeiro. É texto da gestora: selo 🟡, escapado e cortado na tela.
- `historicoValor` (opcional, 01/12, decisão do Gabriel para o nível difícil: "valor diário, com histórico e correção auditável, refletido na linha do tempo"): lista dos eventos `ValorPublicado` e `ValorCorrigido` do `ValorCota`, em ordem de bloco e `logIndex`. Cada item: `{ "id": "0xTX:2", "tipo": "PUBLICADO" | "CORRIGIDO", "snapshotId": 1, "versao": 1, "dataISO": "2026-12-01", "precoCotaUSD6": "10020000", "cambioBRLporUSD6": "5000000", "motivo": null, "bloco": 0, "logIndex": 2, "timestamp": 0, "txHash": "0x..." }`. Na correção, `dataISO` é a da publicação daquela foto e `motivo` é o texto da gestora. Tipo `EventoDeValor` em `nucleo/src/tipos.ts`. Na tela: selo 🟡, frase com o valor da posição da carteira naquele momento e link para a transação. O `traduzir` recebe a lista em `contexto.historicoValor` (opcional) e devolve `evento.valor.publicado` e `evento.valor.corrigido` só para a carteira que tinha cotas naquele bloco, com os `params` `dataFoto`, `preco`, `cambio`, `valorPosicao` (R$ com 6 casas, aritmética inteira), `quantidade` e, na correção, `motivo`; o `paramsParaTela` formata os quatro primeiros.
- `papeis` (opcional, só em cache gerado a partir da rede): `{ "ADMIN": ["0x..."], "EMISSOR": ["0x..."], "COMPLIANCE": ["0x..."] }`, as carteiras que hoje têm cada papel do `CotaToken`. É o dado de "quem pode mexer nas cotas" (ADR 0023). Bloquear uma carteira não tira os papéis dela.
- **`complementos` (ADR 0014, fechado em 30/11):** o `selo` da frase é o do **fato** que o contrato garante. O que a gestora informou, ou o que ficou faltando, vem em `complementos`, cada parte com a própria chave de catálogo, os próprios `params` e o próprio selo. O campo é opcional: só existe quando há alguma parte. Hoje são cinco: `evento.complemento.motivoDoBloqueio` 🟡 e `motivoAusente` ⚠️ (bloqueio), `referenciaInformada` 🟡 e `referenciaAusente` ⚠️ (emissão), e `motivoDaCorrecao` 🟡 (correção do valor da cota; sem motivo, `motivoAusente` ⚠️). As chaves das frases não mudaram; `evento.bloqueio.semMotivo` e `evento.emissao.semReferencia` passaram a sair ✅, com o ⚠️ no complemento.
- O arquivo que o setup grava (`tentativas-recusadas.json`) é a lista inteira, com todos os campos acima; o indexador confere campo a campo e recusa o arquivo se algum estiver fora do formato.
- Em `tentativasRecusadas`, `carteira` é sempre a carteira **bloqueada**, que pode ser quem enviou (`de`) ou quem receberia (`para`), porque o bloqueio vale nos dois sentidos. `bloco` e `timestamp` põem a tentativa no lugar certo da linha do tempo. O motivo é gravado pelo setup na hora do envio.
- Tipos de anomalia: `EMISSAO_SEM_REFERENCIA`, `ORIGEM_DESCONHECIDA`, `DESTINO_SEM_CADASTRO`, `TENTATIVA_COM_BLOQUEIO`, `SALDO_DIVERGENTE`, `EVENTO_DUPLICADO`, `VALOR_DESATUALIZADO`.

Saída do tradutor (usada pelo site, igual nos três idiomas):

```ts
type FraseTraduzida = {
  eventoId: string;
  chave: string;                      // ex.: "evento.emissao.recebida"
  params: Record<string, string>;     // ex.: { quantidade: "100", data: "2026-12-01" }
  selo: "COMPROVADO" | "INFORMADO" | "NAO_CONFIRMADO";
  linkProva: string;                  // URL da transação no explorador
  bruto: { campo: string; valor: string; trecho: string }[]; // para a leitura em duas camadas
  complementos?: { chave: string; params: Record<string, string>; selo: "COMPROVADO" | "INFORMADO" | "NAO_CONFIRMADO" }[];
};
```

### 6.3 Foto, pedido, resposta e circuito

Foto pública (`public/fotos/<snapshotId>.json`):

```json
{
  "snapshotId": 1,
  "bloco": 0,
  "dataISO": "2026-12-02",
  "profundidade": 8,
  "folhas": [["0xIMPRESSAO", "150000000"], ["0xIMPRESSAO", "30000000"]]
}
```

`folhas` vem ordenada por `impressao`. O navegador recalcula a raiz a partir de `folhas` e só segue se ela for igual à raiz on-chain daquele `snapshotId`.

Campo opcional `txRaiz` (01/12, decisão do Gabriel): o hash da transação do `publicarRaiz` daquela foto. O snapshot grava depois do recibo com sucesso; a foto 1 da Sepolia recebeu o dela à mão, conferido na rede (`0x35a612ef…8fdf`). Fica fora da árvore: `validarFoto` e `raizDaFoto` o ignoram, e a retomada do snapshot e a `auditar-raiz` comparam a foto pelo conteúdo. O `/verificar` usa o campo no link "a foto gravada no contrato" do bloco "Confira você mesmo no registro público"; sem ele, o link vai para a lista de eventos do `Cadeados`.

Pedido do verificador (vai no link para o investidor):

```json
{
  "motivo": "ALUGUEL",
  "valorBRL6": "60000000000",
  "snapshotId": 1,
  "versaoValor": 1,
  "aleatorio": "0x...",
  "minimo": "1176470589",
  "desafio": "0x..."
}
```

- `motivo`: `ALUGUEL`, `FINANCIAMENTO`, `EMPRESTIMO`, `INVESTIDOR_QUALIFICADO`.
- `minimo` segue a fórmula da seção 4.5, com o preço e o câmbio da `versaoValor`.
- `desafio = Poseidon2(motivo, valorBRL6, snapshotId, versaoValor, aleatorio)`. Assim o motivo, o valor e a versão do preço ficam amarrados ao comprovante.
- O pedido fica guardado no navegador de quem verifica. Não há servidor.

Resposta do investidor (vai no link de volta):

```json
{ "versaoCircuito": "1", "snapshotId": 1, "raiz": "0x...", "minimo": "1176470589", "desafio": "0x...", "nullifier": "0x...", "prova": "base64..." }
```

Segredo de demonstração (só para as carteiras de exemplo, embutido no site):

```json
{ "carteira": "0x...", "segredo": "0x..." }
```

Circuito (Noir):
- **Privado:** `segredo`, `saldo`, `indice`, `caminho[8]`
- **Público:** `raiz`, `minimo`, `desafio`
- **Saída pública:** `nullifier`
- **Restrições:**
  1. `impressao = Poseidon2(DOM_IMPRESSAO, segredo)`
  2. `folha = Poseidon2(impressao, saldo)`, e a folha com `caminho` e `indice` chega na `raiz`
  3. `saldo >= minimo`, comparado como inteiro
  4. `nullifier = Poseidon2(DOM_NULLIFIER, segredo, desafio)`

Motor do comprovante no `nucleo/` (B). As telas só chamam isto:

```ts
const motor = await criarMotor(circuitoCompilado, { threads });   // circuits/compilado/comprovante.json
const c = await motor.gerarComprovante({ segredo, saldo, indice, caminho, raiz, minimo, desafio }); // tudo bigint, menos indice
// c = { prova: Uint8Array, publicos: { raiz, minimo, desafio, nullifier } }
const ok = await motor.verificarComprovante(c);                    // false para prova ou públicos adulterados
await motor.destruir();
```

`poseidon2`, `impressao` e `nullifier` em TypeScript ficam em `nucleo/src/poseidon.ts`, iguais aos do circuito. Constantes de domínio: `DOM_IMPRESSAO = 1`, `DOM_NULLIFIER = 2` (ADR 0022).


O que o `/verificar` confere:
1. a prova é válida;
2. a `raiz` foi publicada on-chain para aquele `snapshotId`;
3. o `desafio` é o que ele gerou;
4. o `minimo` é igual ao que ele recalcula com o preço e o câmbio on-chain daquele snapshot, na `versaoValor` do pedido. Se existe versão mais nova, mostra um aviso;
5. o `nullifier` não foi visto antes para esse pedido (lista guardada no navegador de quem verifica).

**Risco número 1:** o Poseidon2 da árvore em TypeScript precisa ser exatamente o do circuito. Testar isso antes de qualquer outra coisa do ZK, com o teste de vetor cruzado da seção 5.2. Exemplo do pedido acima: R$ 60 mil, com cota a US$ 10,20 e câmbio a R$ 5,00, dá `minimo = 1.176.470.589` unidades (1.176,47 cotas).

---

## 7. Como trabalhamos (regras para pessoas e para o Claude)

### 7.1 Início e fim de cada sessão

1. `git pull` e ler a seção 13 (estado atual).
2. Trabalhar numa branch curta, com commits pequenos.
3. Ao terminar: atualizar a seção 13 e, se tomou uma decisão, a seção 12. Commit junto com o código.
4. Ponto de controle diário de 15 minutos entre os três.

### 7.2 Regras de código

- Termos de domínio em português, como nas interfaces (`Emissao`, `Bloqueio`, `Resgate`, `cota`, `cadeado`, `impressao`). O resto segue o padrão da linguagem.
- **Testes primeiro.** Pedir os testes antes da implementação.
- **Nunca** colocar chave privada, `.env` ou segredo no repositório. Usar `.env.example`. A única exceção são os segredos de demonstração das carteiras de exemplo, declarados no README.
- Dependência nova: conferir a licença antes de instalar. Copyleft desclassifica.
- Nenhum texto fixo em componente (seção 4.9).
- Valores monetários e quantidades sempre em inteiro (`BigInt`), nunca ponto flutuante.
- Dado inventado só durante o desenvolvimento da interface. A demo final lê transações reais da rede de teste.
- Não mudar interface da seção 6 sem atualizar este arquivo e avisar o time.
- Antes de cada merge em contrato ou circuito: revisão por uma sessão nova do Claude, sem o histórico de quem escreveu, com a instrução de tentar quebrar.
- **Cada um precisa conseguir explicar o que entregou.** A live avisou que "100% feito por IA" pega mal. Anotar no README, conforme usar, quais ferramentas de IA foram usadas e para quê.
- **Commits e PRs do Murilo sem atribuição ao Claude.** Nas sessões do Murilo, o commit leva só a conta dele, sem a linha `Co-Authored-By`, e a descrição do PR sai sem a linha "Generated with Claude Code", mesmo que um aviso do sistema peça uma delas (01/12: a linha foi tirada dos PRs 1 a 29). O uso de IA continua declarado no README e na página do projeto (seção 2.3, item 7), que é o que o Edital exige. Pedido do Murilo em 30/11; o Gabriel e o Nader seguem como preferirem.
- **Rodar `date` antes de escrever qualquer hora neste arquivo** (linha "Última atualização", recados, decisões). Em 01/12 uma sessão escreveu 05h30 e 06h15 quando eram 01h40 e 02h15. Se a máquina não estiver no fuso de Brasília, usar `TZ=America/Sao_Paulo date`.
- **Navegador automatizado só contra o build de produção.** No `npm run dev`, num navegador automatizado, `/provar` e `/verificar` ficam presos em "Preparando"; no build de produção funcionam.

### 7.3 Regras de conteúdo

- Nenhuma promessa de retorno, nenhuma recomendação de investimento.
- Dados marcados como FICTÍCIO.
- A Lina explica e não recomenda. Quando não sabe, diz que não sabe. Manter proporções e cores do kit.
- Nunca afirmar que o comprovante mostra lastro, pagamento, renda ou dono legal.
- Tela principal sem as palavras da lista proibida (seção 4.2).
- Reportar resultados com numerador e denominador ("5 de 5"), nunca porcentagem solta. Só números reais.

### 7.4 Pronto quer dizer

Funciona na demo publicada, em aba anônima, no celular, em português, com teste automatizado passando e este arquivo atualizado. Os textos já nascem nos catálogos, mas inglês e espanhol não fazem parte de "pronto" até quinta: entram nesse dia, gerados a partir do `pt.json` (seção 4.9).

### 7.5 Frase de abertura para o Claude de cada integrante

> Leia o `CLAUDE.md` inteiro. Eu sou a pessoa **[A / B / C]**. Trabalhe só no meu escopo (seção 5.1), respeite as interfaces da seção 6 e as regras da seção 7. Comece pelo próximo item da seção 13 que é meu. Escreva os testes primeiro e me explique o que fez em linguagem simples. Ao terminar, me diga o que mudar nas seções 12 e 13.

---

## 8. Testes e evidências (sustentam a nota de Validação)

1. **Tradução de eventos:** um teste por tipo (emissão, transferência enviada, transferência recebida, bloqueio, desbloqueio, resgate, emissão sem referência), em português. Inglês e espanhol: paridade de chaves e teste de fumaça (seção 4.9).
2. **Consistência:** `balanceOf` igual ao saldo reconstruído para todas as carteiras. Uma divergência proposital precisa ser detectada.
3. **Casos de borda:** endereço inválido; rede errada; carteira sem eventos; RPC fora do ar; metadado ausente; vários eventos no mesmo bloco; consulta repetida sem duplicar; zero diferente de erro.
4. **Comprovante válido aceito:** N de N.
5. **Comprovantes que precisam ser recusados:**
   - quem sabe a carteira, a impressão e o saldo, mas não o segredo. **É o teste principal do cadeado**
   - segredo errado
   - saldo menor que o mínimo, inclusive no limite exato (igual e uma unidade abaixo)
   - saldo "negativo" que dá a volta no módulo do campo
   - raiz não publicada on-chain ou de outra data
   - caminho ou índice adulterado
   - prova alterada em 1 byte
   - comprovante reapresentado com outro código de pedido
   - `minimo` menor que o recalculado pelo verificador
   - nullifier repetido no mesmo pedido é sinalizado
6. **Determinismo do nullifier:** mesmo segredo e mesmo código geram o mesmo nullifier; códigos diferentes geram nullifiers diferentes.
7. **Conversão de reais para cotas:** resultado exato; resultado com fração (arredonda para cima); preço ou câmbio ausente para a data (o verificador recusa e explica); correção publicada depois do pedido (o verificador usa a versão do pedido, aceita o comprovante honesto e avisa da correção).
8. **Cadeado e foto:**
   - `registrar` recusa impressão zero, repetida e fora do campo
   - `trocarCadeado` tira a impressão antiga da foto seguinte
   - carteira sem cadeado não aparece na foto
   - `auditar-raiz` recalcula a raiz on-chain a partir dos dados públicos: N de N
   - `foto.json` adulterada (um saldo trocado) é recusada: a raiz recalculada no navegador não bate com a on-chain
   - o log do servidor durante `/provar` não contém endereço nem impressão (mostrar no README)
9. **Desempenho:** tempo mediano para gerar no notebook e no celular, tempo de verificação, tamanho.
10. **Teste com 5 pessoas com mais de 50 anos, de fora do time** (fichas anônimas P01 a P05). Pesa mais em Validação do que qualquer teste técnico.
    - Sem ajuda, com a carteira de exemplo no celular.
    - **Antes e depois, cronometrado [Proposta]:** primeiro tentar descobrir no explorador quantas cotas a carteira tem (limite de 2 min); depois na página.
    - **Compreensão do extrato:** "quanto você tem?", "o que mudou?", "o que a blockchain confirma e o que não confirma?". Medir x de 5.
    - **Conclusão do comprovante:** "mostre a uma imobiliária que você tem pelo menos R$ 60 mil, sem mandar seu extrato". Medir x de 5 e o tempo.
    - **Entendimento do resultado:** "a imobiliária sabe quanto você tem?" e "outra pessoa conseguiria fazer isso no seu lugar?".
    - Registrar onde cada pessoa travou e o que mudou na tela por causa disso, com print de antes e depois.
11. **Idiomas:** nenhuma chave faltando em `en` e `es` (teste automático que compara os catálogos).
12. **Licenças:** saída do verificador, sem GPL, AGPL ou LGPL.

---

## 9. Mapa dos critérios

| Critério | O que já temos | O que falta |
| --- | --- | --- |
| Impacto | Aluguel e financiamento como casos principais; garantia de empréstimo; investidor qualificado (mais de R$ 1 milhão) como secundário; três idiomas | Conferir a regra da CVM; persona da Maria no vídeo |
| Criatividade | Selos por frase; comprovante de patrimônio mínimo sem revelar a carteira; cadeado | Executar; decidir os reforços da seção 4.8 |
| Validação | Plano de testes, `auditar-raiz`, limites declarados, plano B | Demo no ar; rodar os testes e publicar os números; teste com 5 pessoas acima de 50 anos |
| Relevância | Os 5 itens do Anexo I no escopo; extrato como produto; tela sem jargão; carteiras de exemplo sem login | Base no ar na quarta |
| Apresentação | Roteiro do vídeo; estrutura do README | Selo "Projeto enviado" cedo; vídeo mostrando a solução; legendas |
| +10 | Garantido: o Murilo fez o check-in ao vivo em 27/11 | O Murilo precisa estar na composição final do time às 23h59 de 04/12 |
| Checklist | Demo sem login prevista | Links em aba anônima; link do comprovante durar até 07/12; relatório de licenças |

---

## 10. Cronograma

Os dias que já passaram (30/11 e 01/12) e a parte de quarta que já venceu saíram daqui. O que cada um faz agora está na seção 13 ("Pendências até sexta"); nas listas abaixo, as letras A, B e C são as de 30/11, e quem responde por cada peça hoje está na seção 5.1.

**Qua 02/12 (o que ficou pendente)**
- Preencher todos os campos da página do projeto com um vídeo rascunho não listado, para garantir o selo cedo
- Começar os testes com pessoas

**Qui 03/12**
- Corrigir o que os testes com pessoas mostraram
- B: testes de comprovantes inválidos, desempenho, aviso de grupo de anonimato pequeno; texto da página do projeto e declaração de IA; gravação da parte do comprovante; conduzir 2 testes com pessoas
- A: congelar o `pt.json` às 14h e gerar e revisar `en` e `es` (seção 4.9); roteiro do vídeo e gravação da parte do extrato; conduzir 2 testes com pessoas
- C: conferência à vista (dois RPCs), se aprovada; relatório de consistência com números; testes de reorg, de duplicados e de `foto.json` adulterada; README e relatório de licenças; gravação da parte "Como isso funciona?"; conduzir 1 teste com pessoa e juntar os resultados
- Mentoria às 19h: pedir crítica da demo
- **22h:** limite final para o selo, se não saiu na quarta

**Sex 04/12**
- Só polimento. Verificador on-chain apenas se todo o resto estiver pronto
- **20h:** congelar o deploy. Abrir todos os links em aba anônima e no celular
- Trocar o vídeo rascunho pelo final. Revisar declaração de IA, licenças e a marcação FICTÍCIO
- **23h:** última versão salva. Ninguém mexe depois

**05 a 07/12:** não fazer deploy. Monitorar site e RPC.

---

## 11. Riscos e plano B

| Risco | O que fazer |
| --- | --- |
| **Rede de teste.** A Ethereum Foundation previa o fim de vida da Sepolia para 30/09/2026. Em outubro de 2026 ela ainda recebia atualizações, mas a situação é incerta | Decidido: Sepolia, com Base Sepolia de reserva (seção 11.1). Testar hoje antes de publicar. Os scripts recebem chainId e RPC por variável, para trocar sem mexer no código |
| Gás na Sepolia bem mais caro desde 06/10 (carteira nova: 207 mil; contratos: 5 a 7 milhões cada) e limites fixos de gás herdados do Anvil padrão | Medido em 01/12 (ADR 0026). Todo script que envia transação estima o gás com margem e é testado também com `anvil --hardfork amsterdam` |
| Hash da árvore diferente do hash do circuito | Teste de vetor cruzado no dia 1; árvore escrita à mão, sem biblioteca (seção 5.2) |
| Versões de nargo, bb.js e noir_js incompatíveis | Fixar versões, usar `bbup`, seguir o exemplo oficial da versão |
| `nargo` e `bb` não instalam no Windows de quem faz o ZK | Confirmado em 30/11: não instalam. Quem usa Windows instala o WSL antes de tudo (seção 5.3 e ADR 0017) |
| Link do comprovante cortado ou não clicável no WhatsApp | Testar no dia 1 com um comprovante de verdade; reserva: copiar e colar o comprovante em `/verificar` (seção 5.2) |
| Comprovante lento no navegador ou no celular | Árvore pequena, COOP/COEP com carregamento completo da página e conferência de `crossOriginIsolated` (seção 5.2), barra de progresso, medir e declarar |
| RPC público fora do ar ou com limite | Cache publicado, selo "cópia de dd/mm hh:mm", RPC alternativo, consulta em faixas |
| Faucet sem saldo para tantas carteiras | Pegar fundos hoje, em mais de um faucet |
| Link do comprovante longo demais para mensagens | Comprovante no fragmento da URL, com "copiar" como alternativa ("baixar arquivo" é decisão aberta, seção 13) |
| Comprovante emprestado (alguém gera para o pedido de outra pessoa) | Não há defesa técnica nesta versão. Declarar como limitação e nunca dizer "não serve para outra pessoa" |
| Banca perguntar "por que não uma carta da gestora?" | Resposta pronta na seção 4.4, também no vídeo e na página do projeto |
| Chave privada no repositório | `.gitignore`, chave só de testnet, revisão antes de cada push |
| Dependência copyleft escondida | Verificador de licenças a cada dependência nova |
| Demo ficar técnica e parecer fuga do enunciado | O extrato é o produto; ZK só em "Como isso funciona?"; teste com pessoas acima de 50 anos |
| Banca não entender o comprovante | Tela sem jargão; foto da turma e cadeado; mostrar o fundo conferindo em segundos |
| Conversão de reais para cotas errada | Aritmética inteira, arredondar para cima, verificador recalcula, testes de limite |
| Chamarem de "comprovante de renda" | Falar sempre "patrimônio" ou "reserva" |
| Grupo de anonimato pequeno na demo | Setup com pelo menos 5 carteiras acima de cada valor usado |
| Alguém comprovar o saldo de outra pessoa | Teste "sabe tudo menos o segredo"; mostrar no vídeo |
| Comprovante repassado e reaproveitado | Código de pedido e nullifier; teste de reuso |
| Servidor descobrir quem está comprovando | Navegador baixa a foto inteira; nenhum endpoint recebe endereço ou impressão |
| Impressão fora do campo ou saldo comparado no campo | Gerar valores válidos; comparar como inteiro; testes de limite |
| Promessa exagerada | Bloco fixo "o que este comprovante não mostra" |
| ZK consumir o tempo da base | Base até quarta 18h; decisão na terça 23h |
| Escopo grande demais | "Fazer mais não é fazer melhor". Ordem de corte: verificador on-chain, reforços da seção 4.8. Os idiomas ficam; o custo deles está limitado pela seção 4.9 |
| Datas da história | A blockchain registra a data real. A história acontece nesta semana. Declarar na documentação |

### 11.1 Rede de teste: Sepolia [Decisão do Gabriel, mantida e justificada em 30/11]

Escolha: **Sepolia** (chainId 11155111). Reserva: **Base Sepolia** (chainId 84532).

| Critério | Sepolia | Base Sepolia |
| --- | --- | --- |
| Explorador e verificação de contrato | Etherscan, o mais conhecido da banca | Basescan e Blockscout, também bons |
| Moeda de teste para 30 a 50 carteiras | Gas pago em ETH de L1 de teste. Faucets dão pouco por dia e alguns pedem saldo na mainnet. Com gas baixo, uma carteira abastecida distribui para todas | Custo quase zero por transação |
| RPC público | Vários, com limite de uso | `sepolia.base.org`, com limite |
| Leitura de eventos | Um bloco a cada 12 s, poucos blocos para varrer | **Medido em 30/11 (ADR 0026): um bloco a cada 0,2 s** e `eth_getLogs` limitado a 200 blocos no RPC público. Ler eventos no navegador só com cache |
| Verificador UltraHonk on-chain (extra) | Milhões de gas por verificação; possível, mas consome o ETH de teste | Barato |
| Futuro | Fim de vida anunciado; em out/2026 ainda funcionava | Depende da Sepolia por baixo, então o risco é o mesmo |

Por que manter: o argumento forte da Base Sepolia é o custo, e ele pesa sobretudo no verificador on-chain, que é extra e o primeiro corte. O extrato e o setup cabem na Sepolia com folga: são algumas dezenas de milhares de gas por carteira. O Etherscan é o explorador que a banca e a Maria do vídeo reconhecem, e o link "ver registro original" é o que eles vão clicar. Como a Base Sepolia depende da Sepolia, trocar de rede não elimina o risco de fim de vida.

Hoje à noite, antes de publicar qualquer coisa:
1. dois faucets entregam ETH de Sepolia (anotar quais e quanto deram). **Feito em 30/11:** a carteira de publicação `0x065E1f7157B68C2bc290967Ca11D0684c26D4157` tem 0,43 ETH de teste. O faucet de mineração `sepolia-faucet.pk910.de` entregou 0,38 em um saque, sem conta e sem saldo na rede principal (transação `0xa1dfe05a5b03dc957a00f3c9c9226f161eadf27b49369bff80cf938dfe82d930`). Com o gás a 8 wei, medido no mesmo dia, isso sobra para publicar os contratos e montar 50 carteiras;
2. um contrato de teste aparece verificado no Etherscan;
3. um `eth_getLogs` no RPC público responde para uma faixa de alguns milhares de blocos.

Se algum desses falhar, vai a Base Sepolia, com os mesmos scripts: só mudam o chainId, o RPC e o explorador nas variáveis.

**Plano B, certidão assinada.** O servidor, no papel da gestora, assina (EIP-712) o atestado "a carteira tinha pelo menos X cotas no snapshot da data D, raiz R". O link e a página `/verificar` continuam iguais. Perde-se a privacidade, porque o verificador vê a carteira, e isso precisa ser dito. O ZK vira próximo passo, com o circuito parcial no repositório.

**Limitações a declarar mesmo com o ZK funcionando:**
- **O cadastro é público.** `registrar` liga a carteira ao cadeado. O comprovante não revela qual cadeado foi usado, mas qualquer um sabe quais carteiras têm cadeado.
- **O anonimato depende do tamanho do grupo.** Um valor muito alto pode apontar uma única pessoa.
- **Posse é conhecer o segredo.** Quem roubar o segredo do aparelho comprova no lugar do dono, até ele trocar o cadeado.
- **Na demo, os segredos das carteiras de exemplo vêm embutidos no site.**
- **A foto é feita pela gestora**, mas qualquer pessoa recalcula a raiz com os dados públicos. O comprovante vale para a data da foto, não para agora.
- **O valor em reais depende do preço e do câmbio publicados pela gestora** para a data da foto. São fictícios na demo.
- **Só cobre o patrimônio em cotas deste fundo.**
- **Patrimônio, não renda.**
- **O nullifier só detecta repetição dentro do mesmo pedido.** Não é um sistema de identidade.
- **Quem verifica pode estreitar o saldo com vários pedidos.** Cada comprovante revela só que o saldo passa do valor pedido, mas quem manda vários pedidos com valores diferentes, e recebe resposta para cada um, aprende mais a cada resposta. O investidor vê o valor em reais e confere o pedido antes de gerar (`conferirPedido`); não há limite técnico ao número de pedidos (revisão do circuito de 01/12).
- **O comprovante não é ligado à pessoa.** Quem tem o segredo pode gerar um comprovante para o pedido feito a outra pessoa.
- **O pedido de comprovação depende do navegador de quem pediu.** O pedido, a validade e o "já usado" ficam no `localStorage` dele: aberto em outro aparelho, ou depois de limpar os dados do site, o comprovante não é conferido. A validade e o uso único valem para quem pediu, não impedem a Maria de gerar outro comprovante. A mensagem passa pelo WhatsApp ou pelo e-mail, que veem o link (o comprovante não revela carteira nem saldo, mas o contato de quem pediu vai no link do pedido).
- **A página não descobre sozinha tentativas recusadas.** Elas vêm de uma lista publicada pelo script de setup.
- **O servidor vê o endereço consultado em `/cota`.** A tela é montada no servidor, e o endereço vai na query dela. O pedido de `/provar` não leva o endereço, mas alguém com acesso aos registros do servidor poderia ligar os dois pedidos pelo IP.
- **Quem copia uma transação pendente pode queimar uma impressão.** Um desconhecido que vê o `registrar` ou o `trocarCadeado` de alguém consegue registrar a mesma impressão antes. Ele não comprova nada, porque não conhece o segredo, mas a carteira precisa gerar outro segredo e tentar de novo. Com isso, quem roubou um segredo consegue atrasar a troca do cadeado.
- **Foto publicada não se corrige.** Uma raiz errada fica no histórico; a foto seguinte a substitui. Se o único `ADMIN` renunciar ao papel, ninguém mais publica fotos nem valores.
- **A foto tem 256 posições, e qualquer carteira pode registrar um cadeado.** A defesa é o snapshot só incluir carteiras com saldo maior que zero (ADR 0023; decisão do snapshot).
- **O conector para assistentes (se for divulgado) é opcional e exige conta de terceiro.** O que o assistente escreve em volta das frases é dele: pode resumir mal ou trocar um número; vale a página e o registro original. Quem usa o conector mostra ao fornecedor do assistente e ao nosso servidor a conta consultada e as perguntas. O conector não gera, não recebe e não confere comprovante.
- **A gestora sabe qual cadeado é de qual cliente e pode tirá-lo das próximas fotos** (ADR 0028). Não sabe quando nem para quem ele comprova. A revogação é pública e não apaga fotos antigas.
- **Risco quântico.** A prova usa o BN254, que um computador quântico grande quebraria. Próximo passo: sistema de prova pós-quântico.
- Rede de teste e dados fictícios. Nada é investimento real nem prova de lastro.

---

## 12. Decisões

Cada decisão tem um registro com contexto, alternativas e consequências em [`docs/adr/`](docs/adr/README.md). Mudou uma decisão: atualizar o ADR, esta tabela e o índice no mesmo commit.

| Data | Decisão | Situação |
| --- | --- | --- |
| 30/11 | Desafio D-5 | Fechada |
| 30/11 | O extrato com selos é o produto; o comprovante é a continuação | Fechada |
| 30/11 | Posse provada pelo cadeado; código de pedido e nullifier contra reuso | Fechada |
| 30/11 | Caso principal: aluguel e financiamento (reserva ou patrimônio). Investidor qualificado ("mais de R$ 1 milhão") é secundário, em uma frase no vídeo. Patrimônio, não renda. Substitui a decisão anterior pelo investidor qualificado (proposta do Murilo, aceita pelo Nader) | Fechada |
| 30/11 | Tela principal sem jargão; detalhes em "Como isso funciona?" | Fechada |
| 30/11 | Valor em reais via `ValorCota` (preço e câmbio por snapshot) | Fechada |
| 30/11 | Site em português, inglês e espanhol, com português como padrão | Fechada |
| 30/11 | Sem IA gerando texto em tempo de execução | Proposta |
| 02/12 | Conector para assistentes (MCP), opcional e só de leitura: as mesmas frases, selos e links da `/cota` para o assistente da pessoa; o site segue sem IA; o comprovante não passa por ele; página `/assistente` para testar sem conta (seção 4.10, ADR 0027). Só é divulgado com o selo garantido e se a organização não vir problema no extra que exige conta de terceiro (mentoria de 03/12) | Na main desde 02/12, por decisão do Gabriel; falta o ok do Murilo e do Nader |
| 30/11 | Selo "Projeto enviado" na quarta à noite, com vídeo rascunho | Proposta |
| 30/11 | Interfaces da seção 6 | Proposta |
| 30/11 | Next.js em vez de Vite + React | Proposta |
| 30/11 | Sem servidor: pedido e nullifiers no navegador de quem verifica; comprovante no fragmento da URL (Murilo) | Proposta |
| 30/11 | Recalcular a raiz no navegador e tirar o `hashDaFoto` (Murilo) | Proposta |
| 30/11 | Cortar `/cadeado` com carteira real; registro por script (Murilo) | Proposta |
| 30/11 | Selo 🟡 para tudo o que a gestora publica, mesmo on-chain (Murilo) | Proposta |
| 30/11 | `versaoValor` no pedido, para correção de preço não derrubar comprovante honesto (Murilo) | Proposta |
| 30/11 | Tentativas recusadas vêm de lista gravada pelo script de setup | Proposta |
| 30/11 | COOP/COEP só em `/provar` e `/verificar`, com carregamento completo da página (`<a href>`, nunca `next/link`) e conferência de `crossOriginIsolated` (seção 5.2) | Decidida pelo Nader, falta o ok do time |
| 30/11 | Três idiomas mantidos: `pt` completo primeiro; `en` e `es` gerados por IA a partir do `pt.json` congelado na quinta e revisados por uma pessoa (seção 4.9) | Decidida pelo Nader, falta o ok do time |
| 30/11 | Núcleo único em TypeScript (`nucleo/`) para indexador, snapshot e site; sai o Python (seção 5.0) | Decidida pelo Nader, falta o ok do time |
| 30/11 | Árvore escrita à mão, profundidade 8 com zeros, sem `lean-imt`, com teste de vetor cruzado TS × Noir (seção 5.2) | Decidida pelo Nader, falta o ok do time |
| 30/11 | +10 do check-in garantido. Quem fez: Murilo | Fechada |
| 30/11 | Rede de teste: Sepolia (chainId 11155111). A Glamsterdam entrou nela em 06/10/2026 e mudou o custo de gás; usar versões atuais de Foundry e viem (Gabriel). Comparada com a Base Sepolia e mantida; Base Sepolia é a reserva (seção 11.1) | Fechada |
| 30/11 | Seção 2 conferida com o Edital; seção 3 atualizada com o enunciado e os recursos do site (Gabriel) | Fechada |
| 30/11 | Reforço "leitura em duas camadas" (seção 4.8). **Recomendado pela organização:** é o exemplo oficial dos recursos do D-5 | Proposta, falta o ok do time |
| 30/11 | Reforço "teste cronometrado antes e depois" (seção 4.8). **Recomendado pela organização:** os recursos pedem que uma pessoa ache uma movimentação no explorador sem ajuda | Proposta, falta o ok do time |
| 30/11 | Indexador só grava eventos confirmados (algumas confirmações ou bloco finalizado), contra reorgs; a tela mostra "aguardando confirmação" nos recentes | Proposta |
| 30/11 | Mostrar na tela quem pode mexer nas cotas (papéis `EMISSOR`, `COMPLIANCE`, `ADMIN`), como pede o enunciado | Proposta |
| 30/11 | Explicador visual do ciclo de vida (`/`) tratado como parte central, não enfeite: responde à pergunta do card | Proposta |
| 30/11 | `motivo` entra no `desafio` como código numérico (`ALUGUEL=1`, `FINANCIAMENTO=2`, `EMPRESTIMO=3`, `INVESTIDOR_QUALIFICADO=4`). Hoje a seção 6.3 não diz como o texto vira número | Fechada (implementado e testado, ADR 0025) |
| 30/11 | Estrutura do monorepo (npm workspaces, submódulos, versões fixadas; ADR 0017) | Fechada |
| 01/12 | Dependências indiretas com licença não permissiva: `sharp`/libvips (LGPL) e `lightningcss` (MPL) **retirados da instalação**, com pacotes vazios em `vendor/` (ADR 0018). `license-checker` sem LGPL nem MPL; testes, build e ciclo no navegador passando | Aplicada pelo Murilo em 01/12. Conferida na Vercel em 01/12 (primeiro deploy instalou e fez o build; clone limpo com os pacotes vazios). O time ainda pode desfazer |
| 30/11 | Divisão igual entre os três (ADR 0020). Técnico: A contratos, setup e site; B ZK e telas do comprovante; C motor de dados, indexador, árvore e snapshot. Entrega: A vídeo, B página do projeto, C README; teste com pessoas dividido (2, 2 e 1) | Fechada |
| 30/11 | Papéis: A = Gabriel, B = Nader, C = Murilo (ADR 0020) | Fechada |
| 30/11 | Etherscan só no desenvolvimento: MCP sem chave e verificação de contratos; nunca como fonte de dados da demo (ADR 0021) (Gabriel) | Proposta |
| — | Reforço "conferência à vista" (seção 4.8) | Aberta |
| 02/12 | Nome do site: **VELO**. Logo do kit em `brag-output/velo-brand-kit` (símbolo no cabeçalho, favicon, ícone do iPhone e manifesto em `web/public/marca/`). Falta confirmar se o nome do time na plataforma também muda (Nader) | Decidida pelo Nader, falta o ok do time |
| 03/12 | A gestora aprova os cadeados num contrato à parte (`AprovacaoGestora`), e a foto só inclui aprovados e não revogados; revogação para celular perdido ou segredo vazado, sem volta; sem troca por prazo; sem republicar `Cadeados` nem `ValorCota` (ADR 0028) | Aceita pelo Nader (opção B). Na Sepolia desde 03/12: `AprovacaoGestora` `0x3f4da56d3af960c502501d4e8ee3bfc948598a52` (bloco 12262788, verificado), 30 cadeados aprovados (tx `0x913645a7…5ba9`) |
| 30/11 | Poseidon2: `noir-lang/poseidon` v0.4.0 no Noir e `poseidon2Hash({ inputs })` do `@aztec-foundation/bb.js` 6.0.0; `DOM_IMPRESSAO = 1`, `DOM_NULLIFIER = 2`, conferidos por teste em vez de script gerador (ADR 0022) | Fechada |
| 30/11 | `CotaToken`: o bloqueio vale para enviar e receber (também emissão, resgate e `transferFrom`), erro `CarteiraBloqueada(address)`; `approve` permitido; `ADMIN` = `DEFAULT_ADMIN_ROLE`; **nenhuma movimentação de valor zero** (emissão, resgate, `transfer`, `transferFrom`: desvio consciente do ERC-20, para ninguém gravar "enviou 0 cotas" no histórico de outra carteira); bloqueio duplo recusado; motivo e referência podem vir vazios; compilador fixado (ADR 0023) (Gabriel) | Fechada |
| 30/11 | Leitura on-chain por eventos (histórico) e por consulta: `raizDe`, `ultimoSnapshot`, `versaoAtual`, `valorDe`, `bloqueada`; fotos sequenciais a partir de 1 (ADR 0023, pedido do Nader) | Fechada |
| 30/11 | `registrar` e `trocarCadeado` recusam impressão zero, repetida ou fora do campo BN254 (ADR 0023, achado da revisão do vetor cruzado) | Fechada |
| 30/11 | `ValorCota`: motivo obrigatório na correção; correção sem mudança recusada; data `AAAA-MM-DD` válida no calendário; foto 0 recusada; preço e câmbio zero recusados (ADR 0023) (Gabriel) | Fechada |
| 30/11 | `ValorCota`: consulta `motivoDe(snapshotId, versao)`, para o motivo da correção ser lido sem buscar eventos; fotos sequenciais a partir de 1, como no `Cadeados` (`ultimoSnapshot()`, erro `SnapshotForaDeOrdem`); a `dataISO` é o dia em Brasília do bloco da foto (ADR 0023) (Gabriel) | Fechada |
| 30/11 | `Cadeados`: raiz fora do campo recusada; `nFolhas` de 1 a 256; bloco de cada foto maior ou igual ao da anterior; consultas `impressaoDe` e `impressaoUsada` (ADR 0023) (Gabriel) | Fechada |
| 30/11 | Snapshot só inclui carteiras com cadeado **e saldo maior que zero**: qualquer um pode chamar `registrar`, e 257 cadeados de carteiras vazias travariam a foto de 256 posições (ADR 0023) (Gabriel) | Fechada: aceita pelo Murilo (snapshot e `auditar-raiz`) e apoiada pelo Nader |
| 30/11 | `tentativasRecusadas` ganha `de`, `para`, `quantidade`, `bloco` e `timestamp`; `carteira` é sempre a bloqueada (seção 6.2; pedido do Murilo, aceito pelo Gabriel) | Fechada |
| 30/11 | Campo `papeis` no `cache.json` (`ADMIN`, `EMISSOR`, `COMPLIANCE` com as carteiras de cada um, a partir de `RoleGranted` e `RoleRevoked`), para a tela `/cota` mostrar quem pode mexer nas cotas (proposta da sessão do site) | Proposta, decide C (Murilo) |
| 30/11 | O link de `/cota` para `/provar` leva a carteira no fragmento (`/pt/provar#carteira=0x…`, minúsculas, sem Referer), e não na query: assim o pedido de `/provar` não mostra o endereço ao servidor (seção 5.2 e teste 8 da seção 8). O `/provar` lê `location.hash` (achado da revisão da tela `/cota`) | Fechada: aceita e implementada pelo Murilo (PR 13) |
| 30/11 | Em produção, sem o cache real do indexador, a tela `/cota` mostra "dados indisponíveis" ⚠️ e nunca o cache de desenvolvimento, que é fictício (item 18.1 do Edital) (Gabriel) | Fechada |
| 01/12 | As saídas do setup na Sepolia (`scripts/saida/11155111/`: `estado.json`, `setup.json`, `enderecos.json`, `tentativas-recusadas.json`, `cadastradas.json`, `exemplos.json`) vão para o repositório. O `estado.json` é o que impede republicar tudo; os segredos que saem são só os de demonstração (Gabriel) | Fechada |
| 01/12 | Um script pequeno do A (`scripts/publicar-dados.ts`) copia para `web/public/` os arquivos que as telas leem, depois do setup e do indexador (Gabriel) | Fechada; a fazer |
| 01/12 | A demo terá um preço corrigido numa foto, com motivo, para as telas mostrarem "valor corrigido" (Gabriel) | Fechada; combinar com o C em qual passo entra, porque o snapshot publica o valor |
| 01/12 | O setup publica os contratos por conta própria (viem, com o bytecode do `forge build`); a verificação no Etherscan é um passo à parte, com `forge verify-contract` (Gabriel) | Fechada |
| 01/12 | Na rede local (chainId 31337) não há explorador: o setup grava `"explorador": ""`, e a `/cota` aceita isso só nessa rede, escondendo os links "ver registro original". Em qualquer outra rede, o explorador `https://` continua obrigatório (decisão provisória, por não ser crítica; o Gabriel pode rever) | Fechada |
| 30/11 | `complementos` na `FraseTraduzida`: cada parte da frase com o próprio selo, para o motivo de um bloqueio sair 🟡 e o fato sair ✅ (ADR 0014; proposta do Murilo, aceita pelo Gabriel) | Fechada em 30/11 pelo Gabriel e pelo Murilo, com o Nader fora; ele é avisado e pode pedir ajuste. O Murilo define o formato na seção 6.2 |
| 30/11 | RPCs públicos medidos (ADR 0026): `cache.json` como fonte principal do histórico e leitura ao vivo só dos blocos depois dele; gravar só até o bloco `finalized`; faixas de 2.000 blocos; `publicnode` principal e `thirdweb` de reserva; erro nunca vira zero (Gabriel) | Proposta, falta o ok de C e de B |
| 30/11 | CRS servido pelo próprio site (`web/public/crs`, 524 KB), com reserva na CDN da Aztec; página `/diagnostico` para medir no celular (ADR 0024) | Fechada (Nader, pelo time) |
| 30/11 | Arquivos do CRS (sem licença escrita): ficam no repositório e são declarados no README e nos detalhes do projeto, com origem e sha256. Se alguém questionar, apagar a pasta: o motor cai sozinho na CDN (ADR 0024) | Fechada (Nader, pelo time) |
| 30/11 | Formato do link do pedido e da resposta; "mais de" = piso + 1; nullifier repetido sinaliza e não recusa; o investidor confere o pedido antes de gerar; leituras da rede pela interface `Fontes`; dados de desenvolvimento em `web/public/dev` (ADR 0025) | Fechada (Nader, pelo time) |
| 01/12 | Carteira bloqueada **não entra** na foto, para combinar com a tela `/cota`, que não oferece o comprovante a carteira bloqueada. Sai na lista de fora com o motivo `BLOQUEADA` (recomendação do Gabriel, aplicada pelo Murilo no snapshot em 01/12, PR 14) | Aplicada; falta a confirmação do Murilo. Voltar atrás é uma linha em `nucleo/src/snapshot.ts` |
| 01/12 | Indexador e snapshot recusam o que não fecha com o contrato: soma do histórico igual ao `totalSupply`, bloqueio e papéis conferidos na rede, bloco da foto final, cache relido da rede antes de publicar; `snapshot --publicar` retoma o que faltou em vez de apagar; sem preço só com `--sem-valor`; cache de cada foto guardado em `fotos/<id>.cache.json` (revisão independente de 01/12) | Aplicada pelo Murilo em 01/12 |
| 01/12 | O arquivo `tentativas-recusadas.json` é a lista inteira das tentativas e é conferido campo a campo; o indexador não soma mais com as do cache anterior | Aplicada pelo Murilo em 01/12; o Gabriel confirma que o setup grava a lista inteira |
| 01/12 | Revisão adversarial do circuito feita (`docs/revisoes/circuito-01-12.md`): nenhum defeito de segurança; árvore cheia TS × Noir e prova aleatorizada (sinal do conhecimento zero) passam a ter teste; mínimo zero e folha/nó sem domínio ficam como estão, com motivo; "estreitar o saldo com vários pedidos" entra nas limitações e no bloco "o que este comprovante não mostra" | Fechada (Nader) |
| 01/12 | `fontes-rede.ts` usa as ABIs de `abis.ts`; `scripts/conferir-fontes.ts` confere a leitura na Sepolia, só de leitura (sem chave, sem transação) | Fechada (Nader) |
| 01/12 | A prova tem tamanho exato (`TAMANHO_PROVA` = 14.656 bytes, circuito versão 1). Prova mais curta, ou link de resposta com campos faltando, é `COMPROVANTE_INCOMPLETO` ("não foi possível conferir"); mais longa ou com caractere fora do base64url é ilegível. Corte só nos últimos algarismos (o mínimo) não é detectável pelo tamanho e cai em `PROVA_INVALIDA`, cuja frase já pede o comprovante inteiro. Mudou o circuito, muda o número (um teste com prova real acusa). O `npm test` da raiz passa a rodar os contratos antes do núcleo | Fechada (Nader); mudança pequena no `Verificador.tsx` do Murilo, avisado nos recados |
| 01/12 | Base visual nova do site (só `globals.css`, `layout.tsx` e `comum` do `pt.json`): claro, honesto, acolhedor. **Tema claro sempre** (celular, de dia, público acima de 50 anos). Neutros quentes em OKLCH e uma cor de marca só, o jeans do macacão da Lina, para ações e seleção; os selos são as únicas outras cores. Fonte do sistema com escala fixa, cabeçalho sólido, sem animação de entrada. O aviso FICTÍCIO sai do topo e vira uma linha fina fixa no pé da tela, em todas as páginas ("Demonstração com dados fictícios em rede de teste · Saiba mais"), que abre a explicação para cima num `<details>` nativo; neutra, para não ser confundida com o selo 🟡 (escolha do Nader). Evitar: painel de cripto, banco azul-marinho com dourado, landing de SaaS, site de governo. Componentes de cada tela ficam com os donos | Fechada em 01/12: ok do Gabriel e do Murilo; PR 35 juntado (`906eca9`), com o redesenho das telas e o FICTÍCIO numa linha fixa no pé ("Demonstração com dados fictícios"), mantido assim por decisão do Gabriel. Antes do merge: comprovante na Sepolia 18 de 18, site 145 passam e 11 pulados, tipos e build ok. Ajustes pedidos ao Nader: `scroll-padding-bottom` para a linha do pé não cobrir campo em foco; bloco "o que quem pediu não viu" só no confirmado; "não confirmado" diferente de "não foi possível conferir"; barra de progresso; atalho que cita botão que pode sumir |
| 01/12 | Pedido de comprovação por WhatsApp ou e-mail (seção 4.6.1): `/pedir` nova; mensagens prontas em `wa.me` e `mailto`; contato de quem pediu só no `#` do link; comprovante volta pelo mesmo canal; pedido vale 24 h e aceita um comprovante só; formatos `p2` e `r2` para o link não quebrar no WhatsApp. Sem servidor: o repasse foi feito e retirado no mesmo dia, a pedido do Nader | Fechada: decidida pelo Nader, aceita pelo Murilo e integrada por ele em 01/12 (PR 41, com o ADR 0025 atualizado) |
| 01/12 | Linha do tempo da `/cota`: à vista só data, frase, valor e saldo; selo, complementos, "Ver registro original" e registro bruto em "Ver detalhes"; o texto do complemento abre como dica no selo (mouse, toque ou teclado) | Decidida pelo Nader; tela do Gabriel, falta o ok dele. Atenção: a evidência original passa a dois cliques |
| 01/12 | Página `/auditar`, "audite e tente fraudar": auditoria da foto no navegador e quatro tentativas de fraude com um toque, cada resultado vindo da conferência de verdade (`nucleo/src/fraudes.ts`). Ideia da sessão do Gabriel; feita pelo Murilo. Página nova e isolada, sem mexer nas telas que já funcionam | Fechada (Murilo e Gabriel) |
| 02/12 | Depois de aberto o pedido, o comprovante é gerado sem rede: a `/provar` reusa a foto que já conferiu contra a raiz publicada (a foto de um número não muda, e quem confere lê tudo de novo) e o `criarMotor` carrega os módulos do noir_js na criação, em vez de na primeira prova. Nenhuma interface da seção 6 muda | Fechada (Murilo, a pedido dele; uma linha no `nucleo/src/comprovante.ts` do Nader, avisado nos recados) |
| — | Na tela: "carteira" ou "conta"? | Aberta |
| — | Glossário em inglês e espanhol | Aberta |

---

## 13. Estado atual (atualizar ao fim de cada sessão)

Última atualização: 02/12, 23h04, por Murilo (a Vercel não iniciou o deploy de produção do merge do PR 90, `20d4544`: a produção ficou em `ffb4bc0`, sem erro e sem registro no GitHub; este commit dispara um deploy novo. Se acontecer de novo: no painel da Vercel, "Promote to Production" na prévia da branch, ou um commit novo na main). Antes: 02/12, 22h56, por Murilo (consulta do extrato sempre no alto e aberta: campo de endereço primeiro, conta de exemplo só preenche o campo, resultado na mesma página; cada passo de "Como a cota funciona" abre uma consulta com a movimentação em evidência; seta em cada linha; juntado com o seletor de moeda e o resto da main: site 502 passam e 13 pulados, roteiros 28 de 28, 8 de 8, 40 de 40, 15 de 15, 16 de 16 e o do assistente). Antes: 02/12, 22h30, por Murilo (cinco melhorias de tela pedidas por ele: passo do ciclo explicado no extrato de destino, dados lidos da rede dito na tela, troca de conta no alto, escolha de conta a partir da página inicial, seta em cada linha; README com o "como testar" das telas de hoje; comprovante sem rede conferido na demo, ciclo 40 de 40). Antes: 02/12, 22h18, por Murilo (comprovante gerado com a rede desligada depois de aberto o pedido: ciclo 40 de 40 no build local, núcleo 746 de 746; cinco melhorias de tela registradas nos recados; dois testes da `/cota` falham na main desde o cache da foto 2). Antes: 02/12, 22h06, pela sessão do Gabriel (botão flutuante escrito "Conector MCP"; a `/assistente` manda colar o endereço com o cartão, `?cartao=1`, com o sem cartão de reserva). Antes: 02/12, 22h04, por Murilo (foto 2 auditada de outra máquina, só de leitura: APROVADA, 28 de 28; roteiros contra a demo com a foto 2: ciclo 37 de 37, jornada 8 de 8, pedido 15 de 15, `/auditar` 16 de 16 e `/assistente` sem falha; o ciclo refaz a conversão com o preço da tela, em vez de ter a da foto 1 escrita à mão; roteiro do teste com o valor da Maria do dia, R$ 77.031,90 em 02/12). Antes: 02/12, 21h46, por Murilo (teste com pessoas adiado para quinta, 03/12; lembrete temporário no topo deste arquivo, para o Claude de cada integrante avisar; ficha para imprimir em `docs/entrega/teste-ficha.html`). Antes: 02/12, 21h38, pela sessão do Gabriel (conector para assistentes juntado na main pelo PR 80, testado no app do Claude no celular; experimento do cartão só em `?cartao=1`; main de 20h44 juntada: rota `/api/mcp` com 8 ferramentas só de leitura, página `/assistente`, `/pedir` preenchida pelo link; site 469 passam e 13 pulados; build local com a cópia da Sepolia). Antes: 02/12, 20h44, por Murilo (roteiros de navegador atualizados para as telas do PR 78: ciclo 37 de 37 e jornada 8 de 8, na demo e no build local; os outros dois continuam 15 de 15 e 16 de 16). Antes: 02/12, 20h30, por Murilo (teste com pessoas: plano e roteiro novos em `docs/entrega/teste-com-pessoas.md`, conferidos com o Edital, o catálogo e o guia do D-5 e com as telas do PR 78; caminho do teste percorrido na demo; dois roteiros de navegador pararam com as telas novas). Antes: 02/12, 19h41, pela sessão do Gabriel (limpeza do arquivo: histórico e recados de 01/12 movidos para `docs/historico/`).

Estado antigo: a tabela e a linha "Última atualização" como estavam até 02/12 estão em `docs/historico/estado-ate-02-12.md`. Os números abaixo são os últimos registrados (01/12); não foram medidos de novo nesta limpeza.

| Peça | Dono | Estado de agora | Próximo passo |
| --- | --- | --- | --- |
| Time na plataforma com D-5 | todos | A fazer (a confirmar na plataforma) | Criar e conferir |
| Papéis A, B, C | todos | Feito: A = Gabriel, B = Nader, C = Murilo | — |
| Ambiente do Gabriel | A | Pronto: Ubuntu 24.04 no WSL 2 (ADR 0017) | Murilo e Nader conferem as versões do ADR 0017 |
| Ambiente do Murilo | C | Pronto em 30/11: WSL Ubuntu 24.04, Node v26.14.0, Foundry 1.10.1, nargo 1.0.0, bb 6.0.0 | — |
| Rede de teste e fundos | A | Carteira de publicação `0x065E1f7157B68C2bc290967Ca11D0684c26D4157` com 0,43 ETH de teste em 30/11 (faucet pk910, seção 11.1); a chave fica só no `.env` do Gabriel. RPCs (ADR 0026): `publicnode` principal, `thirdweb` de reserva. Contratos na Sepolia desde 01/12 (`f2573b0`) | Abrir o Etherscan e confirmar a verificação (P2) |
| Repositório e Vercel | A; deploy com C desde 01/12 | Demo no ar: https://hacklab-glina.vercel.app (raiz `web/`, as seis variáveis `NEXT_PUBLIC_` do `.env.example`, sem `NEXT_PUBLIC_DADOS_DEV`), com deploy sozinho a cada push na main. Navegador contra a demo, lendo a Sepolia (01/12): ciclo 38 de 38, jornada 6 de 6, pedido 15 de 15, `/auditar` 16 de 16 | Celular (`/pt/diagnostico`); link do comprovante no WhatsApp e no e-mail; congelar o deploy na sexta às 20h |
| Interfaces da seção 6 | todos | É o que o código usa; na seção 12 ainda consta "Proposta" | Aprovar ou ajustar |
| Contratos (token, cadeados, raízes, `ValorCota`) | A | Na main, com revisão independente e 192 de 192 testes (`CotaToken` `d598376`, `Cadeados` `76dba19`, `ValorCota` `1248706`). ABIs em `nucleo/src/abis.ts` (`25413da`; `npm run gerar-abis -w scripts`; rodar `forge build` antes do `npm test -w nucleo`). Na Sepolia desde 01/12 (`f2573b0`; endereços no fim desta seção) | — |
| Script de setup com cadeados | A | Na main (`95034ee`, `c12a33a`) e rodado na Sepolia em 01/12 (`f2573b0`): 36 carteiras, 120 transações, 18 cadeados com pelo menos R$ 60 mil e 9 com mais de R$ 1 milhão. Saídas em `scripts/saida/11155111/`. Na dúvida, um passo vira `conflito` e o setup para; nunca é apagado. Scripts 268 de 268 | — |
| Motor de dados no `nucleo/` | C | Pronto, na main e lido na Sepolia (01/12). Lê só até o bloco `finalized`, em faixas de 2.000 (com o `thirdweb`, `TAMANHO_FAIXA=1000`), e devolve `blocoSeguro`. Antes do catálogo, passar os `params` por `paramsParaTela(params, idioma)`. O viem guarda o número do bloco por 4 s; em script, usar `cacheTime: 0`. Fica aberta a transação reminerada, que só aparece se alguém gravar eventos acima do `blocoSeguro`. Núcleo: 718 passam e 28 pulados (01/12, noite) | — |
| Indexador e cache | C | Na main e rodado na Sepolia em 01/12: cache até o bloco 12250400, com 87 eventos, 35 carteiras, 0 divergentes, 10 anomalias, 5 tentativas e o `historicoValor`. Se a leitura falha ou o histórico não fecha com o contrato, não grava nada. Os comandos usam `scripts/rpc.ts`, que espera no 429 do `thirdweb` | A cada foto nova, rodar de novo (com o `CADASTRADAS_ARQUIVO`) e pôr o `cache.json` na main |
| Teste de vetor cruzado (TS × Noir) | A | Pronto, na main (`79b8821`) | Se o bb.js, o nargo ou a `poseidon` mudarem de versão: `npm run gerar-vetores -w scripts` e os testes |
| Árvore em TypeScript | C; feita pelo Gabriel | Pronta, na main (`79b8821`): `nucleo/src/arvore.ts`. Não reescrever | — |
| Snapshot, `foto.json`, `auditar-raiz` | C | Na main. `npm run snapshot -w scripts` é ensaio; só publica com `-- --publicar` e, se parar no meio, o mesmo comando retoma. Recusa segunda foto no mesmo dia (salvo `--mesmo-dia`); sem preço, só com `--sem-valor`. **Foto 1 na Sepolia (01/12):** bloco 12249980, raiz `0x04ca7011c7ab175ef7c6a164221fce456a354ef1fe88145db45ab9abd56f5cc9`, 28 cadeados, 18 e 9 nos grupos, transação `0x35a612ef…8fdf`; `auditar-raiz 1` APROVADA, 28 de 28. Preço: versão 1 US$ 10,02; versão 2 US$ 10,20 e R$ 5,00, com motivo. Comandos no Anvil 18 de 18 | Fotos de 02 a 04/12 pelo Gabriel (`docs/entrega/rodar-na-sepolia.md`, "foto do dia"): indexador antes, auditoria depois, commit dos arquivos. No repositório só existe a foto 1 |
| Circuito ZK | B | Pronto: 3.790 portas, 40 de 40 no `nargo test`, compilado em `circuits/compilado/`. Revisão adversarial de 01/12 (`docs/revisoes/circuito-01-12.md`): nada grave | Medir no iPhone e no Android (`/pt/diagnostico`) |
| Motor do comprovante (`criarMotor`) | B | Funciona no Node e no navegador; 6 de 6 testes com prova real; prova de 14.656 bytes | Medir no iPhone |
| Conversão, pedido, foto e conferência no `nucleo/` | B | Pronto. `fontes-rede.ts`: "não existe" vira null e falha de RPC vira erro. Prova de tamanho exato (`TAMANHO_PROVA`); a mais curta é `COMPROVANTE_INCOMPLETO` ("não foi possível conferir") | Rodar `scripts/conferir-fontes.ts` com a foto 1 publicada (a confirmar se já foi rodado) |
| Motor no navegador, CRS e `/diagnostico` | B | Funciona no Chrome, sem requisição a outro domínio (ADR 0024). Na Vercel (01/12, Chromium de 390 px): página isolada, 8 threads, gerar 409 ms, verificar 54 ms | Medir no Safari do iPhone e num Android |
| Telas de `/provar` e `/verificar` | C (Murilo assumiu em 30/11); `/pedir` feita pelo Nader | Na main e na demo, lendo os contratos. **Comprovante sem rede (02/12, 22h18):** ao abrir o pedido, a tela guarda a foto pública já conferida contra a raiz do contrato e carrega o motor; depois disso, "Gerar comprovante" funciona com a internet desligada e não tenta nenhum pedido de rede (antes, baixava a foto de novo e falhava). Dentro de "Como isso funciona?", uma frase convida a testar em modo avião (`provar.semRede`, pt, en, es), e só aparece quando tudo já está no aparelho. `ciclo-comprovante.mjs` ganhou 3 conferências: 40 de 40 no build local; núcleo 746 de 746. Três resultados: confirmado, não confirmado, não foi possível conferir. Pedido por WhatsApp e e-mail (PR 41) integrado; as telas recarregam quando um link novo é aberto na mesma aba. Não decidido: "baixar arquivo" do comprovante não existe (só copiar); o aviso de grupo pequeno aparece antes de gerar, mas não impede | iPhone e Android; o link longo no WhatsApp e no e-mail |
| Página `/auditar` | C; correção da revisão pela sessão do Gabriel | Na main desde 01/12 (16 de 16 na demo), com a correção da revisão (`9a40fb8`, `de8e8e2`): `nucleo/src/fraudes.ts` devolve `barrada` (só com a recusa esperada), `passou` ou `nao_testada`. `fraudes.test.ts` 22 de 22, `web/test/auditar` 76 de 76; site 308 passam e 11 pulados | Rodar `web/testes-navegador/auditar-e-fraudar.mjs` contra o build com a correção (a confirmar se já foi rodado) |
| `/cota`, selos, valor em reais | A | Na main e na demo, com o cache real: saldo ✅, valor estimado 🟡 com variação, movimentações com selo e "Ver registro original" à vista e o resto em "Ver detalhes", histórico do valor da cota, pontos de atenção, quem pode mexer nas cotas, conferência ao vivo em dois RPCs (`813eaab`). Cache novo pede commit. `aoVivo.anvil.test.ts` 5 de 5 (muda a rede: pede Anvil, setup e indexador novos) | Falta: frases novas sem o registro bruto; teste no iPhone; os pedidos ao Gabriel em "Recados abertos" |
| Explicador do ciclo de vida (rota `/`) | A | Na main e na demo: cinco passos com a Lina, a frase real do extrato com selo, o registro bruto, o comparativo "Cota de sempre × cota no registro público" e o link para a `/auditar` | Teste no iPhone; teste de compreensão com 5 pessoas |
| Conector para assistentes (MCP) e página `/assistente` | A (Gabriel) | **Na main desde 02/12, 21h38** (PR 80, juntado pelo Gabriel antes do teste com pessoas; ADR 0027, seção 4.10). Rota `/api/mcp` sem estado, 8 ferramentas só de leitura com as frases, selos e links da `/cota`, e 5 perguntas prontas; cada movimentação traz o saldo em reais pelo preço publicado (🟡). Página `/assistente` no visual v3 mostra, sem conta, o que o assistente recebe; botão flutuante na inicial com ícone próprio (o logo do Claude pede aprovação prévia da Anthropic); `/pedir#motivo=…&valor=…` abre preenchida. **No aplicativo do Claude no celular: funcionou (Gabriel, 02/12).** Cartão dentro do chat em `/api/mcp?cartao=1`: apareceu no Claude pela web; **é o endereço que a `/assistente` manda colar** (o sem cartão fica de reserva, decisão do Gabriel, 02/12); falta conferir texto abaixo do cartão, links e celular. Botão flutuante escrito "Conector MCP". Site 491 passam e 13 pulados; na prévia, a 390 px, do link do assistente até "✓ Confirmado" | Ok do Murilo e do Nader (avisados; podem pedir para desfazer); ensaio de 10 conversas (menos de 9 limpas: fora do vídeo e da página do projeto); pergunta à organização na mentoria de 03/12; revisão humana de `en`/`es` do catálogo `assistente` |
| Catálogos `en` e `es` | feitos pelo Nader (B) | Feitos em 01/12 (raiz, `cota/`, `explicador/`), por IA, a partir do `pt.json`; paridade conferida por teste. Mudou um texto em `pt`, muda nos três na mesma hora | Revisão humana (P12), inclusive a chave `auditar` |
| Teste com 5 pessoas acima de 50 anos | C (Murilo) é o responsável desde 02/12; qualquer integrante conduz uma sessão com o roteiro | **Plano e roteiro novos** (02/12, 20h30): `docs/entrega/teste-com-pessoas.md`. O que o Edital, o catálogo e o guia pedem (tabela com as citações); sessão de 20 a 25 minutos em seis partes: abertura, antes (explorador), extrato, como a cota funciona (`/entenda`), comprovante e entendimento; o que conta como acerto, decidido antes; ficha anônima; tabela do resultado. Caminho percorrido na demo em 02/12, 20h22, com dois navegadores separados: pedido em `/pedir`, comprovante gerado em 1,9 s, "✓ Confirmado" no navegador de quem pediu; num navegador que não fez o pedido, "não confirmado" (quem conduz não usa aba anônima). Link do pedido com 242 caracteres e link de volta com 23.746. **Nenhuma sessão feita.** | **Adiado em 02/12, 21h46: tudo começa na quinta, 03/12** (lembrete no topo deste arquivo). Quinta de manhã: checagem com dois celulares e WhatsApp de verdade e convites para 6 pessoas. Quinta à tarde e no começo da noite: as 5 sessões; à noite, juntar as fichas e passar os números para o vídeo. Sexta de manhã: correções e reteste do que mudou. Ficha para imprimir: `docs/entrega/teste-ficha.html` |
| Página do projeto e selo | C (o Murilo assumiu em 01/12) | Textos em `docs/entrega/pagina-do-projeto.md`, perto do limite de 15.000 caracteres. Marcadores que faltam: P1 nome, P2 Etherscan, P7 celular, P8 teste com pessoas, P12 revisão humana de `en` e `es`, P14 números finais, P15 link no WhatsApp, P17 cada integrante na declaração de IA | Decidir o nome; preencher na plataforma com o vídeo rascunho; trocar os marcadores pelos fatos |
| Vídeo | a confirmar (Murilo ou Nader) | Roteiro pronto (`docs/entrega/roteiro-do-video.md`): 6 cenas em 2:40, com os números reais da Sepolia. Pendentes: tempo no iPhone, números do teste com pessoas, nome do projeto, sugestões do Murilo no fim do roteiro | Rascunho no YouTube (não listado) para o selo; versão final na quinta |

### Recados abertos

Recados antigos: `docs/historico/recados-01-12.md` (todos os recados de 01/12, na íntegra). Aqui fica só o que ainda pede resposta, conferido no repositório em 02/12:

**Do Murilo (C) para o Nader (B) e o Gabriel (A), 02/12, 20h30. Teste com pessoas na quinta e três achados nas telas do PR 78.**
- **Pedido:** entre a primeira e a última sessão de quinta, 03/12, nenhuma mudança em `/`, `/cota`, `/entenda`, `/pedir`, `/provar` e `/verificar`. Correção que nascer do teste entra depois da última sessão. Roteiro: `docs/entrega/teste-com-pessoas.md`. Quem tiver por perto uma pessoa com mais de 50 anos, de fora do time, pode conduzir a sessão dela.
- **Registro original a dois toques.** No extrato novo, a linha fechada mostra só o título ("Emissão de cotas", hora e quantidade). A frase ("Você recebeu 1.000 cotas emitidas neste contrato.") e o link "Ver registro original" só aparecem depois de tocar na linha: 14 links na página, nenhum à vista. O catálogo pede "frases simples e datadas" e que a evidência original fique "com um clique", e a `/entenda` diz que "cada frase do extrato tem o link". O teste mede isso nas tarefas B2 e B3; se duas pessoas travarem, volta a frase à vista.
- **Maria no extrato, "Carteira com aportes 0xb570…abcd" no `/provar`.** Quem abre o pedido pelo WhatsApp vê "Escolha a carteira de exemplo" com cinco opções e códigos, sem o nome Maria. A certa já vem marcada. Sugestão: os mesmos nomes do extrato (`extrato.exemplo.*`, que já existem nos três idiomas).
- **Roteiros de navegador depois do PR 78, contra a demo:** `pedido-de-comprovacao.mjs` 15 de 15 e `auditar-e-fraudar.mjs` 16 de 16; `ciclo-comprovante.mjs` e `jornada-do-extrato.mjs` paravam no começo, porque procuravam o botão "Gerar pedido" no `/verificar` e o link "Crie um para testar", que saíram das telas. **Atualizados às 20h44:** ciclo 37 de 37 e jornada 8 de 8, na demo (lendo a Sepolia) e no build local. O ciclo perdeu uma conferência: a `/pedir` não traz de volta o último pedido ao recarregar, como o `/verificar` antigo fazia; quem recarrega perde o link para reenviar. No `/verificar`, o bloco "O que este comprovante não mostra" agora vem recolhido (a seção 4.7 fala em bloco fixo). Site: 308 passam e 11 pulados, tipos ok. O PR 78 não atualizou este arquivo.

**Do Murilo (C) para o Nader (B), 02/12, 22h18. Mexi em dois arquivos seus, por causa do comprovante sem rede.**
- `nucleo/src/comprovante.ts`: o `criarMotor` agora chama `await noir.init()` antes de abrir o bb. Sem isso, o noir_js só carregava os dois módulos dele na primeira prova, e gerar com a rede desligada falhava. A interface do motor (seção 6.3) não muda. Núcleo 746 de 746, com as provas reais.
- `web/app/[locale]/provar/Provador.tsx`: a foto conferida ao abrir o pedido fica guardada e o motor é carregado nessa hora (`obterMotor()` sem esperar). O `gerar` usa a cópia; sem ela, faz o caminho de antes. Na tela, só uma frase nova dentro de "Como isso funciona?".
- Dois pontos das telas novas que anotei ao atualizar os roteiros: a `/pedir` não traz de volta o último pedido quando a página é recarregada (quem recarrega perde o link para reenviar), e no `/verificar` o bloco "O que este comprovante não mostra" agora vem recolhido (a seção 4.7 fala em bloco fixo).

**Do Murilo (C) para o Gabriel (A), 02/12, 22h18. Dois testes da `/cota` falham na main desde o cache da foto 2.**
- `web/test/cota/links.test.ts` ("cache real da Sepolia, carteira aportes: cada bloco tem o seu atalho") e `web/test/cota/variacao.test.ts` ("primeira foto: sem variação (cache real de hoje, com uma foto só e a correção dela)"). Os dois leem o `web/public/cache.json` de verdade e esperam uma foto só; com a foto 2 o resultado ganhou campos. Falham também sem as minhas mudanças. Site: 490 passam, 2 falham, 13 pulados.
- Vai quebrar de novo a cada foto do dia. Sugestão: os dois testes lerem uma cópia fixa do cache de 01/12, e não o arquivo que muda. No meu roteiro `ciclo-comprovante.mjs` foi o mesmo problema, e troquei a conta escrita à mão por uma conta refeita com o preço da tela.

**Do Murilo (C) para o Gabriel (A) e o Nader (B), 02/12, 22h18. Cinco melhorias de tela que o Murilo pediu. Feitas em 02/12, 22h30, mexendo em telas de vocês; revisem.** Todas atacam a mesma impressão: a de que os dados são de enfeite, e não lidos da rede. Arquivos: `web/app/[locale]/page.tsx`, `cota/page.tsx`, `cota/LinhaDoTempo.tsx`, `cota/cota.module.css`, `cota/AbrirAlvo.tsx` (novo), `entenda/page.tsx` e os catálogos dos três idiomas. Como ficou cada uma:
- (1) cada passo de "Como a cota funciona" abre uma consulta (`/cota?carteira=…&passo=…`, de preferência numa conta com nome): no alto o que é o passo, depois a consulta aberta, a carteira consultada e, em evidência, a movimentação daquele passo nessa carteira (`fraseDoPasso` em `_explicador/ciclo.ts`); trocar de conta mostra a movimentação da outra; (2) a página inicial e o extrato dizem que os dados são lidos da rede de teste, com o link do contrato (só com dados da rede); (3) a consulta fica sempre no alto e aberta: o campo de endereço primeiro e as contas de exemplo abaixo (`cota/BuscaCampo.tsx`, novo). Tocar numa conta só põe o endereço no campo; "Ver o extrato" troca o resultado na mesma página, sem recarregar. Sem JavaScript, continua um formulário comum; (4) "Ver o extrato", na página inicial, abre essa consulta, e o `/provar` mostra os mesmos nomes do extrato (Maria, João…); (5) seta à direita em cada linha, numa coluna da grade; a linha apontada ganha uma barra escura na margem, sem o fundo azul.
- Conferido no build local lendo a Sepolia, no celular (390 px) e no computador (1.280 px), pelo roteiro novo `web/testes-navegador/consulta-do-extrato.mjs`: 28 de 28. Os outros: 8 de 8, 40 de 40, 15 de 15, 16 de 16 e o do assistente sem falha. A 390 px, um título de linha quebra em uma linha a mais do que antes.

O pedido original, para registro:
1. **"A cota nasce" e os outros passos de "Como a cota funciona", na página inicial.** Hoje o toque leva ao extrato de uma conta sem nome (`0x1893…76e5`, 389 cotas), rolado até uma movimentação. A página de destino não diz o que é "a cota nasce" nem por que a pessoa foi parar ali. Pensar num jeito de explicar o passo na própria tela de destino.
2. **Deixar explícito que os dados não são inventados na tela:** são lidos de contratos na rede de teste (valores fictícios, transações de verdade).
3. **"Consulte sua carteira" logo no alto do extrato, junto da conta da Maria,** para ficar claro que a página lê qualquer carteira e que a Maria é só o exemplo.
4. **Escolha de conta ao tocar num botão principal da página inicial.** Hoje "Ver o extrato" abre direto a Maria, e parece que só existe ela. Mostrar as outras contas de exemplo.
5. **Setinha à direita em toda linha de extrato,** para indicar que tocar abre os detalhes. Hoje a linha não tem marcador nenhum (conferido na demo em 02/12). Vale para qualquer lista que abre.

1. **Murilo → Gabriel:** abrir um link do Etherscan e confirmar que os três contratos aparecem verificados (P2 da página do projeto).
2. **Murilo → Gabriel:** decidir se o selo e o link "Ver registro original" ficam à vista na `/cota`. Hoje estão à vista; desfazer é mover dois blocos em `web/app/[locale]/cota/LinhaDoTempo.tsx`.
3. **Murilo → Gabriel:** a data em inglês na `/cota` sai ambígua entre dia e mês ("12/01/2026"), em `web/app/[locale]/cota/formatar.ts`.
4. **Nader e Murilo → todos:** revisão humana do inglês e do espanhol (P12), inclusive a chave `auditar`. Os pontos de gosto estão em `docs/entrega/revisao-traducoes.md` e `docs/revisoes/idiomas-01-12.md`.
5. **Murilo → Gabriel (ou quem ficar com o vídeo):** decidir as sugestões do fim de `docs/entrega/roteiro-do-video.md`; a cena 5 pode ser gravada na `/auditar`.
6. **Murilo → Nader:** medir no iPhone e num Android em `/pt/diagnostico` (P7).
7. **Todos:** testar o link de volta do comprovante (cerca de 23,7 mil caracteres) num WhatsApp e num e-mail de verdade (P15).
8. **Murilo → Gabriel:** a `/cota` oferece "Comprovar" a qualquer carteira com cadeado, saldo e sem bloqueio; em `/provar`, carteira sem segredo de demonstração só mostra um aviso. Limitar o botão às carteiras de exemplo ou avisar na própria `/cota`.
9. **Nader → todos:** validar o "menos texto à vista" da `/cota` e da página inicial com o teste das 5 pessoas. A chave `explicador.ciclo.noExtrato` ficou sem uso nos três catálogos.
10. **Resolvido em 02/12:** o teste com 5 pessoas é do Murilo; qualquer integrante conduz uma sessão com o roteiro.

### Pendências até sexta

- **Quarta, 02/12 (atrasado):** selo "Projeto enviado", com todos os campos preenchidos e o vídeo rascunho; time registrado na plataforma (a confirmar na plataforma); foto do dia de 02/12 (no repositório só existe `web/public/fotos/1.json`); primeiros testes com pessoas; nome do projeto (P1).
- **Quinta, 03/12:** **teste com 5 pessoas** (checagem com dois celulares, convites e as 5 sessões; lembrete no topo deste arquivo); foto do dia; revisão humana de `en` e `es`; mentoria às 19h; números finais (P14); limite do selo às 22h.
- **Sexta, 04/12:** foto do dia de manhã; deploy congelado às 20h; última versão salva às 23h. De 05 a 07/12, nenhum deploy.
- **Decisões abertas:** nome do site decidido: VELO (02/12); confirmar o nome do projeto e do time na plataforma; "carteira" ou "conta" na tela; "baixar arquivo" do comprovante (hoje só existe copiar); divisão do teste com pessoas.

**Do Nader (B) para todos, 02/12, 22h. Foto 2 publicada e ajustes de uma auditoria do ponto de vista da banca (branch `auditoria/ajustes-banca`).**
- **Gabriel: a foto 2 (02/12) já está na Sepolia**, publicada da máquina do Nader com a chave do `.env`, pelo roteiro e com os números da tabela (US$ 10,23 e R$ 5,02). Bloco 12259870, 28 cadeados, grupos 18 e 9, raiz na transação `0xdf52e80b…5366`, valor na `0x209aa239…d3c3`, `auditar-raiz 2` APROVADA (28 de 28). `fotos/2.json` e `2.cache.json` já estão na main. Amanhã a sua é a foto 3.
- **Preço atrasado conta dias úteis** (`nucleo/src/dias-uteis.ts`): o preço de sexta continua em dia no fim de semana e na segunda. Sem isso, entre 05 e 07/12 todo extrato mostraria "preço atrasado" para a banca.
- **`/cota`:** `?simular=fonte-fora` e `?simular=rede-errada` passam a valer também em produção, sempre com o aviso "Simulação"; no fim do extrato, "Testar as mensagens de erro" leva aos quatro casos do guia. A referência de pagamento aparece também em letras ("PAGAMENTO-FICTICIO-0034") no registro bruto. "Maria: investe todo mês" virou "Maria: vários aportes", porque todo o histórico é de 01/12, e o aviso FICTÍCIO diz que as datas são as reais da rede de teste.
- **Explicador:** o passo do bloqueio usa a frase com motivo (João), e não a da Ana, sem motivo.
- **README:** topo reescrito (como testar com as telas de hoje, tabela "o que o desafio pede e onde está", números). **Roteiro do vídeo:** o extrato vai até 1:40; comprovante com 35 s; parte técnica com 20 s.
- Testes: núcleo 752 de 752, site 495 passam e 13 pulados, contratos 192, circuito 40, scripts 265 de 268 no macOS (os 3 de `/proc`); tipos e build ok.

**Do Nader (B) para todos, 02/12, 22h30. "Em outra moeda" na `/cota`, a pedido do Nader (branch `web/valor-ao-vivo`).** Logo abaixo do saldo e do valor: a pessoa escolhe a moeda (real, dólar, euro, libra, franco suíço, iene, dólar canadense, peso mexicano, yuan) e vê o valor da posição. O preço da cota e o saldo são relidos no contrato a cada minuto (`valorAgora.ts` e `valorRede.ts`), com "Atualizar agora". O câmbio do dólar para a moeda escolhida vem de fora, de verdade: Frankfurter (taxas do Banco Central Europeu), com a ExchangeRate-API de reserva (`nucleo/src/cambio.ts`, sem dependência nova, só `fetch`, sem Referer nem cookie). A tela diz a fonte e a data, avisa que esse câmbio não é o da gestora nem é comprovado pela blockchain, e em reais lembra que o valor do topo e o comprovante usam o câmbio da gestora. Falha nunca vira zero. Decisão que muda a seção 4.11 (a demo passa a depender de um serviço de fora, só nesse bloco; o resto funciona sem ele). Gabriel: mexi na sua `/cota` (`page.tsx`, `formatar.ts` aceita qualquer moeda, `cota.module.css`) e corrigi dois testes que supunham uma foto só (`links.test.ts` e `variacao.test.ts` agora cortam o cache na foto 1). Núcleo: `cambio.test.ts` 12 de 12. Site: 502 passam e 13 pulados. Conferido no navegador com a Sepolia e o câmbio real.

**Do Nader (B) para todos, 03/12, 08h24. A gestora aprova os cadeados (ADR 0028, branch `contratos/aprovacao-gestora`).** Contrato novo `AprovacaoGestora` (17 testes), sem mexer nos três contratos publicados. Com `APROVACAO_ADDRESS` no `.env`, o indexador grava `aprovada` em cada cadeado, o snapshot deixa de fora os não aprovados (`NAO_APROVADA`) e a conferência do cache e o `auditar-raiz` usam a mesma regra; sem a variável, tudo como antes. Comando novo: `npm run gestora -w scripts -- aprovar` / `-- revogar <impressao> <MOTIVO>` (ensaio sem `--enviar`). Ensaio completo no Anvil: 30 aprovados, 1 revogado, foto com 27 linhas, auditoria APROVADA. Núcleo 791 de 791, contratos 209, scripts 265 de 268 (os 3 de `/proc` no macOS). **Na Sepolia desde 03/12, 08h31:** `AprovacaoGestora` em `0x3f4da56d3af960c502501d4e8ee3bfc948598a52` (bloco 12262788, verificado no Etherscan); os 30 cadeados do cache aprovados numa transação (`0x913645a7c0643826c062865701edd9b9c64c00124fc90a97687d06ff30f95ba9`, bloco 12262797). Falta pôr `APROVACAO_ADDRESS` no `.env` e no segredo do agendamento da foto do dia (sem ele no agendamento, a foto segue sem filtrar). O "verificado pela gestora" no `/verificar` fica para depois da última sessão do teste com pessoas.

**Do Nader (B) para todos, 02/12, 23h. Foto do dia automática.** `.github/workflows/foto-do-dia.yml` publica a foto às 10h de Brasília, de segunda a sexta, só nos dias com preço em `scripts/precos-do-dia.json` (03 e 04/12, os valores do roteiro): indexador, ensaio, `--publicar`, commit da foto na main, `auditar-raiz` e, quando o valor fica final, o cache. Precisa do segredo `ADMIN_PRIVATE_KEY` no repositório (só o dono, o Murilo, cadastra). **Gabriel: não rode a foto do dia à mão em 03 e 04/12**, a não ser que o agendamento falhe (aba Actions). Nada publica entre 05 e 07/12.

Endereços (publicados pelo setup do Gabriel em 01/12, `scripts/saida/11155111/enderecos.json`): rede Sepolia, chainId 11155111, explorador https://sepolia.etherscan.io, `CotaToken` `0xbd22b28d7c385d2beff628c93584759f0abee8b4`, `Cadeados` `0x76e7269f982f2a831fd6edaeab3e512d6bc24a71`, `ValorCota` `0x368afce9cc7bfbd7f19acc38fa58b610cc4fd004`, `AprovacaoGestora` `0x3f4da56d3af960c502501d4e8ee3bfc948598a52` (03/12, ADR 0028), bloco inicial 12249860, URL da demo https://hacklab-glina.vercel.app (Vercel, deploy do Murilo em 01/12), repositório https://github.com/murilozgodoy/hacklab_glina (público).

---

## 14. Roteiro do vídeo (mirar 2min40, com legendas)

| Tempo | Cena | Fala |
| --- | --- | --- |
| 0:00–0:20 | Maria (ilustração ou Lina) | "A Maria investe fora do país com cotas tokenizadas. Ela foi alugar um apartamento, e a imobiliária pediu o extrato inteiro dela." |
| 0:20–0:35 | Explorador cheio de códigos; resultado do teste cronometrado | "E quando ela tenta conferir as próprias cotas na blockchain, é isto que vê." |
| 0:35–1:20 | Demo `/cota` | Extrato em português: "você tem 150 cotas, cerca de R$ X". Linha do tempo com os três selos; abrir um evento no explorador; um bloqueio; uma anomalia |
| 1:20–2:05 | Botão "Comprovar meu patrimônio sem mostrar meu extrato" | A imobiliária pede: aluguel, pelo menos R$ 60 mil. Maria toca no botão e envia um link. A imobiliária vê "✓ Confirmado". Uma frase: "o mesmo serve para a entrada de um financiamento e, para quem se declara investidor qualificado, para mostrar mais de R$ 1 milhão". Trocar o idioma. Nenhuma palavra técnica até aqui |
| 2:05–2:35 | "Como isso funciona?" (os únicos 30 s técnicos) | Cadeado em uma frase; em uma frase, por que não uma carta da gestora (seção 4.4); foto do dia com raiz publicada; comprovante gerado no celular em N s. Alguém que sabe a carteira e o saldo tenta no lugar dela e falha. "Qualquer pessoa pode auditar a foto do dia." O que o comprovante não mostra |
| 2:35–2:50 | Números e fecho | "x de 5 pessoas acima de 50 anos entenderam o extrato; x de 5 geraram o comprovante sozinhas. Transparência que o cliente entende, privacidade que ele controla." Nome e link |

Regras: mostrar a solução, não o rosto; a demo rodando de verdade, sem slides no lugar; a tecnologia só nos últimos 30 segundos; só números reais; link não listado no YouTube.

**Resumo da página do projeto (até 1.500 caracteres):** problema (o registro público existe, mas ninguém consegue ler, e comprovar patrimônio hoje exige expor o extrato inteiro); solução (extrato honesto com selos e comprovante de patrimônio mínimo sem revelar a carteira); para quem (quem precisa comprovar reserva para alugar ou financiar, dar garantia e, em segundo plano, quem se declara investidor qualificado); evidência (5 pessoas acima de 50 anos, testes, contratos verificados, raiz auditável); limites declarados.

---

## 15. Seções do README

1. O que é, em 2 linhas, e link da demo (com resumo em inglês e espanhol)
2. Como testar em 1 minuto
3. Arquitetura
4. Rede, chainId, endereços, ABI, bloco inicial, `decimals`, links do explorador
5. Como reproduzir (setup, indexador, snapshot, circuito), com `.env.example`
6. Testes e resultados, com números
7. Limitações e "o que o comprovante não mostra"
8. Dados fictícios: o que foi inventado, incluindo preço, câmbio e segredos de demonstração
9. Componentes de terceiros e licenças, com a saída do verificador
10. Uso de IA: ferramentas e para quê
11. Créditos, incluindo a Lina como personagem da Glina e o Semaphore como inspiração

---

## 16. Fontes

- Edital nº 01/2026 (revisado em 27/11/2026): https://www.hacklabglina.com/assets/docs/Edital_Hacklab_Glina_2026.pdf
- Site e enunciados: https://www.hacklabglina.com/#desafios
- Catálogo dos desafios: https://www.hacklabglina.com/assets/docs/desafios-v3.pdf?v=2
- Guia do D-5: https://www.hacklabglina.com/assets/recursos/05-guia.md
- Vídeo do D-5: https://www.hacklabglina.com/assets/video/desafios/desafio-05-br.mp4
- Kit da Lina: https://www.hacklabglina.com/assets/img/lina/Lina_kit_Hacklab_Glina.zip
- Área de times e entrega: https://www.hacklabglina.com/times
- Live de abertura (27/11): https://www.youtube.com/watch?v=yF94j4iYmbs
- Glina: https://glina.tech/
- Análise de escolha do desafio (Murilo): https://claude.ai/artifact/C7zpiynq8vZzU9xZ465KHK
- Redes de teste do Ethereum: https://blog.ethereum.org/2025/03/18/hoodi-holesky e https://blog.ethereum.org/category/protocol
- Referências técnicas do guia: https://eips.ethereum.org/EIPS/eip-20 e https://docs.openzeppelin.com/contracts/5.x/access-control
