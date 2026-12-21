import type { MeasureDef } from "../types";
import { num, rampe, str } from "./_util";
import { MASSE_SALARIALE_PRIVEE as MS } from "./_assiettes";

/** Cotisation nouvelle (ou supprimée) en pourcentage de la masse salariale privée. */
export const cotisationSalaires: MeasureDef = {
  id: "cotisation-salaires",
  label: "Cotisation sur la masse salariale privée",
  categorie: "secu",
  description: `Prélèvement de x % sur la masse salariale du secteur privé soumise à cotisations (${MS.montant} Md€ en 2025). L'effet sur l'emploi d'une cotisation employeur n'est pas chiffré ici. Une cotisation versée sur des comptes individuels gérés hors des administrations publiques n'améliorerait pas le solde : dans ce cas, mettre la part publique à 0.`,
  sources: [...MS.sources],
  params: [
    { id: "taux", label: "Taux de la cotisation", unite: "% du brut", min: -5, max: 5, pas: 0.1, defaut: 0, nature: "politique" },
    {
      id: "assiette", label: "Assiette", defaut: "totale", nature: "politique",
      options: [
        { valeur: "totale", label: "Tout le salaire" },
        { valeur: "plafonnee", label: `Dans la limite du plafond de la Sécurité sociale (≈ ${Math.round(MS.partSousPlafond * 100)} % de la masse salariale)` },
      ],
    },
    { id: "partPublique", label: "Part gérée par un organisme public", unite: "%", min: 0, max: 100, pas: 5, defaut: 100, nature: "hypothese", aide: "100 % si les fonds vont à un régime ou à une réserve publics (comme le RAFP)" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 10, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "faible",
  effetsNonChiffres: ["Effet sur l'emploi si la cotisation pèse sur les employeurs"],
  apply(p, ctx) {
    const r = rampe(ctx.k, num(p, "rampe"));
    return { recettes: { cotisations: (num(p, "taux") / 100) * MS.montant * (str(p, "assiette") === "plafonnee" ? MS.partSousPlafond : 1) * (num(p, "partPublique") / 100) * r * ctx.scale } };
  },
};
