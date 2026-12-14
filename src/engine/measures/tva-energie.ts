import type { MeasureDef } from "../types";
import { num } from "./_util";

export const tvaEnergie: MeasureDef = {
  id: "tva-energie",
  label: "TVA sur l'énergie (électricité, gaz, carburants)",
  categorie: "fiscalite",
  description: "Abaisse la TVA sur l'énergie de 20 % jusqu'à 5,5 %. Le coût est supposé proportionnel à la baisse de taux.",
  sources: [
    { titre: "Ordre de grandeur des chiffrages 2022 de la mesure (≈ 12 Md€/an pour 20 → 5,5 %) — hypothèse à affiner", url: "https://www.institutmontaigne.org/presidentielle-2022" },
  ],
  params: [
    { id: "taux", label: "Taux sur l'énergie", unite: "%", min: 5.5, max: 20, pas: 0.5, defaut: 20, nature: "politique" },
    { id: "coutTotal", label: "Coût d'un passage de 20 à 5,5 %", unite: "Md€", min: 5, max: 20, pas: 0.5, defaut: 12, nature: "hypothese" },
  ],
  incertitude: "moyenne",
  effetsNonChiffres: ["Soutien au pouvoir d'achat", "Signal-prix contraire aux objectifs climatiques", "Compatibilité avec le droit européen à vérifier (carburants)"],
  apply(p, ctx) {
    const baisse = (20 - num(p, "taux")) / 14.5;
    return { recettes: { tva: -baisse * num(p, "coutTotal") * ctx.scale } };
  },
};
