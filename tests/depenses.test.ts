import { describe, expect, it } from "vitest";
import apu from "../src/data/depenses/apu-cofog.json";
import ops from "../src/data/depenses/operateurs-2026.json";
import baseline from "../src/data/baseline-2025.json";

/** Données de l'onglet « Dépenses publiques » : la grille doit s'additionner et rejoindre le moteur. */
type Noeud = { consolide: number; non_consolide: number; natures: Record<string, number> };
const arbre = apu.arbre as unknown as Record<string, Record<string, Record<string, Noeud>>>;
const SECTEURS = ["S13111", "S13112", "S1313", "S1314"];
const FONCTIONS = Array.from({ length: 10 }, (_, i) => `GF${String(i + 1).padStart(2, "0")}`);

describe("dépenses publiques (Insee)", () => {
  it.each(Object.keys(arbre))("%s : les cases de la grille s'additionnent", (annee) => {
    const t = arbre[annee];
    for (const f of [...FONCTIONS, "TOTAL"]) {
      const somme = SECTEURS.reduce((s, x) => s + (t[x][f]?.consolide ?? 0), 0);
      expect(somme).toBeCloseTo(t.S13[f].consolide, 1);
    }
    expect(FONCTIONS.reduce((s, f) => s + t.S13[f].consolide, 0)).toBeCloseTo(t.S13.TOTAL.consolide, 1);
  });

  it("2025 : même total que la référence du moteur", () => {
    const d = baseline.depenses as Record<string, number>;
    const moteur = Object.values(d).reduce((a, b) => a + b, 0) + baseline.interets;
    expect(arbre["2025"].S13.TOTAL.consolide).toBeCloseTo(moteur, 1);
  });

  it("opérateurs : chaque ligne classée ODAC a une fonction, rémunérations proches de l'Insee", () => {
    const sans = ops.operateurs.filter((o) => o.part_odac > 0 && !o.fonction).map((o) => o.nom);
    expect(sans).toEqual([]);
    const r = ops.recoupement;
    expect(Math.abs(r.operateurs_odac_2026.personnel - r.insee_odac_2025.remunerations_D1)).toBeLessThan(1);
  });
});
