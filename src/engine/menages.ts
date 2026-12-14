import type { Effects, Params, PosteDepense, PosteRecette, Projection, Source } from "./types";

/**
 * Revenu et pouvoir d'achat des ménages, en moyenne (comptabilité nationale) : ce que les mesures prennent ou versent
 * aux ménages, et leur effet sur les prix à la consommation. Pas de répartition entre ménages (déciles, profils).
 */
export const MENAGES = {
  /** Revenu disponible brut des ménages 2025 (Md€). */
  rdb: 1876.86,
  /** Taux d'épargne 2025 (%) : la consommation vaut ≈ RDB × (1 − taux). */
  tauxEpargne: 17.91,
  /** Croissance annuelle du nombre d'unités de consommation : moyenne 2016-2025 (%). */
  croissanceUc: 0.56,
  /** Part de la TVA payée sur la consommation des ménages : ≈ 60 % des emplois taxables (Fipeco, d'après le CPO). */
  partTvaMenages: 0.6,
  /** Cotisations à la charge des salariés (138,2) et des non-salariés (37,4) en 2025, rapportées aux 450 Md€ de cotisations de la référence. */
  partCotisationsMenages: (138.22 + 37.35) / 450,
  sources: [
    { titre: "Insee, « Revenu disponible brut et pouvoir d'achat — données annuelles de 1960 à 2025 » : RDB 2025 1 876,9 Md€, taux d'épargne 17,9 %, unités de consommation, cotisations des salariés et non-salariés", url: "https://www.insee.fr/fr/statistiques/2830244" },
    { titre: "Fipeco (14/12/2023) d'après le CPO : la consommation des ménages représente ≈ 60 % des emplois taxables à la TVA", url: "https://fipeco.fr/pdf/TauxReduitsTVA2023.pdf" },
  ] as Source[],
} as const;

/** Effet direct d'une mesure sur les ménages (Md€ courants de l'année). */
export interface EffetMenages {
  /** + = revenu disponible en plus (prestations versées, impôts sur les ménages en moins). */
  revenu: number;
  /** Taxes sur la consommation payées par les ménages en plus (+) ou en moins (−) : relèvent les prix, pas le revenu. */
  taxesConso: number;
  /** Effets sur des postes que l'on ne sait pas attribuer (autres impôts ou recettes saisis sans module). */
  nonAttribue: number;
}

type Regle = "revenu" | "conso" | "aucun" | "nonAttribue" | number; // nombre : part « ménages » du revenu

/** Postes de recettes : − sur le revenu des ménages s'ils les paient. */
const RECETTES: Record<PosteRecette, Regle> = {
  ir: "revenu",
  csg: "revenu",
  cotisations: MENAGES.partCotisationsMenages,
  tva: "conso",
  is: "aucun",
  autresImpots: "nonAttribue",
  autresRecettes: "nonAttribue",
};
/**
 * Postes de dépenses : prestations en espèces = revenu. Santé (remboursements en nature), services publics, défense…
 * n'entrent pas dans le revenu disponible ; les salaires publics y entrent via le PIB (rétroactions), pas ici.
 */
const DEPENSES: Record<PosteDepense, Regle> = {
  retraites: "revenu",
  social: "revenu",
  chomage: "revenu",
  sante: "aucun",
  ame: "aucun",
  autres: "aucun",
  defense: "aucun",
  fonctionPublique: "aucun",
  ukraine: "aucun",
  aideInternationale: "aucun",
};

/** Exceptions par modèle de mesure, quand le poste seul ne dit pas qui paie. */
const PAR_MODELE: Record<string, { recettes?: Partial<Record<PosteRecette, Regle>>; depenses?: Partial<Record<PosteDepense, Regle>> }> = {
  "allegements-generaux": { recettes: { cotisations: "aucun" } }, // cotisations patronales
  "cotisation-salaires": { recettes: { cotisations: "revenu" } }, // prélèvement sur les salaires
  retraites: { recettes: { cotisations: "aucun" } }, // cotisations des actifs maintenus en emploi : salaire et pension non modélisés
  "point-indice": { recettes: { cotisations: "aucun" } },
  "arrets-maladie": { depenses: { sante: "revenu" } }, // indemnités journalières : prestations en espèces
  // Comptabilité nationale : droits de succession et prélèvements exceptionnels sur le patrimoine sont des transferts
  // en capital (D91), hors revenu disponible ; un impôt annuel sur la fortune (D59) le réduit (voir effetMenages).
  "droits-succession": { recettes: { autresImpots: "aucun" } },
  "impot-patrimoine": { recettes: { autresImpots: "revenu" } },
  "taxe-transferts": { recettes: { autresImpots: "revenu" } }, // envois de fonds des travailleurs
  "impots-production": { recettes: { autresImpots: "aucun" } },
  "rachats-actions": { recettes: { autresImpots: "aucun" } },
  ttf: { recettes: { autresImpots: "aucun" } },
  "aides-entreprises": { recettes: { autresImpots: "aucun" } },
  "ticpe-carburants": { recettes: { autresImpots: "conso", tva: "conso" } }, // part des ménages traitée ci-dessous
};

export function effetMenages(template: string, params: Params, e: Effects): EffetMenages {
  const r: EffetMenages = { revenu: 0, taxesConso: 0, nonAttribue: 0 };
  const ex = PAR_MODELE[template] ?? {};
  for (const [p, v] of Object.entries(e.recettes ?? {})) {
    if (!v) continue;
    const exceptionnel = template === "impot-patrimoine" && Number(params.duree ?? 0) > 0;
    const regle = exceptionnel ? "aucun" : (ex.recettes?.[p as PosteRecette] ?? RECETTES[p as PosteRecette]);
    if (regle === "revenu") r.revenu -= v;
    else if (typeof regle === "number") r.revenu -= v * regle;
    else if (regle === "nonAttribue") r.nonAttribue += v;
    else if (regle === "conso") {
      if (template === "ticpe-carburants") {
        // La TVA du module ne porte déjà que sur la part des ménages ; l'accise, sur tous les volumes.
        r.taxesConso += p === "tva" ? v : v * (Number(params.partMenages ?? 100) / 100);
      } else if (template === "tva-produits") {
        r.taxesConso += v; // classes de la consommation des ménages (Insee) : entièrement payée par les ménages
      } else r.taxesConso += v * MENAGES.partTvaMenages;
    }
  }
  for (const [p, v] of Object.entries(e.depenses ?? {})) {
    if (!v) continue;
    const regle = ex.depenses?.[p as PosteDepense] ?? DEPENSES[p as PosteDepense];
    if (regle === "revenu") r.revenu += v;
    else if (typeof regle === "number") r.revenu += v * regle;
    else if (regle === "nonAttribue") r.nonAttribue += v;
  }
  return r;
}

export interface IndicateursMenages {
  annee: number;
  /** Pouvoir d'achat du revenu disponible par unité de consommation, indice 100 l'année de base. */
  pouvoirAchatUc: number;
  /** Revenu disponible brut des ménages, en % du PIB. */
  rdbPct: number;
  /** Hausse des prix à la consommation sur un an (%). */
  inflation: number | null; // null l'année de base
  /** Effet des mesures sur le niveau des prix à la consommation, en % du niveau de référence (0 sans mesure). */
  ecartPrix: number;
  /** Revenu disponible brut (Md€ courants). */
  rdb: number;
  /** Effets non attribués de l'année (Md€). */
  nonAttribue: number;
}

/**
 * Hypothèses : sans mesure, le revenu disponible suit le PIB de référence (part constante, 62,8 % en 2025) ;
 * un écart de PIB dû aux mesures (rétroactions) se transmet au revenu dans la même proportion ; les taxes sur la
 * consommation sont répercutées en totalité sur les prix ; les unités de consommation croissent de 0,56 % par an.
 */
export function indicateursMenages(p: Projection): IndicateursMenages[] {
  const b = p.annees[0];
  const partRdb = MENAGES.rdb / b.pib;
  const conso0 = MENAGES.rdb * (1 - MENAGES.tauxEpargne / 100);
  let prixPrec = 1;
  return p.annees.map((y, i) => {
    const m = y.menages;
    const ratio = y.pibTendanciel / b.pib;
    const rdb = MENAGES.rdb * ratio + m.revenuDirect + (y.pib - y.pibTendanciel) * partRdb;
    const prix = m.indicePrix * (1 + m.taxesConso / (conso0 * ratio));
    const uc = Math.pow(1 + MENAGES.croissanceUc / 100, i);
    const inflation = i === 0 ? null : (prix / prixPrec - 1) * 100;
    prixPrec = prix;
    return {
      annee: y.annee,
      pouvoirAchatUc: (rdb / prix / uc / MENAGES.rdb) * 100,
      rdbPct: (rdb / y.pib) * 100,
      inflation,
      ecartPrix: (prix / m.indicePrix - 1) * 100,
      rdb,
      nonAttribue: m.nonAttribue,
    };
  });
}
