import type { Baseline, Hypotheses, Points, Projection, Source } from "./types";
import { POSTES_DEPENSES, POSTES_RECETTES } from "./types";
import { project } from "./projection";

/** Une année observée (Md€ courants, % du PIB, %). */
export interface AnneeHistorique {
  annee: number;
  pib: number;
  croissanceReelle: number;
  deflateur: number;
  dette: number;
  solde: number;
  interets: number;
  recettes: number;
  depenses: number;
  dettePct: number;
  deficitPct: number;
  interetsPct: number;
  recettesPct: number;
  depensesPct: number;
  chomage?: number;
  taux10ans?: number;
  vieillessePct?: number;
}

export interface Historique {
  description: string;
  sources: Record<string, Source>;
  annees: AnneeHistorique[];
}

/** Solde primaire observé (% du PIB) : solde public + intérêts versés. */
export const soldePrimairePct = (a: AnneeHistorique) => ((a.solde + a.interets) / a.pib) * 100;

/** Ajustement stock-flux observé (% du PIB) : variation de la dette que le déficit n'explique pas (trésorerie, prêts, primes d'émission…). */
export function stockFluxPct(h: Historique, annee: number): number {
  const a = h.annees.find((x) => x.annee === annee)!;
  const p = h.annees.find((x) => x.annee === annee - 1)!;
  return ((a.dette - p.dette + a.solde) / a.pib) * 100;
}

/**
 * Année de départ construite sur les comptes observés. Les totaux sont observés ; leur ventilation par poste reprend la
 * structure de l'année de base du simulateur (elle n'influe pas sur le rejeu : seuls les totaux comptent sans mesure).
 * Le vieillissement est neutralisé : les dépenses suivent le PIB et le solde primaire est imposé chaque année.
 */
export function baselineHistorique(h: Historique, annee: number, structure: Baseline): Baseline {
  const a = h.annees.find((x) => x.annee === annee);
  const p = h.annees.find((x) => x.annee === annee - 1);
  if (!a || !p) throw new Error(`Année ${annee} absente de l'historique (ou année précédente manquante)`);
  const totR = POSTES_RECETTES.reduce((s, k) => s + structure.recettes[k], 0);
  const totD = POSTES_DEPENSES.reduce((s, k) => s + structure.depenses[k], 0);
  const primaires = a.depenses - a.interets;
  const recettes = Object.fromEntries(POSTES_RECETTES.map((k) => [k, (structure.recettes[k] / totR) * a.recettes])) as Baseline["recettes"];
  const depenses = Object.fromEntries(POSTES_DEPENSES.map((k) => [k, (structure.depenses[k] / totD) * primaires])) as Baseline["depenses"];
  const plat: Points = [{ annee, valeur: 0 }];
  const chomage = a.chomage ?? h.annees.find((x) => x.chomage !== undefined)!.chomage!;
  return {
    annee,
    pib: a.pib,
    dette: a.dette,
    dettePrecedente: p.dette,
    interets: a.interets,
    chomage,
    recettes,
    depenses,
    retraitesPctPib: [{ annee, valeur: (depenses.retraites / a.pib) * 100 }],
    menages: structure.menages,
    trajectoire: {
      croissancePotentielle: h.annees.filter((x) => x.annee > annee).map((x) => ({ annee: x.annee, valeur: x.croissanceReelle })),
      ecartProduction: plat,
      anneeTauxLongTerme: annee + 30,
      santePctPib: plat,
      dependancePctPib: plat,
      educationPctPib: plat,
      inflation: h.annees.filter((x) => x.annee > annee).map((x) => ({ annee: x.annee, valeur: x.deflateur })),
      tauxMarche: h.annees.filter((x) => x.taux10ans !== undefined).map((x) => ({ annee: x.annee, valeur: x.taux10ans! })),
      previsions: h.annees
        .filter((x) => x.annee > annee)
        .map((x) => ({ annee: x.annee, soldePrimairePct: soldePrimairePct(x), ajustementStockFluxPct: stockFluxPct(h, x.annee) })),
    },
    sources: h.sources,
  };
}

/**
 * Rejeu de l'historique par le moteur : croissance, déflateur, taux à 10 ans, solde primaire et ajustement stock-flux
 * observés sont donnés ; le moteur calcule la charge d'intérêts (renouvellement de la dette), le déficit et la dette.
 * Aucun programme : seule la politique effectivement menée, résumée par le solde primaire observé.
 */
export function rejouerHistorique(h: Historique, debut: number, fin: number, hyp: Hypotheses, structure: Baseline): Projection {
  const base = baselineHistorique(h, debut, structure);
  // Les taux observés contiennent déjà la prime de risque : pas de prime supplémentaire.
  const hRejeu: Hypotheses = { ...hyp, sensibiliteTauxDette: 0, ajustementCroissance: 0, anneeDebut: fin + 1 };
  return project(base, { mesures: [], hyp: hRejeu }, fin - debut);
}
