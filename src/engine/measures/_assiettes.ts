// Assiettes fiscales publiques utilisées par les mesures « calculées » : montants en Md€ (ou M€) de 2025, avec leurs sources.
// Ce module ne contient que des constantes documentées et des fonctions pures : les mesures l'importent comme _util.

import type { Source } from "../types";

/* ------------------------------------------------------------------ */
/* Hauts patrimoines : distribution de Pareto par morceaux              */
/* ------------------------------------------------------------------ */

/**
 * Nombre de foyers au-dessus d'un patrimoine net (M€ de 2025), par morceaux de Pareto :
 * - 358 196 foyers redevables de l'ISF en 2017 au-delà de 1,3 M€, soit environ 1,65 M€ de 2025 (PIB nominal ×1,27) ;
 * - environ 1 800 foyers au-delà de 100 M€ ;
 * - au-delà de 100 M€, coefficient 1,15 : patrimoine moyen ≈ 767 M€ (≈ 1 380 Md€ au total), cohérent avec les
 *   500 premières fortunes ≈ 1 200 Md€.
 * Le coefficient du premier morceau (≈ 1,29) relie les deux points de comptage.
 */
export const PATRIMOINE = {
  points: [
    { seuil: 1.65, foyers: 358_196 },
    { seuil: 100, foyers: 1_800 },
  ],
  alphaSommet: 1.15,
  /** IFI 2025 : 193 600 foyers, 2,3 Md€ : retiré quand un nouvel impôt le remplace. */
  ifi: 2.3,
  sources: [
    { titre: "Sénat, rapport n° 42 (2019-2020) : bilan de la transformation de l'ISF (358 196 redevables, 1 029 Md€ imposables, 4,2 Md€ nets en 2017)" },
    { titre: "Assemblée nationale, rapport n° 930 : environ 1 800 foyers au-delà de 100 M€", url: "https://www.assemblee-nationale.fr/dyn/17/rapports/cion_fin/l17b0930_rapport-fond.pdf" },
    { titre: "Challenges : les 500 premières fortunes ≈ 1 200 Md€ (2025)" },
    { titre: "IFI 2025 : 2,3 Md€, 193 600 foyers (PLF 2026, Voies et moyens)", url: "https://www.budget.gouv.fr/documentation/documents-budgetaires" },
  ] as Source[],
} as const;

const [P1, P2] = PATRIMOINE.points;
const ALPHA1 = Math.log(P1.foyers / P2.foyers) / Math.log(P2.seuil / P1.seuil);
const ALPHA2 = PATRIMOINE.alphaSommet;

/** Nombre de foyers dont le patrimoine dépasse w (M€). */
export function foyersAuDessus(w: number): number {
  if (w <= 0) return Infinity;
  return w < P2.seuil ? P1.foyers * (P1.seuil / w) ** ALPHA1 : P2.foyers * (P2.seuil / w) ** ALPHA2;
}

/** Patrimoine total (M€) des foyers au-dessus de w. */
export function patrimoineAuDessus(w: number): number {
  const sommet = (x: number) => foyersAuDessus(x) * x * (ALPHA2 / (ALPHA2 - 1));
  if (w >= P2.seuil) return sommet(w);
  const k = P1.foyers * P1.seuil ** ALPHA1 * (ALPHA1 / (ALPHA1 - 1));
  return k * (w ** (1 - ALPHA1) - P2.seuil ** (1 - ALPHA1)) + sommet(P2.seuil);
}

/** Somme, sur les foyers au-dessus de w, de la part de leur patrimoine qui dépasse w (M€). */
export function excedentAuDessus(w: number): number {
  return patrimoineAuDessus(w) - w * foyersAuDessus(w);
}

/**
 * Patrimoine taxable à l'ISF (2017, M€ de 2017), hors biens professionnels : Pareto de coefficient tiré de la moyenne
 * (1 029 Md€ pour 358 196 foyers au-delà de 1,3 M€ ⇒ moyenne 2,87 M€ ⇒ α = m / (m − 1,3) ≈ 1,83).
 */
export const ISF_2017 = { seuil: 1.3, foyers: 358_196, total: 1_029_000, rendementNet: 4.2, indexation2025: 1.27 } as const;
const ALPHA_ISF = ISF_2017.total / ISF_2017.foyers / (ISF_2017.total / ISF_2017.foyers - ISF_2017.seuil);

export interface Distribution {
  N(w: number): number;
  excedent(w: number): number;
}

/** Distribution du patrimoine taxable ISF en M€ de 2025, multipliée par `part` (ex. part financière pour un IFF). */
export function distributionIsf(part = 1): Distribution {
  const s = ISF_2017.seuil * ISF_2017.indexation2025 * part;
  const N = (w: number) => ISF_2017.foyers * (s / Math.max(w, s)) ** ALPHA_ISF; // la distribution commence au seuil de l'ISF (1,3 M€ de 2017)
  return { N, excedent: (w) => (N(w) * Math.max(w, s)) / (ALPHA_ISF - 1) + Math.max(0, s - w) * N(w) };
}

/** Distribution du patrimoine économique (biens professionnels compris), multipliée par `part`. */
export function distributionEconomique(part = 1): Distribution {
  return { N: (w) => foyersAuDessus(w / part), excedent: (w) => part * excedentAuDessus(w / part) };
}

export interface Tranche {
  seuil: number; // M€
  taux: number; // fraction
}

/** Barème de l'ISF 2017 (le même que celui de l'IFI) : tranches en M€ courants de 2017. */
export const BAREME_ISF_2017: Tranche[] = [
  { seuil: 0.8, taux: 0.005 },
  { seuil: 1.3, taux: 0.007 },
  { seuil: 2.57, taux: 0.01 },
  { seuil: 5, taux: 0.0125 },
  { seuil: 10, taux: 0.015 },
];

/** Impôt dû (M€) par les foyers dont le patrimoine taxable dépasse `entree`, avec un barème progressif. */
export function impotBareme(tranches: Tranche[], entree: number, d: Distribution): number {
  let total = 0;
  tranches.forEach((t, i) => {
    const lo = t.seuil;
    const hi = tranches[i + 1]?.seuil ?? Infinity;
    if (entree >= hi) {
      total += t.taux * (hi - lo) * d.N(entree);
      return;
    }
    const m = Math.max(entree, lo);
    total += t.taux * ((m - lo) * d.N(m) + d.excedent(m) - (hi === Infinity ? 0 : d.excedent(hi)));
  });
  return total;
}

/* ------------------------------------------------------------------ */
/* Impôts de production                                                */
/* ------------------------------------------------------------------ */

export const PRODUCTION = {
  total: 132.8, // impôts sur la production (D29), 2025
  cvae: 3.7,
  cfe: 8.1,
  c3s: 5.3,
  tauxIS: 0.25,
  sources: [
    { titre: "Insee, comptes nationaux : impôts sur la production (D29) 132,8 Md€ en 2025" },
    { titre: "PLF 2026, Voies et moyens : CVAE 3,7 Md€, CFE 8,1 Md€, C3S 5,3 Md€ (2025)", url: "https://www.budget.gouv.fr/documentation/documents-budgetaires" },
  ] as Source[],
} as const;

/* ------------------------------------------------------------------ */
/* Successions et donations                                            */
/* ------------------------------------------------------------------ */

/**
 * Patrimoine hérité au cours de la vie, par fractile d'héritiers (CAE, note n° 69, graphiques 4 et 5, lus sur les
 * graphiques : ordres de grandeur). Part = part du flux hérité reçue par le fractile ; taux = taux effectif actuel.
 */
export const SUCCESSIONS = {
  dmtg: 21.2, // droits de mutation à titre gratuit 2025 (successions 16,1 + donations 5,1)
  successions: 16.1,
  /** Part des droits de succession payée en ligne directe (enfants) : 7,1 sur 13,4 Md€ (Cour des comptes 2024, annexe 7, données 2018). */
  partLigneDirecte: 7.1 / 13.4,
  flux: 400, // transmissions annuelles, hypothèse entre 300 (CAE, 2021) et 464 Md€ (Institut Montaigne, 2025)
  fractiles: [
    { id: "P90-95", part: 0.176, taux: 0.055 },
    { id: "P95-99", part: 0.225, taux: 0.065 },
    { id: "P99-99,9", part: 0.133, taux: 0.08 },
    { id: "P99,9-100", part: 0.063, taux: 0.1 },
  ],
  /** Recettes supplémentaires simulées par le CAE (barème actuel), pour 15 Md€ de droits : remises à l'échelle des DMTG 2025. */
  reformesCae: { "assiette-1": 9, "assiette-2": 19 } as Record<string, number>,
  dmtgCae: 15,
  sources: [
    { titre: "CAE, note n° 69 « Repenser l'héritage » (déc. 2021)", url: "https://www.cae-eco.fr/" },
    { titre: "DMTG 2025 : 21,2 Md€ (PLF 2026, Voies et moyens)", url: "https://www.budget.gouv.fr/documentation/documents-budgetaires" },
    { titre: "Institut Montaigne : 464 Md€ transmis en 2025" },
    { titre: "Cour des comptes, « Les droits de succession » (juin 2024, publié en sept. 2024), annexe n° 7, p. 92 : droits payés par les enfants 7,1 Md€ sur 13,4 Md€ (microsimulation du Trésor, 2018)", url: "https://www.vie-publique.fr/files/rapport/pdf/295513.pdf" },
  ] as Source[],
} as const;

/* ------------------------------------------------------------------ */
/* Niches fiscales                                                     */
/* ------------------------------------------------------------------ */

/**
 * Montants : prévision 2026 du PLF 2026, lus dans Cour des comptes, NEB 2026 « Dépenses fiscales », tableau n° 11 (p. 31-32).
 * Le total de 88,3 Md€ pour 465 dépenses fiscales est déduit de la même note : 100,9 Md€ en 2026 dans l'ancienne
 * convention TVA (tableau n° 3, p. 13), moins l'écart de convention sur la TVA (25,01 − 12,36 Md€, note 10 p. 12).
 * Dans la nouvelle convention, les dépenses de TVA ne comptent que la part de l'État. Les montants des niches de TVA
 * (travaux 4,6, restauration 4,2) sont à vérifier : le tableau n° 11 donne 2,47 Md€ (TVA à 10 % sur les travaux)
 * et 2,28 Md€ (restauration), part de l'État seule ; supprimer le taux réduit rapporte aussi aux autres administrations.
 */
export const NICHES = {
  total: 88.3, // 465 dépenses fiscales, prévision 2026 du PLF 2026, nouvelle convention TVA
  liste: [
    { id: "cir", label: "Crédit d'impôt recherche", montant: 8.0, poste: "is" },
    { id: "emploiDomicile", label: "Emploi à domicile (crédit d'impôt)", montant: 7.2, poste: "ir" },
    { id: "tvaTravaux", label: "TVA réduite sur les travaux", montant: 4.6, poste: "tva" },
    { id: "dutreil", label: "Pacte Dutreil (transmission d'entreprise)", montant: 4.0, poste: "autresImpots" },
    { id: "epargneSalariale", label: "Épargne salariale", montant: 2.9, poste: "ir" },
    { id: "heuresSup", label: "Heures supplémentaires défiscalisées", montant: 2.25, poste: "ir" },
    { id: "dons", label: "Réduction d'impôt pour dons", montant: 2.2, poste: "ir" },
  ] as const,
  /**
   * Niches réglées par un autre module, plus finement : elles sortent de ce module pour qu'on ne puisse pas les
   * supprimer deux fois. Leur coût reste dans le total, et le bloc « autres » ne change pas.
   */
  ailleurs: [
    { id: "abattementPensions", label: "Abattement de 10 % sur les pensions", montant: 4.7, module: "barème de l'impôt sur le revenu (plafond de l'abattement sur les pensions)" },
    { id: "tvaRestauration", label: "TVA réduite en restauration", montant: 4.2, module: "TVA sur une classe de produits (classe restauration)" },
  ] as const,
  sources: [
    { titre: "Cour des comptes, NEB 2026 « Dépenses fiscales » (avril 2026), tableau n° 11 p. 31-32 : coûts 2026 au PLF 2026 (CIR 8 041 M€, emploi à domicile 7 208, pacte Dutreil 4 000, abattement de 10 % sur les pensions 4 665, épargne salariale 2 890, heures supplémentaires 2 250, dons 2 204) ; tableau n° 3 p. 13 et note 10 p. 12 : total 2026 de 100,9 Md€ dans l'ancienne convention TVA, dont 25,01 Md€ de TVA (12,36 Md€ dans la nouvelle) ; tableau n° 7 : 465 dépenses fiscales au PLF 2026", url: "https://www.ccomptes.fr/sites/default/files/2026-04/NEB-2026-Depenses-fiscales.pdf" },
    { titre: "Cour des comptes, « Le pacte Dutreil : un dispositif fiscal en forte croissance à mieux cibler » (novembre 2025) : coût réévalué, repris au PLF 2026 à 5 Md€ pour 2024 et 4 Md€ pour 2025 et 2026 (NEB 2026, p. 17)" },
    { titre: "PLF 2026, Voies et moyens tome II (document source des chiffrages, non relu directement)", url: "https://www.budget.gouv.fr/documentation/documents-budgetaires" },
    { titre: "Fipeco : les principales dépenses fiscales", url: "https://www.fipeco.fr/" },
  ] as Source[],
};

/* ------------------------------------------------------------------ */
/* CSG                                                                 */
/* ------------------------------------------------------------------ */

/** Produit d'un point de CSG en 2025 (Md€) : 1 point sur tous les taux ≈ 18 Md€ (Fipeco). */
export const CSG = {
  activite: 111 / 9.2,
  remplacement: 3.9,
  capital: 18 / 9.2,
  sources: [{ titre: "Fipeco : la CSG (157 Md€ en 2025 : activité 111, remplacement 28, capital 18)", url: "https://www.fipeco.fr/" }] as Source[],
} as const;

/**
 * Allègements généraux de cotisations patronales, par tranche de salaire (en multiples du SMIC).
 * Répartition par tranche : barème 2024 (réduction générale dégressive jusqu'à 1,6 SMIC, −6 pts maladie jusqu'à 2,5,
 * −1,8 pt famille jusqu'à 3,5) appliqué à une distribution uniforme par tranche : 30 % des salariés entre 1 et 1,2 SMIC,
 * 36 % entre 1,2 et 1,6 (deux tiers sous 1,6), 23 % entre 1,6 et 2,5 (89 % sous 2,5), 9 % entre 2,5 et 3,5 (98 % sous 3,5).
 * Les 30 % sont calés pour retrouver le rapport réduction générale / maladie de 2022 (35,9 / 23,6) ; le rapport
 * maladie / famille obtenu (2,76) est proche de l'observé (2,68), ce qui valide la distribution.
 * Emplois : élasticités propres de la demande de travail au coût retenues par Bozio-Wasmer (tableau 4.1), rapportées
 * au coût employeur annuel du salarié médian de chaque tranche (SMIC 2025 : 1 801,80 € brut mensuel).
 * Contrôle : supprimer tous les allègements détruirait ≈ 950 000 emplois, contre 980 000 ETP dans le rapport.
 */
export const ALLEGEMENTS = {
  total: 75, // Md€ 2025
  smicAnnuel: 1801.8 * 12, // € brut
  tranches: [
    { id: "g1", label: "1 à 1,2 SMIC", part: 0.47, salaire: 1.1, tauxEmployeur: 0.145, elasticite: 0.608, prelevementsSalarie: 0.365 },
    { id: "g2", label: "1,2 à 1,6 SMIC", part: 0.345, salaire: 1.36, tauxEmployeur: 0.3, elasticite: 0.325, prelevementsSalarie: 0.52 },
    { id: "g3", label: "1,6 à 2,5 SMIC", part: 0.163, salaire: 1.9, tauxEmployeur: 0.396, elasticite: 0.25, prelevementsSalarie: 0.616 },
    { id: "g4", label: "2,5 à 3,5 SMIC", part: 0.022, salaire: 3, tauxEmployeur: 0.4525, elasticite: 0.165, prelevementsSalarie: 0.6725 },
  ],
  populationActive: 31_000_000, // ≈ 2,4 M de chômeurs pour 7,7 %
  sources: [
    { titre: "CAE Focus n° 136 (2026) : allègements généraux 75 Md€ en 2025, 2,5 % du PIB (Dares, Urssaf, PLFSS 2026 annexe 4)", url: "https://cae-eco.fr/static/pdf/Focus_136_Exo-charges_Workshop_260616.pdf" },
    { titre: "Bozio et Wasmer, « Les politiques d'exonérations de cotisations sociales : une inflexion nécessaire » (2024) : 2022 = 35,9 réduction générale, 23,6 maladie, 8,8 famille ; seuils couvrant 2/3, 89 % et 98 % des salariés ; élasticités (tab. 4.1) ; suppression totale = 980 000 ETP", url: "https://vie-publique.fr/files/rapport/pdf/295596.pdf" },
    { titre: "Insee : SMIC horaire brut 11,88 € depuis le 1er novembre 2024, inchangé en 2025 (1 801,80 € mensuels pour 35 h)", url: "https://www.insee.fr/fr/statistiques/8733087" },
  ] as Source[],
} as const;

/**
 * Assurance chômage : chiffrages par levier du CAE (note n° 90, tableau 1), après montée en charge, en M€ par an.
 * Deux modèles : « comptable » et « simulé » ; économies mécaniques + comportementales (retours plus rapides à l'emploi,
 * moins d'entrées au chômage indemnisé).
 */
export const ASSURANCE_CHOMAGE = {
  allocations: 37, // Md€ 2025 (1,3 % du PIB)
  coefficientActuel: 0.75,
  /** part des allocations versées après une rupture conventionnelle individuelle (Unédic : 9,4 Md€ en 2024, 26 %) */
  partRuptures: 0.26,
  leviers: {
    /** baisse du coefficient de conversion de 0,75 à 0,6 (durée des droits −20 %) */
    duree: { comptable: 3186, simule: 5775, pas: 0.15 },
    /** baisse de 1 % du montant pour tous */
    montant: { comptable: 311, simule: 435 },
    /** plafond de l'allocation abaissé à 2 500 € par mois */
    plafond: { comptable: 1144, simule: 1495 },
    /** affiliation minimale de 6 à 8 mois */
    affiliation: { comptable: 446, simule: 511 },
    /** durée maximale des 55-57 ans de 22,5 à 18 mois */
    seniors: { comptable: 112, simule: 165 },
  },
  sources: [
    { titre: "CAE, note n° 90 « Assurance chômage » (avril 2026), tableau 1 « Chiffrages budgétaires » ; 37 Md€ d'allocations en 2025", url: "https://cae-eco.fr/static/pdf/CAE090_Assurance-chomage_260414.pdf" },
    { titre: "Unédic, panorama statistique sur les ruptures conventionnelles (févr. 2026) : 9,4 Md€ d'allocations liées aux ruptures conventionnelles en 2024, soit 26 % des dépenses d'allocation", url: "https://www.unedic.org/publications/panorama-statistique-sur-les-ruptures-conventionnelles" },
    { titre: "Unédic, étude d'impact de la réduction de la durée de droit post-rupture conventionnelle (oct. 2026) : 15 mois au plus depuis le 1er septembre 2026, 730 à 900 M€ d'économies en régime de croisière (2030)", url: "https://www.unedic.org/publications/etude-dimpact-de-la-reduction-de-la-duree-de-droit-post-rupture-conventionnelle" },
  ] as Source[],
} as const;

/** Emploi public par versant fin 2024 (DGAFP) : effectifs et salaire net mensuel moyen. */
export const EMPLOI_PUBLIC = {
  versants: {
    ensemble: { label: "Trois versants", agents: 5_848_300, salaireNet: 2742 },
    etat: { label: "État (FPE)", agents: 2_580_000, salaireNet: 3018 },
    territoriale: { label: "Territoriale (FPT)", agents: 2_020_000, salaireNet: 2317 },
    hospitaliere: { label: "Hospitalière (FPH)", agents: 1_250_000, salaireNet: 2896 },
  },
  sources: [
    { titre: "DGAFP, Chiffres clés 2026 : 5,85 M d'agents fin 2024 (FPE 2,58 M, FPT 2,02 M, FPH 1,25 M) ; salaire net moyen 2 742 € (FPE 3 018, FPT 2 317, FPH 2 896)", url: "https://www.fonction-publique.gouv.fr/files/files/publications/publications-dgafp/cc-2026-web.pdf" },
  ] as Source[],
} as const;

/** Arrêts maladie : indemnités journalières et absences des agents publics. */
export const ARRETS_MALADIE = {
  ijMaladie: 12.1, // Md€ 2024, régimes de base, hors AT-MP et maternité
  ijComplementaires: 7.4, // versées par les organismes complémentaires
  absencesAgentsPublics: 15.1, // Md€ 2022
  /** économies cumulées par nombre de jours de carence dans la fonction publique (1 aujourd'hui), en Md€ */
  carenceFP: { 1: 0, 2: 0.174, 3: 0.289 } as Record<number, number>,
  sources: [
    { titre: "DREES, Comptes de la santé 2025, fiche 25 : IJ 21,4 Md€ en 2024, dont maladie 12,1 Md€ ; complémentaires 7,4 Md€", url: "https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2025-12/CNS%20-%20Fiche%2025%20-%20Les%20indemnit%C3%A9s%20journali%C3%A8res.pdf" },
    { titre: "Banque des Territoires (oct. 2024) : rapport des inspections générales, 2e jour de carence 174 M€, 3 jours 289 M€ ; absences des agents publics 15,1 Md€ en 2022", url: "https://www.banquedesterritoires.fr/economies-le-gouvernement-cible-les-arrets-maladie-des-agents-publics" },
  ] as Source[],
} as const;

/**
 * Aides publiques aux entreprises en 2023 (commission d'enquête du Sénat, « au sens large » : 211 Md€) :
 * subventions de l'État 7, Bpifrance 41 (prêts et garanties, sans coût budgétaire direct), dépenses fiscales au sens
 * large 88, allègements de cotisations 75 (module dédié). Au sens strict (108 Md€), le Sénat retire Bpifrance,
 * les dépenses fiscales déclassées et celles de TVA : les dépenses fiscales strictes valent donc 108 − 7 − 75 = 26 Md€.
 */
export const AIDES_ENTREPRISES = {
  subventions: 7,
  depensesFiscales: 26,
  depensesFiscalesDeclassees: 62, // 88 − 26 : dépenses fiscales déclassées et taux réduits de TVA
  sources: [
    { titre: "Public Sénat (15/09/2025) : composition des 211 Md€ du Sénat (subventions 7, Bpifrance 41, dépenses fiscales 88, allègements 75)", url: "https://www.publicsenat.fr/actualites/economie/211-milliards-deuros-daides-publiques-aux-entreprises-sur-quoi-repose-le-calcul-de-la-commission-denquete-du-senat" },
    { titre: "Sénat, rapport n° 808 (2024-2025), synthèse : 211 Md€ au sens large, 108 Md€ hors Bpifrance, dépenses fiscales déclassées et TVA", url: "https://www.senat.fr/rap/r24-808-1/r24-808-1-syn.pdf" },
  ] as Source[],
} as const;

/** Collectivités locales en 2025 (budgets principaux, syndicats compris). */
export const COLLECTIVITES = {
  fonctionnement: 221.23, // Md€ 2025
  personnel: 81.25,
  dgf: 27.22,
  sources: [
    { titre: "OFGL, rapport 2026, annexe 2A (tableau A8) : dépenses de fonctionnement 221,2 Md€ en 2025, dont personnel 81,3 ; DGF 27,2 Md€", url: "https://www.collectivites-locales.gouv.fr/files/files/Etudes-et-statistiques/OFGL/rapport%202026/Annexes%201-2.pdf" },
  ] as Source[],
} as const;

/** Masse salariale du secteur privé soumise à cotisations : 726 Md€ en 2024 (Urssaf), + 1,8 % en 2025. */
export const MASSE_SALARIALE_PRIVEE = {
  montant: 739.1, // Md€ 2025 = 726 × 1,018
  /** Part de la masse salariale sous le plafond de la Sécurité sociale (COR, 2016 ; à vérifier pour 2025). */
  partSousPlafond: 0.83,
  sources: [
    { titre: "Urssaf (18/09/2025), via Legisocial : masse salariale du secteur privé soumise à cotisations 726 Md€ en 2024 (+ 3,3 %)", url: "https://www.legisocial.fr/la-matinale/2025-09-24.html" },
    { titre: "Sénat, avis n° 747 (2025-2026) : masse salariale du secteur privé + 1,8 % en 2025", url: "https://www.senat.fr/rap/a25-747/a25-7473.html" },
    { titre: "COR, séance du 20/12/2018, document n° 9, p. 5 : en 2016, l'assiette sous plafond représente 83 % des rémunérations totales des salariés relevant de la CNAV", url: "https://www.cor-retraites.fr/sites/default/files/2019-06/doc-4390.pdf" },
  ] as Source[],
} as const;

/**
 * Carburants : tarifs d'accise (ex-TICPE) en c€/l et volumes vendus en 2025 en millions de m³ (1 Mm³ = 1 milliard de litres).
 * - Tarifs actuels : depuis le 1er août 2025, le tarif national inclut les anciennes majorations régionales (guide 2026).
 * - Tarifs 2017 : tarifs nationaux de l'époque, hors majorations régionales. Pour revenir « au niveau de 2017 », on garde
 *   l'écart entre 2017 et 2018-2025 (gazole −6,33, E10 −3,22 c€/l), appliqué au tarif actuel : hypothèse que les
 *   majorations régionales, désormais incluses, étaient les mêmes en 2017.
 * - Volumes : ventes en France continentale (DGEC). Essences = SP95-E10 + SP95 + SP98 (l'E85, au tarif réduit, à part).
 */
export const CARBURANTS = {
  tarifs: {
    2017: { gazole: 53.07, essence: 63.07 },
    horsMajorations: { gazole: 59.4, essence: 66.29 }, // 2018 – juillet 2025, hors majorations régionales
    actuel: { gazole: 60.75, essence: 67.5 }, // depuis le 1er août 2025
  },
  volumes: { gazole: 31.584, essence: 14.664 }, // Mm³ 2025 : gazole B7-B10 31 583 740 m³ ; E10 9 502 747 + SP95 1 930 528 + SP98 3 230 369
  tva: 0.2,
  /**
   * Kérosène des vols intérieurs en métropole, exonéré d'accise pour l'aviation commerciale (art. L. 312-58).
   * Aucun volume n'est publié : il est déduit des émissions de CO₂ (DGAC, 1,5 Mt en 2024), avec 3,16 t de CO₂ par tonne
   * de carburéacteur et 0,8 kg par litre (HYPOTHÈSES, valeurs usuelles, à vérifier). Recoupement : la réponse à la question
   * écrite n° 89260 (2016) donnait ≈ 276 M€ au tarif de 33 €/hl, soit ≈ 0,84 Mm³ pour ≈ 2,1 Mt de CO₂ (DGAC 2019), le même
   * rapport que celui retenu ici. L'outre-mer (2,6 Mt de CO₂, vols radiaux compris) n'est pas compté.
   */
  kerosene: { co2InterieurMetropole: 1.5, tCo2ParTonne: 3.16, kgParLitre: 0.8, tarif: 72.56 }, // tarif normal, c€/l
  sources: [
    { titre: "Legifiscal : tarifs de TICPE en c€/l — 2017 : gazole 53,07, E5 65,07, E10 63,07 ; 2018 : 59,40, 68,29, 66,29 (trajectoire carbone abandonnée en 2019, tarifs gelés au niveau de 2018)", url: "https://www.legifiscal.fr/actualites-fiscales/1955-mesures-court-terme-fiscalite-carburant.html" },
    { titre: "Ministère, Guide 2026 sur la fiscalité des énergies : tarif « autres régions » dans toutes les régions depuis le 1er août 2025 (p. 24) ; gazole B7 60,75, SP95-E10 67,50, carburéacteurs 72,56 €/hl (annexe 3, p. 37)", url: "https://www.ecologie.gouv.fr/sites/default/files/documents/Guide%202026%20sur%20fiscalit%C3%A9%20des%20%C3%A9nergies%202026.pdf" },
    { titre: "DGEC, enquête annuelle sur la distribution de carburants en France continentale en 2025, p. 1 : gazole (B7, B10) 31 583 740 m³ ; SP95-E10 9 502 747 ; SP98 3 230 369 ; SP95 1 930 528", url: "https://www.ecologie.gouv.fr/sites/default/files/documents/La%20distribution%20p%C3%A9troli%C3%A8re%20en%20France%20continentale%20en%202025.pdf" },
    { titre: "DGAC, Les émissions gazeuses liées au trafic aérien en France en 2024, p. 2 : trafic intérieur métropole 1,5 Mt de CO₂ ; métropole/outre-mer et outre-mer/outre-mer 2,6 Mt", url: "https://www.ecologie.gouv.fr/sites/default/files/documents/Bilan_emissions_CO2_transport_aerien_2024.pdf" },
    { titre: "Assemblée nationale, réponse à la question écrite n° 89260 (JO du 15/11/2016) : surcoût proche de 300 M€ pour les vols intérieurs métropolitains (276 M€), calculé avec 33 € par hectolitre", url: "https://questions.assemblee-nationale.fr/dyn/14/questions/QANR5L14QE89260.pdf" },
  ] as Source[],
} as const;

/** Volume de kérosène des vols intérieurs en métropole (Mm³), déduit des émissions de CO₂. */
export const VOLUME_KEROSENE_INTERIEUR = CARBURANTS.kerosene.co2InterieurMetropole / CARBURANTS.kerosene.tCo2ParTonne / CARBURANTS.kerosene.kgParLitre;

/** Envois de fonds des travailleurs depuis la France (balance des paiements, revenus secondaires). */
export const ENVOIS_FONDS = {
  montant: 11.22, // Md€ 2020 (11,92 en 2019), tous pays de destination
  sources: [
    { titre: "IFRAP, d'après la Banque de France (balance des paiements 2020) : envois de fonds des travailleurs sortants 11,92 Md€ en 2019 et 11,22 Md€ en 2020", url: "https://www.ifrap.org/etat-et-collectivites/croissance-exponentielle-des-envois-de-fonds-des-travailleurs-hors-de-france" },
  ] as Source[],
} as const;

/**
 * Rachats d'actions. Taxe actuelle (art. 235 ter XB du CGI, depuis le 1er mars 2025) : 8 % de la réduction de capital
 * (valeur nominale des titres annulés et fraction des primes liées au capital), sociétés de plus de 1 Md€ de chiffre
 * d'affaires. Rendement : 297,3 M€ de mars à décembre 2025 (10 mois), soit ≈ 0,357 Md€ par an et une assiette
 * ≈ 4,46 Md€. Valeur de marché des rachats du CAC 40 : 34,8 Md€ en 2025.
 */
export const RACHATS_ACTIONS = {
  tauxActuel: 8,
  assietteActuelle: 0.2973 * (12 / 10) / 0.08, // Md€ par an ≈ 4,46
  valeurMarche: 34.8, // Md€ 2025, CAC 40
  sources: [
    { titre: "Assemblée nationale, rapport d'information n° 3189 (commission des finances, 23/09/2026), partie sur la taxe sur les rachats d'actions : taux de 8 %, 297,3 M€ acquittés par 41 redevables du 1er mars au 31 décembre 2025, 532 M€ pour les deux taxes en 2025 ; rachats du CAC 40 34,8 Md€ en 2025 (Vernimmen) ; « absence d'incidence sur le montant des rachats »", url: "https://www.assemblee-nationale.fr/dyn/17/rapports/cion_fin/l17b3189_rapport-information.pdf" },
    { titre: "Bersingéco, « RN : la règle d'or est en toc » (6/10/2026), citant Autore, Barnes, Clarke et Schrowang (Journal of Corporate Finance, 2025) : la taxe américaine de 1 % a fait baisser les rachats de 25 %", url: "https://img1.wsimg.com/blobby/go/65161c13-9a53-4a2b-b14f-eb8b783e98e3/downloads/a704fe07-0739-401f-8639-b56097dd6b31/Bersing%C3%A9co%20-%20Contre_budget_RN%20-%206%20octobre%2026.pdf?ver=1791289076377" },
  ] as Source[],
} as const;

/** Aides personnelles au logement (APL, ALF, ALS) : crédits de l'État, programme 109. */
export const AIDES_LOGEMENT = {
  montant: 16.5, // Md€, PLF 2027, stable par rapport à la LFI 2026 (exécution 2026 : 17,2)
  sources: [
    { titre: "Sénat, avis n° 157 (2026-2027), tome VI « Cohésion des territoires – Logement », synthèse : APL 16,5 Md€ en 2027, stables par rapport à la LFI 2026, 700 M€ de moins que l'exécution 2026", url: "https://www.senat.fr/rap/a26-157-6/a26-157-6-syn.pdf" },
  ] as Source[],
} as const;

/**
 * Opérateurs de l'État (434 en 2025). Le Sénat chiffre une baisse de 8 % de leurs charges de personnel et de
 * fonctionnement à 2,2 Md€ (assiette ≈ 27,5 Md€), et une baisse de 20 % du coût des seules fonctions support à 540 M€
 * (assiette ≈ 2,7 Md€). Les charges d'intervention (France compétences, AFITF, Anah…) relèvent des politiques publiques.
 */
export const OPERATEURS = {
  moyens: 2.2 / 0.08, // Md€ ≈ 27,5 : personnel et fonctionnement
  support: 0.54 / 0.2, // Md€ ≈ 2,7 : fonctions support
  sources: [
    { titre: "Sénat, commission d'enquête sur les agences, opérateurs et organismes consultatifs de l'État (rapport n° 807, juillet 2025), synthèse : 8 % des charges de personnel et de fonctionnement = 2,2 Md€ ; 20 % des fonctions support = 540 M€ ; « pas de miracle arithmétique »", url: "https://www.senat.fr/rap/r24-807-1/r24-807-1-syn.pdf" },
  ] as Source[],
} as const;

/**
 * Soutien public aux énergies renouvelables électriques en métropole (charges de service public de l'énergie,
 * programme 345, compensées par le budget de l'État). Constaté 2025 : 6 181 M€, dont éolien terrestre 901,5,
 * éolien en mer 655,8, photovoltaïque 3 755,7. Prévision 2027 : 8 378,5 M€ (+ ≈ 1 Md€ par an, hausse des volumes).
 */
export const SOUTIEN_ENR = {
  intermittentes: 0.9015 + 0.6558 + 3.7557, // Md€ 2025 ≈ 5,31 : éolien et photovoltaïque
  total: 6.181, // Md€ 2025, ENR électriques en métropole
  hausseAnnuelle: (8.3785 - 6.181) / 2, // Md€ par an ≈ 1,1, croissance des volumes soutenus 2025-2027
  sources: [
    { titre: "CRE, délibération n° 2026-149 du 15/07/2026 sur les charges de service public de l'énergie 2026-2027, tableau 3 : soutien aux ENR électriques en métropole 6 181 M€ constatés en 2025 (éolien terrestre 901,5, en mer 655,8, photovoltaïque 3 755,7), 8 378,5 M€ prévus en 2027", url: "https://www.cre.fr/fileadmin/Documents/Deliberations/2026/260715_2026-149_CSPE_2026-2027.pdf" },
    { titre: "CRE, communiqué du 20/07/2026 : CSPE 2027 14,2 Md€, dont 10,67 Md€ à la charge du budget de l'État ; hausse due aux volumes soutenus (PPE)", url: "https://www.cre.fr/fileadmin/Documents/Communiques_de_presse/2026/260720_CP_CSPE.pdf" },
  ] as Source[],
} as const;

/** Aide publique au développement : APD totale au sens de l'OCDE et crédits de la mission budgétaire. */
export const APD = {
  total: 12.9, // Md€ 2025, 0,42 % du RNB
  mission: 3.57, // Md€ de crédits de paiement, LFI 2026 (3,17 au PLF 2027)
  sources: [
    { titre: "Sénat, commission des finances, « L'essentiel » mission Aide publique au développement, PLF 2027 : APD totale 12,9 Md€ en 2025 (0,42 % du RNB) ; crédits de paiement de la mission 3,57 Md€ en LFI 2026, 3,17 Md€ au PLF 2027", url: "https://www.senat.fr/fileadmin/cru-1792598966/Commissions/Finances/2026-2027/PLF_2027/Essentiels/Essentiel_APD_PLF_2027__post_commission.pdf" },
  ] as Source[],
} as const;

/** Dotation de l'État à l'Anah (MaPrimeRénov' et autres aides à la rénovation), crédits de paiement. */
export const ANAH = {
  dotation: 1.2 + 0.217, // Md€ 2026 ≈ 1,42 (1,2 au PLF 2027, « en baisse de 217 M€ par rapport à 2026 »)
  sources: [
    { titre: "Sénat, avis n° 157 (2026-2027), tome VI « Logement », synthèse : dotation de l'État à l'Anah 1,2 Md€ de CP en 2027, en baisse de 217 M€ par rapport à 2026 ; part des certificats d'économies d'énergie dans le budget de l'Anah 33 % en 2026", url: "https://www.senat.fr/rap/a26-157-6/a26-157-6-syn.pdf" },
  ] as Source[],
} as const;

/**
 * Taxe sur les transactions financières (art. 235 ter ZD du CGI) : 0,4 % depuis le 1er avril 2025. Rendement
 * ≈ 1,5 Md€ au premier semestre 2026 (DGFiP), soit ≈ 3 Md€ par an au taux de 0,4 %. Son introduction à 0,2 % en
 * 2012 a réduit les volumes de 14 %.
 */
export const TTF = {
  tauxActuel: 0.4,
  rendement: 3.0, // Md€ par an au taux de 0,4 %
  sources: [
    { titre: "Assemblée nationale, rapport d'information n° 3189 (23/09/2026), partie sur la TTF : taux de 0,4 % depuis le 1er avril 2025 ; rendement 2 526 M€ en 2025 et ≈ 1,5 Md€ au premier semestre 2026 (DGFiP) ; baisse de 14 % des volumes après l'introduction en 2012, de 10 à 20 % selon la Cour des comptes", url: "https://www.assemblee-nationale.fr/dyn/17/rapports/cion_fin/l17b3189_rapport-information.pdf" },
  ] as Source[],
} as const;

/** Naissances en France (Insee, état civil). */
export const NAISSANCES = {
  nombre: 643_905, // 2025, France entière
  sources: [
    { titre: "Insee Focus n° 383 « Les naissances en 2025 » (juillet 2026) : 643 905 naissances en France en 2025, − 2,3 % sur un an", url: "https://www.insee.fr/fr/statistiques/9017867" },
  ] as Source[],
} as const;

/**
 * Consommation des ménages par classe de produits soumise à la TVA (niveau 2024, prix courants, TTC), Insee CNA base 2020,
 * fichier T_CONSO_EFF_FONCTION (fonctions COICOP). L'assiette hors taxe vaut consommation × part au taux actuel / (1 + taux actuel).
 * Pour l'alimentation (CP01), la part au taux de 5,5 % (83 %) est déduite du CPO (via Fipeco) : un taux nul sur l'alimentation
 * aurait coûté 7 Md€ en 2021, soit une base de 7 / 5,5 % = 127 Md€ HT, contre 153,9 Md€ HT de consommation CP01 en 2021
 * (le reste — confiserie, chocolat, etc. — est au taux normal). Le même rapport chiffre à 20 Md€ l'écart 20 % / 5,5 % (base ≈ 138 Md€) :
 * les deux arrondis encadrent la part entre 83 et 90 % ; 83 % est retenu parce qu'il vient du scénario « taux nul ».
 */
export const TVA_PRODUITS = {
  classes: {
    alimentation: { label: "Alimentation et boissons non alcoolisées à emporter (5,5 %)", consommationTTC: 187.5413, tauxActuel: 5.5, partAuTaux: 0.83, coicop: "CP01" },
    restauration: { label: "Restaurants, cafés, cantines (10 %)", consommationTTC: 101.7197, tauxActuel: 10, partAuTaux: 1, coicop: "CP111" },
    hygiene: { label: "Produits d'hygiène et de soins corporels (20 %)", consommationTTC: 19.5541, tauxActuel: 20, partAuTaux: 1, coicop: "CP1312" },
    bijouterie: { label: "Bijouterie et montres (20 %)", consommationTTC: 9.5457, tauxActuel: 20, partAuTaux: 1, coicop: "CP1321" },
    effetsPersonnels: { label: "Maroquinerie et autres effets personnels (20 %)", consommationTTC: 6.6047, tauxActuel: 20, partAuTaux: 1, coicop: "CP1329" },
    veterinaires: { label: "Services vétérinaires et autres pour animaux (20 %)", consommationTTC: 6.0284, tauxActuel: 20, partAuTaux: 1, coicop: "CP0945" },
  },
  sources: [
    { titre: "Insee, comptes nationaux annuels base 2020 — Consommation des ménages en 2024, consommation effective par fonction (T_CONSO_EFF_FONCTION, M€ courants)", url: "https://www.insee.fr/fr/statistiques/8574673" },
    { titre: "Fipeco (14/12/2023), « Les nouvelles possibilités de baisse des taux de TVA », d'après le rapport 2023 du CPO : taux réduits 47 Md€ en 2021 (10 % : 12 ; 5,5 % : 26 ; 2,1 % : 7), alimentation à 5,5 % : 20 Md€, taux nul sur l'alimentation : 7 Md€ de plus", url: "https://fipeco.fr/pdf/TauxReduitsTVA2023.pdf" },
  ] as Source[],
} as const;

/* ------------------------------------------------------------------ */
/* Dette publique détenue par la Banque de France ; prime de risque     */
/* ------------------------------------------------------------------ */

/**
 * Titres publics français détenus par la Banque de France au titre des programmes d'achats (APP, PEPP), en coût amorti.
 * Le stock baisse : les titres échus ne sont plus réinvestis (APP depuis juillet 2023, PEPP depuis janvier 2025).
 * Ces titres sont entièrement aux risques de la Banque de France : seuls 20 % des achats publics sont mutualisés
 * (part de la BCE et titres supranationaux).
 */
export const DETTE_BANQUE_DE_FRANCE = {
  encours2025: 546, // Md€ au 31/12/2025
  encoursJuin2026: 488, // Md€ au 30/06/2026
  rendementTitres: 0.68, // % : rémunération moyenne des titres APP et PEPP en 2025
  capitauxPropres: 7.7, // Md€ fin 2025
  versementEtat2019: 6.1, // Md€ : IS 2,6 + dividende 3,5 (rapport Arthuis)
  versementEtat2025: 2.2,
  sources: [
    { titre: "Banque de France, communiqué du 12/09/2026 : dette publique détenue au titre de l'APP et du PEPP, 546 Md€ au 31/12/2025, 488 Md€ au 30/06/2026 (coût amorti)", url: "https://www.banque-france.fr/system/files/2026-09/CP_BDF_Dette_120926.pdf" },
    { titre: "Banque de France, « Comprendre les comptes annuels et les équilibres financiers 2025 », p. 9-12 : titres rémunérés à 0,68 %, réserves à 2,26 % ; capitaux propres 7,7 Md€ ; 2,2 Md€ versés à l'État au titre de 2025", url: "https://www.banque-france.fr/system/files/2026-03/Comprendre-les-comptes-2025.pdf" },
    { titre: "BCE, questions-réponses PSPP et PEPP : 20 % des achats publics soumis au partage des risques", url: "https://www.ecb.europa.eu/mopo/implement/pepp/html/pepp-qa.en.html" },
    { titre: "Rapport Arthuis (Commission pour l'avenir des finances publiques, mars 2021), p. 37 : 6,1 Md€ versés à l'État en 2019 ; annuler la dette détenue par la BCE serait « budgétairement, un jeu à somme nulle »", url: "https://www.vie-publique.fr/files/rapport/pdf/279092.pdf" },
  ] as Source[],
} as const;

/**
 * Hausse des écarts de taux après une restructuration avec décote sur les créanciers (Cruces et Trebesch) :
 * par point de décote, +6,75 pb la première année et +3,16 pb les années 4 et 5 ; effet significatif jusqu'à 7 ans.
 * Aucune estimation publiée pour l'annulation des titres détenus par sa propre banque centrale : la prime de
 * crédibilité de 0,5 point reprend une illustration de BNP Paribas (2021).
 */
export const PRIME_DEFAUT = {
  parPointDecoteAn1: 0.0675, // pt de taux par point de décote, première année
  parPointDecoteAn4: 0.0316, // années 4 et 5
  dureeMax: 7,
  primeCredibilite: 0.5, // pt, illustration BNP Paribas
  sources: [
    { titre: "Cruces et Trebesch, « Sovereign Defaults: The Price of Haircuts », CESifo WP 3604 (2011), publié dans AEJ: Macroeconomics 5(3), 2013 : un écart-type de décote (22 points) ≈ +150 pb la 1re année, +70 pb les années 4 et 5", url: "https://www.econstor.eu/bitstream/10419/52478/1/669443050.pdf" },
    { titre: "Borensztein et Panizza, « The Costs of Sovereign Default », FMI WP/08/238 : +400 pb l'année qui suit un défaut, effet peu durable", url: "https://www.imf.org/external/pubs/ft/wp/2008/wp08238.pdf" },
    { titre: "BNP Paribas (W. De Vijlder), février 2021, via Allnews : illustration d'une hausse durable de 50 pb du coût d'emprunt (résumé lu, pas le texte intégral)", url: "https://allnews.ch/node/43923" },
    { titre: "Christine Lagarde, entretien au JDD (7/02/2021) : annuler la dette détenue par la BCE « est inenvisageable », contraire au traité", url: "https://www.ecb.europa.eu/press/inter/date/2021/html/ecb.in210207~f6e34f3b90.fr.html" },
  ] as Source[],
} as const;
