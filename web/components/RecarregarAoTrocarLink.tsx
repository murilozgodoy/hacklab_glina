"use client";

import { useEffect } from "react";
import { trocaPedeRecarga } from "@/lib/link-novo";

/**
 * Em /provar, /verificar e /pedir: se um link novo for aberto na mesma aba (só o "#" muda), recarrega
 * a página, para a tela ler o pedido, o comprovante ou o preenchimento novo. Âncoras da página não recarregam.
 */
export function RecarregarAoTrocarLink() {
  useEffect(() => {
    const aoTrocar = () => {
      if (trocaPedeRecarga(window.location.hash, (id) => document.getElementById(id) !== null)) window.location.reload();
    };
    window.addEventListener("hashchange", aoTrocar);
    return () => window.removeEventListener("hashchange", aoTrocar);
  }, []);
  return null;
}
