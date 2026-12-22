import { describe, expect, it } from "vitest";
import { BASELINE, PROGRAMMES, SERVICES } from "../src/data";
import { PRESETS, annonceMesure, comparerAnnonces, getMeasure, project } from "../src/engine";
import { ALLEGEMENTS, ASSURANCE_CHOMAGE } from "../src/engine/measures/_assiettes";
import { emploisParMd } from "../src/engine/measures/allegements-generaux";
import { HYP, ctx, inst } from "./helpers";

const defauts = (id: string) => Object.fromEntries(getMeasure(id).params.map((p) => [p.id, p.defaut]));
const apply = (id: string, params: Record<string, number | string>, k = 10) => getMeasure(id).apply({ ...defauts(id), ...params }, ctx(k));

describe("allègements généraux", () => {
  it("les parts par tranche bouclent et la suppression totale détruit ≈ 980 000 emplois (Bozio-Wasmer)", () => {
    expect(ALLEGEMENTS.tranches.reduce((s, t) => s + t.part, 0)).toBeCloseTo(1, 6);
    const emplois = ALLEGEMENTS.tranches.reduce((s, t, i) => s + t.part * 67 * emploisParMd[i], 0);
    expect(emplois).toBeGreaterThan(880_000);
    expect(emplois).toBeLessThan(1_080_000);
  });
  it("suppression : +75 Md€ statiques, moins les cotisations des emplois perdus ; chômage en hausse", () => {
    const sup = { g1: -100, g2: -100, g3: -100, g4: -100 };
    const statique = apply("allegements-generaux", { ...sup, elasticite: 0 });
    expect(statique.recettes!.cotisations).toBeCloseTo(75, 6);
    const e = apply("allegements-generaux", sup);
    expect(e.recettes!.cotisations).toBeGreaterThan(45);
    expect(e.recettes!.cotisations).toBeLessThan(65);
    expect(e.chomagePts).toBeGreaterThan(2);
  });
  it("neutre par défaut, symétrique en signe", () => {
    expect(apply("allegements-generaux", {}).recettes!.cotisations).toBe(0);
    const plus = apply("allegements-generaux", { g1: 20 });
    expect(plus.recettes!.cotisations).toBeLessThan(0);
    expect(plus.chomagePts).toBeLessThan(0);
  });
});

describe("assurance chômage", () => {
  it("retrouve les chiffrages du CAE (coefficient 0,6 ; plafond 2 500 €)", () => {
    expect(-apply("assurance-chomage", { coefficient: 0.6, modele: "comptable" }).depenses!.chomage!).toBeCloseTo(3.186, 6);
    expect(-apply("assurance-chomage", { coefficient: 0.6, modele: "simule" }).depenses!.chomage!).toBeCloseTo(5.775, 6);
    expect(-apply("assurance-chomage", { plafond: "oui", modele: "comptable" }).depenses!.chomage!).toBeCloseTo(1.144, 6);
    expect(apply("assurance-chomage", {}).depenses!.chomage).toBeCloseTo(0, 9);
    // ruptures conventionnelles : 26 % des 37 Md€ d'allocations (Unédic), chiffrage comptable quel que soit le modèle
    expect(-apply("assurance-chomage", { ruptures: 100, modele: "simule" }).depenses!.chomage!).toBeCloseTo(0.26 * 37, 6);
    expect(ASSURANCE_CHOMAGE.allocations).toBe(37);
  });
  it("règles de juin 2024 (Retailleau) : le calcul retrouve les 4 à 5 Md€ annoncés", () => {
    const m = PROGRAMMES.find((p) => p.id === "retailleau-2027")!.mesures.find((x) => x.uid === "lr27-chomage-regles-2024")!;
    const c = comparerAnnonces(BASELINE, [m], HYP, SERVICES).lignes[0];
    expect(c.simule!).toBeGreaterThan(3.5);
    expect(c.simule!).toBeLessThan(5);
  });
});

describe("emploi public par versant", () => {
  it("le coût d'un poste suit le salaire du versant", () => {
    const f = (versant: string) => apply("fonction-publique", { postes: -100, rampe: 1, versant }).depenses!.fonctionPublique!;
    expect(f("ensemble")).toBeCloseTo(-4.8 * ctx(10).scale, 6);
    expect(f("territoriale")).toBeGreaterThan(f("etat"));
    expect(f("territoriale") / f("ensemble")).toBeCloseTo(2317 / 2742, 6);
  });
});

describe("ventilations Retailleau", () => {
  it("les postes de 56 Md€ (fonctionnement) et 32 Md€ (périmètre) bouclent", () => {
    const m = PROGRAMMES.find((p) => p.id === "retailleau-2027")!.mesures;
    const somme = (uids: string[]) => uids.reduce((s, u) => s + annonceMesure(m.find((x) => x.uid === u)!)!.montant, 0);
    expect(somme(["lr27-departs", "lr27-agences", "lr27-contrats", "lr27-base-zero", "lr27-doublons", "lr27-absenteisme"])).toBeCloseTo(56, 6);
    expect(somme(["lr27-perimetre-prive", "lr27-perimetre-formation", "lr27-enr", "lr27-perimetre-immigration", "lr27-perimetre-cooperation", "lr27-perimetre-culture", "lr27-perimetre-maprimerenov", "lr27-perimetre-emploi", "lr27-perimetre-autres"])).toBeCloseTo(32, 6);
    expect(somme(["lr27-chomage-regles-2024", "lr27-ruptures-conventionnelles", "lr27-chomage-autres", "lr27-aides-70-smic", "lr27-travail-reste"])).toBeCloseTo(30, 6);
  });
});


import { controlerVraisemblance } from "../src/engine";

describe("arrêts maladie, aides aux entreprises, collectivités", () => {
  it("carence de la fonction publique : chiffrage des inspections ; IJ : part non reportée", () => {
    expect(-apply("arrets-maladie", { carenceFP: 3 }, 0).depenses!.fonctionPublique! / ctx(0).scale).toBeCloseTo(0.289, 9);
    expect(-apply("arrets-maladie", { carenceFP: 2 }, 0).depenses!.fonctionPublique! / ctx(0).scale).toBeCloseTo(0.174, 9);
    expect(-apply("arrets-maladie", { baisseIJ: 10, report: 0 }, 0).depenses!.sante! / ctx(0).scale).toBeCloseTo(1.21, 9);
  });
  it("aides : 100 % de tout = 95 Md€ avant rendement, dont les subventions en dépense", () => {
    const e = apply("aides-entreprises", { subventions: 100, fiscales: 100, declassees: 100, rendement: 100, rampe: 1 }, 0);
    expect((-e.depenses!.autres! + e.recettes!.autresImpots!) / ctx(0).scale).toBeCloseTo(95, 9);
  });
  it("collectivités : modération cumulée et DGF nette de compensation", () => {
    const e = apply("collectivites", { moderation: 1, duree: 5 }, 9);
    expect(-e.depenses!.autres! / ctx(9).scale).toBeCloseTo(221.23 * (1 - 0.99 ** 5), 9);
    expect(-apply("collectivites", { dgf: 10 }, 0).depenses!.autres! / ctx(0).scale).toBeCloseTo(5, 9);
  });
});

describe("vraisemblance", () => {
  it("rattache par intitulé, puis par poste ; cumule les mesures d'une même assiette", () => {
    const m = PROGRAMMES.find((p) => p.id === "retailleau-2027")!.mesures;
    const v = controlerVraisemblance(BASELINE, m);
    expect(v.parMesure["lr27-arrets-maladie"].assiette).toBe("ij");
    expect(v.parMesure["lr27-arrets-maladie"].niveau).toBe("a-verifier"); // 4 / 12,1 = 33 %
    const chomage = v.parAssiette.find((a) => a.assiette === "chomage")!;
    expect(chomage.uids).toEqual(expect.arrayContaining(["lr27-chomage-regles-2024", "lr27-chomage-autres"]));
    expect(chomage.annonce).toBeCloseTo(6.6, 6);
    // ruptures conventionnelles : 7,5 Md€ sur ≈ 9,6 Md€ d'allocations (Unédic) → peu plausible
    expect(v.parMesure["lr27-ruptures-conventionnelles"].assiette).toBe("ruptures");
    expect(v.parMesure["lr27-ruptures-conventionnelles"].niveau).toBe("peu-plausible");
  });
  it("une hausse de dépense ou une mesure sans assiette identifiable n'est pas contrôlée", () => {
    const v = controlerVraisemblance(BASELINE, [inst("depense-ciblee", { montant: 5, poste: "chomage" }), inst("recette-ciblee", { montant: 5, poste: "autresImpots" })]);
    expect(Object.keys(v.parMesure)).toHaveLength(0);
  });
  it("une économie non ventilée n'est pas rattachée aux assiettes citées dans son intitulé (Lisnard : « agences »)", () => {
    const m = PROGRAMMES.find((p) => p.id === "lisnard-2027")!.mesures;
    const v = controlerVraisemblance(BASELINE, m);
    expect(v.parMesure["ln27-economies-non-ventilees"]).toBeUndefined();
    expect(v.parAssiette.find((a) => a.assiette === "operateurs")?.uids).toEqual(["ln27-agences"]);
  });
});

import { LOI_2010, LOI_2023, ecartRetraites } from "../src/engine/measures/_retraites";

describe("retraites par génération", () => {
  it("calage : la réforme de 2023 rapporte ≈ 17,7 Md€ de pensions en 2030 (chiffrage gouvernemental)", () => {
    const e = ecartRetraites(LOI_2010, LOI_2023, 2030, 2023.67, 0.025);
    expect(-e.pensions).toBeGreaterThan(16);
    expect(-e.pensions).toBeLessThan(19.5);
  });
  it("neutre par défaut ; retour à 62 ans : 8 à 11 Md€ dès 2027 (Montaigne : 8,2)", () => {
    expect(apply("retraites", {}, 3).depenses!.retraites).toBeCloseTo(0, 9);
    const r62 = apply("retraites", { age: 62 }, 0);
    expect(r62.depenses!.retraites! / ctx(0).scale).toBeGreaterThan(8);
    expect(r62.depenses!.retraites! / ctx(0).scale).toBeLessThan(11);
    expect(r62.recettes!.cotisations).toBeLessThan(0); // moins d'actifs
  });
  it("une hausse progressive monte en charge génération par génération", () => {
    const a = (k: number) => -apply("retraites", { age: 65 }, k).depenses!.retraites! / ctx(k).scale;
    expect(a(0)).toBeCloseTo(0, 9); // les générations 1964-1968 suivent déjà la hausse de 2023
    expect(a(6)).toBeGreaterThan(0);
    expect(a(6)).toBeLessThan(a(10));
  });
});

describe("retraites : décote et plancher de trimestres", () => {
  const solde = (p: Record<string, number | string>, k: number) => {
    const e = apply("retraites", p, k);
    return -(e.depenses!.retraites! + e.depenses!.social!) + e.recettes!.cotisations!;
  };
  it("neutres par défaut : décote de 5 % et aucun plancher redonnent la loi actuelle", () => {
    expect(solde({ decote: 5, plancher: 0 }, 5)).toBeCloseTo(0, 9);
  });
  it("une décote plus forte économise, d'autant plus que les générations concernées s'accumulent", () => {
    const a = solde({ decote: 10 }, 2), b = solde({ decote: 10 }, 10);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThan(5); // seuls ≈ 11 % des retraités partent avec une décote
  });
  it("RN : plancher de 160 trimestres à 62 ans, économie faible et positive, croissante avec le plancher", () => {
    const sans = solde({ age: 62 }, 5);
    const p160 = solde({ age: 62, plancher: 160 }, 5) - sans;
    const p166 = solde({ age: 62, plancher: 166 }, 5) - sans;
    expect(p160).toBeGreaterThan(0);
    expect(p160).toBeLessThan(2);
    expect(p166).toBeGreaterThan(p160);
  });
  it("carrières longues (RN 2027, Le Pen 2022) : ramenées à 0, car comprises dans le retour à 62 ans", () => {
    const rn = PROGRAMMES.find((p) => p.id === "rn-2027")!.mesures;
    const mlp = PROGRAMMES.find((p) => p.id === "lepen-2022")!.mesures;
    for (const m of [rn.find((x) => x.uid === "rn27-carrieres-longues")!, mlp.find((x) => x.uid === "mlp22-carrieres-longues")!]) {
      expect(m.params.montant).toBe(0);
      expect(m.chiffrage).toBeUndefined(); // ni « à calculer » ni montant repris : effet déjà calculé par le module retraites
      expect(m.annonce).toBeUndefined(); // le chiffrage du candidat est compris dans celui de la ligne retraites
    }
    expect(rn.find((m) => m.uid === "rn27-retraite-62")!.params.plancher).toBe(160);
  });
});

describe("modules sur assiette : cotisation, TICPE, transferts", () => {
  it("cotisation de 1 % : 1 % de la masse salariale privée (739 Md€)", () => {
    expect(apply("cotisation-salaires", { taux: 1 }, 0).recettes!.cotisations! / ctx(0).scale).toBeCloseTo(7.391, 6);
    expect(apply("cotisation-salaires", { taux: 1, partPublique: 0 }, 0).recettes!.cotisations).toBeCloseTo(0, 9);
  });
  it("TICPE au niveau de 2017 : ≈ 2,5 Md€ d'accise et ≈ 0,3 Md€ de TVA en moins (volumes DGEC 2025)", () => {
    const e = apply("ticpe-carburants", { tarifGazole: 54.42, tarifEssence: 64.28 }, 0);
    const accise = -(6.33 * 31.584 + 3.22 * 14.664) / 100;
    expect(e.recettes!.autresImpots! / ctx(0).scale).toBeCloseTo(accise, 6);
    expect(e.recettes!.tva! / ctx(0).scale).toBeCloseTo(accise * 0.2 * 0.6, 6);
    expect(apply("ticpe-carburants", {}, 0).recettes!.autresImpots).toBeCloseTo(0, 9);
  });
  it("kérosène des vols intérieurs : 1,5 Mt de CO₂ ≈ 0,59 Mm³, ≈ 0,43 Md€ au tarif de 72,56 €/hl, sans TVA", () => {
    const e = apply("ticpe-carburants", { kerosene: 100 }, 0);
    expect(e.recettes!.autresImpots! / ctx(0).scale).toBeCloseTo((1.5 / 3.16 / 0.8) * 0.7256, 9);
    expect(e.recettes!.autresImpots! / ctx(0).scale).toBeCloseTo(0.43, 2);
    expect(e.recettes!.tva).toBeCloseTo(0, 9);
  });
  it("taxe de 14 % sur les transferts : 14 % de 11,2 Md€, moins l'évitement", () => {
    expect(apply("taxe-transferts", { taux: 14 }, 0).recettes!.autresImpots! / ctx(0).scale).toBeCloseTo(0.14 * 11.22 * 0.7, 6);
  });
  it("CVAE relevée : un taux négatif ajoute de la CVAE et retire 20 % en impôt sur les sociétés", () => {
    const e = apply("impots-production", { cvae: -100 }, 0);
    expect(e.recettes!.autresImpots! / ctx(0).scale).toBeCloseTo(3.7, 6);
    expect(e.recettes!.is! / ctx(0).scale).toBeCloseTo(-0.74, 6);
  });
});

describe("rachats d'actions", () => {
  it("taxe actuelle neutre ; assiette et réaction des entreprises", () => {
    expect(apply("rachats-actions", {}).recettes!.autresImpots).toBeCloseTo(0, 9);
    const s = ctx(10).scale;
    // doublement du taux sur l'assiette actuelle, sans réaction : + 8 % × 4,46 Md€
    expect(apply("rachats-actions", { taux: 16, elasticite: 0 }).recettes!.autresImpots! / s).toBeCloseTo(0.08 * 0.2973 * 1.2 / 0.08, 6);
    // 8 % de la valeur de marché (34,8 Md€) moins la taxe actuelle
    expect(apply("rachats-actions", { taux: 8, assiette: "marche", elasticite: 0 }).recettes!.autresImpots! / s).toBeCloseTo(0.08 * 34.8 - 0.35676, 4);
    // une taxe lourde fait cesser les rachats : on perd la taxe actuelle
    expect(apply("rachats-actions", { taux: 30, assiette: "marche", elasticite: 10 }).recettes!.autresImpots! / s).toBeCloseTo(-0.35676, 4);
    expect(apply("rachats-actions", { taux: 30, assiette: "marche", duree: 1 }, 1).recettes?.autresImpots ?? 0).toBe(0);
  });
});

describe("aides au logement", () => {
  it("variation en % des 16,5 Md€", () => {
    expect(apply("aides-logement", { variation: 10 }).depenses!.social! / ctx(10).scale).toBeCloseTo(1.65, 9);
    expect(apply("aides-logement", {}).depenses!.social).toBeCloseTo(0, 9);
  });
});

describe("opérateurs de l'État", () => {
  it("fonctions support 20 % = 540 M€ ; moyens 8 % = 2,2 Md€ (Sénat)", () => {
    const s = ctx(10).scale;
    expect(-apply("operateurs", { support: 20 }).depenses!.autres! / s).toBeCloseTo(0.54, 9);
    expect(-apply("operateurs", { moyens: 8 }).depenses!.autres! / s).toBeCloseTo(2.2, 9);
  });
});

describe("soutien aux ENR", () => {
  it("contrats en cours : 5,31 Md€ (CRE 2025) ; nouveaux projets : croissance évitée cumulée", () => {
    const s = (k: number) => ctx(k).scale;
    expect(-apply("soutien-enr", { part: 100, perimetre: "tous" }, 4).depenses!.autres! / s(4)).toBeCloseTo(5.313, 3);
    expect(-apply("soutien-enr", { part: 100, perimetre: "nouveaux" }, 0).depenses!.autres! / s(0)).toBeCloseTo(1.09875, 5);
    expect(-apply("soutien-enr", { part: 100, perimetre: "nouveaux" }, 4).depenses!.autres! / s(4)).toBeCloseTo(5 * 1.09875, 5);
    expect(-apply("soutien-enr", { part: 100, perimetre: "nouveaux" }, 20).depenses!.autres! / s(20)).toBeCloseTo(10 * 1.09875, 5);
  });
});

describe("aide au développement", () => {
  it("mission 3,57 Md€ et reste de l'APD (12,9 − 3,57)", () => {
    const s = ctx(10).scale;
    expect(-apply("aide-developpement", { mission: 100 }).depenses!.aideInternationale! / s).toBeCloseTo(3.57, 9);
    expect(-apply("aide-developpement", { reste: 100 }).depenses!.aideInternationale! / s).toBeCloseTo(12.9 - 3.57, 9);
  });
});

describe("MaPrimeRénov'", () => {
  it("dotation de l'État à l'Anah ≈ 1,42 Md€ ; les annonces qui la dépassent sont signalées", () => {
    expect(-apply("maprimerenov", { baisse: 100 }).depenses!.autres! / ctx(10).scale).toBeCloseTo(1.417, 9);
    const m = PROGRAMMES.find((p) => p.id === "rn-2027")!.mesures;
    const v = controlerVraisemblance(BASELINE, m);
    expect(v.parMesure["rn27-remplacement-de-maprimerenov-par-100-ren"].assiette).toBe("anah");
    expect(v.parMesure["rn27-remplacement-de-maprimerenov-par-100-ren"].niveau).toBe("impossible"); // 5,1 Md€ pour 1,42 de dotation
  });
});

describe("TTF", () => {
  it("taux actuel neutre ; doublement sans réaction = + 3 Md€ ; réaction des volumes", () => {
    const s = ctx(10).scale;
    expect(apply("ttf", {}).recettes!.autresImpots).toBeCloseTo(0, 9);
    expect(apply("ttf", { taux: 0.8, elasticite: 0 }).recettes!.autresImpots! / s).toBeCloseTo(3, 9);
    expect(apply("ttf", { taux: 0.8, elasticite: 7 }).recettes!.autresImpots! / s).toBeCloseTo(6 * 0.72 - 3, 9);
  });
});

describe("capital versé aux jeunes", () => {
  it("1 000 € par naissance = 0,644 Md€ (Insee 2025)", () => {
    const s = ctx(10).scale;
    expect(apply("capital-jeunes", { montant: 1000 }).depenses!.social! / s).toBeCloseTo(0.643905, 9);
    expect(apply("capital-jeunes", { montant: 500, beneficiaires: "autre", effectif: 700 }).depenses!.social! / s).toBeCloseTo(0.35, 9);
  });
});

describe("tva-produits (TVA par classe de produits)", () => {
  const s = ctx(10).scale;
  const tva = (params: Record<string, number | string>) => apply("tva-produits", { elasticite: 0, ...params }).recettes!.tva! / s;
  it("taux nul sur l'alimentation : ≈ 8,1 Md€ (assiette Insee 2024 × 83 % au taux réduit, cohérent avec les 7 Md€ du CPO en 2021)", () => {
    const base = (187.5413 * 0.83) / 1.055;
    expect(tva({ classe: "alimentation", taux: 0 })).toBeCloseTo(-base * 0.055, 9);
    expect(tva({ classe: "alimentation", taux: 0 })).toBeGreaterThan(-8.2);
    expect(tva({ classe: "alimentation", taux: 0 })).toBeLessThan(-8.0);
  });
  it("taux inchangé : aucun effet, quelle que soit la classe", () => {
    expect(tva({ classe: "alimentation", taux: 5.5, elasticite: 1 })).toBeCloseTo(0, 9);
    expect(tva({ classe: "bijouterie", taux: 20, elasticite: 2 })).toBeCloseTo(0, 9);
  });
  it("luxe à 33 % : la hausse du prix fait baisser le volume, la recette croît moins que le taux", () => {
    const ht = 9.5457 / 1.2;
    const sans = tva({ classe: "bijouterie", taux: 33 });
    expect(sans).toBeCloseTo(ht * 0.13, 9);
    const avec = tva({ classe: "bijouterie", taux: 33, elasticite: 1.5 });
    expect(avec).toBeLessThan(sans);
    expect(avec).toBeGreaterThan(0);
  });
  it("répercussion partielle : une baisse absorbée par les marges relève le prix hors taxe, la perte de recette est plus faible", () => {
    const totale = tva({ classe: "restauration", taux: 5.5 });
    const moitie = tva({ classe: "restauration", taux: 5.5, repercussion: 50 });
    expect(totale).toBeLessThan(moitie);
    expect(moitie).toBeLessThan(0);
  });
  it("part et classe « autre »", () => {
    expect(tva({ classe: "alimentation", taux: 0, part: 50 })).toBeCloseTo(tva({ classe: "alimentation", taux: 0 }) / 2, 9);
    expect(tva({ classe: "autre", consommation: 12, tauxActuel: 20, taux: 10 })).toBeCloseTo(-1, 9);
  });
});

describe("plafond des postes (moteur)", () => {
  const proj = (mesures: Parameters<typeof project>[1]["mesures"]) => project(BASELINE, { mesures, hyp: PRESETS.central }, 10);
  const dc = (uid: string, montant: number, poste: string) => ({ ...inst("depense-ciblee", { montant, poste, rampe: 1 }), uid });
  it("une baisse ne fait pas passer un poste sous zéro, et elle est signalée", () => {
    const y = proj([dc("a", -250, "ukraine")]).annees[5];
    expect(y.detailDepenses.ukraine).toBeCloseTo(0, 9);
    expect(y.plafonnements).toHaveLength(1);
    expect(y.plafonnements[0].uids).toEqual(["a"]);
  });
  it("le plafond porte sur le cumul des mesures, réduites au prorata", () => {
    const y = proj([dc("a", -1.5, "ukraine"), dc("b", -1.5, "ukraine")]).annees[5];
    expect(y.detailDepenses.ukraine).toBeCloseTo(0, 9);
    expect(y.effetMesures.a).toBeCloseTo(y.effetMesures.b, 9);
    expect(y.plafonnements[0].uids.sort()).toEqual(["a", "b"]);
  });
  it("une hausse sur le même poste augmente ce qui peut être réduit", () => {
    const y = proj([dc("a", -3, "ukraine"), dc("b", 2, "ukraine")]).annees[5];
    expect(y.plafonnements).toHaveLength(0);
  });
  it("recettes : une baisse d'IS ne dépasse pas l'IS", () => {
    const y = proj([{ ...inst("recette-ciblee", { montant: -100, poste: "is" }), uid: "r" }]).annees[5];
    expect(y.detailRecettes.is).toBeCloseTo(0, 6);
    expect(y.plafonnements[0].nature).toBe("recette");
  });
  it("social et fonction publique sont plafonnés avec « autres », qui les contient", () => {
    expect(proj([dc("a", -5, "social")]).annees[5].plafonnements).toHaveLength(0);
  });
  it("aucun programme publié n'est plafonné", () => {
    for (const p of PROGRAMMES) {
      const a = proj(p.mesures).annees.flatMap((y) => y.plafonnements);
      expect(a, p.id).toHaveLength(0);
    }
  });
});

import { LOI_REFERENCE, LOI_SUSPENSION } from "../src/engine/measures/_retraites";

describe("retraites : législation de référence (suspension, LFSS 2026)", () => {
  it("reprend le tableau 1.4 du COR (juin 2026) : âges et trimestres après suspension", () => {
    expect(LOI_REFERENCE).toBe(LOI_SUSPENSION);
    expect([1963, 1964, 1966, 1967, 1968, 1969].map((g) => LOI_SUSPENSION.aod(g))).toEqual([62.75, 62.75, 63.25, 63.5, 63.75, 64]);
    expect(LOI_SUSPENSION.aod(1965)).toBeCloseTo(62.9375, 6); // ¼ à 62,75 (janvier-mars), ¾ à 63
    expect([1963, 1964, 1966].map((g) => LOI_SUSPENSION.duree(g))).toEqual([170, 171 - 1, 172]);
    expect(LOI_SUSPENSION.duree(1965)).toBeCloseTo(170.75, 6);
  });
  it("loi de 2023 telle que votée : 169, 169, 170, 171 puis 172 trimestres (1961 à 1965)", () => {
    expect([1961, 1962, 1963, 1964, 1965, 1970].map((g) => LOI_2023.duree(g))).toEqual([169, 169, 170, 171, 172, 172]);
  });
  it("un retour à 62 ans coûte moins cher face à la suspension que face à la loi de 2023", () => {
    const vs2023 = ecartRetraites(LOI_2023, { ...LOI_2023, aod: () => 62 }, 2028, 2027, 0.025).pensions;
    const vsSusp = ecartRetraites(LOI_SUSPENSION, { ...LOI_SUSPENSION, aod: () => 62 }, 2028, 2027, 0.025).pensions;
    expect(vsSusp).toBeGreaterThan(0);
    expect(vsSusp).toBeLessThan(vs2023);
  });
});

import { MASSE_SALARIALE_PRIVEE, SUCCESSIONS } from "../src/engine/measures/_assiettes";

describe("leviers du lot 2 de la veille (21/12/2026)", () => {
  it("cotisation dans la limite du plafond de la Sécurité sociale : part sous plafond de la masse salariale", () => {
    const m = getMeasure("cotisation-salaires")!;
    const tot = m.apply({ taux: 1, assiette: "totale", partPublique: 100, rampe: 1 }, ctx()).recettes!.cotisations!;
    const pla = m.apply({ taux: 1, assiette: "plafonnee", partPublique: 100, rampe: 1 }, ctx()).recettes!.cotisations!;
    expect(tot).toBeCloseTo(MASSE_SALARIALE_PRIVEE.montant / 100, 6);
    expect(pla / tot).toBeCloseTo(MASSE_SALARIALE_PRIVEE.partSousPlafond, 6);
  });
  it("successions en ligne directe exonérées : part des enfants dans les droits de succession, sans évitement", () => {
    const m = getMeasure("droits-succession")!;
    const r = m.apply({ cible: "top1", tauxEffectif: 0, assiette: "aucun", ligneDirecte: "exonerees", flux: 400, evitement: 25, rampe: 1 }, ctx()).recettes!.autresImpots!;
    expect(r).toBeCloseTo(-SUCCESSIONS.successions * SUCCESSIONS.partLigneDirecte, 6);
    expect(r).toBeCloseTo(-8.53, 1);
  });
  it("un montant estimé par le simulateur n'est pas repris comme montant annoncé", () => {
    const base = inst("depense-ciblee", { montant: -3.7, poste: "social" });
    expect(annonceMesure(base)?.montant).toBeCloseTo(3.7, 6);
    expect(annonceMesure({ ...base, montantEstime: true })).toBeNull();
    const estimes = PROGRAMMES.flatMap((p) => p.mesures.filter((x) => x.montantEstime)).map((x) => x.uid).sort();
    expect(estimes).toEqual(["attal27-defense", "ep27-rsa", "lfi27-aah-smic", "lfi27-aspa-seuil", "ln27-dmto"]);
  });
});

describe("annulation ou gel de la dette", () => {
  const run = (params?: Record<string, number | string>) =>
    project(BASELINE, { mesures: params ? [inst("dette-annulation", params)] : [], hyp: PRESETS.central }, 25, SERVICES);
  const an = (r: ReturnType<typeof run>, a: number) => r.annees.find((x) => x.annee === a)!;
  const ref = run();
  it("gel en dette perpétuelle : la dette au sens de Maastricht ne baisse pas ; sans prime et retour 100 %, effet quasi nul", () => {
    const r = run({ forme: "perpetuelle", cible: "banqueCentrale", part: 100, prime: 0, retour: 100 });
    expect(an(r, 2027).stockFlux).toBeCloseTo(an(ref, 2027).stockFlux, 6);
    expect(Math.abs(an(r, 2032).solde - an(ref, 2032).solde)).toBeLessThan(3);
    // Sans retour vers l'État, l'économie d'intérêts est entière.
    const r0 = run({ forme: "perpetuelle", cible: "banqueCentrale", part: 100, prime: 0, retour: 0 });
    expect(an(r0, 2027).interets - an(ref, 2027).interets).toBeLessThan(-10);
  });
  it("annulation : la dette baisse de l'encours visé par l'ajustement stock-flux, l'année de l'opération", () => {
    const r = run({ forme: "annulation", cible: "banqueCentrale", part: 50, encours: 400, prime: 0 });
    expect(an(r, 2027).stockFlux - an(ref, 2027).stockFlux).toBeCloseTo(-200, 6);
    expect(an(r, 2028).stockFlux).toBeCloseTo(an(ref, 2028).stockFlux, 6);
  });
  it("la prime de risque renchérit les intérêts et décroît sur sa durée", () => {
    const m = getMeasure("dette-annulation")!;
    const p = { forme: "perpetuelle", cible: "banqueCentrale", part: 100, annee: 2027, encours: 488, retour: 100, prime: 0.5, dureePrime: 5 };
    expect(m.apply(p, ctx(0)).dette!.primeRisque).toBeCloseTo(0.5, 6);
    expect(m.apply(p, ctx(4)).dette!.primeRisque).toBeCloseTo(0.1, 6);
    expect(m.apply(p, ctx(5)).dette!.primeRisque).toBeCloseTo(0, 6);
    const avec = run({ forme: "perpetuelle", cible: "banqueCentrale", part: 100, prime: 0.5 });
    const sans = run({ forme: "perpetuelle", cible: "banqueCentrale", part: 100, prime: 0 });
    expect(an(avec, 2032).interets).toBeGreaterThan(an(sans, 2032).interets);
  });
  it("décote sur toute la dette : annulation, prime de Cruces et Trebesch (0,0675 pt par point de décote la 1re année)", () => {
    const m = getMeasure("dette-annulation")!;
    const e = m.apply({ forme: "perpetuelle", cible: "toute", part: 20, annee: 2027, encours: 488, retour: 100, prime: 0, dureePrime: 5 }, { ...ctx(0), dettePrecedente: 3600, tauxApparentPrecedent: 0.025 });
    expect(e.dette!.annulee).toBeCloseTo(720, 6);
    expect(e.dette!.sansInteret).toBe(0);
    expect(e.dette!.primeRisque).toBeCloseTo(1.35, 6);
  });
});
