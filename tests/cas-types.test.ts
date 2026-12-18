import { describe, expect, it } from "vitest";
import { BASELINE, CAS_TYPES, CONSO_QUINTILES, MENAGES_INSEE, NB_MENAGES, PROGRAMMES, SERVICES } from "../src/data";
import { effetSurCas, evaluerCasTypes, facteurInflation, quintileDe, impotCas, partsFiscales, project, resolveParams, unitesConsommation, type CasType } from "../src/engine";
import { HYP, inst } from "./helpers";

const cas = (id: string): CasType => CAS_TYPES.cas.find((c) => c.id === id)!;
const FACTEUR = facteurInflation(MENAGES_INSEE.annees, CONSO_QUINTILES.annee, CAS_TYPES.annee);

function evaluer(mesures: ReturnType<typeof inst>[]) {
  const proj = project(BASELINE, { mesures, hyp: { ...HYP, macroActif: false } }, 10, SERVICES);
  const annee = proj.annees.find((y) => y.annee === HYP.anneeDebut + 4)!;
  return evaluerCasTypes({
    donnees: CAS_TYPES, quintiles: CONSO_QUINTILES, facteurPrixQuintiles: FACTEUR, anneeDebut: HYP.anneeDebut, annee,
    mesures: mesures.map((m) => ({ ...m, params: resolveParams(m) })), nbMenages: NB_MENAGES, menages: BASELINE.menages, ir: SERVICES.ir,
  });
}

describe("cas types : nombre de ménages", () => {
  it("total Insee du recensement, lu dans les marges du précalcul", () => {
    expect(NB_MENAGES).toBeGreaterThan(30e6);
    expect(NB_MENAGES).toBeLessThan(33e6);
  });
});

describe("cas types : données OpenFisca", () => {
  it("budgets cohérents : revenu disponible positif, pension nette sous la brute, grille SMIC croissante", () => {
    for (const c of CAS_TYPES.cas) {
      expect(c.base.revenuDisponible, c.id).toBeGreaterThan(0);
      if (c.base.retraiteBrute > 0) expect(c.base.retraiteNette, c.id).toBeLessThan(c.base.retraiteBrute);
      if (c.auSmic) {
        expect(c.grilleSmic[0].hausse).toBe(0);
        expect(c.grilleSmic[0].revenuDisponible).toBeCloseTo(c.base.revenuDisponible, 2);
      }
    }
  });
  // Le barème du moteur est celui des revenus 2024 (bench/openfisca), OpenFisca calcule l'impôt de l'année 2025 :
  // l'écart est de quelques dizaines d'euros près de la décote. Seules les différences (réforme − base) du moteur servent.
  it("le barème du moteur retrouve l'impôt calculé par OpenFisca (à 6 % ou 60 € près)", () => {
    for (const c of CAS_TYPES.cas) {
      const ts = impotCas(c, SERVICES.ir!);
      expect(Math.abs(ts - c.base.impotRevenu), c.id).toBeLessThanOrEqual(Math.max(60, 0.06 * c.base.impotRevenu));
    }
  });
  it("quintiles : prix 2022 → 2025 (+10 %), le RSA en Q1, le cadre en Q5", () => {
    expect(FACTEUR).toBeGreaterThan(1.09);
    expect(FACTEUR).toBeLessThan(1.12);
    const q = (id: string) => { const c = cas(id); return quintileDe(c.base.revenuDisponible / unitesConsommation(c), CONSO_QUINTILES, FACTEUR).q; };
    expect(q("sans-revenu-seul")).toBe(1);
    expect(q("cadre-seul")).toBe(5);
  });
  it("parts fiscales et unités de consommation", () => {
    expect(partsFiscales(cas("smic-isole-2e"))).toBe(2.5);
    expect(partsFiscales(cas("couple-median-2e"))).toBe(3);
    expect(unitesConsommation(cas("couple-median-2e"))).toBeCloseTo(2.1, 9);
  });
});

describe("cas types : effet des mesures", () => {
  it("aucune mesure : aucun effet", () => {
    for (const r of evaluer([]).resultats) {
      expect(r.lignes).toEqual([]);
      expect(r.reference).toBe(r.cas.base.revenuDisponible);
    }
  });
  it("hausse du SMIC : gain pour les profils au SMIC (prestations recalculées par OpenFisca), rien pour les autres", () => {
    const p = { hausse: 10, anneesMontee: 1 };
    const g = effetSurCas("smic", p, 4, cas("smic-seul"));
    expect(g).toBeGreaterThan(0);
    expect(g).toBeLessThan(0.1 * cas("smic-seul").base.salaireNet); // la prime d'activité baisse en partie
    expect(effetSurCas("smic", p, 4, cas("cadre-seul"))).toBe(0);
  });
  it("cotisation sur les salaires, aides au logement, indexation des retraites, plafond des aides", () => {
    expect(effetSurCas("cotisation-salaires", { taux: -2, rampe: 1 }, 4, cas("cadre-seul"))).toBeCloseTo(0.02 * cas("cadre-seul").base.salaireBrut, 6);
    expect(effetSurCas("aides-logement", { variation: -10, rampe: 1 }, 4, cas("sans-revenu-seul"))).toBeCloseTo(-0.1 * cas("sans-revenu-seul").base.aide_logement, 6);
    expect(effetSurCas("retraite-indexation", { ecartPts: -1, annees: 2 }, 4, cas("retraite-seul"))).toBeCloseTo(cas("retraite-seul").base.retraiteNette * (0.99 ** 2 - 1), 6);
    const plafond = effetSurCas("plafond-aides", { taux: 70, perimetre: "avec-famille", rampe: 1 }, 4, cas("sans-revenu-seul"));
    const b = cas("sans-revenu-seul").base;
    expect(plafond).toBeCloseTo(-Math.max(0, b.rsa + b.aide_logement - 0.7 * 1426.3 * 12), 6);
  });
  it("barème de l'IR : une baisse du taux de 30 % profite au cadre, pas au ménage non imposable", () => {
    const p = { ...resolveParams(inst("ir-bareme", {})), t30: 25 };
    expect(effetSurCas("ir-bareme", p, 4, cas("cadre-seul"), SERVICES.ir)).toBeGreaterThan(1000);
    expect(effetSurCas("ir-bareme", p, 4, cas("sans-revenu-seul"), SERVICES.ir)).toBe(0);
  });
  it("hausse de la TVA : perte au prorata de la consommation ; méthode « conso »", () => {
    const r = evaluer([inst("tva-taux-normal", { taux: 21 })]);
    for (const x of r.resultats) {
      expect(x.lignes).toHaveLength(1);
      expect(x.lignes[0].methode).toBe("conso");
      expect(x.lignes[0].montant).toBeLessThan(0);
    }
    const cadre = r.resultats.find((x) => x.cas.id === "cadre-seul")!, smic = r.resultats.find((x) => x.cas.id === "smic-seul")!;
    expect(cadre.lignes[0].montant / cadre.reference).toBeGreaterThan(smic.lignes[0].montant / smic.reference); // le cadre épargne plus
  });
  it("dépense saisie sans module : répartie en moyenne par ménage", () => {
    const r = evaluer([inst("depense-ciblee", { poste: "social", montant: 3.127 })]);
    for (const x of r.resultats) {
      expect(x.effetCalcule).toBe(0);
      expect(x.effetMoyen).toBeGreaterThan(50);
      expect(x.effetMoyen).toBeLessThan(110); // 3,127 Md€ ≈ 100 € par ménage, ramenés à l'économie de 2025
    }
  });
  it("tous les programmes s'évaluent sans erreur", () => {
    for (const p of PROGRAMMES) {
      const r = evaluer(p.mesures);
      for (const x of r.resultats) expect(Number.isFinite(x.effetCalcule + x.effetMoyen), `${p.id} ${x.cas.id}`).toBe(true);
    }
  });
});
