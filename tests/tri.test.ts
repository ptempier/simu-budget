import { describe, expect, it } from "vitest";
import { trier, triSuivant } from "../src/ui/tri";

describe("tri des tableaux", () => {
  const lignes = [
    { n: "Défense", v: 3 },
    { n: "éducation", v: null },
    { n: "Santé", v: 10 },
    { n: "Culture", v: 3 },
    { n: "Enseignement 2", v: Number.NaN },
    { n: "Enseignement 10", v: -1 },
  ];
  it("nombres croissants puis décroissants, stable ; sans valeur en bas dans les deux sens", () => {
    expect(trier(lignes, (l) => l.v, 1).map((l) => l.n)).toEqual(["Enseignement 10", "Défense", "Culture", "Santé", "éducation", "Enseignement 2"]);
    expect(trier(lignes, (l) => l.v, -1).map((l) => l.n)).toEqual(["Santé", "Défense", "Culture", "Enseignement 10", "éducation", "Enseignement 2"]);
  });
  it("textes à la française : accents et casse ignorés, nombres dans le texte dans l'ordre naturel", () => {
    expect(trier(lignes, (l) => l.n, 1).map((l) => l.n)).toEqual(["Culture", "Défense", "éducation", "Enseignement 2", "Enseignement 10", "Santé"]);
  });
  it("ne modifie pas le tableau d'origine", () => {
    const copie = lignes.map((l) => l.n);
    trier(lignes, (l) => l.n, -1);
    expect(lignes.map((l) => l.n)).toEqual(copie);
  });
  it("clics successifs : croissant, décroissant, ordre d'origine ; autre colonne : croissant", () => {
    let t = triSuivant(null, "a");
    expect(t).toEqual({ col: "a", sens: 1 });
    t = triSuivant(t, "a");
    expect(t).toEqual({ col: "a", sens: -1 });
    expect(triSuivant(t, "a")).toBeNull();
    expect(triSuivant(t, "b")).toEqual({ col: "b", sens: 1 });
  });
});
