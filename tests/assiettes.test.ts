import { describe, expect, it } from "vitest";
import { BASELINE, PROGRAMMES, SERVICES } from "../src/data";
import { PRESETS, annonceMesure, comparerAnnonces, getMeasure, resolveParams, typeChiffre } from "../src/engine";
import type { MeasureInstance, YearContext } from "../src/engine";
import { foyersAuDessus, patrimoineAuDessus, PRODUCTION, NICHES } from "../src/engine/measures/_assiettes";

const ctx = (k = 4): YearContext => ({ annee: 2031, k, scale: 1, inflation: 0.02, hyp: PRESETS.central, baseRecettes: {} as never, baseDepenses: {} as never });
const inst = (template: string, params: MeasureInstance["params"]): MeasureInstance => ({ uid: "t", template, label: template, enabled: true, params });
/** Effet total sur les recettes (Md€ de 2025), à pleine charge. */
const effet = (template: string, params: MeasureInstance["params"], k = 4) =>
  Object.values(getMeasure(template).apply(resolveParams(inst(template, params)), ctx(k)).recettes ?? {}).reduce((a, b) => a + (b ?? 0), 0);

describe("assiette des hauts patrimoines", () => {
  it("retrouve ses points d'appui publics", () => {
    expect(foyersAuDessus(1.65)).toBeCloseTo(358_196, 0);
    expect(foyersAuDessus(100)).toBeCloseTo(1_800, 6);
    expect(patrimoineAuDessus(100) / 1000).toBeCloseTo(1380, 0);
    // les 500 premières fortunes ≈ 1 200 Md€ (Challenges) : à ±10 %
    const w500 = 100 * (1800 / 500) ** (1 / 1.15);
    expect(patrimoineAuDessus(w500) / 1000).toBeGreaterThan(1080);
    expect(patrimoineAuDessus(w500) / 1000).toBeLessThan(1320);
  });
  it("taxe Zucman : ≈25 Md€ statiques (haut de la fourchette de Zucman), moitié après évitement par défaut", () => {
    expect(effet("impot-patrimoine", { taux: 2, evitement: 0 })).toBeCloseTo(24.84, 1);
    expect(effet("impot-patrimoine", { taux: 2 })).toBeCloseTo(12.42, 1);
  });
  it("barème ISF : retrouve le rendement 2017 (4,2 Md€ ⇒ 5,3 Md€ de 2025), et le remplacement de l'IFI", () => {
    expect(effet("impot-patrimoine", { forme: "isf", evitement: 0 })).toBeCloseTo(4.2 * 1.27, 6);
    expect(effet("impot-patrimoine", { forme: "isf", evitement: 0, remplaceIFI: "oui" })).toBeCloseTo(4.2 * 1.27 - 2.3, 6);
  });
  it("une recette de patrimoine croît avec le taux et décroît avec le seuil", () => {
    expect(effet("impot-patrimoine", { taux: 3 })).toBeGreaterThan(effet("impot-patrimoine", { taux: 2 }));
    expect(effet("impot-patrimoine", { taux: 2, seuil: 500 })).toBeLessThan(effet("impot-patrimoine", { taux: 2, seuil: 100 }));
    expect(effet("impot-patrimoine", { taux: 2, duree: 1 }, 1)).toBe(0);
  });
});

describe("impôts de production, successions, niches, CSG", () => {
  it("impôts de production : produit 2025 moins le retour en IS, et garde-fou sur l'assiette", () => {
    expect(effet("impots-production", { cvae: 100 })).toBeCloseTo(-PRODUCTION.cvae * 0.8, 9);
    const max = PRODUCTION.total - PRODUCTION.cvae - PRODUCTION.cfe - PRODUCTION.c3s;
    expect(effet("impots-production", { autres: 1000, retourIS: 0 })).toBeCloseTo(-max, 9);
  });
  it("successions : taux effectif actuel = aucun effet ; hausse sur le 1 % ≈ 0,8 Md€ par point", () => {
    expect(effet("droits-succession", { tauxEffectif: 5 })).toBe(0);
    const a = effet("droits-succession", { tauxEffectif: 30, evitement: 0 });
    const b = effet("droits-succession", { tauxEffectif: 31, evitement: 0 });
    expect(b - a).toBeCloseTo(400 * (0.133 + 0.063) * 0.01, 9);
  });
  it("niches : tout supprimer rapporte le total publié, moins les niches réglées par un autre module", () => {
    const tout = Object.fromEntries([...NICHES.liste.map((n) => [n.id, 100]), ["autres", 100], ["rendement", 100]]);
    const ailleurs = NICHES.ailleurs.reduce((s, n) => s + n.montant, 0);
    expect(ailleurs).toBeCloseTo(8.9, 9);
    expect(effet("niches-fiscales", tout)).toBeCloseTo(NICHES.total - ailleurs, 9);
  });
  it("niches : restauration et abattement sur les pensions ne se règlent plus ici (doublons), le bloc « autres » est inchangé", () => {
    const ids: string[] = NICHES.liste.map((n) => n.id);
    expect(ids).not.toContain("tvaRestauration");
    expect(ids).not.toContain("abattementPensions");
    // 88,3 − 7 niches nommées (31,15) − 8,9 réglées ailleurs = 48,25 Md€ (CIR et pacte Dutreil au PLF 2026, prévision 2026)
    expect(effet("niches-fiscales", { autres: 100, rendement: 100, rampe: 1 })).toBeCloseTo(48.25, 9);
  });
  it("CSG : 1 point sur toutes les assiettes ≈ 18 Md€ (Fipeco)", () => {
    expect(effet("csg-taux", { activite: 1, remplacement: 1, capital: 1, retourIR: 0 })).toBeCloseTo(18, 0);
  });
});

describe("annonces : nature du chiffre simulé", () => {
  it("plus aucune hausse d'impôt sur le patrimoine, les successions, la production ou les niches n'est reprise sans calcul (non calculé)", () => {
    for (const p of PROGRAMMES) for (const m of p.mesures) {
      if (m.template !== "recette-ciblee" || Number(m.params.montant) <= 0) continue; // une baisse d'impôt peut rester saisie
      expect(m.label, `${p.id}/${m.uid}`).not.toMatch(/Zucman|ISF|fortune|succession|héritage|impôts? de production|CVAE|niches fiscales|CSG/i);
    }
  });
  it("une mesure reconstituée retrouve l'annonce avant comportements, à 5 % près", () => {
    for (const p of PROGRAMMES) for (const m of p.mesures) {
      if (m.parametres !== "reconstitues" || !m.annonce) continue;
      const sansComportement = { ...m.params, evitement: 0, rendement: 100, retourIS: 0, retourIR: 0, elasticite: 0 };
      const c = comparerAnnonces(BASELINE, [{ ...m, params: sansComportement }], PRESETS.central, SERVICES);
      expect(c.lignes[0].simule! / m.annonce.montant, `${p.id}/${m.uid}`).toBeGreaterThan(0.95);
      expect(c.lignes[0].simule! / m.annonce.montant, `${p.id}/${m.uid}`).toBeLessThan(1.05);
    }
  });
  it("typage et total des seules mesures calculées", () => {
    expect(typeChiffre(inst("recette-ciblee", { montant: 1 }))).toBe("non-calcule");
    expect(typeChiffre(inst("recette-ciblee", { montant: 0, coutUnitaire: 1000, effectif: 50 }))).toBe("calcule");
    expect(typeChiffre(inst("impot-patrimoine", {}))).toBe("calcule");
    expect(typeChiffre({ ...inst("droits-succession", {}), parametres: "reconstitues" })).toBe("reconstitue");
    const lfi = PROGRAMMES.find((p) => p.id === "lfi-2027")!;
    const c = comparerAnnonces(BASELINE, lfi.mesures, PRESETS.central, SERVICES);
    expect(c.lignes.find((l) => l.uid === "lfi27-zucman")!.type).toBe("calcule");
    expect(Math.abs(c.totalAnnonceCalcule)).toBeGreaterThan(0);
  });
});

describe("programmes ventilés : cohérence avec les totaux publiés", () => {
  const annonces = (id: string, filtre: (m: MeasureInstance) => boolean) =>
    PROGRAMMES.find((p) => p.id === id)!.mesures.filter((m) => m.enabled && filtre(m)).reduce((s, m) => s + (annonceMesure(m)?.montant ?? 0), 0);
  it("RN : les lignes du contre-budget 2027 retrouvent son solde de +71,6 Md€ (hors 1,1 Md€ net de retraites, compté ailleurs)", () => {
    const pdf = (m: MeasureInstance) => (m.source?.url ?? "").includes("GRN-CONTRE-BUDGET-2027");
    // Prestations réservées aux étrangers (−7,5) : ligne du contre-budget, désactivée par défaut (censure constitutionnelle de 2024).
    const horsDefaut = annonceMesure(PROGRAMMES.find((p) => p.id === "rn-2027")!.mesures.find((m) => m.uid === "rn27-prestations-de-solidarite-reservees-aux-")!)!.montant;
    expect(annonces("rn-2027", pdf) + horsDefaut).toBeCloseTo(71.626 - (3 - 1.9), 2);
  });
  it("Retailleau : 197 Md€ = économies ventilées (fiches presse 3 à 12) + 51 rendus (fiche 14)", () => {
    const eco = annonces("retailleau-2027", (m) => (annonceMesure(m)?.montant ?? 0) > 0 && m.uid !== "lr27-ia-budget");
    const rendus = annonces("retailleau-2027", (m) => (annonceMesure(m)?.montant ?? 0) < 0 && m.template !== "depense-ciblee");
    expect(eco).toBeCloseTo(197, 6);
    // Fiche 14 : 51 Md€ rendus, dont « près de 15 » d'impôts de production ; la ventilation officielle (C3S 5,3, CVAE 4,3,
    // forfait social 2,8, part industrielle de la CFE 1,9) en fait 14,3, d'où 0,7 Md€ de moins.
    expect(rendus).toBeCloseTo(-51 + 0.7, 6);
  });
});

describe("modèles génériques : coût unitaire × effectif", () => {
  const dep = (params: MeasureInstance["params"]) =>
    Object.values(getMeasure("depense-ciblee").apply(resolveParams(inst("depense-ciblee", params)), ctx(0)).depenses ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  it("dépense : 800 € × 400 000 bénéficiaires = 0,32 Md€, ajouté au montant saisi", () => {
    expect(dep({ coutUnitaire: 800, effectif: 400, poste: "autres" })).toBeCloseTo(0.32, 9);
    expect(dep({ montant: 1, coutUnitaire: 800, effectif: 400, poste: "autres" })).toBeCloseTo(1.32, 9);
  });
  it("impôt : 1 000 € × 50 000 redevables = 0,05 Md€ ; sans effectif, le montant saisi seul compte", () => {
    const sans = effet("recette-ciblee", { montant: 0, coutUnitaire: 1000, poste: "autresImpots" }, 0);
    expect(sans).toBe(0);
    const avec = effet("recette-ciblee", { montant: 0, coutUnitaire: 1000, effectif: 50, poste: "autresImpots" }, 0);
    expect(avec).toBeGreaterThan(0);
    expect(avec).toBeLessThanOrEqual(0.05 + 1e-12); // réduit par la part des recettes nouvelles réellement perçue
  });
  it("en mode unitaire, le montant (0) n'est pas pris pour le chiffre annoncé", () => {
    expect(annonceMesure(inst("depense-ciblee", { montant: 0, coutUnitaire: 800, effectif: 400 }))).toBeNull();
    expect(annonceMesure(inst("depense-ciblee", { montant: 2 }))!.montant).toBe(-2);
  });
});
