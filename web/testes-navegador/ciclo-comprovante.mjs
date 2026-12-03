// Clica no ciclo do comprovante num navegador de verdade (sem janela), contra o site rodando.
// Dono: C (Murilo). Não faz parte do build nem do npm test: o Playwright não é dependência do
// projeto. Para rodar:
//   cd web && NEXT_PUBLIC_DADOS_DEV=1 npm run build && npx next start -p 3111    (num terminal)
//   (sem NEXT_PUBLIC_DADOS_DEV=1, o build de produção não mostra dados fictícios e o ciclo não roda)
//   ./preparar-navegador.sh <pasta fora do repositório>      (monta o navegador e imprime como rodar)
//   node ciclo-comprovante.mjs                                (BASE=http://... para outro endereço)
// Usa os dados de desenvolvimento de web/public/dev. Com DADOS=rede, roda contra o site lendo os
// contratos, como a demo publicada (ver dados-do-site.mjs). Grava capturas de tela em SAIDA (padrão: aqui).
import { chromium } from "playwright";
import { dadosDoSite } from "./dados-do-site.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3111";
const PASTA = process.env.SAIDA ?? ".";
const dados = await dadosDoSite(BASE);
const exemplos = dados.exemplos;
const DATA_RE = dados.dataRe;
console.log(`dados: ${dados.modo}; foto de ${dados.data}; carteiras ${["passa-60-mil", "nao-passa", "passa-1-milhao"].map(dados.rotulo).join(", ")}`);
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
// O endereço e o corpo de cada pedido de rede (o corpo das chamadas ao RPC também não pode levar carteira).
pagina.on("request", (r) => pedidos.push(`${r.url()} ${r.postData() ?? ""}`));
pagina.on("pageerror", (e) => errosDaPagina.push(String(e)));
pagina.on("console", (m) => m.type() === "error" && errosDaPagina.push(m.text()));

// Desde 02/12 (PR 78) o pedido nasce em /pedir; /verificar só confere.
const pronta = () => pagina.waitForFunction(() => { const b = document.querySelector("button.botao-primario"); return b && !b.disabled; }, null, { timeout: 90000 });
async function abrirPedir() {
  await pagina.goto("about:blank");
  await pagina.goto(`${BASE}/pt/pedir`);
  await pagina.locator("button", { hasText: "Criar pedido" }).waitFor({ state: "visible" });
  await pronta();
}
async function fazerPedido(motivo, reais) {
  await abrirPedir();
  if (motivo) await pagina.locator(`input[name=motivo][value=${motivo}]`).check();
  if (reais) await pagina.locator("#valor").fill(reais);
  await pagina.locator("button", { hasText: "Criar pedido" }).click();
  await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
  return pagina.locator("[data-campo=duas-partes]").evaluate((a) => a.href);
}
// Com o resultado na tela, o campo de colar sai: cada colagem começa numa /verificar limpa.
async function colar(texto) {
  await pagina.goto("about:blank");
  await pagina.goto(`${BASE}/pt/verificar`);
  await pagina.waitForFunction(() => { const c = document.querySelector("#colado"); return c && !c.disabled; }, null, { timeout: 90000 });
  await pagina.locator("#colado").fill(texto);
  await pronta();
  await pagina.locator("button", { hasText: "Conferir" }).click();
}
const detalhes = () => pagina.locator("[data-campo=resultado] details > summary").first();
async function gerar(rotulo) {
  await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
  await pagina.locator(`input[name=exemplo][value=${rotulo}]`).waitFor({ timeout: 60000 });
  await pagina.locator(`input[name=exemplo][value=${rotulo}]`).check();
  await pagina.locator("button", { hasText: "Gerar comprovante" }).click();
  await pagina.locator("[data-campo=comprovante], [data-campo=situacao], [data-campo=falha]").first().waitFor({ timeout: 180000 });
}

// 1. Ciclo feliz: aluguel, R$ 60 mil, carteira A
const link = await fazerPedido("ALUGUEL", "60000");
ok("página isolada (várias threads possíveis)", await pagina.evaluate(() => crossOriginIsolated === true));
ok("link do pedido aponta para /pt/provar com o código depois do #, só com algarismos e pontos, e a validade", /\/pt\/provar#p2\.[0-9.]+&ate=\d+$/.test(link), `${link.length} caracteres`);
await pagina.screenshot({ path: `${PASTA}/1-pedido.png`, fullPage: true });
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/provar/);
await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
const pediram = await pagina.locator("[data-campo=pedido] p").first().innerText();
ok("a tela de quem comprova mostra o que foi pedido", new RegExp(`pelo menos R\\$ 60\\.000 em cotas em ${DATA_RE}\\. Motivo: aluguel`).test(pediram), pediram);
await gerar(dados.rotulo("passa-60-mil"));
ok("comprovante gerado no navegador", await pagina.locator("[data-campo=comprovante]").count() === 1);
const comprovante = await pagina.locator("#texto-do-comprovante").evaluate((e) => e.value); // fica recolhido em "Enviar por mensagem"
const tempo = await pagina.locator("[data-campo=comprovante] p").last().innerText();
ok("o comprovante tem o formato r1 e o tamanho esperado", /^r1\./.test(comprovante) && comprovante.length > 15000, `${comprovante.length} caracteres; ${tempo}`);
await pagina.screenshot({ path: `${PASTA}/2-comprovante.png`, fullPage: true });
const textoProvar = await pagina.locator("main").innerText();

await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/verificar/);
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
const frase = await pagina.locator("[data-campo=resultado] p").first().innerText();
ok("quem pediu vê CONFIRMADO", (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "sim", frase);
ok("a frase é a da seção 4.7", new RegExp(`^✓ Confirmado: tem pelo menos R\\$ 60\\.000 em cotas em ${DATA_RE}\\. Motivo: aluguel\\.$`).test(frase), frase);
ok("o bloco 'o que este comprovante não mostra' está na tela, com 7 itens", (await pagina.locator("#nao-mostra").isVisible()) && (await pagina.locator("#nao-mostra + ul li").count()) === 7);
const textoVerificar = await pagina.locator("main").innerText(); // detalhes fechados: só a tela principal
const proibidas = /zero-knowledge|\bzk\b|merkle|\bprova\b|hash|nullifier|circuito|token|wallet/i;
ok("tela principal de /verificar sem palavra técnica", !proibidas.test(textoVerificar), (textoVerificar.match(proibidas) ?? [""])[0]);
ok("tela principal de /provar sem palavra técnica", !proibidas.test(textoProvar), (textoProvar.match(proibidas) ?? [""])[0]);
await pagina.screenshot({ path: `${PASTA}/3-confirmado.png`, fullPage: true });
await detalhes().click();
const itens = await pagina.locator("[data-item]").evaluateAll((l) => l.map((e) => `${e.dataset.item}:${e.dataset.ok}`));
ok("as 5 conferências passaram", itens.length === 5 && itens.every((i) => i.endsWith(":sim")), itens.join(" "));
const grupo = await pagina.locator("[data-campo=grupo]").getAttribute("data-tamanho");
ok("mostra o tamanho do grupo de anonimato", Number(grupo) >= 5, `${grupo} cadeados`);
const conversao = await pagina.locator("[data-campo=conversao]").innerText();
// A conta é refeita aqui com o preço e o câmbio que a tela mostra (seção 4.5: inteiros, arredondando para
// cima). Assim o roteiro vale para a foto de qualquer dia, e não só para a de 01/12 (US$ 10,20 e R$ 5,00).
const partes6 = (inteiro, fracao = "") => BigInt(inteiro.replace(/\./g, "")) * 1_000_000n + BigInt(fracao.padEnd(6, "0") || "0");
const lida = conversao.match(/R\$ 60\.000 = ([\d.]+)(?:,(\d{1,6}))? cotas, pelo preço de US\$ ([\d.]+),(\d{2,6}) e câmbio de R\$ ([\d.]+),(\d{2,6})/);
const divisor = lida ? partes6(lida[3], lida[4]) * partes6(lida[5], lida[6]) : 0n;
const minimoRefeito = lida ? (60_000_000_000n * 10n ** 12n + divisor - 1n) / divisor : -1n;
ok("mostra a conversão usada, e a conta fecha com o preço e o câmbio da tela", !!lida && partes6(lida[1], lida[2]) === minimoRefeito, conversao.split("\n")[0]);
await pagina.screenshot({ path: `${PASTA}/4-como-funciona.png`, fullPage: true });

// 2. O mesmo link aberto de novo
const linkDoComprovante = pagina.url();
// 2a. Na mesma aba (recarregar): continua confirmado e NÃO acusa repetição, porque não é reapresentação
await pagina.reload();
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
ok("recarregar a página: continua confirmado, sem aviso de repetição",
  (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "sim" && (await pagina.locator("[data-aviso=NULLIFIER_REPETIDO]").count()) === 0);
// 2b. Trocar o idioma na tela do confirmado (o vídeo faz isso): mesmo resultado
await pagina.locator("a", { hasText: /^EN$/ }).first().click();
await pagina.waitForURL(/\/en\/verificar/);
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
ok("trocar o idioma: continua confirmado, sem aviso de repetição",
  (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "sim" && (await pagina.locator("[data-aviso=NULLIFIER_REPETIDO]").count()) === 0);
// 2c. Em outra aba do mesmo navegador (reapresentação de verdade): confirmado, com o aviso
const outraAba = await contexto.newPage();
await outraAba.goto(linkDoComprovante);
await outraAba.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
ok("reapresentado em outra aba: continua confirmado e avisa que o pedido já tinha sido respondido",
  (await outraAba.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "sim" && (await outraAba.locator("[data-aviso=NULLIFIER_REPETIDO]").count()) === 1);
await outraAba.close();

// 3. Comprovante com um caractere trocado, colado na tela
const meio = Math.floor(comprovante.length / 2);
const adulterado = comprovante.slice(0, meio) + (comprovante[meio] === "A" ? "B" : "A") + comprovante.slice(meio + 1);
await colar(adulterado);
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
const codigoAdulterado = await pagina.locator("[data-campo=resultado] [data-codigo], [data-campo=resultado][data-codigo]").first().getAttribute("data-codigo");
ok("comprovante adulterado: NÃO confirmado", (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "nao", codigoAdulterado);

// 3b. Não confirmado não pode afirmar nada: sem a frase "conhece o segredo…" nem o grupo, nem aviso de repetição
await detalhes().click();
ok("não confirmado: os detalhes não afirmam que a pessoa tem as cotas",
  (await pagina.locator("[data-campo=frase]").count()) === 0 && (await pagina.locator("[data-campo=grupo]").count()) === 0 && (await pagina.locator("[data-aviso=NULLIFIER_REPETIDO]").count()) === 0);

// 3c. Comprovante colado no meio de uma mensagem, com palavra depois e uma quebra de linha no meio
const metade = Math.floor(comprovante.length / 3);
await colar(`Segue meu comprovante: ${BASE}/pt/verificar#${comprovante.slice(0, metade)}\n${comprovante.slice(metade)}\nobrigado`);
await pagina.waitForFunction(() => document.querySelector("[data-campo=resultado]")?.getAttribute("data-confirmado") === "sim", null, { timeout: 180000 });
ok("comprovante colado dentro de uma mensagem, quebrado em linhas: confirmado", true);

// 3d. Um pedido colado no lugar do comprovante: a tela explica a troca
await colar(link);
await pagina.locator("[data-campo=resultado][data-codigo=E_UM_PEDIDO]").waitFor({ timeout: 60000 });
ok("pedido colado no lugar do comprovante: a tela diz que é um pedido", true);

// 4. Comprovante colado inteiro (caminho de reserva do link longo): confirmado
await colar(comprovante);
await pagina.waitForFunction(() => document.querySelector("[data-campo=resultado]")?.getAttribute("data-confirmado") === "sim", null, { timeout: 180000 });
ok("comprovante colado (sem link): confirmado", true);

// 5. Texto qualquer colado
await colar("isto não é um comprovante");
await pagina.locator("[data-campo=resultado][data-codigo=RESPOSTA_MALFORMADA]").waitFor({ timeout: 60000 });
ok("texto qualquer: não confirmado, comprovante ilegível", true);

// 6. Saldo insuficiente: carteira B (R$ 7.650) para R$ 60 mil
await fazerPedido("ALUGUEL", "60000");
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/provar/);
await gerar(dados.rotulo("nao-passa"));
ok("saldo abaixo do pedido: nada é gerado", (await pagina.locator("[data-campo=situacao]").getAttribute("data-codigo")) === "SALDO_INSUFICIENTE" && (await pagina.locator("[data-campo=comprovante]").count()) === 0);
await pagina.screenshot({ path: `${PASTA}/5-saldo-insuficiente.png`, fullPage: true });

// 7. Investidor qualificado: "mais de R$ 1 milhão", carteira C
await fazerPedido("INVESTIDOR_QUALIFICADO", "1000000");
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/provar/);
await gerar(dados.rotulo("passa-1-milhao"));
await pagina.locator("[data-campo=duas-partes]").click();
await pagina.waitForURL(/\/pt\/verificar/);
await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
const fraseIQ = await pagina.locator("[data-campo=resultado] p").first().innerText();
const linkIQ = pagina.url();
ok("investidor qualificado: 'mais de R$ 1.000.000'", new RegExp(`^✓ Confirmado: tem mais de R\\$ 1\\.000\\.000 em cotas em ${DATA_RE}\\. Motivo: investidor qualificado\\.$`).test(fraseIQ), fraseIQ);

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

// 9b. Valor escrito com ponto e centavos não vira cem vezes maior
await abrirPedir();
await pagina.locator("#valor").fill("R$ 60.000,00");
await pagina.locator("#valor").press("Enter"); // Enter no campo também cria o pedido
await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
const resumoComCentavos = await pagina.locator("[data-campo=pedido] p").first().innerText();
ok('"R$ 60.000,00" é lido como sessenta mil reais', /pelo menos R\$ 60\.000 em cotas/.test(resumoComCentavos), resumoComCentavos);
// 9c saiu: a tela /pedir não traz de volta o último pedido ao recarregar (o /verificar antigo trazia).
// 9d. Trocar de motivo não apaga o valor digitado
await abrirPedir();
await pagina.locator("#valor").fill("85000");
await pagina.locator("input[name=motivo][value=FINANCIAMENTO]").check();
ok("trocar o motivo mantém o valor digitado", (await pagina.locator("#valor").inputValue()) === "85000");
// 9e. Investidor qualificado com valor baixo: recusado com explicação
await pagina.locator("input[name=motivo][value=INVESTIDOR_QUALIFICADO]").check();
await pagina.locator("#valor").fill("100");
await pagina.locator("button", { hasText: "Criar pedido" }).click();
await pagina.locator("[data-campo=falha][data-codigo=VALOR_BAIXO_PARA_QUALIFICADO]").waitFor({ timeout: 30000 });
ok("investidor qualificado com R$ 100: recusado", true);
// 9f. Fragmento que não é código (atalho de pular para o conteúdo) não vira "ilegível"
await pagina.goto("about:blank");
await pagina.goto(`${BASE}/pt/verificar#conteudo`);
await pagina.waitForFunction(() => { const c = document.querySelector("#colado"); return c && !c.disabled; }, null, { timeout: 90000 });
ok("/verificar#conteudo: nenhum resultado na tela", (await pagina.locator("[data-campo=resultado]").count()) === 0);
await pagina.goto("about:blank");
await pagina.goto(`${BASE}/pt/provar#conteudo`);
await pagina.locator("#pedido").waitFor();
ok("/provar#conteudo: nenhuma falha na tela", (await pagina.locator("[data-campo=falha]").count()) === 0);
// 9g. Registro público que não baixa: "não foi possível conferir", e não "não confirmado"
await pagina.route(dados.eFonte, (rota) => rota.abort());
await pagina.goto("about:blank");
await pagina.goto(linkDoComprovante);
await pagina.locator("[data-campo=resultado], [data-campo=sem-dados]").first().waitFor({ timeout: 120000 });
const semFonte = await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado").catch(() => null);
ok("fonte fora do ar: a tela não diz 'não confirmado'", semFonte !== "nao" && semFonte !== "sim", `estado: ${semFonte}`);
await pagina.unroute(dados.eFonte);
// 9h. Outro link na mesma aba (só o "#" muda): a tela troca de resultado, sem ficar com o velho
await pagina.goto("about:blank");
await pagina.goto(linkDoComprovante);
await pagina.locator("[data-campo=resultado] p", { hasText: "pelo menos R$ 60.000" }).first().waitFor({ timeout: 120000 });
await pagina.goto(linkIQ); // mesmo documento: o navegador só troca o "#"
await pagina.locator("[data-campo=resultado] p", { hasText: "mais de R$ 1.000.000" }).first().waitFor({ timeout: 120000 }).catch(() => {});
ok("outro link na mesma aba: a tela mostra o resultado novo", /mais de R\$ 1\.000\.000/.test(await pagina.locator("[data-campo=resultado] p").first().innerText()));
// O atalho de pular para o conteúdo também muda o "#", e não pode recarregar a página
const antesDoAtalho = await pagina.evaluate(() => performance.getEntriesByType("navigation").length && performance.timeOrigin);
await pagina.evaluate(() => { location.hash = "conteudo"; });
await pagina.waitForTimeout(1500);
ok("o atalho #conteudo não recarrega a página", (await pagina.evaluate(() => performance.timeOrigin)) === antesDoAtalho);
// 9i. Rede desligada depois de abrir o pedido: o comprovante é gerado assim mesmo, e nada é pedido à rede.
// É a prova prática de que o segredo, a carteira e o saldo não saem do aparelho ("modo avião").
const linkSemRede = await fazerPedido("ALUGUEL", "60000");
await pagina.goto("about:blank");
await pagina.goto(linkSemRede);
await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
await pagina.locator(`input[name=exemplo][value=${dados.rotulo("passa-60-mil")}]`).waitFor({ timeout: 60000 });
await pagina.locator(`input[name=exemplo][value=${dados.rotulo("passa-60-mil")}]`).check();
// A frase só entra na tela (dentro de "Como isso funciona?") quando a foto conferida e o motor já estão no aparelho.
await pagina.locator("[data-campo=sem-rede]").waitFor({ state: "attached", timeout: 180000 });
const antesDeDesligar = pedidos.length;
await contexto.setOffline(true);
await pagina.locator("button", { hasText: "Gerar comprovante" }).click();
await pagina.locator("[data-campo=comprovante], [data-campo=situacao], [data-campo=falha]").first().waitFor({ timeout: 180000 });
const geradoSemRede = (await pagina.locator("[data-campo=comprovante]").count()) === 1;
const tentadosSemRede = pedidos.slice(antesDeDesligar);
ok("rede desligada depois de abrir o pedido: o comprovante é gerado", geradoSemRede,
  geradoSemRede ? "" : await pagina.locator("[data-campo=situacao], [data-campo=falha]").first().getAttribute("data-codigo"));
ok("ao gerar sem rede, nenhum pedido de rede é sequer tentado", tentadosSemRede.length === 0, tentadosSemRede.slice(0, 2).join(" ").slice(0, 200));
const comprovanteSemRede = geradoSemRede ? await pagina.locator("#texto-do-comprovante").evaluate((e) => e.value) : "";
await contexto.setOffline(false);
if (geradoSemRede) {
  await colar(comprovanteSemRede);
  await pagina.locator("[data-campo=resultado]").waitFor({ timeout: 180000 });
}
ok("o comprovante gerado sem rede é confirmado por quem pediu", geradoSemRede && (await pagina.locator("[data-campo=resultado]").getAttribute("data-confirmado")) === "sim");
// As duas falhas de rede acima foram provocadas pelo próprio teste: não contam como erro da página.
for (let i = errosDaPagina.length - 1; i >= 0; i--) if (/ERR_FAILED|Failed to load resource/.test(errosDaPagina[i])) errosDaPagina.splice(i, 1);

// 10. Privacidade: nenhum pedido de rede leva carteira, segredo ou impressão, e nada sai do site
const sensiveis = exemplos.flatMap((e) => [e.carteira.toLowerCase(), e.segredo.toLowerCase()]);
const vazou = pedidos.filter((u) => sensiveis.some((s) => u.toLowerCase().includes(s.slice(2))));
const foraDoSite = pedidos.filter(
  (u) => !u.startsWith(BASE) && !u.startsWith("about:") && !u.startsWith("blob:") && !u.startsWith("data:") && !dados.origensDeFora.some((o) => u.startsWith(`${o}/`)),
);
ok("nenhum pedido de rede leva carteira ou segredo", vazou.length === 0, `${pedidos.length} pedidos de rede no total`);
ok(dados.modo === "rede" ? "nenhum pedido de rede sai do site, fora os RPCs" : "nenhum pedido de rede sai do próprio site", foraDoSite.length === 0, foraDoSite.slice(0, 2).join(" "));
ok("sem erro de JavaScript na página", errosDaPagina.length === 0, errosDaPagina.slice(0, 2).join(" | "));

await navegador.close();
const falhas = resultados.filter((r) => !r.ok).length;
console.log(`\n${resultados.length - falhas} de ${resultados.length} conferências passaram`);
process.exit(falhas === 0 ? 0 : 1);
