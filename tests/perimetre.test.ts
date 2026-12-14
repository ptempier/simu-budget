import { describe, expect, it } from "vitest";
import { BASELINE, PROGRAMMES, SERVICES } from "../src/data";
import { appliquerPerimetre, bouleDeNeige, project, repartitionChiffres, typeChiffre } from "../src/engine";
import { HYP, inst } from "./helpers";

const prog = (id: string) => PROGRAMMES.find((p) => p.id === id)!;

describe("périmètre de comparaison", () => {
  it("publié : inchangé ; enveloppes : seules les mesures marquées s'allument", () => {
    const m = prog("philippe-2027").mesures;
    expect(appliquerPerimetre(m, "publie")).toEqual(m);
    const avec = appliquerPerimetre(m, "publie", true);
    const allumees = avec.filter((x, i) => x.enabled && !m[i].enabled).map((x) => x.uid);
    expect(allumees.sort()).toEqual(["ep27-eco-etat", "ep27-eco-sociales"]);
  });
  it("calculées + reconstituées et calculées seulement retirent les bons types, enveloppes comprises", () => {
    for (const p of PROGRAMMES) {
      const sr = appliquerPerimetre(p.mesures, "calcule-reconstitue", true).filter((x) => x.enabled);
      expect(sr.every((x) => typeChiffre(x) !== "non-calcule")).toBe(true);
      const c = appliquerPerimetre(p.mesures, "calcule", true).filter((x) => x.enabled);
      expect(c.every((x) => ["calcule", "non-simule"].includes(typeChiffre(x)))).toBe(true);
    }
  });
  it("les enveloppes connues sont marquées et désactivées par défaut", () => {
    const env = PROGRAMMES.flatMap((p) => p.mesures.filter((m) => m.enveloppe));
    expect(env.map((m) => m.uid).filter((u) => !u.startsWith("rn27-2031-")).sort()).toEqual(["attal27-economies", "ep27-eco-etat", "ep27-eco-sociales", "rn27-baisse-impots"]);
    expect(env.filter((m) => m.uid.startsWith("rn27-2031-")).length).toBe(10);
    expect(env.every((m) => !m.enabled)).toBe(true);
  });
});

describe("part non calculée", () => {
  it("100 % pour un montant saisi, 0 % pour une mesure calculée, rien pour la référence", () => {
    expect(repartitionChiffres(BASELINE, [inst("depense-ciblee", { montant: 10, poste: "autres" })], HYP).partNonCalculee).toBe(1);
    expect(repartitionChiffres(BASELINE, [inst("tva-taux-normal", { taux: 21 })], HYP).partNonCalculee).toBe(0);
    expect(repartitionChiffres(BASELINE, [], HYP).total).toBe(0);
  });
  it("Retailleau reste majoritairement non calculé (garde-fou : à faire baisser avec les modules par levier)", () => {
    const r = repartitionChiffres(BASELINE, prog("retailleau-2027").mesures, HYP, SERVICES);
    expect(r.partNonCalculee).toBeGreaterThan(0.3);
    expect(r.partNonCalculee + r.partCalculee).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe("boule de neige", () => {
  it("solde stabilisant = d(t−1)(i−g)/(1+g), et la dette monte quand le solde primaire est en dessous", () => {
    const p = project(BASELINE, { mesures: [], hyp: HYP }, 10, SERVICES);
    const a = HYP.anneeDebut + 3;
    const bn = bouleDeNeige(p, a)!;
    const k = p.annees.findIndex((y) => y.annee === a);
    const g = p.annees[k].pib / p.annees[k - 1].pib - 1;
    expect(bn.soldeStabilisant).toBeCloseTo((p.annees[k - 1].dettePct * (p.annees[k].tauxApparent - g)) / (1 + g), 9);
    const monte = p.annees[k].dettePct > p.annees[k - 1].dettePct;
    expect(monte).toBe(bn.soldePrimaire < bn.soldeStabilisant);
    expect(bouleDeNeige(p, BASELINE.annee)).toBeNull();
  });
});

describe("familles des montants non calculés", () => {
  it("chaque recette ou dépense ciblée non nulle dit si elle est à calculer, un montant fixé ou non calculable ; les autres n'ont pas d'étiquette", () => {
    for (const p of PROGRAMMES) {
      for (const m of p.mesures) {
        const nonCalcule = m.template === "depense-ciblee" || m.template === "recette-ciblee";
        if (nonCalcule && m.params.montant !== 0) expect(m.chiffrage, `${p.id} ${m.uid}`).toBeDefined();
        if (!nonCalcule) expect(m.chiffrage, `${p.id} ${m.uid}`).toBeUndefined();
      }
    }
  });

  it("la répartition ventile le non calculé par famille", () => {
    const p = PROGRAMMES.find((x) => x.id === "rn-2027")!;
    const r = repartitionChiffres(BASELINE, p.mesures, HYP, SERVICES);
    const somme = r.parFamille["a-calculer"] + r.parFamille["montant-fixe"] + r.parFamille["non-calculable"] + r.parFamille.inconnu;
    expect(somme).toBeCloseTo(r.parType["non-calcule"], 6);
    expect(r.parFamille.inconnu).toBe(0);
    expect(r.parFamille["non-calculable"]).toBeGreaterThan(r.parFamille["a-calculer"]);
  });
});
