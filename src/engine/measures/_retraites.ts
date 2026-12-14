// Modèle de départs à la retraite par génération : qui part à quel âge, sous deux législations, année par année.
import type { Source } from "../types";

/**
 * Données de calage (DREES, « Les retraités et les retraites », édition 2025) :
 * - 781 000 nouveaux retraités de droit direct en 2023 ; pension moyenne de droit direct 1 666 € bruts par mois ;
 * - taux de retraités par âge fin 2023 (générations sous AOD ≈ 62 ans) : 21 % à 61 ans (départs anticipés : carrières
 *   longues, catégories actives), 55,8 % à 62 ans, 72,9 % à 63, 79,6 % à 64, 83,5 % à 65, 87,3 % à 66, 95,2 % à 67.
 * On en déduit, pour les assurés hors départs anticipés, l'âge auquel ils atteignent la durée du taux plein (T),
 * pour une durée requise de 168 trimestres : 44 % avant 62 ans, 22 % entre 62 et 63, 8,5 % entre 63 et 64,
 * 5 % entre 64 et 65, 5 % entre 65 et 66, 16 % au-delà de 67 (ils partent à l'âge d'annulation de la décote).
 */
export const RETRAITES = {
  nouveauxRetraites: 781_000,
  pensionAnnuelle: 1666 * 12, // € bruts
  partAnticipes: 0.21,
  /** part des retraités partis avec une décote (génération 1953, DREES fiche 17) : ils sont comptés dans les départs
   * observés à l'âge légal, mais n'avaient pas la durée requise ; leur âge de taux plein est réparti sur les
   * `ecartDecote` années suivantes (hypothèse). */
  partDecote: 0.11,
  ecartDecote: 4,
  dureeCalage: 168, // trimestres requis pour les générations observées
  /** [borne basse, borne haute, part] de l'âge T d'obtention de la durée requise, hors départs anticipés */
  distributionT: [
    [58, 62, 0.443],
    [62, 63, 0.216],
    [63, 64, 0.085],
    [64, 65, 0.049],
    [65, 66, 0.048],
    [67, 72, 0.159],
  ] as [number, number, number][],
  sources: [
    { titre: "DREES, Les retraités et les retraites 2025, fiche 02 : 781 000 nouveaux retraités de droit direct en 2023", url: "https://drees.solidarites-sante.gouv.fr/sites/default/files/2025-07/Fiche%2002%20-%20Les%20nouveaux%20retrait%C3%A9s%20de%20droit%20direct.pdf" },
    { titre: "DREES, fiche 15 : taux de retraités par âge fin 2023 (21 % à 61 ans, 55,8 % à 62, 72,9 % à 63, 79,6 % à 64, 83,5 % à 65, 87,3 % à 66, 95,2 % à 67)", url: "https://drees.solidarites-sante.gouv.fr/sites/default/files/2025-07/Fiche%2015%20-%20L%27%C3%A2ge%20moyen%20de%20d%C3%A9part%20%C3%A0%20la%20retraite%20et%20son%20%C3%A9volution.pdf" },
    { titre: "DREES, fiche 05 : pension moyenne de droit direct 1 666 € bruts par mois fin 2023", url: "https://drees.solidarites-sante.gouv.fr/sites/default/files/2025-07/Fiche%2005%20-%20Le%20niveau%20des%20pensions.pdf" },
    { titre: "DREES, fiche 17 : 11 % des retraités nés en 1953 ont liquidé leur pension avec une décote", url: "https://drees.solidarites-sante.gouv.fr/sites/default/files/2025-07/Fiche%2017%20-%20Les%20conditions%20de%20liquidation%20de%20la%20retraite.pdf" },
    { titre: "Public Sénat : le report de l'âge légal de 2023 devait rapporter 17,7 Md€ aux caisses de retraite en 2030 (point de calage)", url: "https://www.publicsenat.fr/article/politique/quel-est-le-cout-des-concessions-faites-par-le-gouvernement-aux-republicains" },
  ] as Source[],
} as const;

/** Législation applicable à une génération (année de naissance). Âges en années décimales. */
export interface Loi {
  aod(g: number): number; // âge d'ouverture des droits
  aad(g: number): number; // âge d'annulation de la décote (taux plein quelle que soit la durée)
  duree(g: number): number; // trimestres requis pour le taux plein
  /** la durée donne-t-elle le taux plein avant l'AAD ? (non : taux plein à l'AAD pour tous, départ anticipé avec décote) */
  tauxPleinParDuree: boolean;
  ecartAnticipes: number; // départs anticipés (carrières longues…) : années avant l'AOD
  decote: number; // par année manquante, si départ avant le taux plein
  partDepartDecote: number; // part qui part dès l'AOD avec décote plutôt que d'attendre le taux plein
  /** trimestres minimum pour partir à l'AOD avec décote (0 = aucun) : en dessous, on attend d'atteindre ce plancher */
  plancher: number;
}

/** Durée requise par la réforme de 2023 : 169 trimestres pour 1961 et 1962, 170 pour 1963, 171 pour 1964, 172 à partir de 1965. */
const DUREE_2023: Record<number, number> = { 1960: 167, 1961: 169, 1962: 169, 1963: 170, 1964: 171 };

/** Réforme de 2023 telle que votée (AOD 62 ans et 3 mois pour 1961, +3 mois par génération jusqu'à 64 ans pour 1968 ; 172 trimestres pour 1965). */
export const LOI_2023: Loi = {
  aod: (g) => Math.min(64, Math.max(62, 62 + 0.25 * (g - 1960))),
  aad: () => 67,
  duree: (g) => (g >= 1965 ? 172 : DUREE_2023[g] ?? Math.min(167, 167 + Math.floor((g - 1958) / 3))),
  tauxPleinParDuree: true,
  ecartAnticipes: 2,
  decote: 0.05,
  partDepartDecote: 0,
  plancher: 0,
};

/** Législation d'avant 2023 (AOD 62 ans ; durée Touraine : +1 trimestre toutes les 3 générations jusqu'à 172 pour 1973). */
export const LOI_2010: Loi = {
  ...LOI_2023,
  aod: () => 62,
  duree: (g) => Math.min(172, Math.max(167, 167 + Math.floor((g - 1958) / 3))),
};

/**
 * Suspension de la réforme de 2023 (LFSS 2026, loi n° 2025-1403 du 30 décembre 2025), pour les pensions prenant effet
 * à partir du 1er septembre 2026 (service-public.fr) :
 * 1964 : 62 ans 9 mois et 170 trimestres ; 1965 (janvier-mars) : 62 ans 9 mois et 170 ; 1965 (avril-décembre) : 63 ans et 171 ;
 * 1966 : 63 ans 3 mois ; 1967 : 63 ans 6 mois ; 1968 : 63 ans 9 mois ; 1969 et après : 64 ans ; 172 trimestres dès 1966.
 * Le modèle raisonne par génération entière : 1965 = moyenne pondérée de ses deux sous-groupes (¼ et ¾).
 */
const AOD_SUSPENSION: Record<number, number> = { 1964: 62.75, 1965: 0.25 * 62.75 + 0.75 * 63, 1966: 63.25, 1967: 63.5, 1968: 63.75 };
const DUREE_SUSPENSION: Record<number, number> = { 1964: 170, 1965: 0.25 * 170 + 0.75 * 171 };

export const LOI_SUSPENSION: Loi = {
  ...LOI_2023,
  aod: (g) => AOD_SUSPENSION[g] ?? LOI_2023.aod(g),
  duree: (g) => DUREE_SUSPENSION[g] ?? LOI_2023.duree(g),
};

/** Législation de référence des réformes : celle en vigueur, réforme de 2023 suspendue par la LFSS 2026. */
export const LOI_REFERENCE = LOI_SUSPENSION;

export const SOURCES_SUSPENSION: Source[] = [
  { titre: "Service-public.fr : suspension de la réforme des retraites au 1er septembre 2026, âges et trimestres par génération (1964 à 1968)", url: "https://www.service-public.gouv.fr/particuliers/actualites/A18825" },
  { titre: "COR, rapport annuel de juin 2026, partie 1, chapitre 2, tableau 1.4 : âges et durées par génération avant réforme, après réforme et après suspension ; les projections du COR (notre trajectoire de référence) intègrent la LFSS 2026", url: "https://www.cor-retraites.fr/sites/default/files/2026-06/RA_Part1_Chap2.pdf" },
];

type TypeAssure = { anticipe: boolean; decote: boolean; t: number; poids: number };

/**
 * Types d'assurés : départs anticipés ; assurés partis à l'âge légal avec décote (âge du taux plein entre 62 et 66 ans) ;
 * puis les tranches de l'âge T découpées par trimestre. Les départs avec décote sont retirés de la tranche « avant 62 ans »,
 * où le calage sur les âges observés les avait rangés : sous la loi actuelle, les âges de départ restent ceux de la DREES.
 */
const TYPES: TypeAssure[] = (() => {
  const nonAnticipes = 1 - RETRAITES.partAnticipes;
  const out: TypeAssure[] = [{ anticipe: true, decote: false, t: 0, poids: RETRAITES.partAnticipes }];
  const nd = RETRAITES.ecartDecote * 4;
  for (let i = 0; i < nd; i++) out.push({ anticipe: false, decote: true, t: 62 + (i + 0.5) / 4, poids: RETRAITES.partDecote / nd });
  RETRAITES.distributionT.forEach(([a, b, part], k) => {
    const p = k === 0 ? part - RETRAITES.partDecote / nonAnticipes : part;
    const n = Math.round((b - a) * 4);
    for (let i = 0; i < n; i++) out.push({ anticipe: false, decote: false, t: a + (i + 0.5) / 4, poids: (nonAnticipes * p) / n });
  });
  const somme = out.reduce((s, x) => s + x.poids, 0);
  return out.map((x) => ({ ...x, poids: x.poids / somme }));
})();

/** Départ : âge, part du type, coefficient de pension ; `explicite` : le coefficient compte déjà la durée (pas de gain par an). */
type Depart = { age: number; w: number; coef: number; explicite?: boolean };

/** Départs d'un type d'assuré sous une législation : âge, part du type, coefficient de pension (décote). */
function depart(loi: Loi, g: number, type: TypeAssure): Depart[] {
  const aod = loi.aod(g);
  const aad = loi.aad(g);
  if (type.anticipe) return [{ age: Math.max(56, aod - loi.ecartAnticipes), w: 1, coef: 1 }];
  const duree = loi.duree(g);
  const t = type.t + (duree - RETRAITES.dureeCalage) / 4;
  if (type.decote && loi.tauxPleinParDuree) {
    // Part à l'AOD avec décote, sauf si le plancher de trimestres n'est pas atteint : départ quand il l'est.
    let age = aod;
    if (loi.plancher > 0 && duree - (t - aod) * 4 < loi.plancher) age = t - (duree - loi.plancher) / 4;
    age = Math.min(Math.max(age, aod), t, aad);
    const manquants = Math.max(0, (t - age) * 4); // trimestres manquants à la date de départ
    const decote = Math.min(manquants, (aad - age) * 4, 20) * (loi.decote / 4);
    return [{ age, w: 1, coef: (1 - decote) * (1 - manquants / duree), explicite: true }];
  }
  if (loi.tauxPleinParDuree) return [{ age: Math.min(Math.max(aod, t), aad), w: 1, coef: 1 }];
  // Taux plein à l'AAD pour tous : une part part dès l'AOD avec décote, les autres attendent l'AAD.
  const p = loi.partDepartDecote;
  const out: Depart[] = [{ age: aad, w: 1 - p, coef: 1 }];
  if (p > 0) out.push({ age: aod, w: p, coef: 1 - loi.decote * (aad - aod) });
  return out.filter((x) => x.w > 0);
}

/** Survie approchée : 1 jusqu'à 70 ans, puis décroissance linéaire jusqu'à 101 ans (≈ 23,5 ans de retraite à 62 ans). */
const survie = (a: number) => (a <= 70 ? 1 : Math.max(0, (101 - a) / 31));

export interface EcartRetraites {
  /** écart de pensions versées (Md€ de l'année de base ; + = plus de dépenses sous la réforme) */
  pensions: number;
  /** personnes-années de retraite en moins (+) ou en plus (−) parmi les 55-70 ans : base des effets emploi et transferts */
  retardes: number;
}

/**
 * Écart, pour l'année civile `annee`, entre une réforme et la législation de référence. La réforme ne s'applique qu'à
 * partir de `anneeDebut` : un assuré déjà parti reste retraité ; un assuré que la réforme autorise à partir plus tôt part
 * au plus tôt en `anneeDebut`. `gainParAn` : hausse de la pension par année de départ plus tardive (proratisation, surcote).
 */
export function ecartRetraites(ref: Loi, reforme: Loi, annee: number, anneeDebut: number, gainParAn: number): EcartRetraites {
  let pensions = 0;
  let retardes = 0;
  for (let age = 55; age <= 100; age++) {
    const g = annee - age;
    let diff = 0;
    let diffAvant70 = 0;
    for (const type of TYPES) {
      const d0 = depart(ref, g, type);
      const d1 = depart(reforme, g, type);
      const age0 = Math.min(...d0.map((x) => x.age));
      const inchange = g + age0 < anneeDebut; // déjà parti (au moins en partie) avant la réforme
      for (let q = 0; q < 4; q++) {
        const a = age + q / 4 + 0.125;
        let pens0 = 0, part0 = 0, pens1 = 0, part1 = 0;
        for (const x of d0) if (a >= x.age) { pens0 += x.w * x.coef; part0 += x.w; }
        if (g + a < anneeDebut || inchange) { pens1 = pens0; part1 = part0; }
        else for (const x of d1) {
          const ageEff = Math.max(x.age, anneeDebut - g);
          if (a >= ageEff) { pens1 += x.w * x.coef * (x.explicite ? 1 : 1 + gainParAn * (ageEff - age0)); part1 += x.w; }
        }
        diff += (type.poids * (pens1 - pens0)) / 4;
        if (age < 70) diffAvant70 += (type.poids * (part1 - part0)) / 4;
      }
    }
    pensions += diff * survie(age + 0.5);
    retardes -= diffAvant70;
  }
  return {
    pensions: (pensions * RETRAITES.nouveauxRetraites * RETRAITES.pensionAnnuelle) / 1e9,
    retardes: retardes * RETRAITES.nouveauxRetraites,
  };
}
