import type { CiblesIR, DonneesIrcom, LegislationIR, Population } from "./types";
import { impotFoyer, netAbattement, abattementAge } from "./ir";
import { construirePopulation, partCapitaux, repartirRevenus, type OptionsPopulation } from "./population";

/** À incrémenter si l'algorithme de construction ou de calage change : invalide les calages enregistrés. */
export const VERSION_CALAGE = 3;

export interface Calage {
  population: Population;
  partHorsBareme: number[]; // par bande
  ecarts: { bande: string; cible: number; simule: number }[]; // impôt au barème par part, €
}

/** Calage enregistré (src/data/population/calage-ir-*.json) : évite de refaire la dichotomie à chaque chargement. */
export interface CalageEnregistre {
  version: number;
  empreinte: string;
  partHorsBareme: number[];
}

/** Impôt au barème moyen par part d'une bande (ne calcule que les cellules de la bande). */
function baremeParPartBande(pop: Population, leg: LegislationIR, ib: number): number {
  let imp = 0, parts = 0;
  for (let i = 0; i < pop.n; i++) {
    if (pop.bande[i] !== ib || pop.poids[i] === 0) continue;
    const couple = pop.couple[i] === 1, d = couple ? 2 : 1;
    const rng = netAbattement(pop.salaires[i], leg.abattementSalaires, d) + netAbattement(pop.pensions[i], leg.abattementPensions, d) + pop.autresRevenus[i];
    const rni = Math.max(0, rng - abattementAge(rng, leg) * pop.age65[i]);
    imp += pop.poids[i] * impotFoyer(rni, pop.parts[i], couple, pop.parentIsole[i] === 1, leg);
    parts += pop.poids[i] * pop.parts[i];
  }
  return imp / parts;
}

function ecarts(pop: Population, leg: LegislationIR): Calage["ecarts"] {
  return pop.bandes.map((b, ib) => ({ bande: b.id, cible: b.baremePart, simule: baremeParPartBande(pop, leg, ib) }));
}

/** Empreinte (FNV-1a 32 bits) des données d'entrée du calage. */
export function empreinteCalage(c: CiblesIR, ircom: DonneesIrcom, leg: LegislationIR): string {
  const txt = JSON.stringify([VERSION_CALAGE, c, ircom, leg]);
  let h = 0x811c9dc5;
  for (let i = 0; i < txt.length; i++) {
    h ^= txt.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/**
 * Calage : pour chaque bande, cherche par dichotomie la part du RFR hors barème
 * (capitaux au PFU, au minimum ceux déduits des impositions forfaitaires, et revenus exonérés) qui reproduit l'impôt au barème publié.
 * Une seule inconnue par bande ; tout le reste vient des données ou de la législation.
 */
export function calerPopulation(c: CiblesIR, ircom: DonneesIrcom, leg: LegislationIR, opts: OptionsPopulation = {}): Calage {
  const pop = construirePopulation(c, ircom, leg, opts);
  const nb = pop.bandes.length;
  const s = new Float64Array(nb);
  for (let ib = 0; ib < nb; ib++) {
    const cible = pop.bandes[ib].baremePart;
    // Le hors-barème contient au moins les capitaux au PFU, connus par les impositions forfaitaires publiées
    let lo = partCapitaux(pop.bandes[ib], leg), hi = 0.95;
    s[ib] = lo;
    repartirRevenus(pop, s, leg);
    // Montants publiés arrondis à 10 € par part : à moins de 5 € près, la cible est atteinte sans hors-barème.
    if (baremeParPartBande(pop, leg, ib) <= cible + 5) continue;
    for (let it = 0; it < 30; it++) {
      s[ib] = (lo + hi) / 2;
      repartirRevenus(pop, s, leg);
      if (baremeParPartBande(pop, leg, ib) > cible) lo = s[ib];
      else hi = s[ib];
    }
  }
  repartirRevenus(pop, s, leg);
  return { population: pop, partHorsBareme: [...s], ecarts: ecarts(pop, leg) };
}

/** Reconstruit la population à partir d'un calage enregistré (rapide : pas de dichotomie). */
export function appliquerCalage(c: CiblesIR, ircom: DonneesIrcom, leg: LegislationIR, parts: number[], opts: OptionsPopulation = {}): Calage {
  const pop = construirePopulation(c, ircom, leg, opts);
  repartirRevenus(pop, Float64Array.from(parts), leg);
  return { population: pop, partHorsBareme: [...parts], ecarts: ecarts(pop, leg) };
}
