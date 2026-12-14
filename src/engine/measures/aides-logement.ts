import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { AIDES_LOGEMENT as AL } from "./_assiettes";

/** Aides personnelles au logement : hausse ou baisse en % de la dépense. */
export const aidesLogement: MeasureDef = {
  id: "aides-logement",
  label: "Aides personnelles au logement (APL)",
  categorie: "social",
  description: `Aides personnelles au logement : ${AL.montant} Md€ par an (PLF 2027). Variation de la dépense en %, au-delà de l'indexation déjà comprise dans la référence. Une baisse peut traduire un plafonnement, un gel ou un recentrage.`,
  sources: [...AL.sources],
  params: [
    { id: "variation", label: "Variation des aides au logement", unite: "%", min: -50, max: 50, pas: 1, defaut: 0, nature: "politique", aide: "Positif = hausse des aides (dépense en plus)" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "faible",
  effetsNonChiffres: ["Une partie des aides se reporte sur les loyers"],
  apply(p, ctx) {
    return { depenses: { social: (num(p, "variation") / 100) * AL.montant * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
