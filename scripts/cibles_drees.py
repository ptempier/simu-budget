"""Effectifs DREES des minima sociaux et de la prime d'activité, marges de calage du précalcul.

Met à jour les effectifs de /out/cibles_drees.json (precalc/donnees/cibles_drees.json), lu par precalc/main.py. Les autres
chiffres de ce fichier (dépenses, prestations familiales, retraites, non-recours) restent recopiés des publications PDF :
le site de la DREES refuse les téléchargements scriptés, son espace open data les accepte mais ne publie les dépenses
qu'en euros constants.

Source (inscrite au manifeste) : DREES, open data, jeu « Minima sociaux, RSA et prime d'activité »
(https://data.drees.solidarites-sante.gouv.fr/explore/dataset/336_minima-sociaux-rsa-et-prime-d-activite/) :
- « Minima sociaux : données nationales par dispositif », tableau 2 : allocataires au 31 décembre, France (RSA, AAH) ;
- « RSA et prime d'activité : données nationales », tableau 1, bloc France : allocataires de la prime d'activité.
Année : fin 2023, celle des dépenses du PDF (vue d'ensemble de l'édition 2025) avec lesquelles les effectifs vont de pair.
"""
from __future__ import annotations
import io
import json
import sys

import openpyxl

sys.path.insert(0, "/scripts")
from sources_commun import lire_url

ANNEE = 2023
JEU = "https://data.drees.solidarites-sante.gouv.fr/explore/dataset/336_minima-sociaux-rsa-et-prime-d-activite/"
API = "https://data.drees.solidarites-sante.gouv.fr/api/explore/v2.1/catalog/datasets/336_minima-sociaux-rsa-et-prime-d-activite/attachments/"
URL_MINIMA = API + "minima_sociaux_donnees_nationales_par_dispositifxlsx"
URL_RSA_PPA = API + "rsa_et_prime_dactivite_donnees_nationalesxlsx"
SORTIE = "/out/cibles_drees.json"


def feuille(cle, url, nom):
    wb = openpyxl.load_workbook(io.BytesIO(lire_url(cle, url)), read_only=True, data_only=True)
    return [list(r) for r in wb[nom].iter_rows(values_only=True)]


def bloc_france(lignes, titre):
    """Lignes du bloc « France » (pas « France métropolitaine ») dont le titre contient `titre` : {libellé: {année: valeur}}."""
    texte = lambda r: " ".join(str(x) for x in r if x is not None)
    # Le titre général de la feuille (« Tableau n … ») ne sert que s'il n'y a pas de bloc France à part.
    candidats = [i for i, r in enumerate(lignes) if titre in texte(r) and "France" in texte(r) and "métropolitaine" not in texte(r)]
    blocs = [i for i in candidats if not texte(lignes[i]).startswith("Tableau")]
    debut = (blocs or candidats)[0]
    entete = next(r for r in lignes[debut + 1:] if sum(isinstance(x, int) and 1990 <= x <= 2100 for x in r) >= 3)
    cols = {x: j for j, x in enumerate(entete) if isinstance(x, int)}
    out = {}
    for r in lignes[lignes.index(entete) + 1:]:
        lib = next((str(x).strip() for x in r if x is not None), "")
        if not lib or lib.startswith(("Note", "(", "Lecture", "Champ", "Source")) or titre in lib:
            break
        out[lib] = {a: r[j] for a, j in cols.items()}
    return out


def valeur(bloc, debut_libelle):
    lib = debut_libelle if debut_libelle in bloc else next(k for k in bloc if k.startswith(debut_libelle))
    return float(bloc[lib][ANNEE]), lib


def main():
    minima = bloc_france(feuille("drees/minima-sociaux-donnees-nationales.xlsx", URL_MINIMA, "Tableau 2"), "Nombre d'allocataires")
    rsa_ppa = bloc_france(feuille("drees/rsa-prime-activite-donnees-nationales.xlsx", URL_RSA_PPA, "Tableau 1"), "Nombre d'allocataires")
    effectifs = {
        "rsa": valeur(minima, "Revenu de solidarité active"),
        "aah": valeur(minima, "Allocation aux adultes handicapés"),
        "ppa": valeur(rsa_ppa, "Prime d'activité"),
    }
    d = json.load(open(SORTIE, encoding="utf-8"))
    ms = d["minimaSociaux"]
    for v, (x, lib) in effectifs.items():
        avant = ms["valeurs"][v].get("effectif")
        ms["valeurs"][v]["effectif"] = round(x / 1000, 1)
        print(f"{v:4s} fin {ANNEE} : {x:,.0f} allocataires ({lib[:60]}) ; avant : {avant} milliers")
    ms["sourceEffectifs"] = {
        "source": f"DREES, open data, « Minima sociaux, RSA et prime d'activité » : allocataires au 31 décembre {ANNEE}, France "
                  "(minima sociaux, données nationales par dispositif, tableau 2 ; RSA et prime d'activité, données nationales, "
                  "tableau 1) ; téléchargé par scripts/cibles_drees.py",
        "url": JEU, "fichiers": [URL_MINIMA, URL_RSA_PPA], "annee": ANNEE, "variables": sorted(effectifs),
    }
    with open(SORTIE, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
        f.write("\n")


if __name__ == "__main__":
    main()
