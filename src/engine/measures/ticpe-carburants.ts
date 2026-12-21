import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { CARBURANTS as C, VOLUME_KEROSENE_INTERIEUR as VK } from "./_assiettes";

/** Tarifs de l'accise sur le gazole et l'essence, appliqués aux volumes vendus ; kérosène des vols intérieurs. */
export const ticpeCarburants: MeasureDef = {
  id: "ticpe-carburants",
  label: "Accise sur les carburants (TICPE routière, kérosène des vols intérieurs)",
  categorie: "fiscalite",
  description: `Recette = écart de tarif (c€/l) × volumes vendus en 2025 (gazole ${C.volumes.gazole} Mm³, essences ${C.volumes.essence} Mm³, France continentale, DGEC), plus la TVA à 20 % sur la part payée par les ménages (les entreprises la récupèrent). Tarifs actuels, depuis août 2025 : gazole ${C.tarifs.actuel.gazole}, essence (E10) ${C.tarifs.actuel.essence} c€/l. En 2017 : ${C.tarifs[2017].gazole} et ${C.tarifs[2017].essence}, hors majorations régionales, soit ${(C.tarifs.actuel.gazole - C.tarifs.horsMajorations.gazole + C.tarifs[2017].gazole).toFixed(2)} et ${(C.tarifs.actuel.essence - C.tarifs.horsMajorations.essence + C.tarifs[2017].essence).toFixed(2)} avec elles. Les volumes ne réagissent pas au prix, et les transporteurs déjà remboursés d'une partie de la taxe sur le gazole sont comptés comme les autres : le chiffre est un majorant de la perte. Kérosène des vols intérieurs en métropole : ≈ ${VK.toFixed(2)} Mm³ déduits des émissions de CO₂ (DGAC 2024), taxés au tarif normal de ${C.kerosene.tarif} c€/l ; le trafic ne baisse pas, c'est un majorant de la recette.`,  sources: [...C.sources],
  params: [
    { id: "tarifGazole", label: "Tarif du gazole", unite: "c€/l", min: 0, max: 90, pas: 0.01, defaut: C.tarifs.actuel.gazole, nature: "politique", aide: `${(C.tarifs.actuel.gazole - C.tarifs.horsMajorations.gazole + C.tarifs[2017].gazole).toFixed(2)} au niveau de 2017 (majoration régionale comprise)` },
    { id: "tarifEssence", label: "Tarif de l'essence (SP95-E10)", unite: "c€/l", min: 0, max: 90, pas: 0.01, defaut: C.tarifs.actuel.essence, nature: "politique", aide: `${(C.tarifs.actuel.essence - C.tarifs.horsMajorations.essence + C.tarifs[2017].essence).toFixed(2)} au niveau de 2017 (majoration régionale comprise)` },
    { id: "kerosene", label: "Kérosène des vols intérieurs (métropole) taxé au tarif normal", unite: "%", min: 0, max: 100, pas: 5, defaut: 0, nature: "politique", aide: "Aujourd'hui exonéré pour l'aviation commerciale. 100 % : fin de l'exonération sur tous les vols intérieurs métropolitains" },
    { id: "partMenages", label: "Part des volumes payée par les ménages (TVA non récupérée)", unite: "%", min: 0, max: 100, pas: 5, defaut: 60, nature: "hypothese" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "faible",
  effetsNonChiffres: ["Hausse de la consommation de carburant quand le prix baisse", "Baisse du trafic aérien intérieur si le kérosène est taxé", "Émissions de CO₂"],
  apply(p, ctx) {
    const accise =
      ((num(p, "tarifGazole") - C.tarifs.actuel.gazole) / 100) * C.volumes.gazole +
      ((num(p, "tarifEssence") - C.tarifs.actuel.essence) / 100) * C.volumes.essence;
    const kerosene = (num(p, "kerosene") / 100) * VK * (C.kerosene.tarif / 100); // pas de TVA : les compagnies la récupèrent
    const r = rampe(ctx.k, num(p, "rampe")) * ctx.scale;
    return { recettes: { autresImpots: (accise + kerosene) * r, tva: accise * C.tva * (num(p, "partMenages") / 100) * r } };
  },
};
