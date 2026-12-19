// Onglet Population : lignes de la grille et filtres de la liste des ménages. Module pur (sans React), testé dans tests/population.test.ts.
import type { MenagesDetail } from "../engine/types";

/** Lignes de la grille : 11 types détaillés du précalcul, ou les 5 types de l'Insee. */
export type Lignes = "detail" | "insee";
export const TYPES_INSEE = ["Homme seul", "Femme seule", "Couple sans enfant", "Couple avec enfants", "Famille monoparentale"];

/** Codes du précalcul (colonne « lien » des personnes, ordre de `m.liens`). */
const LIEN_REFERENCE = 0;
const LIEN_CONJOINT = 1;
/** Sexe : 1 homme, 2 femme (recensement). */
const HOMME = 1;
/** Dernier type détaillé de chaque type de l'Insee (personnes seules, couples sans enfant, couples avec enfants ; au-delà, parents isolés). */
const DERNIER_SEUL = 1;
const DERNIER_COUPLE_SANS_ENFANT = 3;
const DERNIER_COUPLE_AVEC_ENFANTS = 7;

/** Ligne de la grille d'un ménage : son type détaillé, ou l'un des 5 types de l'Insee (sexe de la personne seule). */
export function ligneDe(m: MenagesDetail, i: number, lignes: Lignes): number {
  const t = m.type[i];
  if (lignes === "detail") return t;
  if (t <= DERNIER_SEUL) return m.personnes.sexe[m.debut[i]] === HOMME ? 0 : 1;
  if (t <= DERNIER_COUPLE_SANS_ENFANT) return 2;
  if (t <= DERNIER_COUPLE_AVEC_ENFANTS) return 3;
  return 4;
}

/** Personnes du ménage i (indices dans les colonnes de personnes). */
export function personnesDe(m: MenagesDetail, i: number): number[] {
  const fin = i + 1 < m.debut.length ? m.debut[i + 1] : m.personnes.lien.length;
  return Array.from({ length: fin - m.debut[i] }, (_, k) => m.debut[i] + k);
}

/** Âge de la personne de référence du ménage (à défaut, du plus âgé des adultes). */
export function ageReference(m: MenagesDetail, i: number): number {
  const ps = personnesDe(m, i);
  const ref = ps.find((k) => m.personnes.lien[k] === LIEN_REFERENCE);
  if (ref !== undefined) return m.personnes.age[ref];
  const adultes = ps.filter((k) => m.personnes.lien[k] <= LIEN_CONJOINT);
  return Math.max(...(adultes.length ? adultes : ps).map((k) => m.personnes.age[k]));
}

/** Tranches d'âge de la personne de référence (bornes incluses). */
export const TRANCHES_AGE = [
  { id: "moins-30", label: "moins de 30 ans", min: 0, max: 29 },
  { id: "30-44", label: "30 à 44 ans", min: 30, max: 44 },
  { id: "45-59", label: "45 à 59 ans", min: 45, max: 59 },
  { id: "60-74", label: "60 à 74 ans", min: 60, max: 74 },
  { id: "75-plus", label: "75 ans ou plus", min: 75, max: Number.POSITIVE_INFINITY },
] as const;
export type TrancheAge = (typeof TRANCHES_AGE)[number]["id"];

/** Statut d'occupation regroupé : locataires du privé (vide ou meublé) ensemble. */
export const OCCUPATIONS = [
  { id: "proprietaire", label: "propriétaires", statuts: ["proprietaire"] },
  { id: "locataire-hlm", label: "locataires HLM", statuts: ["locataire_hlm"] },
  { id: "locataire-prive", label: "locataires du privé (vide ou meublé)", statuts: ["locataire_vide", "locataire_meuble"] },
  { id: "loge-gratuitement", label: "logés gratuitement", statuts: ["loge_gratuitement"] },
] as const;
export type Occupation = (typeof OCCUPATIONS)[number]["id"];

export function occupationDe(m: MenagesDetail, i: number): Occupation | null {
  const s = m.statutsLogement[m.logement[i]];
  return OCCUPATIONS.find((o) => (o.statuts as readonly string[]).includes(s))?.id ?? null;
}

/** Filtres de la liste ; null : pas de filtre. Type et décile sont aussi ceux de la case choisie dans la grille. */
export interface Filtres {
  type: number | null;
  decile: number | null;
  age: TrancheAge | null;
  occupation: Occupation | null;
}
export const SANS_FILTRE: Filtres = { type: null, decile: null, age: null, occupation: null };

export const filtreActif = (f: Filtres): boolean => Object.values(f).some((v) => v !== null);

/** Ménages qui passent les filtres, du niveau de vie le plus bas au plus haut. */
export function filtrerMenages(m: MenagesDetail, f: Filtres, lignes: Lignes): number[] {
  const tranche = f.age ? TRANCHES_AGE.find((t) => t.id === f.age)! : null;
  const r: number[] = [];
  for (let i = 0; i < m.poids.length; i++) {
    if (f.decile !== null && m.decile[i] !== f.decile) continue;
    if (f.type !== null && ligneDe(m, i, lignes) !== f.type) continue;
    if (f.occupation !== null && occupationDe(m, i) !== f.occupation) continue;
    if (tranche) {
      const a = ageReference(m, i);
      if (a < tranche.min || a > tranche.max) continue;
    }
    r.push(i);
  }
  // Par niveau de vie, pas par poids : le calage donne des poids plus faibles aux locataires du privé (plus nombreux
  // au recensement de 2021 qu'en 2023), qu'un tri par poids repoussait hors des premiers ménages affichés.
  return r.sort((a, b) => m.niveauVie[a] - m.niveauVie[b]);
}
