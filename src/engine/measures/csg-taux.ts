import type { CsgPensions, MeasureDef } from "../types";
import { num, rampe, str } from "./_util";
import { CSG } from "./_assiettes";

/** Variation des taux de CSG par assiette (produit d'un point en 2025, Fipeco). */
export const csgTaux: MeasureDef = {
  id: "csg-taux",
  label: "CSG : taux par type de revenu",
  categorie: "fiscalite",
  description:
    `Un point de CSG rapporte ${CSG.activite.toFixed(1)} Md€ sur les revenus d'activité, ${CSG.remplacement} Md€ sur les retraites et allocations, ${CSG.capital.toFixed(1)} Md€ sur le capital (2025). Une baisse de la CSG déductible augmente le revenu imposable, donc l'impôt sur le revenu (retour réglable).`,
  sources: CSG.sources,
  params: [
    { id: "activite", label: "Revenus d'activité (taux actuel 9,2 %)", unite: "pt", min: -9.2, max: 5, pas: 0.05, defaut: 0, nature: "politique" },
    { id: "remplacement", label: "Retraites et allocations", unite: "pt", min: -8.3, max: 5, pas: 0.05, defaut: 0, nature: "politique" },
    { id: "capital", label: "Revenus du capital", unite: "pt", min: -10.6, max: 5, pas: 0.05, defaut: 0, nature: "politique" },
    {
      id: "pensions", label: "Retraités concernés par le changement de taux", defaut: "tous", nature: "politique",
      aide: "Les retraités paient la CSG au taux réduit (3,8 %), médian (6,6 %) ou plein (8,3 %) selon leur revenu fiscal de référence, ou en sont exonérés. Ciblé : part de la masse des pensions calculée par OpenFisca sur la population synthétique",
      options: [
        { valeur: "tous", label: "Tous les retraités assujettis (et autres revenus de remplacement)" },
        { valeur: "median-plein", label: "Taux médian et plein" },
        { valeur: "plein", label: "Taux plein seulement" },
      ],
    },
    { id: "retourIR", label: "Part compensée par l'impôt sur le revenu", unite: "%", min: 0, max: 30, pas: 1, defaut: 10, nature: "hypothese", aide: "La CSG déductible réduit le revenu imposable : taux marginal moyen pondéré ≈10 %" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  incertitude: "faible",
  precalc: ["csg-pensions"],
  apply(p, ctx) {
    const d = num(p, "activite") * CSG.activite + num(p, "remplacement") * CSG.remplacement * partPensions(str(p, "pensions"), ctx.services?.precalc?.["csg-pensions"])
      + num(p, "capital") * CSG.capital;
    const r = rampe(ctx.k, num(p, "rampe")) * ctx.scale;
    return { recettes: { csg: d * r, ir: -d * (num(p, "retourIR") / 100) * r } };
  },
};

/** Part de l'assiette « remplacement » touchée : masse des pensions aux taux visés / masse des pensions assujetties. */
export function partPensions(cible: string, c?: CsgPensions): number {
  if (cible === "tous" || !c) return 1;
  const t = c.totaux;
  const assujetties = (t.reduit ?? 0) + (t.median ?? 0) + (t.plein ?? 0);
  if (assujetties <= 0) return 1;
  return ((cible === "plein" ? 0 : (t.median ?? 0)) + (t.plein ?? 0)) / assujetties;
}
