import { describe, expect, it } from "vitest";
import { BASELINE, CATALOGUE, PRECALC, PROGRAMMES, SERVICES, leviersRequis } from "../src/data";
import { comparerAnnonces, effetPlafond, getMeasure, interpoler } from "../src/engine";
import type { DetailPlafondAides } from "../src/data/precalc";
import { HYP, ctx } from "./helpers";

const courbe = () => SERVICES.precalc!["plafond-aides"]!;
const detail = () => PRECALC.details["plafond-aides"] as DetailPlafondAides;
const defauts = Object.fromEntries(getMeasure("plafond-aides").params.map((p) => [p.id, p.defaut]));

describe("données OpenFisca précalculées", () => {
  it("index et levier chargés, seulement les leviers requis", () => {
    expect(PRECALC.erreur).toBeNull();
    expect(PRECALC.index!.calage.converge).toBe(true);
    expect(PRECALC.index!.population.menages).toBeLessThanOrEqual(20_000);
    expect(leviersRequis([...PROGRAMMES.flatMap((p) => p.mesures), ...CATALOGUE]).sort()).toEqual(["aides-logement-loyer", "csg-pensions", "plafond-aides", "smic"]);
    expect(PRECALC.index!.leviers["plafond-aides"].fichier).toMatch(/^plafond-aides\.[0-9a-f]{10}\.json$/);
  });
  it("le calage retrouve chaque marge (Insee, DREES) à 0,5 % près", () => {
    for (const m of detail().calage.filter((x) => !x.horsCalage)) expect(Math.abs(m.apresCalage / m.cible - 1), m.marge).toBeLessThan(0.005);
  });
  it("population réaliste : écart moyen avant calage < 25 %, moins de 5 % des ménages aux bornes de poids", () => {
    const r = detail().realisme!;
    expect(r.ecartMoyenAvantCalage).toBeLessThan(0.25);
    expect(r.partAuxBornes).toBeLessThan(0.05);
    expect(detail().calage.map((m) => m.marge)).toEqual(expect.arrayContaining(["personnes en emploi", "retraités", "logement locataire_hlm"]));
  });
  it("courbes cohérentes : l'économie baisse quand le plafond monte, le périmètre large économise plus", () => {
    const c = courbe();
    for (const p of Object.values(c.perimetres)) {
      for (let i = 1; i < c.taux.length; i++) expect(p.economie[i]).toBeLessThanOrEqual(p.economie[i - 1]);
      expect(p.economie[0]).toBeLessThan(p.assiette);
    }
    const i70 = c.taux.indexOf(0.7);
    expect(c.perimetres["avec-famille"].economie[i70]).toBeGreaterThan(c.perimetres["minima-logement"].economie[i70]);
  });
});

describe("plafond des aides sociales", () => {
  it("interpolation linéaire, bornée aux extrémités", () => {
    expect(interpoler([0, 1], [10, 20], 0.25)).toBeCloseTo(12.5, 9);
    expect(interpoler([0, 1], [10, 20], -1)).toBe(10);
    expect(interpoler([0, 1], [10, 20], 3)).toBe(20);
    const c = courbe();
    expect(effetPlafond(c, 72.5, "avec-famille").economie).toBeCloseTo(
      (effetPlafond(c, 70, "avec-famille").economie + effetPlafond(c, 75, "avec-famille").economie) / 2, 9);
  });
  it("sans données précalculées, la mesure vaut 0", () => {
    const sans = getMeasure("plafond-aides").apply(defauts, { ...ctx(5), services: {} });
    expect(sans).toEqual({});
    const avec = getMeasure("plafond-aides").apply(defauts, { ...ctx(5), services: SERVICES });
    expect(avec.depenses!.social!).toBeLessThan(0);
  });
  it("Retailleau, 70 % du SMIC : calculé, nettement sous les 10 Md€ annoncés (qui incluent fraude et compte unique)", () => {
    const m = PROGRAMMES.find((p) => p.id === "retailleau-2027")!.mesures.find((x) => x.uid === "lr27-aides-70-smic")!;
    const l = comparerAnnonces(BASELINE, [m], HYP, SERVICES).lignes[0];
    expect(l.type).toBe("calcule");
    expect(l.annonce!.montant).toBe(10);
    expect(l.simule!).toBeGreaterThan(1);
    expect(l.simule!).toBeLessThan(8);
  });
});

describe("ménages ménage par ménage (onglet Population)", () => {
  const m = PRECALC.donnees.menages!;
  it("poids calés : 31,3 millions de ménages ; déciles et types dans leurs bornes", () => {
    const total = m.poids.reduce((a, b) => a + b, 0);
    expect(total / 1e6).toBeCloseTo(31.27, 1);
    expect(m.decile.every((d) => d >= 0 && d <= 9)).toBe(true);
    expect(m.type.every((t) => t >= 0 && t < m.types.length)).toBe(true);
    expect(m.types.length).toBe(11);
  });
  it("personnes rangées par ménage : la première est la personne de référence", () => {
    expect(m.debut[0]).toBe(0);
    expect(m.debut.every((k, i) => m.personnes.lien[k] === 0 && (i === 0 || k > m.debut[i - 1]))).toBe(true);
    expect(m.personnes.lien.filter((l) => l === 0).length).toBe(m.poids.length);
  });
  it("le revenu disponible total reste celui de la description par décile", () => {
    const rd = m.poids.reduce((s, w, i) => s + w * m.revenuDisponible[i], 0) / 1e9;
    const desc = PRECALC.donnees.deciles!.deciles.reduce((s, d) => s + d.revenuDisponible, 0);
    expect(Math.abs(rd / desc - 1)).toBeLessThan(0.001);
  });
});
