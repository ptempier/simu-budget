import type { Baseline, FamilleNonCalcule, Hypotheses, MeasureInstance, Projection, Services } from "./types";
import { comparerAnnonces, typeChiffre, type TypeChiffre } from "./annonces";

/**
 * Périmètre d'un programme pour une comparaison équitable :
 * - "publie" : le programme tel que publié (mesures actives par défaut) ;
 * - "calcule-reconstitue" : mesures calculées et reconstituées, sans les montants non calculés (recettes ou dépenses ciblées saisies telles quelles) ;
 * - "calcule" : seulement les mesures dont les paramètres publiés sont appliqués à une assiette.
 * `enveloppes` active en plus les objectifs globaux non ventilés (désactivés par défaut) ; ils sont non calculés,
 * donc sans effet hors du périmètre "publie".
 */
export type Perimetre = "publie" | "calcule-reconstitue" | "calcule";

export const LABELS_PERIMETRE: Record<Perimetre, string> = {
  publie: "Tel que publié",
  "calcule-reconstitue": "Calculées + reconstituées",
  calcule: "Mesures calculées seulement",
};

const GARDES: Record<Perimetre, (t: TypeChiffre) => boolean> = {
  publie: () => true,
  "calcule-reconstitue": (t) => t !== "non-calcule",
  calcule: (t) => t === "calcule" || t === "non-simule",
};

export function appliquerPerimetre(mesures: MeasureInstance[], perimetre: Perimetre, enveloppes = false): MeasureInstance[] {
  return mesures.map((m) => {
    const actif = (m.enabled || (enveloppes && m.enveloppe === true)) && GARDES[perimetre](typeChiffre(m));
    return actif === m.enabled ? m : { ...m, enabled: actif };
  });
}

export interface RepartitionChiffres {
  /** Somme des effets directs en valeur absolue (Md€ de l'année de base), par nature de chiffre. */
  parType: Record<Exclude<TypeChiffre, "non-simule">, number>;
  total: number;
  /** Effet des montants non calculés, ventilé par famille (« inconnu » : ligne non étiquetée, ex. mesure ajoutée). */
  parFamille: Record<FamilleNonCalcule | "inconnu", number>;
  partNonCalculee: number; // fraction 0-1
  partCalculee: number;
}

/** Part de l'effet direct des mesures actives qui vient de montants non calculés (repris de l'annonce), à la fin du quinquennat. */
export function repartitionChiffres(baseline: Baseline, mesures: MeasureInstance[], hyp: Hypotheses, services: Services = {}): RepartitionChiffres {
  const parType = { calcule: 0, reconstitue: 0, "non-calcule": 0 };
  const parFamille = { "a-calculer": 0, "montant-fixe": 0, "non-calculable": 0, inconnu: 0 };
  const actives = mesures.filter((m) => m.enabled);
  if (actives.length) {
    for (const l of comparerAnnonces(baseline, actives, hyp, services).lignes) {
      if (l.type === "non-simule" || l.simule === null) continue;
      parType[l.type] += Math.abs(l.simule);
      if (l.type === "non-calcule") parFamille[l.famille ?? "inconnu"] += Math.abs(l.simule);
    }
  }
  const total = parType.calcule + parType.reconstitue + parType["non-calcule"];
  return { parType, parFamille, total, partNonCalculee: total ? parType["non-calcule"] / total : 0, partCalculee: total ? parType.calcule / total : 0 };
}

export interface BouleDeNeige {
  annee: number;
  soldePrimaire: number; // % du PIB, + = excédent
  soldeStabilisant: number; // solde primaire qui stabiliserait la dette (% du PIB)
  tauxApparent: number; // %
  croissanceNominale: number; // %
}

/**
 * Effet « boule de neige » : la dette (en % du PIB) est stable quand le solde primaire vaut
 * d(t−1) × (i − g) / (1 + g), avec i le taux apparent de la dette et g la croissance nominale.
 * Si i > g, il faut un excédent primaire ; sinon la dette monte même à solde primaire nul.
 */
export function bouleDeNeige(proj: Projection, annee: number): BouleDeNeige | null {
  const k = proj.annees.findIndex((y) => y.annee === annee);
  if (k < 1) return null;
  const y = proj.annees[k];
  const prec = proj.annees[k - 1];
  const g = y.pib / prec.pib - 1;
  const i = y.tauxApparent;
  return {
    annee,
    soldePrimaire: ((y.solde + y.interets) / y.pib) * 100,
    soldeStabilisant: (prec.dettePct * (i - g)) / (1 + g),
    tauxApparent: i * 100,
    croissanceNominale: g * 100,
  };
}
