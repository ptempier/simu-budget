// Palette catégorielle de référence (ordre fixe validé CVD). La couleur suit l'entité, jamais le rang.
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const NEUTRE = "#8a8a8a";
/** Données observées (passé) : encre de texte, trait plein. */
export const OBSERVE = "#333333";

/** Une couleur par famille politique ; les programmes 2022 sont tracés en pointillés. */
const FAMILLE: Record<string, number> = {
  "attal-2027": 0, "macron-2022": 0,
  "rn-2027": 1, "lepen-2022": 1,
  "lfi-2027": 2, "melenchon-2022": 2,
  "retailleau-2027": 3, "pecresse-2022": 3,
  "ps-2027": 4,
  "philippe-2027": 5,
  "lisnard-2027": 7,
};
export const SCENARIO_COLOR = SERIES[6]; // violet (slot 7) : réservé au scénario de l'utilisateur

export function couleurProgramme(id: string): string {
  if (id === "reference") return NEUTRE;
  return SERIES[FAMILLE[id] ?? 7];
}
