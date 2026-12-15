import type { Baseline, MeasureInstance, PosteDepense, PosteRecette, Source } from "./types";
import { annonceMesure } from "./annonces";
import { PRESETS } from "./hypotheses";
import { echelleNominale } from "./projection";
import { LABELS_DEPENSES, LABELS_RECETTES } from "./measures/_util";
import { fonctionDe, libelleAssiette, montantAssiette } from "./fonctions";
import { AIDES_ENTREPRISES, ARRETS_MALADIE, ASSURANCE_CHOMAGE, COLLECTIVITES, OPERATEURS, ANAH } from "./measures/_assiettes";

/**
 * Garde-fous de vraisemblance : une économie annoncée est rapportée à l'assiette qu'elle touche.
 * Les seuils sont des repères de lecture, pas des limites : au-delà de 15 % d'une assiette, l'économie demande
 * une réforme profonde ; au-delà de 35 %, elle supposerait de supprimer une large part du dispositif ; au-delà de 100 %,
 * elle dépasse l'assiette entière : impossible sur cette assiette.
 */
export type Niveau = "ok" | "a-verifier" | "peu-plausible" | "impossible";
export const SEUILS = { aVerifier: 0.15, peuPlausible: 0.35, impossible: 1 } as const;

interface AssietteRef { id: string; label: string; montant: number; motif: RegExp; exclure?: RegExp; source?: Source }

export const ASSIETTES_REFERENCE: AssietteRef[] = [
  { id: "absences-fp", label: "absences des agents publics", montant: ARRETS_MALADIE.absencesAgentsPublics, motif: /absent/i, source: ARRETS_MALADIE.sources[1] },
  { id: "ij", label: "indemnités journalières maladie", montant: ARRETS_MALADIE.ijMaladie, motif: /arr[êe]ts? (de travail|maladie)|indemnit[ée]s journali|carence/i, source: ARRETS_MALADIE.sources[0] },
  { id: "anah", label: "dotation de l'État à l'Anah (MaPrimeRénov')", montant: ANAH.dotation, motif: /MaPrimeR[ée]nov/i, source: ANAH.sources[0] },
  { id: "operateurs", label: "personnel et fonctionnement des opérateurs de l'État", montant: OPERATEURS.moyens, motif: /op[ée]rateurs?|agences/i, exclure: /collectivit/i, source: OPERATEURS.sources[0] },
  {
    id: "ruptures", label: "allocations après rupture conventionnelle", montant: ASSURANCE_CHOMAGE.partRuptures * ASSURANCE_CHOMAGE.allocations,
    motif: /rupture/i, source: ASSURANCE_CHOMAGE.sources[1],
  },
  { id: "chomage", label: "allocations chômage", montant: ASSURANCE_CHOMAGE.allocations, motif: /ch[ôo]mage/i, source: ASSURANCE_CHOMAGE.sources[0] },
  { id: "collectivites", label: "dépenses de fonctionnement des collectivités", montant: COLLECTIVITES.fonctionnement, motif: /collectivit|DGF|EPCI|territoriale/i, exclure: /[ÉE]tat[- ](et (les )?)?collectivit/i, source: COLLECTIVITES.sources[0] },
  {
    id: "aides", label: "aides aux entreprises (hors allègements et Bpifrance)",
    montant: AIDES_ENTREPRISES.subventions + AIDES_ENTREPRISES.depensesFiscales + AIDES_ENTREPRISES.depensesFiscalesDeclassees,
    motif: /aides? (publiques )?(aux|des) entreprises|aides publiques/i, source: AIDES_ENTREPRISES.sources[0],
  },
];

const POSTES_TROP_LARGES = new Set(["autres", "autresRecettes", "autresImpots"]);

export interface Vraisemblance { assiette: string; label: string; montantAssiette: number; part: number; niveau: Niveau; source?: Source }
export interface VraisemblanceAgregee extends Vraisemblance { annonce: number; uids: string[] }

const niveau = (part: number): Niveau =>
  part > SEUILS.impossible ? "impossible" : part > SEUILS.peuPlausible ? "peu-plausible" : part > SEUILS.aVerifier ? "a-verifier" : "ok";

/**
 * Assiette pertinente d'une mesure : d'abord une assiette précise reconnue à son intitulé, sinon la case de la dépense
 * publique (Insee) que touche une mesure de dépense, sinon le poste de recette qu'elle vise.
 */
export function assietteDe(m: MeasureInstance, baseline: Baseline): Omit<Vraisemblance, "part" | "niveau"> | null {
  // Une économie « non ventilée » n'a pas d'assiette identifiable : les mots de son intitulé (« agences », « collectivités »…) ne sont que des pistes.
  if (/non[- ]ventil/i.test(m.label)) return null;
  const ref = ASSIETTES_REFERENCE.find((a) => a.motif.test(m.label) && !a.exclure?.test(m.label));
  if (ref) return { assiette: ref.id, label: ref.label, montantAssiette: ref.montant, source: ref.source };
  const A = baseline.assiettesInsee;
  const code = A ? fonctionDe(m) : null;
  const montant = A && code ? montantAssiette(A, code) : null;
  if (A && code && montant && montant > 0) {
    return { assiette: `insee:${code}`, label: `${libelleAssiette(A, code)} (dépense publique ${A.annee})`, montantAssiette: montant, source: A.source };
  }
  const poste = m.params.poste;
  if (typeof poste !== "string" || POSTES_TROP_LARGES.has(poste)) return null;
  if (m.template === "depense-ciblee" && poste in baseline.depenses) {
    const v = baseline.depenses[poste as PosteDepense];
    return v > 0 ? { assiette: `poste:${poste}`, label: LABELS_DEPENSES[poste as PosteDepense], montantAssiette: v } : null;
  }
  if (m.template === "recette-ciblee" && poste in baseline.recettes) {
    return { assiette: `poste:${poste}`, label: LABELS_RECETTES[poste as PosteRecette], montantAssiette: baseline.recettes[poste as PosteRecette] };
  }
  return null;
}

/**
 * Contrôle des économies annoncées (effet positif sur le solde) : mesure par mesure, puis en cumulant
 * les mesures actives d'un programme qui touchent la même assiette, et séparément ses enveloppes.
 */
export function controlerVraisemblance(baseline: Baseline, mesures: MeasureInstance[]): { parMesure: Record<string, Vraisemblance>; parAssiette: VraisemblanceAgregee[] } {
  const parMesure: Record<string, Vraisemblance> = {};
  const cumul = new Map<string, VraisemblanceAgregee>();
  for (const m of mesures) {
    const a = annonceMesure(m, (an) => echelleNominale(baseline, PRESETS.central, an)); // assiettes en euros de l'année de base
    if (!a || a.montant <= 0) continue;
    const ass = assietteDe(m, baseline);
    if (!ass) continue;
    const part = a.montant / ass.montantAssiette;
    parMesure[m.uid] = { ...ass, part, niveau: niveau(part) };
    if (!m.enabled && !m.enveloppe) continue;
    // Les enveloppes (objectifs globaux, désactivés par défaut) recouvrent souvent les mesures détaillées :
    // elles sont cumulées à part pour ne pas compter deux fois la même économie.
    const env = !m.enabled && m.enveloppe;
    const cle = env ? `${ass.assiette}|enveloppes` : ass.assiette;
    const c = cumul.get(cle) ?? { ...ass, assiette: cle, label: env ? `${ass.label} — enveloppes` : ass.label, part: 0, niveau: "ok" as Niveau, annonce: 0, uids: [] };
    c.annonce += a.montant;
    c.uids.push(m.uid);
    c.part = c.annonce / c.montantAssiette;
    c.niveau = niveau(c.part);
    cumul.set(cle, c);
  }
  return { parMesure, parAssiette: [...cumul.values()].sort((x, y) => y.part - x.part) };
}
