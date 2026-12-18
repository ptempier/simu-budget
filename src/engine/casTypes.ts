import type { MeasureInstance, ParametresMenages, Source, YearResult } from "./types";
import type { MicrosimIR, Population } from "./microsim";
import { appliquerReforme, calculIR } from "./microsim";
import { num, rampe, str } from "./measures/_util";
import { interpoler } from "./measures/plafond-aides";
import { reformeIR } from "./measures/ir-bareme";

/**
 * Cas types de ménages : budget annuel 2025 calculé par OpenFisca-France (precalc/cas_types.py), puis effet d'un
 * programme sur ce budget. Effets statiques, en euros 2025 : ni rétroactions macroéconomiques, ni comportements.
 */

/** Budget annuel d'un ménage (€), sorties d'OpenFisca. impotRevenu : + = payé. */
export interface BudgetCas {
  salaireBrut: number;
  salaireNet: number;
  retraiteBrute: number;
  retraiteNette: number;
  salaireImposable: number;
  retraiteImposable: number;
  impotRevenu: number;
  revenuDisponible: number;
  rsa: number;
  ppa: number;
  aide_logement: number;
  af: number;
  cf: number;
  asf: number;
  paje_base: number;
  aspa: number;
  ars: number;
}

export interface CasType {
  id: string;
  label: string;
  adultes: number;
  enfants: number; // tous de moins de 14 ans dans les cas fournis
  logement: string;
  loyer: number;
  auSmic: boolean;
  base: BudgetCas;
  /** Budget pour un salaire relevé de `hausse` (fraction), pour les profils au SMIC. */
  grilleSmic: (BudgetCas & { hausse: number })[];
}

export interface DonneesCasTypes {
  annee: number;
  openfisca: string;
  smicBrut: number;
  sources: Source[];
  cas: CasType[];
}

export interface QuintileConso {
  q: number;
  revenuNetUc: number;
  consommationUc: number;
  tauxEpargne: number; // % du revenu disponible net
  partAlimentation: number; // % de la consommation
  partRestaurationHotels: number;
  partTransports: number;
  partLogementEnergie: number;
}

export interface DonneesConsoQuintiles {
  annee: number;
  source: Source;
  note: string;
  quintiles: QuintileConso[];
  tauxEpargneEnsemble: number;
}

/** Comment l'effet d'une mesure sur un ménage est obtenu. */
export type MethodeCas =
  | "cas" // calculé sur le budget du ménage (barème, taux, montant de sa prestation)
  | "conso" // hausse ou baisse des prix, au prorata de la consommation du ménage
  | "moyenne"; // effet national sur le revenu des ménages, réparti également entre tous les ménages

export interface LigneCas {
  uid: string;
  label: string;
  template: string;
  methode: MethodeCas;
  /** €/an, euros 2025 : + = revenu en plus ou prix en moins pour le ménage. */
  montant: number;
}

export interface ResultatCas {
  cas: CasType;
  uc: number;
  quintile: number;
  /** Consommation annuelle estimée (€) : revenu disponible × (1 − taux d'épargne du quintile, borné à 0). */
  consommation: number;
  /** Revenu disponible de référence (€/an, législation 2025). */
  reference: number;
  lignes: LigneCas[];
  /** Somme des effets calculés pour ce ménage (méthodes « cas » et « conso »). */
  effetCalcule: number;
  /** Effets nationaux non répartis, en moyenne par ménage (méthode « moyenne »). */
  effetMoyen: number;
}

export interface ResultatCasTypes {
  annee: number;
  resultats: ResultatCas[];
  /** Montants que l'on ne sait pas attribuer aux ménages (autres impôts ou recettes saisis sans module), Md€ 2025. */
  nonAttribues: { uid: string; label: string; montant: number }[];
}

/** SMIC net mensuel 2025 : base du plafond des aides (mesure plafond-aides). */
export const SMIC_NET_2025 = 1426.3;
/** Assiette de la CSG sur les revenus d'activité : 98,25 % du brut (abattement pour frais professionnels). */
const ASSIETTE_CSG_ACTIVITE = 0.9825;
/** Prélèvements sur les pensions au taux plein (CSG 8,3 % + CRDS 0,5 % + CASA 0,3 %) : seuil pour le taux plein. */
const PRELEVEMENTS_PENSION_TAUX_PLEIN = 0.091;

/** Modèles dont l'effet est calculé sur le budget du ménage plutôt que réparti en moyenne. */
export const MODELES_CAS = [
  "ir-bareme", "ir-variation", "csg-taux", "cotisation-salaires", "smic", "retraite-indexation", "aides-logement", "aides-logement-loyer", "plafond-aides",
] as const;

const PRESTATIONS_PLAFOND: Record<string, (keyof BudgetCas)[]> = {
  "avec-famille": ["rsa", "ppa", "aide_logement", "af", "cf", "asf", "paje_base", "ars"],
  "minima-logement": ["rsa", "ppa", "aide_logement"],
};

/** Unités de consommation (échelle de l'OCDE modifiée ; enfants de moins de 14 ans). */
export function unitesConsommation(c: CasType): number {
  return 1 + 0.5 * (c.adultes - 1) + 0.3 * c.enfants;
}

/**
 * Quintile approché : revenu disponible par UC comparé aux milieux entre les moyennes des quintiles (comptes nationaux
 * distribués, revalorisés de `facteurPrix`). Le concept des comptes nationaux est plus large (loyers imputés…) : les
 * ménages sont plutôt classés un peu bas.
 */
export function quintileDe(revenuUc: number, q: DonneesConsoQuintiles, facteurPrix: number): QuintileConso {
  const qs = q.quintiles;
  for (let i = 0; i < qs.length - 1; i++) {
    if (revenuUc < ((qs[i].revenuNetUc + qs[i + 1].revenuNetUc) / 2) * facteurPrix) return qs[i];
  }
  return qs[qs.length - 1];
}

/** Hausse cumulée des prix entre la fin de l'année `de` et la fin de l'année `a`, d'après des taux annuels en %. */
export function facteurInflation(taux: { annee: number; prixConso: number }[], de: number, a: number): number {
  let f = 1;
  for (let an = de + 1; an <= a; an++) {
    const t = taux.find((x) => x.annee === an);
    if (!t) throw new Error(`Inflation ${an} absente`);
    f *= 1 + t.prixConso / 100;
  }
  return f;
}

/** Nombre de parts fiscales. */
export function partsFiscales(c: CasType): number {
  const base = c.adultes >= 2 ? 2 : 1;
  const enfants = Math.min(2, c.enfants) * 0.5 + Math.max(0, c.enfants - 2);
  const parentIsole = c.adultes === 1 && c.enfants > 0 ? 0.5 : 0;
  return base + enfants + parentIsole;
}

/** Impôt sur le revenu du foyer (€) par le moteur, pour une réforme du barème (législation de base si absente). */
export function impotCas(c: CasType, ir: MicrosimIR, reforme?: ReturnType<typeof reformeIR>): number {
  const b = c.base;
  const couple = c.adultes >= 2;
  const retraites = b.retraiteBrute > 0 && b.salaireBrut === 0;
  const pop: Population = {
    n: 1, bandes: [], bande: new Uint8Array(1), profil: new Uint8Array(1),
    age65: Uint8Array.of(retraites ? c.adultes : 0), partPensions: Float64Array.of(retraites ? 1 : 0), poids: Float64Array.of(1),
    parts: Float64Array.of(partsFiscales(c)), couple: Uint8Array.of(couple ? 1 : 0),
    parentIsole: Uint8Array.of(!couple && c.enfants > 0 ? 1 : 0), enfants: Uint8Array.of(c.enfants),
    rfr: new Float64Array(1), salaires: Float64Array.of(b.salaireImposable), pensions: Float64Array.of(b.retraiteImposable),
    autresRevenus: new Float64Array(1), capitaux: new Float64Array(1), horsBareme: new Float64Array(1), rici: new Float64Array(1),
  };
  let leg = ir.legislation;
  if (reforme) {
    const v = reforme.variante ? ir.variantes.find((x) => x.id === reforme.variante) : undefined;
    leg = v ? appliquerReforme({ ...leg, bareme: v.bareme }, { ...reforme, taux: undefined }) : appliquerReforme(leg, reforme);
  }
  return calculIR(pop, leg).net[0];
}

/** Effet d'une mesure calculé sur le budget du ménage (€/an, + = gain), pour la k-ième année d'application. */
export function effetSurCas(template: string, p: Record<string, number | string>, k: number, c: CasType, ir?: MicrosimIR): number {
  const b = c.base;
  switch (template) {
    case "ir-bareme": {
      if (!ir) return 0;
      return impotCas(c, ir) - impotCas(c, ir, reformeIR(p));
    }
    case "ir-variation":
      return -b.impotRevenu * (num(p, "variationPct") / 100);
    case "csg-taux": {
      const r = rampe(k, num(p, "rampe"));
      // Taux de CSG du retraité, lu sur ses prélèvements (OpenFisca) : réduit 4,3 %, médian 7,4 %, plein 9,1 % (CRDS et CASA comprises).
      const prel = b.retraiteBrute > 0 ? (b.retraiteBrute - b.retraiteNette) / b.retraiteBrute : 0;
      const seuil = { tous: 0.02, "median-plein": 0.07, plein: PRELEVEMENTS_PENSION_TAUX_PLEIN - 1e-3 }[str(p, "pensions")] ?? 0.02;
      const csg = (num(p, "activite") / 100) * b.salaireBrut * ASSIETTE_CSG_ACTIVITE
        + (prel >= seuil ? (num(p, "remplacement") / 100) * b.retraiteBrute : 0);
      return -csg * r;
    }
    case "cotisation-salaires":
      return -(num(p, "taux") / 100) * b.salaireBrut * rampe(k, num(p, "rampe"));
    case "smic": {
      if (!c.auSmic || c.grilleSmic.length === 0) return 0;
      const h = (num(p, "hausse") / 100) * rampe(k, num(p, "anneesMontee"));
      const g = c.grilleSmic;
      return interpoler(g.map((x) => x.hausse), g.map((x) => x.revenuDisponible), h) - b.revenuDisponible;
    }
    case "retraite-indexation": {
      const n = Math.min(k + 1, num(p, "annees"));
      return b.retraiteNette * (Math.pow(1 + num(p, "ecartPts") / 100, n) - 1);
    }
    case "aides-logement":
      return b.aide_logement * (num(p, "variation") / 100) * rampe(k, num(p, "rampe"));
    case "aides-logement-loyer":
      return -Math.max(0, b.aide_logement - (num(p, "taux") / 100) * c.loyer * 12) * rampe(k, num(p, "rampe"));
    case "plafond-aides": {
      const champ = PRESTATIONS_PLAFOND[str(p, "perimetre")] ?? PRESTATIONS_PLAFOND["avec-famille"];
      const total = champ.reduce((s, v) => s + b[v], 0);
      const plafond = (num(p, "taux") / 100) * SMIC_NET_2025 * 12 * c.adultes;
      return -Math.max(0, total - plafond) * rampe(k, num(p, "rampe"));
    }
    default:
      return 0;
  }
}

/** Poids de la consommation du ménage touchée par une mesure de prix, relativement à la moyenne nationale. */
function poidsClasse(template: string, p: Record<string, number | string>, q: QuintileConso, d: DonneesConsoQuintiles): number {
  if (template !== "tva-produits") return 1;
  const cle = str(p, "classe") === "alimentation" ? "partAlimentation" : str(p, "classe") === "restauration" ? "partRestaurationHotels" : null;
  if (!cle) return 1;
  const tot = d.quintiles.reduce((s, x) => s + x.consommationUc, 0);
  const moyenne = d.quintiles.reduce((s, x) => s + x.consommationUc * x[cle], 0) / tot;
  return q[cle] / moyenne;
}

export interface EntreeCasTypes {
  donnees: DonneesCasTypes;
  quintiles: DonneesConsoQuintiles;
  /** Prix 2025 / prix de l'année des quintiles : revalorise les seuils de quintile. */
  facteurPrixQuintiles: number;
  /** Mesures du scénario, paramètres résolus (valeurs par défaut comprises). */
  mesures: (MeasureInstance & { params: Record<string, number | string> })[];
  anneeDebut: number;
  /** Année évaluée de la projection. */
  annee: YearResult;
  /** Nombre de ménages (pour la répartition moyenne). */
  nbMenages: number;
  /** Revenu et épargne des ménages de l'année de base (Baseline.menages). */
  menages: ParametresMenages;
  ir?: MicrosimIR;
}

export function evaluerCasTypes(e: EntreeCasTypes): ResultatCasTypes {
  const y = e.annee;
  const k = y.annee - e.anneeDebut;
  const deflateur = y.echelle; // Md€ courants → Md€ ramenés à l'économie de 2025
  const consoNationale = e.menages.rdb * (1 - e.menages.tauxEpargne / 100); // Md€ de l'année de base
  const actives = e.mesures.filter((m) => m.enabled);
  const nonAttribues = actives
    .filter((m) => y.menages.parMesure[m.uid]?.nonAttribue)
    .map((m) => ({ uid: m.uid, label: m.label, montant: y.menages.parMesure[m.uid].nonAttribue / deflateur }));

  const resultats = e.donnees.cas.map((c): ResultatCas => {
    const uc = unitesConsommation(c);
    const q = quintileDe(c.base.revenuDisponible / uc, e.quintiles, e.facteurPrixQuintiles);
    const consommation = c.base.revenuDisponible * (1 - Math.max(0, q.tauxEpargne) / 100);
    const lignes: LigneCas[] = [];
    const ajouter = (m: MeasureInstance, methode: MethodeCas, montant: number) => {
      if (Math.abs(montant) >= 0.005) lignes.push({ uid: m.uid, label: m.label, template: m.template, methode, montant });
    };
    if (k >= 0) {
      for (const m of actives) {
        const em = y.menages.parMesure[m.uid];
        if ((MODELES_CAS as readonly string[]).includes(m.template)) {
          ajouter(m, "cas", effetSurCas(m.template, m.params, k, c, e.ir));
          continue;
        }
        if (!em) continue;
        if (em.taxesConso) {
          const hausse = em.taxesConso / deflateur / consoNationale;
          ajouter(m, "conso", -hausse * consommation * poidsClasse(m.template, m.params, q, e.quintiles));
        }
        if (em.revenu) ajouter(m, "moyenne", ((em.revenu / deflateur) * 1e9) / e.nbMenages);
      }
    }
    const somme = (f: (l: LigneCas) => boolean) => lignes.filter(f).reduce((s, l) => s + l.montant, 0);
    return {
      cas: c, uc, quintile: q.q, consommation, reference: c.base.revenuDisponible, lignes,
      effetCalcule: somme((l) => l.methode !== "moyenne"),
      effetMoyen: somme((l) => l.methode === "moyenne"),
    };
  });
  return { annee: y.annee, resultats, nonAttribues };
}
