import { describe, expect, it } from "vitest";
import apu from "../src/data/depenses/apu-cofog.json";
import ops from "../src/data/depenses/operateurs-2026.json";
import baseline from "../src/data/baseline-2025.json";
import etat from "../src/data/depenses/etat-missions-2025.json";
import coll from "../src/data/depenses/collectivites-ofgl.json";
import secu from "../src/data/depenses/secu-2025.json";
import { BASELINE, PROGRAMMES } from "../src/data";
import { controlerVraisemblance, fonctionDe, montantAssiette } from "../src/engine";

/** Données de l'onglet « Dépenses publiques » : la grille doit s'additionner et rejoindre le moteur. */
type Noeud = { consolide: number; non_consolide: number; natures: Record<string, number> };
const arbre = apu.arbre as unknown as Record<string, Record<string, Record<string, Noeud>>>;
const SECTEURS = ["S13111", "S13112", "S1313", "S1314"];
const FONCTIONS = Array.from({ length: 10 }, (_, i) => `GF${String(i + 1).padStart(2, "0")}`);

describe("dépenses publiques (Insee)", () => {
  it.each(Object.keys(arbre))("%s : les cases de la grille s'additionnent", (annee) => {
    const t = arbre[annee];
    for (const f of [...FONCTIONS, "TOTAL"]) {
      const somme = SECTEURS.reduce((s, x) => s + (t[x][f]?.consolide ?? 0), 0);
      expect(somme).toBeCloseTo(t.S13[f].consolide, 1);
    }
    expect(FONCTIONS.reduce((s, f) => s + t.S13[f].consolide, 0)).toBeCloseTo(t.S13.TOTAL.consolide, 1);
  });

  it("2025 : même total que la référence du moteur", () => {
    const d = baseline.depenses as Record<string, number>;
    const moteur = Object.values(d).reduce((a, b) => a + b, 0) + baseline.interets;
    expect(arbre["2025"].S13.TOTAL.consolide).toBeCloseTo(moteur, 1);
  });

  it("opérateurs : chaque ligne classée ODAC a une fonction, rémunérations proches de l'Insee", () => {
    const sans = ops.operateurs.filter((o) => o.part_odac > 0 && !o.fonction).map((o) => o.nom);
    expect(sans).toEqual([]);
    const r = ops.recoupement;
    expect(Math.abs(r.operateurs_odac_2026.personnel - r.insee_odac_2025.remunerations_D1)).toBeLessThan(1);
  });

  it("État : les missions font le total du budget général", () => {
    const s = etat.missions.reduce((a, m) => a + m.cp, 0);
    expect(s).toBeCloseTo(etat.totaux.budget_general_cp, 1);
  });

  it("collectivités : personnel OFGL à moins de 6 % de l'Insee, chaque année", () => {
    for (const r of Object.values(coll.recoupement_insee)) {
      expect(Math.abs(r.ofgl_personnel / r.insee_remunerations_D1 - 1)).toBeLessThan(0.06);
    }
  });

  it("sécurité sociale : les sous-objectifs de l'ONDAM font le total (arrondis)", () => {
    for (const o of Object.values(secu.ondam)) {
      const s = Object.values(o.sous_objectifs).reduce((a, b) => a + b, 0);
      expect(Math.abs(s - o.total)).toBeLessThanOrEqual(0.3);
    }
  });

  it("programmes : chaque dépense du poste « autres » est rattachée (case ou non ventilée), et chaque case existe", () => {
    const A = BASELINE.assiettesInsee!;
    for (const p of PROGRAMMES) {
      for (const m of p.mesures) {
        if (m.template === "depense-ciblee" && m.params.poste === "autres") expect(m.fonction, `${p.id} ${m.label}`).not.toBeUndefined();
        const c = fonctionDe(m);
        if (c) expect(montantAssiette(A, c), `${p.id} ${m.label} : ${c}`).not.toBeNull();
      }
    }
  });
});

describe("vraisemblance par case Insee", () => {
  it("un cumul ne mélange jamais enveloppes et mesures actives", () => {
    for (const p of PROGRAMMES) {
      const { parAssiette } = controlerVraisemblance(BASELINE, p.mesures);
      for (const a of parAssiette) {
        const ms = a.uids.map((u) => p.mesures.find((m) => m.uid === u)!);
        const env = ms.map((m) => !m.enabled && !!m.enveloppe);
        expect(new Set(env).size, `${p.id} ${a.assiette}`).toBe(1);
        expect(a.assiette.endsWith("|enveloppes")).toBe(env[0]);
      }
    }
  });
});
