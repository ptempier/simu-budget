import type { MeasureDef } from "../types";
import { num } from "./_util";

export const retraiteIndexation: MeasureDef = {
  id: "retraite-indexation",
  label: "Revalorisation des pensions (écart à l'inflation)",
  categorie: "retraites",
  description:
    "Revalorise les pensions au-dessus ou en dessous de l'inflation pendant N années. L'effet est cumulatif et permanent. Une « année blanche » correspond à un écart égal à −inflation pendant 1 an.",
  sources: [{ titre: "COR — dépenses de retraite 2025 : 422 Md€ (14,1 % du PIB)", url: "https://www.cor-retraites.fr/sites/default/files/2026-06/Synth%C3%A8se_RA_2026.pdf" }],
  params: [
    { id: "ecartPts", label: "Écart à l'inflation", unite: "pt/an", min: -3, max: 3, pas: 0.05, defaut: 0, nature: "politique" },
    { id: "annees", label: "Nombre d'années", unite: "ans", min: 1, max: 10, pas: 1, defaut: 1, nature: "politique" },
  ],
  incertitude: "faible",
  effetsNonChiffres: ["Perte de pouvoir d'achat des retraités, ou gain en cas de hausse"],
  apply(p, ctx) {
    const n = Math.min(ctx.k + 1, num(p, "annees"));
    const facteur = Math.pow(1 + num(p, "ecartPts") / 100, n) - 1;
    return { depenses: { retraites: ctx.baseDepenses.retraites * facteur } };
  },
};
