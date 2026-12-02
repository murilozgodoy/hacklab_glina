import type { ReactNode } from "react";

// Topo de cada tela (sistema visual de 02/12, v3): título e uma frase. A Lina aparece num lugar
// só, no topo da página inicial (grande), sempre ao lado do texto e nunca por cima dele.
// Imagens do kit oficial (web/public/lina/ORIGEM.txt), sem mudar proporções nem cores.
export type Pose = "ola" | "cofrinho" | "comparando" | "alerta" | "explicando" | "prancheta";

export function Palco({ pose, grande = false, children }: { pose: Pose; grande?: boolean; children: ReactNode }) {
  return (
    <header className={`palco${grande ? " palco-grande" : ""}`}>
      <div className="palco-texto">{children}</div>
      {grande && (
        // eslint-disable-next-line @next/next/no-img-element -- imagem local pequena do kit
        <img className="palco-lina" src={`/lina/lina-${pose}.webp`} width={220} height={330} alt="" />
      )}
    </header>
  );
}
