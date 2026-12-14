import { readFile } from "node:fs/promises";
import { CATALOGUE, PROGRAMMES, chargerPrecalc, leviersRequis, PRECALC } from "../src/data";

// Les tests voient les mêmes données précalculées que le navigateur (public/precalc).
await chargerPrecalc([...leviersRequis([...PROGRAMMES.flatMap((p) => p.mesures), ...CATALOGUE]), "deciles", "foyers-ir", "csg-pensions", "menages"],
  async (f) => JSON.parse(await readFile(new URL(`../public/precalc/${f}`, import.meta.url), "utf-8")));
if (PRECALC.erreur) throw new Error(`Données précalculées : ${PRECALC.erreur}`);
