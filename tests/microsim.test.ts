import { describe, expect, it } from "vitest";
import fixtures from "./fixtures/openfisca-ir-cas-types.json";
import { abattementAge, brutDepuisNet, calculIR, impotFoyer, netAbattement, bandes, quantilesBande, rngDepuisRni, trancheIrcom } from "../src/engine/microsim";
import { CALAGE_IR, CIBLES_IR, IRCOM, LEGISLATION_IR, MICROSIM_IR } from "../src/data/microsim";
import { BASELINE, SERVICES } from "../src/data";
import { CacheLRU, PRESETS, defaultParams, getMeasure, project } from "../src/engine";

const leg = LEGISLATION_IR;

describe("IR : formules contre OpenFisca (cas types)", () => {
  for (const c of fixtures.cas) {
    it(c.id, () => {
      const d = c.couple ? 2 : 1;
      const rng = netAbattement(c.salaires.reduce((a, b) => a + b, 0), leg.abattementSalaires, d)
        + netAbattement(c.pensions.reduce((a, b) => a + b, 0), leg.abattementPensions, d);
      const age65 = c.pensions.some((x) => x > 0) ? d : 0; // les retraités des cas types ont plus de 65 ans
      const rni = Math.max(0, rng - abattementAge(rng, leg) * age65);
      const of = c.openfisca;
      // Écart connu : abattement de 10 % plafonné par personne dans OpenFisca, par foyer ici.
      expect(Math.abs(rni - of.rni)).toBeLessThanOrEqual(Math.max(2, of.rni * 0.06));
      const ip = impotFoyer(of.rni, of.nbptr, c.couple, !c.couple && c.enfants > 0, leg);
      expect(Math.abs(ip - of.ip_net)).toBeLessThanOrEqual(Math.max(2, of.ip_net * 0.002));
      const interets = "interets" in c ? Number(c.interets) : 0;
      expect(leg.tauxPFU * interets).toBeCloseTo(of.prelevement_forfaitaire_unique_ir, 2);
      expect(of.rni + interets).toBeCloseTo(of.rfr, 0); // RFR = revenu imposable + capitaux au PFU
    });
  }
});

describe("IR : briques", () => {
  it("abattement inversible", () => {
    for (const net of [0, 300, 5000, 30000, 200000, 2e6]) {
      for (const d of [1, 2]) expect(netAbattement(brutDepuisNet(net, leg.abattementSalaires, d), leg.abattementSalaires, d)).toBeCloseTo(net, 6);
    }
  });
  it("abattement « âge » inversible (hors trous aux seuils)", () => {
    for (const rni of [0, 5000, 12000, 20000, 40000]) {
      for (const n of [0, 1, 2]) {
        const rng = rngDepuisRni(rni, n, leg);
        expect(Math.abs(Math.max(0, rng - abattementAge(rng, leg) * n) - rni)).toBeLessThan(1400 * n + 1e-6);
        if (rni === 5000 || rni === 40000) expect(rng - abattementAge(rng, leg) * n).toBeCloseTo(rni, 6);
      }
    }
  });
  it("bandes : les 12 bandes couvrent 100 % des foyers et retrouvent les moyennes publiées", () => {
    const bs = bandes(CIBLES_IR);
    expect(bs).toHaveLength(12);
    expect(bs.reduce((s, b) => s + b.part, 0)).toBeCloseTo(1, 9);
    // Recomposer le dernier décile à partir des 3 bandes du haut
    const haut = bs.slice(9);
    const parts = haut.reduce((s, b) => s + b.part * b.parts, 0);
    const rfr = haut.reduce((s, b) => s + b.part * b.parts * b.rfrPart, 0) / parts;
    expect(rfr).toBeCloseTo(CIBLES_IR.deciles.rfrPart[9]!, 3);
  });
  it("quantiles : moyenne exacte et bornes respectées", () => {
    for (const b of bandes(CIBLES_IR)) {
      const xs = quantilesBande(b, 40);
      expect(xs.reduce((s, x) => s + x, 0) / 40).toBeCloseTo(b.rfrPart, 3);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual((b.seuilBasRfrPart ?? 0) - 1e-6);
      if (b.seuilHautRfrPart !== null) expect(Math.max(...xs)).toBeLessThanOrEqual(b.seuilHautRfrPart + 1e-6);
    }
  });
});

describe("Population calée sur les agrégats DGFiP 2024", () => {
  const pop = CALAGE_IR.population;
  const r = calculIR(pop, leg);
  const foyers = pop.poids.reduce((s, w) => s + w, 0);

  it("nombre de foyers", () => expect(foyers / 1e6).toBeCloseTo(41.64, 1));
  it("impôt au barème par bande ≈ publié (±3 % ou ±15 €/part)", () => {
    for (const e of CALAGE_IR.ecarts) expect(Math.abs(e.simule - e.cible), e.bande).toBeLessThanOrEqual(Math.max(15, 0.03 * e.cible));
  });
  it("IR net total ≈ 91,3 Md€ publiés (±4 %)", () => {
    expect(r.totalNet / 1e9).toBeGreaterThan(91.25 * 0.96);
    expect(r.totalNet / 1e9).toBeLessThan(91.25 * 1.04);
  });
  it("répartition par tranche marginale proche de la DGFiP (±25 %), sauf 41 % (écart connu, cf. README)", () => {
    const tm = CIBLES_IR.tranchesMarginales;
    const par = tm.taux.map(() => 0);
    for (let i = 0; i < pop.n; i++) par[tm.taux.indexOf(r.tmi[i])] += pop.poids[i];
    for (let k = 0; k < tm.taux.length; k++) {
      const ratio = par[k] / tm.foyers[k];
      if (tm.taux[k] === 0.41) {
        // Le modèle n'a que ~0,23 M de foyers à 41 % contre 0,43 M : garde-fou contre une dégradation.
        expect(ratio, "TMI 41 %").toBeGreaterThan(0.45);
        continue;
      }
      expect(ratio, `TMI ${tm.taux[k]}`).toBeGreaterThan(0.75);
      expect(ratio, `TMI ${tm.taux[k]}`).toBeLessThan(1.25);
    }
  });
  it("IRCOM : foyers par tranche de RFR par foyer retrouvés (±15 % sur les tranches de plus d'un million de foyers)", () => {
    const f = IRCOM.tranches.map(() => 0);
    for (let i = 0; i < pop.n; i++) f[trancheIrcom(pop.rfr[i], IRCOM)] += pop.poids[i];
    IRCOM.tranches.forEach((t, k) => {
      if (t.foyers > 1e6) expect(f[k] / t.foyers, t.libelle).toBeGreaterThan(0.85);
      if (t.foyers > 1e6) expect(f[k] / t.foyers, t.libelle).toBeLessThan(1.15);
    });
  });
  it("IRCOM : salaires, pensions et foyers de 65 ans et plus ≈ publiés (±3 %)", () => {
    let sal = 0, pen = 0, f65 = 0;
    for (let i = 0; i < pop.n; i++) {
      sal += pop.poids[i] * pop.salaires[i];
      pen += pop.poids[i] * pop.pensions[i];
      if (pop.age65[i]) f65 += pop.poids[i];
    }
    expect(sal / IRCOM.total.salaires).toBeGreaterThan(0.97);
    expect(sal / IRCOM.total.salaires).toBeLessThan(1.03);
    expect(pen / IRCOM.total.pensions).toBeGreaterThan(0.97);
    expect(pen / IRCOM.total.pensions).toBeLessThan(1.03);
    expect(f65 / IRCOM.total.foyersPensions).toBeCloseTo(1, 2);
  });
  it("PFU ≈ impositions forfaitaires publiées (capitaux déduits des données)", () => {
    const bs = bandes(CIBLES_IR);
    const cible = bs.reduce((s, b) => s + CIBLES_IR.foyers * b.part * b.parts * b.forfaitairesPart, 0);
    expect(r.totalPfu / cible).toBeCloseTo(1, 3);
  });
  it("performance : 100 réformes en moins de 2 s", () => {
    const t = performance.now();
    for (let k = 0; k < 100; k++) MICROSIM_IR.impact({ taux: [0.11, 0.3, 0.41, 0.45 + k / 10000] });
    expect(performance.now() - t).toBeLessThan(2000);
  });
});

describe("Réformes : signes et ordres de grandeur", () => {
  it("réforme nulle ⇒ effet nul", () => expect(MICROSIM_IR.impact({}).ratio).toBeCloseTo(0, 12));
  it("+1 point sur la tranche à 11 % rapporte plus que +1 point sur la tranche à 45 %", () => {
    const a = MICROSIM_IR.impact({ taux: [0.12, 0.3, 0.41, 0.45] });
    const b = MICROSIM_IR.impact({ taux: [0.11, 0.3, 0.41, 0.46] });
    expect(a.totalApres - a.totalAvant).toBeGreaterThan(b.totalApres - b.totalAvant);
    expect(b.totalApres).toBeGreaterThan(b.totalAvant);
  });
  it("supprimer la décote augmente l'impôt des déciles modestes, à peine les plus aisés", () => {
    const x = MICROSIM_IR.impact({ decote: false });
    expect(x.ratio).toBeGreaterThan(0);
    const d5 = x.parBande.find((b) => b.bande === "D5")!;
    const top = x.parBande.find((b) => b.bande === "P99,9-100")!;
    expect(d5.impotApres).toBeGreaterThan(d5.impotAvant);
    expect(top.impotApres / top.impotAvant - 1).toBeLessThan(0.001);
  });
  it("PFU : +1 point ⇒ ≈ 1 % des capitaux (≈0,75 Md€) ; capital au barème ⇒ hausse", () => {
    const x = MICROSIM_IR.impact({ tauxPFU: leg.tauxPFU + 0.01 });
    expect(x.totalApres - x.totalAvant).toBeGreaterThan(0.6);
    expect(x.totalApres - x.totalAvant).toBeLessThan(0.9);
    expect(MICROSIM_IR.impact({ capitalAuBareme: true }).ratio).toBeGreaterThan(0);
  });
  it("supprimer l'abattement des 65 ans ou plafonner celui des pensions ⇒ hausse", () => {
    expect(MICROSIM_IR.impact({ abattementAge: false }).ratio).toBeGreaterThan(0);
    expect(MICROSIM_IR.impact({ plafondAbattementPensions: 2000 }).ratio).toBeGreaterThan(0);
  });
  it("seuils gelés (−2 %) ⇒ recette en hausse", () => {
    expect(MICROSIM_IR.impact({ facteurSeuils: 0.98 }).ratio).toBeGreaterThan(0);
  });
});

describe("Mesure ir-bareme (micro-simulation injectée)", () => {
  const def = getMeasure("ir-bareme");
  const ctx = (services = SERVICES) => ({
    annee: 2030, k: 3, scale: 1.1, inflation: 0.0175, hyp: PRESETS.central,
    baseRecettes: { ...BASELINE.recettes, ir: 100 }, baseDepenses: { ...BASELINE.depenses }, services,
  });
  it("les valeurs par défaut sont celles de la législation en vigueur", () => {
    const d = defaultParams(def);
    expect([d.t11, d.t30, d.t41, d.t45].map((t) => Number(t) / 100)).toEqual(LEGISLATION_IR.bareme.slice(1).map((t) => t.taux));
    expect(d.plafondQF).toBe(LEGISLATION_IR.plafondDemiPart);
    expect(def.apply(d, ctx()).recettes?.ir ?? 0).toBeCloseTo(0, 9);
  });
  it("sans service, la mesure vaut 0 (pas de chiffre inventé)", () => {
    expect(def.apply({ ...defaultParams(def), t45: 60 }, ctx({})).recettes?.ir ?? 0).toBe(0);
  });
  it("tranche à 45 % portée à 50 % : gain positif, élasticité appliquée", () => {
    const p = { ...defaultParams(def), t45: 50 };
    const brut = def.apply({ ...p, elasticite: 0 }, ctx()).recettes!.ir!;
    const net = def.apply(p, ctx()).recettes!.ir!;
    expect(brut).toBeGreaterThan(0.5);
    expect(brut).toBeLessThan(6);
    expect(net).toBeCloseTo(brut * 0.8, 9);
  });
  it("capital au barème : élasticité propre au capital appliquée", () => {
    const p = { ...defaultParams(def), capital: "bareme" };
    const sans = def.apply({ ...p, elasticiteCapital: 0 }, ctx()).recettes!.ir!;
    const avec = def.apply(p, ctx()).recettes!.ir!;
    expect(avec).toBeCloseTo(sans * 0.5, 6);
  });
  it("une baisse du taux à 11 % coûte (effet négatif, pas d'élasticité)", () => {
    const e = def.apply({ ...defaultParams(def), t11: 9 }, ctx()).recettes!.ir!;
    expect(e).toBeLessThan(0);
  });
  it("branchée dans project() via les services", () => {
    const m = { uid: "x", template: "ir-bareme", label: "x", enabled: true, params: { t41: 45 } };
    const avec = project(BASELINE, { mesures: [m], hyp: PRESETS.central }, 10, SERVICES);
    const sans = project(BASELINE, { mesures: [m], hyp: PRESETS.central }, 10);
    expect(avec.annees[5].recettes).toBeGreaterThan(sans.annees[5].recettes);
  });
});

describe("caches", () => {
  it("LRU : éviction de l'entrée la moins récemment utilisée", () => {
    const c = new CacheLRU<number>(2);
    c.get("a", () => 1); c.get("b", () => 2); c.get("a", () => 99); c.get("c", () => 3);
    expect(c.get("a", () => 42)).toBe(1); // a était récent : gardé
    expect(c.get("b", () => 42)).toBe(42); // b évincé
    expect(c.taille).toBe(2);
  });
  it("une même réforme n'est calculée qu'une fois", () => {
    const avant = MICROSIM_IR.cache.echecs;
    MICROSIM_IR.impact({ taux: [0.11, 0.3, 0.41, 0.456789] });
    MICROSIM_IR.impact({ taux: [0.11, 0.3, 0.41, 0.456789] });
    expect(MICROSIM_IR.cache.echecs - avant).toBe(1);
  });
});
