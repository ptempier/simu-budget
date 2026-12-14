import { BASELINE } from "../src/data";
import { PRESETS, POSTES_DEPENSES, POSTES_RECETTES } from "../src/engine";
import type { MeasureInstance, Montants, PosteDepense, PosteRecette, YearContext } from "../src/engine";

export const HYP = PRESETS.central;

export function ctx(k = 0, overrides: Partial<YearContext> = {}): YearContext {
  const baseRecettes = Object.fromEntries(POSTES_RECETTES.map((p) => [p, BASELINE.recettes[p]])) as Montants<PosteRecette>;
  const baseDepenses = Object.fromEntries(POSTES_DEPENSES.map((p) => [p, BASELINE.depenses[p]])) as Montants<PosteDepense>;
  return { annee: HYP.anneeDebut + k, k, scale: 1, inflation: 0.02, hyp: HYP, baseRecettes, baseDepenses, ...overrides };
}

export function inst(template: string, params: MeasureInstance["params"] = {}, uid = template): MeasureInstance {
  return { uid, template, label: template, enabled: true, params };
}
