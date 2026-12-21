import type { MeasureDef } from "../types";
import { num, rampe, str } from "./_util";
import { SUCCESSIONS } from "./_assiettes";

const CIBLES: Record<string, string[]> = {
  top10: ["P90-95", "P95-99", "P99-99,9", "P99,9-100"],
  top1: ["P99-99,9", "P99,9-100"],
  top01: ["P99,9-100"],
};

/**
 * Droits de succession : hausse du taux effectif sur les plus gros héritages (répartition du flux hérité par
 * fractile, CAE note n° 69) et/ou élargissement de l'assiette chiffré par le CAE.
 */
export const droitsSuccession: MeasureDef = {
  id: "droits-succession",
  label: "Droits de succession (gros héritages, ligne directe)",
  categorie: "fiscalite",
  description:
    "Le flux annuel transmis est réparti par fractile d'héritiers (CAE) : le 1 % qui hérite le plus reçoit ≈20 % du flux et paie aujourd'hui ≈8 % de droits effectifs. La mesure porte le taux effectif du groupe visé à la valeur choisie. L'élargissement d'assiette (assurance-vie, Dutreil, démembrement) reprend les chiffrages du CAE, remis à l'échelle des droits de 2025. L'exonération de la ligne directe (enfants, petits-enfants) retire la part de ces héritiers dans les droits de succession (≈ 53 %, Cour des comptes) ; les donations ne sont pas touchées.",
  sources: SUCCESSIONS.sources,
  params: [
    {
      id: "cible", label: "Héritiers visés", defaut: "top1", nature: "politique",
      options: [
        { valeur: "top10", label: "Les 10 % qui héritent le plus (> ≈550 k€)" },
        { valeur: "top1", label: "Le 1 % qui hérite le plus (> ≈2 M€)" },
        { valeur: "top01", label: "Le 0,1 % qui hérite le plus (≈13 M€ en moyenne)" },
      ],
    },
    { id: "tauxEffectif", label: "Taux effectif visé sur ces héritages", unite: "%", min: 0, max: 60, pas: 1, defaut: 0, nature: "politique", aide: "0 = inchangé. Aujourd'hui ≈5,5 à 10 % selon le fractile" },
    {
      id: "assiette", label: "Élargissement de l'assiette", defaut: "aucun", nature: "politique",
      options: [
        { valeur: "aucun", label: "Aucun" },
        { valeur: "assiette-1", label: "CAE assiette 1 : Dutreil à 50 %, assurance-vie au barème, démembrement" },
        { valeur: "assiette-2", label: "CAE assiette 2 : tout le patrimoine reçu dans la vie, à sa valeur économique" },
      ],
    },
    {
      id: "ligneDirecte", label: "Successions en ligne directe", defaut: "taxees", nature: "politique",
      options: [
        { valeur: "taxees", label: "Taxées comme aujourd'hui" },
        { valeur: "exonerees", label: `Exonérées (≈ ${(SUCCESSIONS.successions * SUCCESSIONS.partLigneDirecte).toFixed(1).replace(".", ",")} Md€ de droits en moins)` },
      ],
      aide: "Ne pas cumuler avec une hausse du taux effectif : celle-ci porterait sur des héritages en partie exonérés",
    },
    { id: "flux", label: "Flux transmis chaque année", unite: "Md€", min: 250, max: 500, pas: 10, defaut: SUCCESSIONS.flux, nature: "hypothese", aide: "≈300 Md€ (CAE, 2021) à 464 Md€ (Institut Montaigne, 2025)" },
    { id: "evitement", label: "Part de la recette perdue par évitement", unite: "%", min: 0, max: 80, pas: 5, defaut: 25, nature: "hypothese", aide: "Donations anticipées, expatriation, montages : le CAE juge les réponses d'épargne limitées" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 10, pas: 1, defaut: 2, nature: "hypothese", aide: "Les droits ne tombent qu'au fil des décès" },
  ],
  incertitude: "moyenne",
  apply(p, ctx) {
    const t = num(p, "tauxEffectif") / 100;
    const vises = CIBLES[str(p, "cible")] ?? [];
    let hausse = 0;
    if (t > 0) for (const f of SUCCESSIONS.fractiles) if (vises.includes(f.id)) hausse += num(p, "flux") * f.part * Math.max(0, t - f.taux);
    const reforme = SUCCESSIONS.reformesCae[str(p, "assiette")] ?? 0;
    const assiette = (reforme * SUCCESSIONS.dmtg) / SUCCESSIONS.dmtgCae;
    const exoneration = str(p, "ligneDirecte") === "exonerees" ? SUCCESSIONS.successions * SUCCESSIONS.partLigneDirecte : 0;
    const total = (hausse + assiette) * (1 - num(p, "evitement") / 100) - exoneration;
    return { recettes: { autresImpots: total * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
