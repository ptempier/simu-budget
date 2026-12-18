import { useState, type ReactNode } from "react";
import { trier, triSuivant, type CleTri, type EtatTri } from "../tri";

/** État de tri d'un tableau : colonne et sens, et application aux lignes. */
export function useTri<C extends string = string>() {
  const [tri, setTri] = useState<EtatTri<C> | null>(null);
  const cliquer = (col: C) => setTri((t) => triSuivant(t, col));
  /** Lignes triées selon la colonne choisie (ordre d'origine sans tri). */
  const appliquer = <T,>(lignes: readonly T[], cle: (col: C, l: T) => CleTri): T[] =>
    tri ? trier(lignes, (l) => cle(tri.col, l), tri.sens) : [...lignes];
  return { tri, cliquer, appliquer };
}

export type Tri<C extends string = string> = ReturnType<typeof useTri<C>>;

interface Props<C extends string> {
  t: Tri<C>;
  col: C;
  children: ReactNode;
  /** Explication de la colonne (infobulle). */
  aide?: string;
  className?: string;
}

/**
 * En-tête de colonne triable : un bouton (joignable au clavier), une flèche visible (↕, ▲, ▼)
 * et aria-sort sur la colonne triée.
 */
export function ThTri<C extends string>({ t, col, children, aide, className }: Props<C>) {
  const actif = t.tri?.col === col ? t.tri : null;
  return (
    <th scope="col" className={`triable${className ? ` ${className}` : ""}`} title={aide}
      aria-sort={actif ? (actif.sens === 1 ? "ascending" : "descending") : undefined}>
      <button type="button" onClick={() => t.cliquer(col)}
        title={`${aide ? `${aide}. ` : ""}Trier (cliquer encore pour inverser, une troisième fois pour revenir à l'ordre d'origine)`}>
        {children}<span className="fleche" aria-hidden="true">{actif ? (actif.sens === 1 ? " ▲" : " ▼") : " ↕"}</span>
      </button>
    </th>
  );
}
