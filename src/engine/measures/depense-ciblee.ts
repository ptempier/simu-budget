import type { MeasureDef, PosteDepense } from "../types";
import { INSTRUMENTS, LABELS_INSTRUMENTS } from "../multiplicateurs";
import { conversionEuros, montantParBeneficiaire, num, optionsDepenses, paramsParBeneficiaire, rampe, str } from "./_util";

export const depenseCiblee: MeasureDef = {
  id: "depense-ciblee",
  label: "Dépense ciblée (hausse ou économie)",
  categorie: "autre",
  description:
    "Modèle générique : un montant annuel de dépenses, en Md€ de l'année de base. Positif pour une dépense nouvelle, négatif pour une économie. Une économie est multipliée par la part des économies réellement obtenue, fixée dans les hypothèses. Exemples : Ukraine, défense, AME, aide au développement. Pour une dépense par personne (cantine, permis…), le montant peut aussi se calculer : coût par bénéficiaire × nombre de bénéficiaires.",
  sources: [],
  params: [
    { id: "montant", label: "Montant annuel", unite: "Md€", min: -250, max: 250, pas: 0.5, defaut: 0, nature: "politique", aide: "En milliards d'euros. Les économies cumulées sur un poste sont plafonnées à son montant (Ukraine 2 Md€, aide au développement 12,9, AME 1,3…) : la mesure est alors signalée" },
    ...paramsParBeneficiaire("coût"),
    { id: "poste", label: "Poste", defaut: "autres", options: optionsDepenses(), nature: "politique" },
    { id: "anneeEuros", label: "Année des euros du montant", unite: "", min: 2025, max: 2035, pas: 1, defaut: 2025, nature: "hypothese", aide: "Un montant annoncé « en 2032 » est en euros de 2032 : il est ramené en euros de 2025 au rythme du PIB nominal, puis indexé comme les autres. 2025 = euros de l'année de base" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 10, pas: 1, defaut: 1, nature: "hypothese" },
    { id: "duree", label: "Durée (0 = permanente)", unite: "ans", min: 0, max: 30, pas: 1, defaut: 0, nature: "politique", aide: "1 = mesure ponctuelle ; 5 = sur le quinquennat" },
    {
      id: "instrument", label: "Type d'instrument (rétroactions macro)", defaut: "demande", nature: "hypothese",
      aide: "Choisit le multiplicateur OFCE : demande (dépenses courantes, impôts des ménages), offre (entreprises), investissement public",
      options: INSTRUMENTS.map((v) => ({ valeur: v, label: LABELS_INSTRUMENTS[v] })),
    },
  ],
  incertitude: "moyenne",
  apply(p, ctx) {
    const duree = num(p, "duree");
    if (duree > 0 && ctx.k >= duree) return {};
    const m = conversionEuros(num(p, "montant") + montantParBeneficiaire(p), num(p, "anneeEuros"), ctx);
    const realisation = m < 0 ? ctx.hyp.realisationEconomies : 1;
    const poste = str(p, "poste") as PosteDepense;
    // Le moteur plafonne ensuite les économies cumulées au montant du poste (projection.ts).
    return { depenses: { [poste]: m * realisation * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
