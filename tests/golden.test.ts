import { describe, expect, it } from "vitest";
import { BASELINE, PROGRAMMES, SERVICES } from "../src/data";
import { PRESETS, project } from "../src/engine";

/**
 * Non-régression : les résultats clés de chaque programme sont figés dans __snapshots__.
 * Une modification volontaire du modèle ou des données se valide avec `npm run test:update`
 * (ou `docker compose run --rm test npm run test:update`), puis on relit le diff.
 */
const r2 = (x: number) => Math.round(x * 100) / 100;

describe("golden", () => {
  for (const preset of ["central", "prudent"] as const) {
    for (const prog of PROGRAMMES) {
      it(`${prog.id} / ${preset}`, () => {
        const p = project(BASELINE, { mesures: prog.mesures, hyp: PRESETS[preset] }, undefined, SERVICES);
        const resume = p.annees
          .filter((y) => (y.annee - BASELINE.annee) % 5 === 0)
          .map((y) => ({ annee: y.annee, deficit: r2(y.deficitPct), dette: r2(y.dettePct), chomage: r2(y.chomage) }));
        expect(resume).toMatchSnapshot();
      });
    }
  }
});
