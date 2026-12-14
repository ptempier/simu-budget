import { describe, expect, it } from "vitest";
import { MEASURES, defaultParams, effetNet, getMeasure } from "../src/engine";
import type { Params } from "../src/engine";
import { ctx } from "./helpers";

/** Paramètres neutres (= situation actuelle) pour les modèles dont la valeur par défaut n'est pas neutre. */
const NEUTRE: Record<string, Params> = {
  "revenu-universel": { montant: 0, substitution: 0 },
};

const net = (id: string, p: Params, k = 10) => effetNet(getMeasure(id).apply({ ...defaultParams(getMeasure(id)), ...p }, ctx(k)));

describe("chaque mesure", () => {
  for (const m of MEASURES) {
    it(`${m.id} : paramètres neutres ⇒ effet nul`, () => {
      expect(net(m.id, NEUTRE[m.id] ?? {})).toBeCloseTo(0, 9);
    });
    it(`${m.id} : paramètres cohérents (défaut dans [min, max])`, () => {
      for (const p of m.params) {
        if (typeof p.defaut === "number") {
          if (p.min !== undefined) expect(p.defaut).toBeGreaterThanOrEqual(p.min);
          if (p.max !== undefined) expect(p.defaut).toBeLessThanOrEqual(p.max);
        } else {
          expect(p.options?.some((o) => o.valeur === p.defaut)).toBe(true);
        }
      }
    });
  }
});

describe("sens et ordres de grandeur", () => {
  it("TVA +1 pt ≈ +8,9 Md€", () => expect(net("tva-taux-normal", { taux: 21 })).toBeCloseTo(8.9, 5));
  it("TVA : plus de taux ⇒ plus de recettes", () => expect(net("tva-taux-normal", { taux: 22 })).toBeGreaterThan(net("tva-taux-normal", { taux: 21 })));
  it("TVA énergie 5,5 % coûte le coût total", () => expect(net("tva-energie", { taux: 5.5 })).toBeCloseTo(-12, 5));
  it("IS : baisse ⇒ perte, atténuée par l'élasticité", () => {
    expect(net("is-taux", { taux: 20 })).toBeCloseTo(-5 * 2.8 * 0.7, 5);
  });
  it("IR : une hausse rapporte moins que le calcul mécanique", () => {
    expect(net("ir-variation", { variationPct: 10 })).toBeCloseTo(95 * 0.1 * 0.8, 5);
    expect(net("ir-variation", { variationPct: -10 })).toBeCloseTo(-9.5, 5);
  });
  it("année blanche des pensions ≈ 1,75 % de 422 Md€", () => {
    expect(net("retraite-indexation", { ecartPts: -1.75, annees: 1 })).toBeCloseTo(422 * 0.0175, 5);
  });
  it("revenu universel 500 €/mois pour 53,5 M ≈ 321 Md€ bruts", () => {
    expect(net("revenu-universel", { montant: 500, population: 53.5, substitution: 0, rampe: 1 })).toBeCloseTo(-321, 5);
  });
  it("une recette nouvelle subit le taux de réalisation, pas une baisse", () => {
    expect(net("recette-ciblee", { montant: 10 })).toBeCloseTo(8, 5);
    expect(net("recette-ciblee", { montant: -10 })).toBeCloseTo(-10, 5);
  });
  it("une économie subit le taux de réalisation, pas une dépense", () => {
    expect(net("depense-ciblee", { montant: -10 })).toBeCloseTo(8, 5);
    expect(net("depense-ciblee", { montant: 10 })).toBeCloseTo(-10, 5);
  });
  it("100 000 postes en moins ≈ 4,8 Md€ (48 k€ hors CAS Pensions)", () => expect(net("fonction-publique", { postes: -100 })).toBeCloseTo(4.8, 5));
  it("SMIC : coût public et effet chômage", () => {
    const e = getMeasure("smic").apply({ ...defaultParams(getMeasure("smic")), hausse: 10 }, ctx(5));
    expect(e.depenses?.autres).toBeCloseTo(2.3, 5);
    expect(e.chomagePts).toBeCloseTo(0.2, 5);
  });
});

describe("durée des mesures génériques", () => {
  it("une recette ponctuelle (durée 1) ne joue que la première année", () => {
    expect(net("recette-ciblee", { montant: -10, duree: 1 }, 0)).toBeCloseTo(-10, 5);
    expect(net("recette-ciblee", { montant: -10, duree: 1 }, 1)).toBe(0);
  });
  it("une dépense sur 5 ans s'arrête la 6e année", () => {
    expect(net("depense-ciblee", { montant: 40, duree: 5 }, 4)).toBeCloseTo(-40, 5);
    expect(net("depense-ciblee", { montant: 40, duree: 5 }, 5)).toBe(0);
  });
});
