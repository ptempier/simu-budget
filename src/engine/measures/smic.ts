import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";

/**
 * Coût public d'une hausse du SMIC. Chiffrage agrégé publié, et non le précalcul OpenFisca : le coût dépend surtout des
 * allègements généraux sur les salaires entre 1 et 1,6 SMIC, que la population synthétique reproduit mal (tous les
 * salariés y sont comptés dans le privé, et trop de salaires entre 1 et 1,3 SMIC : 58,7 Md€ de réduction générale en
 * base). Le précalcul sert au budget des ménages (onglet Ménages) ; il servira au budget quand la population sera refaite.
 */
export const smic: MeasureDef = {
  id: "smic",
  label: "Hausse du SMIC",
  categorie: "travail",
  description:
    "Hausse du SMIC en %. Coût public net par point, tiré des chiffrages publiés : allègements de cotisations en plus, salaires publics, moins les cotisations, l'impôt et les prestations en moins. Le groupe d'experts SMIC (2017) chiffre 240 M€ par point, dont 260 M€ de salaires publics : le secteur privé est à peu près neutre. Les effets sur les ménages (prime d'activité, RSA, aides au logement, impôt) sont calculés par OpenFisca dans l'onglet Ménages. L'effet sur l'emploi est très débattu et reste réglable.",
  sources: [
    { titre: "Institut Montaigne 2022 — SMIC à 1 500 € net (+18 %) : 4,12 Md€/an, soit ≈ 0,23 Md€ par %", url: "https://www.institutmontaigne.org/presidentielle-2022" },
    { titre: "Fondation Jean-Jaurès, d'après le groupe d'experts SMIC (rapport 2017) : +1 % de SMIC dégrade le solde public de 240 M€, dont 260 M€ de rémunération des fonctionnaires (rapport original non relu : à vérifier)", url: "https://www.jean-jaures.org/publication/pour-une-hausse-progressive-du-smic-jusqua-1600-euros-accompagnee-dune-reduction-des-exonerations-sociales/" },
  ],
  params: [
    { id: "hausse", label: "Hausse du SMIC", unite: "%", min: 0, max: 30, pas: 0.5, defaut: 0, nature: "politique" },
    { id: "anneesMontee", label: "Étalée sur", unite: "ans", min: 1, max: 5, pas: 1, defaut: 2, nature: "politique" },
    {
      id: "coutParPct", label: "Coût public net par % de hausse", unite: "Md€", min: 0, max: 1, pas: 0.01, defaut: 0.23, nature: "hypothese",
      aide: "Institut Montaigne 2022 : 0,23 ; groupe d'experts SMIC 2017 : 0,24 (dont 0,26 de salaires publics). Plus cher si les salaires juste au-dessus du SMIC ne suivent pas (allègements en plus)",
    },
    { id: "chomagePour10", label: "Chômage supplémentaire pour +10 %", unite: "pt", min: -0.5, max: 1.5, pas: 0.05, defaut: 0.2, nature: "hypothese", aide: "Très incertain : de nul à significatif selon les études" },
  ],
  incertitude: "forte",
  // Budget des ménages par décile (onglet Ménages) : population recalculée par OpenFisca.
  precalc: ["smic"],
  effetsNonChiffres: [
    "Diffusion de la hausse aux salaires supérieurs (elle réduit le surcoût d'allègements)",
    "Pouvoir d'achat des bas salaires (onglet Ménages)",
    "Tassement de la hiérarchie salariale",
  ],
  apply(p, ctx) {
    const h = num(p, "hausse") * rampe(ctx.k, num(p, "anneesMontee"));
    return {
      depenses: { autres: h * num(p, "coutParPct") * ctx.scale },
      chomagePts: (h / 10) * num(p, "chomagePour10"),
    };
  },
};
