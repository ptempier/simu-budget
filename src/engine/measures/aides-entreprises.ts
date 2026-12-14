import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { AIDES_ENTREPRISES as AE } from "./_assiettes";

/**
 * Réduction des aides publiques aux entreprises, par catégorie du Sénat (2023). Les allègements de cotisations
 * (75 Md€) relèvent du module « allègements généraux ». Les dépenses fiscales recoupent en partie le module « niches ».
 */
export const aidesEntreprises: MeasureDef = {
  id: "aides-entreprises",
  label: "Aides publiques aux entreprises",
  categorie: "fiscalite",
  description:
    `Réduction en % de chaque catégorie d'aides (Sénat, 2023) : subventions de l'État ${AE.subventions} Md€, dépenses fiscales ${AE.depensesFiscales} Md€, dépenses fiscales déclassées et taux réduits de TVA ${AE.depensesFiscalesDeclassees} Md€. Les 75 Md€ d'allègements de cotisations ont leur propre module, et les 41 Md€ de Bpifrance (prêts, garanties) n'ont pas de coût budgétaire direct.`,
  sources: AE.sources,
  params: [
    { id: "subventions", label: `Subventions de l'État (${AE.subventions} Md€)`, unite: "%", min: 0, max: 100, pas: 5, defaut: 0, nature: "politique" },
    { id: "fiscales", label: `Dépenses fiscales (${AE.depensesFiscales} Md€)`, unite: "%", min: 0, max: 100, pas: 5, defaut: 0, nature: "politique", aide: "Comprend le crédit d'impôt recherche, aussi présent dans le module « niches fiscales » : ne pas cumuler" },
    { id: "declassees", label: `Dépenses fiscales déclassées et TVA (${AE.depensesFiscalesDeclassees} Md€)`, unite: "%", min: 0, max: 100, pas: 5, defaut: 0, nature: "politique" },
    { id: "rendement", label: "Part effectivement économisée", unite: "%", min: 0, max: 100, pas: 5, defaut: 70, nature: "hypothese", aide: "Aides recréées sous une autre forme, contentieux, report sur d'autres dispositifs" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 10, pas: 1, defaut: 2, nature: "hypothese" },
  ],
  instrument: "offre",
  incertitude: "forte",
  effetsNonChiffres: ["Effets sur l'investissement, la R&D et l'emploi des entreprises aidées", "Fermetures ou délocalisations d'entreprises dépendantes des aides"],
  apply(p, ctx) {
    const brut =
      (num(p, "subventions") / 100) * AE.subventions +
      (num(p, "fiscales") / 100) * AE.depensesFiscales +
      (num(p, "declassees") / 100) * AE.depensesFiscalesDeclassees;
    const r = rampe(ctx.k, num(p, "rampe")) * ctx.scale * (num(p, "rendement") / 100);
    const sub = (num(p, "subventions") / 100) * AE.subventions;
    return { depenses: { autres: -sub * r }, recettes: { autresImpots: (brut - sub) * r } };
  },
};
