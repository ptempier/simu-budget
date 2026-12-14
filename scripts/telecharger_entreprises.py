"""Téléchargement des sources de la base d'entreprises dans donnees-brutes/entreprises (≈ 1,4 Go), avec un manifeste.

Chaque fichier déjà présent est conservé (option --force pour tout reprendre). Le manifeste sources.json garde, pour
chaque fichier, l'URL, la date de téléchargement, la taille et l'empreinte SHA-256 : deux bases construites à des dates
différentes se comparent ainsi sur leurs entrées. Les jeux INPI, Sirene et GLEIF sont mis à jour en continu : un
nouveau téléchargement donne une base légèrement différente.

Usage : docker compose --profile tools run --rm telecharger-entreprises [--force]
"""
from __future__ import annotations
import datetime as dt
import hashlib
import json
import os
import sys
import urllib.request

D = "/d"
UA = {"User-Agent": "Mozilla/5.0 (simu-budget)"}
INPI = ("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/ratios_inpi_bce/exports/parquet"
        "?select=siren,date_cloture_exercice,chiffre_d_affaires,marge_brute,ebe,ebit,resultat_net,"
        "resultat_courant_avant_impots_sur_ca,type_bilan,confidentiality&where=date_cloture_exercice%3E%3D'2021-01-01'")
DGFIP = "https://www.impots.gouv.fr/sites/default/files/media/9_statistiques/0_etudes_et_stats/1_statistiques/2_impots_professionnels"
URSSAF = "https://open.urssaf.fr/api/explore/v2.1/catalog/datasets"


def json_de(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return json.load(r)


def url_sirene():
    d = json_de("https://www.data.gouv.fr/api/1/datasets/base-sirene-des-entreprises-et-de-leurs-etablissements-siren-siret/")
    for r in d["resources"]:
        if r["format"] == "parquet" and "StockUniteLegale " in r["title"] and "Historique" not in r["title"]:
            return r["url"]
    raise SystemExit("Fichier Sirene StockUniteLegale (parquet) introuvable sur data.gouv.fr")


def urls_gleif():
    d = json_de("https://goldencopy.gleif.org/api/v2/golden-copies/publishes/latest")["data"]
    return d["lei2"]["full_file"]["csv"]["url"], d["rr"]["full_file"]["csv"]["url"]


def sources():
    lei2, rr = urls_gleif()
    return {
        "inpi_ratios_2021plus.parquet": INPI,
        "sirene_ul.parquet": url_sirene(),
        "is_dixiemes.xls": f"{DGFIP}/is/nid_25479_is_dixiemes_ca.xls",
        "n25480.xls": "https://www.impots.gouv.fr/node/25480",      # IS par secteur
        "n25481.xls": "https://www.impots.gouv.fr/node/25481",      # IS par taille
        "DD_esane23m23ep_caracteristiques_taille.xlsx": "https://www.insee.fr/fr/statistiques/fichier/8611562/DD_esane23m23ep_caracteristiques_taille.xlsx",
        "urssaf_exos_tranche.csv": f"{URSSAF}/exos-secteur-prive-tranche-ent/exports/csv?delimiter=%3B",
        "urssaf_masse_tranche.csv": f"{URSSAF}/nombre-etab-effectifs-salaries-et-masse-salariale-secteur-prive-tranche-ent/exports/csv?delimiter=%3B",
        "gleif/lei2.csv.zip": lei2,
        "gleif/rr.csv.zip": rr,
    }


def telecharger(url, chemin):
    tmp = chemin + ".part"
    h = hashlib.sha256()
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=600) as r, open(tmp, "wb") as f:
        while bloc := r.read(1 << 20):
            f.write(bloc)
            h.update(bloc)
    os.replace(tmp, chemin)
    return h.hexdigest()


def main():
    force = "--force" in sys.argv
    os.makedirs(f"{D}/gleif", exist_ok=True)
    man_path = f"{D}/sources.json"
    manifeste = json.load(open(man_path)) if os.path.exists(man_path) else {}
    for nom, url in sources().items():
        chemin = f"{D}/{nom}"
        if os.path.exists(chemin) and not force:
            print(f"déjà présent : {nom}")
            if nom not in manifeste:   # fichier posé à la main : on l'inscrit avec la date du fichier
                h = hashlib.sha256()
                with open(chemin, "rb") as f:
                    while bloc := f.read(1 << 20):
                        h.update(bloc)
                date = dt.date.fromtimestamp(os.path.getmtime(chemin)).isoformat()
                manifeste[nom] = {"url": url, "date": date, "octets": os.path.getsize(chemin), "sha256": h.hexdigest(),
                                  "note": "inscrit après coup : URL du jour, fichier téléchargé à la date indiquée"}
                json.dump(manifeste, open(man_path, "w"), ensure_ascii=False, indent=1)
            continue
        print(f"téléchargement : {nom}", flush=True)
        sha = telecharger(url, chemin)
        manifeste[nom] = {"url": url, "date": dt.date.today().isoformat(), "octets": os.path.getsize(chemin), "sha256": sha}
        json.dump(manifeste, open(man_path, "w"), ensure_ascii=False, indent=1)
    print("Fichiers prêts. Étapes suivantes : gleif_groupes.py puis base_entreprises.py (voir docker-compose.yml).")


if __name__ == "__main__":
    main()
