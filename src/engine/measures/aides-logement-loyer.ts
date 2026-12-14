import type { MeasureDef } from "../types";
import { interpoler, num, rampe } from "./_util";

/**
 * Aides au logement plafonnées à un pourcentage du loyer (RN 2027 : 90 %).
 * Calculé hors ligne par OpenFisca-France sur la population synthétique calée (precalc/leviers.py), puis interpolé.
 */
export const aidesLogementLoyer: MeasureDef = {
  id: "aides-logement-loyer",
  label: "Aides au logement plafonnées à un % du loyer",
  categorie: "social",
  description:
    "L'aide au logement d'un ménage ne peut dépasser un pourcentage de son loyer (un reste à charge minimal). Les aides de chaque ménage sont calculées par OpenFisca-France (législation 2025) sur 10 000 ménages synthétiques calés sur la DREES (effectifs et dépense des aides au logement) et l'Insee. Les loyers sont des hypothèses (430 € en HLM, 720 € dans le privé, modulés par la taille du ménage et un aléa) : le résultat dépend surtout du nombre de petits loyers, que la population ne reproduit pas forcément. Effet statique.",
  sources: [
    { titre: "Insee, Distribution des niveaux de vie (déciles), ERFS 2024", url: "https://www.insee.fr/fr/statistiques/2416808" },
    { titre: "DREES, Minima sociaux et prestations sociales, édition 2025, vue d'ensemble (aides au logement : effectifs et dépenses 2023)", url: "https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2025-12/MS2025%20-%20Vue%20d%27ensemble.pdf" },
  ],
  params: [
    { id: "taux", label: "Plafond", unite: "% du loyer", min: 50, max: 100, pas: 5, defaut: 90, nature: "politique" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "forte",
  precalc: ["aides-logement-loyer"],
  effetsNonChiffres: ["Report sur les loyers ou sur d'autres aides", "Distribution réelle des loyers (hypothèse du modèle)"],
  apply(p, ctx) {
    const c = ctx.services?.precalc?.["aides-logement-loyer"];
    if (!c) return {};
    const economie = interpoler(c.taux, c.economie, num(p, "taux") / 100);
    return { depenses: { social: -economie * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
