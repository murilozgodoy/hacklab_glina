// Arquivos do setup: trava da pasta de saída (uma execução por vez) e gravação atômica.
import { createHash, randomBytes } from "node:crypto";
import { closeSync, fsyncSync, linkSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeSync } from "node:fs";
import { basename, dirname, join } from "node:path";

/** O processo existe? `kill(pid, 0)` não mata nada: só pergunta. EPERM: existe, de outro usuário. */
function processoVivo(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (erro) {
    return (erro as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * Momento em que o processo começou (campo 22 de /proc/<pid>/stat, em tiques desde a partida do
 * sistema). Junto com o número, identifica o processo mesmo se o número for reaproveitado.
 * `null` sem /proc (fora do Linux): aí vale só o número.
 */
export function inicioDoProcesso(pid: number): string | null {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    const campo = stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
    return campo !== undefined && /^\d+$/.test(campo) ? campo : null;
  } catch {
    return null;
  }
}

/** Dono da trava, lido do arquivo: "pid=<n> inicio=<t|?> ficha=<hex>", ou só "<n>" (formato antigo). */
function donoDaTrava(conteudo: string): { pid: number; inicio: string | null } | null {
  const novo = /^pid=(\d+) inicio=(\d+|\?) ficha=[0-9a-f]+$/.exec(conteudo);
  if (novo !== null) return { pid: Number(novo[1]), inicio: novo[2] === "?" ? null : novo[2]! };
  if (/^\d+$/.test(conteudo)) return { pid: Number(conteudo), inicio: null };
  return null;
}

/** O dono da trava ainda roda? Número vivo E, quando dá para saber, o mesmo momento de início. */
function donoVivo(dono: { pid: number; inicio: string | null }): boolean {
  if (!Number.isSafeInteger(dono.pid) || dono.pid <= 0 || !processoVivo(dono.pid)) return false;
  if (dono.inicio === null) return true; // sem o momento de início, não há como saber: vale o número
  const agora = inicioDoProcesso(dono.pid);
  return agora === null || agora === dono.inicio;
}

function lerOuNull(caminho: string): string | null {
  try {
    return readFileSync(caminho, "utf8").trim();
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw erro;
  }
}

function gravarComFsync(caminho: string, conteudo: string, flags: string): void {
  const fd = openSync(caminho, flags);
  try {
    writeSync(fd, conteudo);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

const pausa = new Int32Array(new SharedArrayBuffer(4));
const dormirSincrono = (ms: number) => Atomics.wait(pausa, 0, 0, ms);

/** Solta a trava (só se ainda for desta execução); `conferir()` lança se ela deixou de ser. */
export type Trava = (() => void) & { conferir: () => void };

/**
 * Só para os testes: pontos em que um processo lento pode parar no meio da retomada de uma trava
 * velha, para outro processo agir nesse meio. Sem eles, a corrida só aparece por sorte.
 */
export type GanchosDaTrava = {
  /** Depois de ler a trava velha (de processo morto) e antes de criar a marca de retomada dela. */
  depoisDeLerTravaVelha?: () => void;
  /** Depois de criar a marca de retomada e antes de ler a trava de novo para tirá-la. */
  depoisDaMarca?: () => void;
};

/**
 * Trava a pasta de saída com o arquivo `.lock`: uma execução do setup por vez (duas assinariam os
 * mesmos passos). Dentro dele: número do processo, momento em que ele começou e uma ficha aleatória.
 *
 * Tudo atômico, para valer entre processos que tentam no mesmo instante:
 *   1. a trava nasce num temporário de nome único e é LIGADA ao nome `.lock` (link): o link falha se
 *      `.lock` já existe, então só um processo cria. Depois de ligar, lê de novo e confere que é a sua;
 *   2. trava de processo morto (número que não existe mais, ou reaproveitado: vivo, mas com outro
 *      momento de início) é tirada só por quem criar, com `wx`, a marca `.lock.tomada.<hash da trava
 *      velha>`. A marca é exclusiva por trava velha: um processo só tira a trava velha que viu, e
 *      nunca a trava nova de outro (antes de tirar, lê de novo e confere que ainda é a velha).
 * Devolve a função que solta a trava, com `conferir()` para confirmar, antes de gravar o estado, que
 * a trava ainda é desta execução.
 */
export function travarPasta(pasta: string, ganchos: GanchosDaTrava = {}): Trava {
  mkdirSync(pasta, { recursive: true });
  const arquivo = join(pasta, ".lock");
  const meu = `pid=${process.pid} inicio=${inicioDoProcesso(process.pid) ?? "?"} ficha=${randomBytes(8).toString("hex")}`;
  const trava = (() => {
    try {
      if (lerOuNull(arquivo) === meu) rmSync(arquivo, { force: true });
    } catch {
      // já foi solta
    }
  }) as Trava;
  trava.conferir = () => {
    if (lerOuNull(arquivo) !== meu) {
      throw new Error(
        `a trava da pasta ${pasta} não é mais desta execução (o arquivo .lock mudou ou sumiu). Outra execução pode estar ` +
          "usando a pasta. Nada mais foi enviado; confira antes de rodar de novo.",
      );
    }
  };

  for (let tentativa = 0; tentativa < 50; tentativa++) {
    // 1. Cria a trava num temporário e liga ao nome da trava: só um processo consegue.
    const temporario = join(pasta, `.lock.${process.pid}.${randomBytes(6).toString("hex")}.tmp`);
    gravarComFsync(temporario, `${meu}\n`, "wx");
    let ligou = false;
    try {
      linkSync(temporario, arquivo);
      ligou = true;
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== "EEXIST") throw erro;
    } finally {
      rmSync(temporario, { force: true });
    }
    if (ligou) {
      if (lerOuNull(arquivo) === meu) return trava;
      continue; // não deveria acontecer: alguém tirou a trava recém-criada
    }

    // 2. Já existe. De quem?
    const conteudo = lerOuNull(arquivo);
    if (conteudo === null) continue; // soltaram entre o link e a leitura
    const dono = donoDaTrava(conteudo);
    if (dono === null) {
      throw new Error(`o arquivo ${arquivo} não tem o formato de uma trava do setup. Confira e apague-o se nenhum setup estiver rodando. Nada foi enviado.`);
    }
    if (donoVivo(dono)) {
      throw new Error(
        `outra execução do setup (processo ${dono.pid}) está usando ${pasta}. Espere ela terminar; ` +
          "duas ao mesmo tempo assinariam os mesmos passos. Nada foi enviado.",
      );
    }

    // 3. Trava velha: só quem criar a marca DESTA trava velha pode tirá-la.
    ganchos.depoisDeLerTravaVelha?.();
    const marca = join(pasta, `.lock.tomada.${createHash("sha256").update(conteudo).digest("hex").slice(0, 16)}`);
    try {
      gravarComFsync(marca, `${meu}\n`, "wx");
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== "EEXIST") throw erro;
      dormirSincrono(10 + Math.floor(Math.random() * 20)); // outro processo está tirando esta trava velha
      continue;
    }
    ganchos.depoisDaMarca?.();
    try {
      // Ainda é a velha? Entre a leitura do passo 2 e a marca, outro processo pode ter tirado a velha
      // e criado a SUA trava (a marca dele já foi apagada, então a nossa nasce). Por isso lê de novo
      // aqui. Só quem tem a marca desta velha a tira, então entre esta leitura e o rm ela não muda.
      if (lerOuNull(arquivo) === conteudo) rmSync(arquivo, { force: true });
    } finally {
      rmSync(marca, { force: true });
    }
  }
  throw new Error(
    `não consegui travar a pasta ${pasta}. Se nenhum setup estiver rodando, apague ${arquivo} e os arquivos .lock.tomada.* ` +
      "dessa pasta e rode de novo. Nada foi enviado.",
  );
}

/**
 * Grava por arquivo temporário de nome único, com fsync, e troca de nome: uma queda no meio não
 * deixa o arquivo pela metade, e duas gravações nunca disputam o mesmo temporário.
 */
export function gravarAtomico(caminho: string, conteudo: string): void {
  const pasta = dirname(caminho);
  mkdirSync(pasta, { recursive: true });
  const temporario = join(pasta, `.${basename(caminho)}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`);
  const fd = openSync(temporario, "w");
  try {
    writeSync(fd, conteudo);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  try {
    renameSync(temporario, caminho);
  } catch (erro) {
    rmSync(temporario, { force: true });
    throw erro;
  }
  try {
    const dir = openSync(pasta, "r");
    try {
      fsyncSync(dir);
    } finally {
      closeSync(dir);
    }
  } catch {
    // nem todo sistema de arquivos deixa sincronizar a pasta; o arquivo já está inteiro
  }
}
