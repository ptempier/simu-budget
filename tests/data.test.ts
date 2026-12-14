import { describe, expect, it } from "vitest";
import { BASELINE, CATALOGUE, PROGRAMMES, RAW_PROGRAMMES } from "../src/data";
import { programmeSchema } from "../src/data/schema";
import { getMeasure } from "../src/engine";
import type { MeasureInstance } from "../src/engine";

function verifierInstance(m: MeasureInstance) {
  const def = getMeasure(m.template); // lève une erreur si le modèle est inconnu
  for (const [id, v] of Object.entries(m.params)) {
    const p = def.params.find((x) => x.id === id);
    expect(p, `${m.uid} : paramètre inconnu « ${id} »`).toBeDefined();
    if (typeof v === "number") {
      if (p!.min !== undefined) expect(v, `${m.uid}.${id} < min`).toBeGreaterThanOrEqual(p!.min);
      if (p!.max !== undefined) expect(v, `${m.uid}.${id} > max`).toBeLessThanOrEqual(p!.max);
    } else {
      expect(p!.options?.map((o) => o.valeur), `${m.uid}.${id}`).toContain(v);
    }
  }
}

describe("données", () => {
  it("chaque programme respecte le schéma", () => {
    for (const p of RAW_PROGRAMMES) expect(programmeSchema.safeParse(p).success).toBe(true);
  });

  it("identifiants de programmes et de mesures uniques", () => {
    const ids = PROGRAMMES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const uids = [...PROGRAMMES.flatMap((p) => p.mesures), ...CATALOGUE].map((m) => m.uid);
    expect(new Set(uids).size).toBe(uids.length);
  });

  it("chaque mesure référence un modèle existant avec des paramètres valides", () => {
    for (const m of [...PROGRAMMES.flatMap((p) => p.mesures), ...CATALOGUE]) verifierInstance(m);
  });

  it("chaque programme non officiel cite au moins une source", () => {
    for (const p of PROGRAMMES.filter((p) => p.id !== "reference")) expect(p.sources.length, p.id).toBeGreaterThan(0);
  });

  it("la référence est cohérente : recettes − dépenses − intérêts = −151,6 Md€ (Eurostat, ±0,5)", () => {
    const r = Object.values(BASELINE.recettes).reduce((a, b) => a + b, 0);
    const d = Object.values(BASELINE.depenses).reduce((a, b) => a + b, 0);
    expect(r - d - BASELINE.interets).toBeCloseTo(-151.6, 0);
  });
  it("chaque mesure de programme cite une source, et les sources manquantes sont signalées « à vérifier »", () => {
    let aVerifier = 0;
    for (const p of PROGRAMMES) for (const m of p.mesures) {
      expect(m.source?.titre, `${p.id}/${m.uid}`).toBeTruthy();
      if (/à vérifier/.test(m.source!.titre)) aVerifier++;
      else if (!/non retrouvée/.test(m.source!.titre)) expect(m.source!.url, `${p.id}/${m.uid} : source sans lien`).toMatch(/^https?:\/\//);
    }
    expect(aVerifier).toBeLessThanOrEqual(15); // à faire baisser au fil des vérifications
  });
});
