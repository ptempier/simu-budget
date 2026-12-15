"""Dépenses des administrations publiques par sous-secteur, fonction (COFOG) et nature : arbre 2019-2025 et contrôles.

Source : Insee, comptes nationaux annuels (base 2020), « Dépenses des administrations publiques ventilées par fonction »
(https://www.insee.fr/fr/statistiques/8988847), tableaux téléchargés et inscrits au manifeste :
  3.307  dépense consolidée (hors flux internes aux sous-secteurs et entre sous-secteurs) par sous-secteur et fonction :
         S13 ensemble = S1311 administration centrale (S13111 État + S13112 organismes divers, ODAC)
         + S1313 administrations locales + S1314 sécurité sociale. C'est le tronc de l'arbre.
  3.301 à 3.306  dépense de chaque sous-secteur par fonction et par nature (rémunérations D1, consommations
         intermédiaires P2, autres impôts OED, subventions D3, revenus de la propriété D4, prestations D62 et D632,
         transferts D7 et D9, acquisitions d'actifs non financiers P5L), hors flux internes au sous-secteur mais
         avec les versements aux autres sous-secteurs.

Contrôles, chaque année (écart toléré : 0,02 Md€, les montants publiés étant arrondis au million) :
  1. total = somme des natures, pour chaque tableau et chaque fonction ;
  2. total = somme des fonctions ; fonction = somme des sous-fonctions ;
  3. tronc : S1311 = État + ODAC ; S13 = S1311 + S1313 + S1314, fonction par fonction ; S13 = tableau 3.301 ;
  4. consolidation : dépense d'un sous-secteur (3.30x) − sa part consolidée (3.307) = versements aux autres
     administrations, positifs et au plus égaux à ses transferts (D4 + D7 + D9).
Recoupements : Eurostat gov_10a_exp 2024 (1 671,8 Md€) ; référence du moteur 2025 (1 714,1 Md€, gov_10a_main).

Sortie : src/data/depenses/apu-cofog.json (étude, pas encore utilisée par le moteur).
Usage : docker compose --profile tools run --rm depenses-publiques
"""
from __future__ import annotations
import io
import json
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import lire_url  # noqa: E402

PAGE = "https://www.insee.fr/fr/statistiques/8988847"
FICHIER = "https://www.insee.fr/fr/statistiques/fichier/8988847/T_{}_fr.xlsx"
TABLEAUX = {"S13": "3301", "S1311": "3302", "S13111": "3303", "S13112": "3304", "S1313": "3305", "S1314": "3306"}
SECTEURS = {"S13": "Ensemble des administrations publiques", "S1311": "Administration centrale",
            "S13111": "État", "S13112": "Organismes divers d'administration centrale (opérateurs et agences)",
            "S1313": "Administrations locales", "S1314": "Sécurité sociale"}
NATURES = {"D1": "Rémunérations", "P2": "Consommations intermédiaires", "OED": "Autres impôts payés",
           "D3": "Subventions", "D4": "Revenus de la propriété (intérêts)", "D62": "Prestations sociales en espèces",
           "D632": "Prestations en nature achetées (soins, logement…)", "D7": "Autres transferts courants",
           "D9": "Transferts en capital", "P5L": "Investissement et acquisitions d'actifs non financiers"}
TRANSFERTS = ["D4", "D7", "D9"]
ANNEES = list(range(2019, 2026))
TOL = 0.02
REF_EUROSTAT_2024 = 1671.8   # gov_10a_exp, S13, TE (depuis scripts/depenses_publiques.py précédent, 21/10/2026)
REF_MOTEUR_2025 = 1714.1     # src/data/baseline-2025.json, gov_10a_main


def lire(num):
    brut = lire_url(f"insee/depenses-fonction-2025/T_{num}_fr.xlsx", FICHIER.format(num), timeout=120)
    f = pd.read_excel(io.BytesIO(brut), sheet_name=f"T_{num}", header=None)
    annees = [int(a) if pd.notna(a) else None for a in f.iloc[3, 4:]]
    corps = f.iloc[5:]
    corps = corps[corps[2].astype(str).str.match(r"^(_Z|GF\d+)$")]
    lignes = {}
    for _, r in corps.iterrows():
        cle = (str(r[0]), "TOTAL" if r[2] == "_Z" else str(r[2]))
        vals = pd.to_numeric(pd.Series(r.iloc[4:].values), errors="coerce").values
        lignes[cle] = {a: (None if np.isnan(v) else float(v)) for a, v in zip(annees, vals) if a in ANNEES}
    libelles = {("TOTAL" if r[2] == "_Z" else str(r[2])): str(r[3]) for _, r in corps.iterrows()}
    return lignes, libelles


def main():
    tab, lib = {}, {}
    for s, num in TABLEAUX.items():
        tab[s], l = lire(num)
        lib |= l
    tronc, _ = lire("3307")
    fonctions = sorted({c for (_, c) in tronc if len(c) == 4})
    sous = sorted({c for (_, c) in tronc if len(c) == 6})
    v = lambda d, k, a: (d.get(k) or {}).get(a) or 0.0   # noqa: E731

    controles, pire = {}, 0.0
    for a in ANNEES:
        e1 = max(abs(sum(v(tab[s], (n, c), a) for n in NATURES) - v(tab[s], ("OTE", c), a))
                 for s in tab for c in ["TOTAL", *fonctions, *sous] if ("OTE", c) in tab[s])
        e2 = max(abs(sum(v(d, (k, f), a) for f in fonctions) - v(d, (k, "TOTAL"), a))
                 for d, k in [*((tab[s], "OTE") for s in tab), *((tronc, s) for s in SECTEURS)])
        e2b = max(abs(sum(v(d, (k, c), a) for c in sous if c.startswith(f)) - v(d, (k, f), a))
                  for d, k in [*((tab[s], "OTE") for s in tab), *((tronc, s) for s in SECTEURS)] for f in fonctions)
        e3 = max(max(abs(v(tronc, ("S13111", c), a) + v(tronc, ("S13112", c), a) - v(tronc, ("S1311", c), a)),
                     abs(v(tronc, ("S1311", c), a) + v(tronc, ("S1313", c), a) + v(tronc, ("S1314", c), a) - v(tronc, ("S13", c), a)),
                     abs(v(tronc, ("S13", c), a) - v(tab["S13"], ("OTE", c), a)))
                 for c in ["TOTAL", *fonctions, *sous])
        versements, e4 = {}, 0.0
        for s in ["S13111", "S13112", "S1311", "S1313", "S1314"]:
            ecart = v(tab[s], ("OTE", "TOTAL"), a) - v(tronc, (s, "TOTAL"), a)
            plafond = sum(v(tab[s], (n, "TOTAL"), a) for n in TRANSFERTS)
            versements[s] = round(ecart, 2)
            e4 = max(e4, max(0.0, -ecart - TOL), max(0.0, ecart - plafond - TOL))
        controles[a] = {"natures": round(e1, 3), "fonctions": round(e2, 3), "sous_fonctions": round(e2b, 3),
                        "tronc": round(e3, 3), "consolidation_hors_bornes": round(e4, 3),
                        "versements_aux_autres_administrations": versements, "total": round(v(tronc, ("S13", "TOTAL"), a), 1)}
        pire = max(pire, e1, e2, e2b, e3, e4)
        print(f"{a} : total {v(tronc, ('S13', 'TOTAL'), a):7.1f} Md€ ; écarts natures {e1:.3f}, fonctions {e2:.3f}, "
              f"sous-fonctions {e2b:.3f}, tronc {e3:.3f}, consolidation {e4:.3f}")
    if pire > TOL:
        sys.exit(f"Contrôles en échec : écart maximal {pire:.3f} Md€")

    t24, t25 = v(tronc, ("S13", "TOTAL"), 2024), v(tronc, ("S13", "TOTAL"), 2025)
    print(f"Recoupements : 2024 {t24:.1f} contre {REF_EUROSTAT_2024} (Eurostat) ; 2025 {t25:.1f} contre {REF_MOTEUR_2025} (moteur)")
    a = 2025
    print("Tronc consolidé 2025 (Md€) : " + ", ".join(f"{SECTEURS[s]} {v(tronc, (s, 'TOTAL'), a):.1f}"
                                                     for s in ["S13111", "S13112", "S1313", "S1314"]))
    print("Versements aux autres administrations 2025 :", controles[a]["versements_aux_autres_administrations"])

    def noeud(s, c, a):
        n = {"consolide": round(v(tronc, (s, c), a), 3), "non_consolide": round(v(tab[s], ("OTE", c), a), 3)}
        n["natures"] = {k: round(v(tab[s], (k, c), a), 3) for k in NATURES if (tab[s].get((k, c)) or {}).get(a) is not None}
        return n

    arbre = {}
    for a in ANNEES:
        arbre[a] = {}
        for s in SECTEURS:
            arbre[a][s] = {"TOTAL": noeud(s, "TOTAL", a)}
            for f in fonctions:
                arbre[a][s][f] = noeud(s, f, a) | {"sous": {c: noeud(s, c, a) for c in sous if c.startswith(f)}}
    sortie = {
        "description": "Dépenses des administrations publiques par sous-secteur, fonction (COFOG) et nature, Md€ courants, "
                       "2019-2025. « consolide » : hors flux entre administrations (le tronc, dont la somme fait la dépense "
                       "publique) ; « non_consolide » et « natures » : y compris les versements aux autres sous-secteurs. "
                       "Étude : pas encore utilisée par le moteur.",
        "source": {"titre": "Insee, comptes nationaux annuels base 2020, dépenses des administrations publiques ventilées "
                            "par fonction en 2025, tableaux 3.301 à 3.307 (créés le 30/11/2026)", "url": PAGE},
        "secteurs": SECTEURS, "natures": NATURES, "fonctions": {k: lib[k] for k in ["TOTAL", *fonctions, *sous] if k in lib},
        "recoupements": {"eurostat_2024": {"insee": round(t24, 1), "eurostat_gov_10a_exp": REF_EUROSTAT_2024},
                         "moteur_2025": {"insee": round(t25, 1), "baseline": REF_MOTEUR_2025}},
        "controles": controles, "arbre": arbre,
    }
    os.makedirs("/out/depenses", exist_ok=True)
    with open("/out/depenses/apu-cofog.json", "w") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Écrit : /out/depenses/apu-cofog.json ({len(ANNEES)} années, {len(fonctions)} fonctions, {len(sous)} sous-fonctions)")

    # Assiettes compactes pour le moteur (contrôles de vraisemblance, répartition des programmes par fonction) :
    # dépense consolidée 2025 de chaque fonction et sous-fonction, de chaque sous-secteur, et rémunérations (D1).
    an = ANNEES[-1]
    t = arbre[an]["S13"]
    assiettes = {f: round(t[f]["consolide"], 2) for f in fonctions}
    assiettes |= {c: round(t[c[:4]]["sous"][c]["consolide"], 2) for c in sous if c in t[c[:4]]["sous"]}
    assiettes |= {s_: round(arbre[an][s_]["TOTAL"]["consolide"], 2) for s_ in ["S13111", "S13112", "S1313", "S1314"]}
    assiettes["D1"] = round(t["TOTAL"]["natures"].get("D1", 0), 2)
    assiettes |= {f"D1:{s_}": round(arbre[an][s_]["TOTAL"]["natures"].get("D1", 0), 2) for s_ in ["S13111", "S13112", "S1313", "S1314"]}
    compact = {
        "description": f"Assiettes de dépense publique {an} (Insee), Md€ : fonctions et sous-fonctions (dépense consolidée de "
                       "l'ensemble des administrations), sous-secteurs (consolidés), rémunérations D1 (ensemble et par "
                       "sous-secteur). Extrait de apu-cofog.json pour le moteur.",
        "annee": int(an), "source": sortie["source"], "total": round(t["TOTAL"]["consolide"], 2),
        "libelles": {k: lib[k].strip() for k in assiettes if k in lib}, "assiettes": assiettes,
    }
    with open("/out/depenses/assiettes-insee.json", "w") as f:
        json.dump(compact, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Écrit : /out/depenses/assiettes-insee.json ({len(assiettes)} assiettes {an})")


if __name__ == "__main__":
    main()
