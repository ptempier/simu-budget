"""Dépenses des administrations publiques par fonction (COFOG), qui dépense et nature de dépense : arbre et contrôles.

Source : Eurostat gov_10a_exp (France, millions d'euros), téléchargé par l'API et inscrit au manifeste des sources.
Dimensions : sous-secteur (S13 ensemble consolidé ; S1311 État et organismes divers d'administration centrale, que
Eurostat ne sépare pas ; S1313 collectivités et organismes locaux ; S1314 sécurité sociale), fonction (10 fonctions,
70 sous-fonctions), nature (rémunérations D1, consommations intermédiaires P2, prestations D62 et D632, subventions
D3, revenus de la propriété D4, transferts D7 et D9, investissement P5 et NP, autres impôts D29_D5_D8).

Contrôles (à l'écart près, en Md€) :
  1. total = somme des natures, pour chaque sous-secteur et chaque fonction ;
  2. total = somme des 10 fonctions ; fonction = somme de ses sous-fonctions ;
  3. ensemble consolidé = somme des sous-secteurs − transferts entre sous-secteurs (D4, D7, D9 « versés à »).

Sortie : src/data/depenses/apu-cofog.json (étude, pas encore utilisée par le moteur).
Usage : docker compose --profile tools run --rm depenses-publiques
"""
from __future__ import annotations
import itertools
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import lire_url  # noqa: E402

URL = ("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/gov_10a_exp"
       "?geo=FR&unit=MIO_EUR&sinceTimePeriod=2022")
SORTIE = "/out/depenses/apu-cofog.json"
SOUS_SECTEURS = ["S1311", "S1313", "S1314"]
NATURES = ["D1", "P2", "D62", "D632", "D3", "D4", "D7", "D9", "P5", "NP", "D29_D5_D8"]
LIB_SECTEURS = {"S13": "Ensemble des administrations publiques (consolidé)",
                "S1311": "État et organismes divers d'administration centrale (opérateurs)",
                "S1313": "Collectivités et organismes locaux", "S1314": "Sécurité sociale"}
LIB_NATURES = {"D1": "Rémunérations (cotisations imputées comprises)", "P2": "Consommations intermédiaires",
               "D62": "Prestations sociales en espèces", "D632": "Prestations en nature achetées (soins, logement…)",
               "D3": "Subventions", "D4": "Revenus de la propriété (intérêts)", "D7": "Autres transferts courants",
               "D9": "Transferts en capital", "P5": "Investissement (formation brute de capital)",
               "NP": "Acquisitions nettes de terrains et actifs non produits", "D29_D5_D8": "Impôts payés et divers"}


def lire():
    d = json.loads(lire_url("eurostat/gov_10a_exp_FR", URL, timeout=300))
    dims, taille = d["id"], d["size"]
    cats = [list(d["dimension"][k]["category"]["index"]) for k in dims]
    x = {}
    for flat, v in d["value"].items():
        i, idx = int(flat), []
        for n in reversed(taille):
            idx.append(i % n)
            i //= n
        c = {k: cats[j][j_] for j, (k, j_) in enumerate(zip(dims, reversed(idx)))}
        x[(c["time"], c["sector"], c["cofog99"], c["na_item"])] = float(v) / 1e3   # Md€
    lib = d["dimension"]["cofog99"]["category"]["label"]
    return x, lib, d.get("updated")


def main():
    x, lib, maj = lire()
    annees = sorted({k[0] for k in x})
    fonctions = sorted({k[2] for k in x if len(k[2]) == 4})
    sous = sorted({k[2] for k in x if len(k[2]) == 6})
    g = lambda a, s, c, n: x.get((a, s, c, n), 0.0)   # noqa: E731
    controles, pire = {}, 0.0
    for a in annees:
        e1 = max(abs(sum(g(a, s, c, n) for n in NATURES) - g(a, s, c, "TE"))
                 for s in ["S13", *SOUS_SECTEURS] for c in ["TOTAL", *fonctions, *sous] if (a, s, c, "TE") in x)
        e2 = max(abs(sum(g(a, s, f, "TE") for f in fonctions) - g(a, s, "TOTAL", "TE")) for s in ["S13", *SOUS_SECTEURS])
        e2b = max(abs(sum(g(a, s, c, "TE") for c in sous if c.startswith(f)) - g(a, s, f, "TE"))
                  for s in ["S13", *SOUS_SECTEURS] for f in fonctions if any(c.startswith(f) for c in sous))
        somme = sum(g(a, s, "TOTAL", "TE") for s in SOUS_SECTEURS)
        interne = sum(g(a, s, "TOTAL", f"{it}_{r}") for s, r in itertools.product(SOUS_SECTEURS, SOUS_SECTEURS) if s != r
                      for it in ["D4", "D7", "D9"])
        e3 = somme - interne - g(a, "S13", "TOTAL", "TE")
        controles[a] = {"natures": round(e1, 3), "fonctions": round(e2, 3), "sous_fonctions": round(e2b, 3),
                        "consolidation": round(e3, 3), "somme_sous_secteurs": round(somme, 1),
                        "transferts_internes": round(interne, 1), "total_consolide": round(g(a, "S13", "TOTAL", "TE"), 1)}
        pire = max(pire, e1, e2, e2b, abs(e3))
        print(f"{a} : total {g(a, 'S13', 'TOTAL', 'TE'):.1f} Md€ ; écarts natures {e1:.3f}, fonctions {e2:.3f}, "
              f"sous-fonctions {e2b:.3f}, consolidation {e3:+.3f} (Σ sous-secteurs {somme:.1f} − transferts internes {interne:.1f})")
    if pire > 0.05:
        sys.exit(f"Contrôles en échec : écart maximal {pire:.3f} Md€")

    def bloc(a, s, c):
        return {n: round(g(a, s, c, n), 2) for n in ["TE", *NATURES] if (a, s, c, n) in x}

    arbre = {}
    for a in annees:
        arbre[a] = {}
        for s in ["S13", *SOUS_SECTEURS]:
            arbre[a][s] = {"TOTAL": bloc(a, s, "TOTAL")}
            for f in fonctions:
                arbre[a][s][f] = bloc(a, s, f) | {"sous": {c: bloc(a, s, c) for c in sous if c.startswith(f) and (a, s, c, "TE") in x}}
            arbre[a][s]["versements"] = {r: round(sum(g(a, s, "TOTAL", f"{it}_{r}") for it in ["D4", "D7", "D9"]), 2)
                                         for r in SOUS_SECTEURS if r != s} if s != "S13" else {}
    sortie = {
        "description": "Dépenses des administrations publiques par sous-secteur, fonction (COFOG) et nature, en Md€ courants. "
                       "Étude : pas encore utilisée par le moteur.",
        "source": {"titre": f"Eurostat gov_10a_exp, France (mise à jour {maj[:10] if maj else '?'})", "url": URL},
        "note": "Les années publiées s'arrêtent à 2024 (2025 annoncée dans les dimensions, sans valeurs à cette date). "
                "S1311 réunit l'État et ses opérateurs. « versements » : transferts versés aux autres sous-secteurs, "
                "retirés lors de la consolidation (S13).",
        "secteurs": LIB_SECTEURS, "natures": LIB_NATURES, "fonctions": {k: lib[k] for k in ["TOTAL", *fonctions, *sous]},
        "controles": controles, "arbre": arbre,
    }
    os.makedirs(os.path.dirname(SORTIE), exist_ok=True)
    with open(SORTIE, "w") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Écrit : {SORTIE} ({len(annees)} années, {len(fonctions)} fonctions, {len(sous)} sous-fonctions)")


if __name__ == "__main__":
    main()
