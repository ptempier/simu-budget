import type { Hypotheses } from "./types";

/**
 * Jeux d'hypothèses. Les multiplicateurs restent identiques dans les trois jeux :
 * il favoriserait sinon mécaniquement les programmes de relance ou de rigueur.
 * La croissance suit le profil de croissance potentielle de la Commission (DSM 2025 puis Ageing Report 2024),
 * décalé de ±0,3 point par an dans les jeux prudent et optimiste.
 * Les écarts portent sur la conjoncture (croissance, taux) et sur la crédibilité
 * des chiffrages (recettes nouvelles, économies), appliquée à tous les programmes.
 */
const commun = {
  inflation: 2, // déflateur du PIB : cible de la BCE, retenue par la Commission à long terme (DSM 2025, Ageing Report 2024)
  maturiteMoyenne: 8.5,
  seuilDette: 120,
  macroActif: true,
  ecartProduction: 0, // sous-activité en plus de l'écart de production de la référence (multiplicateurs OFCE, Revue de l'OFCE n° 155)
  multiplicateurEchelle: 1,
  okun: 0.5,
  coutPointChomage: 5.9, // 45,3 Md€ (Unédic 2025) / 7,7 pts
  anneeDebut: 2027,
} satisfies Partial<Hypotheses>;

/**
 * Inflation implicite des taux saisis (tauxMarginal, tauxLongTerme) : 4 % de long terme = 2 % réels + 2 % d'inflation
 * (DSM 2025, encadré I.1). Si l'inflation retenue s'en écarte, le taux des nouvelles émissions bouge d'autant.
 */
export const INFLATION_TAUX = 2;

export const PRESETS: Record<"prudent" | "central" | "optimiste", Hypotheses> = {
  prudent: {
    ...commun,
    ajustementCroissance: -0.3,
    tauxMarginal: 3.8,
    tauxLongTerme: 4.4,
    sensibiliteTauxDette: 0.04,
    realisationRecettesNouvelles: 0.6,
    realisationEconomies: 0.6,
  },
  central: {
    ...commun,
    ajustementCroissance: 0,
    tauxMarginal: 3.4,
    tauxLongTerme: 4,
    sensibiliteTauxDette: 0.02,
    realisationRecettesNouvelles: 0.8,
    realisationEconomies: 0.8,
  },
  optimiste: {
    ...commun,
    ajustementCroissance: 0.3,
    tauxMarginal: 3.0,
    tauxLongTerme: 3.6,
    sensibiliteTauxDette: 0,
    realisationRecettesNouvelles: 1,
    realisationEconomies: 1,
  },
};

export type PresetId = keyof typeof PRESETS;

export const HYP_LABELS: Record<keyof Hypotheses, { label: string; unite?: string; min?: number; max?: number; pas?: number }> = {
  ajustementCroissance: { label: "Écart à la croissance potentielle de la Commission", unite: "pt/an", min: -1.5, max: 1.5, pas: 0.1 },
  inflation: { label: "Inflation (s'ajoute aussi aux taux d'emprunt au-delà de 2 %)", unite: "%/an", min: 0, max: 5, pas: 0.05 },
  tauxMarginal: { label: "Taux d'emprunt à 10 ans aujourd'hui (nouvelles émissions, avec 2 % d'inflation)", unite: "%", min: 0, max: 8, pas: 0.1 },
  tauxLongTerme: { label: "Taux d'emprunt à long terme (atteint en 2055, avec 2 % d'inflation)", unite: "%", min: 0, max: 8, pas: 0.1 },
  maturiteMoyenne: { label: "Maturité moyenne de la dette", unite: "ans", min: 2, max: 15, pas: 0.5 },
  sensibiliteTauxDette: { label: "Prime de risque par point de dette au-delà du seuil", unite: "pt", min: 0, max: 0.2, pas: 0.01 },
  seuilDette: { label: "Seuil de dette déclenchant la prime de risque", unite: "% PIB", min: 60, max: 200, pas: 5 },
  macroActif: { label: "Rétroactions macroéconomiques" },
  ecartProduction: { label: "Sous-activité en plus de la référence (multiplicateurs OFCE ; la référence se referme en 2030)", unite: "% PIB", min: -4, max: 0, pas: 0.25 },
  multiplicateurEchelle: { label: "Facteur appliqué aux multiplicateurs", min: 0, max: 2, pas: 0.1 },
  okun: { label: "Loi d'Okun (pt de chômage par % de PIB)", min: 0, max: 1, pas: 0.05 },
  coutPointChomage: { label: "Coût d'un point de chômage (indemnisation)", unite: "Md€", min: 0, max: 15, pas: 0.1 },
  realisationRecettesNouvelles: { label: "Part des recettes nouvelles réellement perçue", min: 0, max: 1, pas: 0.05 },
  realisationEconomies: { label: "Part des économies annoncées réellement obtenue", min: 0, max: 1, pas: 0.05 },
  anneeDebut: { label: "Première année d'application", min: 2026, max: 2030, pas: 1 },
};
