import type { MicrosimIR } from "./microsim/services";
import type { Instrument } from "./multiplicateurs";
// Types du moteur. Aucune dépendance UI : ce dossier doit rester pur.

export const POSTES_RECETTES = [
  "tva",
  "ir",
  "is",
  "csg",
  "cotisations",
  "autresImpots",
  "autresRecettes",
] as const;
export type PosteRecette = (typeof POSTES_RECETTES)[number];

export const POSTES_DEPENSES = [
  "retraites",
  "sante",
  "chomage",
  "defense",
  "ukraine",
  "aideInternationale",
  "ame",
  "social",
  "fonctionPublique",
  "autres",
] as const;
export type PosteDepense = (typeof POSTES_DEPENSES)[number];

export type Montants<K extends string> = Record<K, number>;

export interface Source {
  titre: string;
  url?: string;
}

/** Situation de référence (année de base), montants en Md€ courants. */
/** Assiettes de la dépense publique (Insee), Md€ : fonctions, sous-fonctions, sous-secteurs, rémunérations. */
export interface AssiettesInsee {
  annee: number;
  total: number;
  source: Source;
  libelles: Record<string, string>;
  assiettes: Record<string, number>;
}

export interface Baseline {
  /** Absent dans les tests qui construisent une référence à la main : pas de contrôle par case Insee. */
  assiettesInsee?: AssiettesInsee;
  annee: number;
  pib: number;
  dette: number;
  /** Dette de l'année précédente : sert à calculer le taux apparent initial. */
  dettePrecedente: number;
  interets: number;
  chomage: number; // % BIT
  recettes: Montants<PosteRecette>;
  depenses: Montants<PosteDepense>; // hors intérêts
  /** Trajectoire tendancielle des dépenses de retraite en % du PIB (COR). */
  retraitesPctPib: Points;
  /** Trajectoire de référence calée sur les projections officielles (Commission européenne, HCFP). */
  trajectoire: Trajectoire;
  sources: Record<string, Source>;
  /** Revenu des ménages de l'année de base (comptes nationaux) : voir parametresMenages. */
  menages: ParametresMenages;
}

/** Paramètres des ménages, tirés des données fournies au moteur (voir parametresMenages dans menages.ts). */
export interface ParametresMenages {
  /** Revenu disponible brut des ménages de l'année de base (Md€). */
  rdb: number;
  /** Taux d'épargne de l'année de base (%) : la consommation vaut ≈ RDB × (1 − taux). */
  tauxEpargne: number;
  /** Croissance annuelle du nombre d'unités de consommation : moyenne des dix dernières années (%). */
  croissanceUc: number;
  /** Part de la TVA payée sur la consommation des ménages. */
  partTvaMenages: number;
  /** Cotisations à la charge des salariés et des non-salariés, rapportées aux cotisations de la référence. */
  partCotisationsMenages: number;
  sources: Source[];
}

export type Points = { annee: number; valeur: number }[];

export interface Trajectoire {
  /** Croissance potentielle réelle, %/an. */
  croissancePotentielle: Points;
  /** Écart de production de référence, % du PIB potentiel (l'année de base comprise). */
  ecartProduction: Points;
  /** Année où le taux des nouvelles émissions atteint le taux de long terme. */
  anneeTauxLongTerme: number;
  /** Dépenses liées à l'âge hors retraites, % du PIB : seule la variation depuis l'année de base est appliquée. */
  santePctPib: Points;
  dependancePctPib: Points;
  educationPctPib: Points;
  /** Année déjà prévue (budget voté) : la référence est calée sur ces soldes. */
  prevision?: Prevision;
  /** Années connues (rejeu de l'historique) : solde primaire et ajustement stock-flux observés, charge d'intérêts calculée par le moteur. */
  previsions?: Prevision[];
  /** Déflateur du PIB observé, %/an : remplace l'hypothèse d'inflation pour ces années. */
  inflation?: Points;
  /** Taux à 10 ans observé, % : remplace la trajectoire des nouvelles émissions pour ces années. */
  tauxMarche?: Points;
}

/** Soldes d'une année connue. Sans interetsPct, la charge d'intérêts reste calculée par le moteur. */
export interface Prevision { annee: number; soldePrimairePct: number; interetsPct?: number; ajustementStockFluxPct: number }

export interface Hypotheses {
  ajustementCroissance: number; // pt/an ajouté à la croissance potentielle de référence
  inflation: number; // %/an
  tauxMarginal: number; // % : taux à 10 ans des nouvelles émissions, au départ
  tauxLongTerme: number; // % : taux des nouvelles émissions à long terme
  maturiteMoyenne: number; // années
  sensibiliteTauxDette: number; // pt de taux par pt de dette/PIB au-delà du seuil
  ecartSeuilDette: number; // points de dette/PIB au-delà de la dette de l'année de base où commence la prime
  macroActif: boolean;
  ecartProduction: number; // % du PIB potentiel (≤ 0) : choisit la ligne des multiplicateurs OFCE (distinct de l'écart de référence)
  multiplicateurEchelle: number; // facteur appliqué à tous les multiplicateurs (1 = valeurs OFCE)
  okun: number; // pt de chômage par % d'écart de PIB
  coutPointChomage: number; // Md€ (base 2025) par point de chômage
  realisationRecettesNouvelles: number; // part (0-1) des recettes nouvelles annoncées réellement perçue
  realisationEconomies: number; // part (0-1) des économies annoncées réellement obtenues
  anneeDebut: number; // première année d'application des mesures
}

export type ParamValue = number | string;
export type Params = Record<string, ParamValue>;

export interface ParamDef {
  id: string;
  label: string;
  unite?: string;
  min?: number;
  max?: number;
  pas?: number;
  defaut: ParamValue;
  options?: { valeur: string; label: string }[]; // présent ⇒ liste déroulante
  aide?: string;
  /** "hypothese" : paramètre technique (rendement, coût unitaire…), affiché à part. */
  nature?: "politique" | "hypothese";
}

/** Contexte passé à une mesure pour une année donnée. */
export interface YearContext {
  annee: number;
  k: number; // années depuis anneeDebut (0 la première année)
  scale: number; // PIB nominal tendanciel / PIB de base : indexe les montants exprimés en euros de l'année de base
  inflation: number; // fraction
  hyp: Hypotheses;
  /** Échelle nominale (PIB potentiel nominal / base) d'une autre année : convertit un montant exprimé en euros de cette année. */
  echelleDe?: (annee: number) => number;
  baseRecettes: Montants<PosteRecette>; // référence de l'année, en Md€ courants
  baseDepenses: Montants<PosteDepense>;
  /** Dette à la fin de l'année précédente (Md€) et taux apparent de cette année-là, pour les mesures qui portent sur la dette. */
  dettePrecedente?: number;
  tauxApparentPrecedent?: number; // taux de la dette qui porte intérêt

  /** Services de micro-simulation injectés par l'appelant (absents ⇒ les mesures qui en dépendent valent 0). */
  services?: Services;
}

/** Services optionnels passés à project() : le moteur reste pur, les données arrivent par là. */
export interface Services {
  ir?: MicrosimIR;
  /** Résultats précalculés hors ligne par OpenFisca (dossier public/precalc), un objet par levier. */
  precalc?: DonneesPrecalc;
}

/** Courbe du levier « plafond-aides » : économie statique selon le taux du plafond (fraction du SMIC net par adulte). */
export interface CourbePlafondAides {
  taux: number[];
  smicNet: number;
  /** parDecile[i][d] : économie (Md€) prise aux ménages du décile d de niveau de vie pour taux[i]. */
  perimetres: Record<string, { label: string; assiette: number; economie: number[]; foyersTouches: number[]; parDecile?: number[][] }>;
}

/** Aides au logement plafonnées à une fraction du loyer : économie (Md€), foyers touchés (M), par décile. */
export interface CourbeAidesLogementLoyer {
  taux: number[];
  assiette: number;
  economie: number[];
  foyersTouches: number[];
  parDecile: number[][];
}

/** Population synthétique calée, par décile de niveau de vie (législation 2025). */
export interface DescriptionDeciles {
  bornes: number[]; // D1..D9, €/an par UC
  bornesInsee: number[];
  deciles: {
    menages: number; // millions
    personnes: number;
    niveauVieMoyen: number; // €/an par UC
    revenuDisponibleMoyen: number; // €/an par ménage
    prestations: Record<string, number>; // Md€
    impotRevenu: number; // Md€ payés
    salairesBruts: number; // Md€
    retraitesBrutes: number; // Md€
    revenuDisponible: number; // Md€
  }[];
}

/** Hausse du SMIC appliquée à la population (OpenFisca) : écarts en Md€ à la situation sans hausse. */
export interface CourbeSmic {
  hausses: number[]; // fractions, 0 compris
  salariesConcernes: number[]; // millions
  salairesBruts: number[];
  revenuDisponible: number[];
  rsa: number[];
  ppa: number[];
  aide_logement: number[];
  impotRevenu: number[]; // + = impôt payé en plus
  parDecile: number[][]; // revenu disponible, Md€
}

/** Foyers fiscaux de la population (OpenFisca) : le moteur leur applique le barème de l'IR. Un élément par foyer. */
export interface FoyersIR {
  poids: number[];
  decile: number[]; // 0 à 9
  salaires: number[]; // €/an déclarés (salaires et chômage imposables)
  pensions: number[];
  autres?: number[]; // €/an : bénéfices des indépendants imposables (sans abattement de 10 %)
  parts: number[];
  couple: number[];
  parentIsole: number[];
  enfants: number[];
  age65: number[];
  irOpenFisca: number[]; // €/an payés
  irTotal: number; // Md€
}

/** Pensions brutes (Md€) par taux de CSG et par décile, retraités (millions) par taux. */
export interface CsgPensions {
  parDecile: Record<"exonere" | "reduit" | "median" | "plein", number[]>;
  totaux: Record<string, number>;
  retraites: Record<string, number>;
}

/** Ménages de la population, un par ligne (colonnes) ; personnes rangées par ménage, `debut[i]` = première personne du ménage i. Montants en € par an. */
export interface MenagesDetail {
  types: { id: string; label: string }[];
  activites: string[];
  statutsLogement: string[];
  liens: string[];
  regions: Record<string, string>;
  poids: number[];
  decile: number[];
  type: number[];
  region: string[];
  logement: number[];
  loyer: number[];
  zoneApl: number[];
  foyers: number[];
  niveauVie: number[];
  revenuDisponible: number[];
  /** Revenus du patrimoine imputés (ERFS 2024, répartition supposée), €/an avant prélèvements sociaux ; compris, nets, dans revenuDisponible. */
  patrimoine: number[];
  impotRevenu: number[];
  rsa: number[];
  ppa: number[];
  /** Droits non demandés (non-recours tiré au sort aux taux DREES), €/an. */
  rsaNonDemande: number[];
  ppaNonDemandee: number[];
  aideLogement: number[];
  aah: number[];
  prestationsFamiliales: number[];
  debut: number[];
  personnes: { lien: number[]; age: number[]; sexe: number[]; activite: number[]; public: number[]; salaire: number[]; pension: number[]; chomage: number[]; independant: number[]; quotite: number[] };
  sources: Source[];
}

/** Leviers précalculés connus du moteur (clé = nom du fichier sans empreinte). */
export interface DonneesPrecalc {
  "plafond-aides"?: CourbePlafondAides;
  "aides-logement-loyer"?: CourbeAidesLogementLoyer;
  deciles?: DescriptionDeciles;
  smic?: CourbeSmic;
  "foyers-ir"?: FoyersIR;
  "csg-pensions"?: CsgPensions;
  menages?: MenagesDetail;
}

export interface Effects {
  recettes?: Partial<Montants<PosteRecette>>;
  depenses?: Partial<Montants<PosteDepense>>;
  chomagePts?: number;
  /** Effets sur la dette elle-même (annulation, conversion, prime de risque) : hors recettes et dépenses. */
  dette?: EffetsDette;
}

export interface EffetsDette {
  /** Dette annulée au début de l'année (Md€, opération ponctuelle) : le stock baisse, les intérêts sur cette part cessent. */
  annulee?: number;
  /** Stock de dette qui ne porte plus intérêt cette année (Md€), par exemple une dette perpétuelle à taux nul : il reste dans la dette. */
  sansInteret?: number;
  /** Hausse du taux des nouvelles émissions (points de pourcentage). */
  primeRisque?: number;
  /**
   * Dette annulée qui reste une perte dans le secteur public au sens large (titres de la Banque de France) :
   * elle est comptée dans le niveau de dette qui fixe la prime de risque liée à la dette (Md€).
   */
  consolidee?: number;
}

export type Incertitude = "faible" | "moyenne" | "forte";
export type Categorie =
  | "fiscalite"
  | "retraites"
  | "secu"
  | "social"
  | "travail"
  | "etat"
  | "defense"
  | "international"
  | "autre";

export interface MeasureDef {
  id: string;
  label: string;
  categorie: Categorie;
  description: string;
  sources: Source[];
  params: ParamDef[];
  incertitude: Incertitude;
  effetsNonChiffres?: string[];
  /** Type d'instrument pour les rétroactions macro (multiplicateurs OFCE). Défaut : demande. Un paramètre « instrument » l'emporte. */
  instrument?: Instrument;
  /** Leviers précalculés dont la mesure a besoin (chargés à la demande par l'interface ; absents ⇒ effet nul). */
  precalc?: (keyof DonneesPrecalc)[];
  /** PURE : ne retourne que des deltas par rapport à la référence. */
  apply(p: Params, ctx: YearContext): Effects;
}

export type Fiabilite = "officiel" | "presse" | "tracker" | "hypothese";

/** Mesure telle qu'elle figure dans un programme ou un scénario. */
export type FamilleNonCalcule = "a-calculer" | "montant-fixe" | "non-calculable";

export interface MeasureInstance {
  uid: string;
  template: string;
  label: string;
  enabled: boolean;
  params: Params;
  fiabilite?: Fiabilite;
  source?: Source;
  note?: string;
  /** Sources des chiffres cités dans la note (assiette, niveau de départ, chiffrages tiers). */
  references?: Source[];
  perso?: boolean; // ajoutée par l'utilisateur
  /**
   * Chiffrage publié par le candidat ou une source tierce : effet annuel sur le solde public, en Md€
   * (+ = améliore le solde). Absent : pour les montants saisis tels quels (recette/dépense ciblée), le montant fait foi.
   */
  annonce?: { montant: number; source?: Source; note?: string; /** année des euros du chiffre (absente : année de base) */ anneeEuros?: number };
  /**
   * "reconstitues" : seul un montant est publié ; les paramètres du modèle ont été choisis pour retrouver ce montant
   * avant comportements. L'écart avec l'annonce ne mesure alors que les hypothèses de comportement.
   */
  parametres?: "publies" | "reconstitues";
  /** Montant saisi estimé par le simulateur (le candidat ne l'a pas chiffré) : il n'est pas repris comme montant annoncé. */
  montantEstime?: boolean;
  /**
   * Pour un montant non calculé (recette ou dépense ciblée), pourquoi il n'est pas calculé :
   * - "a-calculer" : un module pourrait le calculer (assiette publique, paramètre connu), pas encore fait ;
   * - "montant-fixe" : enveloppe de dépense décidée, le montant est la mesure elle-même ;
   * - "non-calculable" : pas d'assiette publique ou mécanisme trop vague (fraude, « gestion », objectifs non ventilés…).
   */
  chiffrage?: FamilleNonCalcule;
  /** Objectif global non ventilé par le candidat (désactivé par défaut, activable en bloc pour comparer). */
  enveloppe?: boolean;
  /**
   * Case de la dépense publique (nomenclature Insee) que touche la mesure, quand ni son modèle ni son poste ne suffisent :
   * fonction ou sous-fonction (« GF09 », « GF0405 »), sous-secteur (« S1313 » collectivités, « S13112 » organismes
   * nationaux), masse salariale (« D1 »). Rattachement fait à la main, indicatif. null : non ventilée.
   */
  fonction?: string | null;
}

export interface Programme {
  id: string;
  label: string;
  election: number;
  candidat: string;
  statut: "officiel" | "provisoire" | "historique";
  description: string;
  chiffrageAnnonce?: string;
  sources: Source[];
  mesures: MeasureInstance[];
}

export interface Scenario {
  mesures: MeasureInstance[];
  hyp: Hypotheses;
}

export interface YearResult {
  annee: number;
  pib: number;
  pibTendanciel: number; // PIB de référence, avant effets des mesures
  /** Croissance nominale du PIB potentiel depuis l'année de base : convertit les montants en euros de l'année de base. */
  echelle: number;
  ecartPib: number; // fraction
  recettes: number;
  depensesPrimaires: number;
  interets: number;
  solde: number;
  dette: number;
  stockFlux: number; // ajustement stock-flux (Md€), hors solde
  tauxApparent: number; // fraction : intérêts / dette de l'année précédente
  /** Taux moyen de la dette qui porte intérêt (fraction) : différent du taux apparent si une partie ne porte plus intérêt. */
  tauxPorteur: number;
  chomage: number;
  deficitPct: number; // solde négatif ⇒ déficit positif, en % du PIB
  dettePct: number;
  recettesPct: number;
  depensesPct: number;
  detailRecettes: Montants<PosteRecette>;
  detailDepenses: Montants<PosteDepense>;
  /** Effet direct (avant rétroactions) de chaque mesure, en Md€ : >0 améliore le solde. */
  effetMesures: Record<string, number>;
  /** Effets directs des mesures sur les ménages (Md€ courants) et indice des prix de référence (1 l'année de base). */
  menages: {
    revenuDirect: number; taxesConso: number; nonAttribue: number; indicePrix: number;
    /** Même effet, mesure par mesure (uid), pour les mesures qui touchent les ménages : sert aux cas types. */
    parMesure: Record<string, { revenu: number; taxesConso: number; nonAttribue: number }>;
  };
  /** Postes dont les baisses cumulées dépassaient le montant : baisses réduites pour que le poste reste ≥ 0. */
  plafonnements: Plafonnement[];
}

export interface Plafonnement {
  nature: "depense" | "recette";
  poste: string; // « autres » regroupe autres, social et fonction publique
  montant: number; // Md€ courants : montant du poste dans la référence, plus les hausses des mesures
  baisseDemandee: number; // Md€ courants, positif
  uids: string[]; // mesures dont la baisse a été réduite
}

export interface Projection {
  annees: YearResult[];
}
