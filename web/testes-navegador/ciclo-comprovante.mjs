// Clica no ciclo do comprovante num navegador de verdade (sem janela), contra o site rodando.
// Dono: C (Murilo). Não faz parte do build nem do npm test: o Playwright não é dependência do
// projeto. Para rodar:
//   cd web && NEXT_PUBLIC_DADOS_DEV=1 npm run build && npx next start -p 3111    (num terminal)
//   (sem NEXT_PUBLIC_DADOS_DEV=1, o build de produção não mostra dados fictícios e o ciclo não roda)
//   cd web/testes-navegador
//   npm install --no-save playwright && npx playwright install chromium-headless-shell
//   node ciclo-comprovante.mjs                                (BASE=http://... para outro endereço)
// Usa os dados de desenvolvimento de web/public/dev. Grava capturas de tela em SAIDA (padrão: aqui).
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3111";
const PASTA = process.env.SAIDA ?? ".";
const exemplos = JSON.parse(readFileSync(new URL("../public/dev/exemplos.json", import.meta.url), "utf8")).exemplos;
const resultados = [];
const ok = (nome, condicao, detalhe = "") => {
  resultados.push({ nome, ok: !!condicao });
  console.log(`${condicao ? "ok  " : "FALHOU"} ${nome}${detalhe ? ` | ${detalhe}` : ""}`);
};

const navegador = await chromium.launch();
const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR" });
const pagina = await contexto.newPage();
const pedidos = [];
const errosDaPagina = [];
pagina.on("request", (r) => pedidos.push(r.url()));
pagina.on("pageerror", (e) => errosDaPagina.push(String(e)));
pagina.on("console", (m) => m.type() === "error" && errosDaPagina.push(m.text()));

async function fazerPedido(motivo, reais) {
  await pagina.goto(`${BASE}/pt/verificar`);
  await pagina.locator("button", { hasText: "Gerar pedido" }).waitFor({ state: "visible" });
  await pagina.waitForFunction(() => !document.querySelector("button.botao-primario")?.disabled);
  if (motivo) await pagina.locator(`input[name=motivo][value=${motivo}]`).check();
  if (reais) await pagina.locator("#valor").fill(reais);
  await pagina.locator("button", { hasText: "Gerar pedido" }).click();
  await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
  return pagina.locator("#link-do-pedido").inputValue();
}
async function gerar(rotulo) {
  await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
  await pagina.locator(`input[name=exemplo][value=${rotulo}]`).check();
  await pagina.locator("button", { hasText: "Gerar comprovante" }).click();
  await pagina.locator("[data-campo=comprovante], [data-campo=situacao], [data-campo=falha]").first().waitFor({ timeout: 180000 });
}

// 1. Ciclo feliz: aluguel, R$ 60 mil, carteira A
const link = await fazerPedido("ALUGUEL", "60000");
ok("página isolada (várias threads possíveis)", await pagina.evaluate(() => crossOriginIsolated === true));
ok("link do pedido aponta para /pt/provar com o código depois do #", /\/pt\/provar#p1\./.test(link), `${link.length} caracteres`);
await pagina.screenshot({ path: `${PASTA}/1-pedido.png`, fullPage: true });
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/provar/);
await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
const pediram = await pagina.locator("[data-campo=pedido] p").first().innerText();
ok("a tela de quem comprova mostra o que foi pedido", /pelo menos R\$ 60\.000 em cotas em 30\/11\/2026\. Motivo: aluguel/.test(pediram), pediram);
await gerar("passa-60-mil");
ok("comprovante gerado no navegador", await pagina.locator("[data-campo=comprovante]").count() === 1);
const comprovante = await pagina.locator("#texto-do-comprovante").inputValue();
const tempo = await pagina.locator("[data-campo=comprovante] p").last().innerText();
ok("o comprovante tem o formato r1 e o tamanho esperado", /^r1\./.test(comprovante) && comprovante.length > 15000, `${comprovante.length} caracteres; ${tempo}`);
await pagina.screenshot({ path: `${PASTA}/2-comprovante.png`, fullPage: true });
const textoProvar = await pagina.locator("main").innerText();

await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/verificar/);
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
const frase = await pagina.locator("[data-campo=resultado] p").first().innerText();
ok("quem pediu vê CONFIRMADO", (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "sim", frase);
ok("a frase é a da seção 4.7", frase === "✓ Confirmado: tem pelo menos R$ 60.000 em cotas em 30/11/2026. Motivo: aluguel.", frase);
ok("o bloco 'o que este comprovante não mostra' aparece com 6 itens", (await pagina.locator("#nao-mostra + ul li").count()) === 6);
const textoVerificar = await pagina.locator("main").innerText(); // detalhes fechados: só a tela principal
const proibidas = /zero-knowledge|\bzk\b|merkle|\bprova\b|hash|nullifier|circuito|token|wallet/i;
ok("tela principal de /verificar sem palavra técnica", !proibidas.test(textoVerificar), (textoVerificar.match(proibidas) ?? [""])[0]);
ok("tela principal de /provar sem palavra técnica", !proibidas.test(textoProvar), (textoProvar.match(proibidas) ?? [""])[0]);
await pagina.screenshot({ path: `${PASTA}/3-confirmado.png`, fullPage: true });
await pagina.locator("details summary").click();
const itens = await pagina.locator("[data-item]").evaluateAll((l) => l.map((e) => `${e.dataset.item}:${e.dataset.ok}`));
ok("as 5 conferências passaram", itens.length === 5 && itens.every((i) => i.endsWith(":sim")), itens.join(" "));
const grupo = await pagina.locator("[data-campo=grupo]").getAttribute("data-tamanho");
ok("mostra o tamanho do grupo de anonimato", Number(grupo) >= 5, `${grupo} cadeados`);
const conversao = await pagina.locator("details p").nth(1).innerText();
ok("mostra a conversão usada", /R\$ 60\.000 = 1\.176,470589 cotas, pelo preço de US\$ 10,20 e câmbio de R\$ 5,00/.test(conversao), conversao);
await pagina.screenshot({ path: `${PASTA}/4-como-funciona.png`, fullPage: true });

// 2. Abrir o mesmo link de novo: avisa a repetição, sem recusar
const linkDoComprovante = pagina.url();
await pagina.goto("about:blank");
await pagina.goto(linkDoComprovante);
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
ok("reapresentado: continua confirmado e avisa que já foi visto",
  (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "sim" && (await pagina.locator("[data-aviso=NULLIFIER_REPETIDO]").count()) === 1);

// 3. Comprovante com um caractere trocado, colado na tela
const meio = Math.floor(comprovante.length / 2);
const adulterado = comprovante.slice(0, meio) + (comprovante[meio] === "A" ? "B" : "A") + comprovante.slice(meio + 1);
await pagina.goto(`${BASE}/pt/verificar`);
await pagina.waitForFunction(() => !document.querySelector("#colado")?.disabled);
await pagina.locator("#colado").fill(adulterado);
await pagina.locator("button", { hasText: "Conferir" }).click();
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
const codigoAdulterado = await pagina.locator("[data-campo=resultado] [data-codigo], [data-campo=resultado][data-codigo]").first().getAttribute("data-codigo");
ok("comprovante adulterado: NÃO confirmado", (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "nao", codigoAdulterado);

// 4. Comprovante colado inteiro (caminho de reserva do link longo): confirmado
await pagina.locator("#colado").fill(comprovante);
await pagina.locator("button", { hasText: "Conferir" }).click();
await pagina.waitForFunction(() => document.querySelector("[data-campo=resultado]")?.getAttribute("data-confirmado") === "sim", null, { timeout: 180000 });
ok("comprovante colado (sem link): confirmado", true);

// 5. Texto qualquer colado
await pagina.locator("#colado").fill("isto não é um comprovante");
await pagina.locator("button", { hasText: "Conferir" }).click();
await pagina.locator("[data-campo=resultado][data-codigo=RESPOSTA_MALFORMADA]").waitFor({ timeout: 60000 });
ok("texto qualquer: não confirmado, comprovante ilegível", true);

// 6. Saldo insuficiente: carteira B (R$ 7.650) para R$ 60 mil
await fazerPedido("ALUGUEL", "60000");
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/provar/);
await gerar("nao-passa");
ok("saldo abaixo do pedido: nada é gerado", (await pagina.locator("[data-campo=situacao]").getAttribute("data-codigo")) === "SALDO_INSUFICIENTE" && (await pagina.locator("[data-campo=comprovante]").count()) === 0);
await pagina.screenshot({ path: `${PASTA}/5-saldo-insuficiente.png`, fullPage: true });

// 7. Investidor qualificado: "mais de R$ 1 milhão", carteira C
await fazerPedido("INVESTIDOR_QUALIFICADO", "1000000");
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/provar/);
await gerar("passa-1-milhao");
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/verificar/);
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
const fraseIQ = await pagina.locator("[data-campo=resultado] p").first().innerText();
ok("investidor qualificado: 'mais de R$ 1.000.000'", fraseIQ === "✓ Confirmado: tem mais de R$ 1.000.000 em cotas em 30/11/2026. Motivo: investidor qualificado.", fraseIQ);

// 8. Comprovante de um pedido apresentado a quem não fez esse pedido (outro navegador)
const outro = await (await navegador.newContext()).newPage();
await outro.goto(pagina.url());
await outro.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
ok("em outro navegador, sem o pedido: não confirmado", (await outro.locator("[data-campo=resultado]").getAttribute("data-codigo")) === "SEM_PEDIDO");

// 9. Pedido adulterado no link (valor trocado): /provar recusa antes de gerar
const partes = link.split("#")[1].split(".");
partes[2] = String(BigInt(partes[2]) / 10n); // mostra um valor dez vezes menor com o mesmo mínimo
await pagina.goto("about:blank");
await pagina.goto(`${BASE}/pt/provar#${partes.join(".")}`);
await pagina.locator("[data-campo=falha]").waitFor({ timeout: 60000 });
ok("pedido adulterado: a tela de quem comprova recusa", ["PEDIDO_ADULTERADO", "MINIMO_DO_PEDIDO_DIFERENTE", "PEDIDO_MALFORMADO"].includes(await pagina.locator("[data-campo=falha]").getAttribute("data-codigo")), await pagina.locator("[data-campo=falha]").getAttribute("data-codigo"));

// 10. Privacidade: nenhum pedido de rede leva carteira, segredo ou impressão, e nada sai do site
const sensiveis = exemplos.flatMap((e) => [e.carteira.toLowerCase(), e.segredo.toLowerCase()]);
const vazou = pedidos.filter((u) => sensiveis.some((s) => u.toLowerCase().includes(s.slice(2))));
const foraDoSite = pedidos.filter((u) => !u.startsWith(BASE) && !u.startsWith("about:") && !u.startsWith("blob:") && !u.startsWith("data:"));
ok("nenhum pedido de rede leva carteira ou segredo", vazou.length === 0, `${pedidos.length} pedidos de rede no total`);
ok("nenhum pedido de rede sai do próprio site", foraDoSite.length === 0, foraDoSite.slice(0, 2).join(" "));
ok("sem erro de JavaScript na página", errosDaPagina.length === 0, errosDaPagina.slice(0, 2).join(" | "));

await navegador.close();
const falhas = resultados.filter((r) => !r.ok).length;
console.log(`\n${resultados.length - falhas} de ${resultados.length} conferências passaram`);
process.exit(falhas === 0 ? 0 : 1);
