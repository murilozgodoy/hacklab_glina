# ADR 0024: Parâmetros de criptografia (CRS) servidos pelo próprio site

- **Situação:** Aceita. O Nader decidiu pelo time em 30/11, inclusive a questão da licença
- **Data:** 30/11/2026
- **Quem:** Nader (B)
- **No CLAUDE.md:** seções 5.2 (Site), 8 (item 9), 11 e 12

## Contexto
Para gerar e conferir um comprovante, o `bb.js` precisa de parâmetros públicos de criptografia, o CRS. No navegador, o `bb.js` 6.0.0 baixa cerca de 20 MB de `crs.aztec-cdn.foundation` (e ignora a opção `crsPath`). Se essa CDN cair entre 05 e 07/12, o comprovante para, e a indisponibilidade de terceiros é prejuízo nosso (Edital, item 19.4).

Medido em 30/11: o circuito (3.790 portas) precisa de exatamente 8.192 pontos; com 8.191 a prova falha.

## Decisão
- O site serve os parâmetros em `web/public/crs/`: `bn254_g1.dat` (8.192 pontos sem compressão, 524.288 bytes) e `bn254_g2.dat` (128 bytes). Total: 524.416 bytes.
- `web/lib/motor.ts` carrega esses arquivos ao criar o motor. Se eles faltarem ou forem pequenos para o circuito, o motor cai no padrão do `bb.js` (a CDN da Aztec), avisa no console, e a página de diagnóstico mostra "baixados de outro domínio".
- A página `/pt/diagnostico` (ferramenta do time, fora do menu) mostra de onde os parâmetros vieram, e serve para medir no celular.

## Conferido em 30/11 (Chrome, notebook, produção local)
- Gerar e verificar não fazem nenhuma requisição a outro domínio.
- Gerar: 69 a 77 ms com 8 threads e 120 a 136 ms com uma. Verificar: 19 a 28 ms. Comprovante: 14.656 bytes.
- Os arquivos são byte a byte iguais aos que o `bb` nativo gera em `~/.bb-crs/`.
- sha256: `bn254_g1.dat` `d5701a8cefb13111ea71576314c1d5687c6f63efac8ef0f8055316f20d6fbaa0`; `bn254_g2.dat` `01797bfc4de5a96f0e516a9ea4537d18786dc30cb991aca4274c95822b69c32f`.

## Consequências
- **Depois de recompilar o circuito**, abrir `/pt/diagnostico` e conferir "servidos pelo site". Se o circuito passar de 8.192 portas, trocar o arquivo por um com 16.384 pontos.
- **Remendo a remover:** hoje o `motor.ts` substitui `Barretenberg.prototype.initSRSChonk` enquanto cria o motor. O certo é o `criarMotor` do núcleo aceitar a etapa de preparo do CRS por parâmetro.
- A primeira carga do motor transfere cerca de 5,7 MB (WASM do `bb.js`, do `noir_js` e o CRS). Em 4G isso pesa: a tela de `/provar` começa a carregar o motor assim que abre.
- **Não medido:** Safari do iPhone, Android, Firefox e a Vercel.

## Licença dos arquivos: manter no repositório e declarar
Não há licença escrita para os `.dat`. São parâmetros públicos de uma cerimônia (a Aztec descreve o CRS da Ignition como um bem criptográfico público), e são os mesmos bytes que o `bb.js` (MIT) baixa sozinho em qualquer navegador.

**Decisão (Nader, pelo time, 30/11):** manter os dois arquivos em `web/public/crs/` e declarar no README e nos detalhes do projeto como componente de terceiros, com origem, tamanho e sha256, dizendo que não há licença escrita. Motivos:
- não é código: são números públicos, que não trazem licença de reciprocidade (o que o Edital proíbe nos itens 9.5 e 13.5);
- a alternativa é depender de uma CDN de terceiros durante a avaliação, e o Edital põe esse risco na nossa conta (item 19.4);
- declarar tudo é o que protege o time (item 18.1, informação incompleta).

**Se a organização ou a Glina questionar:** apagar `web/public/crs/`. O motor cai sozinho na CDN da Aztec e a demo continua funcionando, com a requisição externa de volta.
