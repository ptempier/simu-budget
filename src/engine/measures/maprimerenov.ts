import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";
import { ANAH } from "./_assiettes";

/** MaPrimeRénov' : baisse de la dotation de l'État à l'Anah. */
export const maprimerenov: MeasureDef = {
  id: "maprimerenov",
  label: "MaPrimeRénov' (dotation de l'État à l'Anah)",
  categorie: "etat",
  description: `Dotation de l'État à l'Anah : ≈ ${ANAH.dotation.toFixed(2)} Md€ en 2026 (1,2 au PLF 2027). Le reste du budget de l'Anah vient des certificats d'économies d'énergie, payés par les fournisseurs d'énergie et répercutés sur les factures : le réduire ne change pas le solde public. Une économie supérieure à la dotation suppose de toucher à d'autres dispositifs.`,
  sources: [...ANAH.sources],
  params: [
    { id: "baisse", label: "Baisse de la dotation de l'État à l'Anah", unite: "%", min: 0, max: 100, pas: 1, defaut: 0, nature: "politique" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 1, nature: "hypothese" },
  ],
  instrument: "demande",
  incertitude: "faible",
  effetsNonChiffres: ["Moins de rénovations énergétiques (emploi dans le bâtiment, factures, émissions)"],
  apply(p, ctx) {
    return { depenses: { autres: -(num(p, "baisse") / 100) * ANAH.dotation * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
