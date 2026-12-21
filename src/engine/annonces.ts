import type { Baseline, FamilleNonCalcule, Hypotheses, MeasureInstance, Services, Source } from "./types";
import { montantParBeneficiaire } from "./measures/_util";
import { echelleNominale, project } from "./projection";
import { getMeasure } from "./registry";

/** Modèles dont le paramètre « montant » est par construction le chiffre annoncé (saisi tel quel). */
const MONTANT_SAISI: Record<string, 1 | -1> = { "recette-ciblee": 1, "depense-ciblee": -1 };

export interface Annonce {
  montant: number; // Md€/an, effet annoncé sur le solde (+ = améliore)
  implicite: boolean; // true : montant saisi dans la mesure, pas un chiffrage distinct
  source?: Source;
  note?: string;
  /** Année des euros du chiffre publié (absente : année de base). */
  anneeEuros?: number;
  /** Chiffre tel que publié, en euros de `anneeEuros`, quand `montant` a été converti en euros de l'année de base. */
  montantPublie?: number;
}

/**
 * Chiffre publié d'une mesure : champ `annonce` explicite, sinon le montant saisi pour les recettes/dépenses ciblées.
 * Avec `echelleDe`, un chiffre publié en euros d'une autre année est ramené en euros de l'année de base.
 */
export function annonceMesure(m: MeasureInstance, echelleDe?: (annee: number) => number): Annonce | null {
  const signe = MONTANT_SAISI[m.template];
  const v = m.params.montant;
  const brut: Annonce | null = m.annonce
    ? { ...m.annonce, implicite: false }
    : signe && typeof v === "number" && !montantParBeneficiaire(m.params) && !m.montantEstime
      ? { montant: signe * v, implicite: true, source: m.source, anneeEuros: typeof m.params.anneeEuros === "number" ? m.params.anneeEuros : undefined }
      : null;
  if (!brut || !echelleDe || !brut.anneeEuros) return brut;
  const e = echelleDe(brut.anneeEuros);
  return e === 1 ? brut : { ...brut, montant: brut.montant / e, montantPublie: brut.montant };
}

/**
 * Nature du chiffre simulé :
 * - non-calcule : aucun module ne le calcule, montant annoncé saisi tel quel (recette ou dépense ciblée), seulement modulé par les taux de réalisation ;
 * - reconstitue : seul un montant est publié, les paramètres du modèle ont été choisis pour le retrouver avant comportements ;
 * - calcule : paramètres publiés appliqués à une assiette publique ;
 * - non-simule : mesure non chiffrable par le modèle.
 */
export type TypeChiffre = "non-calcule" | "reconstitue" | "calcule" | "non-simule";

export function typeChiffre(m: MeasureInstance): TypeChiffre {
  if (m.template === "non-chiffree") return "non-simule";
  // Coût unitaire × effectif : le montant est calculé à partir de ces deux chiffres, chacun sourcé dans la mesure.
  if (MONTANT_SAISI[m.template]) return montantParBeneficiaire(m.params) ? "calcule" : "non-calcule";
  return m.parametres === "reconstitues" ? "reconstitue" : "calcule";
}

export interface LigneComparaison {
  uid: string;
  label: string;
  template: string;
  type: TypeChiffre;
  enabled: boolean;
  annonce: Annonce | null;
  simule: number | null; // Md€ de l'année de base, effet direct sur le solde ; null = non simulable
  annee: number | null; // année retenue : fin du quinquennat, ou dernière année d'effet pour une mesure temporaire
  raison: string; // pourquoi le simulé peut différer de l'annoncé
  sourceMesure?: Source; // d'où vient la mesure, même sans chiffrage annoncé
  /** Pour un montant non calculé : à calculer, montant fixé ou non calculable. */
  famille?: FamilleNonCalcule;
  /** Baisse réduite par le moteur pendant le quinquennat : le poste visé serait passé sous zéro. */
  plafonnee: boolean;
}

export interface Comparaison {
  anneeComparaison: number;
  anneeEuros: number;
  lignes: LigneComparaison[];
  totalAnnonce: number; // mesures actives ayant les deux chiffres
  totalSimule: number;
  /** Mêmes totaux, limités aux mesures dont les paramètres publiés sont appliqués à une assiette (type « calcule »). */
  totalAnnonceCalcule: number;
  totalSimuleCalcule: number;
}

function raison(m: MeasureInstance, a: Annonce | null, simule: number | null, hyp: Hypotheses): string {
  if (m.template === "non-chiffree") return "Non simulable avec le modèle actuel";
  if (m.template === "ir-bareme") return "Micro-simulation sur une population calée sur la DGFiP, réactions des contribuables comprises";
  if (m.parametres === "reconstitues") return "Paramètres déduits du montant annoncé : l'écart ne vient que des hypothèses de comportement (évitement, rendement, retour sur d'autres impôts) et de la montée en charge";
  if (a?.implicite && simule !== null) {
    if (Math.abs(simule - a.montant) < 0.05) return "Identique : montant annoncé repris tel quel";
    const r = a.montant > 0 ? (m.template === "recette-ciblee" ? hyp.realisationRecettesNouvelles : hyp.realisationEconomies) : 1;
    if (Math.abs(simule - a.montant * r) < 0.05) return `Taux de réalisation de ${Math.round(r * 100)} % appliqué aux recettes nouvelles et aux économies (hypothèses)`;
    return "Montant annoncé repris, modulé par la montée en charge, la durée ou le taux de réalisation";
  }
  return `Chiffrage par le modèle « ${getMeasure(m.template).label} »`;
}

/**
 * Compare, mesure par mesure, le chiffre publié et l'effet direct simulé sur le solde (avant rétroactions macro),
 * l'année `anneeDebut + 4` (fin du quinquennat) ou, pour une mesure temporaire, sa dernière année d'effet,
 * exprimé en euros de l'année de base du modèle (corrigé de la croissance nominale), comme les montants saisis.
 * Les effets directs étant indépendants entre mesures, toutes sont simulées, y compris celles désactivées par défaut.
 */
export function comparerAnnonces(baseline: Baseline, mesures: MeasureInstance[], hyp: Hypotheses, services: Services = {}): Comparaison {
  const annee = hyp.anneeDebut + 4;
  const p = project(baseline, { mesures: mesures.map((m) => ({ ...m, enabled: true })), hyp }, annee - baseline.annee, services);
  const quinquennat = p.annees.filter((y) => y.annee >= hyp.anneeDebut && y.annee <= annee).reverse();
  const lignes = mesures.map((m): LigneComparaison => {
    const a = annonceMesure(m, (an) => echelleNominale(baseline, hyp, an));
    const type = typeChiffre(m);
    if (m.template === "non-chiffree") return { uid: m.uid, label: m.label, template: m.template, type, enabled: m.enabled, annonce: a, simule: null, annee: null, raison: raison(m, a, null, hyp), sourceMesure: m.source, plafonnee: false };
    const y = quinquennat.find((x) => Math.abs(x.effetMesures[m.uid] ?? 0) > 1e-9) ?? quinquennat[0];
    const simule = (y.effetMesures[m.uid] ?? 0) / y.echelle;
    return { uid: m.uid, label: m.label, template: m.template, type, enabled: m.enabled, annonce: a, simule, annee: y.annee, raison: raison(m, a, simule, hyp), sourceMesure: m.source, famille: type === "non-calcule" ? m.chiffrage : undefined, plafonnee: quinquennat.some((x) => x.plafonnements.some((p) => p.uids.includes(m.uid))) };
  });
  const comptees = lignes.filter((l) => l.enabled && l.annonce && l.simule !== null);
  const calculees = comptees.filter((l) => l.type === "calcule");
  return {
    anneeComparaison: annee,
    anneeEuros: baseline.annee,
    lignes,
    totalAnnonce: comptees.reduce((s, l) => s + l.annonce!.montant, 0),
    totalSimule: comptees.reduce((s, l) => s + l.simule!, 0),
    totalAnnonceCalcule: calculees.reduce((s, l) => s + l.annonce!.montant, 0),
    totalSimuleCalcule: calculees.reduce((s, l) => s + l.simule!, 0),
  };
}
