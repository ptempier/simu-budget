import { describe, expect, it } from "vitest";
import { BASELINE } from "../src/data";
import { PRESETS, project } from "../src/engine";
import type { Baseline } from "../src/engine/types";

const central = PRESETS.central;
const an = (p: ReturnType<typeof project>, a: number) => p.annees.find((y) => y.annee === a)!;

describe("trajectoire de référence", () => {
  const ref = project(BASELINE, { mesures: [], hyp: central });

  it("2026 reprend la prévision du PLFG (HCFP, avis n° 2026-6)", () => {
    const y = an(ref, 2026);
    expect(y.deficitPct).toBeCloseTo(5.44, 2);
    expect((y.interets / y.pib) * 100).toBeCloseTo(2.7, 2);
    // Dette 2026 : +3,7 points selon le Gouvernement (119,3 %), au déflateur près
    expect(y.dettePct).toBeGreaterThan(118.3);
    expect(y.dettePct).toBeLessThan(120.3);
  });

  it("la croissance réelle suit la croissance potentielle et la fermeture de l'écart de production", () => {
    const reel = (a: number) => ((an(ref, a).pib / an(ref, a - 1).pib) / (1 + central.inflation / 100) - 1) * 100;
    expect(reel(2026)).toBeCloseTo(0.4, 1); // potentiel 1,1 %, écart de production de +0,2 à −0,5
    expect(reel(2028)).toBeGreaterThan(0.8); // rattrapage : au-dessus du potentiel (0,8 %)
    expect(reel(2032)).toBeCloseTo(0.7, 2); // écart refermé en 2030 : croissance = potentiel
  });

  it("les dépenses liées à l'âge suivent l'Ageing Report 2024", () => {
    const sante = (a: number) => (an(ref, a).detailDepenses.sante / an(ref, a).pibTendanciel) * 100;
    // +0,51 point de santé entre 2025 et 2050 (8,41 → 8,92 % du PIB)
    expect(sante(2050) - sante(2025)).toBeCloseTo(0.51, 1);
  });

  it("le taux des nouvelles émissions converge vers le taux de long terme", () => {
    const haut = project(BASELINE, { mesures: [], hyp: { ...central, tauxLongTerme: 6 } });
    expect(an(haut, 2027).tauxApparent).toBeCloseTo(an(ref, 2027).tauxApparent, 3);
    expect(an(haut, 2050).tauxApparent).toBeGreaterThan(an(ref, 2050).tauxApparent + 0.01);
  });

  it("les jeux d'hypothèses sont ordonnés", () => {
    const d = (h: typeof central) => an(project(BASELINE, { mesures: [], hyp: h }), 2050).dettePct;
    expect(d(PRESETS.prudent)).toBeGreaterThan(d(central));
    expect(d(central)).toBeGreaterThan(d(PRESETS.optimiste));
  });
});

/**
 * Validation : nourri du point de départ et des hypothèses de la Commission (DSM 2025, fiche France),
 * le moteur doit retrouver sa trajectoire de dette (116,3 % en 2025 → 126,5 % en 2030 → 144,0 % en 2036).
 * Les écarts restants viennent de l'inflation (2 % constants ici, 1,7 → 2,3 % pour la Commission).
 */
describe("validation contre le Debt Sustainability Monitor 2025", () => {
  const dsm: Baseline = {
    ...BASELINE,
    dette: (116.3 / 100) * BASELINE.pib,
    trajectoire: {
      ...BASELINE.trajectoire,
      // Composante conjoncturelle −0,2 (2025), −0,3 (2026-2027) : écart de −0,35 puis −0,5 point, refermé en 2030
      ecartProduction: [
        { annee: 2025, valeur: -0.35 },
        { annee: 2027, valeur: -0.5 },
        { annee: 2030, valeur: 0 },
      ],
      // 2026 : solde primaire −2,3 %, intérêts 2,5 %, ajustement stock-flux −0,2
      prevision: { annee: 2026, soldePrimairePct: -2.3, interetsPct: 2.5, ajustementStockFluxPct: -0.2 },
    },
  };
  const p = project(dsm, { mesures: [], hyp: central });
  const DSM = { 2028: 122.2, 2030: 126.5, 2033: 134.5, 2036: 144.0 } as const;

  for (const [a, cible] of Object.entries(DSM)) {
    it(`dette ${a} à ±3 points de la Commission (${cible} %)`, () => {
      expect(Math.abs(an(p, Number(a)).dettePct - cible)).toBeLessThan(3);
    });
  }

  it("charge d'intérêts 2036 : 4,7 % du PIB contre 5,3 % (écart connu)", () => {
    // Écart documenté : la Commission fait converger le taux de marché vers les taux à terme dès 2035 ;
    // ici il monte linéairement de 3,4 % à 4 % en 2055. Le taux apparent atteint 3,5 % en 2036 (Commission : 3,9 %).
    const y = an(p, 2036);
    expect((y.interets / y.pib) * 100).toBeGreaterThan(4.4);
    expect((y.interets / y.pib) * 100).toBeLessThan(5.5);
  });
});

describe("inflation et taux d'intérêt (effet de Fisher)", () => {
  const dette = (inflation: number, a: number) => an(project(BASELINE, { mesures: [], hyp: { ...central, inflation } }), a);

  it("un écart d'inflation passe au taux des nouvelles émissions, point pour point", () => {
    const y2 = dette(2, 2040);
    const y3 = dette(3, 2040);
    // Le taux apparent converge vers le taux de marché : l'écart approche 1 point quand la dette est renouvelée.
    expect((y3.tauxApparent - y2.tauxApparent) * 100).toBeGreaterThan(0.7);
    expect((y3.tauxApparent - y2.tauxApparent) * 100).toBeLessThan(1.05);
  });

  it("l'inflation n'efface plus la dette à long terme : seul reste l'effet sur la dette ancienne à taux fixe", () => {
    const ecart = dette(1, 2050).dettePct - dette(3, 2050).dettePct;
    // Sans effet de Fisher, l'écart atteignait environ 109 points (273,6 % contre 165,0 %).
    expect(ecart).toBeGreaterThan(0);
    expect(ecart).toBeLessThan(40);
  });
});

import { echelleNominale } from "../src/engine/projection";
import { comparerAnnonces } from "../src/engine/annonces";

describe("année des euros des montants annoncés", () => {
  const p = project(BASELINE, { mesures: [], hyp: central });

  it("l'échelle nominale d'une année est celle de la projection", () => {
    for (const y of p.annees.filter((a) => a.annee > BASELINE.annee).slice(0, 12)) expect(echelleNominale(BASELINE, central, y.annee)).toBeCloseTo(y.echelle, 10);
    expect(echelleNominale(BASELINE, central, BASELINE.annee)).toBe(1);
  });

  it("10 Md€ annoncés en euros de 2032 valent 10 Md€ courants en 2032, et non 10 × l'échelle de 2032", () => {
    const m = (anneeEuros: number) => ({ uid: "x", template: "depense-ciblee", label: "x", enabled: true, params: { montant: 10, poste: "autres", anneeEuros } });
    const effet = (anneeEuros: number) => an(project(BASELINE, { mesures: [m(anneeEuros)], hyp: { ...central, macroActif: false } }), 2032).effetMesures.x;
    expect(-effet(2032)).toBeCloseTo(10, 6);
    expect(-effet(2025) / -effet(2032)).toBeCloseTo(echelleNominale(BASELINE, central, 2032), 6);
    expect(echelleNominale(BASELINE, central, 2032)).toBeGreaterThan(1.15);
  });

  it("la comparaison annoncé / simulé ramène le chiffre publié en euros de l'année de base", () => {
    const mesure = { uid: "x", template: "recette-ciblee", label: "x", enabled: true, params: { montant: 10, poste: "autresImpots", anneeEuros: 2032 } };
    const l = comparerAnnonces(BASELINE, [mesure], central).lignes[0];
    expect(l.annonce!.montantPublie).toBe(10);
    expect(l.annonce!.montant).toBeCloseTo(10 / echelleNominale(BASELINE, central, 2032), 6);
  });
});

describe("prime de risque (Pamies et al. 2021 ; Commission, DSM 2025)", () => {
  const relance = [{ uid: "r", template: "depense-ciblee", label: "relance", enabled: true, params: { montant: 60, poste: "defense" } }];
  const dettePctBase = (BASELINE.dette / BASELINE.pib) * 100;
  const avec = (hyp: Partial<typeof central>, mesures = relance) => project(BASELINE, { mesures, hyp: { ...central, ...hyp } });

  it("coefficients sourcés et ordonnés : optimiste 0,02 < central 0,03 < prudent 0,04 ; seuil à la dette de l'année de base", () => {
    expect([PRESETS.optimiste.sensibiliteTauxDette, central.sensibiliteTauxDette, PRESETS.prudent.sensibiliteTauxDette]).toEqual([0.02, 0.03, 0.04]);
    for (const p of Object.values(PRESETS)) expect(p.ecartSeuilDette).toBe(0);
  });

  it("plus de dette ⇒ taux apparent plus élevé : la prime s'ajoute aux nouveaux emprunts au-delà de la dette de 2025", () => {
    const sans = avec({ sensibiliteTauxDette: 0 });
    const prime = avec({});
    expect(an(prime, 2035).dettePct).toBeGreaterThan(dettePctBase);
    expect(an(prime, 2035).tauxApparent).toBeGreaterThan(an(sans, 2035).tauxApparent);
    expect(an(prime, 2035).dettePct).toBeGreaterThan(an(sans, 2035).dettePct);
  });

  it("boucle de rétroaction : la prime creuse davantage l'écart de dette dû à un déficit supplémentaire", () => {
    const ecart = (hyp: Partial<typeof central>) => an(avec(hyp), 2045).dettePct - an(avec(hyp, []), 2045).dettePct;
    expect(ecart({})).toBeGreaterThan(ecart({ sensibiliteTauxDette: 0 }));
    expect(ecart({ sensibiliteTauxDette: 0.06 })).toBeGreaterThan(ecart({}));
  });

  it("sous le seuil, pas de prime : un seuil relevé de 60 points l'annule sur dix ans", () => {
    const loin = avec({ ecartSeuilDette: 60 });
    const sans = avec({ sensibiliteTauxDette: 0 });
    expect(an(loin, 2035).dettePct).toBeLessThan(dettePctBase + 60);
    expect(an(loin, 2035).tauxApparent).toBeCloseTo(an(sans, 2035).tauxApparent, 10);
  });
});
