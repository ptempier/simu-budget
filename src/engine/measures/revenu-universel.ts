import type { MeasureDef } from "../types";
import { num, rampe } from "./_util";

export const revenuUniversel: MeasureDef = {
  id: "revenu-universel",
  label: "Revenu universel",
  categorie: "social",
  description:
    "Versement mensuel à une population cible, diminué des prestations qu'il remplace. Le financement doit être ajouté séparément, par exemple avec une mesure « Impôt ou taxe ».",
  sources: [
    { titre: "Sénat 2016 — entre 300 et 700 Md€/an pour 500 à 1 000 €/mois", url: "https://www.publicsenat.fr/actualites/politique/revenu-universel-un-cout-de-350-milliards-selon-un-institut-55697" },
    { titre: "Fondation Jean-Jaurès 2016 — 500 €/mois : ≈ 336 Md€/an" },
  ],
  params: [
    { id: "montant", label: "Montant mensuel", unite: "€", min: 0, max: 1500, pas: 1, defaut: 500, nature: "politique" },
    { id: "population", label: "Bénéficiaires", unite: "millions", min: 0.1, max: 68, pas: 0.05, defaut: 53.5, nature: "politique", aide: "≈ 53,5 M d'adultes ; moins pour une version ciblée (jeunes, sous condition de ressources…)" },
    { id: "substitution", label: "Prestations remplacées (RSA, prime d'activité…)", unite: "Md€", min: 0, max: 150, pas: 1, defaut: 40, nature: "hypothese" },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 10, pas: 1, defaut: 3, nature: "politique" },
  ],
  incertitude: "forte",
  effetsNonChiffres: ["Effets sur l'offre de travail très incertains", "Forte réduction de la pauvreté monétaire"],
  apply(p, ctx) {
    const brut = (num(p, "montant") * 12 * num(p, "population")) / 1000; // € × M = M€ → Md€
    const net = brut - num(p, "substitution");
    return { depenses: { social: net * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
