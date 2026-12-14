import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { ENVOIS_FONDS as E } from "./_assiettes";

/** Taxe sur les envois d'argent vers l'étranger. */
export const taxeTransferts: MeasureDef = {
  id: "taxe-transferts",
  label: "Taxe sur les transferts d'argent vers l'étranger",
  categorie: "fiscalite",
  description: `Assiette : envois de fonds des travailleurs depuis la France, ${E.montant} Md€ en 2020 (Banque de France), tous pays confondus. Une part de l'assiette fuit vers les espèces ou des circuits passant par d'autres pays : c'est le paramètre d'évitement.`,
  sources: [...E.sources],
  params: [
    { id: "taux", label: "Taux de la taxe", unite: "%", min: 0, max: 30, pas: 0.5, defaut: 0, nature: "politique" },
    { id: "partPaysTiers", label: "Part des envois vers les pays visés", unite: "%", min: 0, max: 100, pas: 5, defaut: 100, nature: "hypothese", aide: "La Banque de France ne distingue pas ici les destinations : 100 % est un majorant" },
    { id: "evitement", label: "Part de l'assiette qui échappe à la taxe", unite: "%", min: 0, max: 90, pas: 5, defaut: 30, nature: "hypothese", aide: "Espèces, circuits par d'autres pays ; la taxe américaine de 1 % (2026) sert de repère" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "forte",
  effetsNonChiffres: ["Baisse des transferts vers les pays d'origine"],
  apply(p, ctx) {
    const base = E.montant * (num(p, "partPaysTiers") / 100) * (1 - num(p, "evitement") / 100);
    return { recettes: { autresImpots: (num(p, "taux") / 100) * base * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
