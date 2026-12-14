import type { MeasureDef } from "../types";

export const nonChiffree: MeasureDef = {
  id: "non-chiffree",
  label: "Mesure non chiffrée",
  categorie: "autre",
  description: "Mesure affichée pour mémoire, faute d'éléments pour la chiffrer. Elle n'a aucun effet sur les calculs.",
  sources: [],
  params: [],
  incertitude: "forte",
  apply() {
    return {};
  },
};
