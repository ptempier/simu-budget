import type { MeasureDef } from "../types";
import { num } from "./_util";

export const isTaux: MeasureDef = {
  id: "is-taux",
  label: "Taux de l'impôt sur les sociétés",
  categorie: "fiscalite",
  description: "Modifie le taux normal d'IS (25 %). Une élasticité réduit le gain (ou la perte) mécanique pour tenir compte des comportements d'optimisation.",
  sources: [
    { titre: "IS collecté par la DGFiP en 2025 : 69,3 Md€, soit ≈ 2,8 Md€ par point", url: "https://www.legifiscal.fr/actualites-fiscales/4454-classement-2025-principales-recettes-fiscales-tva-devant-ir-is.html" },
  ],
  params: [
    { id: "taux", label: "Taux normal d'IS", unite: "%", min: 15, max: 35, pas: 0.5, defaut: 25, nature: "politique" },
    { id: "rendementPoint", label: "Rendement mécanique d'un point", unite: "Md€", min: 1, max: 4, pas: 0.1, defaut: 2.8, nature: "hypothese" },
    { id: "elasticite", label: "Part perdue par réaction de l'assiette", min: 0, max: 0.8, pas: 0.05, defaut: 0.3, nature: "hypothese" },
  ],
  instrument: "offre",
  incertitude: "moyenne",
  effetsNonChiffres: ["Attractivité et investissement", "Délocalisation des bénéfices"],
  apply(p, ctx) {
    const meca = (num(p, "taux") - 25) * num(p, "rendementPoint");
    return { recettes: { is: meca * (1 - num(p, "elasticite")) * ctx.scale } };
  },
};
