import type { CsgPensions, DescriptionDeciles, DonneesPrecalc, FoyersIR, MeasureInstance, Params, YearResult } from "./types";
import type { MicrosimIR, Population } from "./microsim";
import { appliquerReforme, calculIR } from "./microsim";
import { interpoler, num, rampe, str } from "./measures/_util";
import { CSG } from "./measures/_assiettes";
import { reformeIR } from "./measures/ir-bareme";

/**
 * Effet d'un programme par décile de niveau de vie, sur la population synthétique calée (precalc/, OpenFisca 2025).
 * Deux méthodes, affichées : « calculé » (levier calculé ménage par ménage : OpenFisca, barème de l'IR du moteur appliqué
 * aux foyers, ou mesure proportionnelle à une variable de la population : salaires, pensions selon leur taux de CSG,
 * impôt payé, aides au logement) et « au prorata » (taxes sur la consommation, estimée par le taux d'épargne du quintile).
 * Les autres effets sur le revenu des ménages restent « non répartis ». Euros 2025, effets statiques.
 */

export type MethodeDecile = "calcule" | "prorata";

export interface EffetMesureDecile {
  uid: string;
  label: string;
  template: string;
  methode: MethodeDecile;
  /** Ce qui sert à répartir (méthode « prorata ») ou le levier calculé. */
  cle: string;
  /** €/an par ménage du décile, euros 2025 : + = gain. */
  parDecile: number[];
  /** Total, Md€ 2025. */
  total: number;
}

export interface ResultatDeciles {
  annee: number;
  mesures: EffetMesureDecile[];
  /** Somme des mesures, €/an par ménage du décile. */
  totalParDecile: number[];
  /** Effets sur le revenu des ménages que l'on ne sait pas répartir (Md€ 2025). */
  nonRepartis: { uid: string; label: string; montant: number }[];
}

type Cle = "impot" | "salaires" | "retraites" | "aidesLogement" | "consommation";
const LIBELLES_CLE: Record<Cle, string> = {
  impot: "proportionnel à l'impôt sur le revenu payé par chaque ménage",
  salaires: "proportionnel aux salaires de chaque ménage",
  retraites: "proportionnel aux pensions de chaque ménage",
  aidesLogement: "proportionnel aux aides au logement de chaque ménage",
  consommation: "au prorata de la consommation",
};

/** Clés de répartition de l'effet sur le revenu, par modèle (poids relatifs si plusieurs). */
function clesRevenu(template: string): Partial<Record<Cle, number>> | null {
  switch (template) {
    case "ir-bareme":
    case "ir-variation":
      return { impot: 1 };
    case "cotisation-salaires":
      return { salaires: 1 };
    case "retraite-indexation":
      return { retraites: 1 };
    case "aides-logement":
      return { aidesLogement: 1 };
    default:
      return null;
  }
}

export interface EntreeDeciles {
  description: DescriptionDeciles;
  /** Pour le barème de l'IR (législation, variantes, impact national). */
  ir?: MicrosimIR;
  precalc: DonneesPrecalc;
  /** Mesures du scénario, paramètres résolus. */
  mesures: (MeasureInstance & { params: Params })[];
  anneeDebut: number;
  annee: YearResult;
  /** Taux d'épargne des quintiles 1 à 5 (%) : consommation = revenu disponible × (1 − taux, borné à 0). */
  tauxEpargneQuintiles: number[];
}

export function effetsParDecile(e: EntreeDeciles): ResultatDeciles {
  const y = e.annee, k = y.annee - e.anneeDebut, deflateur = y.echelle;
  const D = e.description.deciles;
  const assiettes: Record<Cle, number[]> = {
    impot: D.map((d) => d.impotRevenu),
    salaires: D.map((d) => d.salairesBruts),
    retraites: D.map((d) => d.retraitesBrutes),
    aidesLogement: D.map((d) => d.prestations.aide_logement ?? 0),
    consommation: D.map((d, i) => d.revenuDisponible * (1 - Math.max(0, e.tauxEpargneQuintiles[Math.floor(i / 2)]) / 100)),
  };
  /** Répartit `md` (Md€) selon des clés pondérées ; renvoie des Md€ par décile. */
  const repartir = (md: number, cles: Partial<Record<Cle, number>>): number[] => {
    const somme = Object.values(cles).reduce((s, w) => s + (w ?? 0), 0);
    const out = new Array(10).fill(0);
    if (somme <= 0) return out;
    for (const [c, w] of Object.entries(cles) as [Cle, number][]) {
      const a = assiettes[c], tot = a.reduce((s, x) => s + x, 0);
      if (tot <= 0 || !w) continue;
      for (let d = 0; d < 10; d++) out[d] += md * (w / somme) * (a[d] / tot);
    }
    return out;
  };
  const repartirPensions = (md: number, cible: string, c: CsgPensions): number[] => {
    const cle = Array.from({ length: 10 }, (_, d) => massesCibles(cible, c).reduce((s, t) => s + c.parDecile[t][d], 0));
    const tot = cle.reduce((s, x) => s + x, 0);
    return cle.map((x) => (tot > 0 ? (md * x) / tot : 0));
  };
  const parMenage = (md: number[]) => md.map((x, d) => (x * 1e9) / (D[d].menages * 1e6));

  const mesures: EffetMesureDecile[] = [];
  const nonRepartis: ResultatDeciles["nonRepartis"] = [];
  const ajouter = (m: MeasureInstance, methode: MethodeDecile, cle: string, md: number[]) => {
    const total = md.reduce((s, x) => s + x, 0);
    if (Math.abs(total) >= 1e-4) mesures.push({ uid: m.uid, label: m.label, template: m.template, methode, cle, parDecile: parMenage(md), total });
  };

  if (k >= 0) {
    for (const m of e.mesures.filter((x) => x.enabled)) {
      const p = m.params;
      if (m.template === "plafond-aides" && e.precalc["plafond-aides"]) {
        const c = e.precalc["plafond-aides"];
        const per = c.perimetres[str(p, "perimetre")] ?? Object.values(c.perimetres)[0];
        if (per.parDecile) {
          const r = rampe(k, num(p, "rampe"));
          ajouter(m, "calcule", "OpenFisca : aides écrêtées ménage par ménage",
            Array.from({ length: 10 }, (_, d) => -interpoler(c.taux, per.parDecile!.map((l) => l[d]), num(p, "taux") / 100) * r));
          continue;
        }
      }
      if (m.template === "aides-logement-loyer" && e.precalc["aides-logement-loyer"]) {
        const c = e.precalc["aides-logement-loyer"];
        const r = rampe(k, num(p, "rampe"));
        ajouter(m, "calcule", "OpenFisca : aides écrêtées ménage par ménage",
          Array.from({ length: 10 }, (_, d) => -interpoler(c.taux, c.parDecile.map((l) => l[d]), num(p, "taux") / 100) * r));
        continue;
      }
      if (m.template === "smic" && e.precalc.smic) {
        const c = e.precalc.smic;
        const h = (num(p, "hausse") / 100) * rampe(k, num(p, "anneesMontee"));
        ajouter(m, "calcule", "OpenFisca : salaires relevés au SMIC, prestations et impôt recalculés",
          Array.from({ length: 10 }, (_, d) => interpoler(c.hausses, c.parDecile.map((l) => l[d]), h)));
        continue;
      }
      const em = y.menages.parMesure[m.uid];
      if (m.template === "csg-taux") {
        // Chaque composante est proportionnelle à son assiette : salaires, pensions aux taux visés (OpenFisca), capital.
        const f = -(1 - num(p, "retourIR") / 100) * rampe(k, num(p, "rampe"));
        const pens = e.precalc["csg-pensions"];
        const cible = str(p, "pensions");
        const act = num(p, "activite") * CSG.activite * f;
        if (act) ajouter(m, "calcule", "proportionnel aux salaires de chaque ménage", repartir(act, { salaires: 1 }));
        const rem = num(p, "remplacement") * CSG.remplacement * f * partPensionsCible(cible, pens);
        if (rem && pens) ajouter(m, "calcule", `proportionnel aux pensions ${LIBELLES_CIBLE[cible] ?? ""} (taux de CSG de chaque retraité, OpenFisca)`, repartirPensions(rem, cible, pens));
        else if (rem) nonRepartis.push({ uid: m.uid, label: `${m.label} (pensions)`, montant: rem });
        const cap = num(p, "capital") * CSG.capital * f;
        if (cap) nonRepartis.push({ uid: m.uid, label: `${m.label} (revenus du capital, absents de la population)`, montant: cap });
        continue;
      }
      if (m.template === "ir-bareme" && e.ir && e.precalc["foyers-ir"] && em?.revenu) {
        const r = reformeIR(p);
        const horsCap = e.ir.impact({ ...r, tauxPFU: undefined, capitalAuBareme: undefined });
        const cap = e.ir.impact(r).ratio - horsCap.ratio;
        const H = horsCap.ratio * (horsCap.ratio > 0 ? 1 - num(p, "elasticite") : 1);
        const C = cap * (cap > 0 ? 1 - num(p, "elasticiteCapital") : 1);
        const pop = foyersCalcules(e.precalc["foyers-ir"], e.ir);
        const res = calculIR(pop.population, legislationReforme(e.ir, { ...r, tauxPFU: undefined, capitalAuBareme: undefined }));
        const d = new Array(10).fill(0);
        for (let i = 0; i < pop.population.n; i++) d[pop.decile[i]] += pop.population.poids[i] * (res.net[i] - pop.base[i]);
        // Total national (micro-simulation calée sur l'IRCOM, avec les très hauts revenus) : K × H pour le barème, K × C pour le capital.
        const total = em.revenu / deflateur;
        const K = Math.abs(H + C) > 1e-9 ? -total / (H + C) : horsCap.totalAvant;
        const nationalH = -K * H, nationalC = -K * C;
        if (H) {
          // Répartition de la population (barème appliqué à chaque foyer), ramenée au niveau national de l'IR ; la population
          // n'a pas les très hauts revenus : l'écart avec le total national est imputé au 10e décile.
          const echelle = (horsCap.totalAvant * 1e9) / pop.totalBase;
          const e2 = horsCap.ratio > 0 ? 1 - num(p, "elasticite") : 1;
          const parDec = d.map((x) => (-x * echelle * e2) / 1e9);
          const ecart = nationalH - parDec.reduce((a2, b2) => a2 + b2, 0);
          parDec[9] += ecart;
          ajouter(m, "calcule", `barème du moteur appliqué à chaque foyer de la population ; écart avec le total national (hauts revenus absents de la population) imputé au 10e décile : ${ecart >= 0 ? "+" : "−"}${Math.abs(ecart).toFixed(1)} Md€`, parDec);
        }
        if (C) nonRepartis.push({ uid: m.uid, label: `${m.label} (revenus du capital, absents de la population)`, montant: nationalC });
        continue;
      }
      if (!em) continue;
      if (em.taxesConso) ajouter(m, "prorata", LIBELLES_CLE.consommation, repartir(-em.taxesConso / deflateur, { consommation: 1 }));
      if (em.revenu) {
        const cles = clesRevenu(m.template);
        const part = cles ? 1 : 0;
        if (cles) {
          const noms = (Object.keys(cles) as Cle[]).filter((c) => cles[c]).map((c) => LIBELLES_CLE[c]);
          ajouter(m, "calcule", noms.join(" et "), repartir(em.revenu / deflateur, cles));
        }
        if (part < 1) nonRepartis.push({ uid: m.uid, label: m.label, montant: (em.revenu / deflateur) * (1 - part) });
      }
    }
  }
  const totalParDecile = Array.from({ length: 10 }, (_, d) => mesures.reduce((s, x) => s + x.parDecile[d], 0));
  return { annee: y.annee, mesures, totalParDecile, nonRepartis };
}

const LIBELLES_CIBLE: Record<string, string> = { tous: "assujetties à la CSG", "median-plein": "aux taux médian et plein", plein: "au taux plein" };

function massesCibles(cible: string, _c: CsgPensions): ("reduit" | "median" | "plein")[] {
  return cible === "plein" ? ["plein"] : cible === "median-plein" ? ["median", "plein"] : ["reduit", "median", "plein"];
}

/** Même règle que le module csg-taux : part des pensions assujetties touchée. */
function partPensionsCible(cible: string, c?: CsgPensions): number {
  if (cible === "tous" || !c) return 1;
  const t = c.totaux, assujetties = (t.reduit ?? 0) + (t.median ?? 0) + (t.plein ?? 0);
  return assujetties > 0 ? massesCibles(cible, c).reduce((s, k) => s + (t[k] ?? 0), 0) / assujetties : 1;
}

function legislationReforme(ir: MicrosimIR, r: ReturnType<typeof reformeIR>) {
  const v = r.variante ? ir.variantes.find((x) => x.id === r.variante) : undefined;
  return v ? appliquerReforme({ ...ir.legislation, bareme: v.bareme }, { ...r, taux: undefined }) : appliquerReforme(ir.legislation, r);
}

interface FoyersCalcules { population: Population; decile: number[]; base: Float64Array; totalBase: number }
const CACHE_FOYERS = new WeakMap<FoyersIR, FoyersCalcules>();

/** Foyers de la population mis au format du moteur, avec leur impôt en législation de base (mémorisé). */
export function foyersCalcules(f: FoyersIR, ir: MicrosimIR): FoyersCalcules {
  const deja = CACHE_FOYERS.get(f);
  if (deja) return deja;
  const n = f.poids.length;
  const population: Population = {
    n, bandes: [], bande: new Uint8Array(n), profil: new Uint8Array(n), age65: Uint8Array.from(f.age65),
    partPensions: new Float64Array(n), poids: Float64Array.from(f.poids), parts: Float64Array.from(f.parts),
    couple: Uint8Array.from(f.couple), parentIsole: Uint8Array.from(f.parentIsole), enfants: Uint8Array.from(f.enfants),
    rfr: new Float64Array(n), salaires: Float64Array.from(f.salaires), pensions: Float64Array.from(f.pensions),
    autresRevenus: f.autres ? Float64Array.from(f.autres) : new Float64Array(n),
    capitaux: new Float64Array(n), horsBareme: new Float64Array(n), rici: new Float64Array(n),
  };
  // Les parts d'OpenFisca comptent déjà la demi-part du 2e enfant : le moteur ne doit pas l'ajouter (réforme « part pleine » : +0,5).
  const leg = { ...ir.legislation, partsSupDeuxiemeEnfant: 0 };
  const base = calculIR(population, leg).net;
  let totalBase = 0;
  for (let i = 0; i < n; i++) totalBase += population.poids[i] * base[i];
  const r = { population, decile: f.decile, base, totalBase };
  CACHE_FOYERS.set(f, r);
  return r;
}

/** Contrôle : impôt du moteur et d'OpenFisca sur la population, par décile (Md€). */
export function controleIRFoyers(f: FoyersIR, ir: MicrosimIR): { moteur: number[]; openfisca: number[] } {
  const c = foyersCalcules(f, ir);
  const moteur = new Array(10).fill(0), openfisca = new Array(10).fill(0);
  for (let i = 0; i < f.poids.length; i++) {
    moteur[f.decile[i]] += (f.poids[i] * c.base[i]) / 1e9;
    openfisca[f.decile[i]] += (f.poids[i] * f.irOpenFisca[i]) / 1e9;
  }
  return { moteur, openfisca };
}
