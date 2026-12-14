import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? fichiers(p) : [p];
  });
}

describe("architecture", () => {
  it("le moteur n'importe ni React, ni l'UI, ni les données", () => {
    for (const f of fichiers("src/engine")) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/from ["'](react|react-dom|recharts)/);
      expect(src, f).not.toMatch(/from ["']\.\.\/(\.\.\/)?(ui|data)/);
    }
  });
  it("une mesure n'importe pas une autre mesure (seulement les modules partagés _util, _assiettes)", () => {
    for (const f of fichiers("src/engine/measures")) {
      const src = readFileSync(f, "utf8");
      const imports = [...src.matchAll(/from ["']\.\/([^"']+)["']/g)].map((m) => m[1]);
      for (const i of imports) expect(i, f).toMatch(/^_/);
    }
  });
});
