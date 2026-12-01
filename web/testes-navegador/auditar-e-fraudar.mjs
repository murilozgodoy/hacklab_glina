// Página /auditar num navegador de verdade (sem janela): audita a foto do dia e faz as quatro tentativas
// de fraude. Dono: C (Murilo). Mesmo jeito de rodar de ciclo-comprovante.mjs; com DADOS=rede, roda contra
// o site lendo os contratos, como a demo publicada (ver dados-do-site.mjs).
import { chromium } from "playwright";
import { dadosDoSite } from "./dados-do-site.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3111";
const dados = await dadosDoSite(BASE);
const resultados = [];
const ok = (nome, condicao, detalhe = "") => {
  resultados.push({ nome, ok: !!condicao });
  console.log(`${condicao ? "ok  " : "FALHOU"} ${nome}${detalhe ? ` | ${detalhe}` : ""}`);
};

const navegador = await chromium.launch();
const pagina = await (await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR" })).newPage();
const pedidos = [];
const erros = [];
pagina.on("request", (r) => pedidos.push(`${r.url()} ${r.postData() ?? ""}`));
pagina.on("pageerror", (e) => erros.push(String(e)));

// 1. Auditoria da foto do dia
await pagina.goto(`${BASE}/pt/auditar`);
await pagina.locator("[data-acao=auditar]").waitFor({ timeout: 60000 });
ok("página isolada (o motor pode usar várias threads)", await pagina.evaluate(() => crossOriginIsolated === true));
await pagina.locator("[data-acao=auditar]").click();
const auditoria = pagina.locator("[data-campo=auditoria]");
await auditoria.waitFor({ timeout: 60000 });
const calculada = (await pagina.locator("[data-campo=raiz-calculada]").innerText()).trim();
const publicada = (await pagina.locator("[data-campo=raiz-publicada]").innerText()).trim();
ok("a raiz refeita no aparelho é a gravada no contrato", (await auditoria.getAttribute("data-igual")) === "sim" && /^0x[0-9a-f]{64}$/.test(calculada) && calculada === publicada, calculada);
ok("mostra quantas linhas a foto tem", Number(await auditoria.getAttribute("data-linhas")) > 0, `${await auditoria.getAttribute("data-linhas")} linhas`);
if (dados.modo === "rede") {
  ok("leva ao registro público e ao arquivo da foto", (await auditoria.locator("[data-no-registro]").count()) === 1 && /\/fotos\/\d+\.json$/.test(await auditoria.locator("[data-link=arquivo]").getAttribute("href")));
}
await pagina.screenshot({ path: `${process.env.SAIDA ?? "."}/auditar-1-foto.png`, fullPage: true });

// 2. O comprovante de verdade (o controle) e as quatro tentativas
await pagina.locator("[data-acao=preparar]").click();
await pagina.locator("[data-campo=honesto]").waitFor({ timeout: 180000 });
ok("o comprovante de verdade é confirmado antes das tentativas", /pelo menos R\$ 60\.000/.test(await pagina.locator("[data-campo=honesto]").innerText()));
await pagina.locator("[data-acao=tentar-todas]").click();
await pagina.waitForFunction(() => document.querySelectorAll("[data-tentativa] [data-campo=resultado]").length === 4 && !document.querySelector("[data-acao=tentar-todas]")?.disabled, null, { timeout: 180000 });
const esperado = { SEM_O_SEGREDO: "NAO_GEROU", UMA_LETRA_TROCADA: "PROVA", OUTRO_PEDIDO: "DESAFIO", SALDO_TROCADO_NA_FOTO: "RAIZ" };
for (const [tentativa, onde] of Object.entries(esperado)) {
  const r = pagina.locator(`[data-tentativa=${tentativa}] [data-campo=resultado]`);
  ok(`${tentativa}: barrada em ${onde}`, (await r.getAttribute("data-barrada")) === "sim" && (await r.getAttribute("data-onde")) === onde, (await r.innerText()).split("\n")[0].slice(0, 90));
}
const placar = pagina.locator("[data-campo=placar]");
ok("placar: 4 de 4 barradas", (await placar.getAttribute("data-barradas")) === "4" && (await placar.getAttribute("data-feitas")) === "4", await placar.innerText());
const adulterada = (await pagina.locator("[data-tentativa=SALDO_TROCADO_NA_FOTO] dd").first().innerText()).trim();
ok("a raiz da lista adulterada é outra", /^0x[0-9a-f]{64}$/.test(adulterada) && adulterada !== publicada, adulterada);
await pagina.screenshot({ path: `${process.env.SAIDA ?? "."}/auditar-2-tentativas.png`, fullPage: true });

// 3. Depois das tentativas, o motor continua bom: gerar de novo o comprovante de verdade funciona
await pagina.locator("[data-acao=preparar]").click();
await pagina.waitForFunction(() => document.querySelectorAll("[data-tentativa] [data-campo=resultado]").length === 0, null, { timeout: 30000 });
await pagina.locator("[data-campo=honesto]").waitFor({ timeout: 180000 });
await pagina.locator("[data-tentativa=SEM_O_SEGREDO] [data-acao=tentar]").click();
await pagina.locator("[data-tentativa=SEM_O_SEGREDO] [data-campo=resultado][data-barrada=sim]").waitFor({ timeout: 120000 });
ok("uma tentativa sozinha, depois de gerar de novo: barrada", true);

// 4. Privacidade: nenhum pedido de rede leva carteira ou segredo, e nada sai do site além dos RPCs
const sensiveis = dados.exemplos.flatMap((e) => [e.carteira.toLowerCase(), e.segredo.toLowerCase()]);
const vazou = pedidos.filter((u) => sensiveis.some((x) => u.toLowerCase().includes(x.slice(2))));
const fora = pedidos.filter((u) => !u.startsWith(BASE) && !u.startsWith("about:") && !u.startsWith("blob:") && !u.startsWith("data:") && !dados.origensDeFora.some((o) => u.startsWith(`${o}/`)));
ok("nenhum pedido de rede leva carteira ou segredo", vazou.length === 0, `${pedidos.length} pedidos de rede`);
ok("nenhum pedido de rede sai do site, fora os RPCs", fora.length === 0, fora.slice(0, 2).join(" "));
ok("sem erro de JavaScript na página", erros.length === 0, erros.slice(0, 2).join(" | "));

// 5. Fonte fora do ar: a página diz que não deu, e nunca diz "iguais"
await pagina.route(dados.eFonte, (rota) => rota.abort());
await pagina.goto("about:blank");
await pagina.goto(`${BASE}/pt/auditar`);
await pagina.locator("[data-campo=erro-ao-carregar], [data-acao=auditar]").first().waitFor({ timeout: 120000 });
if (await pagina.locator("[data-acao=auditar]").count()) {
  await pagina.locator("[data-acao=auditar]").click();
  await pagina.locator("[data-campo=auditoria-erro], [data-campo=auditoria]").first().waitFor({ timeout: 120000 });
}
ok("fonte fora do ar: nenhuma auditoria 'igual' na tela", (await pagina.locator("[data-campo=auditoria]").count()) === 0);

await navegador.close();
const falhas = resultados.filter((r) => !r.ok).length;
console.log(`\n${resultados.length - falhas} de ${resultados.length} conferências passaram`);
process.exit(falhas === 0 ? 0 : 1);
