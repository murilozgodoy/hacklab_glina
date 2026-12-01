// Arquivos do setup: trava da pasta de saída (uma execução por vez) e gravação atômica.
import { randomBytes } from "node:crypto";
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeSync } from "node:fs";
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
 * Trava a pasta de saída com o arquivo `.lock` (o número do processo dentro). Se outro processo
 * vivo já a travou, recusa: duas execuções ao mesmo tempo assinariam os mesmos passos.
 * Trava de um processo que morreu é retomada. Devolve a função que solta a trava.
 */
export function travarPasta(pasta: string): () => void {
  mkdirSync(pasta, { recursive: true });
  const arquivo = join(pasta, ".lock");
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const fd = openSync(arquivo, "wx");
      try {
        writeSync(fd, `${process.pid}\n`);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      return () => {
        try {
          if (readFileSync(arquivo, "utf8").trim() === String(process.pid)) rmSync(arquivo, { force: true });
        } catch {
          // já foi solta
        }
      };
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== "EEXIST") throw erro;
    }
    let dono = NaN;
    try {
      dono = Number(readFileSync(arquivo, "utf8").trim());
    } catch {
      continue; // soltaram entre o open e a leitura
    }
    if (Number.isSafeInteger(dono) && dono > 0 && processoVivo(dono)) {
      throw new Error(
        `outra execução do setup (processo ${dono}) está usando ${pasta}. Espere ela terminar; ` +
          "duas ao mesmo tempo assinariam os mesmos passos. Nada foi enviado.",
      );
    }
    rmSync(arquivo, { force: true }); // trava velha de um processo que já morreu
  }
  throw new Error(`não consegui travar a pasta ${pasta}. Nada foi enviado.`);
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
