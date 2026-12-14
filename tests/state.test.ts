import { describe, expect, it } from "vitest";
import { PROGRAMMES } from "../src/data";
import { decodeState, decodeStateV1, encodeState, initialState, reducer } from "../src/ui/state";

const charger = (id: string) => reducer(initialState(), { type: "programme", id });

describe("lien partagé", () => {
  it("aller-retour exact pour chaque programme, avec modifications", () => {
    for (const p of PROGRAMMES) {
      let s = charger(p.id);
      s = reducer(s, { type: "horizon", value: 30 });
      s = reducer(s, { type: "hyp", key: "realisationEconomies", value: 0.55 });
      if (s.mesures.length > 1) {
        s = reducer(s, { type: "toggle", uid: s.mesures[0].uid });
        const m = s.mesures[1];
        const num = Object.entries(m.params).find(([, v]) => typeof v === "number");
        if (num) s = reducer(s, { type: "param", uid: m.uid, id: num[0], value: (num[1] as number) + 1 });
        s = reducer(s, { type: "remove", uid: s.mesures[s.mesures.length - 1].uid });
      }
      s = reducer(s, { type: "add", mesure: { uid: "perso-1", template: "depense-ciblee", label: "Test", enabled: true, params: { montant: 3 }, perso: true } });
      expect(decodeState(encodeState(s)), p.id).toEqual(s);
    }
  });
  it("lien court : moins de 1 000 caractères pour le plus gros programme modifié", () => {
    let s = charger("rn-2027");
    s = reducer(s, { type: "toggle", uid: s.mesures[3].uid });
    const code = encodeState(s);
    expect(code.length).toBeLessThan(1000);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/); // sûr dans une URL sans encodage
  });
  it("une mesure de modèle inconnu est écartée, sans erreur", () => {
    const s = reducer(charger("reference"), { type: "add", mesure: { uid: "x", template: "modele-disparu", label: "?", enabled: true, params: {} } });
    expect(decodeState(encodeState(s))!.mesures.find((m) => m.uid === "x")).toBeUndefined();
    const ancien = btoa(JSON.stringify({ ...s }));
    expect(decodeStateV1(ancien)!.mesures.find((m) => m.uid === "x")).toBeUndefined();
  });
  it("l'ancien format (#s=) reste lisible ; un code invalide renvoie null", () => {
    const s = charger("lfi-2027");
    const ancien = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(s))));
    expect(decodeStateV1(ancien)!.mesures.length).toBe(s.mesures.length);
    expect(decodeState("pas-du-json")).toBeNull();
  });
});
