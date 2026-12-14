import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { OPERATEURS as O } from "./_assiettes";

/** Agences et opérateurs de l'État : fonctions support (missions constantes) ou moyens d'ensemble (missions réduites). */
export const operateurs: MeasureDef = {
  id: "operateurs",
  label: "Agences et opérateurs de l'État",
  categorie: "etat",
  description: `Charges de personnel et de fonctionnement des opérateurs : ≈ ${O.moyens.toFixed(1)} Md€, dont fonctions support ≈ ${O.support.toFixed(1)} Md€ (Sénat, 2025). Réduire les fonctions support se fait à missions constantes ; au-delà, la baisse des moyens suppose de renoncer à des missions. Selon le Sénat, fusions et suppressions ont peu réduit les emplois par le passé (−0,8 % sur 2015-2019).`,
  sources: [...O.sources],
  params: [
    { id: "support", label: "Baisse du coût des fonctions support", unite: "%", min: 0, max: 50, pas: 1, defaut: 0, nature: "politique", aide: "20 % = « très volontariste » selon le Sénat (540 M€)" },
    { id: "moyens", label: "Baisse des charges de personnel et de fonctionnement (missions réduites)", unite: "%", min: 0, max: 60, pas: 1, defaut: 0, nature: "politique", aide: "Inclut les fonctions support : ne pas cumuler les deux leviers pour la même économie" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 3, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "moyenne",
  effetsNonChiffres: ["Missions abandonnées ou reprises par les ministères (réinternalisation)"],
  apply(p, ctx) {
    const eco = (num(p, "support") / 100) * O.support + (num(p, "moyens") / 100) * O.moyens;
    return { depenses: { autres: -eco * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
