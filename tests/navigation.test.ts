import { describe, expect, it } from "vitest";
import { ESPACES, ONGLETS, ecrireAdresse, espaceDe, idAncre, lireAdresse, premierOnglet } from "../src/ui/navigation";
import { encodeState, etatDepuisAdresse, initialState, reducer } from "../src/ui/state";

const charger = (id: string) => reducer(initialState(), { type: "programme", id });

describe("navigation à deux niveaux", () => {
  it("onze onglets, chacun dans un seul espace et une seule rangée", () => {
    const ids = ONGLETS.map((o) => o.id);
    expect(ids).toHaveLength(11);
    expect(new Set(ids).size).toBe(11);
  });
  it("site public : Programmes puis Sources de données ; coulisses : Polradar, Hypothèses, Méthode, Vérifications", () => {
    const pub = ESPACES.find((e) => e.id === "public")!;
    expect(pub.rangees.map((r) => r.titre)).toEqual(["Programmes", "Sources de données"]);
    expect(pub.rangees[0].onglets.map((o) => o.id)).toEqual(["synthese", "simulation", "comparer", "annonces"]);
    expect(pub.rangees[1].onglets.map((o) => o.id)).toEqual(["menages", "population", "depenses"]);
    const coul = ESPACES.find((e) => e.id === "coulisses")!;
    expect(coul.rangees.flatMap((r) => r.onglets.map((o) => o.id))).toEqual(["chiffrages", "hypotheses", "methode", "verifications"]);
    expect(espaceDe("methode")).toBe("coulisses");
    expect(espaceDe("population")).toBe("public");
    expect(premierOnglet("public")).toBe("synthese");
    expect(premierOnglet("coulisses")).toBe("chiffrages");
  });
});

describe("adresses partagées", () => {
  it("chaque onglet existant se rouvre depuis #o=…", () => {
    for (const o of ONGLETS) {
      expect(lireAdresse(`#o=${o.id}&d=xyz`).onglet).toBe(o.id);
      expect(lireAdresse(`#o=${o.id}`).onglet).toBe(o.id);
    }
  });
  it("onglet absent ou inconnu : la Synthèse", () => {
    expect(lireAdresse("").onglet).toBe("synthese");
    expect(lireAdresse("#p=lfi-2027").onglet).toBe("synthese");
    expect(lireAdresse("#o=inexistant").onglet).toBe("synthese");
    expect(lireAdresse("#o=verifications").onglet).toBe("verifications");
    expect(lireAdresse("#o=inconnu&d=abc").ancre).toBeNull();
  });
  it("aller-retour : onglet, ancre et scénario", () => {
    const s = reducer(charger("lfi-2027"), { type: "horizon", value: 20 });
    const h = ecrireAdresse("annonces", "annonce-abc_1", encodeState(s));
    expect(h.startsWith("#o=annonces&a=annonce-abc_1&d=")).toBe(true);
    expect(lireAdresse(h)).toEqual({ onglet: "annonces", ancre: "annonce-abc_1" });
    expect(etatDepuisAdresse(h)).toEqual(s);
    // Sans ancre : le format d'avant (#o=…&d=…) est inchangé.
    expect(ecrireAdresse("menages", null, encodeState(s))).toBe(`#o=menages&d=${encodeState(s)}`);
  });
  it("les liens écrits avant la nouvelle navigation restent lisibles (#o=…&d=…, #p=…, #s=…)", () => {
    const s = charger("rn-2027");
    const ancien = `#o=depenses&d=${encodeState(s)}`;
    expect(lireAdresse(ancien)).toEqual({ onglet: "depenses", ancre: null });
    expect(etatDepuisAdresse(ancien)).toEqual(s);
    expect(etatDepuisAdresse("#p=lfi-2027").programmeId).toBe("lfi-2027");
    const v1 = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(s))));
    expect(etatDepuisAdresse(`#o=simulation&s=${encodeURIComponent(v1)}`).mesures.length).toBe(s.mesures.length);
    expect(etatDepuisAdresse("#o=comparer").programmeId).toBe("reference");
  });
  it("une ancre douteuse est ignorée", () => {
    expect(lireAdresse("#o=methode&a=%3Cscript%3E").ancre).toBeNull();
    expect(lireAdresse("#o=methode&a=%E0%A4%A").ancre).toBeNull();
    expect(ecrireAdresse("methode", "a b", "x")).toBe("#o=methode&d=x");
  });
  it("idAncre ne garde que des caractères sûrs", () => {
    expect(idAncre("mesure", "polradar-12.3/x")).toBe("mesure-polradar-12_3_x");
    expect(lireAdresse(`#o=simulation&a=${idAncre("mesure", "é è")}`).ancre).toBe("mesure-___");
  });
});
