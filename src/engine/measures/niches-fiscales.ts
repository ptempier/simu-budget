import type { MeasureDef, PosteRecette } from "../types";
import { num, rampe } from "./_util";
import { NICHES } from "./_assiettes";

const NOMMEES = NICHES.liste.reduce((s, n) => s + n.montant, 0);
const AILLEURS = NICHES.ailleurs.reduce((s, n) => s + n.montant, 0);
const AUTRES = NICHES.total - NOMMEES - AILLEURS;

/** Réduction des niches fiscales, niche par niche sur leur coût publié, plus une part des autres. */
export const nichesFiscales: MeasureDef = {
  id: "niches-fiscales",
  label: "Niches fiscales (réduction ou suppression)",
  categorie: "fiscalite",
  description:
    `Les ${NICHES.total} Md€ de dépenses fiscales (PLF 2026) : les principales une par une, les ${AUTRES.toFixed(1)} Md€ restants en bloc. ${NICHES.ailleurs.map((n) => `${n.label} (${n.montant} Md€) : voir le module ${n.module}`).join(" ; ")}. Le coût publié d'une niche est un chiffrage statique : sa suppression rapporte moins, car les contribuables changent de comportement (part réglable).`,
  sources: NICHES.sources,
  params: [
    ...NICHES.liste.map((n) => ({ id: n.id, label: `${n.label} (${n.montant} Md€) : part supprimée`, unite: "%", min: 0, max: 100, pas: 5, defaut: 0, nature: "politique" as const })),
    { id: "autres", label: `Autres niches (${AUTRES.toFixed(1)} Md€) : part supprimée`, unite: "%", min: 0, max: 100, pas: 1, defaut: 0, nature: "politique" },
    { id: "rendement", label: "Rendement d'une suppression rapporté au coût publié", unite: "%", min: 30, max: 100, pas: 5, defaut: 70, nature: "hypothese", aide: "Le coût d'une niche suppose des comportements inchangés : supprimée, elle rapporte moins" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 10, pas: 1, defaut: 2, nature: "hypothese" },
  ],
  incertitude: "moyenne",
  apply(p, ctx) {
    const k = (num(p, "rendement") / 100) * rampe(ctx.k, num(p, "rampe")) * ctx.scale;
    const recettes: Partial<Record<PosteRecette, number>> = {};
    const add = (poste: PosteRecette, v: number) => { if (v) recettes[poste] = (recettes[poste] ?? 0) + v * k; };
    for (const n of NICHES.liste) add(n.poste, (num(p, n.id) / 100) * n.montant);
    add("autresImpots", (num(p, "autres") / 100) * AUTRES);
    return { recettes };
  },
};
