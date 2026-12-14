import type { LegislationIR, Population, ReformeIR, ResultatIR, Tranche } from "./types";

/** Impôt d'un barème progressif sur un revenu x. */
export function impotBareme(x: number, bareme: Tranche[]): number {
  let t = 0;
  for (let i = 0; i < bareme.length; i++) {
    const bas = bareme[i].seuil;
    if (x <= bas) break;
    const haut = i + 1 < bareme.length ? bareme[i + 1].seuil : Infinity;
    t += (Math.min(x, haut) - bas) * bareme[i].taux;
  }
  return t;
}

/** Taux marginal d'un barème au niveau x. */
export function tauxMarginal(x: number, bareme: Tranche[]): number {
  let r = 0;
  for (const tr of bareme) if (x > tr.seuil) r = tr.taux;
  return r;
}

/** Revenu net après abattement de 10 % (plancher et plafond par déclarant). */
export function netAbattement(brut: number, a: { taux: number; min: number; max: number }, declarants: number): number {
  if (brut <= 0) return 0;
  const ab = Math.min(brut, Math.max(a.min * declarants, Math.min(brut * a.taux, a.max * declarants)));
  return brut - ab;
}

/** Montant brut qui donne un revenu net `net` après abattement (inverse de netAbattement). */
export function brutDepuisNet(net: number, a: { taux: number; min: number; max: number }, declarants: number): number {
  if (net <= 0) return 0;
  const candidats = [net / (1 - a.taux), net + a.min * declarants, net + a.max * declarants];
  for (const b of candidats) if (Math.abs(netAbattement(b, a, declarants) - net) < 1e-6) return b;
  return net / (1 - a.taux);
}

/** Abattement des 65 ans et plus pour un revenu net global donné, par personne éligible. */
export function abattementAge(rng: number, leg: LegislationIR): number {
  let m = 0;
  for (const t of leg.abattementAge) if (rng >= t.seuil) m = t.montant;
  return m;
}

/**
 * Revenu net global qui donne un revenu net imposable `rni` une fois l'abattement « âge » déduit
 * (inverse ; au voisinage des seuils l'inverse exact n'existe pas, on prend le plus proche).
 */
export function rngDepuisRni(rni: number, personnes65: number, leg: LegislationIR): number {
  if (personnes65 === 0 || rni <= 0) return Math.max(0, rni);
  let meilleur = rni, ecart = Infinity;
  for (const t of leg.abattementAge) {
    const rng = rni + t.montant * personnes65;
    const e = Math.abs(rng - abattementAge(rng, leg) * personnes65 - rni);
    if (e < ecart) { ecart = e; meilleur = rng; }
  }
  return meilleur;
}

/**
 * Impôt au barème d'un foyer, après plafonnement du quotient familial et décote.
 * `parts` total, `couple` (2 parts de base sinon 1), `parentIsole` (case T).
 */
export function impotFoyer(rni: number, parts: number, couple: boolean, parentIsole: boolean, leg: LegislationIR): number {
  if (rni <= 0) return 0;
  const base = couple ? 2 : 1;
  const brut = impotBareme(rni / parts, leg.bareme) * parts;
  let impot = brut;
  if (parts > base) {
    const sansEnfants = impotBareme(rni / base, leg.bareme) * base;
    const demiParts = Math.round((parts - base) * 2);
    const plafond = parentIsole
      ? leg.plafondDemiPartParentIsole + Math.max(0, demiParts - 2) * leg.plafondDemiPart
      : demiParts * leg.plafondDemiPart;
    impot = Math.max(brut, sansEnfants - plafond);
  }
  const seuil = couple ? leg.decote.seuilCouple : leg.decote.seuilCelib;
  if (leg.decote.taux > 0) {
    const decote = Math.max(0, seuil - leg.decote.taux * impot);
    impot = Math.max(0, impot - decote);
  }
  return impot;
}

/** Applique une réforme paramétrique à une législation (copie). */
export function appliquerReforme(leg: LegislationIR, r: ReformeIR): LegislationIR {
  const f = r.facteurSeuils ?? 1;
  let bareme: Tranche[] = leg.bareme.map((t, i) => ({
    seuil: t.seuil * f,
    taux: i === 0 ? t.taux : (r.taux?.[i - 1] ?? t.taux),
  }));
  if (r.trancheSup && r.trancheSup.taux > 0) {
    const s = r.trancheSup.seuil;
    bareme = bareme.filter((t) => t.seuil < s);
    bareme.push({ seuil: s, taux: r.trancheSup.taux });
  }
  const cf = r.cehrFacteur ?? 1;
  const cehr = (b: Tranche[]) => b.map((t) => ({ ...t, taux: t.taux * cf }));
  return {
    ...leg,
    bareme,
    plafondDemiPart: r.plafondDemiPart ?? leg.plafondDemiPart,
    decote: r.decote === false ? { ...leg.decote, taux: 0 } : leg.decote,
    cehr: { celib: cehr(leg.cehr.celib), couple: cehr(leg.cehr.couple) },
    tauxPFU: r.tauxPFU ?? leg.tauxPFU,
    capitalAuBareme: r.capitalAuBareme ?? leg.capitalAuBareme,
    abattementPensions: { ...leg.abattementPensions, max: r.plafondAbattementPensions ?? leg.abattementPensions.max },
    abattementAge: r.abattementAge === false ? leg.abattementAge.map((t) => ({ ...t, montant: 0 })) : leg.abattementAge,
    partsSupDeuxiemeEnfant: r.partPleineDeuxiemeEnfant ? 0.5 : leg.partsSupDeuxiemeEnfant,
  };
}

/** Calcule l'IR de toute la population. Boucle simple sur des colonnes typées : ~3 000 cellules en < 1 ms. */
export function calculIR(pop: Population, leg: LegislationIR): ResultatIR {
  const n = pop.n;
  const rni = new Float64Array(n), bareme = new Float64Array(n), cehr = new Float64Array(n);
  const net = new Float64Array(n), tmi = new Float64Array(n), pfu = new Float64Array(n);
  const auBareme = leg.capitalAuBareme === true;
  const sup2e = leg.partsSupDeuxiemeEnfant ?? 0;
  let totalNet = 0, totalBareme = 0, totalCehr = 0, totalPfu = 0;
  for (let i = 0; i < n; i++) {
    const couple = pop.couple[i] === 1;
    const d = couple ? 2 : 1;
    const rng = netAbattement(pop.salaires[i], leg.abattementSalaires, d) + netAbattement(pop.pensions[i], leg.abattementPensions, d)
      + pop.autresRevenus[i] + (auBareme ? pop.capitaux[i] : 0);
    const r = Math.max(0, rng - abattementAge(rng, leg) * pop.age65[i]);
    rni[i] = r;
    const parts = pop.parts[i] + (pop.enfants[i] >= 2 ? sup2e : 0);
    bareme[i] = impotFoyer(r, parts, couple, pop.parentIsole[i] === 1, leg);
    const rfr = r + (auBareme ? 0 : pop.capitaux[i]) + pop.horsBareme[i];
    cehr[i] = impotBareme(rfr, couple ? leg.cehr.couple : leg.cehr.celib);
    pfu[i] = auBareme ? 0 : leg.tauxPFU * pop.capitaux[i];
    net[i] = bareme[i] + cehr[i] + pfu[i] - pop.rici[i];
    tmi[i] = tauxMarginal(r / parts, leg.bareme);
    const w = pop.poids[i];
    totalNet += w * net[i];
    totalBareme += w * bareme[i];
    totalCehr += w * cehr[i];
    totalPfu += w * pfu[i];
  }
  return { rni, bareme, cehr, pfu, net, tmi, totalNet, totalBareme, totalCehr, totalPfu };
}
