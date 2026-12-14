import type { Bande, CibleTranche, CiblesIR, DonneesIrcom, LegislationIR, Population } from "./types";
import { brutDepuisNet, rngDepuisRni } from "./ir";

/** Types de foyers : nombre de parts, couple, parent isolé. */
export const TYPES_FOYER = [
  { id: "celib", parts: 1, couple: 0, parentIsole: 0, enfants: 0 },
  { id: "couple", parts: 2, couple: 1, parentIsole: 0, enfants: 0 },
  { id: "couple1e", parts: 2.5, couple: 1, parentIsole: 0, enfants: 1 },
  { id: "couple2e", parts: 3, couple: 1, parentIsole: 0, enfants: 2 },
  { id: "couple3e", parts: 4, couple: 1, parentIsole: 0, enfants: 3 },
  { id: "isole1e", parts: 2, couple: 0, parentIsole: 1, enfants: 1 },
] as const;

/** Répartition des foyers « non célibataires » entre types (HYPOTHÈSE, ordre de grandeur INSEE). */
const MIX_NON_CELIB = [0, 0.45, 0.18, 0.2, 0.08, 0.09];

export interface OptionsPopulation {
  cellulesParBande?: number; // finesse de la distribution des revenus dans chaque bande
}

/** Deux profils par bande : « revenus du travail » (0) et « revenus du patrimoine » (1), qui concentre le hors-barème. */
export const POIDS_PROFIL_PATRIMOINE = 0.5; // HYPOTHÈSE : deux profils de même poids

const N = (x: number | null): number => x ?? 0;

/**
 * Décompose les cibles publiées (déciles + 1 % + 0,1 %) en 12 bandes disjointes :
 * D1…D9, P90-99, P99-99,9, P99,9-100. Les moyennes « par part » des bandes déduites
 * sont pondérées par le nombre de parts.
 */
export function bandes(c: CiblesIR): Bande[] {
  const d = c.deciles;
  const champs = ["rfrPart", "baremePart", "forfaitairesPart", "cehrPart", "riciPart", "netPart"] as const;
  const decile = (i: number): CibleTranche => ({
    seuilBasRfrPart: d.seuilBasRfrPart[i] ?? null,
    parts: N(d.parts[i]),
    rfrPart: N(d.rfrPart[i]), baremePart: N(d.baremePart[i]), forfaitairesPart: N(d.forfaitairesPart[i]),
    cehrPart: N(d.cehrPart[i]), riciPart: N(d.riciPart[i]), netPart: N(d.netPart[i]),
  });
  /** Bande = tout − sous-ensemble, en totaux de parts. */
  const difference = (tout: CibleTranche, fTout: number, sous: CibleTranche, fSous: number): CibleTranche => {
    const pTout = tout.parts * fTout, pSous = sous.parts * fSous, p = pTout - pSous;
    const r = { seuilBasRfrPart: tout.seuilBasRfrPart, parts: p / (fTout - fSous) } as CibleTranche;
    for (const k of champs) r[k] = (tout[k] * pTout - sous[k] * pSous) / p;
    return r;
  };
  const out: Bande[] = [];
  for (let i = 0; i < 9; i++) {
    out.push({ ...decile(i), id: `D${i + 1}`, part: 0.1, seuilBasRfrPart: d.seuilBasRfrPart[i] ?? 0, seuilHautRfrPart: d.seuilBasRfrPart[i + 1] ?? null });
  }
  const d10 = decile(9);
  out.push({ ...difference(d10, 0.1, c.top1, 0.01), id: "P90-99", part: 0.09, seuilHautRfrPart: c.top1.seuilBasRfrPart });
  out.push({ ...difference(c.top1, 0.01, c.top01, 0.001), id: "P99-99,9", part: 0.009, seuilHautRfrPart: c.top01.seuilBasRfrPart });
  out.push({ ...c.top01, id: "P99,9-100", part: 0.001, seuilHautRfrPart: null });
  return out;
}

/** Valeurs de RFR par part dans une bande : K quantiles, moyenne exactement égale à la cible. */
export function quantilesBande(b: Bande, K: number): number[] {
  const L = N(b.seuilBasRfrPart), m = b.rfrPart;
  const xs: number[] = [];
  for (let j = 0; j < K; j++) {
    const u = (j + 0.5) / K;
    if (b.seuilHautRfrPart === null) {
      const alpha = m / (m - L); // Pareto de moyenne m au-dessus de L
      xs.push(L * Math.pow(1 - u, -1 / alpha));
    } else {
      const U = b.seuilHautRfrPart;
      const a = Math.max(0.05, (U - L) / Math.max(1, m - L) - 1); // densité L + (U−L)·u^a, moyenne L + (U−L)/(1+a)
      xs.push(L + (U - L) * Math.pow(u, a));
    }
  }
  const moy = xs.reduce((s, x) => s + x, 0) / K;
  const f = moy > L ? (m - L) / (moy - L) : 1;
  return xs.map((x) => L + (x - L) * f);
}

/** Poids des types de foyer pour un nombre moyen de parts donné. */
export function mixTypes(partsMoyennes: number): number[] {
  const mNon = TYPES_FOYER.reduce((s, t, i) => s + t.parts * MIX_NON_CELIB[i], 0);
  const lambda = Math.min(1, Math.max(0, (partsMoyennes - 1) / (mNon - 1)));
  return TYPES_FOYER.map((_, i) => (i === 0 ? 1 - lambda : 0) + lambda * MIX_NON_CELIB[i]);
}

/** Tranche IRCOM (RFR par foyer) contenant un revenu. */
export function trancheIrcom(rfr: number, ircom: DonneesIrcom): number {
  const t = ircom.tranches;
  for (let k = t.length - 1; k >= 0; k--) if (rfr >= t[k].min) return k;
  return 0;
}

/** Part des capitaux dans le RFR d'une bande, déduite des impositions forfaitaires publiées (PFU). */
export function partCapitaux(b: Bande, leg: LegislationIR): number {
  return b.rfrPart > 0 ? Math.min(0.95, b.forfaitairesPart / leg.tauxPFU / b.rfrPart) : 0;
}

/**
 * Construit la population synthétique (non calée : hors-barème = capitaux seulement).
 * Une cellule = bande × quantile de revenu × type de foyer × profil (travail/patrimoine) × âge (actif/65 ans et plus).
 * L'âge et la part des pensions viennent d'IRCOM, tranche de RFR par tranche de RFR.
 */
export function construirePopulation(c: CiblesIR, ircom: DonneesIrcom, leg: LegislationIR, opts: OptionsPopulation = {}): Population {
  const K = opts.cellulesParBande ?? 40;
  const bs = bandes(c);
  const T = TYPES_FOYER.length;
  const n = bs.length * K * T * 2 * 2;
  const pop: Population = {
    n, bandes: bs,
    bande: new Uint8Array(n), profil: new Uint8Array(n), age65: new Uint8Array(n), partPensions: new Float64Array(n),
    poids: new Float64Array(n), parts: new Float64Array(n),
    couple: new Uint8Array(n), parentIsole: new Uint8Array(n), enfants: new Uint8Array(n), rfr: new Float64Array(n),
    salaires: new Float64Array(n), pensions: new Float64Array(n), autresRevenus: new Float64Array(n), capitaux: new Float64Array(n), horsBareme: new Float64Array(n),
    rici: new Float64Array(n),
  };
  let i = 0;
  bs.forEach((b, ib) => {
    const xs = quantilesBande(b, K);
    const mix = mixTypes(b.parts);
    const sansEnfant = TYPES_FOYER.reduce((sum, t, k) => sum + (t.parts <= 2 && !t.parentIsole ? mix[k] : 0), 0);
    for (const x of xs) {
      for (let t = 0; t < T; t++) {
        const ty = TYPES_FOYER[t];
        const rfr = Math.max(0, x) * ty.parts;
        const tr = ircom.tranches[trancheIrcom(rfr, ircom)];
        // Part des foyers déclarant des pensions dans la tranche IRCOM, portée par les types sans enfant
        const sigma = tr.foyersPensions / tr.foyers;
        const senior = ty.parts <= 2 && !ty.parentIsole ? Math.min(1, sigma / Math.max(sansEnfant, 1e-9)) : 0;
        for (let pr = 0; pr < 2; pr++) for (let ag = 0; ag < 2; ag++, i++) {
          pop.bande[i] = ib;
          pop.profil[i] = pr;
          pop.age65[i] = ag === 1 ? (ty.couple ? 2 : 1) : 0;
          pop.poids[i] = ((c.foyers * b.part * mix[t]) / K)
            * (pr === 1 ? POIDS_PROFIL_PATRIMOINE : 1 - POIDS_PROFIL_PATRIMOINE)
            * (ag === 1 ? senior : 1 - senior);
          pop.parts[i] = ty.parts;
          pop.couple[i] = ty.couple;
          pop.parentIsole[i] = ty.parentIsole;
          pop.enfants[i] = ty.enfants;
          pop.rfr[i] = rfr;
          pop.rici[i] = b.riciPart * ty.parts;
        }
      }
    }
  });
  pop.ircom = ircom;
  repartirRevenus(pop, Float64Array.from(bs, (b) => partCapitaux(b, leg)), leg);
  return pop;
}

/** Part d'une grandeur moyenne `s` portée par un profil (le profil patrimoine la concentre). */
export function partProfil(s: number, profil: number): number {
  const w = POIDS_PROFIL_PATRIMOINE;
  const patrimoine = Math.min(0.95, s / w);
  return profil === 1 ? patrimoine : (s - w * patrimoine) / (1 - w);
}

/**
 * Répartit le RFR de chaque cellule : capitaux au PFU (part fixée par les données), autres revenus hors barème
 * (part totale `s[bande]`, calée), et le reste en salaires et pensions déclarés, avant abattements,
 * tels que le revenu net imposable retombe juste après abattements de 10 % et abattement « âge ».
 */
export function repartirRevenus(pop: Population, s: Float64Array, leg: LegislationIR): void {
  const cap = pop.bandes.map((b) => partCapitaux(b, leg));
  const rng = new Float64Array(pop.n);
  for (let i = 0; i < pop.n; i++) {
    const ib = pop.bande[i], pr = pop.profil[i];
    const total = partProfil(Math.max(s[ib], cap[ib]), pr);
    const capitaux = Math.min(total, partProfil(cap[ib], pr));
    pop.capitaux[i] = pop.rfr[i] * capitaux;
    pop.horsBareme[i] = pop.rfr[i] * (total - capitaux);
    rng[i] = rngDepuisRni(pop.rfr[i] * (1 - total), pop.age65[i], leg);
  }
  // Composition du revenu au barème, tranche IRCOM par tranche : salaires et pensions publiés (nets de l'abattement
  // de 10 %, approché à 10 %), le reste en « autres revenus » (indépendants, fonciers…). Les pensions vont d'abord
  // aux foyers de 65 ans et plus ; le reliquat éventuel aux autres (invalidité, réversion…).
  const fSal = new Float64Array(pop.n), fPen = new Float64Array(pop.n);
  if (pop.ircom) {
    const tr = pop.ircom.tranches;
    const tot = new Float64Array(tr.length), sen = new Float64Array(tr.length), k = new Uint8Array(pop.n);
    for (let i = 0; i < pop.n; i++) {
      k[i] = trancheIrcom(pop.rfr[i], pop.ircom);
      tot[k[i]] += pop.poids[i] * rng[i];
      if (pop.age65[i]) sen[k[i]] += pop.poids[i] * rng[i];
    }
    const regle = tr.map((t, j) => {
      let P = 0.9 * t.pensions, S = 0.9 * t.salaires;
      if (P + S > tot[j]) { const f = tot[j] / (P + S); P *= f; S *= f; }
      const phiS = sen[j] > 0 ? Math.min(1, P / sen[j]) : 0;
      const phiA = tot[j] > sen[j] ? Math.max(0, P - phiS * sen[j]) / (tot[j] - sen[j]) : 0;
      const resteTotal = tot[j] - P;
      return { phiS, phiA, salDuReste: resteTotal > 0 ? Math.min(1, S / resteTotal) : 0 };
    });
    for (let i = 0; i < pop.n; i++) {
      const r = regle[k[i]];
      fPen[i] = pop.age65[i] ? r.phiS : r.phiA;
      fSal[i] = (1 - fPen[i]) * r.salDuReste;
    }
  } else {
    fSal.fill(1);
  }
  for (let i = 0; i < pop.n; i++) {
    const d = pop.couple[i] ? 2 : 1;
    pop.partPensions[i] = fPen[i];
    pop.salaires[i] = brutDepuisNet(rng[i] * fSal[i], leg.abattementSalaires, d);
    pop.pensions[i] = brutDepuisNet(rng[i] * fPen[i], leg.abattementPensions, d);
    pop.autresRevenus[i] = rng[i] * (1 - fSal[i] - fPen[i]);
  }
}
