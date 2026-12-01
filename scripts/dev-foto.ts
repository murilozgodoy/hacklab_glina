// Dados de DESENVOLVIMENTO para as telas /provar e /verificar, enquanto os contratos não estão publicados.
// Dono: B (Nader). Gera, sempre igual (sem relógio e sem sorteio), em web/public/dev/:
//   foto-1.json     a foto pública (seção 6.3 do CLAUDE.md)
//   fontes.json     o que viria da blockchain: raiz publicada, preço e câmbio (formato de fontesDeDados)
//   exemplos.json   carteiras de exemplo com o segredo de demonstração
// TUDO FICTÍCIO. Não há carteira, chave privada nem transação real aqui. A demo final lê a rede de teste.
// Uso: npm run dev-foto -w scripts
// A linha abaixo traz os tipos do Node só para este arquivo: scripts/tsconfig.json não declara "types": ["node"].
/// <reference types="node" />
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  campoParaHex,
  converterBRLparaCotas,
  grupoDeAnonimato,
  impressao,
  localizarNaFoto,
  poseidon2,
  raizDaFoto,
  validarFoto,
  GRUPO_MINIMO_DE_ANONIMATO,
  type DadosDeFontes,
  type Foto,
  type ValorPublicado,
} from "@hacklab/nucleo";

const AVISO = "DADOS DE DESENVOLVIMENTO, FICTÍCIOS";
const SNAPSHOT_ID = 1;
const DATA_ISO = "2026-11-30";
const SEMENTE = 20261130n; // os segredos e os endereços saem daqui: Poseidon2(SEMENTE, i)

// Preço e câmbio ilustrativos da seção 4.5: cada cota vale R$ 51,00.
const VALOR: ValorPublicado = {
  versao: 1,
  dataISO: DATA_ISO,
  precoCotaUSD6: "10200000",
  cambioBRLporUSD6: "5000000",
  corrigido: false,
};

// Saldos em unidades mínimas (6 casas). Os três primeiros são as carteiras de exemplo.
const SALDOS: { saldo: bigint; rotulo?: string }[] = [
  { saldo: 1_500_000_000n, rotulo: "passa-60-mil" }, // 1.500 cotas = R$ 76.500
  { saldo: 150_000_000n, rotulo: "nao-passa" }, // 150 cotas = R$ 7.650
  { saldo: 25_000_000_000n, rotulo: "passa-1-milhao" }, // 25.000 cotas = R$ 1.275.000
  { saldo: 20_000_000_000n },
  { saldo: 22_500_500_000n },
  { saldo: 31_000_000_000n },
  { saldo: 48_250_000_000n },
  { saldo: 19_700_000_000n },
  { saldo: 2_300_000_000n },
  { saldo: 5_400_250_000n },
  { saldo: 9_800_000_000n },
  { saldo: 1_200_000_000n },
  { saldo: 900_000_000n },
  { saldo: 80_000_000n },
  { saldo: 0n },
];

function gravar(pasta: string, nome: string, conteudo: unknown): void {
  writeFileSync(pasta + nome, JSON.stringify(conteudo, null, 2) + "\n");
}

async function principal(): Promise<void> {
  const cadeados = await Promise.all(
    SALDOS.map(async ({ saldo, rotulo }, i) => {
      const segredo = await poseidon2([SEMENTE, BigInt(i + 1)]);
      // Endereço inventado: os últimos 20 bytes de um hash. Ninguém tem a chave dele.
      const carteira = "0x" + campoParaHex(await poseidon2([SEMENTE + 1n, BigInt(i + 1)])).slice(-40);
      return { rotulo, carteira, segredo, impressao: await impressao(segredo), saldo };
    }),
  );

  const ordenados = [...cadeados].sort((a, b) => (a.impressao < b.impressao ? -1 : 1));
  const foto: Foto = validarFoto({
    snapshotId: SNAPSHOT_ID,
    bloco: 0,
    dataISO: DATA_ISO,
    profundidade: 8,
    folhas: ordenados.map((c) => [campoParaHex(c.impressao), c.saldo.toString()]),
  });
  const raiz = await raizDaFoto(foto);

  // Grupos de anonimato da seção 5.2: pelo menos 5 cadeados acima de cada valor usado na demo.
  const preco = { precoCotaUSD6: BigInt(VALOR.precoCotaUSD6), cambioBRLporUSD6: BigInt(VALOR.cambioBRLporUSD6) };
  const minimo60Mil = converterBRLparaCotas({ valorBRL6: 60_000_000_000n, ...preco });
  const minimo1Milhao = converterBRLparaCotas({ valorBRL6: 1_000_000_000_000n, ...preco, estrito: true });
  const grupo60Mil = grupoDeAnonimato(foto, minimo60Mil);
  const grupo1Milhao = grupoDeAnonimato(foto, minimo1Milhao);
  if (foto.folhas.length < 12 || foto.folhas.length > 16) throw new Error("a foto precisa ter de 12 a 16 cadeados");
  if (grupo60Mil < GRUPO_MINIMO_DE_ANONIMATO || grupo1Milhao < GRUPO_MINIMO_DE_ANONIMATO) {
    throw new Error(`grupo de anonimato pequeno: ${grupo60Mil} e ${grupo1Milhao}`);
  }

  const exemplos = cadeados.filter((c) => c.rotulo !== undefined);
  for (const e of exemplos) {
    const posicao = await localizarNaFoto(foto, e.impressao);
    if (posicao === null || posicao.saldo !== e.saldo) throw new Error(`exemplo ${e.rotulo} fora da foto`);
  }

  const fontes: DadosDeFontes & { aviso: string } = {
    aviso: AVISO,
    raizes: { [SNAPSHOT_ID]: campoParaHex(raiz) },
    valores: { [SNAPSHOT_ID]: [VALOR] },
  };

  const pasta = fileURLToPath(new URL("../web/public/dev/", import.meta.url));
  mkdirSync(pasta, { recursive: true });
  gravar(pasta, `foto-${SNAPSHOT_ID}.json`, { aviso: AVISO, ...foto });
  gravar(pasta, "fontes.json", fontes);
  gravar(pasta, "exemplos.json", {
    aviso: AVISO,
    snapshotId: SNAPSHOT_ID,
    exemplos: exemplos.map((e) => ({
      rotulo: e.rotulo,
      carteira: e.carteira,
      segredo: campoParaHex(e.segredo),
      saldo: e.saldo.toString(),
    })),
  });

  console.log(`dev-foto: ${foto.folhas.length} cadeados, raiz ${campoParaHex(raiz)}`);
  console.log(`dev-foto: ${grupo60Mil} com pelo menos R$ 60 mil (${minimo60Mil} unidades)`);
  console.log(`dev-foto: ${grupo1Milhao} com mais de R$ 1 milhão (${minimo1Milhao} unidades)`);
  console.log(`dev-foto: arquivos em ${pasta}`);
}

await principal();
