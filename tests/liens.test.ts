import { describe, expect, it } from "vitest";
import { PROGRAMMES } from "../src/data";
import { POLRADAR } from "../src/data/polradar";
import { candidatPolradar, programmeDuCandidat } from "../src/ui/liens";

describe("renvois programme ↔ candidat Polradar", () => {
  it("aller-retour : le candidat d'un programme 2027 renvoie à ce programme", () => {
    const avec = PROGRAMMES.filter((p) => candidatPolradar(p) !== null);
    expect(avec.length).toBeGreaterThan(0);
    for (const p of avec) expect(programmeDuCandidat(candidatPolradar(p)!)?.election).toBe(2027);
  });
  it("ni la référence ni les programmes 2022 n'ont de chiffrages Polradar", () => {
    for (const p of PROGRAMMES.filter((x) => x.election !== 2027 || x.id === "reference")) expect(candidatPolradar(p)).toBeNull();
    expect(candidatPolradar(undefined)).toBeNull();
  });
  it("candidat inconnu : pas de programme", () => {
    expect(programmeDuCandidat("inconnu")).toBeUndefined();
    for (const c of POLRADAR.candidats) {
      const p = programmeDuCandidat(c.id);
      if (p) expect(p.candidat?.startsWith(c.nom)).toBe(true);
    }
  });
});
