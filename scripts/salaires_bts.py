"""Salaires par profession, pour imputer le salaire de chaque salarié du précalcul.

Sortie : /out/salaires_bts.json.gz (precalc/donnees/salaires_bts.json.gz), lue par precalc/population.py.

Source : Insee, base tous salariés 2023, fichier détail « Salariés » super-anonymisé (FD_SALAAN_2023.parquet,
https://www.insee.fr/fr/statistiques/8730395), téléchargé dans donnees-brutes/bts2023 par
  docker compose --profile tools run --rm telecharger bts2023
(fichier inscrit au manifeste sources/manifeste.json ; descriptif des variables téléchargé avec lui).
Une ligne par salarié (tous employeurs, public compris, France), pondération POND (12) : profession PCS-ESE sur 4 positions,
domaine de l'employeur (DOMEMPL_EM 1 à 5 : public), sexe, âge, condition d'emploi (CPFD : temps partiel P), contrat
(CONT_TRAV, TYP_EMPLOI), heures salariées de l'année (NBHEUR_TOT), durée de paie (DUREE, jours sur 360),
rémunération nette annuelle en 24 tranches (TRNNETO ; la dernière, 50 000 € et plus, est ouverte).

Le précalcul tire pour chaque salarié du recensement un « donneur » dans sa cellule : on garde la tranche de salaire et
la quotité (durée de paie de l'année pour un temps complet ; heures / 1 820 pour un temps partiel). Les donneurs sont pondérés par POND × DUREE / 360 : le recensement
saisit les personnes en emploi à une date, avec une probabilité proportionnelle à leur durée d'emploi dans l'année.
Cellules, de la plus fine à la plus large (une cellule fine n'est gardée qu'avec au moins MIN_DONNEURS lignes) :
  1. profession (4 positions), public, contrat, temps partiel, sexe, âge (5 tranches) ;
  2. profession, public, contrat, temps partiel ;
  3. profession, contrat, temps partiel ;
  4. profession sur 3 positions, contrat, temps partiel ;
  5. catégorie sociale sur 2 positions, contrat, temps partiel ;
  6. contrat, temps partiel.
Chaque cellule : liste de [tranche, classe de quotité (0 à 9 : dixièmes, 10 : temps plein), poids relatif] (poids arrondis,
somme ≈ 10 000). Fichier compressé (gzip).
"""
from __future__ import annotations
import gzip
import json
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, "/scripts")

FICHIER = "/bts/FD_SALAAN_2023.parquet"
MIN_DONNEURS = 30
HEURES_TEMPS_PLEIN = 1820.0          # 35 h × 52 semaines : valeur la plus fréquente des temps complets de la base
# Bornes des tranches TRNNETO (descriptif des variables, annexe « Salariés ») ; la dernière est ouverte (50 000 € et plus).
BORNES = [0, 200, 500, 1000, 1500, 2000, 3000, 4000, 6000, 8000, 10000, 12000, 14000, 16000, 18000, 20000, 22000,
          24000, 26000, 28000, 30000, 35000, 40000, 50000]
AGES = [25, 35, 45, 55]               # tranches d'âge : <25, 25-34, 35-44, 45-54, 55+


def main():
    b = pd.read_parquet(FICHIER, columns=["PCS", "DOMEMPL_EM", "SEXE", "AGE", "CPFD", "CONT_TRAV", "TYP_EMPLOI",
                                           "NBHEUR_TOT", "TRNNETO", "DUREE", "POND"])
    n0 = len(b)
    b = b[b.TRNNETO.notna() & b.PCS.notna() & (b.PCS.str.len() == 4)].copy()
    print(f"{n0} lignes, {len(b)} avec profession et tranche de salaire")
    b["pcs"] = b.PCS.str.upper()
    b["pub"] = np.where(b.DOMEMPL_EM.isin(["1", "2", "3", "4", "5"]), "1", "0")
    b["contrat"] = np.select([(b.TYP_EMPLOI == "A") | (b.CONT_TRAV == "APP"), b.CONT_TRAV.isin(["CDD", "TTP", "TOA"])],
                             ["app", "court"], "long")
    b["tp"] = np.where(b.CPFD == "P", "P", "C")
    b["sexe"] = b.SEXE.astype(str)
    b["age"] = np.searchsorted(AGES, b.AGE.fillna(40).to_numpy(), side="right").astype(str)
    b["tranche"] = b.TRNNETO.astype(int)
    # Quotité (fraction d'un temps plein sur l'année) : temps complet (CPFD C ou N) = durée de paie / 360 ; les heures d'un
    # temps complet varient trop (médiane 1 772) pour servir de mesure. Temps partiel : heures / 1 820, au plus la durée de paie.
    duree = np.clip(b.DUREE.fillna(360).to_numpy(), 1, 360) / 360
    quot = np.where(b.tp.to_numpy() == "P", np.minimum(b.NBHEUR_TOT.fillna(0).to_numpy() / HEURES_TEMPS_PLEIN, duree), duree)
    # Classe de quotité : k = 0 à 9 pour [k/10 ; (k+1)/10[, 10 pour un temps plein sur l'année (1 820 heures ou plus).
    b["qbin"] = np.where(quot >= 0.999, 10, np.minimum((quot * 10).astype(int), 9))
    b["w"] = b.POND * np.clip(b.DUREE.fillna(360), 1, 360) / 360

    niveaux = [["pcs", "pub", "contrat", "tp", "sexe", "age"], ["pcs", "pub", "contrat", "tp"], ["pcs", "contrat", "tp"],
               ["pcs3", "contrat", "tp"], ["cs2", "contrat", "tp"], ["contrat", "tp"]]
    b["pcs3"] = b.pcs.str[:3]
    b["cs2"] = b.pcs.str[:2]
    cellules = {}
    for i, cles in enumerate(niveaux, start=1):
        g = b.groupby(cles + ["tranche", "qbin"], observed=True).agg(w=("w", "sum"), n=("w", "size")).reset_index()
        tot = g.groupby(cles, observed=True).agg(W=("w", "sum"), N=("n", "sum")).reset_index()
        garder = tot if i >= 5 else tot[tot.N >= MIN_DONNEURS]
        g = g.merge(garder, on=cles)
        g["cle"] = f"{i}|" + g[cles].astype(str).agg("|".join, axis=1)
        g["p"] = (g.w / g.W * 10000).round().astype(int)
        g = g[g.p > 0]
        for cle, d in g.groupby("cle"):
            cellules[cle] = d[["tranche", "qbin", "p"]].to_numpy().tolist()
        print(f"niveau {i} ({', '.join(cles)}) : {garder.shape[0]} cellules gardées sur {tot.shape[0]}")

    # Repères pour les contrôles : effectif pondéré et salaire net moyen par tranche (milieu de tranche ; dernière : borne).
    milieu = np.array([(BORNES[k] + BORNES[k + 1]) / 2 for k in range(len(BORNES) - 1)] + [BORNES[-1]])
    w = b.POND.to_numpy()
    reperes = {
        "salaries": round(float(w.sum())),
        "partTrancheOuverte": round(float(w[b.tranche.to_numpy() == 23].sum() / w.sum()), 4),
        "masseNetteHorsTrancheOuverteMd": round(float((w * milieu[b.tranche.to_numpy()])[b.tranche.to_numpy() < 23].sum()) / 1e9, 1),
        "partPublic": round(float(w[b.pub.to_numpy() == "1"].sum() / w.sum()), 4),
    }
    print("repères :", reperes)
    sortie = {
        "source": "Insee, base tous salariés 2023, fichier détail « Salariés » (FD_SALAAN_2023), https://www.insee.fr/fr/statistiques/8730395",
        "champ": "salariés de l'année 2023, tous employeurs, France ; rémunération nette annuelle (TRNNETO) en tranches",
        "bornesTranches": BORNES, "heuresTempsPlein": HEURES_TEMPS_PLEIN, "agesTranches": AGES, "minDonneurs": MIN_DONNEURS,
        "niveaux": niveaux, "reperes": reperes, "cellules": cellules,
    }
    texte = json.dumps(sortie, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with open("/out/salaires_bts.json.gz", "wb") as f:     # mtime=0 : fichier identique d'une exécution à l'autre
        f.write(gzip.compress(texte, mtime=0))
    print(f"{len(cellules)} cellules écrites")


if __name__ == "__main__":
    main()
