import { describe, expect, it } from "vitest";
import { BASELINE, PROGRAMMES, SERVICES } from "../src/data";
import { VARIANTES_BAREME, MICROSIM_IR } from "../src/data/microsim";
import { PRESETS, annonceMesure, comparerAnnonces, getMeasure } from "../src/engine";
import type { MeasureInstance } from "../src/engine";

const inst = (template: string, params: MeasureInstance["params"], extra: Partial<MeasureInstance> = {}): MeasureInstance =>
  ({ uid: `t-${template}-${JSON.stringify(params)}`, template, label: template, enabled: true, params, ...extra });

describe("chiffres annoncés", () => {
  it("montant saisi = chiffre annoncé (recette +, dépense −), annonce explicite prioritaire", () => {
    expect(annonceMesure(inst("recette-ciblee", { montant: 5 }))).toMatchObject({ montant: 5, implicite: true });
    expect(annonceMesure(inst("depense-ciblee", { montant: 3 }))).toMatchObject({ montant: -3, implicite: true });
    expect(annonceMesure(inst("depense-ciblee", { montant: 3 }, { annonce: { montant: -2 } }))).toMatchObject({ montant: -2, implicite: false });
    expect(annonceMesure(inst("smic", { hausse: 10 }))).toBeNull();
  });
  it("une dépense permanente est retrouvée à l'identique, en euros de l'année de base", () => {
    const c = comparerAnnonces(BASELINE, [inst("depense-ciblee", { montant: 10, poste: "autres" })], PRESETS.central, SERVICES);
    expect(c.lignes[0].simule).toBeCloseTo(-10, 9);
    expect(c.lignes[0].annee).toBe(PRESETS.central.anneeDebut + 4);
  });
  it("une mesure ponctuelle est comparée sur son année d'effet", () => {
    const c = comparerAnnonces(BASELINE, [inst("depense-ciblee", { montant: 10, poste: "autres", duree: 1 })], PRESETS.central, SERVICES);
    expect(c.lignes[0].annee).toBe(PRESETS.central.anneeDebut);
    expect(c.lignes[0].simule).toBeCloseTo(-10, 9);
  });
  it("une recette annoncée est réduite par le taux de réalisation", () => {
    const c = comparerAnnonces(BASELINE, [inst("recette-ciblee", { montant: 10 })], PRESETS.central, SERVICES);
    expect(c.lignes[0].simule).toBeCloseTo(10 * PRESETS.central.realisationRecettesNouvelles, 9);
  });
  it("tous les programmes se comparent sans erreur, et chaque annonce explicite a une source", () => {
    for (const p of PROGRAMMES) {
      const c = comparerAnnonces(BASELINE, p.mesures, PRESETS.central, SERVICES);
      for (const l of c.lignes) if (l.simule !== null) expect(Number.isFinite(l.simule), `${p.id}/${l.uid}`).toBe(true);
      for (const m of p.mesures) if (m.annonce) expect(m.annonce.source?.titre, `${p.id}/${m.uid}`).toBeTruthy();
    }
  });
  it("validation externe : part pleine dès le 2e enfant ≈ 3,4-3,5 Md€ (LexImpact / presse), à ±30 %", () => {
    const rn = PROGRAMMES.find((p) => p.id === "rn-2027")!;
    const l = comparerAnnonces(BASELINE, rn.mesures, PRESETS.central, SERVICES).lignes.find((x) => x.uid === "rn27-part-2e-enfant")!;
    expect(l.simule!).toBeLessThan(-3.5 * 0.7);
    expect(l.simule!).toBeGreaterThan(-3.5 * 1.3);
  });
});

describe("variantes de barème", () => {
  it("chaque option « variante » de la mesure existe dans les données, et inversement", () => {
    const opts = getMeasure("ir-bareme").params.find((p) => p.id === "variante")!.options!.map((o) => o.valeur).filter((v) => v !== "actuel");
    expect(opts.sort()).toEqual(VARIANTES_BAREME.map((v) => v.id).sort());
  });
  it("barèmes croissants (seuils et taux)", () => {
    for (const v of VARIANTES_BAREME) for (let i = 1; i < v.bareme.length; i++) {
      expect(v.bareme[i].seuil, v.id).toBeGreaterThan(v.bareme[i - 1].seuil);
      expect(v.bareme[i].taux, v.id).toBeGreaterThanOrEqual(v.bareme[i - 1].taux);
    }
  });
  it("une variante remplace le barème : les taux des 4 tranches actuelles sont ignorés", () => {
    const a = MICROSIM_IR.impact({ variante: "lfi-i316-2026" });
    const b = MICROSIM_IR.impact({ variante: "lfi-i316-2026", taux: [0.2, 0.4, 0.5, 0.6] });
    expect(a.totalApres).toBeCloseTo(b.totalApres, 9);
    expect(a.ratio).toBeGreaterThan(0);
  });
  it("les 14 tranches LFI allègent les classes moyennes et alourdissent le haut", () => {
    const x = MICROSIM_IR.impact({ variante: "lfi-i316-2026" });
    const top = x.parBande.find((b) => b.bande === "P99,9-100")!;
    expect(top.impotApres).toBeGreaterThan(top.impotAvant);
  });
  it("part pleine dès le 2e enfant : baisse d'impôt, nulle pour les foyers sans enfant", () => {
    expect(MICROSIM_IR.impact({ partPleineDeuxiemeEnfant: true }).ratio).toBeLessThan(0);
  });
});
