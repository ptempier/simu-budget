import type { Effects, ParametresMenages, Params, PosteDepense, PosteRecette, Projection, Source } from "./types";

/**
 * Revenu et pouvoir d'achat des ménages, en moyenne (comptabilité nationale) : ce que les mesures prennent ou versent
 * aux ménages, et leur effet sur les prix à la consommation. Pas de répartition entre ménages (déciles, profils).
 */
/** Une année des comptes nationaux des ménages (Insee), telle que la couche données la fournit. */
export interface AnneeMenagesInsee {
  annee: number;
  rdb: number;
  /** Évolution du nombre d'unités de consommation (%). */
  uc: number;
  tauxEpargne: number;
  cotisationsSalaries: number;
  cotisationsNonSalaries: number;
}

/** Nombre d'années pour la croissance moyenne des unités de consommation. */
const ANNEES_UC = 10;

/**
 * Paramètres des ménages de l'année de base, calculés à partir des comptes nationaux (Insee) et des cotisations de la
 * référence ; seule la part de TVA payée par les ménages vient d'une publication.
 */
export function parametresMenages(
  insee: { annees: AnneeMenagesInsee[]; sources: Source[] }, annee: number, cotisationsReference: number,
  tva: { valeur: number; source: Source },
): ParametresMenages {
  const a = insee.annees.find((x) => x.annee === annee);
  if (!a) throw new Error(`Comptes des ménages : année ${annee} absente`);
  const uc = insee.annees.filter((x) => x.annee > annee - ANNEES_UC && x.annee <= annee);
  if (uc.length !== ANNEES_UC) throw new Error(`Comptes des ménages : ${ANNEES_UC} années attendues jusqu'à ${annee}`);
  return {
    rdb: a.rdb,
    tauxEpargne: a.tauxEpargne,
    croissanceUc: uc.reduce((t, x) => t + x.uc, 0) / uc.length,
    partTvaMenages: tva.valeur,
    partCotisationsMenages: (a.cotisationsSalaries + a.cotisationsNonSalaries) / cotisationsReference,
    sources: [...insee.sources, tva.source],
  };
}

/** Effet direct d'une mesure sur les ménages (Md€ courants de l'année). */
export interface EffetMenages {
  /** + = revenu disponible en plus (prestations versées, impôts sur les ménages en moins). */
  revenu: number;
  /** Taxes sur la consommation payées par les ménages en plus (+) ou en moins (−) : relèvent les prix, pas le revenu. */
  taxesConso: number;
  /** Effets sur des postes que l'on ne sait pas attribuer (autres impôts ou recettes saisis sans module). */
  nonAttribue: number;
}

type Regle = "revenu" | "conso" | "aucun" | "nonAttribue" | "partCotisations"; // partCotisations : part payée par les ménages

/** Postes de recettes : − sur le revenu des ménages s'ils les paient. */
const RECETTES: Record<PosteRecette, Regle> = {
  ir: "revenu",
  csg: "revenu",
  cotisations: "partCotisations",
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

export function effetMenages(template: string, params: Params, e: Effects, m: ParametresMenages): EffetMenages {
  const r: EffetMenages = { revenu: 0, taxesConso: 0, nonAttribue: 0 };
  const ex = PAR_MODELE[template] ?? {};
  for (const [p, v] of Object.entries(e.recettes ?? {})) {
    if (!v) continue;
    const exceptionnel = template === "impot-patrimoine" && Number(params.duree ?? 0) > 0;
    const regle = exceptionnel ? "aucun" : (ex.recettes?.[p as PosteRecette] ?? RECETTES[p as PosteRecette]);
    if (regle === "revenu") r.revenu -= v;
    else if (regle === "partCotisations") r.revenu -= v * m.partCotisationsMenages;
    else if (regle === "nonAttribue") r.nonAttribue += v;
    else if (regle === "conso") {
      if (template === "ticpe-carburants") {
        // La TVA du module ne porte déjà que sur la part des ménages ; l'accise, sur tous les volumes.
        r.taxesConso += p === "tva" ? v : v * (Number(params.partMenages ?? 100) / 100);
      } else if (template === "tva-produits") {
        r.taxesConso += v; // classes de la consommation des ménages (Insee) : entièrement payée par les ménages
      } else r.taxesConso += v * m.partTvaMenages;
    }
  }
  for (const [p, v] of Object.entries(e.depenses ?? {})) {
    if (!v) continue;
    const regle = ex.depenses?.[p as PosteDepense] ?? DEPENSES[p as PosteDepense];
    if (regle === "revenu") r.revenu += v;
    else if (regle === "partCotisations") r.revenu += v * m.partCotisationsMenages;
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
 * Hypothèses : sans mesure, le revenu disponible suit le PIB de référence (part constante) ; un écart de PIB dû aux
 * mesures (rétroactions) se transmet au revenu dans la même proportion ; les taxes sur la consommation sont répercutées
 * en totalité sur les prix ; les unités de consommation croissent au rythme moyen des dix dernières années.
 */
export function indicateursMenages(p: Projection, pm: ParametresMenages): IndicateursMenages[] {
  const b = p.annees[0];
  const partRdb = pm.rdb / b.pib;
  const conso0 = pm.rdb * (1 - pm.tauxEpargne / 100);
  let prixPrec = 1;
  return p.annees.map((y, i) => {
    const m = y.menages;
    const ratio = y.pibTendanciel / b.pib;
    const rdb = pm.rdb * ratio + m.revenuDirect + (y.pib - y.pibTendanciel) * partRdb;
    const prix = m.indicePrix * (1 + m.taxesConso / (conso0 * ratio));
    const uc = Math.pow(1 + pm.croissanceUc / 100, i);
    const inflation = i === 0 ? null : (prix / prixPrec - 1) * 100;
    prixPrec = prix;
    return {
      annee: y.annee,
      pouvoirAchatUc: (rdb / prix / uc / pm.rdb) * 100,
      rdbPct: (rdb / y.pib) * 100,
      inflation,
      ecartPrix: (prix / m.indicePrix - 1) * 100,
      rdb,
      nonAttribue: m.nonAttribue,
    };
  });
}
