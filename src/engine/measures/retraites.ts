import type { MeasureDef, Params } from "../types";
import { num, str } from "./_util";
import { LOI_REFERENCE, RETRAITES, SOURCES_SUSPENSION, ecartRetraites, type Loi } from "./_retraites";

const OUI_NON = [{ valeur: "oui", label: "Oui" }, { valeur: "non", label: "Non" }];

/** Trajectoire d'un paramètre par génération : une hausse progresse de `pas` par génération, une baisse est immédiate. */
function trajectoire(ref: (g: number) => number, cible: number, pas: number, gDebut: number) {
  const palier = ref(2020); // niveau final de la loi en vigueur (64 ans, 172 trimestres)
  return (g: number) => {
    const r = ref(g);
    // Cible au plus égale au palier : la loi en vigueur, plafonnée à la cible (une baisse est immédiate).
    if (cible <= palier) return g >= gDebut ? Math.min(r, cible) : r;
    if (cible <= r || pas <= 0) return cible <= r ? cible : g >= gDebut ? cible : r;
    // une hausse part du niveau de la dernière génération non concernée, au rythme `pas`, sans descendre sous la référence
    return g < gDebut ? r : Math.min(cible, Math.max(r, ref(gDebut - 1) + (g - gDebut + 1) * pas));
  };
}

/** Législation de la réforme, à partir des paramètres et de la première génération concernée. */
export function loiReforme(p: Params, anneeDebut: number): Loi {
  let gDebut = 1950;
  while (gDebut + LOI_REFERENCE.aod(gDebut) < anneeDebut) gDebut++;
  return {
    aod: trajectoire(LOI_REFERENCE.aod, num(p, "age"), num(p, "vitesseAge") / 12, gDebut),
    aad: trajectoire(LOI_REFERENCE.aad, num(p, "ageTauxPlein"), num(p, "vitesseAge") / 12, gDebut),
    duree: trajectoire(LOI_REFERENCE.duree, num(p, "duree"), num(p, "vitesseDuree"), gDebut),
    tauxPleinParDuree: str(p, "tauxPleinParDuree") !== "non",
    ecartAnticipes: num(p, "ecartAnticipes"),
    decote: num(p, "decote") / 100,
    partDepartDecote: num(p, "partDepartDecote") / 100,
    plancher: num(p, "plancher"),
  };
}

/**
 * Retraites par génération : âge d'ouverture des droits, durée requise, âge du taux plein et départs anticipés.
 * Le modèle suit, génération par génération, qui part à quel âge sous la législation actuelle (réforme de 2023 suspendue par la LFSS 2026) et sous
 * la réforme, à partir des âges de départ observés par la DREES ; il est calé sur le chiffrage de la réforme de 2023
 * (≈ 18 Md€ en 2030 pour 17,7 annoncés).
 */
export const retraites: MeasureDef = {
  id: "retraites",
  label: "Retraites : âges et durée (par génération)",
  categorie: "retraites",
  description:
    "Réforme des âges et de la durée de cotisation, appliquée génération par génération à partir de la législation en vigueur : la réforme de 2023, suspendue par la LFSS 2026 pour les pensions prenant effet à partir du 1er septembre 2026 (62 ans et 9 mois et 170 trimestres pour la génération 1964, puis +3 mois par génération jusqu'à 64 ans pour la génération 1969 ; 172 trimestres dès 1966). Le modèle compte les pensions versées en plus ou en moins, les cotisations des personnes qui travaillent plus longtemps et les autres prestations (chômage, invalidité, minima) de celles qui ne sont plus en emploi.",
  sources: [
    ...RETRAITES.sources,
    ...SOURCES_SUSPENSION,
    { titre: "Insee Première n° 2044 : le taux d'emploi des 60-64 ans progresse de 3,4 points en 2024 et de 2,8 en 2023, sous l'effet de la réforme de 2023", url: "https://www.insee.fr/fr/statistiques/fichier/8391807/IP2044.pdf" },
  ],
  params: [
    { id: "age", label: "Âge d'ouverture des droits", unite: "ans", min: 60, max: 67, pas: 0.25, defaut: 64, nature: "politique" },
    { id: "duree", label: "Durée requise pour le taux plein", unite: "trimestres", min: 150, max: 184, pas: 1, defaut: 172, nature: "politique", aide: "172 = 43 ans ; 160 = 40 annuités ; 180 = 45 annuités" },
    { id: "ageTauxPlein", label: "Âge du taux plein quelle que soit la durée", unite: "ans", min: 62, max: 70, pas: 0.25, defaut: 67, nature: "politique" },
    { id: "vitesseAge", label: "Hausse des âges par génération", unite: "mois", min: 0, max: 12, pas: 1, defaut: 3, nature: "politique", aide: "0 = immédiate. Une baisse est toujours immédiate" },
    { id: "vitesseDuree", label: "Hausse de la durée par génération", unite: "trimestres", min: 0, max: 4, pas: 1, defaut: 1, nature: "politique" },
    { id: "tauxPleinParDuree", label: "La durée de cotisation donne le taux plein avant cet âge", defaut: "oui", nature: "politique", options: OUI_NON, aide: "Non : taux plein pour tous à l'âge ci-dessus, départ possible dès l'ouverture des droits avec décote" },
    { id: "decote", label: "Décote par année manquante", unite: "%", min: 0, max: 10, pas: 0.25, defaut: 5, nature: "politique", aide: "5 % aujourd'hui (1,25 % par trimestre, 20 trimestres au plus). Touche les 11 % d'assurés qui partent avec une décote" },
    { id: "plancher", label: "Trimestres minimum pour partir à l'âge légal avec décote", unite: "trimestres", min: 0, max: 172, pas: 1, defaut: 0, nature: "politique", aide: "0 = aucun plancher. En dessous, l'assuré attend d'atteindre ce nombre de trimestres (ou le taux plein)" },
    { id: "ecartAnticipes", label: "Départs anticipés (carrières longues…) : années avant l'âge légal", unite: "ans", min: 0, max: 4, pas: 0.25, defaut: 2, nature: "politique" },
    { id: "partDepartDecote", label: "Part qui part avec décote plutôt que d'attendre le taux plein", unite: "%", min: 0, max: 100, pas: 5, defaut: 30, nature: "hypothese", aide: "Ne joue que si la durée ne donne plus le taux plein" },
    { id: "gainParAn", label: "Hausse de la pension par année de départ plus tardive", unite: "%", min: 0, max: 6, pas: 0.5, defaut: 2.5, nature: "hypothese", aide: "Trimestres et points supplémentaires, surcote ; 2,5 % retrouve le chiffrage de la réforme de 2023" },
    { id: "partEnEmploi", label: "Part en emploi parmi ceux qui partent plus tard", unite: "%", min: 0, max: 100, pas: 5, defaut: 50, nature: "hypothese" },
    { id: "recettesActif", label: "Prélèvements d'un actif en plus, en % d'une pension moyenne", unite: "%", min: 0, max: 150, pas: 5, defaut: 70, nature: "hypothese", aide: "Cotisations et CSG sur un salaire d'environ 1,6 fois la pension moyenne" },
    { id: "transferts", label: "Autres prestations d'un non-actif, en % d'une pension moyenne", unite: "%", min: 0, max: 100, pas: 5, defaut: 40, nature: "hypothese", aide: "Chômage, invalidité, RSA, ASS pour ceux qui ne sont ni en emploi ni retraités" },
  ],
  incertitude: "moyenne",
  effetsNonChiffres: ["Effet sur l'offre de travail et la croissance potentielle", "Espérance de vie et pénibilité par profession", "Taille des générations (supposée constante, 781 000 départs par an)", "Proratisation et décote appliquées à toute la pension (base et complémentaire), approximation"],
  apply(p, ctx) {
    const e = ecartRetraites(LOI_REFERENCE, loiReforme(p, ctx.hyp.anneeDebut), ctx.annee, ctx.hyp.anneeDebut, num(p, "gainParAn") / 100);
    const pension = RETRAITES.pensionAnnuelle / 1e9;
    const enEmploi = num(p, "partEnEmploi") / 100;
    return {
      depenses: {
        retraites: e.pensions * ctx.scale,
        social: e.retardes * (1 - enEmploi) * (num(p, "transferts") / 100) * pension * ctx.scale,
      },
      recettes: { cotisations: e.retardes * enEmploi * (num(p, "recettesActif") / 100) * pension * ctx.scale },
    };
  },
};
