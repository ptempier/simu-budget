import type { MeasureDef } from "../types";
import { num } from "./_util";

export const irVariation: MeasureDef = {
  id: "ir-variation",
  label: "Impôt sur le revenu : hausse ou baisse globale",
  categorie: "fiscalite",
  description: "Hausse ou baisse du produit de l'IR, en %. Approximation d'une réforme du barème. Sur une hausse, une élasticité réduit le rendement.",
  sources: [{ titre: "IR 2025 : 94,9 Md€ (DGFiP)", url: "https://www.legifiscal.fr/actualites-fiscales/4454-classement-2025-principales-recettes-fiscales-tva-devant-ir-is.html" }],
  params: [
    { id: "variationPct", label: "Variation du produit de l'IR", unite: "%", min: -40, max: 40, pas: 1, defaut: 0, nature: "politique" },
    { id: "elasticite", label: "Part perdue en cas de hausse", min: 0, max: 0.6, pas: 0.05, defaut: 0.2, nature: "hypothese" },
  ],
  incertitude: "moyenne",
  effetsNonChiffres: ["La répartition entre déciles dépend du barème précis"],
  apply(p, ctx) {
    const v = num(p, "variationPct") / 100;
    const e = v > 0 ? 1 - num(p, "elasticite") : 1;
    return { recettes: { ir: ctx.baseRecettes.ir * v * e } };
  },
};
