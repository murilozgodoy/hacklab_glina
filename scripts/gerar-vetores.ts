// Gera os vetores do teste cruzado TypeScript × Noir (seção 5.2 do CLAUDE.md, ADRs 0010 e 0022).
//
// Escreve:
//   circuits/vetores.json      entradas fixas e saídas calculadas pelo bb.js (via nucleo/src/poseidon.ts)
//   circuits/src/vetores.nr    os mesmos números como constantes do Noir
//
// As constantes de domínio NÃO são geradas aqui: ficam em nucleo/src/constantes.ts e
// circuits/src/constantes.nr, conferidas por nucleo/test/constantes.test.ts (ADR 0022).
//
// Depois rode `npm test -w nucleo` e `cd circuits && nargo test`. O Noir recalcula tudo
// sozinho a partir das entradas (circuits/src/vetor_cruzado.nr), com as funções do main.nr.
// nucleo/test/vetores.test.ts falha se alguém editar o vetores.nr à mão.
//
// Uso: cd scripts && npx tsx gerar-vetores.ts   (o scripts/package.json é do Nader até o commit dele; o atalho npm entra depois)

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { CODIGO_MOTIVO, impressao, nullifier, poseidon2 } from "@hacklab/nucleo";
import { caminho, folha, montarArvore, raiz } from "@hacklab/nucleo/arvore";

// Segredos e desafios de TESTE, públicos de propósito. Nunca usar como cadeado de verdade.
const SEGREDO_FIXO = 0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdefn;
const ARVORE_3 = [
  { segredo: 0x1111111111111111111111111111111111111111111111111111111111111111n, saldo: 150_000_000n }, // 150 cotas
  { segredo: 0x2222222222222222222222222222222222222222222222222222222222222222n, saldo: 30_000_000n }, // 30 cotas
  { segredo: 0x0333333333333333333333333333333333333333333333333333333333333333n, saldo: 1_200_000_000n }, // 1.200 cotas
];
const SALDO_FOLHA = 150_000_000n;
const INDICE_FOLHA_2 = 2;
// Forma do desafio (seção 6.3): Poseidon2(motivo, valorBRL6, snapshotId, versaoValor, aleatorio).
// Pedido de exemplo: aluguel, R$ 60 mil, foto 1, versão 1 do preço, aleatório fixo de teste.
const DESAFIO_ENTRADAS = [
  CODIGO_MOTIVO.ALUGUEL,
  60_000_000_000n,
  1n,
  1n,
  0x00c0ffee00c0ffee00c0ffee00c0ffee00c0ffee00c0ffee00c0ffee00c0ffeen,
];

const raizDoRepo = new URL("../", import.meta.url);
const arquivo = (caminhoRelativo: string) => new URL(caminhoRelativo, raizDoRepo);
const hex = (x: bigint) => "0x" + x.toString(16).padStart(64, "0");
const cabecalho = "GERADO por scripts/gerar-vetores.ts. Não editar à mão: edite o script e rode de novo.";

/** Versão instalada de um pacote. O `exports` do bb.js não expõe o package.json, então sobe as pastas até achá-lo. */
function versaoDoPacote(nome: string): string {
  let pasta = dirname(createRequire(import.meta.url).resolve(nome));
  for (;;) {
    const candidato = join(pasta, "package.json");
    if (existsSync(candidato)) {
      const pacote = JSON.parse(readFileSync(candidato, "utf8"));
      if (pacote.name === nome) return pacote.version;
    }
    const acima = dirname(pasta);
    if (acima === pasta) throw new Error(`package.json de ${nome} não encontrado`);
    pasta = acima;
  }
}

/** Versões travadas no Nargo.toml (lidas do arquivo, para o resultado não depender da máquina). */
function versoesDoNargo(): { compilador: string; poseidon: string } {
  const toml = readFileSync(arquivo("circuits/Nargo.toml"), "utf8");
  const compilador = toml.match(/^compiler_version\s*=\s*"([^"]+)"/m)?.[1];
  const poseidon = toml.match(/^poseidon\s*=\s*\{[^}]*tag\s*=\s*"([^"]+)"/m)?.[1];
  if (!compilador || !poseidon) throw new Error("compiler_version ou tag do poseidon não encontrados no Nargo.toml");
  return { compilador, poseidon };
}

const nargo = versoesDoNargo();

const impressaoFixa = await impressao(SEGREDO_FIXO);
const folhaFixa = await folha(impressaoFixa, SALDO_FOLHA);
const desafioFixo = await poseidon2(DESAFIO_ENTRADAS);
const nullifierFixo = await nullifier(SEGREDO_FIXO, desafioFixo);

const folhas3 = [];
for (const f of ARVORE_3) folhas3.push({ ...f, impressao: await impressao(f.segredo) });
folhas3.sort((a, b) => (a.impressao < b.impressao ? -1 : a.impressao > b.impressao ? 1 : 0));
const arvore3 = await montarArvore(folhas3);
const caminho2 = caminho(arvore3, INDICE_FOLHA_2);
const folha2 = arvore3.niveis[0]![INDICE_FOLHA_2]!;
const raizVazia = raiz(await montarArvore([]));

const vetores = {
  _comentario: cabecalho + " Segredos de TESTE, públicos de propósito.",
  versoes: {
    "@aztec-foundation/bb.js": versaoDoPacote("@aztec-foundation/bb.js"),
    "nargo (compiler_version)": nargo.compilador,
    "noir-lang/poseidon": nargo.poseidon,
  },
  casos: {
    poseidon2_1_2: { entradas: ["1", "2"], saida: hex(await poseidon2([1n, 2n])) },
    poseidon2_5_entradas: {
      _comentario: "Forma do desafio: motivo, valorBRL6, snapshotId, versaoValor, aleatorio (seção 6.3).",
      entradas: DESAFIO_ENTRADAS.map(hex),
      saida: hex(desafioFixo),
    },
    impressao: { segredo: hex(SEGREDO_FIXO), saida: hex(impressaoFixa) },
    folha: { impressao: hex(impressaoFixa), saldo: SALDO_FOLHA.toString(), saida: hex(folhaFixa) },
    nullifier: { segredo: hex(SEGREDO_FIXO), desafio: hex(desafioFixo), saida: hex(nullifierFixo) },
    arvore_vazia: { raiz: hex(raizVazia) },
    arvore_3_folhas: {
      _comentario: "Folhas na ordem das posições (impressao crescente).",
      folhas: folhas3.map((f) => ({ segredo: hex(f.segredo), impressao: hex(f.impressao), saldo: f.saldo.toString() })),
      raiz: hex(raiz(arvore3)),
      folha_2: { indice: INDICE_FOLHA_2, folha: hex(folha2), caminho: caminho2.map(hex) },
    },
  },
};
writeFileSync(arquivo("circuits/vetores.json"), JSON.stringify(vetores, null, 2) + "\n");

const c = vetores.casos;
const lista = (xs: string[]) => `[\n    ${xs.join(",\n    ")},\n]`;
const noir =
  `// ${cabecalho}\n` +
  `// Mesmos números de circuits/vetores.json (nucleo/test/vetores.test.ts confere).\n` +
  `// Segredos de TESTE, públicos de propósito.\n\n` +
  `pub global P2_1_2: Field = ${c.poseidon2_1_2.saida};\n\n` +
  `// Poseidon2 com 5 entradas, a forma do desafio.\n` +
  `pub global P2_5_ENTRADAS: [Field; 5] = ${lista(c.poseidon2_5_entradas.entradas)};\n` +
  `pub global P2_5_SAIDA: Field = ${c.poseidon2_5_entradas.saida};\n\n` +
  `pub global IMPRESSAO_SEGREDO: Field = ${c.impressao.segredo};\n` +
  `pub global IMPRESSAO_SAIDA: Field = ${c.impressao.saida};\n\n` +
  `pub global FOLHA_IMPRESSAO: Field = ${c.folha.impressao};\n` +
  `pub global FOLHA_SALDO: u64 = ${c.folha.saldo};\n` +
  `pub global FOLHA_SAIDA: Field = ${c.folha.saida};\n\n` +
  `pub global NULLIFIER_SEGREDO: Field = ${c.nullifier.segredo};\n` +
  `pub global NULLIFIER_DESAFIO: Field = ${c.nullifier.desafio};\n` +
  `pub global NULLIFIER_SAIDA: Field = ${c.nullifier.saida};\n\n` +
  `pub global RAIZ_VAZIA: Field = ${c.arvore_vazia.raiz};\n\n` +
  `// Árvore com 3 folhas, na ordem das posições.\n` +
  `pub global ARVORE3_SEGREDOS: [Field; 3] = ${lista(c.arvore_3_folhas.folhas.map((f) => f.segredo))};\n` +
  `pub global ARVORE3_IMPRESSOES: [Field; 3] = ${lista(c.arvore_3_folhas.folhas.map((f) => f.impressao))};\n` +
  `pub global ARVORE3_SALDOS: [u64; 3] = ${lista(c.arvore_3_folhas.folhas.map((f) => f.saldo))};\n` +
  `pub global ARVORE3_RAIZ: Field = ${c.arvore_3_folhas.raiz};\n\n` +
  `pub global FOLHA2_INDICE: u8 = ${c.arvore_3_folhas.folha_2.indice};\n` +
  `pub global FOLHA2_FOLHA: Field = ${c.arvore_3_folhas.folha_2.folha};\n` +
  `pub global FOLHA2_CAMINHO: [Field; 8] = ${lista(c.arvore_3_folhas.folha_2.caminho)};\n`;
writeFileSync(arquivo("circuits/src/vetores.nr"), noir);

console.log(`vetores gerados com bb.js ${vetores.versoes["@aztec-foundation/bb.js"]}; raiz da árvore de 3 folhas: ${c.arvore_3_folhas.raiz}`);
