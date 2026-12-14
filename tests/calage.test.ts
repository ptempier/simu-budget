import { describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { calerPopulation, VERSION_CALAGE } from "../src/engine/microsim";
import { CALAGE_A_JOUR, CALAGE_ENREGISTRE, CIBLES_IR, EMPREINTE_CALAGE, IRCOM, LEGISLATION_IR } from "../src/data/microsim";

/**
 * Le calage est enregistré dans src/data/population/calage-ir-2024.json pour que le site démarre vite.
 * Si les données ou l'algorithme changent, régénérer : npm run calage (dans le conteneur de test).
 */
describe("calage IR enregistré", () => {
  if (process.env.UPDATE_CALAGE) {
    it("régénère le calage", () => {
      const c = calerPopulation(CIBLES_IR, IRCOM, LEGISLATION_IR);
      const out = { version: VERSION_CALAGE, empreinte: EMPREINTE_CALAGE, partHorsBareme: c.partHorsBareme.map((x) => Number(x.toFixed(12))) };
      writeFileSync("src/data/population/calage-ir-2024.json", JSON.stringify(out, null, 1) + "\n");
    });
    return;
  }
  it("est à jour (sinon : npm run calage)", () => expect(CALAGE_A_JOUR).toBe(true));
  it("redonne le même résultat qu'un calage complet", () => {
    const frais = calerPopulation(CIBLES_IR, IRCOM, LEGISLATION_IR);
    frais.partHorsBareme.forEach((s, i) => expect(CALAGE_ENREGISTRE.partHorsBareme[i]).toBeCloseTo(s, 9));
  });
});
