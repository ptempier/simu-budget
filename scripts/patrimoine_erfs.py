"""Revenus du patrimoine des ménages selon l'âge, pour les imputer dans le précalcul.

Sortie : /out/patrimoine_erfs.json (precalc/donnees/patrimoine_erfs.json), lue par precalc/population.py.

Source unique (inscrite au manifeste) : Insee, enquête Revenus fiscaux et sociaux (ERFS) 2024, « Revenu, niveau de vie et
pauvreté en 2024 » (https://www.insee.fr/fr/statistiques/9167299), c'est-à-dire la source des déciles de niveau de vie
auxquels le précalcul se compare (precalc/leviers.py, DECILES_INSEE_2024) :
- tableau T03 : composition du revenu disponible moyen selon l'âge de la personne de référence (part des revenus du
  patrimoine, en %) ; https://www.insee.fr/fr/statistiques/fichier/9167226/irsocerfs2024_t03.xlsx
- tableau TRD04 : revenu disponible annuel moyen des ménages selon l'âge de la personne de référence (euros 2024) ;
  https://www.insee.fr/fr/statistiques/fichier/9167194/irsocerfs2024_TRD04.xlsx
Revenu du patrimoine moyen par ménage d'une tranche d'âge = part × revenu disponible moyen de la tranche.
Champ : France métropolitaine, ménages ordinaires dont le revenu déclaré est positif ou nul, revenus 2024.
"""
from __future__ import annotations
import io
import json
import sys

import openpyxl

sys.path.insert(0, "/scripts")
from sources_commun import lire_url

URL_T03 = "https://www.insee.fr/fr/statistiques/fichier/9167226/irsocerfs2024_t03.xlsx"
URL_TRD04 = "https://www.insee.fr/fr/statistiques/fichier/9167194/irsocerfs2024_TRD04.xlsx"
PAGE = "https://www.insee.fr/fr/statistiques/9167299"
TRANCHES = ["Moins de 30 ans", "De 30 à 39 ans", "De 40 à 49 ans", "De 50 à 64 ans", "De 65 à 74 ans", "75 ans ou plus"]
BORNES_AGE = [30, 40, 50, 65, 75]          # bornes basses des tranches suivantes (âge de la personne de référence)


def lignes(cle, url):
    wb = openpyxl.load_workbook(io.BytesIO(lire_url(cle, url)), read_only=True, data_only=True)
    return [list(r) for r in wb[wb.sheetnames[0]].iter_rows(values_only=True)]


def norm(s):
    return str(s).strip().replace("et plus", "ou plus") if s is not None else ""


def main():
    # T03 : en-tête = tranches d'âge ; ligne « Revenus du patrimoine ».
    t03 = lignes("patrimoine/insee-erfs2024-t03.xlsx", URL_T03)
    entete = next(r for r in t03 if any(norm(x) == "Moins de 30 ans" for x in r))
    col = {norm(x): i for i, x in enumerate(entete) if x is not None}
    ligne = next(r for r in t03 if norm(r[0]).startswith("Revenus du patrimoine"))
    parts = [float(ligne[col[t]]) / 100 for t in TRANCHES]
    part_ensemble = float(ligne[col["Ensemble"]]) / 100

    # TRD04 : colonnes par année ; on prend 2024.
    trd = lignes("patrimoine/insee-erfs2024-trd04.xlsx", URL_TRD04)
    entete = next(r for r in trd if any(x in (2024, 2024.0, "2024") for x in r))
    j = next(i for i, x in enumerate(entete) if x in (2024, 2024.0, "2024"))
    rd = {norm(r[0]): float(r[j]) for r in trd if r and norm(r[0]) in TRANCHES + ["Ensemble"] and r[j] is not None}
    revenus = [rd[t] for t in TRANCHES]

    moyens = [round(p * r, 1) for p, r in zip(parts, revenus)]
    for t, p, r, m in zip(TRANCHES, parts, revenus, moyens):
        print(f"{t:18s} part {p:6.1%}  revenu disponible {r:8,.0f} €  revenus du patrimoine {m:8,.0f} € par ménage")
    print(f"Ensemble : part {part_ensemble:.1%}, revenu disponible {rd['Ensemble']:,.0f} €")
    sortie = {
        "source": "Insee, enquête Revenus fiscaux et sociaux 2024, tableaux T03 et TRD04",
        "url": PAGE, "urlsTableaux": [URL_T03, URL_TRD04],
        "champ": "France métropolitaine, ménages ordinaires, revenus 2024 (euros 2024)",
        "tranchesAge": TRANCHES, "bornesAge": BORNES_AGE,
        "partPatrimoine": parts, "revenuDisponibleMoyen": revenus, "patrimoineMoyen": moyens,
        "partPatrimoineEnsemble": part_ensemble, "revenuDisponibleMoyenEnsemble": rd["Ensemble"],
    }
    with open("/out/patrimoine_erfs.json", "w") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
