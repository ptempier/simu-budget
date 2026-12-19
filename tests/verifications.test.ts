import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CLASSES, VERIFICATEURS, aExaminer, apresCalage, compter, contientSiren, fichierVerificationSchema, independant, libelleOrigine,
  apresSeules, lignesVerdict, prioritaires, type Comparaison, type NomVerificateur,
} from "../src/ui/verifications";
import { VueVerification, ecartPct } from "../src/ui/components/VerificationsPanel";

// Fichiers publics écrits par les vérificateurs (scripts/verification_commun.py, ecrire(publique=…)).
const lire = (nom: NomVerificateur) => JSON.parse(readFileSync(`public/verifications/${nom}.json`, "utf8"));
const fichiers = Object.fromEntries(VERIFICATEURS.map((v) => [v.id, fichierVerificationSchema.parse(lire(v.id))]));

describe("fichiers publics des vérificateurs", () => {
  it("respectent le schéma ; les résumés recomptent bien les comparaisons", () => {
    for (const v of VERIFICATEURS) {
      const f = fichiers[v.id];
      expect(compter(f.comparaisons), v.id).toEqual(f.resume);
      expect(compter(f.comparaisons.filter(independant)), v.id).toEqual(f.resume_independants);
    }
  });
  it("entreprises : sources INPI citées, date des données, aucun SIREN ni bilan individuel", () => {
    const brut = lire("entreprises");
    expect(brut.source).toContain("INPI, comptes annuels du RNE");
    expect(brut.donnees).toMatch(/\d{4}/);
    expect(brut).not.toHaveProperty("anomalies");
    expect(brut).not.toHaveProperty("fiabilite_cases");
    for (const v of VERIFICATEURS) expect(contientSiren(lire(v.id)), v.id).toBe(false);
  });
  it("le détecteur de SIREN voit les clés, les textes et les entiers, pas les décimaux", () => {
    expect(contientSiren({ a: [{ b: "société 552081317" }] })).toBe(true);
    expect(contientSiren({ "552081317": 1 })).toBe(true);
    expect(contientSiren([552081317])).toBe(true);
    expect(contientSiren({ base: 2344094.245045224, texte: "1234567890 et 12345678" })).toBe(false);
  });
  it("population : verdict sans calage, lignes « après calage » rattachées à leur ligne et jamais dans le verdict", () => {
    const f = fichiers.population;
    const v = lignesVerdict(f.comparaisons);
    expect(v.every(({ l }) => !apresCalage(l))).toBe(true);
    expect(v.filter((x) => x.apres).length + apresSeules(f.comparaisons).length).toBe(f.comparaisons.filter(apresCalage).length);
    expect(f.comparaisons.filter(apresCalage).every((l) => !independant(l))).toBe(true);
  });
});

describe("règles d'affichage", () => {
  const l = (x: Partial<Comparaison>): Comparaison => ({
    famille: "F", indicateur: "i", case: "c", base: 2, reference: 1, unite: "Md€", ecart: 1, statut: "erreur", part_reference: 0.5,
    origine: null, attendu: null, reserve: null, sens_attendu: null, source: null, ...x,
  });
  it("à examiner : même règle que verification_commun.a_examiner", () => {
    expect(aExaminer(l({}))).toBe(true);
    expect(aExaminer(l({ origine: "calé" }))).toBe(false);
    expect(aExaminer(l({ statut: "possible" }))).toBe(false);
    expect(aExaminer(l({ part_reference: 0.001 }))).toBe(false);
    expect(aExaminer(l({ part_reference: null }))).toBe(true);
    expect(aExaminer(l({ attendu: "x", sens_attendu: true }))).toBe(false);
    expect(aExaminer(l({ attendu: "x", sens_attendu: false }))).toBe(true);
    expect(prioritaires([l({ part_reference: 0.02 }), l({ part_reference: -0.3 }), l({ part_reference: 0.1 })]).map((x) => x.part_reference)).toEqual([-0.3, 0.1, 0.02]);
  });
  it("vocabulaire : « recopié » se dit « reprise d'une publication » ; écart signé en %", () => {
    expect(libelleOrigine("recopié")).toBe("reprise d'une publication");
    expect(libelleOrigine(null)).toBe("contrôle indépendant");
    expect(ecartPct(-0.0523)).toBe("−5,2 %");
    expect(ecartPct(7.05)).toBe("+705 %");
    expect(ecartPct(null)).toBe("—");
    expect(ecartPct(0.0001)).toBe("0 %");
  });
});

describe("rendu de l'onglet", () => {
  for (const v of VERIFICATEURS) {
    it(`${v.label} : résumé par classe, lignes prioritaires, tableau complet triable`, () => {
      const f = fichiers[v.id];
      const html = renderToStaticMarkup(createElement(VueVerification, { nom: v.id, f }));
      expect(html).toContain("Résumé");
      expect(html).toContain("À examiner en priorité");
      for (const c of CLASSES) expect(html).toContain(c);
      expect(html).toContain('class="triable');
      expect(html).not.toMatch(/recopié/);
      const nbLignes = lignesVerdict(f.comparaisons).length;
      expect(html.match(/<tr>/g)!.length).toBeGreaterThanOrEqual(nbLignes);
      if (v.id === "population") expect(html).toContain("Après calage (info)");
      else expect(html).not.toContain("Après calage (info)");
      if (v.id === "entreprises") {
        expect(html).toContain("INPI, comptes annuels du RNE");
        expect(contientSiren(html.replace(/\d+[,.]\d+/g, ""))).toBe(false);
      }
    });
  }
});
