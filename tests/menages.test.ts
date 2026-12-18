import { describe, expect, it } from "vitest";
import { BASELINE, MENAGES_INSEE, SERVICES } from "../src/data";
import { effetMenages as effetMenages4, indicateursMenages as indicateurs, project, type Effects, type Params } from "../src/engine";
import { HYP, inst } from "./helpers";

const MENAGES = BASELINE.menages;
const effetMenages = (t: string, p: Params, e: Effects) => effetMenages4(t, p, e, MENAGES);
const indicateursMenages = (p: Parameters<typeof indicateurs>[0]) => indicateurs(p, MENAGES);

const proj = (mesures: ReturnType<typeof inst>[], macroActif = false) =>
  project(BASELINE, { mesures, hyp: { ...HYP, macroActif } }, 10, SERVICES);

describe("ménages : qui paie, qui reçoit", () => {
  it("impôt sur le revenu et CSG pèsent sur le revenu ; IS et impôts de production non ; prestations l'augmentent", () => {
    expect(effetMenages("ir-variation", {}, { recettes: { ir: 2 } }).revenu).toBeCloseTo(-2, 9);
    expect(effetMenages("csg-taux", {}, { recettes: { csg: 3, ir: -0.3 } }).revenu).toBeCloseTo(-2.7, 9);
    expect(effetMenages("is-taux", {}, { recettes: { is: 5 } })).toEqual({ revenu: 0, taxesConso: 0, nonAttribue: 0 });
    expect(effetMenages("impots-production", {}, { recettes: { autresImpots: 5 } }).revenu).toBe(0);
    expect(effetMenages("depense-ciblee", {}, { depenses: { social: 4, defense: 9 } }).revenu).toBeCloseTo(4, 9);
  });
  it("cotisations : part salariés et non-salariés par défaut, rien pour les allègements patronaux, tout pour un prélèvement sur salaires", () => {
    expect(MENAGES.partCotisationsMenages).toBeCloseTo(0.39, 2);
    expect(effetMenages("recette-ciblee", {}, { recettes: { cotisations: 10 } }).revenu).toBeCloseTo(-10 * MENAGES.partCotisationsMenages, 9);
    expect(effetMenages("allegements-generaux", {}, { recettes: { cotisations: 10 } }).revenu).toBe(0);
    expect(effetMenages("cotisation-salaires", {}, { recettes: { cotisations: -15 } }).revenu).toBeCloseTo(15, 9);
  });
  it("TVA : 60 % dans les prix ; carburants : part des ménages ; autres impôts saisis : non attribués", () => {
    expect(effetMenages("tva-taux-normal", {}, { recettes: { tva: 10 } }).taxesConso).toBeCloseTo(6, 9);
    expect(effetMenages("ticpe-carburants", { partMenages: 50 }, { recettes: { autresImpots: 4, tva: 0.4 } }).taxesConso).toBeCloseTo(2.4, 9);
    expect(effetMenages("recette-ciblee", {}, { recettes: { autresImpots: 3 } }).nonAttribue).toBeCloseTo(3, 9);
  });
  it("transferts en capital hors revenu disponible : succession, contribution exceptionnelle ; l'impôt annuel sur la fortune y entre", () => {
    expect(effetMenages("droits-succession", {}, { recettes: { autresImpots: 5 } }).revenu).toBe(0);
    expect(effetMenages("impot-patrimoine", { duree: 1 }, { recettes: { autresImpots: 30 } }).revenu).toBe(0);
    expect(effetMenages("impot-patrimoine", { duree: 0 }, { recettes: { autresImpots: 10 } }).revenu).toBeCloseTo(-10, 9);
  });
});

describe("ménages : indicateurs", () => {
  it("référence : indice 100 l'année de base, revenu à part constante du PIB, prix au rythme de l'inflation", () => {
    const m = indicateursMenages(proj([]));
    expect(m[0].pouvoirAchatUc).toBeCloseTo(100, 9);
    expect(m[0].inflation).toBeNull();
    for (const x of m) expect(x.rdbPct).toBeCloseTo((MENAGES.rdb / BASELINE.pib) * 100, 6);
  });
  it("données Insee : la base du modèle est la dernière année publiée, paramètres tirés des comptes", () => {
    const a = MENAGES_INSEE.annees.at(-1)!;
    expect(a.annee).toBe(BASELINE.annee);
    expect(MENAGES.rdb).toBe(a.rdb);
    expect(MENAGES.tauxEpargne).toBe(a.tauxEpargne);
    expect(MENAGES.partCotisationsMenages).toBeCloseTo((a.cotisationsSalaries + a.cotisationsNonSalaries) / BASELINE.recettes.cotisations, 12);
    const dix = MENAGES_INSEE.annees.slice(-10);
    expect(MENAGES.croissanceUc).toBeCloseTo(dix.reduce((t, x) => t + x.uc, 0) / 10, 12);
  });
  it("une hausse de TVA relève les prix l'année où elle s'applique et fait baisser le pouvoir d'achat", () => {
    const ref = indicateursMenages(proj([]));
    const tva = indicateursMenages(proj([inst("tva-taux-normal", { taux: 22 })]));
    const k = HYP.anneeDebut - BASELINE.annee;
    expect(tva[k].inflation! - ref[k].inflation!).toBeGreaterThan(0.5);
    expect(tva[k + 1].inflation!).toBeCloseTo(ref[k + 1].inflation!, 1);
    expect(tva[k + 2].pouvoirAchatUc).toBeLessThan(ref[k + 2].pouvoirAchatUc);
    // Effet de niveau durable : l'écart de prix reste positif les années suivantes ; nul dans la référence.
    expect(tva[k].ecartPrix).toBeGreaterThan(0.5);
    expect(tva[k + 5].ecartPrix).toBeCloseTo(tva[k].ecartPrix, 1);
    for (const x of ref) expect(x.ecartPrix).toBeCloseTo(0, 9);
  });
  it("une baisse d'impôt sur le revenu augmente le revenu disponible du même montant (sans rétroactions)", () => {
    const p = proj([inst("ir-variation", { variationPct: -10 })]);
    const y = p.annees[6];
    const m = indicateursMenages(p)[6];
    expect(m.rdb - MENAGES.rdb * (y.pibTendanciel / BASELINE.pib)).toBeCloseTo(y.menages.revenuDirect, 6);
    expect(y.menages.revenuDirect).toBeGreaterThan(0);
  });
});
