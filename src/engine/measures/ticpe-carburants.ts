import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { CARBURANTS as C } from "./_assiettes";

/** Tarifs de l'accise sur le gazole et l'essence, appliqués aux volumes livrés. */
export const ticpeCarburants: MeasureDef = {
  id: "ticpe-carburants",
  label: "TICPE sur les carburants routiers",
  categorie: "fiscalite",
  description: `Recette = écart de tarif (c€/l) × volumes livrés (gazole ${C.volumes.gazole} Mm³, essences ${C.volumes.essence} Mm³ en 2025), plus la TVA à 20 % sur la part payée par les ménages (les entreprises la récupèrent). Tarifs actuels : gazole ${C.tarifs.actuel.gazole}, essence (E10) ${C.tarifs.actuel.essence} c€/l ; en 2017 : ${C.tarifs[2017].gazole} et ${C.tarifs[2017].essence}. Les volumes ne réagissent pas au prix, et les transporteurs déjà remboursés d'une partie de la taxe sur le gazole sont comptés comme les autres : le chiffre est un majorant de la perte.`,
  sources: [...C.sources],
  params: [
    { id: "tarifGazole", label: "Tarif du gazole", unite: "c€/l", min: 0, max: 90, pas: 0.01, defaut: C.tarifs.actuel.gazole, nature: "politique", aide: `${C.tarifs[2017].gazole} en 2017` },
    { id: "tarifEssence", label: "Tarif de l'essence (SP95-E10)", unite: "c€/l", min: 0, max: 90, pas: 0.01, defaut: C.tarifs.actuel.essence, nature: "politique", aide: `${C.tarifs[2017].essence} en 2017` },
    { id: "partMenages", label: "Part des volumes payée par les ménages (TVA non récupérée)", unite: "%", min: 0, max: 100, pas: 5, defaut: 60, nature: "hypothese" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "faible",
  effetsNonChiffres: ["Hausse de la consommation de carburant quand le prix baisse", "Émissions de CO₂"],
  apply(p, ctx) {
    const accise =
      ((num(p, "tarifGazole") - C.tarifs.actuel.gazole) / 100) * C.volumes.gazole +
      ((num(p, "tarifEssence") - C.tarifs.actuel.essence) / 100) * C.volumes.essence;
    const r = rampe(ctx.k, num(p, "rampe")) * ctx.scale;
    return { recettes: { autresImpots: accise * r, tva: accise * C.tva * (num(p, "partMenages") / 100) * r } };
  },
};
