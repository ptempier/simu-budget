import type { MeasureDef } from "../types";
import { num, str } from "./_util";
import { TVA_PRODUITS } from "./_assiettes";

type Classe = keyof typeof TVA_PRODUITS.classes;

/** Assiette hors taxe (Md€ de 2024) de la part de la classe au taux actuel. */
export function assietteHT(classe: Classe): number {
  const c = TVA_PRODUITS.classes[classe];
  return (c.consommationTTC * c.partAuTaux) / (1 + c.tauxActuel / 100);
}

/**
 * Change le taux de TVA d'une classe de produits (alimentation, restauration, luxe…).
 * Recette = taux × assiette HT. La baisse ou la hausse est répercutée en partie sur le prix TTC (le reste va aux marges,
 * ce qui change le prix hors taxe), et le volume réagit au prix TTC selon l'élasticité.
 */
export const tvaProduits: MeasureDef = {
  id: "tva-produits",
  label: "TVA sur une classe de produits",
  categorie: "fiscalite",
  description: "Nouveau taux de TVA sur une classe de produits (consommation des ménages par fonction, Insee 2024). Pour un panier, indiquer la part de la classe concernée. « Autre » : assiette et taux actuel à saisir.",
  sources: [...TVA_PRODUITS.sources],
  params: [
    {
      id: "classe", label: "Classe de produits", defaut: "alimentation", nature: "politique",
      options: [
        ...Object.entries(TVA_PRODUITS.classes).map(([valeur, c]) => ({ valeur, label: c.label })),
        { valeur: "autre", label: "Autre (assiette à saisir)" },
      ],
    },
    { id: "taux", label: "Nouveau taux", unite: "%", min: 0, max: 33, pas: 0.1, defaut: 5.5, nature: "politique" },
    { id: "part", label: "Part de la classe concernée", unite: "%", min: 0, max: 100, pas: 1, defaut: 100, nature: "politique", aide: "Pour un panier de produits : part de la consommation de la classe qu'il représente" },
    { id: "consommation", label: "Autre : consommation TTC", unite: "Md€", min: 0, max: 500, pas: 0.5, defaut: 10, nature: "hypothese" },
    { id: "tauxActuel", label: "Autre : taux actuel", unite: "%", min: 0, max: 20, pas: 0.1, defaut: 20, nature: "hypothese" },
    { id: "repercussion", label: "Part du changement de taux répercutée sur le prix TTC", unite: "%", min: 0, max: 100, pas: 5, defaut: 100, nature: "hypothese", aide: "Fipeco/CPO : les baisses passées (restauration, travaux) ont été en grande partie absorbées par les marges" },
    { id: "elasticite", label: "Élasticité-prix du volume acheté (valeur absolue)", min: 0, max: 3, pas: 0.1, defaut: 0.5, nature: "hypothese", aide: "Faible pour l'alimentation, plus forte pour les achats de luxe ou différables" },
  ],
  instrument: "demande",
  incertitude: "moyenne",
  effetsNonChiffres: ["Effet redistributif quasi nul des taux réduits selon le CPO (les ménages aisés consomment aussi ces produits)", "Achats de luxe des non-résidents (détaxe) hors assiette", "Fraude et reports d'achats vers l'étranger"],
  apply(p, ctx) {
    const classe = str(p, "classe");
    const [base, t0] = classe === "autre"
      ? [num(p, "consommation") / (1 + num(p, "tauxActuel") / 100), num(p, "tauxActuel") / 100]
      : [assietteHT(classe as Classe), TVA_PRODUITS.classes[classe as Classe].tauxActuel / 100];
    const t1 = num(p, "taux") / 100;
    const r = (1 + t1) / (1 + t0);
    const dpTTC = (num(p, "repercussion") / 100) * (r - 1);
    const volume = Math.max(0, 1 - num(p, "elasticite") * dpTTC);
    const prixHT = (1 + dpTTC) / r;
    const delta = base * (num(p, "part") / 100) * (t1 * prixHT * volume - t0);
    return { recettes: { tva: delta * ctx.scale } };
  },
};
