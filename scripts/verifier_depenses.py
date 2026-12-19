"""Vérification des comptes publics du moteur (référence 2025) et des données de dépenses publiques face aux sources.

Lit seulement les fichiers déjà dans le dépôt (src/data), qui gardent chacun leur source : référence 2025 du moteur
(Eurostat, Insee, DGFiP), historique (Eurostat), comptes nationaux par fonction et sous-secteur (Insee, COFOG),
Eurostat COFOG, budget de l'État exécuté (Sénat), Sécurité sociale et ONDAM (Sénat, PLFSS), collectivités (OFGL),
opérateurs de l'État (PLF). Classement des écarts, origines et écarts attendus : verification_commun.py.

Sorties : donnees-brutes/verifications/depenses.json (local, non versionné) et public/verifications/depenses.json
(version publiée : seuils, résumés, comparaisons).
Usage : docker compose --profile tools run --rm verifier-depenses
"""
from __future__ import annotations
import json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from verification_commun import comparer, ecrire, imprimer_comparaisons  # noqa: E402

DATA = "/data"
SORTIE = "/sortie/depenses.json"
PUBLIQUE = "/public/depenses.json"   # public/verifications : version lue par le site (onglet « Vérifications »)
AN = "2025"


def jl(nom: str) -> dict:
    return json.load(open(f"{DATA}/{nom}"))


def comptes(b: dict, h: dict, apu: dict):
    fam = "Comptes publics 2025"
    dep = sum(b["depenses"].values()) + b["interets"]
    rec = sum(b["recettes"].values())
    comparer(fam, "dépenses totales du moteur", "APU", dep, h["depenses"], "Md€", origine="recopié", source="Eurostat (historique)")
    comparer(fam, "recettes totales du moteur", "APU", rec, h["recettes"], "Md€", origine="recopié", source="Eurostat (historique)")
    comparer(fam, "solde public du moteur", "APU", rec - dep, h["solde"], "Md€", origine="recopié", source="Eurostat (historique)")
    m = re.search(r"([\d ]+,\d) Md€", b["sources"]["deficit"]["titre"])
    if m:
        comparer(fam, "solde public du moteur", "APU", rec - dep, -float(m.group(1).replace(" ", "").replace(",", ".")),
                 "Md€", attendu="Insee (comptes nationaux, mars 2026) contre notification Eurostat (octobre 2026)",
                 source="Insee, déficit public 2025")
    comparer(fam, "dette du moteur", "APU", b["dette"], h["dette"], "Md€", origine="recopié", source="Eurostat (historique)")
    comparer(fam, "PIB du moteur", "France", b["pib"], h["pib"], "Md€", origine="recopié", source="Eurostat (historique)")
    s13 = apu["arbre"][AN]["S13"]
    comparer(fam, "dépenses totales du moteur", "APU", dep, s13["TOTAL"]["consolide"], "Md€",
             source="Insee, comptes nationaux par fonction (COFOG)")
    comparer(fam, "intérêts de la dette", "APU", b["interets"], s13["TOTAL"]["natures"]["D4"], "Md€",
             attendu="Insee : revenus de la propriété versés (D4), un peu plus large que les intérêts (D41)", sens=-1,
             source="Insee, comptes nationaux")
    somme = sum(v["consolide"] for k, v in s13.items() if k != "TOTAL")
    comparer("Cohérence interne", "somme des 10 fonctions", "APU 2025", somme, s13["TOTAL"]["consolide"], "Md€",
             source="Insee, comptes nationaux par fonction")


def postes(b: dict, ass: dict, secu: dict):
    fam = "Postes du moteur face aux fonctions (Insee COFOG 2025)"
    a = ass["assiettes"]
    total = ass["total"]
    d = b["depenses"]
    comparer(fam, "retraites", "vieillesse + survivants (10.2, 10.3)", d["retraites"], a["GF1002"] + a["GF1003"], "Md€",
             part=(a["GF1002"] + a["GF1003"]) / total,
             attendu="le poste du moteur suit la définition des retraites (COR) ; COFOG range aussi en vieillesse "
                     "l'aide aux personnes âgées et une partie de la dépendance", sens=-1, source="Insee, COFOG 2025")
    comparer(fam, "santé", "ONDAM 2025", d["sante"], secu["ondam"]["2025"]["total"], "Md€",
             part=secu["ondam"]["2025"]["total"] / total, source="Sénat, PLFSS (ONDAM constaté)")
    comparer(fam, "santé", "fonction santé (07)", d["sante"], a["GF07"], "Md€", part=a["GF07"] / total,
             attendu="COFOG : toutes administrations (hôpitaux, État, collectivités) ; l'ONDAM range le "
                     "médico-social ailleurs", source="Insee, COFOG 2025")
    comparer(fam, "chômage", "fonction chômage (10.5)", d["chomage"], a["GF1005"], "Md€", part=a["GF1005"] / total,
             attendu="définitions différentes (formation des chômeurs, préretraites)", source="Insee, COFOG 2025")
    comparer(fam, "défense", "fonction défense (02)", d["defense"], a["GF02"], "Md€", part=a["GF02"] / total,
             attendu="le moteur suit la mission Défense hors pensions ; COFOG compte toutes les dépenses de défense "
                     "en comptabilité nationale", sens=-1, source="Insee, COFOG 2025")
    comparer(fam, "aide internationale", "aide économique extérieure (01.2)", d["aideInternationale"], a["GF0102"], "Md€",
             part=a["GF0102"] / total, attendu="le moteur suit l'aide publique au développement (définition OCDE, "
                                               "plus large) ; COFOG 01.2 est l'aide économique seule", sens=+1,
             source="Insee, COFOG 2025")


def sous_secteurs(apu: dict, etat: dict, secu: dict, coll: dict, ope: dict):
    fam = "Sous-secteurs : sources budgétaires face à l'Insee"
    r = etat["recoupement"]
    budget = r["budget_general_hors_remboursements"] + r["cas_pensions"] + r["prelevements_sur_recettes"]
    comparer(fam, "État : budget général + pensions + prélèvements", "2025", budget, r["insee_etat_2025"]["non_consolide"],
             "Md€", attendu="champs différents : cotisations de l'État employeur, intérêts courus, crédits d'impôt "
                            "traités en dépenses par l'Insee, autres comptes spéciaux", sens=-1,
             source="Sénat (loi de règlement 2025) et Insee")
    rs = secu["recoupement"]
    comparer(fam, "Sécurité sociale : régimes de base", "2025", rs["regimes_de_base_2025"], rs["insee_secu_2025"]["non_consolide"],
             "Md€", attendu="l'Insee compte aussi l'assurance chômage, les retraites complémentaires et les hôpitaux",
             sens=-1, source="Sénat (LFSS) et Insee")
    comparer(fam, "Sécurité sociale : ONDAM", "2025", rs["ondam_2025"], rs["insee_secu_2025"]["sante_GF07"], "Md€",
             attendu="l'ONDAM compte le médico-social et le FIR (rangés ailleurs par l'Insee)", source="PLFSS et Insee")
    for an, v in coll["recoupement_insee"].items():
        comparer(fam, "collectivités : dépenses hors remboursements", an, v["ofgl_total_hors_remb"], v["insee_non_consolide"],
                 "Md€", attendu="l'OFGL additionne les budgets (flux entre collectivités compris), l'Insee les consolide "
                                "en partie ; champs d'organismes différents", sens=+1, source="OFGL et Insee")
        comparer(fam, "collectivités : personnel", an, v["ofgl_personnel"], v["insee_remunerations_D1"], "Md€",
                 source="OFGL et Insee")
        comparer(fam, "collectivités : équipement", an, v["ofgl_equipement"], v["insee_investissement_P5L"], "Md€",
                 attendu="dépenses d'équipement (OFGL) contre investissement et acquisitions d'actifs (Insee)",
                 source="OFGL et Insee")
    ro = ope["recoupement"]
    comparer(fam, "opérateurs (ODAC) : personnel", "budget 2026 / Insee 2025", ro["operateurs_odac_2026"]["personnel"],
             ro["insee_odac_2025"]["remunerations_D1"], "Md€", attendu="budgets initiaux 2026 contre comptes 2025",
             source="PLF 2027 et Insee")
    comparer(fam, "opérateurs (ODAC) : total hors amortissements", "budget 2026 / Insee 2025",
             ro["operateurs_odac_2026"]["total"] - ro["operateurs_odac_2026"]["amortissements"],
             ro["insee_odac_2025"]["non_consolide"] - ro["insee_odac_2025"]["investissement_P5L"], "Md€",
             attendu="l'Insee compte aussi les ODAC qui ne sont pas des opérateurs", sens=-1, source="PLF 2027 et Insee")


def europe(apu: dict, eu: dict):
    fam = "Insee face à Eurostat (COFOG 2024)"
    an = str(eu["annee_reference"])
    pib = eu["pib_france"]
    s13 = apu["arbre"][an]["S13"]
    for gf, v in eu["valeurs"][an]["FR"].items():
        if len(gf) != 4 or gf not in s13:
            continue
        comparer(fam, "dépense par fonction (% du PIB)", f"{gf} {eu['libelles'].get(gf, '')}"[:26], 100 * s13[gf]["consolide"] / pib,
                 v, "% PIB", part=v / sum(x for k, x in eu["valeurs"][an]["FR"].items() if len(k) == 4),
                 attendu="Eurostat arrondi à 0,1 point de PIB ; versions des comptes différentes", source="Eurostat gov_10a_exp")
    r = apu["recoupements"]["eurostat_2024"]
    comparer(fam, "dépense totale", "APU 2024", r["insee"], r["eurostat_gov_10a_exp"], "Md€", part=1.0,
             source="Eurostat gov_10a_exp")


def main():
    b = jl("baseline-2025.json")
    h = next(a for a in jl("historique.json")["annees"] if a["annee"] == int(AN))
    apu = jl("depenses/apu-cofog.json")
    secu = jl("depenses/secu-2025.json")
    comptes(b, h, apu)
    postes(b, jl("depenses/assiettes-insee.json"), secu)
    sous_secteurs(apu, jl("depenses/etat-missions-2025.json"), secu, jl("depenses/collectivites-ofgl.json"),
                  jl("depenses/operateurs-2026.json"))
    europe(apu, jl("depenses/europe-cofog.json"))
    imprimer_comparaisons()
    ecrire(SORTIE, annee=int(AN), publique={"chemin": PUBLIQUE, "donnees": f"comptes {AN}", "annee": int(AN),
                                            "source": "données de dépenses du dépôt (src/data) face à l'Insee, Eurostat, au Sénat, à l'OFGL et au PLF"})


if __name__ == "__main__":
    main()
