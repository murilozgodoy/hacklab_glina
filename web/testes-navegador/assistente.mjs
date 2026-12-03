// Página /assistente ("Pergunte ao seu assistente") num navegador de verdade (sem janela), a 390 px.
// Mesmo jeito de rodar dos vizinhos (ver preparar-navegador.sh e ciclo-comprovante.mjs).
//   DADOS=dev (padrão): build com NEXT_PUBLIC_DADOS_DEV=1; os dados são fictícios e não há link para o explorador.
//   DADOS=rede: o site com a cópia real da rede de teste, como a demo publicada; confere os links do explorador.
// Confere: os oito botões respondem com blocos, selo e link; o trecho da pergunta fica em destaque;
// a resposta da Maria é curta (saldo e valor à vista, o resto recolhido por bloco, abrindo no toque);
// cada fato mostra a marca do selo, e a legenda diz o texto de cada uma; "Ver como texto" mostra o
// texto cru; falha de rede vira aviso com "Tentar de novo"; a página não é isolada, não vaza para o
// lado, não chama outro site e não tem erro no console.
import { chromium } from "playwright";

const BASE = process.env.BASE ?? "http://127.0.0.1:3111";
const SAIDA = process.env.SAIDA ?? ".";
const REDE = (process.env.DADOS ?? "dev") === "rede";
const PERGUNTAS = ["saldo", "pagamento", "bloqueio", "registro", "papeis", "valor", "comprovante", "privacidade"];

let falhas = 0;
const ok = (nome, condicao, detalhe = "") => {
  if (!condicao) falhas++;
  console.log(`${condicao ? "ok  " : "FALHOU"} ${nome}${detalhe ? ` | ${detalhe}` : ""}`);
};

const navegador = await chromium.launch();
// "Reduzir movimento": a tela rola de uma vez até a resposta, e o roteiro não depende do tempo da rolagem suave.
const pagina = await (await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", reducedMotion: "reduce" })).newPage();
const erros = [];
const pedidos = [];
pagina.on("pageerror", (e) => erros.push(`erro: ${e}`));
pagina.on("console", (m) => m.type() === "error" && erros.push(`console: ${m.text()}`));
pagina.on("request", (r) => pedidos.push({ url: r.url(), metodo: r.method() }));

const semVazar = () => pagina.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
/** Toca numa pergunta e espera a resposta dela (ou o aviso de falha). */
async function perguntar(id) {
  await pagina.locator(`[data-pergunta=${id}]`).click();
  await pagina.locator("[data-campo=regiao]:not([data-fase=carregando])").waitFor({ timeout: 30000 });
  return pagina.locator("[data-campo=resposta]");
}

// 1. A página abre, sem isolamento e sem resposta antes do primeiro toque
const resposta0 = await pagina.goto(`${BASE}/pt/assistente`);
ok("a página abre", resposta0.status() === 200 && (await pagina.locator("h1").innerText()) === "Pergunte ao seu assistente");
const cabecalhos = resposta0.headers();
ok("sem COOP/COEP (página comum)", !cabecalhos["cross-origin-opener-policy"] && !cabecalhos["cross-origin-embedder-policy"] && (await pagina.evaluate(() => crossOriginIsolated === false)));
ok("oito perguntas prontas, nenhuma resposta ainda", (await pagina.locator("[data-pergunta]").count()) === 8 && (await pagina.locator("[data-campo=resposta]").count()) === 0);
const alturas = await pagina.locator("[data-pergunta]").evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height));
ok("cada botão tem 44 px ou mais de altura", alturas.every((h) => h >= 44), alturas.map((h) => Math.round(h)).join(", "));
ok("nada vaza para o lado (antes de tocar)", await semVazar());
ok("o nome técnico fica recolhido em “Como isso funciona?”", !(await pagina.locator("[data-campo=como-funciona]").evaluate((d) => d.open)) && !(await pagina.locator("main").innerText()).includes("MCP"));
await pagina.screenshot({ path: `${SAIDA}/assistente-0-abertura.png`, fullPage: true });

// 2. Cada botão traz uma resposta em blocos
for (const id of PERGUNTAS) {
  const r = await perguntar(id);
  const blocos = await r.locator("[data-bloco]").count();
  ok(`${id}: resposta em blocos`, (await r.count()) === 1 && blocos > 0 && (await r.getAttribute("data-erro")) === "nao", `${blocos} blocos`);
  ok(`${id}: o botão fica marcado e nada vaza para o lado`, (await pagina.locator(`[data-pergunta=${id}]`).getAttribute("aria-pressed")) === "true" && (await semVazar()));
}

// 3. A resposta da Maria: selo, link para o registro, rótulo e texto cru
const maria = await perguntar("saldo");
ok("rótulo “Isto é o que o assistente recebe”", (await maria.locator("[data-campo=recebe]").innerText()) === "Isto é o que o assistente recebe");
// O selo de cada fato é a marca da /cota (✓, i, !), com o texto para leitor de tela; a legenda mostra o texto.
ok("cada fato com a marca do selo, com o texto da /cota", (await maria.locator(".selo.selo-discreto[data-selo=COMPROVADO][title='Comprovado pela blockchain']").count()) > 0);
ok("a legenda mostra o texto dos selos", /Comprovado pela blockchain/.test(await maria.locator("[data-campo=legenda]").innerText()) && /Informado pela gestora/.test(await maria.locator("[data-campo=legenda]").innerText()));
// Curta como a /cota: saldo e valor à vista; o resto, um bloco por linha, fechado até o toque.
ok("saldo e valor à vista, com o texto do selo", /Comprovado pela blockchain/.test(await maria.locator("[data-bloco=saldo]").innerText()) && (await maria.locator("[data-bloco=valor]").isVisible()));
ok("o resto recolhido por bloco", (await maria.locator("details[data-bloco=movimentacoes]:not([open])").count()) === 1 && !(await maria.locator("[data-bloco=movimentacoes] li").first().isVisible()));
const altura = await maria.evaluate((r) => r.getBoundingClientRect().height);
ok("a resposta cabe em menos de duas telas", altura < 2 * 844, `${Math.round(altura)} px`);
await maria.locator("[data-bloco=movimentacoes] > summary").click();
await maria.locator("[data-bloco=movimentacoes] details > summary").first().click();
const linhaAberta = await maria.locator("[data-bloco=movimentacoes] details[open]").first().innerText();
ok("a linha da movimentação abre com o selo por extenso e o registro original", /Comprovado pela blockchain/.test(linhaAberta) && (!REDE || /Ver registro original/.test(linhaAberta)));
const hrefs = await maria.locator("a[target]").evaluateAll((as) => as.map((a) => ({ href: a.href, alvo: a.target, rel: a.rel })));
ok("os links abrem em outra aba", hrefs.length > 0 && hrefs.every((a) => a.alvo === "_blank" && a.rel.includes("noopener")), `${hrefs.length} links`);
if (REDE) ok("pelo menos um link para o registro da rede de teste", hrefs.some((a) => a.href.startsWith("https://sepolia.etherscan.io/")));
await pagina.locator("[data-campo=como-texto] summary").click();
const cru = await pagina.locator("[data-campo=como-texto] pre").innerText();
ok("“Ver como texto” mostra o texto cru", cru.includes("Selo: Comprovado pela blockchain") && cru.includes("## "), `${cru.length} caracteres`);
ok("nada vaza para o lado (com o texto cru aberto)", await semVazar());
await pagina.screenshot({ path: `${SAIDA}/assistente-390.png`, fullPage: true });

// 4. “A Maria pagou por essas cotas?”: a tela rola até o trecho dos limites e o destaca
const pagou = await perguntar("pagamento");
const destaque = pagou.locator("[data-bloco=limites][data-destaque=sim]");
await pagina.waitForTimeout(300);
ok("o trecho “o que o registro confirma” fica em destaque e na vista", (await destaque.count()) === 1 && (await destaque.evaluate((b) => {
  const r = b.getBoundingClientRect();
  return r.top >= 0 && r.top < window.innerHeight;
})));
ok("só um trecho em destaque", (await pagou.locator("[data-destaque=sim]").count()) === 1);
await pagina.screenshot({ path: `${SAIDA}/assistente-2-destaque.png` });
await pagou.locator("[data-link=outra-pergunta]").click();
await pagina.waitForTimeout(400);
ok("“Fazer outra pergunta” volta para as perguntas", await pagina.locator("#titulo-experimente").evaluate((h) => {
  const r = h.getBoundingClientRect();
  return r.top >= 0 && r.top < window.innerHeight;
}));

// 5. Falha de rede: aviso que não confunde com conta vazia, e “Tentar de novo” funciona
await pagina.route("**/api/mcp**", (rota) => rota.abort());
await perguntar("papeis");
const falha = pagina.locator("[data-campo=falha]");
ok("falha de rede vira aviso, sem resposta vazia", (await falha.count()) === 1 && (await pagina.locator("[data-campo=resposta]").count()) === 0 && /Isso não quer dizer que a conta está vazia/.test(await falha.innerText()));
await pagina.unroute("**/api/mcp**");
await falha.locator("[data-acao=tentar-de-novo]").click();
await pagina.locator("[data-campo=resposta]").waitFor({ timeout: 30000 });
ok("“Tentar de novo” traz a resposta", (await pagina.locator("[data-campo=resposta] [data-bloco=papeis]").count()) === 1);

// 6. Como ligar: o endereço para colar, e a lista das ferramentas dentro de “Como isso funciona?”
const origem = new URL(BASE).origin;
ok("endereço para colar no assistente (pt)", (await pagina.locator("[data-campo=endereco]").innerText()).trim() === `${origem}/api/mcp?cartao=1`);
await pagina.locator("[data-campo=como-funciona] summary").click();
const ferramentas = await pagina.locator("[data-campo=como-funciona] dt").count();
ok("“Como isso funciona?” lista as ferramentas e diz o nome do padrão", ferramentas >= 5 && (await pagina.locator("[data-campo=como-funciona]").innerText()).includes("MCP"), `${ferramentas} ferramentas`);
ok("nada vaza para o lado (tudo aberto)", await semVazar());

// 7. Inglês e espanhol: o endereço leva o idioma e a resposta vem traduzida
for (const [idioma, titulo, selo] of [["en", "Ask your assistant", "Proven on the blockchain"], ["es", "Pregúntale a tu asistente", "Comprobado en la blockchain"]]) {
  await pagina.goto(`${BASE}/${idioma}/assistente`);
  ok(`${idioma}: título`, (await pagina.locator("h1").innerText()) === titulo);
  ok(`${idioma}: endereço com o idioma`, (await pagina.locator("[data-campo=endereco]").innerText()).trim() === `${origem}/api/mcp?idioma=${idioma}&cartao=1`);
  const r = await perguntar("saldo");
  ok(`${idioma}: resposta com o selo no idioma`, (await r.locator(`.selo.selo-discreto[data-selo=COMPROVADO][title='${selo}']`).count()) > 0 && (await r.locator("[data-campo=legenda]").innerText()).includes(selo));
  ok(`${idioma}: nada vaza para o lado`, await semVazar());
}

// 8. A página inicial leva até aqui, por <a href> comum
await pagina.goto(`${BASE}/pt`);
ok("a página inicial tem o link", (await pagina.locator("a[data-link=assistente]").getAttribute("href")) === "/pt/assistente");

// 9. Rede e console
const aoConector = pedidos.filter((p) => new URL(p.url).pathname === "/api/mcp");
ok("as consultas vão só para o conector do próprio site, por POST", aoConector.length >= 12 && aoConector.every((p) => p.metodo === "POST" && new URL(p.url).origin === origem), `${aoConector.length} chamadas`);
const deFora = pedidos.filter((p) => new URL(p.url).origin !== origem && !p.url.startsWith("data:"));
ok("nenhum pedido para outro site", deFora.length === 0, deFora.map((p) => p.url).slice(0, 3).join(" "));
// A chamada abortada de propósito no passo 5 aparece no console como falha de rede: essa é esperada.
const inesperados = erros.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e));
ok("nenhum erro no console", inesperados.length === 0, inesperados.slice(0, 3).join(" | "));

await navegador.close();
console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
