"""Exporte depuis OpenFisca-France :
  1. les paramètres de l'impôt sur le revenu (revenus 2024) -> src/data/legislation/ir-2024.json
  2. des cas types de référence calculés par OpenFisca      -> tests/fixtures/openfisca-ir-cas-types.json
Lancement : docker compose --profile tools run --rm openfisca-export
"""
import json, sys, importlib.metadata as md
from openfisca_core.simulation_builder import SimulationBuilder
from openfisca_france import CountryTaxBenefitSystem

ANNEE = "2024"            # année des revenus (impôt payé en 2025)
DATE = f"{ANNEE}-01-01"
tbs = CountryTaxBenefitSystem()
P = tbs.parameters
IR = P.impot_revenu
QF = IR.calcul_impot_revenu.plaf_qf
DED = IR.calcul_revenus_imposables.deductions
CEHR = IR.contributions_exceptionnelles.contribution_exceptionnelle_hauts_revenus
VERSION = md.version("openfisca-france")

def bareme(scale):
    out = []
    for b in scale.brackets:
        s, t = b.threshold(DATE), b.rate(DATE)
        if s is not None and t is not None:
            out.append({"seuil": float(s), "taux": float(t)})
    return out

legislation = {
    "annee_revenus": int(ANNEE),
    "source": f"OpenFisca-France {VERSION}, paramètres au {DATE} (barème appliqué aux revenus {ANNEE})",
    "bareme": bareme(IR.bareme_ir_depuis_1945.bareme),
    "plafondDemiPart": float(QF.plafond_avantages_procures_par_demi_part.general(DATE)),
    "plafondDemiPartParentIsole": float(QF.plafond_avantages_procures_par_demi_part.celib_enf(DATE)),
    "decote": {"seuilCelib": float(QF.decote.seuil_celib(DATE)), "seuilCouple": float(QF.decote.seuil_couple(DATE)),
               "taux": float(QF.decote.taux(DATE))},
    "abattementSalaires": {"taux": float(DED.abatpro.taux(DATE)), "min": float(DED.abatpro.min(DATE)), "max": float(DED.abatpro.max(DATE))},
    "abattementPensions": {"taux": float(DED.abatpen.taux(DATE)), "min": float(DED.abatpen.min(DATE)), "max": float(DED.abatpen.max(DATE))},
    "cehr": {"celib": bareme(CEHR.celibataire_ou_assimile), "couple": bareme(CEHR.maries_ou_pacses)},
    # Abattement spécial par personne de 65 ans ou plus, selon le revenu net global (montant par tranche)
    "abattementAge": [{"seuil": float(b.threshold(DATE)), "montant": float(b.amount(DATE))}
                      for b in IR.calcul_revenus_imposables.abat_rni.contribuable_age_invalide.brackets],
    "tauxPFU": float(P.taxation_capital.prelevement_forfaitaire.partir_2018
                     .taux_prelevement_forfaitaire_rev_capital_eligibles_pfu_interets_dividendes_etc(DATE)),
}

# ── Cas types ─────────────────────────────────────────────────────────
GRILLE = [8000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000, 150000, 250000, 400000, 800000]
cas = []
for s in GRILLE:
    cas.append({"id": f"celib-{s}", "couple": False, "enfants": 0, "salaires": [s], "pensions": [0]})
    cas.append({"id": f"couple-{s}", "couple": True, "enfants": 0, "salaires": [s * 0.6, s * 0.4], "pensions": [0, 0]})
    cas.append({"id": f"couple2e-{s}", "couple": True, "enfants": 2, "salaires": [s * 0.6, s * 0.4], "pensions": [0, 0]})
    cas.append({"id": f"couple3e-{s}", "couple": True, "enfants": 3, "salaires": [s * 0.5, s * 0.5], "pensions": [0, 0]})
    cas.append({"id": f"isole1e-{s}", "couple": False, "enfants": 1, "salaires": [s], "pensions": [0]})
for s, k in [(30000, 5000), (50000, 20000), (100000, 100000), (0, 30000)]:
    cas.append({"id": f"capital-{s}-{k}", "couple": False, "enfants": 0, "salaires": [s], "pensions": [0], "interets": k})
for p in [12000, 20000, 30000, 50000, 80000]:
    cas.append({"id": f"retraite-{p}", "couple": False, "enfants": 0, "salaires": [0], "pensions": [p]})
    cas.append({"id": f"retraites-couple-{p}", "couple": True, "enfants": 0, "salaires": [0, 0], "pensions": [p * 0.6, p * 0.4]})

individus, foyers, menages, familles = {}, {}, {}, {}
for c in cas:
    i = c["id"]
    decl = [f"{i}-d{k}" for k in range(2 if c["couple"] else 1)]
    enf = [f"{i}-e{k}" for k in range(c["enfants"])]
    for k, d in enumerate(decl):
        individus[d] = {"date_naissance": {"ETERNITY": "1975-01-01" if not c["pensions"][k] else "1950-01-01"},
                        "salaire_imposable": {ANNEE: c["salaires"][k]},
                        "retraite_imposable": {ANNEE: c["pensions"][k]},
                        "statut_marital": {ANNEE: "marie" if c["couple"] else "celibataire"}}
    for e in enf:
        individus[e] = {"date_naissance": {"ETERNITY": "2014-01-01"}}
    foyers[i] = {"declarants": decl, "personnes_a_charge": enf}
    if c.get("interets"):
        foyers[i]["f2tr"] = {ANNEE: c["interets"]}  # intérêts soumis au PFU
    if c["enfants"] and not c["couple"]:
        foyers[i]["caseT"] = {ANNEE: True}
    menages[i] = {"personne_de_reference": decl[:1], "conjoint": decl[1:], "enfants": enf}
    familles[i] = {"parents": decl, "enfants": enf}

sim = SimulationBuilder().build_from_entities(tbs, {"individus": individus, "foyers_fiscaux": foyers,
                                                    "menages": menages, "familles": familles})
VARS = ["rni", "nbptr", "ir_plaf_qf", "decote", "ip_net", "contribution_exceptionnelle_hauts_revenus", "rfr",
        "abat_spe", "prelevement_forfaitaire_unique_ir"]
res = {v: sim.calculate(v, ANNEE) for v in VARS}
ids = list(foyers.keys())
sortie = []
for n, c in enumerate(cas):
    assert ids[n] == c["id"]
    r = {v: round(float(res[v][n]), 2) for v in VARS}
    sortie.append({**c, "openfisca": r})

json.dump(legislation, open("/out/legislation/ir-2024.json", "w"), ensure_ascii=False, indent=2)
json.dump({"source": legislation["source"], "note": "ip_net = impôt après plafonnement du QF et décote, avant réductions/crédits ; CEHR à part.",
           "cas": sortie}, open("/out/fixtures/openfisca-ir-cas-types.json", "w"), ensure_ascii=False, indent=1)
print(json.dumps(legislation, ensure_ascii=False))
for c in sortie[:12]:
    print(c["id"], c["openfisca"])
