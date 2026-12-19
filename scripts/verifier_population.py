"""Vérification de la population du précalcul (ménages et foyers exportés dans public/precalc) face aux données publiées.

Lit ce que le site et le moteur utilisent réellement : les fichiers exportés par le précalcul (index.json, menages,
foyers-ir, deciles, csg-pensions, plafond-aides). Classement des écarts, origines et écarts attendus :
verification_commun.py.

Sans calage : le verdict porte sur la population pondérée par les poids de sondage du recensement
(menages.poidsInitiaux), avant le calage. Un calage peut ramener n'importe quel échantillon sur ses marges ; il ne
prouve donc rien et masquerait les écarts du modèle. Chaque contrôle est refait avec les poids calés (familles
« — après calage »), pour information seulement : ces lignes portent l'origine « après calage » et ne comptent ni dans
les contrôles indépendants ni dans la liste à examiner.

Références, toutes déjà dans le dépôt avec leur source :
  - marges du calage (plafond-aides : avant et après calage, cible ; sources dans index.json) ;
  - déciles de niveau de vie, Insee ERFS 2024 (deciles.bornesInsee) ;
  - revenu disponible moyen par ménage, Insee ERFS 2024 (precalc/donnees/patrimoine_erfs.json) ;
  - revenu disponible brut des ménages 2025, Insee comptes nationaux (src/data/menages-insee.json) ;
  - IRCOM 2024 de la DGFiP : foyers, salaires et pensions déclarés, impôt net (src/data/population/ircom-2024.json) ;
  - recette d'impôt sur le revenu 2025 et dépense d'assurance chômage 2025 (src/data/baseline-2025.json) ;
  - loyers rapportés aux revenus, Insee (contrôle hors calage exporté par le précalcul) ;
  - prestations familiales, DREES ; chômage, Unédic et CAE (precalc/donnees/cibles_chomage.json) (precalc/donnees/cibles_drees.json) ;
  - revenus du patrimoine par âge (ERFS 2024) et répartition par niveau de vie (Filosofi 2021) ;
  - salariés, Insee base tous salariés 2023 (precalc/donnees/salaires_bts.json.gz) ;
  - non-salariés, Insee 2022 (precalc/donnees/non_salaries.json).

Sorties : donnees-brutes/verifications/population.json (local, non versionné) et public/verifications/population.json
(version publiée : seuils, résumés, comparaisons).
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
PUBLIQUE = "/public/population.json"   # public/verifications : version lue par le site (onglet « Vérifications »)
DOM = {"01", "02", "03", "04", "06"}
SANS = ""                       # famille des contrôles faits avec les poids de sondage
AVEC = " — après calage"        # famille des mêmes contrôles avec les poids calés (information)


def lire(nom: str) -> dict:
    idx = json.load(open(f"{P}/index.json"))
    f = idx["leviers"][nom]["fichier"] if nom in idx.get("leviers", {}) else None
    chemin = f"{P}/{f}" if f else glob.glob(f"{P}/{nom}.*.json")[0]
    return json.load(open(chemin))


def jl(chemin: str) -> dict:
    return json.load(gzip.open(chemin) if chemin.endswith(".gz") else open(chemin))


# Marges que la population vise déjà avant calage : leur concordance ne prouve rien.
ORIGINE_MARGES = {
    "chômeurs BIT": ("imputé", "chômeurs du recensement ramenés au tableau BIT par sexe et âge (population.chomeurs_bit)"),
    "chômage indemnisés": ("ajusté", "parts indemnisées (chomage_part_*) déduites de cette cible"),
    "chômage Md€": ("ajusté", "montants moyens Unédic portés en brut par cette cible"),
}


def calage(pa: dict):
    """Marges du calage, mesurées par le précalcul avec les poids de sondage (avant calage) : contrôles indépendants,
    sauf celles que la population vise déjà (ORIGINE_MARGES)."""
    for c in pa["calage"]:
        u = "Md€" if c["marge"].endswith("Md€") else "nombre"
        origine, note = ORIGINE_MARGES.get(c["marge"], (None, None))
        comparer(f"Marges du calage{SANS}", c["marge"], "France", c["avantCalage"], c["cible"], u, origine=origine,
                 attendu=note, source="marges du calage (index.json)")


def controles(w: np.ndarray, m: dict, dec: dict, f: dict, cp: dict, pa: dict, apres: bool):
    """Tous les contrôles de la population pour un jeu de poids des ménages. apres=False : poids de sondage (verdict) ;
    apres=True : poids calés (information, marqués « après calage », hors contrôles indépendants)."""
    suf = AVEC if apres else SANS

    def cmp(famille, *a, origine=None, **k):
        return comparer(famille + suf, *a, origine=("après calage" if apres else origine), **k)

    debut = np.asarray(m["debut"])
    P_ = m["personnes"]
    n_pers = np.diff(np.append(debut, len(P_["age"])))
    wp = np.repeat(w, n_pers)
    wf = np.repeat(w, np.asarray(m["foyers"]))
    age = np.asarray(P_["age"])
    act = np.asarray(P_["activite"])
    etudiant_ref = act[debut] == m["activites"].index("etudiant")
    metro = ~np.isin(np.asarray(m["region"]).astype(str), list(DOM))   # codes de région Insee
    rd = np.asarray(m["revenuDisponible"], float)
    nv = np.asarray(m["niveauVie"], float)
    # Unités de consommation (échelle OCDE modifiée).
    pers_uc = np.where(age >= 14, 0.5, 0.3)
    pers_uc[debut] = 1.0
    uc = np.add.reduceat(pers_uc, debut)

    # Déciles de niveau de vie (personnes ; champ : hors ménages dont la référence est étudiante).
    champ = ~etudiant_ref
    o = np.argsort(nv[champ])
    cum = np.cumsum((w * n_pers)[champ][o]) / (w * n_pers)[champ].sum()
    bornes = [nv[champ][o][np.searchsorted(cum, q / 10)] for q in range(1, 10)]
    if apres:
        assert np.allclose(bornes, dec["bornes"], rtol=2e-3), (bornes, dec["bornes"])
    for k, (b, i) in enumerate(zip(bornes, dec["bornesInsee"])):
        cmp("Niveau de vie (Insee ERFS 2024)", "borne de décile (€/UC/an)", f"D{k + 1}", b, i, "€",
            attendu="modèle : législation et revenus 2025, France entière ; ERFS : revenus 2024, métropole",
            source="Insee, ERFS 2024")
    erfs = jl(f"{DON}/patrimoine_erfs.json")
    s = metro & champ
    cmp("Niveau de vie (Insee ERFS 2024)", "revenu disponible moyen par ménage", "métropole hors étudiants",
        (w * rd)[s].sum() / w[s].sum(), erfs["revenuDisponibleMoyenEnsemble"], "€",
        attendu="revenus 2025 contre 2024 (le modèle devrait être un peu au-dessus)", sens=+1, source="Insee, ERFS 2024")
    rdb = next(a for a in jl(f"{DATA}/menages-insee.json")["annees"] if a["annee"] == 2025)["rdb"]
    cmp("Comptes nationaux 2025", "revenu disponible des ménages", "France", (w * rd).sum() / 1e9, rdb, "Md€",
        part=1.0, attendu="le RDB des comptes nationaux compte aussi les loyers imputés aux propriétaires, "
                          "l'épargne salariale, les revenus des ménages hors logement ordinaire", sens=-1,
        source="Insee, comptes nationaux")

    # Prestations familiales : seules cinq sont modélisées.
    pf = (w * np.asarray(m["prestationsFamiliales"], float)).sum() / 1e9
    drees = jl(f"{DON}/cibles_drees.json")
    cmp("Prestations", "prestations familiales (5 modélisées)", "France", pf,
        drees["minimaSociaux"]["valeurs"]["prestations_familiales_total"]["depense"] / 1e3, "Md€",
        attendu="seules AF, CF, ASF, PAJE de base et ARS sont modélisées (pas la PreParE, le CMG, la prime de naissance…)", sens=-1,
        source="CNAF, prestations d'entretien et de petite enfance 2025, champ CAF")

    # Loyers rapportés aux revenus (même formule que leviers.controle_loyers).
    cl = jl(f"{DON}/loyers.json")["cibles"]
    loyer = np.asarray(m["loyer"], float)
    rev = rd - np.asarray(m["aideLogement"], float)
    rang = rev / uc
    ch = champ & (rev > 0)
    o = np.argsort(rang[ch])
    cw = np.cumsum(w[ch][o]) / w[ch].sum()
    quart = np.searchsorted([rang[ch][o][np.searchsorted(cw, q)] for q in (0.25, 0.5, 0.75)], rang, side="right")
    statut = np.asarray(m["statutsLogement"])[np.asarray(m["logement"])]
    for parc, st in (("social", ["locataire_hlm"]), ("prive", ["locataire_vide", "locataire_meuble"])):
        sel = np.isin(statut, st) & ch
        r = np.array(cl["revenuSurRevenuDisponible"][parc])[quart] * rev
        for q in range(4):
            sq = sel & (quart == q)
            cmp("Loyers / revenus (Insee)", f"taux d'effort, parc {parc}", f"quartile {q + 1}",
                100 * (w * loyer)[sq].sum() / (w * r)[sq].sum(), cl["loyersSurRevenus"][parc][q], "%",
                attendu="loyer hors charges et revenus du modèle (2025) ; Insee : définition de l'enquête Logement",
                source="Insee Première n° 2128")
        cmp("Loyers / revenus (Insee)", f"taux d'effort, parc {parc}", "ensemble",
            100 * (w * loyer)[sel].sum() / (w * r)[sel].sum(), cl["loyersSurRevenusEnsemble"][parc], "%",
            origine="ajusté" if parc == "prive" else None,
            attendu="loyer hors charges et revenus du modèle (2025) ; Insee : définition de l'enquête Logement"
                    + (" ; niveau d'ensemble du privé ajusté (prive_en_place_hors_charges)" if parc == "prive" else ""),
            source="Insee Première n° 2128")

    # Revenus du patrimoine par âge de la référence (normalisés par tranche sur l'ERFS à l'imputation) et par niveau de vie.
    age_ref = age[debut]
    pat = np.asarray(m["patrimoine"], float)
    ba = [0] + list(erfs["bornesAge"]) + [200]
    for k, nom in enumerate(erfs["tranchesAge"]):
        s = (age_ref >= ba[k]) & (age_ref < ba[k + 1])
        cmp("Patrimoine (Insee)", "revenus du patrimoine moyens", nom, (w * pat)[s].sum() / w[s].sum(),
            erfs["patrimoineMoyen"][k], "€/ménage", origine="imputé",
            attendu="normalisés par tranche d'âge sur l'ERFS (métropole) ; le modèle couvre aussi les DOM")
    rep = erfs["repartition"]
    o = np.argsort(nv)
    cum = np.cumsum(w[o]) / w.sum()
    g = np.empty(len(w), int)
    g[o] = np.where(cum <= 0.9, 0, np.where(cum <= 0.99, 1, 2))
    proprio = statut == "proprietaire"
    for k, nom in enumerate(rep["groupes"]):
        s = g == k
        cmp("Patrimoine (Insee)", "part de propriétaires", nom, w[s & proprio].sum() / w[s].sum(),
            rep["partProprietaires"][k], "part",
            attendu="groupes du modèle par niveau de vie (ménages) ; Filosofi : revenu initial par UC (personnes)",
            source="Insee, Filosofi 2021")
        cmp("Patrimoine (Insee)", "part des revenus du patrimoine dans le niveau de vie", nom,
            (w * pat)[s].sum() / (w * rd)[s].sum(), rep["partPatrimoineNiveauVie"][k], "part", origine="ajusté",
            attendu="seuls les rapports entre groupes sont ajustés ; groupes approchés par le niveau de vie",
            source="Insee, Filosofi 2021")

    # Personnes : salariés, non-salariés, chômage, retraités.
    sal = np.asarray(P_["salaire"], float)
    bts = jl(f"{DON}/salaires_bts.json.gz")["reperes"]
    cmp("Emploi", "salariés (personnes ayant un salaire)", "France", wp[sal > 0].sum(), bts["salaries"], "personnes",
        attendu="la base tous salariés compte toute personne payée dans l'année, même brièvement ; le modèle, "
                "les personnes en emploi au recensement", sens=-1, source="Insee, base tous salariés 2023")
    pub = np.asarray(P_["public"]) > 0
    cmp("Emploi", "part des salariés du public", "France", wp[pub & (sal > 0)].sum() / wp[sal > 0].sum(),
        bts["partPublic"], "part", source="Insee, base tous salariés 2023")
    ind = np.asarray(P_["independant"], float)
    ns = jl(f"{DON}/non_salaries.json")
    ref_ns = ns["secteurs"]["Ensemble"]["effectif"] + sum(a["effectif"] for a in ns["agriculture"].values())
    cmp("Emploi", "non-salariés (revenu d'indépendant positif)", "France", wp[ind > 0].sum(), ref_ns, "personnes",
        attendu="l'Insee compte aussi les non-salariés à revenu nul ou déficitaire (environ 10 %)",
        sens=-1, source="Insee, non-salariés 2022")
    cho = np.asarray(P_["chomage"], float)
    chm = jl(f"{DON}/cibles_chomage.json")
    # Allocations (37 Md€) et indemnisés (2,7 M) : marges du calage, contrôlées plus haut.
    base = jl(f"{DATA}/baseline-2025.json")
    cmp("Chômage", "allocations chômage versées", "dépense Unédic", (wp * cho).sum() / 1e9, base["depenses"]["chomage"],
        "Md€", attendu="dépense totale de l'Unédic : allocations, plus cotisations de retraite complémentaire des "
                       "allocataires, contributions à France Travail et gestion", sens=-1,
        source="référence 2025 du moteur")
    s = cho > 0
    nm = chm["unedic"]["netMoyen"]
    cmp("Chômage", "part des indemnisés qui travaillent", "France", wp[s & (act == m["activites"].index("actif"))].sum()
        / wp[s].sum(), (nm["sansActivite"] - nm["ensemble"]) / (nm["sansActivite"] - nm["avecActivite"]), "part", origine="ajusté",
        attendu="déduite des montants moyens Unédic (ensemble, sans activité, en cumul) ; les parts indemnisées du modèle sont réglées sur elle", source="Unédic")
    pen_p = np.asarray(P_["pension"], float)
    # Retraités (16,3 M, DREES) : marge du calage, contrôlée plus haut.

    # Foyers fiscaux face à l'IRCOM (poids du foyer = poids de son ménage).
    ircom = jl(f"{DATA}/population/ircom-2024.json")["total"]
    an = "revenus 2025 (modèle) contre revenus 2024 (IRCOM)"
    cmp("Impôt sur le revenu (DGFiP)", "foyers fiscaux", "France", wf.sum(), ircom["foyers"], "foyers",
        attendu=an + " ; rattachements d'enfants majeurs et couples non mariés simplifiés dans le modèle",
        source="DGFiP, IRCOM 2024")
    fs = np.asarray(f["salaires"], float)
    fp = np.asarray(f["pensions"], float)
    cmp("Impôt sur le revenu (DGFiP)", "salaires et chômage déclarés", "France", (wf * fs).sum() / 1e9,
        ircom["salaires"] / 1e9, "Md€", part=1.0, attendu=an + " (hausse des salaires d'environ 2 à 3 %)", sens=+1,
        source="DGFiP, IRCOM 2024")
    cmp("Impôt sur le revenu (DGFiP)", "foyers déclarant des salaires", "France", wf[fs > 0].sum(),
        ircom["foyersSalaires"], "foyers", attendu=an, source="DGFiP, IRCOM 2024")
    cmp("Impôt sur le revenu (DGFiP)", "pensions déclarées", "France", (wf * fp).sum() / 1e9,
        ircom["pensions"] / 1e9, "Md€", part=1.0,
        attendu=an + " ; l'IRCOM compte aussi les pensions alimentaires et les rentes", source="DGFiP, IRCOM 2024")
    cmp("Impôt sur le revenu (DGFiP)", "foyers déclarant des pensions", "France", wf[fp > 0].sum(),
        ircom["foyersPensions"], "foyers", attendu=an, source="DGFiP, IRCOM 2024")
    ir = (wf * np.asarray(f["irOpenFisca"], float)).sum() / 1e9
    if apres:
        assert abs(ir / f["irTotal"] - 1) < 1e-3, (ir, f["irTotal"])
    cmp("Impôt sur le revenu (DGFiP)", "impôt net", "France", ir, ircom["impotNet"] / 1e9, "Md€", part=1.0,
        attendu=an + " ; législation 2025 dans le modèle", sens=+1, source="DGFiP, IRCOM 2024")
    cmp("Impôt sur le revenu (DGFiP)", "recette d'impôt sur le revenu 2025", "France", ir, base["recettes"]["ir"], "Md€",
        part=1.0, attendu="recette budgétaire (prélèvement à la source, soldes, restitutions de l'année) contre "
                          "impôt calculé sur les revenus 2025", source="référence 2025 du moteur (DGFiP)")
    cmp("Cohérence interne", "pensions brutes (personnes)", "France", (wp * pen_p).sum() / 1e9, (wf * fp).sum() / 1e9,
        "Md€", attendu="pensions brutes contre pensions imposables déclarées (après CSG déductible : un peu moins)",
        sens=+1, source="foyers fiscaux du modèle")
    if apres:
        cmp("Cohérence interne", "pensions brutes (export CSG)", "France", sum(cp["totaux"].values()),
            (wp * pen_p).sum() / 1e9, "Md€", source="personnes du modèle")


def main():
    idx = json.load(open(f"{P}/index.json"))
    print(f"Précalcul du {idx['genere']} (OpenFisca {idx['openfisca']}, législation {idx['annee']}) : "
          f"{idx['population']['menages']:,} ménages, {idx['population']['foyers']:,} foyers")
    pa = lire("plafond-aides")
    m, dec, f, cp = lire("menages"), lire("deciles"), lire("foyers-ir"), lire("csg-pensions")
    print("Verdict : poids de sondage (avant calage). Les lignes « après calage » sont données pour information et "
          "ne comptent pas comme contrôles indépendants.")
    calage(pa)
    controles(np.asarray(m["poidsInitiaux"], float), m, dec, f, cp, pa, apres=False)
    for c in pa["calage"]:
        u = "Md€" if c["marge"].endswith("Md€") else "nombre"
        comparer(f"Marges du calage{AVEC}", c["marge"], "France", c["apresCalage"], c["cible"], u,
                 origine="hors calage" if c.get("horsCalage") else "calé")
    controles(np.asarray(m["poids"], float), m, dec, f, cp, pa, apres=True)
    imprimer_comparaisons()
    verdict = "poids de sondage (avant calage) ; lignes « après calage » pour information"
    ecrire(SORTIE, precalcul=idx["genere"], population=idx["population"], verdict=verdict,
           publique={"chemin": PUBLIQUE, "donnees": idx["genere"], "precalcul": idx["genere"],
                     "population": idx["population"], "verdict": verdict,
                     "source": "précalcul OpenFisca (public/precalc) face aux chiffres publiés (Insee, DGFiP, DREES, Unédic)"})


if __name__ == "__main__":
    main()
