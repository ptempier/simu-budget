import type { MeasureDef } from "../types";
import { num, str } from "./_util";
import { BAREME_ISF_2017, ISF_2017, PATRIMOINE, distributionIsf, excedentAuDessus, impotBareme, patrimoineAuDessus } from "./_assiettes";

const BAREME_2025 = BAREME_ISF_2017.map((t) => ({ seuil: t.seuil * ISF_2017.indexation2025, taux: t.taux }));
const ENTREE_2025 = ISF_2017.seuil * ISF_2017.indexation2025;
/**
 * Le barème appliqué à la distribution donne plus que l'ISF réellement perçu (plafonnement à 75 % des revenus,
 * réductions ISF-PME et dons) : ce coefficient ramène le calcul au rendement net observé de 2017 (4,2 Md€).
 */
export const COEF_ISF = (ISF_2017.rendementNet * ISF_2017.indexation2025 * 1000) / impotBareme(BAREME_2025, ENTREE_2025, distributionIsf(1));

/**
 * Impôt sur le patrimoine calculé sur une distribution des hauts patrimoines (Pareto par morceaux calée sur
 * les redevables de l'ISF 2017 et les ≈1 800 foyers au-delà de 100 M€). Trois formes :
 * - plancher (taxe Zucman) : taux × patrimoine entier, moins les impôts personnels déjà payés ;
 * - excédent : taux sur la part du patrimoine au-delà du seuil ;
 * - barème ISF/IFI de 2017 (indexé), sur la distribution de l'assiette de l'ISF (hors biens professionnels), calée sur son rendement.
 */
export const impotPatrimoine: MeasureDef = {
  id: "impot-patrimoine",
  label: "Impôt sur le patrimoine (taxe Zucman, ISF, impôt sur la fortune financière)",
  categorie: "fiscalite",
  description:
    "Recette calculée sur la distribution publique des hauts patrimoines (≈358 000 foyers au-delà de 1,3 M€ en 2017, ≈1 800 au-delà de 100 M€ pour ≈1 380 Md€). La part perdue par l'évitement (exil, optimisation, sous-évaluation) est une hypothèse réglable.",
  sources: PATRIMOINE.sources,
  params: [
    {
      id: "forme", label: "Forme de l'impôt", defaut: "plancher", nature: "politique",
      options: [
        { valeur: "plancher", label: "Impôt plancher : taux × patrimoine entier, moins les impôts déjà payés (Zucman)" },
        { valeur: "excedent", label: "Taux sur la part au-delà du seuil" },
        { valeur: "isf", label: "Barème de l'ISF/IFI 2017 (0,5 % à 1,5 %)" },
      ],
    },
    { id: "seuil", label: "Seuil d'imposition", unite: "M€", min: 1.3, max: 1000, pas: 0.1, defaut: 100, nature: "politique", aide: "Ignoré pour le barème ISF (entrée à 1,3 M€ de 2017)" },
    { id: "taux", label: "Taux", unite: "%", min: 0, max: 20, pas: 0.1, defaut: 0, nature: "politique", aide: "Ignoré pour le barème ISF" },
    {
      id: "remplaceIFI", label: "Remplace l'IFI", defaut: "non", nature: "politique",
      options: [{ valeur: "non", label: "Non (s'ajoute)" }, { valeur: "oui", label: "Oui : les 2,3 Md€ de l'IFI disparaissent" }],
    },
    { id: "duree", label: "Durée (0 = permanente)", unite: "ans", min: 0, max: 10, pas: 1, defaut: 0, nature: "politique", aide: "1 = contribution exceptionnelle" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
    {
      id: "partImposable", label: "Part du patrimoine dans l'assiette", unite: "%", min: 10, max: 100, pas: 1, defaut: 100, nature: "hypothese",
      aide: "Formes plancher et excédent : part du patrimoine économique (100 % = biens professionnels compris, comme Zucman). Barème ISF : part de l'assiette de l'ISF 2017 (100 % = ISF ; ≈60 % = patrimoine financier seul, l'immobilier pesant ≈40 % de l'ancienne assiette)",
    },
    {
      id: "impotsDejaPayes", label: "Impôts personnels déjà payés (forme plancher)", unite: "% du patrimoine", min: 0, max: 1, pas: 0.05, defaut: 0.2, nature: "hypothese",
      aide: "IR, CSG, IFI, CEHR des plus fortunés rapportés à leur patrimoine : 0,1 à 0,3 % (IPP, note n° 92)",
    },
    {
      id: "evitement", label: "Part de la recette perdue par évitement", unite: "%", min: 0, max: 90, pas: 5, defaut: 50, nature: "hypothese",
      aide: "Zucman : 15 % environ ; OFCE : 15-20 Md€ bruts mais ≈5 Md€ nets ; CAE (note n° 118) : 75 %. Mettre 0 si l'assiette est déjà calée sur un rendement observé",
    },
  ],
  incertitude: "forte",
  effetsNonChiffres: ["Exil fiscal et effets sur l'investissement : seulement via la part d'évitement"],
  apply(p, ctx) {
    const duree = num(p, "duree");
    if (duree > 0 && ctx.k >= duree) return {};
    const part = num(p, "partImposable") / 100;
    const forme = str(p, "forme");
    const seuil = num(p, "seuil");
    const taux = num(p, "taux") / 100;
    let mEur: number;
    if (forme === "isf") {
      mEur = impotBareme(BAREME_2025, ENTREE_2025, distributionIsf(part)) * COEF_ISF;
    } else if (forme === "excedent") {
      mEur = taux * part * excedentAuDessus(seuil / part);
    } else {
      const net = Math.max(0, taux - num(p, "impotsDejaPayes") / 100);
      mEur = net * part * patrimoineAuDessus(seuil / part);
    }
    const brut = (mEur / 1000) * (1 - num(p, "evitement") / 100) * Math.min(1, (ctx.k + 1) / num(p, "rampe"));
    const ifi = str(p, "remplaceIFI") === "oui" ? PATRIMOINE.ifi : 0;
    return { recettes: { autresImpots: (brut - ifi) * ctx.scale } };
  },
};
