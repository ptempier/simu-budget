import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { PRODUCTION } from "./_assiettes";

const AUTRES_MAX = PRODUCTION.total - PRODUCTION.cvae - PRODUCTION.cfe - PRODUCTION.c3s;

/**
 * Baisse des impôts de production, impôt par impôt sur leur produit 2025. Ces impôts sont déductibles du résultat :
 * les supprimer augmente le bénéfice imposable, donc l'impôt sur les sociétés (retour réglable).
 */
export const impotsProduction: MeasureDef = {
  id: "impots-production",
  label: "Impôts de production (CVAE, CFE, C3S et autres)",
  categorie: "fiscalite",
  description:
    `Suppression totale ou partielle de chaque impôt, sur son produit 2025 (la CVAE peut aussi être relevée) : CVAE ${PRODUCTION.cvae} Md€, CFE ${PRODUCTION.cfe} Md€, C3S ${PRODUCTION.c3s} Md€. Les autres impôts de production pèsent ${AUTRES_MAX.toFixed(1)} Md€ (${PRODUCTION.total} Md€ au total) : une baisse non ventilée ne peut pas dépasser ce montant. Une partie revient en impôt sur les sociétés.`,
  sources: PRODUCTION.sources,
  params: [
    { id: "cvae", label: "CVAE supprimée", unite: "%", min: -100, max: 100, pas: 1, defaut: 0, nature: "politique", aide: "Négatif : CVAE rétablie ou relevée (−100 % double son produit actuel)" },
    { id: "cfe", label: "CFE supprimée", unite: "%", min: 0, max: 100, pas: 5, defaut: 0, nature: "politique" },
    { id: "c3s", label: "C3S supprimée", unite: "%", min: 0, max: 100, pas: 5, defaut: 0, nature: "politique" },
    { id: "autres", label: "Baisse des autres impôts de production", unite: "Md€", min: 0, max: Math.floor(AUTRES_MAX), pas: 0.5, defaut: 0, nature: "politique", aide: "Taxe foncière des entreprises, versement mobilité, taxes sur les salaires…" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 10, pas: 1, defaut: 1, nature: "hypothese" },
    {
      id: "retourIS", label: "Part récupérée en impôt sur les sociétés", unite: "%", min: 0, max: 25, pas: 1, defaut: 20, nature: "hypothese",
      aide: "Taux d'IS de 25 %, moins la part des entreprises déficitaires qui n'en paient pas",
    },
  ],
  instrument: "offre",
  incertitude: "faible",
  effetsNonChiffres: ["Effets sur l'investissement et l'emploi industriels", "Compensation des collectivités locales (CFE)"],
  apply(p, ctx) {
    const brut =
      (num(p, "cvae") / 100) * PRODUCTION.cvae +
      (num(p, "cfe") / 100) * PRODUCTION.cfe +
      (num(p, "c3s") / 100) * PRODUCTION.c3s +
      Math.min(num(p, "autres"), AUTRES_MAX);
    const r = rampe(ctx.k, num(p, "rampe")) * ctx.scale;
    return { recettes: { autresImpots: -brut * r, is: brut * (num(p, "retourIS") / 100) * r } };
  },
};
