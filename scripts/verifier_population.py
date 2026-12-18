"""Vérification de la population du précalcul (ménages et foyers exportés dans public/precalc) face aux données publiées.

Lit ce que le site et le moteur utilisent réellement : les fichiers exportés par le précalcul (index.json, menages,
foyers-ir, deciles, csg-pensions, plafond-aides). Classement des écarts, origines et écarts attendus :
verification_commun.py.

Références, toutes déjà dans le dépôt avec leur source :
  - marges du calage (plafond-aides : avant et après calage, cible ; sources dans index.json) ;
  - déciles de niveau de vie, Insee ERFS 2024 (deciles.bornesInsee) ;
  - revenu disponible moyen par ménage, Insee ERFS 2024 (precalc/donnees/patrimoine_erfs.json) ;
  - revenu disponible brut des ménages 2025, Insee comptes nationaux (src/data/menages-insee.json) ;
  - IRCOM 2024 de la DGFiP : foyers, salaires et pensions déclarés, impôt net (src/data/population/ircom-2024.json) ;
  - recette d'impôt sur le revenu 2025 et dépense d'assurance chômage 2025 (src/data/baseline-2025.json) ;
  - loyers rapportés aux revenus, Insee (contrôle hors calage exporté par le précalcul) ;
  - prestations familiales et retraites, DREES (precalc/donnees/cibles_drees.json) ;
  - revenus du patrimoine par âge (ERFS 2024) et répartition par niveau de vie (Filosofi 2021) ;
  - salariés, Insee base tous salariés 2023 (precalc/donnees/salaires_bts.json.gz) ;
  - non-salariés, Insee 2022 (precalc/donnees/non_salaries.json).

Sortie : donnees-brutes/verifications/population.json (local, non versionné).
Usage : docker compose --profile tools run --rm verifier-population
"""
from __future__ import annotations
import glob, gzip, json, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from verification_commun import comparer, ecrire, imprimer_comparaisons  # noqa: E402

P = "/p"            # public/precalc
DON = "/donnees"    # precalc/donnees
DATA = "/data"      # src/data
SORTIE = "/sortie/population.json"
DOM = {"01", "02", "03", "04", "06"}


def lire(nom: str) -> dict:
    idx = json.load(open(f"{P}/index.json"))
    f = idx["leviers"][nom]["fichier"] if nom in idx.get("leviers", {}) else None
    chemin = f"{P}/{f}" if f else glob.glob(f"{P}/{nom}.*.json")[0]
    return json.load(open(chemin))


def jl(chemin: str) -> dict:
    return json.load(gzip.open(chemin) if chemin.endswith(".gz") else open(chemin))


def calage(pa: dict):
    """Marges du calage : l'échantillon avant calage (contrôle indépendant du réalisme du tirage) et après (calé)."""
    for c in pa["calage"]:
        u = "Md€" if c["marge"].endswith("Md€") else "nombre"
        comparer("Échantillon avant calage", c["marge"], "France", c["avantCalage"], c["cible"], u,
                 attendu="poids de sondage du recensement avant ajustement ; le calage corrige cet écart",
                 source="marges du calage (index.json)")
    for c in pa["calage"]:
        u = "Md€" if c["marge"].endswith("Md€") else "nombre"
        comparer("Marges après calage", c["marge"], "France", c["apresCalage"], c["cible"], u, origine="calé")


def menages(m: dict, dec: dict, pa: dict):
    w = np.asarray(m["poids"], float)
    debut = np.asarray(m["debut"])
    P_ = m["personnes"]
    n_pers = np.diff(np.append(debut, len(P_["age"])))
    wp = np.repeat(w, n_pers)
    act = np.asarray(P_["activite"])
    etudiant_ref = act[debut] == m["activites"].index("etudiant")
    metro = ~np.isin(np.asarray(m["region"]).astype(str), list(DOM))   # codes de région Insee
    rd = np.asarray(m["revenuDisponible"], float)

    # Déciles de niveau de vie (champ du modèle : hors ménages dont la référence est étudiante).
    for k, (b, i) in enumerate(zip(dec["bornes"], dec["bornesInsee"])):
        comparer("Niveau de vie (Insee ERFS 2024)", "borne de décile (€/UC/an)", f"D{k + 1}", b, i, "€",
                 attendu="modèle : législation et revenus 2025, France entière ; ERFS : revenus 2024, métropole",
                 source="Insee, ERFS 2024")
    champ = metro & ~etudiant_ref
    erfs = jl(f"{DON}/patrimoine_erfs.json")
    comparer("Niveau de vie (Insee ERFS 2024)", "revenu disponible moyen par ménage", "métropole hors étudiants",
             (w * rd)[champ].sum() / w[champ].sum(), erfs["revenuDisponibleMoyenEnsemble"], "€",
             attendu="revenus 2025 contre 2024 (le modèle devrait être un peu au-dessus)", sens=+1,
             source="Insee, ERFS 2024")
    rdb = next(a for a in jl(f"{DATA}/menages-insee.json")["annees"] if a["annee"] == 2025)["rdb"]
    comparer("Comptes nationaux 2025", "revenu disponible des ménages", "France", (w * rd).sum() / 1e9, rdb, "Md€",
             part=1.0, attendu="le RDB des comptes nationaux compte aussi les loyers imputés aux propriétaires, "
                               "l'épargne salariale, les revenus des ménages hors logement ordinaire", sens=-1,
             source="Insee, comptes nationaux")

    # Prestations exportées par ménage : identiques aux cibles si la chaîne d'export est intacte.
    cib = {c["marge"]: c["cible"] for c in pa["calage"]}
    for champ_m, cle in [("rsa", "rsa Md€"), ("ppa", "ppa Md€"), ("aah", "aah Md€"), ("aideLogement", "aide_logement Md€")]:
        comparer("Prestations exportées", f"{champ_m} versé", "France", (w * np.asarray(m[champ_m], float)).sum() / 1e9,
                 cib[cle], "Md€", origine="calé")
    pf = (w * np.asarray(m["prestationsFamiliales"], float)).sum() / 1e9
    pf_cal = sum(cib[f"{v} Md€"] for v in ("af", "cf", "ars", "asf", "paje_base"))
    comparer("Prestations exportées", "prestations familiales (5 modélisées)", "France", pf, pf_cal, "Md€", origine="calé")
    drees = jl(f"{DON}/cibles_drees.json")
    pf_tot = drees["minimaSociaux"]["valeurs"]["prestations_familiales_total"]["depense"] / 1e3
    comparer("Prestations exportées", "prestations familiales (toutes)", "France", pf, pf_tot, "Md€",
             attendu="seules AF, CF, ASF, PAJE de base et ARS sont modélisées (pas la PreParE, le CMG, l'AEEH…)", sens=-1,
             source="DREES, minima sociaux 2025")

    # Loyers rapportés aux revenus (contrôle hors calage, Insee).
    lo = pa["controleHorsCalage"]["loyers"]
    for parc, c in lo.items():
        for q, (v, ci) in enumerate(zip(c["parQuartile"], c["cibleParQuartile"])):
            comparer("Loyers / revenus (Insee)", f"taux d'effort, parc {parc}", f"quartile {q + 1}", v, ci, "%",
                     attendu="loyer hors charges et revenus du modèle (2025) ; Insee : définition de l'enquête Logement")
        comparer("Loyers / revenus (Insee)", f"taux d'effort, parc {parc}", "ensemble", c["ensemble"], c["cibleEnsemble"], "%",
                 attendu="loyer hors charges et revenus du modèle (2025) ; Insee : définition de l'enquête Logement")

    # Revenus du patrimoine par âge de la référence (normalisés par tranche sur l'ERFS : calé) et par niveau de vie.
    age_ref = np.asarray(P_["age"])[debut]
    pat = np.asarray(m["patrimoine"], float)
    bornes = [0] + list(erfs["bornesAge"]) + [200]
    for k, nom in enumerate(erfs["tranchesAge"]):
        s = (age_ref >= bornes[k]) & (age_ref < bornes[k + 1])
        comparer("Patrimoine (Insee)", "revenus du patrimoine moyens", nom, (w * pat)[s].sum() / w[s].sum(),
                 erfs["patrimoineMoyen"][k], "€/ménage", origine="calé",
                 attendu="normalisés par tranche d'âge sur l'ERFS (métropole) ; le modèle couvre aussi les DOM")
    rep = erfs["repartition"]
    nv = np.asarray(m["niveauVie"], float)
    o = np.argsort(nv)
    cum = np.cumsum(w[o]) / w.sum()
    g = np.empty(len(w), int)
    g[o] = np.where(cum <= 0.9, 0, np.where(cum <= 0.99, 1, 2))
    proprio = np.asarray(m["logement"]) == m["statutsLogement"].index("proprietaire")
    for k, nom in enumerate(rep["groupes"]):
        s = g == k
        comparer("Patrimoine (Insee)", "part de propriétaires", nom, w[s & proprio].sum() / w[s].sum(),
                 rep["partProprietaires"][k], "part",
                 attendu="groupes du modèle par niveau de vie (ménages) ; Filosofi : revenu initial par UC (personnes)",
                 source="Insee, Filosofi 2021")
        comparer("Patrimoine (Insee)", "part des revenus du patrimoine dans le niveau de vie", nom,
                 (w * pat)[s].sum() / (w * rd)[s].sum(), rep["partPatrimoineNiveauVie"][k], "part", origine="ajusté",
                 attendu="seuls les rapports entre groupes sont ajustés ; groupes approchés par le niveau de vie",
                 source="Insee, Filosofi 2021")

    # Personnes : salariés, non-salariés, chômage.
    sal = np.asarray(P_["salaire"], float)
    bts = jl(f"{DON}/salaires_bts.json.gz")["reperes"]
    comparer("Emploi", "salariés (personnes ayant un salaire)", "France", wp[sal > 0].sum(), bts["salaries"], "personnes",
             attendu="la base tous salariés compte toute personne payée dans l'année, même brièvement ; le modèle, "
                     "les personnes en emploi au recensement", sens=-1, source="Insee, base tous salariés 2023")
    pub = np.asarray(P_["public"]) > 0
    comparer("Emploi", "part des salariés du public", "France", wp[pub & (sal > 0)].sum() / wp[sal > 0].sum(),
             bts["partPublic"], "part", attendu="nombre de salariés du public calé (5,5 M) ; base tous salariés 2023",
             source="Insee, base tous salariés 2023")
    ind = np.asarray(P_["independant"], float)
    ns = jl(f"{DON}/non_salaries.json")
    ref_ns = ns["secteurs"]["Ensemble"]["effectif"] + sum(a["effectif"] for a in ns["agriculture"].values())
    comparer("Emploi", "non-salariés (revenu d'indépendant positif)", "France", wp[ind > 0].sum(), ref_ns, "personnes",
             origine="imputé", attendu="l'Insee compte aussi les non-salariés à revenu nul ou déficitaire (environ 10 %)",
             sens=-1, source="Insee, non-salariés 2022")
    cho = np.asarray(P_["chomage"], float)
    ch = jl(f"{DON}/cibles_chomage.json")
    comparer("Emploi", "allocations chômage versées", "France", (wp * cho).sum() / 1e9, ch["allocations"]["milliardsEuros"],
             "Md€", origine="calé", source="CAE, note n° 90")
    comparer("Emploi", "personnes indemnisées", "France", wp[cho > 0].sum(), ch["unedic"]["indemnises"], "personnes",
             origine="calé", source="Unédic, 4e trimestre 2025")
    base = jl(f"{DATA}/baseline-2025.json")
    comparer("Emploi", "allocations chômage versées", "France", (wp * cho).sum() / 1e9, base["depenses"]["chomage"], "Md€",
             attendu="dépense totale de l'Unédic : allocations, plus cotisations de retraite complémentaire des "
                     "allocataires, contributions à France Travail et gestion", sens=-1, source="référence 2025 du moteur")
    act = np.asarray(P_["activite"])
    s = cho > 0
    a_act = s & (act == m["activites"].index("actif"))
    comparer("Emploi", "part des indemnisés qui travaillent", "France", wp[a_act].sum() / wp[s].sum(),
             (ch["unedic"]["netMoyen"]["sansActivite"] - ch["unedic"]["netMoyen"]["ensemble"])
             / (ch["unedic"]["netMoyen"]["sansActivite"] - ch["unedic"]["netMoyen"]["avecActivite"]), "part", origine="imputé",
             attendu="déduite des montants moyens Unédic (ensemble, sans activité, en cumul)", source="Unédic")

def foyers(f: dict, cp: dict):
    w = np.asarray(f["poids"], float)
    ircom = jl(f"{DATA}/population/ircom-2024.json")["total"]
    base = jl(f"{DATA}/baseline-2025.json")
    an = "revenus 2025 (modèle) contre revenus 2024 (IRCOM)"
    comparer("Impôt sur le revenu (DGFiP)", "foyers fiscaux", "France", w.sum(), ircom["foyers"], "foyers",
             attendu=an + " ; rattachements d'enfants majeurs et couples non mariés simplifiés dans le modèle",
             source="DGFiP, IRCOM 2024")
    sal = np.asarray(f["salaires"], float)
    pen = np.asarray(f["pensions"], float)
    comparer("Impôt sur le revenu (DGFiP)", "salaires et chômage déclarés", "France", (w * sal).sum() / 1e9,
             ircom["salaires"] / 1e9, "Md€", part=1.0, attendu=an + " (hausse des salaires d'environ 2 à 3 %)", sens=+1,
             source="DGFiP, IRCOM 2024")
    comparer("Impôt sur le revenu (DGFiP)", "foyers déclarant des salaires", "France", w[sal > 0].sum(),
             ircom["foyersSalaires"], "foyers", attendu=an, source="DGFiP, IRCOM 2024")
    comparer("Impôt sur le revenu (DGFiP)", "pensions déclarées", "France", (w * pen).sum() / 1e9,
             ircom["pensions"] / 1e9, "Md€", part=1.0,
             attendu=an + " ; l'IRCOM compte aussi les pensions alimentaires et les rentes", source="DGFiP, IRCOM 2024")
    comparer("Impôt sur le revenu (DGFiP)", "foyers déclarant des pensions", "France", w[pen > 0].sum(),
             ircom["foyersPensions"], "foyers", attendu=an, source="DGFiP, IRCOM 2024")
    ir = f["irTotal"]
    comparer("Impôt sur le revenu (DGFiP)", "impôt net", "France", ir, ircom["impotNet"] / 1e9, "Md€", part=1.0,
             attendu=an + " ; législation 2025 dans le modèle", sens=+1, source="DGFiP, IRCOM 2024")
    comparer("Impôt sur le revenu (DGFiP)", "recette d'impôt sur le revenu 2025", "France", ir, base["recettes"]["ir"], "Md€",
             part=1.0, attendu="recette budgétaire (prélèvement à la source, soldes, restitutions de l'année) contre "
                               "impôt calculé sur les revenus 2025", source="référence 2025 du moteur (DGFiP)")
    tot_pen = sum(cp["totaux"].values())
    comparer("Cohérence interne", "pensions brutes (par taux de CSG)", "France", tot_pen, (w * pen).sum() / 1e9, "Md€",
             attendu="pensions brutes contre pensions imposables déclarées (après CSG déductible : un peu moins)",
             sens=+1, source="foyers fiscaux du modèle")
    comparer("Retraites (DREES)", "retraités (par taux de CSG)", "France", sum(cp["retraites"].values()) * 1e6,
             jl(f"{DON}/cibles_drees.json")["retraites"]["effectifDroitDirect"]["valeur"], "personnes", origine="calé",
             source="DREES, retraités de droit direct")


def main():
    idx = json.load(open(f"{P}/index.json"))
    print(f"Précalcul du {idx['genere']} (OpenFisca {idx['openfisca']}, législation {idx['annee']}) : "
          f"{idx['population']['menages']:,} ménages, {idx['population']['foyers']:,} foyers")
    pa = lire("plafond-aides")
    calage(pa)
    menages(lire("menages"), lire("deciles"), pa)
    foyers(lire("foyers-ir"), lire("csg-pensions"))
    imprimer_comparaisons()
    ecrire(SORTIE, precalcul=idx["genere"], population=idx["population"])


if __name__ == "__main__":
    main()
