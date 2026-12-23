import { describe, expect, it } from "vitest";
import manifeste from "../sources/manifeste.json";
import { producteur } from "../src/ui/components/FichiersSources";

describe("manifeste des fichiers sources (onglet Méthode & sources)", () => {
  const entrees = Object.entries(manifeste as Record<string, { url: string; date: string; octets: number; sha256: string }>);
  it("chaque fichier a une adresse, une date, une taille et une empreinte", () => {
    for (const [, f] of entrees) {
      expect(f.url).toBeTruthy();
      expect(f.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(f.octets).toBeGreaterThan(0);
      expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
  it("chaque site a un nom de producteur", () => {
    const inconnus = entrees.map(([, f]) => producteur(f.url)).filter((p) => !/^[A-Z]|^data\.gouv/.test(p));
    expect(inconnus).toEqual([]);
  });
});
