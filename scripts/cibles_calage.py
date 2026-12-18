"""Marges de calage du précalcul publiées par l'Insee : types de ménages, statut d'occupation, emploi, agents de la
fonction publique, salariés au SMIC.

Met à jour /out/cibles_calage.json (precalc/donnees/cibles_calage.json), lu par precalc/population.py et main.py. Chaque
fichier ou page est téléchargé et inscrit au manifeste ; le script s'arrête si un tableau ou une phrase change de forme
(rien n'est deviné) :
  - menages : « Ménages selon la structure familiale » (xlsx, feuille « Figure 1 », dernière année du recensement) ;
  - statutOccupation : « Statut d'occupation des résidences principales » (Insee-SDES, xlsx), même année que les ménages ;
  - emploi : France, portrait social, fiche Emploi (xlsx, figure 1, ligne « Personnes en emploi », dernière année) ;
  - fonctionPublique : Insee Première n° 2065, 2066 et 2067 (pages HTML : agents fin 2023 de chaque versant) ;
  - smic : fiche « Salaire minimum de croissance » (page HTML : salariés ayant bénéficié de la dernière revalorisation).
"""
from __future__ import annotations
import datetime as dt
import html
import io
import json
import re
import sys

import openpyxl

sys.path.insert(0, "/scripts")
from sources_commun import lire_url

SORTIE = "/out/cibles_calage.json"
MENAGES = ("https://www.insee.fr/fr/statistiques/2381514", "https://www.insee.fr/fr/statistiques/fichier/2381514/demo-couple-menage-struct.xlsx")
STATUT = ("https://www.insee.fr/fr/statistiques/2415555", "https://www.insee.fr/fr/statistiques/fichier/2415555/cond-logt-statut-occup.xlsx")
EMPLOI = ("https://www.insee.fr/fr/statistiques/8612530", "https://www.insee.fr/fr/statistiques/fichier/8612530/FPORSOC25-F13.xlsx")
FP = {  # versant : (page, phrase qui donne l'effectif en millions)
    "etat": ("https://www.insee.fr/fr/statistiques/8612453",
             r"Fin (\d{4}), la fonction publique de l.État \(FPE\) emploie en France ([\d,]+) millions? d.agents civils"),
    "territoriale": ("https://www.insee.fr/fr/statistiques/8611947",
                     r"Fin (\d{4}), ([\d,]+) millions? d.agents, y compris bénéficiaires de contrats aidés"),
    "hospitaliere": ("https://www.insee.fr/fr/statistiques/8612479",
                     r"Fin (\d{4}), ([\d,]+) millions? de personnes, y compris bénéficiaires de contrats aidés"),
}
SMIC = ("https://www.insee.fr/fr/statistiques/8733087",
        r"([\d,]+) millions ont bénéficié directement de l.augmentation du Smic au 1 ?er (\w+ \d{4}), soit ([\d,]+) % des salariés")
# Lignes du tableau des ménages → types du modèle (precalc/population.py).
LIGNES_MENAGES = {"d'un homme seul": "homme_seul", "d'une femme seule": "femme_seule", "d'un couple sans enfant": "couple_sans_enfant",
                  "d'un couple avec enfant(s)": "couple_avec_enfants", "d'une famille monoparentale": "monoparentale",
                  "Ensemble des ménages complexes": "complexes", "Ensemble": "total"}
# Lignes du statut d'occupation → statuts du modèle (meublés comptés avec le locatif privé).
LIGNES_STATUT = {"Propriétaires": "proprietaire", "Bailleurs publics": "locataire_hlm", "Bailleurs privés": "locataire_vide",
                 "Logés gratuitement": "loge_gratuitement"}


def nombre(t) -> float:
    return float(str(t).replace("\u202f", "").replace("\xa0", "").replace(" ", "").replace(",", "."))


def texte_page(cle: str, url: str) -> str:
    t = html.unescape(re.sub(r"<[^>]+>", " ", lire_url(cle, url).decode("utf-8")))
    return re.sub(r"\s+", " ", t.replace("\u202f", " ").replace("\xa0", " ").replace("\u2011", "-"))


def lignes_xlsx(cle: str, url: str, feuille: str | None = None) -> list[list]:
    wb = openpyxl.load_workbook(io.BytesIO(lire_url(cle, url)), data_only=True)
    ws = wb[feuille] if feuille else wb.worksheets[0]
    return [[x for x in r if x is not None] for r in ws.iter_rows(values_only=True)]


def libelle(x) -> str:
    """Libellé sans appels de note (« sans enfant1 », « publics¹ ») ni espaces de tête."""
    return re.sub(r"[\d¹²³]+$", "", str(x).replace("\xa0", " ").strip()).strip()


def champ(lignes) -> str:
    return " ".join(str(r[0]) for r in lignes if r and str(r[0]).startswith(("Champ", "Source"))).replace("\xa0", " ")


def menages() -> dict:
    L = lignes_xlsx("insee/menages-structure-familiale.xlsx", MENAGES[1], "Figure 1")
    assert any("en milliers" in str(r[0]) for r in L if r), "unité attendue : en milliers"
    entete = next(r for r in L if r and str(r[0]) == "Type de ménage")
    annee = max(int(x) for x in entete[1:])
    j = [int(x) for x in entete[1:]].index(annee) + 1
    out, dont, precedent = {}, {}, None
    for r in L:
        if not r or len(r) <= j:
            continue
        lib = libelle(r[0])
        if lib in LIGNES_MENAGES:
            out[LIGNES_MENAGES[lib]] = nombre(r[j]); precedent = LIGNES_MENAGES[lib]
        elif lib.startswith("dont avec enfant(s) de moins de 18 ans") and precedent:
            dont[precedent] = nombre(r[j])
    assert set(out) == set(LIGNES_MENAGES.values()), sorted(out)
    assert abs(sum(v for k, v in out.items() if k != "total") - out["total"]) < 1, out   # les types font le total
    return {"source": f"Insee, « Ménages selon la structure familiale », recensement {annee}, effectifs en milliers ; {champ(L)}",
            "url": MENAGES[0], "fichier": MENAGES[1], "annee": annee, "unite": "milliers",
            "types": {k: v for k, v in out.items() if k != "total"}, "avecMineurs": dont, "total": out["total"]}


def statut(annee: int) -> dict:
    L = lignes_xlsx("insee/statut-occupation.xlsx", STATUT[1])
    entete = next(r for r in L if r and str(r[0]) == "Statut d'occupation")
    cols = [str(x) for x in entete[1:]]
    j = cols.index(str(annee)) + 1          # « 2024 (p) » : provisoire, jamais pris pour une année définitive
    out = {LIGNES_STATUT[libelle(r[0])]: nombre(r[j]) for r in L if r and libelle(r[0]) in LIGNES_STATUT}
    assert set(out) == set(LIGNES_STATUT.values()), sorted(out)
    assert abs(sum(out.values()) - 100) < 0.3, out
    return {"source": f"Insee-SDES, « Statut d'occupation des résidences principales », au 1er janvier {annee}, en % ; {champ(L)}",
            "url": STATUT[0], "fichier": STATUT[1], "annee": annee, "unite": "%", "parts": out}


def emploi() -> dict:
    L = lignes_xlsx("insee/fporsoc25-emploi.xlsx", EMPLOI[1], "Figure 1")
    entete = next(r for r in L if r and str(r[0]) == "Caractéristiques")
    ligne = next(r for r in L if r and str(r[0]) == "Personnes en emploi (en milliers)")
    annee = max(int(x) for x in entete[1:])
    v = nombre(ligne[[int(x) for x in entete[1:]].index(annee) + 1])
    return {"source": f"Insee, France, portrait social (novembre 2025), fiche Emploi, figure 1 : personnes en emploi au sens du BIT "
                      f"en {annee}, en milliers ; {champ(L)}",
            "url": EMPLOI[0], "fichier": EMPLOI[1], "annee": annee, "unite": "milliers", "personnesEnEmploi": v}


def fonction_publique() -> dict:
    out, phrases, annees = {}, [], set()
    for versant, (url, motif) in FP.items():
        m = re.search(motif, texte_page(f"insee/fonction-publique-{versant}.html", url))
        if not m:
            raise SystemExit(f"Fonction publique ({versant}) : phrase introuvable ; relire {url}")
        annees.add(int(m.group(1))); out[versant] = nombre(m.group(2)); phrases.append(f"« {m.group(0)} »")
    assert len(annees) == 1, annees
    return {"source": "Insee Première n° 2065, 2066 et 2067 (salaires dans la fonction publique de l'État, territoriale et "
                      "hospitalière) : " + " ; ".join(phrases) + " (militaires non comptés)",
            "url": FP["etat"][0], "pages": [u for u, _ in FP.values()], "annee": annees.pop(), "unite": "millions",
            "agents": out, "total": round(sum(out.values()), 3)}


def smic() -> dict:
    m = re.search(SMIC[1], texte_page("insee/salaire-minimum.html", SMIC[0]))
    if not m:
        raise SystemExit(f"SMIC : phrase introuvable ; relire {SMIC[0]}")
    return {"source": f"Insee, Emploi, chômage, revenus du travail (édition 2026), fiche « Salaire minimum de croissance » : "
                      f"« {m.group(0)} » (enquêtes Acemo de la Dares, secteur privé)",
            "url": SMIC[0], "revalorisation": m.group(2), "unite": "millions", "beneficiaires": nombre(m.group(1)),
            "partSalaries": nombre(m.group(3)) / 100}


def main():
    try:
        d = json.load(open(SORTIE, encoding="utf-8"))
    except FileNotFoundError:
        d = {}
    m = menages()
    nouveau = {"menages": m, "statutOccupation": statut(m["annee"]), "emploi": emploi(),
               "fonctionPublique": fonction_publique(), "smic": smic()}
    aujourd_hui = dt.date.today().isoformat()
    for k, v in nouveau.items():           # date de lecture gardée tant que le contenu ne change pas
        ancien = {x: y for x, y in d.get(k, {}).items() if x != "lu"}
        v["lu"] = d[k]["lu"] if ancien == v and "lu" in d.get(k, {}) else aujourd_hui
    sortie = {"note": "Marges de calage du précalcul publiées par l'Insee (precalc/population.py, main.py), téléchargées et lues "
                      "par scripts/cibles_calage.py (au manifeste ; « lu » : date de lecture).", **nouveau}
    change = json.dumps(sortie, sort_keys=True) != json.dumps(d, sort_keys=True)
    with open(SORTIE, "w", encoding="utf-8") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Ménages {m['annee']} : {m['total']} milliers ; statut : {nouveau['statutOccupation']['parts']}")
    print(f"Emploi {nouveau['emploi']['annee']} : {nouveau['emploi']['personnesEnEmploi']} milliers ; fonction publique "
          f"{nouveau['fonctionPublique']['agents']} M ; SMIC {nouveau['smic']['beneficiaires']} M")
    print(f"mis à jour : {SORTIE}" if change else "inchangé")


if __name__ == "__main__":
    main()
