import type { MeasureDef } from "../types";
import { num } from "./_util";

export const pointIndice: MeasureDef = {
  id: "point-indice",
  label: "Point d'indice des fonctionnaires",
  categorie: "etat",
  description:
    "Hausse du point d'indice (en %), appliquée à la masse salariale indiciaire des trois fonctions publiques. Une partie de la hausse revient aussitôt aux administrations (cotisations, CSG, impôt sur le revenu des agents) : seul le coût net pèse sur le solde.",
  sources: [
    { titre: "Acteurs publics — 1 % de point d'indice coûterait 2,4 Md€ (cabinet du ministre de la Fonction publique, 2026), 1,5 Md€ après prélèvements", url: "https://acteurspublics.fr/articles/une-augmentation-de-1-du-point-dindice-des-fonctionnaires-couterait-24-milliards-deuros/" },
    { titre: "Sénat, avis PLF 2024 : la hausse de 3,5 % de 2022 coûte 7,6 Md€ en année pleine", url: "https://www.senat.fr/rap/a23-134-5/a23-134-51.html" },
  ],
  params: [
    { id: "hausse", label: "Hausse du point", unite: "%", min: -5, max: 20, pas: 0.5, defaut: 0, nature: "politique" },
    {
      id: "masseSalariale", label: "Coût brut de 1 % de hausse × 100", unite: "Md€", min: 150, max: 300, pas: 5, defaut: 240, nature: "hypothese",
      aide: "2,4 Md€ par point (gouvernement, 2026) ; 1,8 à 2,1 Md€ selon la Cour des comptes",
    },
    {
      id: "retour", label: "Part qui revient aux administrations", unite: "%", min: 0, max: 60, pas: 1, defaut: 37, nature: "hypothese",
      aide: "Cotisations, CSG et impôt sur le revenu des agents : 2,4 Md€ bruts donnent 1,5 Md€ nets (−37 %) ; la CGT avance 1,2 à 1,4 Md€",
    },
  ],
  incertitude: "faible",
  apply(p, ctx) {
    const brut = (num(p, "hausse") / 100) * num(p, "masseSalariale") * ctx.scale;
    const retour = num(p, "retour") / 100;
    return { depenses: { fonctionPublique: brut }, recettes: { cotisations: brut * retour } };
  },
};
