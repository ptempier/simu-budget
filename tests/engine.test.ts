import { describe, expect, it } from "vitest";
import { BASELINE } from "../src/data";
import { PRESETS, multiplicateur, project } from "../src/engine";
import { HYP, inst } from "./helpers";

const ref = project(BASELINE, { mesures: [], hyp: HYP });

describe("invariants du moteur", () => {
  it("l'année de base reproduit les comptes 2025 (déficit 5,1 %, dette 115,7 % (Eurostat))", () => {
    const y0 = ref.annees[0];
    expect(y0.annee).toBe(2025);
    expect(y0.deficitPct).toBeCloseTo(5.1, 1);
    expect(y0.dettePct).toBeCloseTo(115.7, 1);
  });

  it("horizon de 30 ans", () => expect(ref.annees).toHaveLength(31));

  it("la dette suit exactement les soldes cumulés", () => {
    for (let i = 1; i < ref.annees.length; i++) {
      const a = ref.annees[i];
      expect(a.dette).toBeCloseTo(ref.annees[i - 1].dette - a.solde + a.stockFlux, 6);
    }
  });

  it("une mesure désactivée n'a aucun effet", () => {
    const p = project(BASELINE, { mesures: [{ ...inst("tva-taux-normal", { taux: 25 }), enabled: false }], hyp: HYP });
    expect(p).toEqual(ref);
  });

  it("aucun effet avant l'année de début", () => {
    const p = project(BASELINE, { mesures: [inst("tva-taux-normal", { taux: 25 })], hyp: HYP });
    const avant = p.annees.filter((y) => y.annee < HYP.anneeDebut);
    expect(avant).toEqual(ref.annees.filter((y) => y.annee < HYP.anneeDebut));
  });

  it("l'ordre des mesures ne change pas le résultat", () => {
    const a = inst("tva-taux-normal", { taux: 22 }, "a");
    const b = inst("retraites", { age: 62 }, "b");
    const p1 = project(BASELINE, { mesures: [a, b], hyp: HYP });
    const p2 = project(BASELINE, { mesures: [b, a], hyp: HYP });
    expect(p1.annees.map((y) => y.dette)).toEqual(p2.annees.map((y) => y.dette).map((d) => expect.closeTo(d, 9)));
  });

  it("une hausse d'impôt réduit la dette, une dépense l'augmente", () => {
    const fin = (m: ReturnType<typeof inst>) => project(BASELINE, { mesures: [m], hyp: HYP }).annees[10].dettePct;
    const r = ref.annees[10].dettePct;
    expect(fin(inst("tva-taux-normal", { taux: 22 }))).toBeLessThan(r);
    expect(fin(inst("depense-ciblee", { montant: 20 }))).toBeGreaterThan(r);
  });

  it("sans rétroactions macro, PIB = PIB tendanciel", () => {
    const p = project(BASELINE, { mesures: [inst("depense-ciblee", { montant: 50 })], hyp: { ...HYP, macroActif: false } });
    for (const y of p.annees) expect(y.pib).toBe(y.pibTendanciel);
  });

  it("une relance augmente le PIB et réduit le chômage à court terme", () => {
    const p = project(BASELINE, { mesures: [inst("depense-ciblee", { montant: 50 })], hyp: HYP });
    const y = p.annees.find((a) => a.annee === HYP.anneeDebut)!;
    expect(y.ecartPib).toBeGreaterThan(0);
    expect(y.chomage).toBeLessThan(BASELINE.chomage);
  });

  it("hypothèses prudentes ⇒ dette plus élevée qu'optimistes", () => {
    const d = (h: typeof HYP) => project(BASELINE, { mesures: [], hyp: h }).annees[30].dettePct;
    expect(d(PRESETS.prudent)).toBeGreaterThan(d(PRESETS.central));
    expect(d(PRESETS.central)).toBeGreaterThan(d(PRESETS.optimiste));
  });

  it("la projection est déterministe", () => {
    expect(project(BASELINE, { mesures: [], hyp: HYP })).toEqual(ref);
  });
});

describe("multiplicateurs OFCE par instrument", () => {
  it("retrouve les tableaux A1-A3 de l'annexe (Revue de l'OFCE n° 155)", () => {
    expect(multiplicateur("demande", 0, 0)).toBeCloseTo(0.6, 9);
    expect(multiplicateur("demande", 0, 8)).toBeCloseTo(0, 9);
    expect(multiplicateur("demande", -2, 0)).toBeCloseTo(1.1, 9);
    expect(multiplicateur("offre", -3, 2)).toBeCloseTo(0.7, 9);
    expect(multiplicateur("investissement", -4, 2)).toBeCloseTo(1.7, 9);
    expect(multiplicateur("demande", -0.125, 0)).toBeCloseTo(0.65, 9); // interpolation
    expect(multiplicateur("demande", 0, 20)).toBe(multiplicateur("demande", 0, 8));
  });
  it("à montant égal, l'investissement public pèse plus sur le PIB que la demande, et l'offre moins la 1re année", () => {
    const ecart = (instrument: string) => {
      const p = project(BASELINE, { mesures: [inst("depense-ciblee", { montant: 20, instrument })], hyp: { ...HYP, ecartProduction: -1 } });
      return p.annees.find((y) => y.annee === HYP.anneeDebut)!.ecartPib;
    };
    expect(ecart("investissement")).toBeGreaterThan(ecart("demande"));
    expect(ecart("demande")).toBeGreaterThan(ecart("offre"));
  });
  it("une coupe de demande permanente pèse moins au fil des ans, l'écart de production de la référence se refermant", () => {
    const p = project(BASELINE, { mesures: [inst("depense-ciblee", { montant: -30 })], hyp: { ...HYP, ecartProduction: 0 } });
    const e = (a: number) => p.annees.find((y) => y.annee === a)!.ecartPib;
    expect(e(HYP.anneeDebut)).toBeLessThan(0);
    // Impulsion de 2027 : légère sous-activité de référence (≈ −0,4 %), donc un petit effet durable, sans plus.
    expect(Math.abs(e(HYP.anneeDebut + 9))).toBeLessThan(0.2 * Math.abs(e(HYP.anneeDebut)));
  });
  it("le multiplicateur d'une impulsion suit l'écart de production de l'année où elle a lieu", () => {
    const pic = (anneeDebut: number) => {
      const h = { ...HYP, anneeDebut, ecartProduction: 0 };
      const p = project(BASELINE, { mesures: [inst("depense-ciblee", { montant: -30 })], hyp: h });
      return Math.abs(p.annees.find((y) => y.annee === anneeDebut)!.ecartPib);
    };
    expect(pic(2027)).toBeGreaterThan(pic(2030)); // 2030 : écart refermé, multiplicateur de demande le plus faible
  });
});
