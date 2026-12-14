import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { APD } from "./_assiettes";

/** Aide publique au développement : crédits de la mission budgétaire et reste de l'APD comptée par l'OCDE. */
export const aideDeveloppement: MeasureDef = {
  id: "aide-developpement",
  label: "Aide publique au développement",
  categorie: "international",
  description: `APD de la France : ${APD.total} Md€ en 2025 (au sens de l'OCDE), dont ${APD.mission} Md€ de crédits de la mission « Aide publique au développement » (LFI 2026). Le reste (≈ ${(APD.total - APD.mission).toFixed(1)} Md€) comprend notamment la part française du budget européen consacrée au développement, l'accueil des réfugiés et les frais d'écolage : il dépend peu de décisions budgétaires annuelles.`,
  sources: [...APD.sources],
  params: [
    { id: "mission", label: "Baisse des crédits de la mission APD", unite: "%", min: 0, max: 100, pas: 1, defaut: 0, nature: "politique" },
    { id: "reste", label: "Baisse du reste de l'APD", unite: "%", min: 0, max: 100, pas: 1, defaut: 0, nature: "politique" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "faible",
  effetsNonChiffres: ["Engagements pluriannuels déjà signés (autorisations d'engagement)", "Influence de la France dans les pays partenaires"],
  apply(p, ctx) {
    const eco = (num(p, "mission") / 100) * APD.mission + (num(p, "reste") / 100) * (APD.total - APD.mission);
    return { depenses: { aideInternationale: -eco * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
