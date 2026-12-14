import { useEffect, useState } from "react";

/** Vrai sur un écran étroit (téléphone) : les graphiques réduisent alors la colonne des libellés. */
export function useEtroit(seuil = 640): boolean {
  const [etroit, setEtroit] = useState(() => typeof window !== "undefined" && window.innerWidth < seuil);
  useEffect(() => {
    const maj = () => setEtroit(window.innerWidth < seuil);
    window.addEventListener("resize", maj);
    return () => window.removeEventListener("resize", maj);
  }, [seuil]);
  return etroit;
}

/** Coupe un libellé trop long pour la colonne des libellés d'un graphique. */
export const couper = (texte: string, max: number) => (texte.length > max ? `${texte.slice(0, max - 1)}…` : texte);
