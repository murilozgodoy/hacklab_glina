// Só para os testes da trava (protecoes.test.ts): um processo que espera a hora marcada, tenta
// travar a pasta, segura a trava um pouco e confere que ela ainda é dele. Imprime uma palavra:
//   OK        travou e, depois de segurar, a trava ainda era dele
//   PERDEU    travou, mas a trava deixou de ser dele enquanto segurava
//   RECUSADA  outra execução viva tinha a trava
// Uso: node --import tsx trava-filho.ts <pasta> <hora em ms> <ms segurando>
import { travarPasta } from "../../setup/arquivos";

const [pasta, hora, segura] = [process.argv[2]!, Number(process.argv[3]), Number(process.argv[4] ?? "300")];
const espera = new Int32Array(new SharedArrayBuffer(4));
// Dorme até perto da hora e gira o resto: os processos tentam no mesmo instante.
if (hora - Date.now() > 30) Atomics.wait(espera, 0, 0, hora - Date.now() - 30);
while (Date.now() < hora) {
  // gira
}
let trava: ReturnType<typeof travarPasta>;
try {
  trava = travarPasta(pasta);
} catch (erro) {
  console.log(/outra execução do setup/.test((erro as Error).message) ? "RECUSADA" : `ERRO ${(erro as Error).message}`);
  process.exit(0);
}
Atomics.wait(espera, 0, 0, segura);
try {
  trava.conferir();
  console.log("OK");
} catch {
  console.log("PERDEU");
}
trava();
