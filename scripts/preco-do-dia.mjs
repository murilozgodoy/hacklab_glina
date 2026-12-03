// Usado pelo agendamento .github/workflows/foto-do-dia.yml: escreve, no formato do $GITHUB_OUTPUT,
// a data de hoje em Brasília e o preço e o câmbio combinados para ela em precos-do-dia.json.
// Sem linha para hoje, `preco` sai vazio e o agendamento não publica nada.
// Uso: node scripts/preco-do-dia.mjs [AAAA-MM-DD]   (a data opcional serve para testar)
import { readFileSync } from "node:fs";

const tabela = JSON.parse(readFileSync(new URL("./precos-do-dia.json", import.meta.url), "utf8"));
const hoje =
  process.argv[2] ??
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
if (!/^\d{4}-\d{2}-\d{2}$/.test(hoje)) throw new Error(`data inválida: ${hoje}`);
const dia = tabela.dias?.[hoje];
const inteiro = (v) => (typeof v === "string" && /^[1-9][0-9]{0,12}$/.test(v) ? v : "");
console.log(`data=${hoje}`);
console.log(`preco=${dia ? inteiro(dia.precoCotaUSD6) : ""}`);
console.log(`cambio=${dia ? inteiro(dia.cambioBRLporUSD6) : ""}`);
