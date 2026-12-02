import type { ReactNode } from "react";

// Palco ("Lina conduz", 02/12): o topo de cada tela, em bloco sólido do jeans da Lina, com ela
// ao lado do que importa naquela tela. Sem hooks: serve a páginas do servidor e do cliente.
// Imagens do kit oficial (web/public/lina/ORIGEM.txt), sem mudar proporções nem cores.
export type Pose = "ola" | "cofrinho" | "comparando" | "alerta" | "explicando" | "prancheta";

export function Palco({ pose, grande = false, children }: { pose: Pose; grande?: boolean; children: ReactNode }) {
  return (
    <header className={`palco${grande ? " palco-grande" : ""}`}>
      <div className="palco-dentro">
        <div className="palco-texto">{children}</div>
        {/* eslint-disable-next-line @next/next/no-img-element -- imagem local pequena do kit */}
        <img
          className="palco-lina"
          src={`/lina/lina-${pose}.webp`}
          width={pose === "ola" ? 220 : 80}
          height={pose === "ola" ? 330 : 120}
          alt=""
        />
      </div>
    </header>
  );
}
