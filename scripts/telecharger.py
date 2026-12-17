"""Téléchargement des fichiers sources volumineux dans donnees-brutes/ (non versionné), inscrits au manifeste
sources/manifeste.json (URL, date, taille, SHA-256). Un fichier déjà présent est gardé (--force pour tout reprendre).

Groupes :
  rp2021      recensement 2021, individus localisés à la région (Insee, 592 Mo) : entrée de extrait_rp.py
  bts2023     base tous salariés 2023, fichier détail « Salariés » (Insee, 35 Mo) : entrée de salaires_bts.py
  imports     tableaux DGFiP de l'IR et fichiers Insee (quelques centaines de Ko) : entrée de import_publications.py
  entreprises bilans INPI, Sirene, DGFiP IS, Ésane, Urssaf, GLEIF (≈ 1,4 Go) : entrée de base_entreprises.py

Le stock des comptes annuels saisis INPI (inpi_comptes.py) ne se télécharge pas ici : il faut un compte personnel
data.inpi.fr (rubrique « Mes accès SFTP RNE ») ; le déposer à la main dans donnees-brutes/entreprises/inpi/.

Les jeux INPI, Sirene et GLEIF sont mis à jour en continu : un nouveau téléchargement donne une base un peu différente.

Usage : docker compose --profile tools run --rm telecharger <groupe> [--force]
"""
from __future__ import annotations
import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import UA, telecharger  # noqa: E402

D = "/d"
DGFIP_IS = "https://www.impots.gouv.fr/sites/default/files/media/9_statistiques/0_etudes_et_stats/1_statistiques/2_impots_professionnels"
URSSAF = "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets"
INPI = ("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/ratios_inpi_bce/exports/parquet"
        "?select=siren,date_cloture_exercice,chiffre_d_affaires,marge_brute,ebe,ebit,resultat_net,"
        "resultat_courant_avant_impots_sur_ca,type_bilan,confidentiality&where=date_cloture_exercice%3E%3D'2021-01-01'")


def json_de(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return json.load(r)


def rp2021():
    return {"RP2021_indreg.parquet": "https://www.insee.fr/fr/statistiques/fichier/8205946/RP2021_indreg.parquet"}


def bts2023():
    # Base tous salariés 2023, fichiers de diffusion super-anonymisés (https://www.insee.fr/fr/statistiques/8730395).
    base = "https://www.insee.fr/fr/statistiques/fichier/8730395/"
    return {"FD_SALAAN_2023.parquet": base + "FD_SALAAN_2023.parquet",
            "descriptif_variables_2023.pdf": base + "Descriptif%20des%20variables%20des%20fichiers%20de%20diffusion%20super-anonymises_2023.pdf"}


def imports():
    return {
        "dgfip_ir_25518.xls": "https://www.impots.gouv.fr/node/25518",   # IR par dixième de RFR par part
        "dgfip_ir_25519.xls": "https://www.impots.gouv.fr/node/25519",   # IR par tranche marginale
        "econ-gen-revenu-dispo-pouv-achat-2.xlsx": "https://www.insee.fr/fr/statistiques/fichier/2830244/econ-gen-revenu-dispo-pouv-achat-2.xlsx",
        "if338.xlsx": "https://www.insee.fr/fr/statistiques/fichier/8272803/if338.xlsx",
    }


def entreprises():
    d = json_de("https://www.data.gouv.fr/api/1/datasets/base-sirene-des-entreprises-et-de-leurs-etablissements-siren-siret/")
    sirene = next(r["url"] for r in d["resources"]
                  if r["format"] == "parquet" and "StockUniteLegale " in r["title"] and "Historique" not in r["title"])
    g = json_de("https://goldencopy.gleif.org/api/v2/golden-copies/publishes/latest")["data"]
    return {
        "inpi_ratios_2021plus.parquet": INPI,
        "sirene_ul.parquet": sirene,
        "is_dixiemes.xls": f"{DGFIP_IS}/is/nid_25479_is_dixiemes_ca.xls",
        "n25480.xls": "https://www.impots.gouv.fr/node/25480",      # IS par secteur
        "n25481.xls": "https://www.impots.gouv.fr/node/25481",      # IS par taille
        "DD_esane23m23ep_caracteristiques_taille.xlsx": "https://www.insee.fr/fr/statistiques/fichier/8611562/DD_esane23m23ep_caracteristiques_taille.xlsx",
        "urssaf_exos_tranche.csv": f"{URSSAF}/exos-secteur-prive-tranche-ent/exports/csv?delimiter=%3B",
        "urssaf_masse_tranche.csv": f"{URSSAF}/nombre-etab-effectifs-salaries-et-masse-salariale-secteur-prive-tranche-ent/exports/csv?delimiter=%3B",
        "gleif/lei2.csv.zip": g["lei2"]["full_file"]["csv"]["url"],
        "gleif/rr.csv.zip": g["rr"]["full_file"]["csv"]["url"],
    }


GROUPES = {"rp2021": rp2021, "bts2023": bts2023, "imports": imports, "entreprises": entreprises}


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 1 or args[0] not in GROUPES:
        raise SystemExit(f"Usage : telecharger.py <{'|'.join(GROUPES)}> [--force]")
    groupe = args[0]
    for nom, url in GROUPES[groupe]().items():
        telecharger(f"{groupe}/{nom}", url, f"{D}/{groupe}/{nom}", force="--force" in sys.argv)
    print(f"Groupe {groupe} prêt dans donnees-brutes/{groupe}.")


if __name__ == "__main__":
    main()
