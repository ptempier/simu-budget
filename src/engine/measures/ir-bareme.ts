import type { MeasureDef, Params } from "../types";
import type { ReformeIR } from "../microsim/types";
import { num, str } from "./_util";

/**
 * Réforme détaillée du barème de l'IR, chiffrée par micro-simulation sur la population synthétique
 * (≈2 900 types de foyers calés sur la DGFiP). Le service est injecté via ctx.services.ir :
 * la mesure ne lit aucune donnée elle-même.
 */
export const irBareme: MeasureDef = {
  id: "ir-bareme",
  label: "Impôt sur le revenu : barème détaillé (micro-simulation)",
  categorie: "fiscalite",
  description:
    "Taux des tranches, seuils, plafond du quotient familial, décote et tranche supplémentaire. L'effet est calculé foyer type par foyer type sur une population calée sur les statistiques DGFiP (revenus 2024), puis rapporté au produit de l'IR de l'année.",
  sources: [
    { titre: "DGFiP : statistiques IR par décile (revenus 2024)", url: "https://www.impots.gouv.fr/impot-sur-le-revenu" },
    { titre: "Législation : OpenFisca-France", url: "https://openfisca.org/fr/" },
  ],
  params: [
    {
      id: "variante", label: "Barème", defaut: "actuel", nature: "politique",
      aide: "Une variante remplace tout le barème : les 4 taux ci-dessous sont alors ignorés",
      options: [
        { valeur: "actuel", label: "Barème actuel (5 tranches), taux réglables" },
        { valeur: "lfi-i316-2026", label: "LFI : 14 tranches de 5 % à 70 % (amendement I-316, 2026)" },
        { valeur: "lfi-2022", label: "LFI : 14 tranches de 1 % à 90 % (2022)" },
      ],
    },
    { id: "t11", label: "Taux de la tranche à 11 %", unite: "%", min: 0, max: 30, pas: 0.5, defaut: 11, nature: "politique" },
    { id: "t30", label: "Taux de la tranche à 30 %", unite: "%", min: 0, max: 50, pas: 0.5, defaut: 30, nature: "politique" },
    { id: "t41", label: "Taux de la tranche à 41 %", unite: "%", min: 0, max: 60, pas: 0.5, defaut: 41, nature: "politique" },
    { id: "t45", label: "Taux de la tranche à 45 %", unite: "%", min: 0, max: 70, pas: 0.5, defaut: 45, nature: "politique" },
    { id: "seuilsPct", label: "Variation des seuils du barème", unite: "%", min: -20, max: 20, pas: 1, defaut: 0, nature: "politique", aide: "Négatif = seuils abaissés (plus d'impôt)" },
    { id: "plafondQF", label: "Plafond de l'avantage par demi-part", unite: "€", min: 0, max: 5000, pas: 50, defaut: 1791, nature: "politique" },
    {
      id: "decote", label: "Décote (allègement des petits impôts)", defaut: "oui", nature: "politique",
      options: [{ valeur: "oui", label: "Maintenue" }, { valeur: "non", label: "Supprimée" }],
    },
    { id: "trancheSupTaux", label: "Tranche supplémentaire : taux (0 = aucune)", unite: "%", min: 0, max: 90, pas: 1, defaut: 0, nature: "politique" },
    { id: "trancheSupSeuil", label: "Tranche supplémentaire : seuil par part", unite: "k€", min: 100, max: 1000, pas: 10, defaut: 250, nature: "politique" },
    {
      id: "deuxiemeEnfant", label: "Quotient familial : 2e enfant", defaut: "demi", nature: "politique",
      options: [{ valeur: "demi", label: "Demi-part (actuel)" }, { valeur: "pleine", label: "Part pleine" }],
    },
    { id: "tauxPFU", label: "Flat tax (PFU) : part impôt sur le revenu", unite: "%", min: 0, max: 30, pas: 0.1, defaut: 12.8, nature: "politique", aide: "Hors prélèvements sociaux de 17,2 %" },
    {
      id: "capital", label: "Revenus du capital", defaut: "pfu", nature: "politique",
      options: [{ valeur: "pfu", label: "Prélèvement forfaitaire (flat tax)" }, { valeur: "bareme", label: "Imposés au barème" }],
    },
    { id: "plafondAbattementPensions", label: "Plafond de l'abattement de 10 % sur les pensions", unite: "€", min: 0, max: 6000, pas: 50, defaut: 4399, nature: "politique" },
    {
      id: "abattementAge", label: "Abattement des 65 ans et plus (revenus modestes)", defaut: "oui", nature: "politique",
      options: [{ valeur: "oui", label: "Maintenu" }, { valeur: "non", label: "Supprimé" }],
    },
    {
      id: "elasticiteCapital", label: "Part du gain perdue sur les revenus du capital", min: 0, max: 0.9, pas: 0.05, defaut: 0.5, nature: "hypothese",
      aide: "Les revenus du capital réagissent fortement à la fiscalité (dividendes moins distribués, placements déplacés) : chiffrage statique très incertain",
    },
    {
      id: "elasticite", label: "Part du gain perdue en cas de hausse (autres revenus)", min: 0, max: 0.6, pas: 0.05, defaut: 0.2, nature: "hypothese",
      aide: "Réactions des contribuables (optimisation, moindre activité), appliquée aux hausses seulement",
    },
  ],
  incertitude: "moyenne", // faible pour le barème, forte pour le capital (réactions des contribuables)
  effetsNonChiffres: [
    "Les réductions et crédits d'impôt sont tenus fixes",
    "Capital au barème : sans l'abattement de 40 % sur les dividendes, ni effet sur les prélèvements sociaux",
    "Pas de déformation de la distribution des revenus dans le temps : l'effet relatif de 2024 est appliqué au produit de l'IR de chaque année",
  ],
  apply(p, ctx) {
    const ir = ctx.services?.ir;
    if (!ir) return {};
    // L'effet est découpé en deux : la partie qui vient de la fiscalité du capital a sa propre élasticité.
    const r = reformeIR(p);
    const total = ir.impact(r).ratio;
    const horsCapital = ir.impact({ ...r, tauxPFU: undefined, capitalAuBareme: undefined }).ratio;
    const capital = total - horsCapital;
    const e = horsCapital > 0 ? 1 - num(p, "elasticite") : 1;
    const ec = capital > 0 ? 1 - num(p, "elasticiteCapital") : 1;
    return { recettes: { ir: ctx.baseRecettes.ir * (horsCapital * e + capital * ec) } };
  },
};

/** Traduit les curseurs de la mesure en réforme paramétrique (utilisé aussi par l'UI pour l'effet par décile). */
export function reformeIR(p: Params): ReformeIR {
  return {
    taux: [num(p, "t11"), num(p, "t30"), num(p, "t41"), num(p, "t45")].map((t) => t / 100),
    facteurSeuils: 1 + num(p, "seuilsPct") / 100,
    plafondDemiPart: num(p, "plafondQF"),
    decote: str(p, "decote") !== "non",
    trancheSup: num(p, "trancheSupTaux") > 0 ? { seuil: num(p, "trancheSupSeuil") * 1000, taux: num(p, "trancheSupTaux") / 100 } : null,
    tauxPFU: num(p, "tauxPFU") / 100,
    capitalAuBareme: str(p, "capital") === "bareme",
    plafondAbattementPensions: num(p, "plafondAbattementPensions"),
    abattementAge: str(p, "abattementAge") !== "non",
    variante: str(p, "variante") !== "actuel" ? str(p, "variante") : undefined,
    partPleineDeuxiemeEnfant: str(p, "deuxiemeEnfant") === "pleine",
  };
}
