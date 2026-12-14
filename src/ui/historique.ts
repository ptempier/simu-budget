import { HISTORIQUE, MENAGES_INSEE } from "../data";
import type { AnneeHistorique } from "../engine";

/** Années proposées pour le début des courbes (données observées avant l'année de base). */
export const DEBUTS = [2000, 2010, 2015, 2020, 2025] as const;
export type Debut = (typeof DEBUTS)[number];

export type CleObservee = "dettePct" | "deficitPct" | "chomage" | "depensesPct" | "recettesPct";

/** Valeur observée (Eurostat) d'une série pour une année, ou undefined. */
export function observe(cle: CleObservee, annee: number): number | undefined {
  const a: AnneeHistorique | undefined = HISTORIQUE.annees.find((x) => x.annee === annee);
  return a?.[cle];
}

/** Années observées à tracer, de `debut` à l'année de base exclue. */
export const anneesObservees = (debut: number, base: number) =>
  HISTORIQUE.annees.filter((a) => a.annee >= debut && a.annee < base).map((a) => a.annee);

export type CleMenages = "pouvoirAchatUc" | "rdbPct" | "inflation";

/**
 * Valeur observée (Insee) d'un indicateur des ménages : pouvoir d'achat par unité de consommation en indice
 * (100 = dernière année publiée, chaîné à partir des évolutions annuelles), revenu disponible en % du PIB (Eurostat),
 * hausse des prix de la consommation des ménages.
 */
export function observeMenages(cle: CleMenages, annee: number): number | undefined {
  const a = MENAGES_INSEE.annees.find((x) => x.annee === annee);
  if (!a) return undefined;
  if (cle === "inflation") return a.prixConso;
  if (cle === "rdbPct") {
    const pib = HISTORIQUE.annees.find((x) => x.annee === annee)?.pib;
    return pib ? (a.rdb / pib) * 100 : undefined;
  }
  let indice = 100;
  for (const b of [...MENAGES_INSEE.annees].reverse()) {
    if (b.annee === annee) return indice;
    indice /= 1 + b.pouvoirAchatUc / 100;
  }
  return undefined;
}
