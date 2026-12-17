"""Revenus d'activité des non-salariés par secteur, pour imputer le revenu de chaque indépendant du précalcul.

Sortie : /out/non_salaries.json (precalc/donnees/non_salaries.json), lue par precalc/population.py.

Source (inscrite au manifeste) : Insee Première n° 2012, « Les revenus d'activité des non-salariés en 2022 » (sept. 2024),
fichier de données https://www.insee.fr/fr/statistiques/fichier/8246378/ip2012.xlsx :
- tableau complémentaire 1 : par secteur, part de micro-entrepreneurs, revenu mensuel moyen des non-salariés classiques et
  des micro-entrepreneurs (y compris revenus nuls ou déficitaires) ;
- tableau complémentaire 2 : par secteur, part de revenus nuls ou déficitaires et quantiles des revenus positifs
  (D1, Q1, médiane, Q3, D9) des non-salariés classiques ; mêmes quantiles pour les micro-entrepreneurs ;
- tableau complémentaire 3 : non-salariés classiques par ancienneté (répartition, revenu moyen, part de revenus nuls) ;
- figure de l'encadré : agriculture (régime réel, micro-BA).
Champ : France hors Mayotte, 2022, revenus mensuels en euros.
"""
from __future__ import annotations
import io, json, sys
import openpyxl

sys.path.insert(0, "/scripts")
from sources_commun import lire_url

URL = "https://www.insee.fr/fr/statistiques/fichier/8246378/ip2012.xlsx"
PAGE = "https://www.insee.fr/fr/statistiques/8246378"


def nombre(x):
    if isinstance(x, (int, float)):
        return float(x)
    if isinstance(x, str):
        s = x.replace("\xa0", "").replace(" ", "").replace(",", ".")
        try:
            return float(s)
        except ValueError:
            return None                               # « ns » : non significatif
    return None


def lignes(wb, feuille):
    return [list(r) for r in wb[feuille].iter_rows(values_only=True)]


def main():
    wb = openpyxl.load_workbook(io.BytesIO(lire_url("non-salaries/insee-ip2012.xlsx", URL)), read_only=True, data_only=True)
    secteurs: dict[str, dict] = {}
    for r in lignes(wb, "Tableau complémentaire 1"):
        if isinstance(r[0], str) and nombre(r[1]) is not None and nombre(r[5]) is not None:
            secteurs[r[0].strip()] = {"effectif": nombre(r[1]) * 1000, "partMicro": (nombre(r[2]) or 0) / 100 if nombre(r[2]) is not None else None,
                                      "moyenneClassiques": nombre(r[5]), "moyenneMicro": nombre(r[6])}
    micro = None
    for r in lignes(wb, "Tableau complémentaire 2"):
        if not isinstance(r[0], str) or nombre(r[3]) is None:
            continue
        nom = r[0].strip()
        q = {"partNuls": nombre(r[2]) / 100, "quantiles": [nombre(x) for x in r[3:8]]}
        if nom.startswith("Micro-entrepreneurs"):
            micro = q
        elif nom in secteurs:
            secteurs[nom].update(q)
        elif nom == "Ensemble des non-salariés hors micro-entrepreneurs":
            secteurs.setdefault("Ensemble des classiques", {}).update(q)
    anc = []
    dans = False
    for r in lignes(wb, "Tableau complémentaire 3"):
        if r[0] == "Ancienneté":
            dans = True; continue
        if r[0] == "Sexe":
            break
        if dans and isinstance(r[0], str):
            anc.append({"tranche": r[0], "part": nombre(r[2]) / 100, "moyenne": nombre(r[3]), "partNuls": nombre(r[5]) / 100})
    agri = {}
    for r in lignes(wb, "Figure encadré"):
        if isinstance(r[0], str) and r[0].startswith("Non-salariés du régime agricole imposés au régime réel"):
            agri["reel"] = {"effectif": nombre(r[1]) * 1000, "moyenne": nombre(r[5]), "partNuls": nombre(r[7]) / 100}
        if isinstance(r[0], str) and r[0].startswith("Micro-bénéfices agricoles"):
            agri["microBA"] = {"effectif": nombre(r[1]) * 1000, "moyenne": nombre(r[5]), "partNuls": nombre(r[7]) / 100}
    manque = [s for s, v in secteurs.items() if s != "Ensemble des classiques" and "quantiles" not in v and s not in ("Ensemble", "Indéterminé")]
    if micro is None or len(anc) != 7 or len(agri) != 2 or len(secteurs) < 30:
        raise SystemExit(f"Insee ip2012 : lecture incomplète (secteurs {len(secteurs)}, ancienneté {len(anc)}, agriculture {len(agri)})")
    out = {"annee": 2022, "unite": "euros par mois", "secteurs": secteurs, "micro": micro, "anciennete": anc, "agriculture": agri,
           "sansQuantiles": manque,
           "source": {"titre": "Insee Première n° 2012, « Les revenus d'activité des non-salariés en 2022 » (données)", "url": PAGE}}
    json.dump(out, open("/out/non_salaries.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(secteurs)} lignes de secteur, ancienneté {[a['tranche'] for a in anc]}")
    print("Secteurs sans quantiles (moyenne seule) :", manque)
    print("Micro-entrepreneurs :", micro, "; agriculture :", agri)


if __name__ == "__main__":
    main()
