"""Cas types de ménages calculés par OpenFisca-France (législation 2025) : budget annuel détaillé.

Sortie : src/data/menages/cas-types.json, relu par l'onglet « Ménages » du site.
Lancement : docker compose --profile tools run --rm cas-types

Pour les profils payés au SMIC, le budget est aussi calculé pour des salaires relevés de 0 à 30 % :
une hausse du SMIC change alors aussi la prime d'activité, le RSA et les aides au logement (calcul OpenFisca),
sans recoder ces prestations dans le site.
"""
from __future__ import annotations
import importlib.metadata as md, json, pathlib, sys
from openfisca_core.simulation_builder import SimulationBuilder
from openfisca_france import CountryTaxBenefitSystem

ANNEE = 2025
tbs = CountryTaxBenefitSystem()
P = tbs.parameters
SMIC = P.marche_travail.salaire_minimum.smic
SMIC_BRUT = round(float(SMIC.smic_b_horaire(f"{ANNEE}-01-01")) * float(SMIC.nb_heures_travail_mensuel(f"{ANNEE}-01-01")), 2)

# ── Sources des montants (les loyers sont des hypothèses, celles de la population du précalcul) ──
# Salaires nets en EQTP du privé, 2023 (Insee Première n° 2020, fig. 3) : médiane 2 183 €, 95e centile 5 562 € ;
# revalorisés de 4 % pour 2025 et convertis en brut avec un ratio net/brut de 0,78 (hypothèses de population.py).
SALAIRE_MEDIAN_BRUT = round(2183 * 1.04 / 0.78, 2)
SALAIRE_P95_BRUT = round(5562 * 1.04 / 0.78, 2)
# Pension brute mensuelle moyenne de droit direct, fin 2023 (DREES, Les retraités et les retraites, édition 2025).
PENSION_MOYENNE_BRUTE = json.loads((pathlib.Path(__file__).parent / "donnees" / "cibles_drees.json").read_text(encoding="utf-8"))["retraites"]["pensionDroitDirect2023"]["valeur"]
LOYER_PRIVE, LOYER_HLM = 720.0, 430.0   # €/mois, hypothèses (population.py)

SOURCES = [
    {"titre": f"OpenFisca-France {md.version('openfisca-france')}, législation {ANNEE} (SMIC brut {SMIC_BRUT} €/mois : 11,88 € × 151,67 h)",
     "url": "https://github.com/openfisca/openfisca-france"},
    {"titre": "Insee Première n° 2020 : salaires nets du privé en 2023, médiane 2 183 €, 95e centile 5 562 € (revalorisés de 4 % pour 2025, hypothèse)",
     "url": "https://www.insee.fr/fr/statistiques/8270416"},
    {"titre": "DREES, Les retraités et les retraites, édition 2025 : pension brute moyenne de droit direct 1 666 €/mois fin 2023",
     "url": "https://drees.solidarites-sante.gouv.fr/publications-communique-de-presse-documents-de-reference/250731_PANORAMAS-retraites"},
]

# adultes : (salaire brut mensuel, pension brute mensuelle) ; enfants : âges ; logement : (statut, loyer)
CAS = [
    {"id": "smic-seul", "label": "Personne seule au SMIC, locataire", "adultes": [(SMIC_BRUT, 0)], "enfants": [],
     "logement": ("locataire_vide", LOYER_PRIVE), "smic": True},
    {"id": "smic-isole-2e", "label": "Parent seul, 2 enfants (6 et 10 ans), au SMIC, en HLM", "adultes": [(SMIC_BRUT, 0)], "enfants": [6, 10],
     "logement": ("locataire_hlm", LOYER_HLM), "smic": True},
    {"id": "couple-modeste-2e", "label": "Couple, 2 enfants, un SMIC, en HLM", "adultes": [(SMIC_BRUT, 0), (0, 0)], "enfants": [6, 10],
     "logement": ("locataire_hlm", LOYER_HLM), "smic": True},
    {"id": "couple-median-2e", "label": "Couple, 2 enfants, deux salaires médians, propriétaire", "adultes": [(SALAIRE_MEDIAN_BRUT, 0), (SALAIRE_MEDIAN_BRUT, 0)],
     "enfants": [6, 10], "logement": ("proprietaire", 0), "smic": False},
    {"id": "cadre-seul", "label": "Cadre seul (95e centile des salaires), propriétaire", "adultes": [(SALAIRE_P95_BRUT, 0)], "enfants": [],
     "logement": ("proprietaire", 0), "smic": False},
    {"id": "retraite-seul", "label": "Retraité seul, pension moyenne, propriétaire", "adultes": [(0, PENSION_MOYENNE_BRUTE)], "enfants": [],
     "logement": ("proprietaire", 0), "smic": False, "age": 70},
    {"id": "retraites-couple", "label": "Couple de retraités, deux pensions moyennes, propriétaire", "adultes": [(0, PENSION_MOYENNE_BRUTE)] * 2, "enfants": [],
     "logement": ("proprietaire", 0), "smic": False, "age": 70},
    {"id": "sans-revenu-seul", "label": "Personne seule sans revenu (RSA), locataire", "adultes": [(0, 0)], "enfants": [],
     "logement": ("locataire_vide", LOYER_PRIVE), "smic": False},
]
HAUSSES_SMIC = [0, 0.025, 0.05, 0.075, 0.10, 0.15, 0.20, 0.30]

MENSUELLES = ["rsa", "ppa", "aide_logement", "af", "cf", "asf", "paje_base", "aspa"]
ANNUELLES_FAMILLE = ["ars"]


def mois(annees):
    return [f"{a}-{m:02d}" for a in annees for m in range(1, 13)]


def simuler(cas: dict, facteur: float) -> dict:
    """Le RFR de n-2 (taux de CSG sur les pensions, aides au logement) dépend lui-même des revenus : on le
    fixe en entrée et on itère jusqu'à ce qu'il égale le RFR calculé de l'année (revenus supposés stables)."""
    rfr = None
    for _ in range(5):
        out, rfr_calcule = simuler_une_fois(cas, facteur, rfr)
        if rfr is not None and abs(rfr_calcule - rfr) < 1:
            return out
        rfr = rfr_calcule
    raise RuntimeError(f"RFR non convergé pour {cas['id']}")


def simuler_une_fois(cas: dict, facteur: float, rfr: float | None):
    annees = (ANNEE - 2, ANNEE - 1, ANNEE)   # les aides au logement remontent jusqu'à n-2
    age = cas.get("age", 40)
    individus, ids = {}, []
    for k, (sal, pen) in enumerate(cas["adultes"]):
        i = f"a{k}"; ids.append(i)
        s = sal * facteur if cas["smic"] and sal > 0 else sal
        individus[i] = {
            "date_naissance": {"ETERNITY": f"{ANNEE - age}-06-15"},
            "salaire_de_base": {p: s for p in mois(annees)},
            "retraite_brute": {p: pen for p in mois(annees)},
            "activite": {p: ("actif" if s > 0 else ("retraite" if pen > 0 else "inactif")) for p in mois(annees)},
        }
    enfants = []
    for k, a in enumerate(cas["enfants"]):
        i = f"e{k}"; enfants.append(i)
        individus[i] = {"date_naissance": {"ETERNITY": f"{ANNEE - a}-06-15"}}
    statut, loyer = cas["logement"]
    entites = {
        "individus": individus,
        "familles": {"f": {"parents": ids, "enfants": enfants}},
        "foyers_fiscaux": {"ff": {"declarants": ids, "personnes_a_charge": enfants,
                                  **({"rfr": {str(ANNEE - 2): rfr, str(ANNEE - 1): rfr}} if rfr is not None else {})}},
        "menages": {"m": {"personne_de_reference": ids[:1], "conjoint": ids[1:], "enfants": enfants,
                          "statut_occupation_logement": {p: statut for p in mois(annees)},
                          "loyer": {p: loyer for p in mois(annees)},
                          "zone_apl": {p: "zone_2" for p in mois(annees)}}},
    }
    sim = SimulationBuilder().build_from_entities(tbs, entites)
    an = str(ANNEE)
    adultes = slice(0, len(ids))
    s = lambda v: float(sim.calculate_add(v, an)[adultes].sum())
    out = {
        "salaireBrut": s("salaire_de_base"),
        "salaireNet": s("salaire_net"),
        "retraiteBrute": s("retraite_brute"),
        "retraiteNette": s("retraite_nette"),
        "salaireImposable": s("salaire_imposable"),
        "retraiteImposable": s("retraite_imposable"),
        "impotRevenu": -float(sim.calculate("impot_revenu_restant_a_payer", an).sum()),
        "revenuDisponible": float(sim.calculate("revenu_disponible", an).sum()),
    }
    for v in MENSUELLES:
        out[v] = float(sim.calculate_add(v, an).sum())
    for v in ANNUELLES_FAMILLE:
        out[v] = float(sim.calculate(v, an).sum())
    return {k: round(x, 2) for k, x in out.items()}, float(sim.calculate("rfr", an).sum())


def main(sortie: str):
    res = []
    for c in CAS:
        base = simuler(c, 1.0)
        grille = [{"hausse": h, **simuler(c, 1 + h)} for h in HAUSSES_SMIC] if c["smic"] else []
        res.append({"id": c["id"], "label": c["label"], "adultes": len(c["adultes"]), "enfants": len(c["enfants"]),
                    "logement": c["logement"][0], "loyer": c["logement"][1], "auSmic": c["smic"], "base": base, "grilleSmic": grille})
        print(f"{c['id']:20s} revenu disponible {base['revenuDisponible'] / 12:8.0f} €/mois  IR {base['impotRevenu']:8.0f}  "
              f"RSA {base['rsa']:6.0f}  PPA {base['ppa']:6.0f}  AL {base['aide_logement']:6.0f}")
    out = {"annee": ANNEE, "openfisca": md.version("openfisca-france"), "smicBrut": SMIC_BRUT, "sources": SOURCES, "cas": res}
    p = pathlib.Path(sortie); p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    print(f"→ {sortie}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/out/cas-types.json")
