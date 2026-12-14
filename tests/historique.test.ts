import { describe, expect, it } from "vitest";
import { BASELINE, HISTORIQUE, PROGRAMMES, SERVICES } from "../src/data";
import { PRESETS, bouleDeNeige, project, rejouerHistorique, soldePrimairePct, stockFluxPct } from "../src/engine";

const H = HISTORIQUE.annees;
const obs = (annee: number) => H.find((a) => a.annee === annee)!;
const rejeu = (debut: number) => rejouerHistorique(HISTORIQUE, debut, 2025, PRESETS.central, BASELINE);

describe("historique observé (Eurostat) : cohérence des chiffres entre eux", () => {
  it("couvre 1999-2025 sans trou", () => {
    expect(H[0].annee).toBe(1999);
    expect(H[H.length - 1].annee).toBe(2025);
    H.forEach((a, i) => expect(a.annee).toBe(1999 + i));
  });
  it("les % du PIB publiés retombent sur les Md€ publiés", () => {
    for (const a of H) {
      expect(Math.abs((a.dette / a.pib) * 100 - a.dettePct), `dette ${a.annee}`).toBeLessThan(0.1);
      expect(Math.abs((-a.solde / a.pib) * 100 - a.deficitPct), `déficit ${a.annee}`).toBeLessThan(0.1);
      expect(Math.abs((a.interets / a.pib) * 100 - a.interetsPct), `intérêts ${a.annee}`).toBeLessThan(0.1);
    }
  });
  it("solde = recettes − dépenses, et déficit = intérêts − solde primaire", () => {
    for (const a of H) {
      expect(Math.abs(a.recettes - a.depenses - a.solde), `${a.annee}`).toBeLessThan(0.5);
      expect(Math.abs(a.interetsPct - soldePrimairePct(a) - a.deficitPct), `${a.annee}`).toBeLessThan(0.1);
    }
  });
  it("PIB en valeur = PIB de l'an passé × croissance en volume × déflateur (à 0,3 % près)", () => {
    for (let i = 1; i < H.length; i++) {
      const attendu = H[i - 1].pib * (1 + H[i].croissanceReelle / 100) * (1 + H[i].deflateur / 100);
      expect(Math.abs(attendu / H[i].pib - 1), `${H[i].annee}`).toBeLessThan(0.003);
    }
  });
  it("la dette varie du déficit, à l'ajustement stock-flux près (< 2 % du PIB, < 5 % les années de trésorerie exceptionnelle)", () => {
    // 2006 : baisse de la trésorerie de l'État ; 2008-2010 : soutien aux banques et trésorerie de crise ; 2020 : trésorerie Covid.
    const exceptions = [2006, 2008, 2009, 2010, 2020];
    for (let i = 1; i < H.length; i++) {
      expect(Math.abs(stockFluxPct(HISTORIQUE, H[i].annee)), `${H[i].annee}`).toBeLessThan(exceptions.includes(H[i].annee) ? 5 : 2);
    }
  });
});

describe("le moteur rejoue l'historique (croissance, déflateur, taux à 10 ans, solde primaire observés ; intérêts calculés)", () => {
  it("identités comptables du moteur à chaque année rejouée", () => {
    const p = rejeu(2000);
    for (let i = 1; i < p.annees.length; i++) {
      const y = p.annees[i];
      const prev = p.annees[i - 1];
      expect(y.solde).toBeCloseTo(y.recettes - y.depensesPrimaires - y.interets, 6);
      expect(y.dette).toBeCloseTo(prev.dette - y.solde + y.stockFlux, 6);
      expect(y.deficitPct).toBeCloseTo(((y.interets - (y.recettes - y.depensesPrimaires)) / y.pib) * 100, 6);
    }
  });
  it("PIB et solde primaire retrouvent les valeurs observées", () => {
    for (const debut of [2000, 2010, 2015, 2020]) {
      for (const y of rejeu(debut).annees) {
        const o = obs(y.annee);
        expect(Math.abs(y.pib / o.pib - 1), `PIB ${y.annee} depuis ${debut}`).toBeLessThan(0.005);
        const primaire = ((y.recettes - y.depensesPrimaires) / y.pib) * 100;
        expect(Math.abs(primaire - soldePrimairePct(o)), `solde primaire ${y.annee} depuis ${debut}`).toBeLessThan(0.05);
      }
    }
  });
  it("charge d'intérêts : à 0,45 point de PIB près depuis 2015, sauf 2021-2023 (OAT indexées, non modélisées)", () => {
    for (const debut of [2015, 2020]) {
      for (const y of rejeu(debut).annees) {
        const ecart = Math.abs((y.interets / y.pib) * 100 - obs(y.annee).interetsPct);
        expect(ecart, `${y.annee} depuis ${debut}`).toBeLessThan([2021, 2022, 2023].includes(y.annee) ? 0.8 : 0.45);
      }
    }
  });
  it("dette : à 2,5 points de PIB près en dix ans depuis 2015, à 5,5 points depuis 2000", () => {
    for (const y of rejeu(2015).annees) expect(Math.abs(y.dettePct - obs(y.annee).dettePct), `${y.annee}`).toBeLessThan(2.5);
    for (const y of rejeu(2000).annees) expect(Math.abs(y.dettePct - obs(y.annee).dettePct), `${y.annee}`).toBeLessThan(5.5);
  });
  it("l'année de départ du simulateur (2025) concorde avec l'historique", () => {
    const o = obs(BASELINE.annee);
    expect(Math.abs(BASELINE.pib / o.pib - 1)).toBeLessThan(0.005);
    expect(Math.abs(BASELINE.dette / o.dette - 1)).toBeLessThan(0.005);
    expect(Math.abs(BASELINE.interets - o.interets)).toBeLessThan(1.5);
    expect(BASELINE.chomage).toBeCloseTo(o.chomage!, 1);
  });
});

describe("les chiffres affichés se recoupent entre eux (projection avec programme)", () => {
  it("déficit = intérêts − solde primaire ; dette = dette précédente + déficit ; solde stabilisant = dette × (taux − croissance) / (1 + croissance)", () => {
    const prog = PROGRAMMES.find((p) => p.id === "lfi-2027")!;
    const p = project(BASELINE, { mesures: prog.mesures, hyp: PRESETS.central }, 30, SERVICES);
    for (let k = 1; k < p.annees.length; k++) {
      const y = p.annees[k];
      const prev = p.annees[k - 1];
      const bn = bouleDeNeige(p, y.annee)!;
      const interetsPct = (y.interets / y.pib) * 100;
      expect(y.deficitPct, `${y.annee}`).toBeCloseTo(interetsPct - bn.soldePrimaire, 9);
      expect(y.dettePct, `${y.annee}`).toBeCloseTo(((prev.dette + (y.deficitPct / 100) * y.pib + y.stockFlux) / y.pib) * 100, 9);
      // Variation de la dette en points de PIB = déficit primaire + effet boule de neige (+ stock-flux).
      const g = y.pib / prev.pib - 1;
      const variation = y.dettePct - prev.dettePct;
      const attendu = -bn.soldePrimaire + (prev.dettePct * (y.tauxApparent - g)) / (1 + g) + (y.stockFlux / y.pib) * 100;
      expect(variation, `${y.annee}`).toBeCloseTo(attendu, 9);
    }
  });
});
