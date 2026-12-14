import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { COLLECTIVITES as CL } from "./_assiettes";

/**
 * Collectivités locales : modération de leurs dépenses de fonctionnement (en points par an sous la tendance)
 * et baisse de la DGF, dont une partie est compensée par les collectivités (impôts locaux, moins d'investissement).
 */
export const collectivites: MeasureDef = {
  id: "collectivites",
  label: "Collectivités locales (dépenses de fonctionnement, DGF)",
  categorie: "etat",
  description:
    `Dépenses de fonctionnement des collectivités : ${CL.fonctionnement} Md€ en 2025, dont ${CL.personnel} Md€ de personnel. Dotation globale de fonctionnement versée par l'État : ${CL.dgf} Md€. Une baisse de DGF n'améliore le solde public que pour la part que les collectivités ne compensent pas.`,
  sources: CL.sources,
  params: [
    { id: "moderation", label: "Dépenses de fonctionnement sous la tendance", unite: "pt/an", min: 0, max: 3, pas: 0.1, defaut: 0, nature: "politique", aide: "1 = les dépenses progressent chaque année d'un point de moins que dans la référence" },
    { id: "duree", label: "Pendant", unite: "ans", min: 1, max: 10, pas: 1, defaut: 5, nature: "politique" },
    { id: "dgf", label: "Baisse de la DGF", unite: "Md€", min: 0, max: Math.floor(CL.dgf), pas: 0.5, defaut: 0, nature: "politique" },
    { id: "compensation", label: "Part de la baisse de DGF compensée par les collectivités", unite: "%", min: 0, max: 100, pas: 5, defaut: 50, nature: "hypothese", aide: "Hausse des impôts locaux ou endettement : seule la part non compensée réduit le déficit public" },
    { id: "rampe", label: "Montée en charge de la baisse de DGF", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "moyenne",
  effetsNonChiffres: ["Qualité des services publics locaux", "Report sur l'investissement local"],
  apply(p, ctx) {
    if (ctx.k < 0) return {};
    const ans = Math.min(ctx.k + 1, num(p, "duree"));
    const moderation = CL.fonctionnement * (1 - (1 - num(p, "moderation") / 100) ** ans);
    const dgf = num(p, "dgf") * (1 - num(p, "compensation") / 100) * rampe(ctx.k, num(p, "rampe"));
    return { depenses: { autres: -(moderation + dgf) * ctx.scale } };
  },
};
