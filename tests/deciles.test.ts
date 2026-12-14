import { describe, expect, it } from "vitest";
import { BASELINE, CONSO_QUINTILES, PRECALC, PROGRAMMES, SERVICES } from "../src/data";
import { controleIRFoyers, effetsParDecile, getMeasure, partPensions, project, resolveParams, type DescriptionDeciles } from "../src/engine";
import { HYP, inst } from "./helpers";

const desc = () => PRECALC.donnees.deciles as DescriptionDeciles;
const EPARGNE = CONSO_QUINTILES.quintiles.map((q) => q.tauxEpargne);

function evaluer(mesures: ReturnType<typeof inst>[]) {
  const proj = project(BASELINE, { mesures, hyp: { ...HYP, macroActif: false } }, 10, SERVICES);
  const annee = proj.annees.find((y) => y.annee === HYP.anneeDebut + 4)!;
  return {
    annee,
    r: effetsParDecile({ description: desc(), ir: SERVICES.ir, precalc: SERVICES.precalc!, mesures: mesures.map((m) => ({ ...m, params: resolveParams(m) })), anneeDebut: HYP.anneeDebut, annee, tauxEpargneQuintiles: EPARGNE }),
  };
}
const totalMd = (r: ReturnType<typeof evaluer>["r"]) => r.mesures.reduce((s, m) => s + m.total, 0);

describe("population synthétique par décile", () => {
  it("10 déciles, niveaux de vie croissants, ≈ 31 M de ménages, bornes du même ordre que l'Insee (écart < 25 %)", () => {
    const d = desc();
    expect(d.deciles).toHaveLength(10);
    for (let i = 1; i < 10; i++) expect(d.deciles[i].niveauVieMoyen).toBeGreaterThan(d.deciles[i - 1].niveauVieMoyen);
    expect(d.deciles.reduce((s, x) => s + x.menages, 0)).toBeCloseTo(31.27, 1);
    d.bornes.forEach((b, i) => expect(Math.abs(b / d.bornesInsee[i] - 1)).toBeLessThan(0.25));
    expect(d.deciles[0].prestations.rsa).toBeGreaterThan(d.deciles[9].prestations.rsa);
    expect(d.deciles[9].impotRevenu).toBeGreaterThan(d.deciles[0].impotRevenu);
  });
});

describe("effets par décile", () => {
  it("aucune mesure : rien", () => {
    const { r } = evaluer([]);
    expect(r.mesures).toEqual([]);
    expect(r.totalParDecile.every((x) => x === 0)).toBe(true);
  });
  it("levier calculé (aides au logement ≤ 70 % du loyer) : même total que la mesure, porté par les bas déciles", () => {
    const { r, annee } = evaluer([inst("aides-logement-loyer", { taux: 70 })]);
    const m = r.mesures[0];
    expect(m.methode).toBe("calcule");
    const national = -annee.effetMesures["aides-logement-loyer"] / annee.echelle; // économie = perte des ménages
    expect(m.total).toBeCloseTo(national, 2);
    expect(m.parDecile[0]).toBeLessThan(m.parDecile[9]);
  });
  it("baisse de l'IR en % : proportionnelle à l'impôt de chaque ménage, presque rien pour le premier décile", () => {
    const { r } = evaluer([inst("ir-variation", { variationPct: -10 })]);
    const m = r.mesures[0];
    expect(m.methode).toBe("calcule");
    // Quelques foyers imposables vivent dans des ménages modestes (indépendants, adultes hébergés) : moins de 2 % de l'effet du dernier décile.
    expect(Math.abs(m.parDecile[0])).toBeLessThan(0.02 * Math.abs(m.parDecile[9]));
    expect(m.parDecile[9]).toBeGreaterThan(m.parDecile[5]);
  });
  it("TVA : perte au prorata de la consommation, plus forte en euros pour les ménages aisés", () => {
    const { r } = evaluer([inst("tva-taux-normal", { taux: 21 })]);
    expect(r.mesures[0].parDecile.every((x) => x < 0)).toBe(true);
    expect(r.mesures[0].parDecile[9]).toBeLessThan(r.mesures[0].parDecile[0]);
  });
  it("hausse du SMIC : calculée par OpenFisca ; gain net (prime d'activité perdue) concentré sur les déciles du milieu et du bas", () => {
    const c = SERVICES.precalc!.smic!;
    const i = c.hausses.indexOf(0.1);
    expect(c.salariesConcernes[i]).toBeGreaterThan(1);
    expect(c.ppa[i]).toBeLessThan(0);
    expect(c.revenuDisponible[i]).toBeGreaterThan(0);
    expect(c.revenuDisponible[i]).toBeLessThan(c.salairesBruts[i]);
    const { r } = evaluer([inst("smic", { hausse: 10, anneesMontee: 1 })]);
    const m = r.mesures[0];
    expect(m.methode).toBe("calcule");
    expect(m.total).toBeCloseTo(c.revenuDisponible[i], 3);
    expect(Math.max(...m.parDecile.slice(0, 5))).toBeGreaterThan(m.parDecile[9]);
  });
  it("IR : le barème du moteur appliqué aux foyers de la population retrouve l'impôt d'OpenFisca (à 8 % près au total)", () => {
    const c = controleIRFoyers(SERVICES.precalc!["foyers-ir"]!, SERVICES.ir!);
    const t = (x: number[]) => x.reduce((s, v) => s + v, 0);
    expect(Math.abs(t(c.moteur) / t(c.openfisca) - 1)).toBeLessThan(0.08);
    expect(c.moteur[9]).toBeGreaterThan(c.moteur[5]);
  });
  it("IR : part pleine dès le 2e enfant calculée foyer par foyer ; baisse du taux de 30 % surtout pour les déciles du haut", () => {
    const { r } = evaluer([inst("ir-bareme", { deuxiemeEnfant: "pleine" })]);
    const m = r.mesures[0];
    expect(m.methode).toBe("calcule");
    expect(m.cle).toContain("barème");
    expect(m.parDecile.every((x) => x >= -1e-9)).toBe(true);
    expect(m.parDecile[0]).toBeCloseTo(0, 6);
    const t30 = evaluer([inst("ir-bareme", { t30: 25 })]).r.mesures[0];
    expect(t30.parDecile[9]).toBeGreaterThan(t30.parDecile[4]);
    expect(t30.parDecile[0]).toBeCloseTo(0, 6);
  });
  it("IR : total calé sur la micro-simulation nationale (barème à 14 tranches de LFI : hausse d'impôt au total, portée par le 10e décile)", () => {
    const m = PROGRAMMES.find((x) => x.id === "lfi-2027")!.mesures.filter((x) => x.uid === "lfi27-ir-14");
    const { r, annee } = evaluer(m);
    const x = r.mesures[0];
    expect(x.total).toBeCloseTo(annee.menages.parMesure["lfi27-ir-14"].revenu / annee.echelle, 6);
    expect(x.total).toBeLessThan(0);
    expect(x.parDecile[9]).toBeLessThan(0);
    expect(Math.max(...x.parDecile.slice(3, 8))).toBeGreaterThan(0); // classes moyennes gagnantes
  });
  it("IR : la part « capital » (prélèvement forfaitaire) reste non répartie", () => {
    const { r } = evaluer([inst("ir-bareme", { tauxPFU: 15 })]);
    expect(r.nonRepartis.some((x) => x.label.includes("capital"))).toBe(true);
  });
  it("CSG des pensions : ciblée sur le taux plein, elle épargne les bas déciles ; part de la masse calculée par OpenFisca", () => {
    const c = SERVICES.precalc!["csg-pensions"]!;
    expect(c.totaux.plein).toBeGreaterThan(c.totaux.reduit);
    expect(partPensions("plein", c)).toBeGreaterThan(0.3);
    expect(partPensions("plein", c)).toBeLessThan(partPensions("median-plein", c));
    expect(partPensions("tous", c)).toBe(1);
    const tous = evaluer([inst("csg-taux", { remplacement: 1, pensions: "tous" })]).r.mesures[0];
    const plein = evaluer([inst("csg-taux", { remplacement: 1, pensions: "plein" })]).r.mesures[0];
    expect(plein.methode).toBe("calcule");
    const bas = (x: number[]) => x.slice(0, 5).reduce((a, b) => a + b, 0);
    expect(bas(plein.parDecile)).toBeGreaterThan(bas(tous.parDecile)); // perte moindre dans la moitié basse
    expect(Math.abs(plein.total)).toBeLessThan(Math.abs(tous.total));
  });
  it("dépense saisie en montant : non répartie", () => {
    const { r } = evaluer([inst("depense-ciblee", { poste: "social", montant: 2 })]);
    expect(r.mesures).toEqual([]);
    expect(r.nonRepartis[0].montant).toBeGreaterThan(1.5);
  });
  it("CSG sur le capital : part non répartie", () => {
    const { r } = evaluer([inst("csg-taux", { activite: 1, capital: 1 })]);
    expect(r.mesures[0].cle).toContain("salaires");
    expect(r.nonRepartis).toHaveLength(1);
    expect(totalMd(r) + r.nonRepartis[0].montant).toBeLessThan(0);
  });
  it("tous les programmes s'évaluent ; le module du RN est calculé", () => {
    for (const p of PROGRAMMES) {
      const { r } = evaluer(p.mesures);
      for (const x of r.totalParDecile) expect(Number.isFinite(x), p.id).toBe(true);
    }
    expect(getMeasure("aides-logement-loyer").precalc).toEqual(["aides-logement-loyer"]);
  });
});
