import type { AssiettesInsee, MeasureInstance, PosteDepense } from "./types";
import { annonceMesure } from "./annonces";

/**
 * Rattachement des mesures de dépense aux cases de la dépense publique de l'Insee (fonctions CFAP/COFOG,
 * sous-secteurs, masse salariale), sans toucher aux postes du moteur. Sert aux contrôles de vraisemblance et à la
 * répartition des programmes par fonction.
 *
 * Ordre : champ `fonction` de la mesure (rattachement à la main), sinon son modèle, sinon le poste visé par une
 * dépense ciblée. Une case composée s'écrit « GF1002+GF1003 ».
 */
const LIBELLES_SPECIAUX: Record<string, string> = {
  S13111: "État", S13112: "organismes nationaux (opérateurs et agences)", S1313: "collectivités locales", S1314: "sécurité sociale",
  D1: "rémunérations de l'ensemble des agents publics", "GF1002+GF1003": "retraites (vieillesse et survivants)",
};

/**
 * Modèles de mesure dont la case ne dépend pas des paramètres. L'aide au développement n'y figure pas : l'aide au sens
 * de l'OCDE (12,9 Md€) déborde la sous-fonction « aide économique extérieure » (5,3 Md€) ; elle garde son assiette propre.
 * Les aides aux entreprises non plus : elles mêlent subventions (dépense) et niches fiscales (recettes en moins).
 */
const PAR_MODELE: Record<string, string> = {
  retraites: "GF1002+GF1003",
  "retraite-indexation": "GF1002+GF1003",
  "secu-ondam": "GF07",
  "arrets-maladie": "GF07",
  "assurance-chomage": "GF1005",
  "aides-logement": "GF1006",
  "aides-logement-loyer": "GF1006",
  "plafond-aides": "GF10",
  "revenu-universel": "GF10",
  "capital-jeunes": "GF10",
  "fonction-publique": "D1",
  "point-indice": "D1",
  collectivites: "S1313",
  operateurs: "S13112",
  maprimerenov: "GF06",
  "soutien-enr": "GF0403",
};

/** Poste du moteur visé par une dépense ciblée → case Insee (« autres » : pas de case sans rattachement à la main). */
const PAR_POSTE: Partial<Record<PosteDepense, string>> = {
  retraites: "GF1002+GF1003",
  sante: "GF07",
  ame: "GF07",
  chomage: "GF1005",
  defense: "GF02",
  ukraine: "GF02",
  social: "GF10",
  fonctionPublique: "D1",
};

export function fonctionDe(m: MeasureInstance): string | null {
  if (m.fonction !== undefined) return m.fonction;
  if (m.template === "depense-ciblee") {
    const poste = m.params.poste;
    return typeof poste === "string" ? PAR_POSTE[poste as PosteDepense] ?? null : null;
  }
  return PAR_MODELE[m.template] ?? null;
}

/** Montant de la case en Md€ (année des comptes Insee), ou null si la case est inconnue. */
export function montantAssiette(A: AssiettesInsee, code: string): number | null {
  let total = 0;
  for (const c of code.split("+")) {
    const v = A.assiettes[c];
    if (v === undefined) return null;
    total += v;
  }
  return total;
}

export function libelleAssiette(A: AssiettesInsee, code: string): string {
  if (LIBELLES_SPECIAUX[code]) return LIBELLES_SPECIAUX[code];
  return code.split("+").map((c) => (A.libelles[c] ?? c).replace(/^[\d.]+ - /, "").toLowerCase()).join(" + ");
}

/** Grande fonction (GF01 à GF10) d'une case, ou un regroupement pour les cases transversales. */
export function grandeFonction(code: string): string {
  const c = code.split("+")[0];
  if (/^GF\d{2}/.test(c)) return c.slice(0, 4);
  return c; // S13111, S13112, S1313, D1 : transversales (plusieurs fonctions)
}

export const GRANDES_FONCTIONS = ["GF01", "GF02", "GF03", "GF04", "GF05", "GF06", "GF07", "GF08", "GF09", "GF10"] as const;
export const TRANSVERSALES = ["S13111", "S13112", "S1313", "D1"] as const;

export function libelleGrandeFonction(A: AssiettesInsee, code: string): string {
  if (LIBELLES_SPECIAUX[code]) return LIBELLES_SPECIAUX[code];
  return (A.libelles[code] ?? code).replace(/^[\d.]+ - /, "");
}

/** Mesures de dépense : modèles et postes rattachables (les recettes n'ont pas de fonction). */
export function estDepense(m: MeasureInstance): boolean {
  if (m.template === "depense-ciblee" || m.template === "aide-developpement") return true;
  return m.template in PAR_MODELE || m.fonction !== undefined;
}

/**
 * Variation de dépense annoncée par grande fonction (Md€/an, + = hausse de dépense), d'après les chiffres publiés.
 * Mesures actives, enveloppes comprises si demandé ; « nonVentile » regroupe les dépenses sans case.
 */
export function repartitionParFonction(mesures: MeasureInstance[], opts: { enveloppes?: boolean } = {}):
  { parFonction: Record<string, number>; nonVentile: number; total: number; detail: Record<string, { uid: string; label: string; montant: number }[]> } {
  const parFonction: Record<string, number> = {};
  const detail: Record<string, { uid: string; label: string; montant: number }[]> = {};
  let nonVentile = 0;
  for (const m of mesures) {
    if (!estDepense(m)) continue;
    if (!m.enabled && !(opts.enveloppes && m.enveloppe)) continue;
    const a = annonceMesure(m);
    if (!a || a.montant === 0) continue;
    const dep = -a.montant; // l'annonce est un effet sur le solde : une économie (+) est une baisse de dépense
    const code = fonctionDe(m);
    const g = code === null ? "nonVentile" : grandeFonction(code);
    if (code === null) nonVentile += dep;
    else parFonction[g] = (parFonction[g] ?? 0) + dep;
    (detail[g] ??= []).push({ uid: m.uid, label: m.label, montant: dep });
  }
  const total = nonVentile + Object.values(parFonction).reduce((s, v) => s + v, 0);
  return { parFonction, nonVentile, total, detail };
}
