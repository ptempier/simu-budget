import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { ALLEGEMENTS } from "./_assiettes";

const T = ALLEGEMENTS.tranches;

/** Emplois par euro d'allègement, tranche par tranche : élasticité / coût employeur annuel du salarié médian. */
export const emploisParMd = T.map((t) => (t.elasticite * 1e9) / (ALLEGEMENTS.smicAnnuel * t.salaire * (1 + t.tauxEmployeur)));

/**
 * Allègements généraux de cotisations patronales, tranche de salaire par tranche. L'effet sur l'emploi vient des
 * élasticités publiées par Bozio et Wasmer : il n'y a donc pas de multiplicateur macro en plus (instrument « structurel »).
 */
export const allegementsGeneraux: MeasureDef = {
  id: "allegements-generaux",
  label: "Allègements généraux de cotisations patronales",
  categorie: "travail",
  description:
    `Hausse ou baisse des allègements (${ALLEGEMENTS.total} Md€ en 2025), en % de leur montant dans chaque tranche de salaire : ` +
    T.map((t) => `${t.label} ${((t.part * ALLEGEMENTS.total)).toFixed(1)} Md€`).join(", ") +
    ". Réduire les allègements renchérit surtout le travail peu payé : l'emploi baisse selon les élasticités du rapport Bozio-Wasmer, les cotisations et la CSG de ces emplois sont perdues et le chômage monte.",
  sources: ALLEGEMENTS.sources,
  params: [
    ...T.map((t) => ({
      id: t.id, label: `Allègements ${t.label}`, unite: "%", min: -100, max: 100, pas: 5, defaut: 0, nature: "politique" as const,
      aide: `−100 = suppression des ${(t.part * ALLEGEMENTS.total).toFixed(1)} Md€ d'allègements de la tranche ; +20 = 20 % d'allègements en plus`,
    })),
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 10, pas: 1, defaut: 1, nature: "politique" },
    {
      id: "elasticite", label: "Sensibilité de l'emploi au coût du travail", unite: "× Bozio-Wasmer", min: 0, max: 2, pas: 0.1, defaut: 1, nature: "hypothese",
      aide: "1 = élasticités du rapport (−0,61 près du SMIC à −0,17 au-delà de 2,5 SMIC). 0 = aucun effet sur l'emploi (chiffrage statique)",
    },
    { id: "delaiEmploi", label: "Délai d'ajustement de l'emploi", unite: "ans", min: 1, max: 10, pas: 1, defaut: 3, nature: "hypothese" },
    {
      id: "partChomage", label: "Part des emplois perdus qui deviennent du chômage", unite: "%", min: 0, max: 100, pas: 5, defaut: 100, nature: "hypothese",
      aide: "Le reste quitte la population active (retraite, inactivité) : moins de chômage affiché, mais les cotisations sont perdues de la même façon",
    },
  ],
  instrument: "structurel",
  incertitude: "moyenne",
  effetsNonChiffres: [
    "Effet sur les salaires (une hausse de cotisations est en partie répercutée sur le salaire brut)",
    "Prime d'activité, RSA et impôt sur le revenu des emplois créés ou perdus",
    "Barème 2026 (réduction générale unique jusqu'à 3 SMIC) : la répartition par tranche est celle du barème 2024",
  ],
  apply(p, ctx) {
    const r = rampe(ctx.k, num(p, "rampe"));
    const rEmploi = rampe(ctx.k, num(p, "rampe") + num(p, "delaiEmploi") - 1);
    let direct = 0;
    let emplois = 0;
    let pertes = 0;
    T.forEach((t, i) => {
      const montant = (num(p, t.id) / 100) * t.part * ALLEGEMENTS.total; // Md€ d'allègements en plus (+) ou en moins (−)
      direct += montant;
      const e = montant * emploisParMd[i] * num(p, "elasticite") * rEmploi; // emplois créés (+) ou détruits (−)
      emplois += e;
      pertes += (e * ALLEGEMENTS.smicAnnuel * t.salaire * (t.prelevementsSalarie + t.tauxEmployeur)) / 1e9;
    });
    return {
      recettes: { cotisations: (-direct * r + pertes) * ctx.scale },
      chomagePts: (-emplois * (num(p, "partChomage") / 100) / ALLEGEMENTS.populationActive) * 100,
    };
  },
};
