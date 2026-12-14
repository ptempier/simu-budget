/** Micro-simulation : types. Aucune donnée ici, uniquement des formes. */

export interface Tranche {
  seuil: number; // € de quotient familial (ou de RFR pour la CEHR)
  taux: number;
}

/** Législation de l'impôt sur le revenu (extraite d'OpenFisca, cf. bench/openfisca/export_ir.py). */
export interface LegislationIR {
  annee_revenus: number;
  source: string;
  bareme: Tranche[];
  plafondDemiPart: number;
  plafondDemiPartParentIsole: number; // pour la 1re part d'enfant d'un parent isolé (case T)
  decote: { seuilCelib: number; seuilCouple: number; taux: number };
  abattementSalaires: { taux: number; min: number; max: number };
  abattementPensions: { taux: number; min: number; max: number };
  cehr: { celib: Tranche[]; couple: Tranche[] };
  /** Abattement par personne de 65 ans ou plus, selon le revenu net global (montant de la tranche atteinte). */
  abattementAge: { seuil: number; montant: number }[];
  /** Prélèvement forfaitaire unique, part impôt sur le revenu, sur les revenus du capital. */
  tauxPFU: number;
  /** Réforme : revenus du capital imposés au barème au lieu du PFU (absent = PFU). */
  capitalAuBareme?: boolean;
  /** Réforme : parts ajoutées pour le 2e enfant en plus de la demi-part actuelle (0,5 = part pleine). */
  partsSupDeuxiemeEnfant?: number;
}

/** Une tranche du tableau IRCOM national (RFR par foyer). Montants en €. */
export interface TrancheIrcom {
  libelle: string;
  min: number;
  max: number | null;
  foyers: number;
  rfr: number;
  impotNet: number;
  foyersSalaires: number;
  salaires: number;
  foyersPensions: number;
  pensions: number;
}

export interface DonneesIrcom {
  annee_revenus: number;
  tranches: TrancheIrcom[];
  total: Omit<TrancheIrcom, "libelle" | "min" | "max">;
}

/** Valeurs moyennes d'une tranche de la distribution, en € par part. */
export interface CibleTranche {
  seuilBasRfrPart: number | null;
  parts: number;
  rfrPart: number;
  baremePart: number;
  forfaitairesPart: number;
  cehrPart: number;
  riciPart: number;
  netPart: number;
}

/** Données de calage DGFiP (cf. src/data/population/dgfip-ir-2024.json). */
export interface CiblesIR {
  annee_revenus: number;
  foyers: number;
  deciles: { [K in keyof CibleTranche]: (number | null)[] };
  top1: CibleTranche;
  top01: CibleTranche;
  tranchesMarginales: { taux: number[]; foyers: number[]; totalFoyers: number; totalImpotNetMillions: number };
}

/** Bande de la population (décile ou haut de distribution) après décomposition. */
export interface Bande extends CibleTranche {
  id: string;
  part: number; // fraction des foyers
  seuilHautRfrPart: number | null; // null = bande ouverte (Pareto)
}

/**
 * Population synthétique en colonnes : une « cellule » = un type de foyer, pondéré.
 * Tableaux de même longueur n ; montants annuels en € par foyer.
 */
export interface Population {
  n: number;
  bandes: Bande[];
  ircom?: DonneesIrcom; // données de répartition salaires / pensions
  bande: Uint8Array; // indice dans bandes
  profil: Uint8Array; // 0 = revenus surtout du travail, 1 = part importante de revenus du patrimoine
  age65: Uint8Array; // nombre de personnes de 65 ans ou plus dans le foyer (0, 1 ou 2)
  partPensions: Float64Array; // part des pensions dans les revenus au barème
  poids: Float64Array; // nombre de foyers représentés
  parts: Float64Array;
  couple: Uint8Array;
  parentIsole: Uint8Array;
  enfants: Uint8Array; // nombre d'enfants à charge
  rfr: Float64Array; // revenu fiscal de référence cible
  salaires: Float64Array; // traitements et salaires déclarés (avant abattement 10 %)
  pensions: Float64Array; // pensions et retraites déclarées (avant abattement 10 %)
  autresRevenus: Float64Array; // autres revenus au barème, nets (indépendants, fonciers…), sans abattement de 10 %
  capitaux: Float64Array; // revenus du capital soumis au PFU (intérêts, dividendes, plus-values mobilières)
  horsBareme: Float64Array; // autres revenus du RFR hors barème (exonérés, quotient…)
  rici: Float64Array; // réductions et crédits d'impôt, tenus fixes
}

/** Résultat par cellule et agrégé. */
export interface ResultatIR {
  rni: Float64Array;
  bareme: Float64Array; // après plafonnement du QF et décote
  cehr: Float64Array;
  pfu: Float64Array; // prélèvement forfaitaire unique (part IR)
  net: Float64Array; // barème + CEHR + PFU − réductions/crédits
  tmi: Float64Array; // taux marginal
  totalNet: number; // €
  totalBareme: number;
  totalCehr: number;
  totalPfu: number;
}

/** Réforme paramétrique de l'IR (toutes les clés sont optionnelles). */
export interface ReformeIR {
  taux?: number[]; // taux des tranches du barème, hors la 1re à 0 %
  facteurSeuils?: number; // multiplie tous les seuils du barème (1 = inchangé)
  plafondDemiPart?: number;
  trancheSup?: { seuil: number; taux: number } | null; // tranche supplémentaire au-dessus des autres
  decote?: boolean; // false = suppression
  cehrFacteur?: number; // multiplie les taux de la CEHR
  tauxPFU?: number; // part IR du prélèvement forfaitaire unique (0,128 aujourd'hui)
  capitalAuBareme?: boolean; // supprime le PFU : revenus du capital au barème
  plafondAbattementPensions?: number; // plafond de l'abattement de 10 % sur les pensions, par déclarant
  abattementAge?: boolean; // false = suppression de l'abattement des 65 ans et plus
  variante?: string; // barème alternatif complet (ex. 14 tranches) : remplace les taux et seuils actuels
  partPleineDeuxiemeEnfant?: boolean; // une part entière (au lieu d'une demi-part) pour le 2e enfant
}

/** Barème alternatif complet, publié par un candidat ou un groupe parlementaire. */
export interface VarianteBareme {
  id: string;
  label: string;
  bareme: Tranche[];
  source: { titre: string; url?: string };
  note?: string;
}
