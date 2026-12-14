import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { TTF } from "./_assiettes";

/** Taxe sur les transactions financières : taux et baisse des volumes échangés. */
export const ttf: MeasureDef = {
  id: "ttf",
  label: "Taxe sur les transactions financières",
  categorie: "fiscalite",
  description: `TTF : ${TTF.tauxActuel} % du prix d'acquisition des actions de sociétés françaises de plus d'un milliard d'euros de capitalisation, ≈ ${TTF.rendement} Md€ par an (déjà dans la référence). Les opérations intra-journalières et la tenue de marché sont exonérées. Une hausse du taux réduit les volumes : −14 % lors de l'introduction à 0,2 % en 2012.`,
  sources: [...TTF.sources],
  params: [
    { id: "taux", label: "Taux de la TTF", unite: "%", min: 0, max: 2, pas: 0.05, defaut: TTF.tauxActuel, nature: "politique" },
    {
      id: "elasticite", label: "Baisse des volumes par 0,1 point de taux supplémentaire", unite: "%", min: 0, max: 20, pas: 1, defaut: 7, nature: "hypothese",
      aide: "7 % : −14 % des volumes pour l'introduction à 0,2 % en 2012 (AN n° 3189, Cour des comptes)",
    },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "moyenne",
  effetsNonChiffres: ["Liquidité et écarts de cotation de la place de Paris", "Délocalisation d'une partie des transactions"],
  apply(p, ctx) {
    const t = num(p, "taux");
    const volumes = Math.max(0, 1 - (num(p, "elasticite") / 100) * Math.max(0, (t - TTF.tauxActuel) / 0.1));
    const gain = TTF.rendement * (t / TTF.tauxActuel) * volumes - TTF.rendement;
    return { recettes: { autresImpots: gain * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
