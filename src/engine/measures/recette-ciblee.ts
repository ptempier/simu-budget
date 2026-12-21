import type { MeasureDef, PosteRecette } from "../types";
import { INSTRUMENTS, LABELS_INSTRUMENTS } from "../multiplicateurs";
import { conversionEuros, montantParBeneficiaire, num, optionsRecettes, paramsParBeneficiaire, rampe, str } from "./_util";

export const recetteCiblee: MeasureDef = {
  id: "recette-ciblee",
  label: "Impôt ou taxe (création, hausse ou baisse)",
  categorie: "fiscalite",
  description:
    "Modèle générique : un montant annuel de recettes, en Md€ de l'année de base. Positif pour un impôt nouveau ou une hausse, négatif pour une baisse. Un montant positif est multiplié par la part des recettes nouvelles réellement perçue, fixée dans les hypothèses. Une baisse est supposée certaine. Pour un impôt par personne ou par opération, le montant peut aussi se calculer : montant par redevable × nombre de redevables.",
  sources: [],
  params: [
    { id: "montant", label: "Montant annuel", unite: "Md€", min: -250, max: 250, pas: 0.5, defaut: 0, nature: "politique" },
    ...paramsParBeneficiaire("montant"),
    { id: "poste", label: "Poste", defaut: "autresImpots", options: optionsRecettes(), nature: "politique" },
    { id: "anneeEuros", label: "Année des euros du montant", unite: "", min: 2025, max: 2035, pas: 1, defaut: 2025, nature: "hypothese", aide: "Un montant annoncé « en 2032 » est en euros de 2032 : il est ramené en euros de 2025 au rythme du PIB nominal, puis indexé comme les autres. 2025 = euros de l'année de base" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 10, pas: 1, defaut: 1, nature: "hypothese" },
    { id: "duree", label: "Durée (0 = permanente)", unite: "ans", min: 0, max: 30, pas: 1, defaut: 0, nature: "politique", aide: "1 = mesure ponctuelle ; 5 = sur le quinquennat" },
    {
      id: "instrument", label: "Type d'instrument (rétroactions macro)", defaut: "demande", nature: "hypothese",
      aide: "Choisit le multiplicateur OFCE : demande (dépenses courantes, impôts des ménages), offre (entreprises), investissement public",
      options: INSTRUMENTS.map((v) => ({ valeur: v, label: LABELS_INSTRUMENTS[v] })),
    },
  ],
  incertitude: "forte",
  apply(p, ctx) {
    const duree = num(p, "duree");
    if (duree > 0 && ctx.k >= duree) return {};
    const m = conversionEuros(num(p, "montant") + montantParBeneficiaire(p), num(p, "anneeEuros"), ctx);
    const realisation = m > 0 ? ctx.hyp.realisationRecettesNouvelles : 1;
    const poste = str(p, "poste") as PosteRecette;
    return { recettes: { [poste]: m * realisation * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
