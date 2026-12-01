// Calcula o cadeado (impressão) de cada segredo de teste, com o mesmo Poseidon2 do circuito.
import { campoParaHex, impressao } from "../../../nucleo/src/index";
const saida = [];
for (let i = 1; i <= 7; i++) {
  const segredo = BigInt(1000 + i);
  saida.push({ segredo: campoParaHex(segredo), impressao: campoParaHex(await impressao(segredo)) });
}
console.log(JSON.stringify(saida));
process.exit(0);
