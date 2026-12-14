import type { MeasureDef } from "../types";
import { num, str } from "./_util";
import { RACHATS_ACTIONS as R } from "./_assiettes";

/** Rendement annuel de la taxe (Md€ de 2025), rachats réduits selon la hausse du taux effectif sur leur valeur de marché. */
export function rendementRachats(taux: number, assiette: string, elasticite: number): number {
  const base = assiette === "marche" ? R.valeurMarche : R.assietteActuelle;
  const tauxEffectif = (taux * base) / R.valeurMarche; // en % de la valeur de marché
  const tauxEffectifActuel = (R.tauxActuel * R.assietteActuelle) / R.valeurMarche;
  const maintien = Math.max(0, Math.min(1, 1 - (elasticite / 100) * Math.max(0, tauxEffectif - tauxEffectifActuel)));
  return (taux / 100) * base * maintien;
}

/** Taxe sur les rachats d'actions : taux, assiette (actuelle ou valeur de marché) et réaction des entreprises. */
export const rachatsActions: MeasureDef = {
  id: "rachats-actions",
  label: "Taxe sur les rachats d'actions",
  categorie: "fiscalite",
  description:
    `Taxe actuelle : ${R.tauxActuel} % de la réduction de capital (≈ ${R.assietteActuelle.toFixed(1)} Md€ par an), soit ≈ ${((R.tauxActuel / 100) * R.assietteActuelle).toFixed(2)} Md€, déjà dans la référence. Valeur de marché des rachats du CAC 40 : ${R.valeurMarche} Md€ (2025). L'effet affiché est l'écart à la taxe actuelle. Les entreprises réduisent leurs rachats quand la taxe pèse davantage sur leur valeur : en France, aucun effet visible au taux actuel (≈ 1 % de la valeur) ; aux États-Unis, une taxe de 1 % les a réduits de 25 %.`,
  sources: [...R.sources],
  params: [
    { id: "taux", label: "Taux de la taxe", unite: "%", min: 0, max: 50, pas: 0.5, defaut: R.tauxActuel, nature: "politique" },
    {
      id: "assiette", label: "Assiette", defaut: "actuelle", nature: "politique",
      options: [{ valeur: "actuelle", label: "Réduction de capital (actuelle)" }, { valeur: "marche", label: "Valeur de marché des rachats" }],
      aide: "La valeur de marché est environ 8 fois l'assiette actuelle ; le rapport AN n° 3189 relève un risque de contrariété à la directive mère-fille",
    },
    {
      id: "elasticite", label: "Baisse des rachats par point de taux effectif supplémentaire", unite: "%", min: 0, max: 30, pas: 1, defaut: 10, nature: "hypothese",
      aide: "Taux effectif = taxe en % de la valeur de marché des rachats. 0 : comme en France en 2025 (AN n° 3189) ; 25 : comme aux États-Unis après la taxe de 1 % (Autore et al., 2025)",
    },
    { id: "duree", label: "Durée (0 = permanente)", unite: "ans", min: 0, max: 10, pas: 1, defaut: 0, nature: "politique", aide: "1 = recette ponctuelle" },
  ],
  instrument: "offre",
  incertitude: "forte",
  effetsNonChiffres: ["Report des rachats vers les dividendes (et vers les impôts sur les dividendes)", "Attractivité de la place de Paris"],
  apply(p, ctx) {
    const duree = num(p, "duree");
    if (duree > 0 && ctx.k >= duree) return {};
    const actuel = (R.tauxActuel / 100) * R.assietteActuelle;
    const gain = rendementRachats(num(p, "taux"), str(p, "assiette"), num(p, "elasticite")) - actuel;
    return { recettes: { autresImpots: gain * ctx.scale } };
  },
};
