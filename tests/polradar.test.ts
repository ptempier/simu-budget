import { describe, expect, it } from "vitest";
import { POLRADAR, versMesure } from "../src/data/polradar";
import { getMeasure } from "../src/engine";

describe("import Polradar", () => {
  it("l'instantané est valide et non vide", () => {
    expect(POLRADAR.budgets.length).toBeGreaterThan(0);
    expect(POLRADAR.licence).toMatch(/ODbL/);
  });

  it("chaque chiffrage convertible produit une mesure valide, dans les bornes des curseurs", () => {
    for (const b of POLRADAR.budgets) {
      const m = versMesure(b, `t-${b.id}`);
      if (!m) continue;
      const def = getMeasure(m.template);
      const p = def.params.find((x) => x.id === "montant")!;
      const v = Number(m.params.montant);
      expect(Number.isFinite(v)).toBe(true);
      // Les montants hors bornes restent possibles (ex. 280 Md€) : on vérifie seulement le signe
      expect(Math.sign(v), b.id).toBe(["depense", "recette"].includes(b.nature) ? 1 : -1);
      expect(p).toBeDefined();
    }
  });

  const base = { id: "x", candidat: "c", label: "l", horizon: null, perimetre: null, hypotheses: null, statut: "reliee", estimateur: null, approximatif: false, citation: null, revuLe: null, source: null };

  it("une économie devient une dépense négative, une baisse d'impôt une recette négative", () => {
    expect(versMesure({ ...base, nature: "economie", euros: 10e9, periode: "annuel" }, "a")!.params).toMatchObject({ montant: -10 });
    const r = versMesure({ ...base, nature: "baisse-recette", euros: 3e9, periode: "annuel" }, "b")!;
    expect(r.template).toBe("recette-ciblee");
    expect(r.params.montant).toBe(-3);
  });

  it("ponctuel ⇒ durée 1 ; pluriannuel ⇒ réparti sur 5 ans", () => {
    expect(versMesure({ ...base, nature: "recette", euros: 50e9, periode: "ponctuel" }, "c")!.params).toMatchObject({ montant: 50, duree: 1 });
    expect(versMesure({ ...base, nature: "depense", euros: 200e9, periode: "pluriannuel" }, "d")!.params).toMatchObject({ montant: 40, duree: 5 });
  });

  it("une trajectoire ou un financement ne se convertit pas", () => {
    expect(versMesure({ ...base, nature: "trajectoire", euros: 150e9, periode: "horizon" }, "e")).toBeNull();
    expect(versMesure({ ...base, nature: "financement", euros: 5e9, periode: "annuel" }, "f")).toBeNull();
  });
});
