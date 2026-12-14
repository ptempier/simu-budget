import type { Params, ParamDef, PosteDepense, PosteRecette, YearContext } from "../types";
import { POSTES_DEPENSES, POSTES_RECETTES } from "../types";

/** Montée en charge linéaire : 1/duree la 1re année, 100 % au bout de `duree` ans. */
export function rampe(k: number, duree: number): number {
  if (k < 0) return 0;
  if (duree <= 1) return 1;
  return Math.min(1, (k + 1) / duree);
}

export function num(p: Params, id: string): number {
  const v = p[id];
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) throw new Error(`Paramètre « ${id} » invalide : ${String(v)}`);
  return n;
}

export function str(p: Params, id: string): string {
  return String(p[id]);
}

export const LABELS_RECETTES: Record<PosteRecette, string> = {
  tva: "TVA",
  ir: "Impôt sur le revenu",
  is: "Impôt sur les sociétés",
  csg: "CSG",
  cotisations: "Cotisations sociales",
  autresImpots: "Autres impôts et taxes",
  autresRecettes: "Autres recettes (non fiscales)",
};

export const LABELS_DEPENSES: Record<PosteDepense, string> = {
  retraites: "Retraites",
  sante: "Santé (ONDAM)",
  chomage: "Assurance chômage",
  defense: "Défense",
  ukraine: "Soutien à l'Ukraine",
  aideInternationale: "Aide publique au développement",
  ame: "Aide médicale d'État",
  social: "Prestations sociales (mesures)",
  fonctionPublique: "Fonction publique (mesures)",
  autres: "Autres dépenses",
};

export const optionsRecettes = (): ParamDef["options"] =>
  POSTES_RECETTES.map((v) => ({ valeur: v, label: LABELS_RECETTES[v] }));
export const optionsDepenses = (): ParamDef["options"] =>
  POSTES_DEPENSES.map((v) => ({ valeur: v, label: LABELS_DEPENSES[v] }));

/** Interpolation linéaire de y(x) sur une grille croissante, bornée aux extrémités. */
export function interpoler(xs: number[], ys: number[], x: number): number {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]) {
      const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
      return ys[i - 1] + t * (ys[i] - ys[i - 1]);
    }
  }
  return ys[ys.length - 1];
}

/**
 * Ramène un montant exprimé en euros de l'année `anneeEuros` en euros de l'année de base (avant indexation par `ctx.scale`).
 * Sans échelle fournie (tests unitaires) ou pour l'année de base, le montant est inchangé.
 */
export function conversionEuros(montant: number, anneeEuros: number, ctx: Pick<YearContext, "echelleDe">): number {
  return ctx.echelleDe ? montant / ctx.echelleDe(anneeEuros) : montant;
}
