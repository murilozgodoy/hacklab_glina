"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import s from "./cota.module.css";

// A consulta de uma carteira, sempre à vista, no alto da página (02/12, pedido do Murilo):
// - o campo de endereço vem primeiro; as contas de exemplo, logo abaixo;
// - tocar numa conta de exemplo só põe o endereço dela no campo: quem consulta é o botão;
// - "Ver o extrato" troca o resultado na mesma página, sem recarregar.
// Sem JavaScript continua funcionando: o formulário é um GET comum e cada conta é um link.

export type ContaDeExemplo = { carteira: string; rotulo: string; curto: string };

export function BuscaCampo({
  locale,
  digitado,
  passo,
  idErro,
  temResposta,
  contas,
  textos,
}: {
  locale: string;
  digitado: string;
  /** passo de "Como a cota funciona" que a consulta deve continuar mostrando, se houver */
  passo: string | null;
  idErro: string | null;
  temResposta: boolean;
  contas: ContaDeExemplo[];
  textos: { resumo: string; rotulo: string; dica: string; botao: string; exemplos: string; ouEscolha: string };
}) {
  const router = useRouter();
  const [valor, setValor] = useState(digitado);
  const [pendente, iniciar] = useTransition();
  const botao = useRef<HTMLButtonElement>(null);
  const consultouAqui = useRef(false);

  // Depois de uma consulta, o campo mostra o endereço que a página está exibindo, e o resultado
  // entra na vista se tiver ficado para baixo.
  useEffect(() => {
    setValor(digitado);
    if (!consultouAqui.current) return;
    consultouAqui.current = false;
    const alvo = document.querySelector<HTMLElement>("[data-campo=resultado-da-consulta]");
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    alvo?.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "nearest" });
  }, [digitado, passo]);

  const destino = (carteira: string) => {
    const q = new URLSearchParams();
    if (carteira) q.set("carteira", carteira);
    if (passo) q.set("passo", passo);
    const texto = q.toString();
    return `/${locale}/cota${texto ? `?${texto}` : ""}`;
  };

  function consultar(evento: FormEvent) {
    evento.preventDefault();
    consultouAqui.current = true;
    iniciar(() => router.push(destino(valor.trim()), { scroll: false }));
  }

  function escolher(evento: MouseEvent, carteira: string) {
    // Clique com tecla (abrir em outra aba) continua sendo um link comum.
    if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.button !== 0) return;
    evento.preventDefault();
    setValor(carteira);
    botao.current?.focus({ preventScroll: true });
    botao.current?.scrollIntoView({ block: "nearest" });
  }

  const atual = valor.trim().toLowerCase();
  const corpo = (
    <>
      <form action={`/${locale}/cota`} method="get" role="search" onSubmit={consultar}>
        <label htmlFor="carteira">{textos.rotulo}</label>
        {!temResposta && (
          <p id="dica-carteira" className={s.dica}>
            {textos.dica}
          </p>
        )}
        <div className={s.campoLinha}>
          <input
            id="carteira"
            name="carteira"
            className={s.campo}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder="0x…"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={idErro ? "true" : undefined}
            aria-describedby={[temResposta ? null : "dica-carteira", idErro].filter(Boolean).join(" ") || undefined}
          />
          {passo && <input type="hidden" name="passo" value={passo} />}
          <button ref={botao} type="submit" className="botao botao-primario" aria-busy={pendente || undefined} data-acao="consultar">
            {textos.botao}
          </button>
        </div>
      </form>
      {contas.length > 0 && (
        <>
          <p className={s.exemplosTitulo} id="titulo-exemplos">
            {temResposta ? textos.exemplos : textos.ouEscolha}
          </p>
          <ul className={temResposta ? s.exemplos : s.exemplosGrade} aria-labelledby="titulo-exemplos">
            {contas.map((c) => (
              <li key={c.carteira}>
                <a
                  className="escolha"
                  href={destino(c.carteira)}
                  title={c.carteira}
                  aria-current={atual === c.carteira ? "true" : undefined}
                  data-conta={c.carteira}
                  onClick={(e) => escolher(e, c.carteira)}
                >
                  {temResposta ? c.curto : c.rotulo}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );

  // Com um resultado na tela, a consulta continua no alto e começa aberta; sem resultado, é a própria página.
  return temResposta ? (
    <details className={s.busca} open data-campo="consulta">
      <summary>{textos.resumo}</summary>
      <div className={s.buscaCorpo}>{corpo}</div>
    </details>
  ) : (
    <div className={s.buscaAberta} data-campo="consulta">
      {corpo}
    </div>
  );
}
