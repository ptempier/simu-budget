import { describe, expect, it } from "vitest";
import { ecartsAuProgramme, initialState, reducer } from "../src/ui/state";

describe("programme modifié (bandeau)", () => {
  const rn = reducer(initialState(), { type: "programme", id: "rn-2027" });
  const [a, b, c] = rn.mesures.filter((m) => Object.keys(m.params).length > 0);

  it("aucun écart pour un programme tel que publié", () => {
    expect(ecartsAuProgramme(rn).total).toBe(0);
  });

  it("compte les mesures modifiées, désactivées et retirées, et le retour au programme les efface", () => {
    const [cle, val] = Object.entries(a.params)[0];
    let s = reducer(rn, { type: "param", uid: a.uid, id: cle, value: typeof val === "number" ? val + 1 : "autre" });
    s = reducer(s, { type: "toggle", uid: b.uid });
    s = reducer(s, { type: "remove", uid: c.uid });
    expect(ecartsAuProgramme(s)).toMatchObject({ modifiees: 1, activation: 1, retirees: 1, ajoutees: 0, total: 3 });
    expect(ecartsAuProgramme(reducer(s, { type: "programme", id: "rn-2027" })).total).toBe(0);
  });
});
