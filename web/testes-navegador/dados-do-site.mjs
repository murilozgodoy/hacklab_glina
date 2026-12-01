// Os dados de exemplo que o site em BASE mostra, para os roteiros rodarem nos dois modos. Dono: C (Murilo).
//   DADOS=dev (padrão): build com NEXT_PUBLIC_DADOS_DEV=1, com os dados fictícios de web/public/dev.
//   DADOS=rede: o site lendo os contratos, como a demo publicada (web/public/exemplos.json e a foto
//   mais recente em web/public/fotos/). As chamadas ao RPC (RPCS, separados por vírgula) são esperadas.
// Os roteiros pedem as carteiras pelo papel no cenário ("passa-60-mil", "nao-passa", "passa-1-milhao");
// no modo da rede, o papel vem de `rotulosComprovante` no exemplos.json que o setup grava.
import { readFileSync } from "node:fs";

const RPCS_PADRAO = "https://ethereum-sepolia-rpc.publicnode.com,https://11155111.rpc.thirdweb.com";

export async function dadosDoSite(BASE, modo = process.env.DADOS ?? "dev") {
  if (modo === "dev") {
    const exemplos = JSON.parse(readFileSync(new URL("../public/dev/exemplos.json", import.meta.url), "utf8")).exemplos;
    return {
      modo,
      exemplos,
      rotulo: (papel) => papel,
      data: "30/11/2026",
      // "Fonte fora do ar": os arquivos de desenvolvimento que fazem o papel da rede.
      eFonte: (url) => /\/dev\/(foto-1|fontes)\.json$/.test(url.pathname),
      origensDeFora: [],
    };
  }
  if (modo !== "rede") throw new Error(`DADOS=${modo}: use dev ou rede`);

  const resposta = await fetch(`${BASE}/exemplos.json`);
  if (!resposta.ok) throw new Error(`não consegui ler ${BASE}/exemplos.json (${resposta.status})`);
  const exemplos = (await resposta.json()).exemplos.filter((e) => typeof e.segredo === "string");
  const rotulo = (papel) => {
    const e = exemplos.find((x) => (x.rotulosComprovante ?? []).includes(papel));
    if (!e) throw new Error(`nenhuma carteira de exemplo faz o papel "${papel}" em ${BASE}/exemplos.json`);
    return e.rotulo;
  };
  // A foto mais recente que o site serve: 1.json, 2.json, … até a primeira que não existe.
  let ultima = null;
  for (let id = 1; id < 1000; id++) {
    const r = await fetch(`${BASE}/fotos/${id}.json`);
    if (!r.ok) break;
    ultima = await r.json();
  }
  if (!ultima) throw new Error(`o site em ${BASE} não serve nenhuma foto em /fotos/`);
  const [ano, mes, dia] = ultima.dataISO.split("-");
  const origensDeFora = (process.env.RPCS ?? RPCS_PADRAO).split(",").map((u) => new URL(u.trim()).origin);
  return {
    modo,
    exemplos,
    rotulo,
    data: `${dia}/${mes}/${ano}`,
    // "Fonte fora do ar": as fotos públicas e os RPCs.
    eFonte: (url) => /\/fotos\/\d+\.json$/.test(url.pathname) || origensDeFora.includes(url.origin),
    origensDeFora,
  };
}
