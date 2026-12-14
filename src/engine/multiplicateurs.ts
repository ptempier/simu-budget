import type { Source } from "./types";

/**
 * Multiplicateurs budgétaires dynamiques par type d'instrument (OFCE).
 * Effet sur le niveau du PIB, l'année 1 à 9 après une impulsion d'un point de PIB, selon l'écart de production (OG).
 * - demande : dépense primaire hors investissement, prélèvements sur les ménages (IR, CSG, patrimoine, TVA,
 *   cotisations salariées). Dépend du cycle et s'éteint quand l'économie est à son potentiel.
 * - offre : prélèvements sur les entreprises (IS, cotisations employeurs, impôts de production). Indépendant du cycle,
 *   faible au début, effet durable via l'investissement.
 * - investissement : investissement public. Effet de demande puis effet d'offre durable.
 * - structurel : pas de multiplicateur, la mesure calcule elle-même son effet sur l'emploi (élasticités publiées) ;
 *   évite de compter deux fois le même canal.
 */
export const INSTRUMENTS = ["demande", "offre", "investissement", "structurel"] as const;
export type Instrument = (typeof INSTRUMENTS)[number];

export const LABELS_INSTRUMENTS: Record<Instrument, string> = {
  demande: "Demande (dépenses courantes, impôts des ménages)",
  offre: "Offre (impôts et cotisations des entreprises)",
  investissement: "Investissement public",
  structurel: "Aucun multiplicateur : effet sur l'emploi calculé par la mesure elle-même",
};

export const SOURCE_MULTIPLICATEURS: Source = {
  titre: "R. Sampognaro, « Les effets de la politique budgétaire depuis 2008 dans six économies avancées », Revue de l'OFCE n° 155 (2018), annexe, tableaux A1 à A3",
  url: "https://www.ofce.fr/pdf/documents/prev/prev0418/23-155OFCE.pdf",
};

/** Lignes OG = 0, −0,25, …, −4 (tableau A1, mesures de demande). */
const DEMANDE: number[][] = [
  [0.6, 0.5, 0.4, 0.3, 0.1, 0.0, 0.0, 0.0, 0.0],
  [0.7, 0.6, 0.5, 0.4, 0.2, 0.1, 0.1, 0.1, 0.1],
  [0.7, 0.6, 0.5, 0.4, 0.2, 0.2, 0.1, 0.1, 0.1],
  [0.8, 0.7, 0.6, 0.5, 0.3, 0.2, 0.2, 0.2, 0.2],
  [0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.3, 0.3, 0.3],
  [0.9, 0.8, 0.7, 0.6, 0.4, 0.4, 0.4, 0.3, 0.3],
  [0.9, 0.8, 0.8, 0.7, 0.5, 0.5, 0.4, 0.4, 0.4],
  [1.0, 0.9, 0.8, 0.7, 0.6, 0.5, 0.5, 0.5, 0.4],
  [1.1, 1.0, 0.9, 0.8, 0.7, 0.6, 0.6, 0.6, 0.5],
  [1.1, 1.0, 0.9, 0.8, 0.7, 0.7, 0.6, 0.6, 0.6],
  [1.2, 1.1, 1.0, 0.9, 0.8, 0.8, 0.7, 0.7, 0.6],
  [1.2, 1.1, 1.1, 1.0, 0.9, 0.8, 0.8, 0.8, 0.7],
  [1.3, 1.2, 1.1, 1.0, 0.9, 0.9, 0.9, 0.8, 0.8],
  [1.3, 1.3, 1.2, 1.1, 1.0, 1.0, 0.9, 0.9, 0.8],
  [1.4, 1.3, 1.2, 1.2, 1.1, 1.1, 1.0, 1.0, 0.9],
  [1.4, 1.4, 1.3, 1.2, 1.1, 1.1, 1.1, 1.0, 0.9],
  [1.5, 1.4, 1.4, 1.3, 1.2, 1.2, 1.2, 1.1, 1.0],
];

/** Tableau A2 : identique quel que soit l'écart de production. */
const OFFRE: number[] = [0.3, 0.5, 0.7, 0.5, 0.3, 0.2, 0.2, 0.2, 0.2];

/** Lignes OG = 0, −0,25, …, −4 (tableau A3, investissement public). */
const INVESTISSEMENT: number[][] = [
  [0.7, 0.7, 0.7, 0.7, 0.6, 0.5, 0.5, 0.5, 0.5],
  [0.8, 0.8, 0.8, 0.8, 0.7, 0.6, 0.6, 0.6, 0.6],
  [0.8, 0.8, 0.8, 0.8, 0.7, 0.7, 0.6, 0.6, 0.6],
  [0.9, 0.9, 0.9, 0.9, 0.8, 0.7, 0.7, 0.7, 0.7],
  [0.9, 0.9, 0.9, 0.9, 0.9, 0.8, 0.8, 0.8, 0.8],
  [1.0, 1.0, 1.0, 1.0, 0.9, 0.9, 0.9, 0.8, 0.8],
  [1.0, 1.0, 1.1, 1.1, 1.0, 1.0, 0.9, 0.9, 0.9],
  [1.1, 1.1, 1.1, 1.1, 1.1, 1.0, 1.0, 1.0, 0.9],
  [1.2, 1.2, 1.2, 1.2, 1.2, 1.1, 1.1, 1.1, 1.0],
  [1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.1, 1.1, 1.1],
  [1.3, 1.3, 1.3, 1.3, 1.3, 1.3, 1.2, 1.2, 1.1],
  [1.3, 1.3, 1.4, 1.4, 1.4, 1.3, 1.3, 1.3, 1.2],
  [1.4, 1.4, 1.4, 1.4, 1.4, 1.4, 1.4, 1.3, 1.3],
  [1.4, 1.5, 1.5, 1.5, 1.5, 1.5, 1.4, 1.4, 1.3],
  [1.5, 1.5, 1.5, 1.6, 1.6, 1.6, 1.5, 1.5, 1.4],
  [1.5, 1.6, 1.6, 1.6, 1.6, 1.6, 1.6, 1.5, 1.4],
  [1.6, 1.6, 1.7, 1.7, 1.7, 1.7, 1.7, 1.6, 1.5],
];

/** Interpole entre les lignes du tableau (pas de 0,25 point d'écart de production). */
function ligne(table: number[][], ecartProduction: number): number[] {
  const x = Math.min(4, Math.max(0, -ecartProduction)) / 0.25;
  const i = Math.min(table.length - 2, Math.floor(x));
  const f = x - i;
  return table[i].map((v, j) => v * (1 - f) + table[i + 1][j] * f);
}

/**
 * Multiplicateur de l'instrument `k` années après l'impulsion (k = 0 : l'année même).
 * Au-delà de 9 ans, la dernière valeur est conservée.
 */
export function multiplicateur(instrument: Instrument, ecartProduction: number, k: number): number {
  if (k < 0) return 0;
  if (instrument === "structurel") return 0;
  const serie = instrument === "offre" ? OFFRE : ligne(instrument === "demande" ? DEMANDE : INVESTISSEMENT, ecartProduction);
  return serie[Math.min(k, serie.length - 1)];
}
