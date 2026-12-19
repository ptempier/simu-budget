import { describe, expect, it } from "vitest";
import { PRECALC } from "../src/data";
import { OCCUPATIONS, SANS_FILTRE, TRANCHES_AGE, TYPES_INSEE, ageReference, filtreActif, filtrerMenages, ligneDe, occupationDe } from "../src/ui/population";

describe("onglet Population : filtres de la liste des ménages", () => {
  const m = PRECALC.donnees.menages!;
  const n = m.poids.length;

  it("sans filtre : tous les ménages, du niveau de vie le plus bas au plus haut", () => {
    const tous = filtrerMenages(m, SANS_FILTRE, "detail");
    expect(tous).toHaveLength(n);
    expect(tous.every((i, k) => k === 0 || m.niveauVie[tous[k - 1]] <= m.niveauVie[i])).toBe(true);
    expect(filtreActif(SANS_FILTRE)).toBe(false);
  });

  it("chaque ménage a une tranche d'âge et un statut d'occupation : les filtres partagent la population", () => {
    for (const [cle, valeurs] of [["age", TRANCHES_AGE], ["occupation", OCCUPATIONS]] as const) {
      const somme = valeurs.reduce((s, v) => s + filtrerMenages(m, { ...SANS_FILTRE, [cle]: v.id }, "detail").length, 0);
      expect(somme).toBe(n);
    }
    for (let i = 0; i < n; i++) {
      expect(occupationDe(m, i)).not.toBeNull();
      expect(ageReference(m, i)).toBeGreaterThanOrEqual(0); // le recensement compte quelques personnes de référence de moins de 15 ans
    }
  });

  it("une case de la grille (type × décile) : les mêmes ménages qu'avec les deux filtres", () => {
    for (const lignes of ["detail", "insee"] as const) {
      const L = lignes === "detail" ? m.types.length : TYPES_INSEE.length;
      let somme = 0;
      for (let l = 0; l < L; l++) {
        for (let d = 0; d < 10; d++) {
          const r = filtrerMenages(m, { ...SANS_FILTRE, type: l, decile: d }, lignes);
          expect(r.every((i) => ligneDe(m, i, lignes) === l && m.decile[i] === d)).toBe(true);
          somme += r.length;
        }
      }
      expect(somme).toBe(n);
    }
  });

  it("filtres cumulés : chaque ménage retenu les respecte tous", () => {
    const f = { type: 3, decile: 2, age: "30-44", occupation: "locataire-prive" } as const;
    const r = filtrerMenages(m, f, "insee");
    expect(filtreActif(f)).toBe(true);
    for (const i of r) {
      expect(ligneDe(m, i, "insee")).toBe(3);
      expect(m.decile[i]).toBe(2);
      expect(occupationDe(m, i)).toBe("locataire-prive");
      expect(ageReference(m, i)).toBeGreaterThanOrEqual(30);
      expect(ageReference(m, i)).toBeLessThanOrEqual(44);
    }
  });
});
