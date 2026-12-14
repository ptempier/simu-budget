import type { CourbePlafondAides, MeasureDef } from "../types";
import { interpoler, num, rampe, str } from "./_util";

export { interpoler };

/** Économie statique (Md€, législation 2025) et foyers touchés (millions) pour un plafond donné. */
export function effetPlafond(c: CourbePlafondAides, tauxPct: number, perimetre: string) {
  const p = c.perimetres[perimetre] ?? Object.values(c.perimetres)[0];
  return { economie: interpoler(c.taux, p.economie, tauxPct / 100), foyers: interpoler(c.taux, p.foyersTouches, tauxPct / 100), assiette: p.assiette };
}

/**
 * Plafond du total des aides sociales par adulte (Retailleau, mesure 03.05).
 * Calculé hors ligne par OpenFisca-France sur une population synthétique calée (voir precalc/), puis interpolé.
 */
export const plafondAides: MeasureDef = {
  id: "plafond-aides",
  label: "Plafond des aides sociales par adulte (en % du SMIC net)",
  categorie: "social",
  description:
    "Le total des prestations d'un foyer ne peut dépasser un pourcentage du SMIC net par adulte (1 426,30 € en 2025). Les retraites, le chômage, le handicap et la dépendance n'entrent pas dans ce calcul. Les prestations de chaque ménage sont calculées par OpenFisca-France (législation 2025) sur 10 000 ménages synthétiques. Les salaires suivent les déciles de l'Insee ; les poids sont calés sur l'Insee (types de ménages, emploi, chômage, statut d'occupation) et la DREES (retraités ; effectifs et dépenses 2023 du RSA, de la prime d'activité, des aides au logement et des prestations familiales). Le non-recours au RSA et à la prime d'activité suit les taux de la DREES. Effet statique : il n'intègre ni le retour à l'emploi ni le report vers d'autres aides. Les gratuités, tarifs sociaux et aides facultatives sont hors champ.",
  sources: [
    { titre: "Bruno Retailleau, mesure 03.05 : plafonner les aides sociales à 70 % du SMIC", url: "https://avecretailleau.fr/projet/mesure/plafonner-les-aides-sociales-a-70-du-smic" },
    { titre: "DREES, Minima sociaux et prestations sociales, édition 2025, vue d'ensemble", url: "https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2025-12/MS2025%20-%20Vue%20d%27ensemble.pdf" },
    { titre: "DREES, Minima sociaux et prestations sociales, édition 2025, fiche 33 : les prestations familiales", url: "https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2025-12/MS2025%20-%20Fiche%2033%20-%20Les%20prestations%20familiales.pdf" },
    { titre: "Insee, ménages selon la structure familiale (RP 2023)", url: "https://www.insee.fr/fr/statistiques/2381514" },
  ],
  params: [
    { id: "taux", label: "Plafond", unite: "% du SMIC net par adulte", min: 30, max: 150, pas: 5, defaut: 70, nature: "politique" },
    {
      id: "perimetre", label: "Aides comptées dans le plafond", defaut: "avec-famille", nature: "politique",
      options: [
        { valeur: "avec-famille", label: "RSA, prime d'activité, logement, prestations familiales" },
        { valeur: "minima-logement", label: "RSA, prime d'activité, logement" },
      ],
    },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 2, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "moyenne",
  precalc: ["plafond-aides"],
  effetsNonChiffres: [
    "Gratuités, tarifs sociaux et aides facultatives des collectivités (comptés par la mesure, absents du modèle)",
    "Retour à l'emploi ou report vers d'autres aides",
    "Compte social unique et lutte contre la fraude",
  ],
  apply(p, ctx) {
    const c = ctx.services?.precalc?.["plafond-aides"];
    if (!c) return {};
    const { economie } = effetPlafond(c, num(p, "taux"), str(p, "perimetre"));
    return { depenses: { social: -economie * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
