import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { ARRETS_MALADIE as AM } from "./_assiettes";

/** Arrêts maladie : jours de carence des agents publics et indemnités journalières du régime général. */
export const arretsMaladie: MeasureDef = {
  id: "arrets-maladie",
  label: "Arrêts maladie (carence, indemnités journalières)",
  categorie: "secu",
  description:
    `Indemnités journalières maladie : ${AM.ijMaladie} Md€ en 2024 (régimes de base). Les absences pour raison de santé des agents publics coûtent ${AM.absencesAgentsPublics} Md€ (2022). Chiffrage des jours de carence de la fonction publique repris des inspections générales (2e jour 174 M€, 3 jours 289 M€).`,
  sources: AM.sources,
  params: [
    { id: "carenceFP", label: "Jours de carence dans la fonction publique", unite: "jours", min: 1, max: 3, pas: 1, defaut: 1, nature: "politique", aide: "1 aujourd'hui ; 3 comme dans le privé" },
    {
      id: "baisseIJ", label: "Baisse des indemnités journalières maladie", unite: "%", min: 0, max: 50, pas: 1, defaut: 0, nature: "politique",
      aide: "Taux de remplacement, plafond ou non-indemnisation des arrêts courts, en % des 12,1 Md€ d'IJ maladie",
    },
    {
      id: "report", label: "Part reportée sur les employeurs publics", unite: "%", min: 0, max: 100, pas: 5, defaut: 20, nature: "hypothese",
      aide: "Hôpitaux, collectivités et État complètent les IJ de leurs agents ; l'essentiel du report tombe sur les employeurs privés et la prévoyance, hors administrations",
    },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "moyenne",
  effetsNonChiffres: ["Changement des comportements d'arrêt (présentéisme, arrêts plus longs)", "Coût pour les employeurs privés et la prévoyance"],
  apply(p, ctx) {
    const j = Math.round(num(p, "carenceFP"));
    const carence = AM.carenceFP[Math.min(3, Math.max(1, j))];
    const ij = (num(p, "baisseIJ") / 100) * AM.ijMaladie * (1 - num(p, "report") / 100);
    const r = rampe(ctx.k, num(p, "rampe")) * ctx.scale;
    return { depenses: { sante: -ij * r, fonctionPublique: -carence * r } };
  },
};
