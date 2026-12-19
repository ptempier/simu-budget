// Correspondances utilisées par les renvois : programme ↔ candidat relevé par Polradar (élection de 2027 seulement).
import { PROGRAMMES } from "../data";
import { POLRADAR } from "../data/polradar";
import type { Programme } from "../engine";

/** Identifiant Polradar du candidat d'un programme 2027 (null sinon). */
export function candidatPolradar(p: Programme | undefined): string | null {
  if (!p || p.election !== 2027 || p.id === "reference") return null;
  return POLRADAR.candidats.find((c) => p.candidat?.startsWith(c.nom))?.id ?? null;
}

/** Programme 2027 d'un candidat relevé par Polradar (undefined s'il n'est pas simulé ici). */
export function programmeDuCandidat(idPolradar: string): Programme | undefined {
  const c = POLRADAR.candidats.find((x) => x.id === idPolradar);
  return c ? PROGRAMMES.find((p) => p.election === 2027 && p.id !== "reference" && p.candidat?.startsWith(c.nom)) : undefined;
}
