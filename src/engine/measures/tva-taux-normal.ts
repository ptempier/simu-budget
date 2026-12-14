import type { MeasureDef } from "../types";
import { num } from "./_util";

export const tvaTauxNormal: MeasureDef = {
  id: "tva-taux-normal",
  label: "Taux normal de TVA",
  categorie: "fiscalite",
  description: "Modifie le taux normal de TVA (20 % aujourd'hui). Effet supposé proportionnel au nombre de points.",
  sources: [
    { titre: "DG Trésor — Analyse de la composition des recettes de TVA (sept. 2025) : ≈ 8,9 Md€ par point de taux normal", url: "https://www.tresor.economie.gouv.fr/Articles/2025/09/25/analyse-de-la-composition-des-recettes-de-tva" },
  ],
  params: [
    { id: "taux", label: "Taux normal", unite: "%", min: 15, max: 25, pas: 0.5, defaut: 20, nature: "politique" },
    { id: "rendementPoint", label: "Rendement d'un point", unite: "Md€", min: 5, max: 12, pas: 0.1, defaut: 8.9, nature: "hypothese" },
  ],
  incertitude: "faible",
  effetsNonChiffres: ["Effet sur les prix et le pouvoir d'achat, plutôt régressif", "Effet sur la consommation non modélisé"],
  apply(p, ctx) {
    return { recettes: { tva: (num(p, "taux") - 20) * num(p, "rendementPoint") * ctx.scale } };
  },
};
