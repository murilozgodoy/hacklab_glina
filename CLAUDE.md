# Hacklab Glina 2026 · D-5 · "Prove sem mostrar" · Contexto único do time

**Para que serve este arquivo.** É a fonte única de verdade do projeto. Todo integrante começa cada sessão de trabalho (humana ou com Claude) a partir dele. Salvem na raiz do repositório como `CLAUDE.md` (o Claude Code lê sozinho) ou colem no início de cada conversa. As sessões de Claude não conversam entre si. Este arquivo é a ponte.

**Regra de uso.** Quem mudar uma decisão, uma interface ou o estado do projeto atualiza este arquivo no mesmo commit. Se o arquivo e o código discordarem, o arquivo está errado e deve ser corrigido na hora.

Versão: 30/11/2026, 20h30 (v5, com a revisão do Murilo sobre a v4). Seção 2 conferida item a item com o Edital, seção 3 atualizada com o enunciado e os recursos do site, seção 12 atualizada, em 30/11 (v5.1). v5.2 (Nader, 30/11 à noite): caso principal aluguel e financiamento, check-in do Murilo, idiomas com custo reduzido (4.9), núcleo único em TypeScript (5.0), rede Sepolia mantida com justificativa (11.1), COOP/COEP com carregamento completo e árvore escrita à mão com teste de vetor cruzado (5.2). v5.3 (Murilo, 30/11, 21h20): duas lacunas acrescentadas como proposta, o teste do link longo no WhatsApp (5.2) e o ambiente do Noir no Windows (5.3), com as linhas de risco na seção 11. Time: Gabriel, Murilo e Nader. Entrega: **sexta, 04/12/2026, 23h59 (Brasília)**.

Este arquivo junta e substitui três documentos:
- o briefing "Prove sem mostrar" v3 do Nader (cadeado, investidor qualificado, tela sem jargão, valor em reais);
- o "Contexto completo" do Murilo (manual, live de abertura, guia do D-5, concorrência, diferenciais propostos);
- a versão anterior deste arquivo (três idiomas, interfaces, regras de trabalho, estado).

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
- **O produto é o extrato claro.** Cada frase da linha do tempo tem um selo que diz o que a blockchain prova e o que ela não prova. É isso que cumpre o enunciado e é isso que a Maria, de 55 anos, usa.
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

### 2.8 Concorrência (galeria pública, 30/11 às 18h40) [Live]

96 times. O D-5 tinha 2 times, ambos de 1 pessoa: "Argos Panoptes - Cota Clara" e "VSC". Os mais cheios: D-10 (13), D-7 (11), D-8 (10). Havia 24 times sem desafio, 9 deles com 3 ou 4 pessoas, que podem cair em qualquer desafio até sexta. Só 4 times tinham o selo "Projeto enviado".

**Nome do projeto:** evitar "Cota Clara". Um time do D-5 e um do D-2 já usam.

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

O D-5 é sobre clareza para quem tem 55 anos. Se a demo ficar técnica, a banca vai achar que fugimos do enunciado.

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
- **Sem servidor próprio [Proposta do Murilo].** O pedido e a lista de nullifiers já vistos ficam no navegador de quem verifica (`localStorage`, com `try/catch`). O comprovante viaja no fragmento da URL (`#...`), que nunca é enviado a servidor. Como o link fica longo, oferecer também "copiar" e "baixar arquivo". Vantagens: nada para cair entre 05 e 07/12, e a promessa de privacidade fica literal.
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

### 4.10 Sem IA gerando texto em tempo de execução

As frases vêm de modelos fixos e testados. Nenhuma IA calcula ou escreve números na demo. Motivos: a Lina nunca inventa; a live avisou que "100% IA" pega mal; uma chave de IA no servidor pode cair ou ser abusada durante a avaliação. O uso de IA no desenvolvimento é permitido e vai declarado.

### 4.11 Fora do escopo

Chatbot; conexão de carteira na demo; página `/cadeado` com carteira real; servidor próprio para pedidos e comprovantes; painel do assessor; notificações; verificação de assinatura da carteira dentro do circuito; comprovação de renda.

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
| Site depois dos contratos: `/cota` (extrato, selos, valor em reais, erros distintos), explicador, idiomas, Vercel | A | Next.js, viem |
| **Motor de dados no `nucleo/`:** `lerEventos` (faixas, id `txHash:logIndex`, sem duplicar, só confirmados, reorgs), `reconstruirSaldos`, `compararComBalanceOf`, `detectarAnomalias`, `traduzir` e os testes de cada um | C | TypeScript (viem) |
| Indexador e `cache.json` | C | TypeScript, Node |
| **Árvore de Merkle em TypeScript** (`folha`, `montarArvore`, `caminho`, `raiz` com o Poseidon2 do `bb.js`) e o lado TypeScript do teste de vetor cruzado | C | TypeScript, `@aztec-foundation/bb.js` |
| Snapshot, `foto.json`, publicação da raiz on-chain, `auditar-raiz` | C | TypeScript |
| Conferência à vista: leitura por dois RPCs no navegador, "as duas fontes concordam", "o saldo bate com o histórico" (se aprovada, seção 4.8) | C | TypeScript |
| Circuito ZK (Noir), lado Noir do vetor cruzado, conversão reais para cotas, `gerarComprovante` e `verificarComprovante`, telas de `/provar` e `/verificar` | B | Noir, noir_js, bb.js (UltraHonk), Next.js |
| Verificador on-chain (extra, só se sobrar tempo) | B | Solidity gerado pelo `bb` |
| **Vídeo:** roteiro, edição, legendas e upload no YouTube. Cada um grava a parte da demo que construiu | A | — |
| **Página do projeto na plataforma:** resumo, detalhes, declaração de IA, links e selo "Projeto enviado" (texto no Google Docs, uma pessoa cola) | B | — |
| **README** (seção 15) e relatório de licenças. Cada um escreve a seção do que fez; C junta e revisa | C | — |
| **Teste com 5 pessoas acima de 50 anos:** A conduz 2, B conduz 2, C conduz 1 e junta os resultados (x de 5, onde travou, prints de antes e depois) | A, B e C | — |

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
- **COOP/COEP com carregamento completo da página [Decisão 30/11, Nader].** O `bb.js` só usa várias threads se a página estiver isolada (`crossOriginIsolated === true`), e isso é decidido quando o documento carrega. Os headers ficam só em `/:locale/provar` e `/:locale/verificar` no `next.config`, porque no site inteiro eles bloqueiam imagens e vídeo de outros domínios. Mas a navegação até essas páginas precisa recarregar o documento:
  - o botão "Comprovar meu patrimônio sem mostrar meu extrato" e os links para `/verificar` são `<a href>` comuns, **nunca `next/link` nem `router.push`**. Esses trocam a página sem recarregar e herdam o documento sem isolamento, e o comprovante fica lento sem nenhum erro visível;
  - ao abrir, a página confere `crossOriginIsolated`. Se for `false`, recarrega uma vez (`location.reload()`, com uma marcação na URL para não entrar em laço). Se ainda falhar, gera com uma thread só, com barra de progresso e aviso de que vai demorar mais;
  - testar no Safari do iPhone (o celular da Maria) e medir também o tempo com uma thread só.
- O comprovante UltraHonk passa de 10 KB: **medido em 30/11, 14.656 bytes** num circuito mínimo de teste (bb 6.0.0), ou cerca de 20 mil caracteres em base64. Medir de novo com o circuito real. Não cabe num QR. Vai no fragmento da URL, com as opções "copiar" e "baixar arquivo".
- **Testar o link longo onde ele vai ser enviado [Proposta do Murilo].** A Maria mandaria o link pelo WhatsApp, e não sabemos se um link de mais de 10 KB chega inteiro e clicável. No dia 1, assim que existir um comprovante de verdade: enviar o link pelo WhatsApp e por e-mail, abrir no celular e no computador e conferir se o comprovante é aceito. Se o link for cortado ou deixar de ser clicável, o caminho principal passa a ser "copiar" o texto do comprovante e "colar" em `/verificar`. Baixar arquivo fica só como opção, porque o ciclo completo precisa rodar sem download (seção 2.4).

### 5.3 Stack e licenças [conferir cada LICENSE no dia 1]

| Componente | Licença informada | Situação |
| --- | --- | --- |
| `@noir-lang/noir_js`, `noir_wasm` | MIT ou Apache-2.0 | Permitido |
| `@aztec/bb.js` | MIT | Permitido |
| `@openzeppelin/contracts` 5.x | MIT | Permitido |
| `viem`, `ethers` 6.x | MIT | Permitido |
| `next` | MIT | Permitido |
| `next-intl` 4.16.2 (idiomas) | MIT | Permitido, instalado |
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

**Seg 30/11, noite**
- Time criado na plataforma com o D-5 e os 3 integrantes. Conferir que ninguém está em dois times
- Check-in de 27/11: feito pelo Murilo (+10 garantido enquanto ele estiver no time)
- Definir quem é A, B e C e decidir as propostas da seção 12
- Fechar as interfaces da seção 6, o glossário e os reforços da seção 4.8
- **Sepolia (seção 11.1):** testar dois faucets, um deploy de teste verificado no Etherscan e um `eth_getLogs` no RPC público. Pegar fundos em mais de um faucet
- Repositório público, projeto na Vercel, esqueleto do site no ar já com a estrutura de idiomas
- Google Docs do time para os textos do formulário
- B: instalar nargo e bb, rodar um exemplo do Noir no navegador, conferir licenças
- Gabriel (A): montar o `circuits/vetores.json` e o teste de vetor cruzado TS × Noir (seção 5.2), em andamento desde 30/11 à noite. B e C usam o resultado

**Ter 01/12 (sem mentoria)**
- A: contratos publicados e verificados, incluindo `ValorCota`; script de setup rodado, com transações reais e cadeados registrados. À noite: esqueleto de `/cota` ligado ao `nucleo/`
- B: circuito completo provando e verificando em Node, com a raiz igual à da árvore de C (teste de vetor cruzado, seção 5.2). Teste "sabe tudo menos o segredo" falhando como deve
- C: no `nucleo/`, `lerEventos`, `reconstruirSaldos` e `traduzir`, com testes (eventos no mesmo bloco, consulta repetida sem duplicar, zero diferente de erro), mais a árvore em TypeScript passando no vetor cruzado. Testar contra um `anvil` local enquanto o setup de A não termina
- **23h, decisão do ZK:** se a prova não fecha, vai o plano B e B passa a ajudar A no site e C no motor

**Qua 02/12**
- A: `/cota` com selos, valor em reais, carteiras de exemplo, erros distintos (endereço inválido, rede errada, sem eventos, RPC fora do ar), explicador; site na Vercel
- B: `gerarComprovante` e `verificarComprovante` funcionando no navegador; telas de `/provar` e `/verificar`; conversão e nullifier
- C: `detectarAnomalias` e `compararComBalanceOf`; indexador gerando o `cache.json`; snapshot, `foto.json`, raiz on-chain e `auditar-raiz` publicados; confirmações contra reorg
- **18h:** base publicada. Mostrar na mentoria
- **Noite:** preencher todos os campos da página do projeto com um vídeo rascunho não listado, para garantir o selo cedo. Começar os testes com pessoas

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
| Link do comprovante longo demais para mensagens | Comprovante no fragmento da URL, com "copiar" e "baixar arquivo" como alternativas |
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
| — | Nome do projeto e do time (não usar "Cota Clara") | Aberta |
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
| — | Na tela: "carteira" ou "conta"? | Aberta |
| — | Glossário em inglês e espanhol | Aberta |

---

## 13. Estado atual (atualizar ao fim de cada sessão)

Última atualização: 02/12, 20h44, por Murilo (roteiros de navegador atualizados para as telas do PR 78: ciclo 37 de 37 e jornada 8 de 8, na demo e no build local; os outros dois continuam 15 de 15 e 16 de 16). Antes: 02/12, 20h30, por Murilo (teste com pessoas: plano e roteiro novos em `docs/entrega/teste-com-pessoas.md`, conferidos com o Edital, o catálogo e o guia do D-5 e com as telas do PR 78; caminho do teste percorrido na demo; dois roteiros de navegador pararam com as telas novas). Antes: 01/12, noite, pela sessão do Gabriel (`/auditar`: falha de rede ou do motor deixa de aparecer como "Barrada"; três situações no núcleo e na tela; textos menos absolutos; branch `auditar/barrada-so-com-motivo`, sem push). Antes: 01/12, 17h34, por Murilo (arquivo `LICENSE`: MIT, em nome dos três integrantes; seção "Licença" no README). Antes: 01/12, 17h27, por Murilo (link para a `/auditar` na página inicial; `/auditar` 16 de 16 na demo; página do projeto com folga de 159 caracteres). Antes: 01/12, 17h19, por Murilo (página `/auditar`: audite a foto e tente fraudar, 15 de 15 no navegador; núcleo 732 de 732). Antes: 01/12, noite, pela sessão do Gabriel (5 revisões independentes do código do dia, só lendo, e as correções na main: campo de valor no formato de cada idioma, o mesmo número de cotas no pedido e no resultado, nenhum link para o explorador com dados de desenvolvimento, motivo cortado, resumo pela ordem das fotos, aviso de histórico ilegível; snapshot com txRaiz na retomada, recusa de duas fotos no mesmo dia salvo `--mesmo-dia` e rede conferida em cada RPC; trava do setup com 20 contas e as frases de teste conhecidas; roteiro da foto do dia com o deploy logo depois do `--publicar` e câmbio de 03/12 em R$ 4,99; erros de sentido em en e es corrigidos e o resto em `docs/revisoes/idiomas-01-12.md`; testes: contratos 192, núcleo 724, site 232, scripts 268, circuito 40; navegador contra a Sepolia 18 de 18, 6 de 6, 15 de 15 e 38 de 38). Antes: 01/12, 15h49, por Murilo (padrão aberto do comprovante; roteiro da conversa com quem pede; roteiro do vídeo conferido; prévia de link). Antes: 01/12, 14h45, por Murilo (acessibilidade com o axe-core: só o seletor de idioma falhava, corrigido). Antes: 01/12, 14h42, por Murilo (`/pt/diagnostico` conferido na Vercel; roteiros na demo depois das mudanças do Gabriel: 38, 6 e 15). Antes: 01/12, 14h32, por Murilo (revisão do inglês e do espanhol: 15 correções nos três idiomas; o resto em `docs/entrega/revisao-traducoes.md`). Antes: 01/12, 14h24, por Murilo (página do projeto: P6 conferida na demo, testes atualizados, link do repositório conferido; estado da página na seção 13). Antes: 01/12, 13h48, por Murilo (PR 41 do Nader integrado: pedido por WhatsApp e e-mail, `/cota` com menos texto e evidência a um clique; ADR 0025; núcleo 701, site 179 e 11 pulados, roteiros 38, 6 e 15). Antes: 01/12, 13h19, por Murilo (`/provar` e `/verificar` recarregam quando um link novo é aberto na mesma aba; ciclo 38 de 38; auditoria em quatro comandos no README; main: núcleo 662, scripts 259, site 171 e 11 pulados, contratos 192, circuito 40). Antes: 01/12, 12h01, pela sessão do Nader (pedido de comprovação por WhatsApp e e-mail, seção 4.6.1; linha do tempo da `/cota` com detalhes recolhidos; núcleo 651 passam e 24 pulados, site 150 passam e 11 pulados, tipos ok; ciclo, "já usado" e "vencido" conferidos à mão no Chrome; roteiro `web/testes-navegador/pedido-de-comprovacao.mjs` escrito, ainda não rodado).. Antes: 01/12, 13h06, por Murilo (licenças conferidas, P11; README com resumo em inglês e espanhol; teste com pessoas com os dados da demo; próximos passos do C na seção 13). Antes: 01/12, 12h54, por Murilo (revisão do PR 41 do Nader com os roteiros de navegador; roteiros aceitam a data por extenso; tempo-limite de um teste do Anvil). Antes: 01/12, 12h41, por Murilo (demo no ar em https://hacklab-glina.vercel.app, conferida com os roteiros de navegador lendo a Sepolia: 36 de 36 e 6 de 6). Antes: 01/12, 12h01, por Murilo (`historicoValor` preenchido pelo indexador e conferido com o contrato; lido na Sepolia). Antes: 01/12, 11h58, por Murilo (PR 36: snapshot com a recusa do contrato com nome, inclusive pela leitura tolerante do Gabriel; núcleo 636 de 636, scripts 259 de 259, site 152 passam e 11 pulados, tipos ok). Antes: 01/12, 10h30, pela sessão do Gabriel (cadeia inteira na Sepolia: setup, foto 1 publicada e auditada, preço corrigido, cache com a versão 2; conserto das leituras do snapshot junto com o `rpc.ts` do Murilo). Antes: 01/12, 10h09, por Murilo (snapshot: recusa do contrato com nome e mensagem certa quando a raiz de uma rodada anterior ainda está a caminho; junto com o PR 33 do Nader: núcleo 635 de 635, scripts 252 de 252, site 132 passam e 17 pulados, circuito 40 de 40, tipos ok). Antes: 01/12, 09h38, por Nader (revisão adversarial do circuito, `fontes-rede.ts` com as ABIs de `abis.ts` e lido na Sepolia, 24 casos novos de comprovante inválido, "comprovante incompleto" conferido pelo tamanho da prova; testes na branch `zk/revisao-circuito`: contratos 192 de 192, núcleo 634 de 634, circuito 40 de 40, site 132 passam e 17 pulados, tipos e build ok). Antes: 01/12, 10h02, por Murilo (ensaio do roteiro numa cópia local da Sepolia, roteiro corrigido; PRs sem a linha de atribuição; navegador dos roteiros de tela com script próprio, 36 de 36 e 6 de 6). Antes: 01/12, 09h28, por Murilo (página do projeto com os fatos da Sepolia e os números de agora). Antes: 01/12, 09h25, por Murilo (pendências da revisão de 01/12 resolvidas: lista de cadastradas estrita, dois testes reforçados, indexador diz se parou no bloco final; README com os endereços da Sepolia, o ensaio do indexador e os números de agora). Antes: 01/12, 09h13, por Murilo (RPC de reserva corrigido: os comandos esperam quando o thirdweb recusa por limite; roteiro da Sepolia atualizado; setup 240 de 240, núcleo 596 de 596, tipos ok). Antes: 01/12, 09h00, por Murilo (setup e conferência ao vivo da `/cota` na main, contratos na Sepolia; testes na main `f2573b0`: contratos 192 de 192, núcleo 596 de 596, site 132 passam e 17 pulados, setup 233 de 233, circuito 39 de 39, tipos e build ok; com um Anvil preparado, o site dá 137 passam e 12 pulados, e os 12 são a paridade de `en` e `es`; ensaio só de leitura do indexador na Sepolia; defeito do RPC de reserva; pendências e suspeitas da revisão de 01/12). Antes: 01/12, 04h01, por Murilo (README declara a Lina e ganha créditos; texto da página do projeto com os números e as licenças de agora). Antes: 01/12, 03h28, por Murilo (PR 22: revisão independente do indexador, do snapshot e da auditoria corrigida; passo a passo em `docs/entrega/rodar-na-sepolia.md`, ensaiado com a branch `setup/anvil` numa rede local). Antes: 01/12, madrugada, pela sessão do Gabriel (setup pronto para a Sepolia depois de três revisões; teste combinado verde; aguardando o ok dele). Antes: Murilo (PR 19).

| Peça | Dono | Estado | Próximo passo |
| --- | --- | --- | --- |
| Time na plataforma com D-5 | todos | A fazer | Criar e conferir |
| Papéis A, B, C | todos | Feito: A = Gabriel, B = Nader, C = Murilo | — |
| Ambiente do Gabriel (WSL, Node, Foundry, nargo, bb) | A (Gabriel) | Pronto. Esqueleto da main conferido no Linux: núcleo 2 de 2, `forge build`, `nargo test`, typecheck e build do site (12 páginas) | Murilo e Nader conferem as versões do ADR 0017 nas máquinas deles |
| Ambiente do Murilo | C (Murilo) | Ambiente do Murilo pronto em 30/11, 21h50: WSL Ubuntu 24.04, Node v26.14.0, Foundry 1.10.1, nargo 1.0.0, bb 6.0.0; prova válida (14.656 bytes) aceita, adulterada recusada; forge test 2 de 2. | — |
| Rede de teste e fundos | A | **Fundos prontos** (30/11): carteira de publicação `0x065E1f7157B68C2bc290967Ca11D0684c26D4157` com 0,43 ETH de teste (faucet de mineração pk910). A chave fica só no `.env` do Gabriel. **RPCs medidos** (ADR 0026): `publicnode` principal, `thirdweb` de reserva; gás a 8 wei. Chave do Etherscan no `.env` do Gabriel. **Contratos publicados na Sepolia e verificados no Etherscan** (01/12, 08h34, commit `f2573b0` do Gabriel; endereços no fim desta seção) | — |
| Repositório e Vercel | A; o deploy na Vercel passou para o C (Murilo) em 01/12 | Esqueleto pronto (monorepo, site pt/en/es com fallback, COOP/COEP em `/provar` e `/verificar`, build ok). Build de produção local com os dados da Sepolia conferido em 01/12 (comprovante 18 de 18, extrato nas 6 carteiras de exemplo). **Vercel no ar (12h41): https://hacklab-glina.vercel.app**, raiz `web/`, as seis variáveis `NEXT_PUBLIC_` do `.env.example`, sem `NEXT_PUBLIC_DADOS_DEV`. A instalação dentro de `web/` usa os pacotes vazios de `vendor/` (simulado com clone limpo: sem `sharp` de verdade, sem libvips). Conferido: páginas sem login; COOP e COEP só em `/provar`, `/verificar` e `/diagnostico`; extrato com os dados reais; ciclo do comprovante 36 de 36 e jornada 6 de 6 contra a demo, lendo a Sepolia | Feito (13h06): demo em https://hacklab-glina.vercel.app, com deploy sozinho a cada push na main. Falta: celular (`/pt/diagnostico`, tempos para o Nader) e o link do comprovante no WhatsApp e no e-mail; congelar o deploy na sexta às 20h |
| Interfaces da seção 6 | todos | Proposta | Aprovar ou ajustar hoje |
| Contratos (token, cadeados, raízes, `ValorCota`) | A | **Os três contratos estão na main** (30/11), todos com revisão independente e `contracts/` com **192 de 192** testes. `CotaToken` (`d598376`, 51 testes), `Cadeados` (`76dba19`, 73 testes), `ValorCota` (`1248706`, 68 testes: versões e correções, `motivoDe`, fotos sequenciais com `ultimoSnapshot`). Interfaces iguais às da seção 6.1, conferidas no contrato compilado. Scripts de publicação em `contracts/script/Deploy*.s.sol`. Compilador fixado (solc 0.8.39, evm cancun). **ABIs na main** (`25413da`): `nucleo/src/abis.ts`, importável por `@hacklab/nucleo/abis` (`abiCotaToken`, `abiCadeados`, `abiValorCota`, `seletoresDeErro`), gerado por `npm run gerar-abis -w scripts`; o teste do núcleo compara com `contracts/out`, então rode `forge build` antes do `npm test -w nucleo`. **Publicados na Sepolia e verificados no Etherscan em 01/12** (`f2573b0`); na main de 01/12, 08h40, 192 de 192 | — |
| Script de setup com cadeados | A | **Na main** (`95034ee` e `c12a33a`, 01/12) **e rodado na Sepolia** (`f2573b0`, 01/12, 08h34): 36 carteiras e 120 transações; a conferência do setup, no bloco 12249952, deu 18 cadeados com pelo menos R$ 60 mil e 9 com mais de R$ 1 milhão. Saídas em `scripts/saida/11155111/`; `enderecos.json`, `exemplos.json` e `tentativas-recusadas.json` copiados para `web/public/` (o `cadastradas.json` não: o indexador usa `CADASTRADAS_ARQUIVO`). Na main de 01/12, 08h40: setup 233 de 233. Histórico: passou por três revisões independentes; as duas primeiras acharam caminhos que duplicavam emissões, a terceira confirmou que nenhum caminho automático reenvia um passo com outro nonce, e os últimos pontos foram fechados. Gás estimado com margem em cada passo (a Sepolia ficou bem mais cara desde 06/10, ADR 0026); um passo nunca é apagado: na dúvida vira `conflito` e o setup para; resolver um conflito exige `--resolver-conflito <passo> --nao-minerou <hash>`, bloco finalizado e dois RPCs de provedores diferentes; trava atômica contra duas execuções; só as redes 31337, 1337, 11155111 e 84532; semente de 128 bits (`--gerar-semente`); orçamento antes de enviar (cerca de 0,07 ETH; temos 0,43). `scripts/publicar-dados.ts` copia para `web/public/` os arquivos que as telas leem. **Teste combinado (main + `setup/anvil` + `web/cota-3`): contratos 192, núcleo 561, site 132 passam e 17 pulados, setup 228 de 228; tipos e build ok**. **Trava das contas públicas ampliada (01/12, tarde, revisão independente; na main desde 01/12, noite):** em rede pública, recusa as 20 primeiras contas (o Hardhat cria 20; antes, 10) das frases de teste do Anvil, do Ganache, do Hardhat e Truffle e dos vetores do BIP39 ("legal winner…", "zoo…", "abandon…"); na rede local (31337 e 1337) nada muda. Os testes do setup que fingem a Sepolia usam agora uma frase gerada fora dessa lista; scripts 268 de 268 | A cadeia do C na Sepolia (indexador, snapshot, auditoria), na máquina do Gabriel, por `docs/entrega/rodar-na-sepolia.md` |
| Motor de dados no `nucleo/` (eventos, saldos, anomalias, tradutor) | C | **Pronto e na main** (30/11, PRs 1 a 3): `lerEventos`, `montarMovimentos`, `reconstruirSaldos`, `reconstruirBloqueios`, a parte pura do `compararComBalanceOf`, `traduzir` e `detectarAnomalias`, exportados pelo `@hacklab/nucleo`. Núcleo 280 de 280. **`lerEventos` testado com o `CotaToken` de verdade no Anvil, 7 de 7** (`nucleo/test/eventos.anvil.test.ts`: ciclo inteiro, saldo reconstruído igual ao `balanceOf`, emissão e resgate numa frase só, tentativa recusada sem eventos). **Leitor conferido nos RPCs públicos da Sepolia, só de leitura** (01/12, `npm run conferir-leitura -w scripts`, com um ERC-20 público, porque os nossos contratos ainda não estão lá): `publicnode` e `thirdweb` devolveram os mesmos 1.163 eventos, parando no bloco `finalized` (72 blocos atrás da ponta); a recusa real por faixa grande dos dois foi reconhecida e a faixa dividida; o limite de chamadas do `thirdweb` virou erro de leitura, não lista vazia. Com o `thirdweb`, usar `TAMANHO_FAIXA=1000` no indexador. Ainda não testado com os nossos contratos na Sepolia. Segue o ADR 0026: lê só até o bloco `finalized` (margem de 96 se o RPC não informar), faixas de 2.000, e devolve `blocoSeguro` para a tela marcar "aguardando confirmação". Como ficou: a lista `eventos` tem um item por log (emissão = `TRANSFERENCIA` com `de: null` no logIndex k + `EMISSAO` no k+1; resgate igual, com `para: null` e `RESGATE`); só o `TRANSFERENCIA` mexe no saldo; `Transfer` de valor zero é ignorado no saldo, na linha do tempo e nas anomalias; endereços em minúsculas. `traduzir(eventos, { carteira, explorador })` devolve as frases daquela carteira; antes do catálogo, passar os `params` por `paramsParaTela(params, idioma)`, que formata as cotas sem ponto flutuante. Frases em português propostas em `nucleo/test/apoio/pt-eventos.json` (bloco `evento`, 11 chaves, para o `web/messages/pt.json`), testadas com o formatador do next-intl. **Tentativas recusadas na linha do tempo** (PR 6): `traduzir(eventos, { carteira, explorador, tentativasRecusadas })` põe cada tentativa depois dos eventos do bloco dela, com o selo 🟡 e sem mexer no saldo; seis frases novas (`evento.tentativa.*`), uma para cada ponto de vista. **Complementos** (PR 14): o fato sai ✅ e o motivo de bloqueio ou a referência de pagamento sai à parte, com o próprio selo (seção 6.2). Revisão por sessão nova feita: 9 achados, 7 corrigidos e 1 documentado (o viem guarda o número do bloco por 4 s; em script, usar `cacheTime: 0`); fica aberta a transação reminerada, que só aparece se alguém gravar eventos acima do `blocoSeguro` | — (lido na Sepolia em 01/12, com os contratos publicados) |
| Indexador e cache | C | **Funciona com o `CotaToken`** (30/11, PR 4): `indexar` (`nucleo/src/indexar.ts`) confere a rede e se há contrato no endereço, lê os eventos confirmados, lê o `balanceOf` de cada carteira no mesmo bloco em que a leitura parou, continua de um cache anterior sem duplicar e monta o `cache.json` com o `montarCache`. `npm run indexador -w scripts` grava `web/public/cache.json` a partir do `.env` (RPC principal e reserva); se a leitura falha, não grava nada. Testado no Anvil com o contrato de verdade e rodado de ponta a ponta; núcleo 440 de 440. Erros com código para a tela: `FONTE_INDISPONIVEL`, `RESPOSTA_INVALIDA`, `REDE_ERRADA`, `SEM_CONTRATO`. **Lê o cadeado de cada carteira** no `Cadeados` (`impressaoDe`, no mesmo bloco dos saldos; PR 7). **Entradas que o setup deixa prontas:** sem `COTA_TOKEN_ADDRESS` no `.env`, lê rede, contratos e bloco inicial de `web/public/enderecos.json`; lê as tentativas recusadas de `web/public/tentativas-recusadas.json` (lista no formato da seção 6.2) e a lista de carteiras cadastradas de `web/public/cadastradas.json` (`CADASTRADAS_ARQUIVO`). **Lê preço e câmbio de cada foto** no `ValorCota` (`ultimoSnapshot`, `versaoAtual`, `valorDe`, no mesmo bloco; versão maior que 1 = corrigido; PR 9). **Lê quem pode mexer nas cotas** (PR 10): o cache ganha o campo opcional `papeis: { ADMIN, EMISSOR, COMPLIANCE }`, reconstruído dos eventos `RoleGranted` e `RoleRevoked`, que vêm na mesma consulta dos outros eventos; conferido com `hasRole` no Anvil e não foi rodado na Sepolia. Cache de desenvolvimento, fictício: `npm run dev-cache -w scripts` gera `web/public/dev/cache.json`  **Revisão independente (01/12): o indexador agora recusa histórico que não fecha com o contrato.** Confere, no bloco em que a leitura parou, a soma do histórico com o `totalSupply`, o bloqueio de cada carteira com `bloqueada()` e os papéis com `hasRole()`; diferença vira o erro `HISTORICO_INCOMPLETO` e nada é gravado (antes, um `BLOCO_INICIAL` errado ou um RPC que devolvia lista incompleta gerava um cache "consistente" sem as carteiras). Endereço trocado no `.env` vira `CONTRATO_ERRADO`, e não um cache vazio. Se a continuação de um cache anterior não fecha, lê tudo de novo sozinho. O arquivo `tentativas-recusadas.json` é conferido campo a campo e passa a ser a lista inteira: o que sai dele sai do cache. **Ensaio só de leitura na Sepolia (01/12, 08h52, na máquina do Murilo, sem publicar nada; o cache ficou numa pasta temporária, fora do repositório):** com os contratos do Gabriel, blocos 12249860 a 12249980: 87 eventos, 35 carteiras (a 36ª do setup não tem movimentação), `consistente` em 35 de 35, soma igual ao `totalSupply`, 30 cadeados, 1 bloqueada, 5 de 5 tentativas recusadas, 9 anomalias (nenhum saldo divergente), papéis 3 de 3 iguais ao setup. Com US$ 10,20 e R$ 5,00, 28 carteiras entram na foto: 18 com pelo menos R$ 60 mil e 9 com mais de R$ 1 milhão, iguais aos do Gabriel. Um cache lido cedo demais (bloco 12249948) deu as mesmas contagens, mas com o cadeado antigo de uma carteira que trocou no bloco 12249949: só o bloco final do cache denuncia isso. **Defeito do RPC de reserva, achado e corrigido em 01/12:** o thirdweb responde HTTP 429 depois de umas 36 chamadas em 3,5 s, com `Retry-After: 0`, e volta 1,2 s depois; o viem lia esse 0 como "tente já" e gastava as 3 tentativas na hora. O indexador só com ele falhava 2 de 2 vezes, e a releitura do snapshot não lia de 3 a 7 de 35 saldos (sempre erro, nunca cache errado). Agora os três comandos usam `scripts/rpc.ts`, que espera só no 429 (0,5 s, 1 s, 2 s, 4 s, 8 s) e não muda os outros erros. Medido na Sepolia, só leitura: indexador só com o thirdweb 2 de 2 (37 e 42 s), releitura do snapshot 2 de 2 sem diferença (cerca de 36 s); com o publicnode, 4,4 s. `scripts/test/rpc.test.ts`, 7 de 7, inclui um servidor local que imita o thirdweb: o transporte antigo falha e o novo passa 40 de 40. O roteiro da Sepolia foi corrigido. **`historicoValor` no cache (01/12, 12h01; seção 6.2):** o indexador lê os eventos `ValorPublicado` e `ValorCorrigido` do `ValorCota` na mesma faixa dos outros eventos (`nucleo/src/historico-valor.ts`), continua de um cache anterior sem repetir, põe na correção a data da publicação daquela foto e confere o histórico com o valor atual de cada foto (versões 1, 2, … sem buraco, a última igual à do contrato); se não fechar, `HISTORICO_INCOMPLETO` e nada é gravado. Na Sepolia, só lendo: publicação da foto 1 a US$ 10,02 (bloco 12250377) e correção para US$ 10,20 com o motivo da gestora (bloco 12250379). Testes: `historico-valor.test.ts` 7 de 7 e 2 casos novos no `indexar.test.ts`. **Pendências da revisão de 01/12, resolvidas em 01/12:** (1) a lista de carteiras da estrutura agora só vale o campo `cadastradas` (ou uma lista simples) e é recusada se for de outra rede, se tiver item que não é endereço ou formato desconhecido (`scripts/indexador-apoio.ts`, antes juntava qualquer endereço do arquivo, até nome de campo); (2) `papeis.test.ts` compara com valores fixos tirados do `cast keccak`, e o caso do `eventos.anvil.test.ts` confere o código `BLOCO_DIFERENTE` e a mensagem; (a) o `lerEventos` devolve `origemDoBlocoSeguro` (`FINALIZADO` ou `MARGEM`), o `indexar` repassa por `aoLer` sem mudar o `cache.json`, e o terminal do indexador e o `conferir-leitura` dizem se pararam no bloco final da rede ou na margem (conferido na Sepolia: "parou no bloco final da rede"). (b) não se confirmou: 90 de 90 logs trazem `blockTimestamp` nos dois RPCs. Núcleo 597 de 597, scripts 249 de 249 | Rodar de novo a cada foto nova (com o `CADASTRADAS_ARQUIVO`) e pôr o `cache.json` na main: o deploy é sozinho |
| Teste de vetor cruzado (`vetores.json`, TS × Noir) | A (Gabriel) | **Pronto, na main** (30/11, commit `79b8821`). O Noir recalcula tudo a partir dos segredos, chamando as funções do `main.nr`; referência externa `Poseidon2(4, 8)` do próprio bb.js; vetores de 2, 3 e 5 entradas, nullifier, raiz vazia, raiz de 3 folhas e caminho. `nucleo/test/vetores.test.ts` falha se `vetores.json` e `vetores.nr` divergirem. Na main: núcleo 171 de 171, nargo 26 de 26; bytecode e ABI iguais aos de `circuits/compilado/`. Revisão independente: nada grave | Se o bb.js, o nargo ou a `poseidon` mudarem de versão, rodar `npm run gerar-vetores -w scripts` e os testes |
| Árvore em TypeScript | C | **Pronta, na main** (30/11, commit `79b8821`): `nucleo/src/arvore.ts` (`folha`, `montarArvore`, `raiz`, `posicao`, `caminho`, `raizPeloCaminho`, assíncronas, sobre o `poseidon.ts`), importável por `@hacklab/nucleo/arvore`. Feita pelo Gabriel junto com o vetor cruzado. Murilo: não reescrever | B troca a função interna do `foto.ts` por ela; C usa no snapshot |
| Snapshot, `foto.json`, `auditar-raiz` | C | **Funciona de ponta a ponta no Anvil com o `CotaToken` e o `Cadeados` de verdade** (30/11, PR 7; núcleo 495 de 495): `npm run indexador -w scripts`, depois `npm run snapshot -w scripts` (**ensaio por padrão; só publica com `-- --publicar`**, porque foto publicada não se corrige) e `npm run auditar-raiz -w scripts -- <id>`. O snapshot monta a foto a partir do `cache.json` (bloco finalizado), usa `ultimoSnapshot() + 1`, confere a foto refeita linha a linha, grava `web/public/fotos/<id>.json`, chama `publicarRaiz` com a chave do `ADMIN` (`ADMIN_PRIVATE_KEY` ou `DEPLOYER_PRIVATE_KEY`, nunca impressa) e lê a raiz de volta. Recusa foto do mesmo bloco da anterior (a não ser com `--mesmo-bloco`); conta sem o papel é recusada e não deixa arquivo. A auditoria lê a raiz pelo `fontes-rede.ts` e, com o cache, refaz a foto: 1 de 1 linhas iguais no Anvil. Regras: só carteira com cadeado **e saldo maior que zero**; `dataISO` = dia em Brasília do bloco; carteira bloqueada **não entra** (01/12, seção 12). **Publica também o valor da foto** (PR 9): com `PRECO_COTA_USD6` e `CAMBIO_BRL_POR_USD6` no ambiente, chama `ValorCota.publicar` logo depois da raiz, com a mesma data; os números e a sequência dos dois contratos são conferidos antes de publicar a raiz. Rodado no Anvil com os três contratos: indexador, `snapshot --publicar` (raiz e valor), indexador de novo (valor no cache) e auditoria aprovada. **Revisão independente (01/12), corrigida:** o `snapshot` exige que o bloco da foto seja final na rede (o cache não guarda como foi lido), relê da rede o total de cotas e o saldo, o cadeado e o bloqueio de cada carteira antes de publicar, ensaia as duas transações antes de enviar a primeira, confere se quem assina é `ADMIN` nos dois contratos, não apaga a foto quando a transação pode ter sido enviada e, rodado de novo, retoma só o que faltou. Sem preço, só publica com `--sem-valor`. Guarda ao lado da foto o cache usado (`fotos/<id>.cache.json`), e a `auditar-raiz` o usa para refazer a foto linha a linha; a auditoria também confere número, bloco, quantidade de linhas e data do arquivo com o contrato. **Os comandos de verdade rodam no Anvil em `nucleo/test/comandos.anvil.test.ts`, 13 de 13.** **Ensaio numa cópia local da Sepolia (01/12, 10h02; fork do Anvil sobre o thirdweb, ADMIN dado à conta de teste só na cópia, nada enviado à rede):** o roteiro inteiro funcionou: foto 1 com 28 linhas, 18 e 9 nos grupos, raiz e valor publicados, auditoria 28 de 28, preço corrigido (versão 2 no cache), foto 2, retomada depois de parar no meio. Comprovante de verdade com os segredos reais de `web/public/exemplos.json`: impressão igual à do contrato em 5 de 5 carteiras com segredo; 5 de 5 comprovantes confirmados (aluguel com a de aportes e a de mais de R$ 1 milhão, mais de R$ 1 milhão, e dois pedidos da versão 1 do preço, com o aviso de correção); a de pontos de atenção não gera (165 cotas); bloqueada e zerada ficam fora da foto. Gás: raiz 354.520, valor 579.033, correção 368.211. 6 pontos do roteiro corrigidos. **Defeito de mensagem achado no ensaio, corrigido (10h09):** a recusa do contrato saía sem nome (só o seletor) e, antes do envio, como "não dá para saber se chegou à rede". Agora o snapshot estima o gás com a ABI inteira e a margem do setup antes de cada envio; a recusa sai com o nome (`RaizJaPublicada(1)`); e, se uma rodada anterior gravou a mesma foto, diz "nada foi enviado nesta rodada", manda esperar e não rodar o indexador (antes podia sair "NÃO publicou nada"). Teste no Anvil com a raiz ainda a caminho: `comandos.anvil.test.ts` 13 de 13. **Rodado na Sepolia em 01/12, na máquina do Gabriel:** foto 1 no bloco 12249980, raiz `0x04ca7011c7ab175ef7c6a164221fce456a354ef1fe88145db45ab9abd56f5cc9`, 28 cadeados (7 fora: 1 `SALDO_ZERO`, 5 `SEM_CADEADO`, 1 `BLOQUEADA`), 18 cadeados com pelo menos R$ 60 mil e 9 com mais de R$ 1 milhão, transação `0x35a612ef8bd1e59973ab771af034552d3aae46f8acacc5581f12cf31f8ed8fdf`. `auditar-raiz 1`: APROVADA, 28 de 28 linhas. Preço: publicada só a raiz (`--sem-valor`) e depois a fase `valor` do setup com `--preco-errado 10020000`: versão 1 US$ 10,02, versão 2 US$ 10,20 e R$ 5,00 com o motivo "Erro de digitação no preço da cota (dado fictício)". Indexador de novo até o bloco 12250400: valor da foto 1 na versão 2, `corrigido`, com o motivo; 87 eventos, 35 carteiras, 0 divergentes, 10 anomalias, 5 tentativas. **Três tentativas de publicar pararam antes, sem publicar nada:** a foto era de um bloco de mais de 1 hora antes, o publicnode já não tinha o estado (ele guarda uns 40 minutos) e o thirdweb recusava por limite. Conserto do Gabriel (`scripts/rpc-tolerante.ts`, só nas leituras do snapshot): principal e reserva, com espera crescente, para os erros passageiros que não são 429; dentro de cada RPC, a espera no 429 do `rpc.ts` do Murilo; o envio continua por um RPC só. Teste no Anvil com intermediário que devolve "missing trie node" a cada 3ª leitura (falha sem o conserto); scripts 255 de 255, comandos 14 de 14. **Revisão independente de 01/12, tarde (na main desde 01/12, noite), quatro pontos corrigidos com teste:** (1) a retomada acrescenta o `txRaiz` que faltava na foto, achando a transação pelo evento `RaizPublicada` (busca em faixas de 1.000 blocos a partir do bloco da foto); se não achar, avisa e segue; um `txRaiz` que já existe nunca é trocado; (2) uma segunda foto no mesmo dia (em Brasília) da anterior é recusada, a não ser com `--mesmo-dia`, porque deslocaria a tabela dia → foto do roteiro; (3) a leitura confere o `eth_chainId` de cada RPC (principal e reserva) antes de usá-lo e descarta o de outra rede, e o `--publicar` confere a rede do RPC de envio; (4) ver a linha do setup. Núcleo 718 de 718 (comandos no Anvil 18 de 18), scripts 268 de 268, typecheck ok. Simulação do roteiro numa rede local (setup:anvil, foto 1 com `--sem-valor` e preço corrigido, foto 2 no mesmo dia recusada, 1 dia depois foto 2 com US$ 10,23 e R$ 5,02): grupos 18 e 9, auditoria APROVADA nas duas, 28 de 28 linhas, `txRaiz` nas duas | Fotos de 02 a 04/12 pelo Gabriel (roteiro, seção "foto do dia"); cada foto: indexador logo antes, auditoria logo depois e commit dos arquivos |
| Circuito ZK | B | **Pronto** (30/11): 4 restrições, **3.790 portas** (eram 4.357; a revisão do Gabriel achou que o `if/else` fazia dois hashes por nível, e agora é um só, o que deixa o circuito abaixo de 4.096), 15 de 15 testes no `nargo test` (válidos, limite exato, segredo errado, "sabe tudo menos o segredo", raiz, caminho e índice adulterados, nullifier). Compilado versionado em `circuits/compilado/` (`npm run circuito`). **Revisão adversarial feita em 01/12, 09h23** (`docs/revisoes/circuito-01-12.md`): nada grave; 40 de 40 no `nargo test` (+1: árvore cheia de 256 folhas igual à do TypeScript) | Medir no iPhone e no Android (`/pt/diagnostico`) quando a Vercel estiver no ar |
| Motor do comprovante (`criarMotor` → `gerarComprovante`, `verificarComprovante`) | B | **Funciona no Node** (30/11): 6 de 6 testes com prova real (válido aceito; mínimo acima do saldo e segredo errado recusados ao gerar; prova com 1 byte trocado, outro mínimo e outro código de pedido recusados ao verificar). 94 ms para gerar no Mac (backend nativo), 14.656 bytes | Medir no navegador e no iPhone; CRS servido pelo próprio site |
| Conversão, pedido, foto e conferência no `nucleo/` | B | **Pronto** (30/11): `conversao.ts`, `pedido.ts`, `foto.ts`, `conferencia.ts`; 128 de 128 testes no núcleo, 12 com prova real; código quebrado de propósito em 6 pontos e a suíte acusou os 6 (ADR 0025). **01/12:** `fontes-rede.ts` usa as ABIs de `abis.ts`. Lido na Sepolia (`npx tsx scripts/conferir-fontes.ts`, só leitura): 4 de 4 consultas respondem "não existe" antes da primeira foto, no publicnode e no thirdweb; 3 de 3 falhas (rede errada, RPC fora do ar, endereço sem contrato) viram erro, nunca null. Principal fora do ar com reserva em 429 dá "não foi possível conferir" (teste com prova real). **Comprovante incompleto (01/12):** a prova tem tamanho fixo (`TAMANHO_PROVA` = 14.656 bytes, 19.542 caracteres); o núcleo confere o tamanho antes de decodificar e recusa a mais curta com `COMPROVANTE_INCOMPLETO`, que a tela mostra como "não foi possível conferir", e não como falso. 24 casos novos com prova real em `comprovante-invalido.test.ts` (foto antiga depois de uma nova, mínimo do preço corrigido, texto cortado, campos a mais e `__proto__`, base64 inválido). Núcleo 634 de 634 | Feito em 30/11: `foto.ts` usa a `arvore.ts` do Gabriel (mesma raiz de antes) e `nucleo/src` compila sem os tipos do Node. A leitura on-chain está escrita (`nucleo/src/fontes-rede.ts`, 151 testes sem rede: principal e reserva, "não existe" vira null e falha de RPC vira erro, confere o chainId). Falta: rodar `scripts/conferir-fontes.ts` de novo depois da primeira foto publicada (deve mostrar raiz e valor da foto 1) |
| Motor no navegador, CRS e `/diagnostico` | B | **Funciona no Chrome** (30/11), em dev e produção local: comprovante válido em 69 a 77 ms com 8 threads e 120 a 136 ms com uma; verificar em 19 a 28 ms; nenhuma requisição a outro domínio (ADR 0024) | **Conferido na Vercel em 01/12, 14h42** (pelo Murilo, num Chromium sem janela de 390 px): `/pt/diagnostico` com página isolada, 8 threads, gerar 409 ms e verificar 54 ms, 14.656 bytes, válido, parâmetros de criptografia servidos pelo site e nenhum pedido para fora dele. Falta medir no Safari do iPhone e num Android |
| Telas de `/provar` e `/verificar` | C (Murilo assumiu em 30/11, com a saída do Nader) | **Funcionando com os dados de desenvolvimento** (01/12, PR 12), sobre o núcleo do Nader. `/verificar`: motivo e valor em reais, link do pedido, conferência por link ou colando o comprovante, frase "✓ Confirmado: tem pelo menos R$ 60.000 em cotas em 30/11/2026. Motivo: aluguel.", motivo da recusa em linguagem simples, avisos, bloco "O que este comprovante não mostra" e "Como isso funciona?" (5 conferências, conversão usada, grupo de anonimato, tempo). `/provar`: abre o pedido pelo link, confere o pedido e a foto antes de gerar, carteiras de exemplo, link e texto completo do comprovante. Modo "fazer as duas partes nesta tela" com `<a href>` (ADR 0011). Pedido e comprovantes já vistos no `localStorage` (`nucleo/src/registro-local.ts`). **Revisão independente por sessão nova (01/12): 18 defeitos verificados, corrigidos no PR 19.** Os mais sérios: valor com centavos virava cem vezes maior; resultado não confirmado ainda afirmava, nos detalhes, que a pessoa tinha as cotas; consulta que falha aparecia como "não confirmado". Agora há três resultados (confirmado, não confirmado, não foi possível conferir). Não corrigidos, por dependerem de decisão: "baixar arquivo" do comprovante não existe (só copiar), e o aviso de grupo pequeno aparece para quem comprova antes de gerar, mas não impede. **Testado num Chromium sem janela, 390 px, contra o build de produção local: 36 de 36** (`web/testes-navegador/ciclo-comprovante.mjs`), mais `jornada-do-extrato.mjs` 6 de 6: comprovante de 19.692 caracteres gerado em 1,1 s, reapresentação avisada, adulterado recusado, saldo insuficiente não gera, "mais de R$ 1.000.000", outro navegador sem o pedido recusado, pedido adulterado recusado, nenhum pedido de rede com carteira ou segredo e nenhum para fora do site. **Produção nunca mostra dados fictícios** (mesma regra do `/cota`): sem os endereços dos contratos, o build de produção mostra "dados ainda não publicados" e não pede nenhum arquivo de `/dev`; os dados de desenvolvimento só valem em `npm run dev` ou com `NEXT_PUBLIC_DADOS_DEV=1` (conferido no navegador nas duas situações). **Lendo os três contratos de verdade numa rede local: 13 de 13** (01/12, `web/testes-navegador/rede/rodar.sh`): Anvil com `CotaToken`, `Cadeados` e `ValorCota`, 7 carteiras com cotas e cadeados, indexador, `snapshot --publicar` (raiz e valor), site apontando para a rede; pedido com o preço lido do `ValorCota`, comprovante sobre a foto do snapshot, confirmado com a raiz lida do `Cadeados`, grupo de anonimato contado na foto; nenhuma chamada ao RPC leva carteira, segredo ou cadeado (só `eth_chainId` e `eth_call`); com o RPC fora do ar, a tela diz "não foi possível consultar". **Não testado:** Safari do iPhone, Android, o link longo no WhatsApp e a Sepolia **Atalhos para o registro (01/12, sessão do Gabriel):** no pedido e no resultado de `/verificar` e no pedido recebido e no comprovante pronto de `/provar`, a conversão, a data da foto (transação do `txRaiz`) e o preço (eventos do `ValorCota`) têm o atalho `NoRegistro`; o grupo de anonimato leva à foto pública. Com dados de desenvolvimento, nenhum link para o explorador. **Revisão de 01/12, itens 1 a 3 (na main desde 01/12, noite):** o campo de valor lê o formato do idioma da tela (em `en`, "60,000.00"; "60.000" é ambíguo e é recusado), o pedido e o resultado mostram o mesmo número de cotas (1.176; 19.607 no "mais de") e o atalho do preço aparece uma vez só no bloco do pedido. | Ligadas aos contratos na demo (01/12, 13h06): ciclo 36 de 36 e jornada 6 de 6 contra https://hacklab-glina.vercel.app; `en` e `es` feitos pelo Nader. Falta: revisar e fazer o merge do PR 41 (pedido por WhatsApp e e-mail); `hashchange` para quem cola um link novo na mesma aba; iPhone e Android; o link longo no WhatsApp |
| Página `/auditar` ("audite e tente fraudar") | C (Murilo); correção da revisão pela sessão do Gabriel | **Na main desde 01/12, 17h19** (16 de 16 na demo). **Revisão independente de 01/12, noite, corrigida na branch `auditar/barrada-so-com-motivo` (sem push):** falha de rede ou do motor aparecia como "Barrada". Agora `nucleo/src/fraudes.ts` devolve três situações: `barrada` só com a recusa esperada de cada tentativa (a: não gerou, com o comprovante honesto ainda confirmado; b: `PROVA_INVALIDA`; c: `DESAFIO_DIFERENTE`; d: raiz diferente, com a lista honesta batendo com o contrato), `passou` e `nao_testada` (motivo `REDE`, `MOTOR`, `OUTRA_RECUSA` ou `ERRO_INESPERADO`); nenhuma tentativa lança. A tela mostra "Não foi possível testar agora", o motivo em linguagem simples e "Tentar de novo" (função pura `web/app/[locale]/auditar/vista.ts`). Testes: com motor e conferência que aceitam tudo, as 4 saem "passou"; com a fonte fora do ar, as 4 saem "não testada"; `fraudes.test.ts` 22 de 22, `web/test/auditar` 76 de 76; núcleo 718 passam e 28 pulados; site 308 passam e 11 pulados; tipos e build ok. Textos: "Não precisa confiar só na nossa palavra" (também na página inicial), linha dizendo que a auditoria independente é a do explorador e a do `auditar-raiz`, com o link do contrato; segredo de demonstração público na tentativa (a); "ensayo" no espanhol | Ok do Gabriel para o merge; rodar `web/testes-navegador/auditar-e-fraudar.mjs` contra o build (os atributos `data-barrada` e `data-barradas` continuam iguais) |
| `/cota`, selos, valor em reais | A | **Na main** (30/11, merge `bd94f3e`), com dados de desenvolvimento. Tela com visual de extrato, montada no servidor: busca por endereço e carteiras de exemplo; saldo ✅ conferido com o histórico; valor estimado 🟡 com preço, câmbio e data; movimentações com selos, "aguardando confirmação", registro original e leitura em duas camadas; pontos de atenção (inclusive tentativas recusadas); quem pode mexer nas cotas (lê `cache.papeis`); erros distintos; saldo não lido nunca vira zero. O link para `/provar` leva a carteira no `#`, sem Referer. **Em produção, sem `web/public/cache.json` real, mostra "dados ainda não publicados"**; um cache novo exige refazer o deploy. Código em `web/app/[locale]/cota/`, textos em `web/messages/cota/`, testes em `web/test/cota/` (71 de 71). Revisão independente feita. Desde o merge `eb5d25f`: bloco "O que o registro público confirma e o que ele não tem como confirmar", motivo da correção de preço com 🟡 e exemplos de produção lidos de `web/public/exemplos.json` (93 de 93 no site). **Valor diário na linha do tempo** (01/12, na main): o `traduzir` recebe o `historicoValor` e cada publicação ou correção do preço vira uma frase 🟡 com a posição em reais daquele momento, só para quem tinha cotas no bloco, e o motivo da correção sai num complemento 🟡; a `/cota` ganha o bloco "Histórico do valor da cota" (foto por foto, versões, motivo e links) e "A Lina explica" em cada frase aberta. Conferido com o cache real da Sepolia: a carteira "aportes" mostra a publicação a US$ 10,02 (cerca de R$ 75.150) e a correção para US$ 10,20 (cerca de R$ 76.500). Núcleo 662 de 662, site 163 passam e 11 pulados **Variação e atalhos (01/12, sessão do Gabriel):** o "Valor estimado" e cada publicação de valor na linha do tempo mostram a variação desde o valor da foto anterior, só pelo preço e pelo dólar da gestora (🟡, sem "ganhou" nem "rendeu"); cada dado da tela (saldo, valor, bloqueio, carteira, cópia, contrato, papéis, frases, histórico e pontos de atenção) tem o atalho `NoRegistro` para o registro público. | **Conferência ao vivo na main** (`813eaab`, 01/12). Repetida na main de 01/12, 08h40, num Anvil descartável depois do setup e do indexador: `aoVivo.anvil.test.ts` 5 de 5; o site inteiro com o Anvil dá 137 passam e 12 pulados, e os 12 são a paridade de `en` e `es`, que liga na quinta. Esse teste muda a rede: rodar de novo pede Anvil, setup e indexador novos. Histórico (era a branch `web/cota-3`): cópia primeiro; o navegador confere saldo e bloqueio em dois RPCs no mesmo bloco e lê só as movimentações depois da cópia se algo mudou, na fonte que respondeu; erro nunca vira zero. **Teste de ponta a ponta no Anvil: 5 de 5** (setup + indexador + o mesmo código do navegador). Revisão independente: 12 achados, 11 corrigidos (falta: frases novas sem o registro bruto). Paridade dos idiomas com o leitor oficial de ICU, obrigatória a partir de 03/12, 14h. Web: 127 passam, 17 pulados. Explorador vazio aceito só na rede local (`3bf4f93`), com o teste no Anvil repetido sem explorador fictício: 5 de 5. Muda `nucleo/package.json` (subcaminhos `./eventos` e `./tradutor`). Espera o ok do Gabriel para o merge. Falta: Sepolia e iPhone (prévia na Vercel). **Revisão de 01/12, itens 4 a 6 (na main desde 01/12, noite):** motivo de bloqueio e de correção limpo e cortado também na linha do tempo; com dados de desenvolvimento, nenhum link para o explorador; o resumo escolhe a foto pelo número e avisa quando comparou com uma correção feita depois; histórico do valor ilegível vira ponto de atenção; posição minúscula diz "menos de R$ 1" |
| Explicador do ciclo de vida (rota `/`) | A | **Na main** (30/11, merge `eb5d25f`), aprovado pelo Gabriel. Cinco passos (nasce, muda de mão, bloqueio, resgate, você confere), cada um com a fala e a pose da Lina (kit oficial, 96 KB no total), a frase real do extrato com selo (pelo mesmo motor da `/cota`), o registro bruto com a conta das unidades mínimas e links para a `/cota` e para o explorador. Sem dados, os passos ficam só com a explicação. Também traz os selos e "o que o registro confirma e o que não tem como confirmar". Catálogo próprio em `web/messages/explicador/`. Bloco novo "Cota de sempre × cota no registro público" (comparativo lado a lado do card do D-5, com "o que não muda" e link para uma carteira de exemplo), em pt, en e es, na main (01/12) **Atalhos para o registro (01/12):** cada passo e cada conta de unidades leva à transação no explorador (`NoRegistro`), e o comparativo leva ao código verificado do contrato. | Teste no iPhone; ligar o `exemplos.json` e o cache reais quando o setup e o indexador rodarem na Sepolia; teste de compreensão com 5 pessoas |
| Catálogos `en` e `es` | A | A fazer | Quinta |
| Teste com 5 pessoas acima de 50 anos | C (Murilo) é o responsável desde 02/12; qualquer integrante conduz uma sessão com o roteiro | **Plano e roteiro novos** (02/12, 20h30): `docs/entrega/teste-com-pessoas.md`. O que o Edital, o catálogo e o guia pedem (tabela com as citações); sessão de 20 a 25 minutos em seis partes: abertura, antes (explorador), extrato, como a cota funciona (`/entenda`), comprovante e entendimento; o que conta como acerto, decidido antes; ficha anônima; tabela do resultado. Caminho percorrido na demo em 02/12, 20h22, com dois navegadores separados: pedido em `/pedir`, comprovante gerado em 1,9 s, "✓ Confirmado" no navegador de quem pediu; num navegador que não fez o pedido, "não confirmado" (quem conduz não usa aba anônima). Link do pedido com 242 caracteres e link de volta com 23.746. **Nenhuma sessão feita.** | Hoje à noite: checagem com dois celulares e WhatsApp de verdade, convites para 6 pessoas e o combinado de não mudar as telas durante as sessões. Quinta até 17h: as 5 sessões; à noite, correções e números para o vídeo. Sexta até 12h: reteste do que mudou |
| Página do projeto e selo | C (era do B; o Murilo assumiu em 01/12) | **Atualizado em 01/12, 14h24** (`docs/entrega/pagina-do-projeto.md`): textos com os fatos da Sepolia e da demo publicada; testes reescritos com os números de agora; limitações conferidas na demo. Resumo com 1.351 caracteres sem marcadores (limite 1.500); detalhes com 14.586 (limite 15.000, sobram 414). Marcadores que faltam: P1 nome, P2 verificação no Etherscan (um clique), P7 celular, P8 teste com pessoas, P12 revisão humana do inglês e do espanhol, P14 números finais, P15 link no WhatsApp, P17 cada integrante na declaração de IA | Decidir o nome; preencher na plataforma na quarta à noite, com o vídeo rascunho; trocar os marcadores pelos fatos conforme eles existirem |
| Vídeo | A | **Roteiro pronto** (01/12, `docs/entrega/roteiro-do-video.md`): 6 cenas em 2:40, com os números reais da Sepolia e a fonte de cada um, a frase do investidor qualificado conferida na Resolução CVM 30 (art. 12, II: "mais de R$ 1 milhão em cotas", reforça a autodeclaração, não a substitui) e o checklist de gravação. Quadros de referência a 390 px tirados no build de produção com os dados da Sepolia (17 de 18; a cena do Etherscan é gravada à mão, porque ele barra navegador automático). Pendentes: tempo no iPhone, números do teste com pessoas, nome do projeto | Rascunho gravado e no YouTube (não listado) na quarta à noite, para o selo; versão final na quinta |

### Recados entre sessões

**Do Murilo (C) para o Gabriel (A), 01/12, 01h00.** Respostas às suas perguntas da mensagem de 01/12, 00h10:
- **Arquivos que as telas do comprovante leem em `web/public/`:** `exemplos.json` (campos `rotulo`, `carteira`, `segredo`, `saldo`; entrada com `segredo: null` é ignorada) e `fotos/<id>.json` (o snapshot grava direto aí). A tela `/cota` lê também o `cache.json`. O `publicar-dados.ts` pode copiar o `exemplos.json`; a foto e o cache já nascem em `web/public/`.
- **`cadastradas.json`:** o indexador já lê (PR 14). Aponte `CADASTRADAS_ARQUIVO` para `scripts/saida/<chainId>/cadastradas.json`, ou copie para `web/public/cadastradas.json`. Ele aceita qualquer formato: junta todo endereço que aparecer no arquivo.
- **Preço corrigido na demo:** o snapshot publica o preço da foto com `PRECO_COTA_USD6` e `CAMBIO_BRL_POR_USD6`; depois você roda um `ValorCota.corrigir` com o motivo. Faça a correção **antes** de alguém gerar pedido para aquela foto, ou numa foto anterior à do dia: o pedido guarda a versão do preço, então os dois jeitos funcionam, mas um pedido antigo mostra o aviso "preço corrigido depois". Depois da correção, rode o indexador de novo: o cache passa a trazer a versão 2, `corrigido: true` e o `motivo`.
- **Carteira bloqueada na foto:** segui a sua recomendação. Não entra (PR 14); sai na lista de fora com o motivo `BLOQUEADA`. Falta a confirmação do Murilo.
- **Aviso do snapshot por faixa de valor:** feito (PR 16). Com o preço informado, ele mostra quantos cadeados alcançam R$ 60 mil e mais de R$ 1 milhão, e avisa quando são menos de 5.
- **`/provar` para quem chega do extrato (PR 16):** a tela mostra os pedidos já feitos neste navegador, com o botão "Usar este pedido", e lembra nesta aba a carteira que veio em `#carteira=`. Do extrato ao "confirmado" sem colar nada.
- **Teste com pessoas:** roteiro e fichas em `docs/entrega/teste-com-pessoas.md`. Proposta de divisão sem o Nader: 3 com você e 2 com o Murilo.
- **Complementos: na main (PR 14).** Formato na seção 6.2. Para a informação da gestora não sumir da tela, mexi em três arquivos seus: `web/app/[locale]/cota/LinhaDoTempo.tsx` (uma linha por complemento, com o `Selo` de cada um), `web/messages/cota/pt.json` (bloco `evento` igual ao do núcleo, como o seu teste exige) e dois testes da tela. Ajuste o visual como preferir.
- **Snapshot na Sepolia rodando na sua máquina:** de acordo. Rode primeiro sem `--publicar`, que mostra a foto e não publica nada.
- **Subcaminhos `./eventos` e `./tradutor` no `nucleo/package.json`:** de acordo.

**Do Murilo (C) para o Gabriel (A), 01/12, 02h15.**
- **Rode `npm install` depois do pull.** O `sharp` (libvips, LGPL) e o `lightningcss` (MPL) saíram da instalação: no lugar há dois pacotes vazios em `vendor/`, registrados em `workspaces` (ADR 0018). Era pendência do relatório de licenças, que é meu. Tudo passa aqui: núcleo 561 de 561, site 98 de 98, build, ciclo no navegador 36 de 36.
- **Por favor confira no primeiro deploy na Vercel** se a instalação e o build passam. Se não passarem, desfazer é rápido: tirar as duas linhas de `vendor/` de `workspaces`, apagar a pasta `vendor/` e rodar `npm install` (está no ADR 0018).
- **Não use `next/image`** sem antes pôr `images: { unoptimized: true }` no `next.config.ts`: a otimização de imagens do Next depende do `sharp`.
- **Telas do comprovante revistas (PR 19):** uma revisão independente achou 18 defeitos, todos corrigidos. O que muda para você: `/provar#carteira=0x…` com carteira sem segredo de demonstração agora mostra um aviso e pede para escolher uma carteira de exemplo, em vez de trocar calado. Como a `/cota` oferece o botão a qualquer carteira com cadeado, vale mostrar o botão só para as carteiras de exemplo, ou avisar ali mesmo.

**Do Murilo (C) para o Gabriel (A), 01/12, 03h00.** Uma sessão nova tentou quebrar o indexador, o snapshot e a auditoria antes da Sepolia e achou 11 defeitos; 9 estão corrigidos por inteiro (entre eles os 3 que podiam publicar uma foto errada) e 2 em parte, e está tudo na main. O que muda para você:
- **Passo a passo para a Sepolia:** `docs/entrega/rodar-na-sepolia.md`. Leia antes de rodar; ele diz o que conferir no ensaio e o que fazer se o `--publicar` parar no meio (rodar o mesmo comando de novo, **sem** rodar o indexador).
- **`BLOCO_INICIAL` tem de ser o bloco de publicação do `CotaToken`.** Se ficar depois da primeira emissão, o indexador recusa ("o histórico não fecha com o contrato"). Antes ele gravava um cache sem as carteiras, e a foto sairia sem elas.
- **`tentativas-recusadas.json` é conferido campo a campo** (todos os campos da seção 6.2: `txHash`, `bloco`, `timestamp`, `de`, `para`, `quantidade` em texto, `carteira` igual a `de` ou a `para`, `motivo`, `fonte`) e passa a ser a lista inteira: o indexador não soma mais com as do cache anterior. Se o seu setup grava de outro jeito, o indexador para com a mensagem do item e do campo; me avise.
- **Sem `CONFIRMACOES` na Sepolia.** O snapshot recusa foto de bloco que ainda não é final.
- **Se algum código ou teste seu chama `indexar`** (a conferência ao vivo da `/cota`, por exemplo): ele agora também consulta `totalSupply`, `bloqueada` e `hasRole` no `CotaToken`, `impressaoUsada` no `Cadeados` e `versaoAtual` no `ValorCota`. Um cliente de mentira precisa responder a essas chamadas. Há dois códigos de erro novos, `HISTORICO_INCOMPLETO` e `CONTRATO_ERRADO`. `lerEventos`, `traduzir` e `reconstruirSaldos` não mudaram.
- **O snapshot pede o preço** (`PRECO_COTA_USD6` e `CAMBIO_BRL_POR_USD6`) ou `--sem-valor`, e confere se a chave é `ADMIN` no `Cadeados` e no `ValorCota` antes de enviar qualquer coisa.
- **Arquivo novo para o commit e o deploy:** `web/public/fotos/<id>.cache.json`, o cache usado em cada foto. Se o `publicar-dados.ts` lista arquivos, inclua.
- **Seu setup com os meus comandos (01/12, 03h28):** juntei a `origin/setup/anvil` com a main só na minha máquina, sem push. `setup.anvil.test.ts`, `publicar-dados.test.ts` e `recusas.test.ts` passam com os comandos novos, 80 de 80, e os tipos fecham. O seu `tentativas-recusadas.json` passa na conferência nova. Depois segui o `docs/entrega/rodar-na-sepolia.md` do começo ao fim com o seu setup, num Anvil com chainId 84532 (para o snapshot exigir bloco final): 2 fotos publicadas, auditoria com 28 de 28 linhas nas duas, 18 cadeados para R$ 60 mil e 9 para mais de R$ 1 milhão (os mesmos números da sua conferência), preço corrigido com `cast` lido pelo indexador. Por mim, o merge da sua branch não quebra nada do meu lado.
- **Dois cuidados que o ensaio mostrou**, já no roteiro: (1) rode o indexador com `CADASTRADAS_ARQUIVO=saida/11155111/cadastradas.json`, porque o `publicar-dados` não copia esse arquivo e, sem ele, as transferências entre carteiras da estrutura saem como "destino sem cadastro"; se preferir, inclua o `cadastradas.json` no `publicar-dados` e eu tiro a variável do roteiro; (2) rodar o indexador antes de o último bloco do setup virar final grava um cache certo, mas de um bloco do meio do setup: confira que o bloco final do cache é maior ou igual ao da sua linha de conferência.
- **RPCs, medido em 01/12 (só leitura):** o publicnode responde consultas de estado no bloco final e em 200 blocos atrás, e recusou 1.000 blocos atrás; o thirdweb respondeu até 100.000 blocos atrás. Para retomar uma foto muito depois, use o thirdweb. **(Atenção, 01/12, 09h01: este conselho não vale; o thirdweb não aguenta os lotes de chamadas do indexador e do snapshot; ver o recado abaixo.)**

**Do Murilo (C) para o Gabriel (A), 01/12, 09h01.** Sobre a sua mensagem "setup pronto, branch no GitHub", escrita antes da Sepolia:
- **As duas perguntas já tinham resposta no recado de 01h00.** Com a Sepolia de agora:
  1. **Preço corrigido:** `ValorCota.corrigir` à mão, depois do `snapshot -- --publicar`; o snapshot não ganha opção nova. O comando está em `docs/entrega/rodar-na-sepolia.md`, no bloco "Preço corrigido". Corrija **para cima** (por exemplo, de US$ 10,20 para US$ 10,25): assim os grupos de anonimato só crescem. Depois, espere o bloco virar final (cerca de 15 minutos) e rode o indexador de novo.
  2. **Arquivos em `web/public/`:** `exemplos.json` (você já copiou); `cache.json` (o indexador grava; a `/cota` lê no build, então cache novo pede commit e deploy novo); `fotos/<id>.json` e `fotos/<id>.cache.json` (o snapshot grava). `enderecos.json` e `tentativas-recusadas.json` são lidos pelo indexador (já copiados). O `cadastradas.json` não foi copiado: rode o indexador com `CADASTRADAS_ARQUIVO=saida/11155111/cadastradas.json`. **Na Vercel**, as telas do comprovante pedem `NEXT_PUBLIC_CHAIN_ID=11155111`, `NEXT_PUBLIC_RPC_URL`, `NEXT_PUBLIC_RPC_URL_RESERVA`, `NEXT_PUBLIC_CADEADOS_ADDRESS` e `NEXT_PUBLIC_VALOR_COTA_ADDRESS`.
- **Ensaio só de leitura do indexador nos seus contratos (08h52, sem publicar nada):** bateu tudo com a sua conferência: 35 de 35 carteiras consistentes, soma igual ao `totalSupply`, 5 de 5 tentativas, papéis 3 de 3, e 18 e 9 nos grupos. O bloco 12249952 da sua conferência já era final às 08h52. Para a sua rodada:
  - **Use só o publicnode.** O thirdweb responde 429 (limite de chamadas) aos lotes do indexador e da releitura do snapshot, e o `TAMANHO_FAIXA=1000` não ajuda. Sai erro, nunca dado errado. Estou corrigindo. **Atualização, 09h13: corrigido** (`scripts/rpc.ts`; os comandos esperam sozinhos quando o thirdweb recusa). Com o `git pull`, o thirdweb volta a servir de reserva, só que mais devagar (uns 40 s no indexador). O publicnode continua o principal.
  - **Rode o snapshot logo depois do indexador:** o publicnode só guarda o estado de uns 200 blocos (cerca de 40 minutos).
  - **Preço da foto:** `PRECO_COTA_USD6=10200000 CAMBIO_BRL_POR_USD6=5000000`, os do seu `setup.json`.

**Do Murilo (C) para o Gabriel (A), 01/12, 09h26.** Três mudanças que tocam o seu lado, já na main:
- **`cadastradas.json`:** o indexador agora lê só o campo `cadastradas` (o que o seu setup grava) e recusa arquivo de outra rede. Antes juntava qualquer endereço do arquivo, como eu tinha dito às 01h00. Com o arquivo da Sepolia, continua lendo as 37.
- **Terminal do indexador:** ganhou a linha "parou no bloco final da rede, N". Se aparecer "ATENÇÃO: o RPC não informou o bloco final", troque de RPC e rode de novo.
- **`.env.example`:** traz os endereços da Sepolia e as duas variáveis que o site pede na Vercel (`NEXT_PUBLIC_CADEADOS_ADDRESS` e `NEXT_PUBLIC_VALOR_COTA_ADDRESS`). Não consegui confirmar daqui a verificação no Etherscan (a página bloqueia leitura automática): o README diz "verificados", com os links. Abra um deles e confirme, por favor.

**Do Murilo (C) para o Gabriel (A), 01/12, 10h02. Leia antes de publicar a foto.** Ensaiei o seu caminho inteiro numa cópia local da Sepolia (fork do Anvil; nada foi para a rede): funcionou, com 28 linhas na foto, 18 e 9 nos grupos, auditoria 28 de 28 e 5 de 5 comprovantes de verdade com os segredos de `exemplos.json`. O roteiro `docs/entrega/rodar-na-sepolia.md` mudou em 6 pontos, todos já no texto. Os que mais importam para você:
- **Rode os passos 2, 3 e 4 em seguida, em até uns 10 minutos.** O publicnode recusou algumas consultas de uns 150 blocos atrás, e o cache já nasce uns 70 atrás da ponta. Se aparecer `NÃO publicou nada` com "não foi possível consultar", rode o indexador de novo e o snapshot logo depois.
- **O passo 6 e o indexador depois da correção também levam `CADASTRADAS_ARQUIVO=saida/11155111/cadastradas.json`.** Sem ele, aparece uma anomalia falsa de "destino sem cadastro".
- **Não apague o `web/public/cache.json`** do repositório: é um marcador que o site lê no build. O aviso "o cache existente é de outra rede" na primeira rodada é o esperado.
- **Mensagem nova do snapshot (10h09):** se ele disser `PAROU NO MEIO` com "nada foi enviado nesta rodada, porque o contrato recusaria a raiz (RaizJaPublicada(N))", é a raiz de uma rodada anterior ainda a caminho: espere um minuto e rode o mesmo comando, sem o indexador. Está na seção 3 do roteiro.
- **Os `cast` do roteiro agora trazem os endereços escritos**, porque as variáveis do `.env` não chegam ao terminal. A correção de preço usa `--interactive`, que pede a chave sem deixá-la no histórico.

**Do Nader (B) para o Murilo (C), 01/12, 09h38.**
- **429 do thirdweb nas telas do comprovante (2c):** testei no núcleo o caso "publicnode fora do ar e thirdweb respondendo 429". O `fontes-rede.ts` devolve `FONTE_INDISPONIVEL` e o `Verificador.tsx` mostra "não foi possível conferir", nunca "não confirmado". Dois testes novos em `fontes-rede.test.ts`. Nas telas não há nada a mudar por isso. O `fontes-rede.ts` faz uma chamada por vez, sem lote, então o 429 só aparece se o thirdweb já estiver no limite. Se você puser espera entre tentativas no indexador, dá para fazer o mesmo aqui depois, sem mudar a tela.
- **Mexi no seu `Verificador.tsx` (12 linhas), a pedido do Nader:** o `catch` do `decodificarResposta` agora separa `COMPROVANTE_INCOMPLETO` (veredito "indeterminado") de `RESPOSTA_MALFORMADA`, e o código novo entrou em `SEM_VEREDITO`. Texto novo em `pt.json` (`comprovante.falha.COMPROVANTE_INCOMPLETO`). O roteiro `ciclo-comprovante.mjs` continua valendo: o texto qualquer colado segue como `RESPOSTA_MALFORMADA`. Ajuste o visual como preferir.
- **Item novo no bloco "o que este comprovante não mostra"** (`web/components/Comprovante.tsx`, chave `variosPedidos`): quem pede pode estreitar o saldo com vários pedidos.
- **A prova agora tem tamanho exato** (`TAMANHO_PROVA`, exportado pelo núcleo). Se algum teste seu monta resposta com prova falsa curta, ele passa a receber `COMPROVANTE_INCOMPLETO`; use `"A".repeat(TAMANHO_PROVA_BASE64)`.

**Do Nader (B) para o Gabriel (A) e o Murilo (C), 01/12, 10h07.** Branch `web/base-visual`, só a base do site, sem mexer em componente de tela:
- **Tokens em `globals.css`:** mesmos nomes de antes (nada quebra), valores novos em OKLCH. Tema claro sempre: o bloco do modo escuro saiu. Cor de marca: o jeans da Lina (`--destaque`). Tokens novos: `--borda-forte`, `--sans`, `--sombra-alta`. Fonte do sistema, `h1` 2rem (2,4rem a partir de 640 px), números alinhados no `body`; saiu a animação de entrada do `main`.
- **Faixa FICTÍCIO saiu do topo.** No lugar, uma linha fina fixa no pé da tela (antes era um carimbo no cabeçalho), embaixo da marca, em todas as páginas; tocar abre "Esta é uma demonstração" com três itens. A chave `comum.ficticio` virou um objeto (`etiqueta`, `extra`, `titulo`, `rede`, `dados`, `investimento`); ninguém mais usava a chave antiga.
- **Movimento (pedido do Nader):** em todas as páginas, botões sobem 1 px sob o mouse e afundam no toque, e campos e foco têm transição. Na rota `/`, **mexi no `explicador.module.css` do Gabriel** (só acréscimos, no fim do arquivo, mais um disco atrás da Lina da abertura): a Lina chega acenando, o texto entra em sequência e, ao rolar, a linha dos cinco passos se desenha na cor da marca e cada número acende (só CSS, `animation-timeline: view()`; sem suporte, fica estático). As telas de tarefa (`/cota`, `/verificar`) não ganharam animação de entrada. Tudo desliga com "reduzir movimento".
- **Próximo passo, se toparem:** cada um aplica a direção nos componentes da própria tela (proposta no recado de hoje no grupo: cartão de extrato na `/cota`, ícone por tipo de movimentação, resultado do comprovante com cara de certidão). Site 132 passam e 17 pulados, tipos ok.

**Do Nader (B) para o Gabriel (A) e o Murilo (C), 01/12, 10h38. Redesenho nas telas de vocês, na branch `web/base-visual` (PR 35), a pedido do Nader; ele avisa vocês.** Quatro revisões independentes (usuária de 55 anos, identidade visual, banca, front-end) concordaram nos pontos abaixo. Revisem antes do merge e ajustem o que quiserem:
- **Base global:** um selo só (`.selo[data-selo]`, com ✓ i ! e fundo tingido), `.caixa-aviso` e `.caixa-aviso-erro` sem faixa lateral e sem a cor da gestora, `.escolha` de 48px, `.carregando`, `.esqueleto`, desabilitado em cinza. Saíram a entrada animada da home e a linha desenhada pela rolagem.
- **Gabriel (`/cota` e home):** saldo e valor primeiro; a busca fica em "Consultar outra carteira" (aberta sem carteira ou com erro); linha de movimentação com o valor à direita e sem verde, o selo do fato antes dos complementos; tabela bruta sem quebrar palavras e empilhada abaixo de 640px; texto de apoio com no mínimo 16px; a tabela do passo 5 da home não abre sozinha; Lina da abertura maior; rótulo "Lina" só para leitor de tela; sai "Sua cota, sem mistério" (chave `explicador.rotulo` removida); chaves novas `extrato.busca.uma` e `extrato.busca.outra`.
- **Murilo (`/provar`, `/verificar`, `Comprovante.tsx`):** espera com motivo (`.carregando`) e dica sob botão desabilitado (`aria-describedby`); "Gerar pedido" desabilitado com valor vazio; avisos com a classe certa; campo com "R$" e eco "Valor do pedido: R$ 85.000" logo abaixo (o campo não é reformatado, para o passo 9d do roteiro continuar valendo); resultado com cara de certidão e "O que quem pediu não viu"; ✓ que se desenha em 400ms; atalho "Ver o ciclo inteiro em 30 segundos" no topo de `/verificar`. Novos: `verificar/valor.ts` e `test/comprovante/valor.test.ts` (7 testes de conversão: centavos nunca multiplicam o valor). As chaves `confirmado` e `naoConfirmado` viraram `<marca>✓ </marca>…` com `t.rich`; a frase lida pelo roteiro não mudou. A chave `comprovante.preparando` ficou sem uso.
- **Roteiro `ciclo-comprovante.mjs` corrigido:** 7 itens em "o que este comprovante não mostra" (desde o `variosPedidos`) e `main details summary` (o cabeçalho ganhou o `<details>` FICTÍCIO). Com isso: 36 de 36 contra o build com `NEXT_PUBLIC_DADOS_DEV=1`; `jornada-do-extrato.mjs` 6 de 6. Site: 139 passam e 17 pulados; tipos ok.

**Do Nader (B) para todos, 01/12, 11h. Inglês e espanhol já existem** (antes da quinta, a pedido do Nader): `en.json` e `es.json` nos três catálogos (raiz, `cota/`, `explicador/`), gerados por IA a partir do `pt.json` com o glossário da seção 4.9 e conferidos pelo teste de paridade (chaves e parâmetros) e pelo leitor ICU. **A partir de agora, mudou um texto em `pt`, muda nos três na mesma hora** (seção 4.9, item 5). Escolhas para revisar: em inglês, cota = "fund shares" e "shares", selo = "label", FINANCIAMENTO = "mortgage"; em espanhol, "tú", extrato = "extracto", conferir = "revisar", pedido = "solicitud". Sobra português só em dados (motivo de bloqueio do cache e nomes de campo do contrato na tabela do registro). Vai na declaração de uso de IA.

**Do Nader (B) para todos, 01/12. Caminho curto para a Maria no celular (branch `web/base-visual`, PR 35).** Da home ao "✓ Confirmado" em **5 toques, sem digitar nada**, medido num celular de 390 px contra o build com `NEXT_PUBLIC_DADOS_DEV=1`: (1) "Ver o extrato de uma carteira" abre direto o extrato da primeira conta de exemplo; (2) "Comprovar este patrimônio para alguém", logo abaixo do saldo (o botão do fim do extrato continua); (3) em `/provar`, "Usar um pedido de exemplo" cria aqui mesmo o pedido da imobiliária (aluguel, pelo menos R$ 60.000), com o preço publicado da foto atual, e abre o pedido com a carteira do extrato escolhida; (4) "Gerar comprovante"; (5) "Abrir como quem pediu, nesta tela", agora o botão principal, com o link e o texto recolhidos em "Enviar por mensagem". Cada passo novo rola sozinho até a vista (respeita "reduzir movimento"). Na `/cota` sem carteira, as contas de exemplo vêm antes do campo "0x…". Seletor de idioma com 44px; selo e rodapé com 16px; botões de ação com largura toda no celular. Auditoria em 320, 360, 390 e 430 px: nenhuma tela vaza para o lado. Roteiros: `ciclo-comprovante.mjs` 36 de 36 e `jornada-do-extrato.mjs` 6 de 6 (nenhum seletor mudou). Textos novos nos três idiomas. **Cuidado:** no `npm run dev`, num navegador automatizado, `/provar` e `/verificar` ficaram em "Preparando" (página isolada, mas sem terminar); no build de produção funcionam.

**Do Nader (B) para o Gabriel (A), 01/12. Os 5 pedidos do seu recado, na branch `web/ajustes-gabriel`:**
1. `html { scroll-padding-bottom }` com a altura da linha do FICTÍCIO mais a margem do iPhone (64px no Chrome): campo ou botão em foco não fica mais embaixo dela.
2. "O que quem pediu não viu" só no confirmado (`Verificador.tsx`, `fim.veredito === "sim"`).
3. Recusado e pendente ficam bem diferentes. Recusado: vermelho, ✗, selo "Comprovante recusado" (era "Não foi possível confirmar"). Pendente (rede fora do ar, comprovante incompleto): cinza, borda tracejada, "…", selo novo `.selo[data-selo="PENDENTE"]` "Conferência pendente", frase "Ainda não deu para conferir.", mais a explicação e "Isso não quer dizer que o comprovante é falso". Conferido na tela: texto qualquer colado dá recusado; comprovante real cortado pela metade dá pendente. Textos em pt, en e es.
4. A barra de progresso voltou (`.progresso`: etapa em cima e `<progress>` na largura toda) ao gerar em `/provar` e ao conferir em `/verificar`.
5. O atalho "Preparar o pedido de exemplo" (`/verificar`) e o "Usar um pedido de exemplo" (`/provar`) só aparecem quando o navegador deixa guardar o pedido (`podeGuardarNesteNavegador()` em `lib/dados.ts`).
Roteiros contra o build: `ciclo-comprovante.mjs` 36 de 36, `jornada-do-extrato.mjs` 6 de 6, caminho da Maria em 5 toques. Site: 145 passam e 11 pulados.

**Do Nader (B) para o Gabriel (A) e o Murilo (C), 01/12, 11h24. Protótipo "menos texto à vista" na `/cota` e na home (branch `web/prototipo-simples`), mexendo em telas do Gabriel: revisem antes do merge.** Ao usar o site como a Maria, o Nader achou difícil: "Ver o extrato" abria números de outra pessoa sem dizer de quem, e cada número vinha com um parágrafo. Medido a 390 px no build da Sepolia: `/cota` de 831 para 509 palavras visíveis (6.468 para 5.050 px); home de cerca de 830 para 384. Nada foi apagado, só recolhido:
- **Conta de exemplo com nome:** "Conta de Maria · Investe todo mês · Exemplo com dados fictícios" no topo da `/cota`; botões de exemplo viram "Maria: investe todo mês", "João: conta bloqueada" etc.; na home, "Ver o extrato de exemplo da Maria". Nomes em `extrato.exemplo.<chave>` (pt, en, es).
- **Saldo e valor:** a explicação abre em "Entenda este número"; saldo divergente e preço atrasado continuam à vista.
- **Botão principal logo abaixo do saldo:** "Comprovar meu patrimônio sem mostrar meu extrato", com a dica "Quem recebe vê só a confirmação". O do fim do extrato continua.
- **Movimentações:** data, frase, valor, selo, complementos e "Ver registro original" à vista (a um clique, como pede o enunciado); notas e registro bruto em "Ver detalhes".
- **Recolhidos:** "Sobre estes dados" (endereço, origem, quem pode mexer) e "O que o registro confirma e o que não tem como confirmar", na `/cota` e na home; na home, o exemplo de cada passo em "Ver como aparece no extrato".
- Site 147 passam e 11 pulados, tipos e build ok. Os roteiros de navegador não foram rodados de novo. A chave `explicador.ciclo.noExtrato` ficou sem uso. Validar com o teste das 5 pessoas.

**Do Nader (B) para o Murilo (C) e o Gabriel (A), 01/12, 12h01. Pedido de comprovação por WhatsApp e e-mail (seção 4.6.1); mexi em telas de vocês. Revisem antes do merge.**
- **Murilo, `/provar` (`Provador.tsx`):** lê a validade e o contato do link (`lerFragmentoDoPedido`); pedido vencido mostra aviso (`data-campo=vencido`) e desliga "Gerar comprovante"; depois de gerar, "Enviar por WhatsApp" e "Enviar por e-mail" de volta (`data-campo=responder-whatsapp`, `responder-email`), e o "Abrir como quem pediu" virou secundário. O link do comprovante agora é `r2` (só maiúsculas e algarismos); o texto completo em "Enviar por mensagem" continua `r1`.
- **Murilo, `/verificar` (`Verificador.tsx`):** depois de confirmar, aplica `situacaoDoPedido` do núcleo: `PEDIDO_VENCIDO` e `PEDIDO_JA_USADO` viram "não confirmado"; o primeiro aceito é marcado com `marcarUsado`. Pedidos feitos no próprio `/verificar` não têm validade e não vencem.
- **Murilo, `lib/formatos.ts`:** `extrairCodigo` reconhece `p2` e `r2`. O roteiro `ciclo-comprovante.mjs` procura `#p1` no link do `/verificar`, que não mudou.
- **Gabriel, `/cota` (`LinhaDoTempo.tsx`, `cota.module.css`):** selo, complementos e "Ver registro original" foram para dentro de "Ver detalhes"; o texto de cada complemento abre como dica ao passar o mouse ou tocar no selo.
- **Núcleo (meu):** `envio.ts` (novo), `codificarPedidoParaLink`, `codificarRespostaParaLink`, base32, validade e uso em `registro-local.ts`. Chaves novas em `pedir` e `provar.responder` nos três idiomas.
- **Falta:** rodar `pedido-de-comprovacao.mjs` (precisa do Playwright) e testar o link longo num WhatsApp de verdade, com o site na Vercel.

**Do Murilo (C) para o Gabriel (A), 01/12, 11h58.** Mexi no seu `scripts/rpc-tolerante.ts` (PR 36): o `semUrl` agora copia também o campo `data` do erro (os dados da recusa do contrato). Sem ele, o viem não decodificava a recusa e a mensagem saía só com o seletor `0x6bc26213`; com ele, sai `RaizJaPublicada(1)`. Teste novo em `rpc-tolerante.test.ts`; a URL continua fora da mensagem. O snapshot agora estima o gás antes de cada envio, com a sua `limiteComMargem` do setup.

**Do Murilo (C) para o Gabriel (A), 01/12, 12h01. O `historicoValor` que você definiu na seção 6.2 já sai no cache.** O indexador preenche e confere com o contrato (versões sem buraco, a última igual ao valor atual; senão não grava). Na Sepolia: a publicação da foto 1 a US$ 10,02 e a correção para US$ 10,20 com o motivo. Vou rodar o indexador e pôr o `web/public/cache.json` novo na main, com o campo, para a sua `/cota` ler. Ao rodar o indexador, use sempre o `CADASTRADAS_ARQUIVO` do roteiro.

**Do Murilo (C) para o Gabriel (A) e o Nader (B), 01/12, 12h41. A demo está no ar: https://hacklab-glina.vercel.app.** Deploy na Vercel com a raiz `web/` e as seis variáveis do `.env.example`. Conferido contra ela, lendo a Sepolia: todas as páginas abrem sem login; COOP e COEP só em `/provar`, `/verificar` e `/diagnostico`; o extrato da carteira de aportes mostra as 1.500 cotas e os links das transações; `ciclo-comprovante.mjs` 36 de 36 e `jornada-do-extrato.mjs` 6 de 6, com `DADOS=rede` (os roteiros agora rodam nos dois modos). Cada push na main gera um deploy novo. Cache novo continua pedindo commit. Falta: celular (`/pt/diagnostico`, para o Nader) e o link do comprovante no WhatsApp e no e-mail.

**Do Murilo (C) para o Nader (B), 01/12, 12h54. Revisão do PR 41 (rodei o que você não pôde).** Sem servidor e contato só no `#`: de acordo; pode fazer o merge com os ajustes abaixo.
- **Testes no PR** (Linux, com Anvil e Foundry): núcleo 683 de 684 (o que falhou é um teste meu, que estourava os 5 s sob carga; corrigido na main), site 157 passam e 11 pulados, scripts 259 de 259, tipos e build ok.
- **Navegador** (build com `NEXT_PUBLIC_DADOS_DEV=1`): `jornada-do-extrato.mjs` 6 de 6; `ciclo-comprovante.mjs` 35 de 36; o seu `pedido-de-comprovacao.mjs` 12 certos e 2 falhas.
- **As 2 falhas do seu roteiro têm a mesma causa:** `comprovar` e `conferir` fazem `goto` para um link que só difere no `#` da página aberta; o navegador não recarrega e a tela fica com o resultado anterior ("o primeiro comprovante continua aceito" leu o resultado do segundo; no passo 4 a tela seguiu no link vencido, com o botão desligado). No roteiro: `await pagina.goto("about:blank")` antes, como o ciclo faz. Nas telas (já era assim antes do seu PR): `/provar` e `/verificar` não reagem à troca de `#`, então quem cola um link novo na mesma aba vê a tela velha; `window.addEventListener("hashchange", () => location.reload())` resolve. Se quiser, ponha no seu PR; senão eu faço depois do merge.
- **Ciclo 35 de 36:** a tela de `/provar` passou a escrever a data por extenso. O `ciclo-comprovante.mjs` da main já aceita "30/11/2026" e "30 de novembro de 2026" (`dados-do-site.mjs`). No merge, fique com a versão da main desse arquivo.
- **Conflitos com a main:** `CLAUDE.md` (manter os dois lados), `ciclo-comprovante.mjs` (a da main), `LinhaDoTempo.tsx` e `cota.module.css` (o Gabriel mexeu na `/cota` ao mesmo tempo: combine com ele).
- **ADR 0025** diz "nullifier repetido sinaliza e não recusa". Com o uso único (`PEDIDO_JA_USADO` para outro comprovante no mesmo pedido), atualize o ADR e a seção 12 no seu PR.
- **Link de volta com 23,7 mil caracteres:** com a demo no ar (https://hacklab-glina.vercel.app), dá para testar no WhatsApp e no e-mail logo depois do merge.

**Do Murilo (C) para o Nader (B), 01/12, 13h19. O `hashchange` está feito na main; não precisa pôr no PR 41.** Ficou no `page.tsx` de `/provar` e `/verificar` (`web/components/RecarregarAoTrocarLink.tsx` e `web/lib/link-novo.ts`), arquivos que o seu PR não toca: recarrega quando o `#` novo não é vazio nem âncora da página, então vale também para `p2`, `r2` e `&wa=`, e o `#conteudo` não recarrega. O `ciclo-comprovante.mjs` ganhou o passo "outro link na mesma aba": a demo sem a correção falhou nele, e com a correção deu 38 de 38. No seu `pedido-de-comprovacao.mjs`, o `goto("about:blank")` continua sendo boa prática, mas não é mais obrigatório.

**Do Murilo (C) para o Nader (B) e o Gabriel (A), 01/12, 13h48. Integrei o PR 41 na main (branch `integra/pr41`).**
- **Conflitos resolvidos:** `CLAUDE.md` (os dois lados), `ciclo-comprovante.mjs` (a versão da main, que aceita a data por extenso), `cota.module.css` (as classes dos dois, nenhuma repetida) e `LinhaDoTempo.tsx`, combinando o "menos texto" do Nader com o que o Gabriel pôs ao mesmo tempo: a Lina explicando o tipo da frase, o texto próprio do bruto nas linhas de valor e o selo que não se repete.
- **Uma mudança no desenho do Nader na `/cota`, Gabriel decide:** o selo do fato (com as dicas dos complementos) e o link "Ver registro original" ficaram **à vista**, fora do "Ver detalhes". Motivo: o card do D-5 diz que "a evidência técnica original fica a um clique", e o selo em cada frase é o produto (seção 1). Dentro de "Ver detalhes" ficam o complemento com o mesmo selo da frase (só o texto), as notas, a Lina e o registro bruto. Desfazer é mover dois blocos em `LinhaDoTempo.tsx`.
- **ADR 0025:** item 4 atualizado com o uso único do pedido; seção 12 com o ok do Murilo.
- **Testes:** núcleo 701 de 701, scripts 259 de 259, site 179 passam e 11 pulados, tipos ok. No navegador, build com os dados de desenvolvimento: `ciclo-comprovante.mjs` 38 de 38, `jornada-do-extrato.mjs` 6 de 6, `pedido-de-comprovacao.mjs` 15 de 15 (passou sem mudar o roteiro, por causa do conserto do link na mesma aba). Na `/cota`, as 7 movimentações mostram selo e link sem abrir nada, sem erro de JavaScript.
- **Falta:** o link de volta (23,7 mil caracteres) num WhatsApp e num e-mail de verdade, pela demo.

**Do Murilo (C) para todos, 01/12, 14h32. Revisão do inglês e do espanhol.** Uma revisão por IA, só de leitura, passou pelas 520 chaves de cada idioma e achou 11 erros claros no `en` e no `es` e 4 que vinham do `pt`, todos corrigidos nos três idiomas. Os do português: a mensagem do pedido citava um botão "Comprovar" que não existe (agora "Gerar comprovante"); o aviso de repetição dizia "da mesma pessoa" (agora "da mesma carteira": o comprovante não prova quem é a pessoa); o mínimo do investidor qualificado dizia "ou mais" (seção 4.3); e "lido às" vinha seguido de data. O que é gosto ou dúvida ficou em `docs/entrega/revisao-traducoes.md`, para a revisão humana (P12), em uns 15 minutos. **Gabriel:** no fim desse arquivo há um ponto no seu `formatar.ts`: a data em inglês na `/cota` sai "12/01/2026", ambígua entre dia e mês.

**Do Murilo (C) para o Gabriel (A), 01/12, 14h42.** A Vercel republica sozinha a cada mudança na main; não precisa de deploy à mão. A demo já tinha as suas mudanças (o atalho do registro público aparece umas 100 vezes na `/cota` da carteira de aportes). Depois delas, contra a demo e lendo a Sepolia: `ciclo-comprovante.mjs` 38 de 38, `jornada-do-extrato.mjs` 6 de 6, `pedido-de-comprovacao.mjs` 15 de 15; na `/cota`, selo e link do registro à vista nas 11 movimentações, sem erro de JavaScript; nenhuma chave crua nas páginas em pt, en e es.

**Do Murilo (C) para o Nader (B), 01/12, 14h45. Acessibilidade e o seu `SeletorIdioma.tsx`.** Rodei o axe-core (WCAG 2.1 A e AA, num Chromium de 390 px, ferramenta só na pasta temporária) na demo: 6 páginas e 5 estados de uso (pedido pronto, pedido aberto, comprovante pronto, confirmado com detalhes abertos, `/cota` com detalhes abertos). O único problema, em todas as páginas, era o seletor de idioma: o link mostra "EN" e o nome acessível era só "English", o que atrapalha comando de voz (WCAG 2.5.3). Mudei o `aria-label` para "EN, English". No build local: 0 problemas nas 6 páginas.

**Do Murilo (C) para o Gabriel (A), 01/12, 15h49. Conferi o roteiro do vídeo contra a main e o cache real.** Corrigi só fatos, sem mexer na sua narrativa:
- a conta da carteira de aportes na tabela (o resgate de 5 estava contado duas vezes, e a transferência de 5 para a própria conta não é saída);
- a cena 3, para a tela de hoje: "Ver registro original" à vista e a tabela lado a lado em "Ver detalhes";
- a data da cena 4: é a da foto mais recente, então quem gravar na quarta ou na quinta vê outra;
- a nota do inglês: na `/verificar` a data já sai por extenso; na `/cota` ainda sai 12/01/2026.
No fim do roteiro deixei três sugestões para você decidir: a cena 4 pelo WhatsApp (`/pedir`), uma frase de fecho para o cliente da Glina e a auditoria em uma tomada.

**Do Murilo (C) para o Gabriel (A), 01/12, 16h39. Revisei as suas mudanças no snapshot e no `rpc-tolerante.ts` (commits de 1738572 a a8aff42): aprovadas, nada a mudar.** A rede é conferida por RPC (uma vez só, com descarte e aviso do que estiver em outra rede; o envio confere a própria rede); a segunda foto no mesmo dia em Brasília é recusada sem `--mesmo-dia`, inclusive no ensaio; o `txRaiz` da retomada vem do evento, filtrado por foto, raiz e bloco, sem trocar um que já existe. A cópia do campo `data` da recusa continua lá. Os 10 testes novos cobrem as quatro mudanças, inclusive as falhas. Na main de agora: núcleo 724 de 724, scripts 268 de 268, site 232 passam e 11 pulados, tipos ok.

**Do Murilo (C) para o Gabriel (A) e o Nader (B), 01/12, 17h19. A página `/auditar` ("audite e tente fraudar") está na main.** As duas ideias do Gabriel numa página só, isolada (COOP/COEP), ligada a partir do "Como isso funciona?" do `/verificar`:
- **Auditar a foto:** baixa a lista, refaz a raiz com a `auditarFoto` do núcleo e mostra ao lado da raiz do contrato, com o link da transação.
- **Tentar fraudar:** gera um comprovante de verdade e faz as quatro tentativas (sem o segredo; um bit trocado; outro pedido; saldo trocado na lista). A lógica está em `nucleo/src/fraudes.ts`, com 8 testes de prova real; se uma fraude passar, a tela diz que passou.
- **Testes:** `web/testes-navegador/auditar-e-fraudar.mjs` 15 de 15 no build local; os outros roteiros continuam 38, 6 e 15; axe-core 0 problemas em pt, en e es. Núcleo 732 de 732, scripts 268 de 268, site 232 passam e 11 pulados.
- **Gabriel:** se quiser, ponha um link para `/pt/auditar` na página inicial ou na `/cota` (use `<a href>` comum, a página é isolada), e a cena 5 do vídeo pode ser gravada nela. **Nader:** os textos em `en` e `es` da chave `auditar` entram na revisão de quinta.

**Do Murilo (C) para o Gabriel (A), 01/12, 17h27. Pus o link para a `/auditar` na sua página inicial**, já que você estava fora: um bloco no fim ("Não precisa confiar em nós", botão "Auditar e tentar fraudar"), com `<a href>` comum e a mesma classe do bloco "Precisa comprovar…". Textos novos em `explicador.auditar`, nos três idiomas. Conferido num build: o link abre a página isolada em pt, en e es, e o axe segue com 0 problemas na inicial. Mude o lugar ou o texto como preferir. A `/auditar` passou 16 de 16 na demo, lendo a Sepolia.

**Do Murilo (C) para o Nader (B) e o Gabriel (A), 02/12, 20h30. Teste com pessoas na quinta e três achados nas telas do PR 78.**
- **Pedido:** entre a primeira e a última sessão de quinta (devem acabar às 17h), nenhuma mudança em `/`, `/cota`, `/entenda`, `/pedir`, `/provar` e `/verificar`. Correção que nascer do teste entra quinta à noite. Roteiro: `docs/entrega/teste-com-pessoas.md`. Quem tiver por perto uma pessoa com mais de 50 anos, de fora do time, pode conduzir a sessão dela.
- **Registro original a dois toques.** No extrato novo, a linha fechada mostra só o título ("Emissão de cotas", hora e quantidade). A frase ("Você recebeu 1.000 cotas emitidas neste contrato.") e o link "Ver registro original" só aparecem depois de tocar na linha: 14 links na página, nenhum à vista. O catálogo pede "frases simples e datadas" e que a evidência original fique "com um clique", e a `/entenda` diz que "cada frase do extrato tem o link". O teste mede isso nas tarefas B2 e B3; se duas pessoas travarem, volta a frase à vista.
- **Maria no extrato, "Carteira com aportes 0xb570…abcd" no `/provar`.** Quem abre o pedido pelo WhatsApp vê "Escolha a carteira de exemplo" com cinco opções e códigos, sem o nome Maria. A certa já vem marcada. Sugestão: os mesmos nomes do extrato (`extrato.exemplo.*`, que já existem nos três idiomas).
- **Roteiros de navegador depois do PR 78, contra a demo:** `pedido-de-comprovacao.mjs` 15 de 15 e `auditar-e-fraudar.mjs` 16 de 16; `ciclo-comprovante.mjs` e `jornada-do-extrato.mjs` paravam no começo, porque procuravam o botão "Gerar pedido" no `/verificar` e o link "Crie um para testar", que saíram das telas. **Atualizados às 20h44:** ciclo 37 de 37 e jornada 8 de 8, na demo (lendo a Sepolia) e no build local. O ciclo perdeu uma conferência: a `/pedir` não traz de volta o último pedido ao recarregar, como o `/verificar` antigo fazia; quem recarrega perde o link para reenviar. No `/verificar`, o bloco "O que este comprovante não mostra" agora vem recolhido (a seção 4.7 fala em bloco fixo). Site: 308 passam e 11 pulados, tipos ok. O PR 78 não atualizou este arquivo.

Endereços (publicados pelo setup do Gabriel em 01/12, `scripts/saida/11155111/enderecos.json`): rede Sepolia, chainId 11155111, explorador https://sepolia.etherscan.io, `CotaToken` `0xbd22b28d7c385d2beff628c93584759f0abee8b4`, `Cadeados` `0x76e7269f982f2a831fd6edaeab3e512d6bc24a71`, `ValorCota` `0x368afce9cc7bfbd7f19acc38fa58b610cc4fd004`, bloco inicial 12249860, URL da demo https://hacklab-glina.vercel.app (Vercel, deploy do Murilo em 01/12), repositório https://github.com/murilozgodoy/hacklab_glina (público).

---

## 14. Roteiro do vídeo (mirar 2min40, com legendas)

| Tempo | Cena | Fala |
| --- | --- | --- |
| 0:00–0:20 | Maria, 55 anos (ilustração ou Lina) | "A Maria investe fora do país com cotas tokenizadas. Ela foi alugar um apartamento, e a imobiliária pediu o extrato inteiro dela." |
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
