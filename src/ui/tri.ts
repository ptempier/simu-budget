// Tri des tableaux : fonctions pures, partagées par tous les tableaux triables (composant Triable.tsx).

export type Sens = 1 | -1;
export interface EtatTri<C extends string = string> { col: C; sens: Sens }
/** Clé de tri d'une ligne : nombre, texte, ou rien (ligne sans valeur, rangée en bas dans les deux sens). */
export type CleTri = number | string | null | undefined;

const vide = (k: CleTri) => k === null || k === undefined || (typeof k === "number" && Number.isNaN(k));

/** Tri stable ; textes comparés à la française ; les lignes sans valeur restent en bas dans les deux sens. */
export function trier<T>(lignes: readonly T[], cle: (l: T) => CleTri, sens: Sens): T[] {
  return lignes
    .map((l, i) => ({ l, i, k: cle(l) }))
    .sort((a, b) => {
      const va = vide(a.k), vb = vide(b.k);
      if (va || vb) return va && vb ? a.i - b.i : va ? 1 : -1;
      const d = typeof a.k === "number" && typeof b.k === "number"
        ? a.k - b.k
        : String(a.k).localeCompare(String(b.k), "fr", { numeric: true, sensitivity: "base" });
      return d !== 0 ? sens * d : a.i - b.i;
    })
    .map((x) => x.l);
}

/** Clic sur un en-tête : 1er clic croissant, 2e décroissant, 3e retour à l'ordre d'origine. */
export function triSuivant<C extends string>(t: EtatTri<C> | null, col: C): EtatTri<C> | null {
  if (!t || t.col !== col) return { col, sens: 1 };
  return t.sens === 1 ? { col, sens: -1 } : null;
}
