// Motor do comprovante no navegador (seções 5.2 e 6.3 do CLAUDE.md). Dono: B (Nader).
// Só cliente: chamar dentro de evento ou efeito, nunca na renderização do servidor.
// Tudo pesado (bb.js, noir_js, circuito) entra por import dinâmico, só quando alguém pede o motor.
import type { Motor } from "@hacklab/nucleo";

export type EtapaMotor = "carregando" | "calculando" | "pronto";

/** De onde vieram os parâmetros públicos de criptografia (CRS). O normal é "site". */
export type OrigemCrs = "site" | "rede";

export type OpcoesMotor = {
  /** Força o número de threads (1 para medir). Sem isolamento, é sempre 1. */
  threads?: number;
  /** Para a barra de progresso: carregando → calculando → pronto. */
  aoProgredir?: (etapa: EtapaMotor) => void;
};

export type MotorNavegador = Motor & {
  /** Threads em uso de fato. */
  readonly threads: number;
  /** Valor de crossOriginIsolated quando o motor foi pedido. */
  readonly isolado: boolean;
  readonly origemCrs: OrigemCrs;
};

/** Acima disto o ganho é pequeno e o celular esquenta. */
export const LIMITE_THREADS = 8;

// CRS servido pelo próprio site: 8.192 pontos G1 sem compressão (64 bytes cada) e o ponto G2.
// É o mínimo para o circuito atual (4.357 portas, arredondado para 8.192): medido em 30/11 no
// backend WASM, com 8.191 pontos a prova falha. Se o circuito passar de 8.192 portas, trocar o arquivo.
const CRS_G1 = "/crs/bn254_g1.dat";
const CRS_G2 = "/crs/bn254_g2.dat";
const BYTES_PONTO_G1 = 64;
const BYTES_G2 = 128;

type MotorVivo = { threads: number; origemCrs: OrigemCrs; motor: Motor };

// Um motor só por página. Pedir outro número de threads destrói o anterior antes de criar o novo.
let vivo: { threads: number; promessa: Promise<MotorVivo> } | undefined;

/** Threads que o motor usa nesta página quando ninguém força outro número. */
export function threadsRecomendadas(): number {
  if (globalThis.crossOriginIsolated !== true) return 1;
  const nucleos = globalThis.navigator?.hardwareConcurrency || 1;
  return Math.max(1, Math.min(nucleos, LIMITE_THREADS));
}

async function baixar(caminho: string): Promise<Uint8Array> {
  const resposta = await fetch(caminho);
  if (!resposta.ok) throw new Error(`CRS: ${caminho} respondeu ${resposta.status}`);
  return new Uint8Array(await resposta.arrayBuffer());
}

async function criar(threads: number, origemCrs: OrigemCrs): Promise<MotorVivo> {
  const [{ criarMotor }, { Barretenberg, UltraHonkBackend }, circuitoJson] = await Promise.all([
    import("@hacklab/nucleo"),
    import("@aztec-foundation/bb.js"),
    // Importado direto da pasta do circuito: não existe cópia para ficar desatualizada.
    import("../../circuits/compilado/comprovante.json"),
  ]);
  const circuito = circuitoJson.default as unknown as Parameters<typeof criarMotor>[0];

  // O bb.js 6.0.0 no navegador ignora `crsPath` e baixa de crs.aztec-cdn.foundation
  // (16 MB de G1 + 4 MB de Grumpkin, que o UltraHonk não usa). O criarMotor do núcleo não
  // deixa trocar essa etapa, então ela é trocada aqui, só enquanto o motor é criado.
  const iniciarPadrao = Barretenberg.prototype.initSRSChonk;
  if (origemCrs === "site") {
    Barretenberg.prototype.initSRSChonk = async function (this: InstanceType<typeof Barretenberg>) {
      try {
        const [g1, g2] = await Promise.all([baixar(CRS_G1), baixar(CRS_G2)]);
        if (g1.length === 0 || g1.length % BYTES_PONTO_G1 !== 0 || g2.length !== BYTES_G2) {
          throw new Error(`CRS: tamanhos inesperados (${g1.length} e ${g2.length} bytes)`);
        }
        await this.srsInitSrs({ pointsBuf: g1, numPoints: g1.length / BYTES_PONTO_G1, g2Point: g2 });
        // Falha aqui se o circuito cresceu e o CRS do site ficou pequeno.
        await new UltraHonkBackend(circuito.bytecode, this).getVerificationKey();
      } catch (erro) {
        await this.destroy().catch(() => {});
        throw erro;
      }
    };
  }
  try {
    const motor = await criarMotor(circuito, { threads });
    return { threads, origemCrs, motor };
  } finally {
    Barretenberg.prototype.initSRSChonk = iniciarPadrao;
  }
}

async function criarComReserva(threads: number): Promise<MotorVivo> {
  try {
    return await criar(threads, "site");
  } catch (erro) {
    // Comportamento padrão do bb.js: busca o CRS na rede. Mais lento, mas a demo não para.
    console.warn("CRS do site indisponível ou pequeno para o circuito; usando o da rede.", erro);
    return await criar(threads, "rede");
  }
}

function obterVivo(threads: number): Promise<MotorVivo> {
  if (vivo?.threads === threads) return vivo.promessa;
  const anterior = vivo?.promessa;
  const promessa = (async () => {
    if (anterior) {
      await anterior.then(
        (v) => v.motor.destruir(),
        () => {},
      );
    }
    return criarComReserva(threads);
  })();
  vivo = { threads, promessa };
  // Falha não fica guardada: a próxima chamada tenta de novo.
  promessa.catch(() => {
    if (vivo?.promessa === promessa) vivo = undefined;
  });
  return promessa;
}

/**
 * Devolve o motor do núcleo pronto para o navegador. A mesma página recebe sempre o mesmo motor.
 * Várias threads com crossOriginIsolated === true (até LIMITE_THREADS); uma thread sem isolamento.
 */
export async function obterMotor(opcoes: OpcoesMotor = {}): Promise<MotorNavegador> {
  if (typeof window === "undefined") throw new Error("obterMotor só roda no navegador");

  const avisar = opcoes.aoProgredir ?? (() => {});
  const isolado = globalThis.crossOriginIsolated === true;
  const pedido = opcoes.threads ?? threadsRecomendadas();
  const maximo = isolado ? globalThis.navigator?.hardwareConcurrency || 1 : 1;
  const threads = Math.max(1, Math.min(Math.floor(pedido), maximo));

  avisar("carregando");
  const promessa = obterVivo(threads);
  const { motor, origemCrs } = await promessa;

  return {
    threads,
    isolado,
    origemCrs,
    async gerarComprovante(entrada) {
      avisar("calculando");
      const comprovante = await motor.gerarComprovante(entrada);
      avisar("pronto");
      return comprovante;
    },
    async verificarComprovante(comprovante) {
      avisar("calculando");
      const valido = await motor.verificarComprovante(comprovante);
      avisar("pronto");
      return valido;
    },
    async destruir() {
      if (vivo?.promessa === promessa) vivo = undefined;
      await motor.destruir();
    },
  };
}
