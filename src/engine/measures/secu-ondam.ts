import type { MeasureDef } from "../types";
import { num } from "./_util";

export const secuOndam: MeasureDef = {
  id: "secu-ondam",
  label: "Dépenses de santé (ONDAM) : évolution annuelle",
  categorie: "secu",
  description:
    "Écart annuel de croissance de l'ONDAM par rapport au tendanciel, en points. L'effet est cumulatif. Une baisse est multipliée par la part des économies réellement obtenue.",
  sources: [{ titre: "ONDAM 2025 ≈ 265 Md€ (LFSS 2025)", url: "https://www.vie-publique.fr/loi/295695-plfss-2025-projet-de-loi-de-financement-de-la-securite-sociale" }],
  params: [
    { id: "ecartPts", label: "Écart de croissance", unite: "pt/an", min: -3, max: 3, pas: 0.1, defaut: 0, nature: "politique" },
    { id: "annees", label: "Pendant", unite: "ans", min: 1, max: 30, pas: 1, defaut: 5, nature: "politique" },
  ],
  incertitude: "moyenne",
  effetsNonChiffres: ["Qualité et accès aux soins", "Reste à charge des ménages"],
  apply(p, ctx) {
    const e = num(p, "ecartPts") / 100;
    const n = Math.min(ctx.k + 1, num(p, "annees"));
    let delta = ctx.baseDepenses.sante * (Math.pow(1 + e, n) - 1);
    if (delta < 0) delta *= ctx.hyp.realisationEconomies;
    return { depenses: { sante: delta } };
  },
};
