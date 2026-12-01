// Fluxo "pedido de comprovação" num navegador de verdade (sem janela), contra o site rodando.
// Dono: B (Nader). Mesmo jeito de rodar de ciclo-comprovante.mjs:
//   cd web && NEXT_PUBLIC_DADOS_DEV=1 npm run build && npx next start -p 3111    (num terminal)
//   cd web/testes-navegador && node pedido-de-comprovacao.mjs   (BASE=http://... para outro endereço)
// Casos: ciclo completo (pedir -> enviar -> comprovar -> devolver -> confirmado), link sem nada que o
// WhatsApp formate, contato que não vai a servidor, pedido já usado, pedido vencido dos dois lados.
import { chromium } from "playwright";
import { dadosDoSite } from "./dados-do-site.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3111";
// Com DADOS=rede, roda contra o site lendo os contratos, como a demo publicada (ver dados-do-site.mjs).
const dados = await dadosDoSite(BASE);
const resultados = [];
const ok = (nome, condicao, detalhe = "") => {
  resultados.push({ nome, ok: !!condicao });
  console.log(`${condicao ? "ok  " : "FALHOU"} ${nome}${detalhe ? ` | ${detalhe}` : ""}`);
};

const navegador = await chromium.launch();
const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR" });
const pagina = await contexto.newPage();
const pedidosDeRede = [];
pagina.on("request", (r) => pedidosDeRede.push(r.url()));
const esperarPronto = () => pagina.waitForFunction(() => !document.querySelector("button.botao-primario")?.disabled, null, { timeout: 60000 });

async function criarPedido(contato) {
  await pagina.goto(`${BASE}/pt/pedir`);
  await esperarPronto();
  if (contato) await pagina.locator("#contato").fill(contato);
  await pagina.locator("button", { hasText: "Criar pedido" }).click();
  await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
  return {
    link: await pagina.locator("[data-campo=duas-partes]").getAttribute("href"),
    whatsapp: await pagina.locator("[data-campo=enviar-whatsapp]").getAttribute("href"),
    email: await pagina.locator("[data-campo=enviar-email]").getAttribute("href"),
  };
}
async function comprovar(link, rotulo) {
  await pagina.goto(link);
  await pagina.locator("[data-campo=pedido]").waitFor({ timeout: 60000 });
  if (rotulo) await pagina.locator(`input[name=exemplo][value=${rotulo}]`).check();
  await pagina.locator("button", { hasText: "Gerar comprovante" }).click();
  await pagina.locator("[data-campo=comprovante]").waitFor({ timeout: 180000 });
  return {
    volta: await pagina.locator("[data-campo=duas-partes]").getAttribute("href"),
    whatsapp: await pagina.locator("[data-campo=responder-whatsapp]").getAttribute("href"),
  };
}
async function conferir(link) {
  await pagina.goto(link);
  const r = pagina.locator("[data-campo=resultado]");
  await r.waitFor({ timeout: 180000 });
  return { confirmado: await r.getAttribute("data-confirmado"), codigo: await r.getAttribute("data-codigo"), frase: await r.locator("p").first().innerText() };
}

// 1. Ciclo completo, com o WhatsApp de quem pediu
const pedido = await criarPedido("(11) 90000-0000");
const mensagem = decodeURIComponent(pedido.whatsapp.split("?text=")[1]);
const linkNaMensagem = mensagem.match(/https?:\/\/\S+/)?.[0] ?? "";
ok("o WhatsApp abre sem destinatário, para escolher o contato", pedido.whatsapp.startsWith("https://wa.me/?text="));
ok("a mensagem traz o link do pedido e diz que não pede senha", linkNaMensagem === pedido.link && /nunca pede senha/.test(mensagem));
ok("o link do pedido não tem nada que o WhatsApp formate", !/[_*~]/.test(pedido.link) && /#p2\./.test(pedido.link), pedido.link.slice(0, 60));
ok("o e-mail vem com assunto e o mesmo texto", /^mailto:\?subject=/.test(pedido.email) && decodeURIComponent(pedido.email.split("&body=")[1]) === mensagem);
ok("a tela explica por que o link é seguro", (await pagina.locator("[data-campo=seguro] li").count()) === 5);
const guardado = await pagina.evaluate(() => JSON.stringify({ ...localStorage }));
ok("o contato não fica guardado no navegador", !guardado.includes("90000") && !guardado.includes("5511"));

const resposta = await comprovar(pedido.link, dados.rotulo("passa-60-mil"));
ok("a resposta volta pelo WhatsApp de quem pediu", resposta.whatsapp.startsWith("https://wa.me/5511900000000?text="));
const mensagemDeVolta = decodeURIComponent(resposta.whatsapp.split("?text=")[1]);
ok("a mensagem de volta diz para abrir o link e conferir", /Abra o link para conferir/.test(mensagemDeVolta) && mensagemDeVolta.includes(resposta.volta));
ok("o link de volta não tem nada que o WhatsApp formate", !/[_*~a-z]/.test(resposta.volta.split("#r2")[1] ?? "x"), `${resposta.volta.length} caracteres`);
const conferido = await conferir(resposta.volta);
ok("quem pediu vê CONFIRMADO", conferido.confirmado === "sim", conferido.frase);

// 2. Pedido já usado: outro comprovante para o mesmo pedido
const outra = await comprovar(pedido.link, dados.rotulo("passa-1-milhao"));
const reuso = await conferir(outra.volta);
ok("segundo comprovante no mesmo pedido: pedido já usado", reuso.confirmado === "nao" && reuso.codigo === "PEDIDO_JA_USADO", reuso.codigo);
const deNovo = await conferir(resposta.volta);
ok("o primeiro comprovante continua aceito", deNovo.confirmado === "sim");

// 3. Pedido vencido, do lado de quem comprova (validade do link)
const novo = await criarPedido("");
await pagina.goto(novo.link.replace(/ate=\d+/, "ate=1700000000"));
await pagina.locator("[data-campo=vencido]").waitFor({ timeout: 60000 });
ok("link vencido: quem comprova vê o aviso e não gera", await pagina.locator("button", { hasText: "Gerar comprovante" }).isDisabled());

// 4. Pedido vencido, do lado de quem pediu (validade guardada no navegador dele)
const tarde = await comprovar(novo.link, dados.rotulo("passa-60-mil"));
await pagina.evaluate(() => {
  const chave = "glina-d5.pedidos-uso.v1";
  const uso = JSON.parse(localStorage.getItem(chave) ?? "{}");
  for (const k of Object.keys(uso)) if (!uso[k].usadoCom) uso[k].validoAte = 1700000000;
  localStorage.setItem(chave, JSON.stringify(uso));
});
const vencido = await conferir(tarde.volta);
ok("comprovante de pedido vencido: recusado", vencido.confirmado === "nao" && vencido.codigo === "PEDIDO_VENCIDO", vencido.codigo);

// 5. Privacidade: nada de contato, carteira ou segredo em pedido de rede
const vazou = pedidosDeRede.filter((u) => /5511900000000|wa=|email=/.test(u.split("#")[0]));
ok("nenhum pedido de rede leva o contato", vazou.length === 0, vazou[0] ?? "");

await navegador.close();
const falhas = resultados.filter((r) => !r.ok).length;
console.log(`\n${resultados.length - falhas} de ${resultados.length}`);
process.exit(falhas ? 1 : 0);
