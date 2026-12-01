# Revisão do inglês e do espanhol: o que falta decidir

**Para quem é.** Para a pessoa do time que fizer a revisão humana dos catálogos `en` e `es` (pendência P12 da página do projeto). Leva uns 15 minutos.

**O que já foi feito (01/12, Murilo).** Uma revisão por IA, só de leitura, passou pelas 520 chaves de cada idioma (`web/messages/`, `cota/` e `explicador/`). Resultado geral:
- nenhum texto ficou em português;
- os três selos estão como na seção 4.1;
- o glossário da seção 4.9 foi seguido;
- não há promessa de retorno.

Os erros claros foram corrigidos: 11 no inglês e no espanhol, e 4 que vinham do português.
- **Nos três idiomas:**
  - a mensagem do pedido mandava tocar em "Comprovar", um botão que não existe; agora cita "Gerar comprovante";
  - o aviso de repetição dizia "da mesma pessoa", e o comprovante não prova quem é a pessoa; agora diz "da mesma carteira";
  - o mínimo do investidor qualificado dizia "ou mais", que a seção 4.3 proíbe;
  - "lido às" vinha seguido de data e hora.
- **No inglês:** "For rent" virava "para alugar"; R$ 60.000 e R$ 1.000.000 estavam no formato brasileiro; havia frases truncadas.
- **No espanhol:** um "usted" no lugar de "tú"; dois erros de gênero e de modo verbal; frases truncadas.

Tudo o que está abaixo é gosto ou dúvida. Para cada item: mude no catálogo do idioma, ou deixe como está e risque o item.

## Inglês (`en`)

1. **"Reported by the manager" (selo) e "fund manager" (resto do site).** O selo segue a seção 4.1 ao pé da letra. Se mudar para "fund manager", mude também a 4.1.
2. **"Reason reported by…" e "Reason given by…" misturados.** Escolher um só. Aparecem em `cota/en`: `evento.complemento.motivoDoBloqueio`, `extrato.bloqueada.comMotivo`, `extrato.valor.corrigidoComMotivo`, `evento.complemento.motivoDaCorrecao` e `extrato.historico.motivo`.
3. **"Movements" e "transactions" misturados** para movimentação. Em inglês de extrato, "transactions" é o natural. Aparecem em `extrato.linha.titulo`, `extrato.semEventos.titulo` e `comum.ficticio.rede`.
4. **"Points of attention"** é decalque do português. Sugestão: "Things to check". Aparece em `extrato.atencao.titulo`, `extrato.busca.exemplo.atencao`, `extrato.linha.verAtencao` e `provar.exemplo.atencao`.
5. **"fund shares" e só "shares".** "share" também é ação e o verbo "compartilhar". Sugestão: "fund shares" pelo menos nos títulos e na primeira menção de cada tela.
6. **"mortgage" para financiamento** (`comprovante.motivo.FINANCIAMENTO`). "mortgage" é só o imobiliário. Se a ideia for qualquer financiamento, use "financing".
7. **A frase do resultado, que a banca lê:** hoje é "Confirmed: has {comparacao} {valor} in fund shares on {data}." Sugestão: "Confirmed: holds {comparacao} {valor} in fund shares as of {data}." (`verificar.confirmado`).
8. ~~**"wallet" em `pedir.mensagem.texto`**~~ (resolvido pelo Gabriel em 01/12: "connect any app or account"; confira `pedir.seguro.carteira`). No resto do site, carteira é "account". Aqui é aviso contra golpe, e golpista fala em "connect your wallet". Talvez valha manter.
9. **"snapshot" fora do "How does this work?"** (`verificar.registro.foto` e `verificar.registro.arquivo`). Sugestão: "The public record of {data} in the contract (no. {foto})".
10. **Menores:**
    - `verificar.valorIlegivel` e `comprovante.falha.VALOR_DO_PEDIDO_INVALIDO`: o campo só aceita o formato brasileiro. Sugestão: "like 60000 (Brazilian format: 60.000,00)".
    - "Paste here the link…" vira "Paste the link … here".
    - "Account with a freeze" vira "Frozen account".
    - "See original record" vira "See the original record".
    - `evento.emissao.recebida`: "issued by this contract" vira "under this contract".
    - `extrato.papeis.COMPLIANCE.nome`: só "Compliance".

## Espanhol (`es`)

1. **"comprobar" no sentido de provar para alguém** (prioridade alta). Em boa parte da América Latina e na Espanha, "comprobar" é conferir por conta própria. Para provar a terceiros, o normal é "acreditar" ou "demostrar" ("acreditar patrimonio" é o termo de aluguel). O substantivo "comprobante" está certo.
   - O pior caso é `cota/es` › `extrato.comprovar.atalho`: "Comprobar este patrimonio a alguien". Sugestão: "Demostrar este patrimonio a alguien".
   - Outros: `provar.titulo`, `provar.explicacao`, `extrato.comprovar.botao` e `explicador.comprovar.titulo`. Sugestão: "Acreditar mi patrimonio sin mostrar mi extracto".
   - Não mexer onde "comprobar" é mesmo conferir: `comum.noRegistro.rotulo` e `verificar.registro.titulo`.
2. **`explicador.titulo`: "¿Qué es mi cuota, al final?"** "al final" é "no fim", e o "afinal" do português é "na verdade". Sugestão: "¿Qué es mi cuota, en realidad?".
3. **"revisar" para conferir** (título "Revisar un comprobante"). "verificar" é mais natural, e a rota já se chama `/verificar`.
4. **`extrato.papeis.titulo`: "Quién puede mover las cuotas".** "mexer" é mais amplo (emitir, bloquear). Sugestão: "Quién puede intervenir en las cuotas".
5. **Menores:**
    - "red de prueba" vira "red de pruebas".
    - `verificar.comoFunciona.frase`: "cuál candado" vira "qué candado".
    - `explicador.selos.NAO_CONFIRMADO`: "quedó faltando" vira "Algo no coincide o falta información".
    - `explicador.ciclo.passo.muda.texto`: "de quién, para quién" vira "de quién a quién".
    - `cota/es` › `extrato.intro`: "de tus cuotas" vira "de las cuotas" (a conta é de exemplo).

## Fora dos catálogos

- **Datas em inglês na `/cota`** saem como "12/01/2026, 02:05 PM" (`dataHoraEmBrasilia`, em `web/app/[locale]/cota/formatar.ts`, do Gabriel). É a ambiguidade dia/mês que o `formatarData` de `web/lib/formatos.ts` evita com o mês por extenso. Aparece em `origem.copia` e `semEventos.texto`.

Quando terminar: tire o marcador `[PENDENTE P12]` da declaração de IA em `docs/entrega/pagina-do-projeto.md` e escreva na seção 13 do `CLAUDE.md` quem revisou.
