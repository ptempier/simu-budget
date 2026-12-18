"""Chiffres du chômage utilisés par le précalcul : reclassement des chômeurs du recensement, imputation des allocations,
marges de calage.

Met à jour /out/cibles_chomage.json (precalc/donnees/cibles_chomage.json), lu par precalc/population.py et main.py.
Chaque source est téléchargée et inscrite au manifeste ; le script s'arrête si une page ou un tableau a changé de forme
(rien n'est deviné) :
  - bit : Insee, « Chômage selon le sexe et l'âge » (enquête Emploi), fichier xlsx, feuille « Figure 1 », dernière année ;
  - halo : Insee, « Personnes dans le halo autour du chômage selon le sexe et l'âge », même forme ;
  - unedic : Unédic, « Le montant d'indemnisation chômage au 4e trimestre 2025 » (page HTML : indemnisés, montants
    moyens nets, répartition) ;
  - allocations : CAE, note n° 90 (PDF, page 3 : dépenses d'indemnisation chômage de l'année).
Le bloc « recensement » (définition du chômage au recensement, fiche conseil Insee) est une citation, sans chiffre lu
par le précalcul : il reste recopié.
"""
from __future__ import annotations
import datetime as dt
import html
import io
import json
import re
import sys

import openpyxl
from pypdf import PdfReader

sys.path.insert(0, "/scripts")
from sources_commun import lire_url

SORTIE = "/out/cibles_chomage.json"
URL_BIT = "https://www.insee.fr/fr/statistiques/fichier/2489498/marc-cho-nbr-taux-sexe-age-2.xlsx"
PAGE_BIT = "https://www.insee.fr/fr/statistiques/2489498"
URL_HALO = "https://www.insee.fr/fr/statistiques/fichier/2437842/marc-cho-nbr-halo-sexe-age.xlsx"
PAGE_HALO = "https://www.insee.fr/fr/statistiques/2437842"
URL_UNEDIC = "https://www.unedic.org/publications/le-montant-dindemnisation-chomage-au-4e-trimestre-2025"
URL_CAE = "https://cae-eco.fr/static/pdf/CAE090_Assurance-chomage_260414.pdf"
TRANCHES = ["15-24 ans", "25-49 ans", "50 ans ou plus"]     # en-tête attendu des tableaux Insee
BORNES = [[15, 24], [25, 49], [50, 200]]                     # mêmes tranches, en âges révolus (200 : sans limite)


def nombre(texte: str) -> float:
    """« 2,7 » → 2.7 ; « 1 040 » → 1040."""
    return float(texte.replace("\u202f", "").replace("\xa0", "").replace(" ", "").replace(",", "."))


def tableau_insee(cle: str, url: str) -> dict:
    """Feuille « Figure 1 » des séries longues Insee par sexe et âge : en milliers, une ligne par année, colonnes
    Femmes / Hommes / Ensemble pour chaque tranche puis pour l'ensemble. Renvoie la dernière année."""
    wb = openpyxl.load_workbook(io.BytesIO(lire_url(cle, url)), read_only=True, data_only=True)
    lignes = [list(r) for r in wb["Figure 1"].iter_rows(values_only=True)]
    texte = lambda r: [str(x).strip() for x in r if x is not None]
    i = next(k for k, r in enumerate(lignes) if texte(r)[:1] == ["Année"])
    assert texte(lignes[i])[1:] == TRANCHES + ["Ensemble"], texte(lignes[i])
    assert texte(lignes[i + 1]) == ["Femmes", "Hommes", "Ensemble"] * 4, texte(lignes[i + 1])
    assert "en milliers" in [x.lower() for r in lignes[:i] for x in texte(r)], "unité attendue : en milliers"
    annees = [r for r in lignes[i + 2:] if isinstance(r[0], int)]
    r = max(annees, key=lambda r: r[0])
    v = [int(round(x)) for x in r[1:13]]
    par_sexe = {"1": [v[3 * k + 1] for k in range(3)], "2": [v[3 * k] for k in range(3)]}
    for k in range(4):                                       # cohérence : femmes + hommes = ensemble (arrondis)
        assert abs(v[3 * k] + v[3 * k + 1] - v[3 * k + 2]) <= 1, (r[0], v)
    notes = [re.sub(r"\s+", " ", x) for r in lignes[i + 2:] for x in texte(r) if x.startswith(("Champ", "Note", "Source"))]
    return {"annee": r[0], "valeurs": par_sexe, "total": v[11], "notes": notes}


def unedic() -> dict:
    t = html.unescape(re.sub(r"<[^>]+>", " ", lire_url("unedic/indemnisation-t4-2025.html", URL_UNEDIC).decode("utf-8")))
    t = re.sub(r"\s+", " ", t.replace("\u202f", " ").replace("\xa0", " "))

    def cherche(motif: str) -> re.Match:
        m = re.search(motif, t)
        if not m:
            raise SystemExit(f"Unédic : phrase introuvable ({motif}) ; la page a changé, relire {URL_UNEDIC}")
        return m

    pris = cherche(r"Sur les ([\d,]+) millions de personnes prises en charge par l.Assurance chômage au "
                   r"(\d)e trimestre (\d{4}), ([\d,]+) millions sont indemnisées")
    ens = cherche(r"allocation mensuelle nette versée aux allocataires de l.Assurance chômage est de ([\d  ]+) €")
    cumul = cherche(r"cumuler leur salaire avec une partie de leur allocation ont reçu en moyenne ([\d  ]+) €")
    sans = cherche(r"n.ont pas travaillé du tout ont reçu ([\d  ]+) € d.allocation en moyenne")
    sous = cherche(r"(\d+) % touchent une indemnisation inférieure à 1000 € nets mensuels")
    dessus = cherche(r"et (\d+) % touchent plus de 2000 €")
    return {
        "source": f"Unédic, « Le montant d'indemnisation chômage au {pris.group(2)}e trimestre {pris.group(3)} », "
                  f"fichier national des allocataires : « {pris.group(0)} » ; allocation mensuelle nette moyenne "
                  f"{ens.group(1).strip()} € ({sans.group(1).strip()} € sans activité, {cumul.group(1).strip()} € en cumulant "
                  f"avec un salaire) ; {sous.group(1)} % sous 1 000 € nets, {dessus.group(1)} % au-dessus de 2 000 €",
        "url": URL_UNEDIC,
        "periode": f"{pris.group(2)}e trimestre {pris.group(3)}",
        "indemnises": int(round(nombre(pris.group(4)) * 1e6)),
        "netMoyen": {"ensemble": nombre(ens.group(1)), "sansActivite": nombre(sans.group(1)), "avecActivite": nombre(cumul.group(1))},
        "partNetSous1000": int(sous.group(1)) / 100,
        "partNetAuDessus2000": int(dessus.group(1)) / 100,
    }


def cae() -> dict:
    pdf = PdfReader(io.BytesIO(lire_url("cae/note-90-assurance-chomage.pdf", URL_CAE)))
    for n, page in enumerate(pdf.pages, 1):
        t = re.sub(r"\s+", " ", page.extract_text() or "")
        m = re.search(r"La France consacre [\d,]+ % du PIB \(([\d,]+) milliards d.euros en (\d{4})\) aux dépenses "
                      r"d.indemnisation chômage", t)
        if m:
            return {"source": f"CAE, note n° 90 « Mesurer l'efficacité de l'assurance chômage » (avril 2026), page {n} : "
                              f"« {m.group(0)} » (renvoi à l'Unédic, « Situation financière de l'assurance chômage pour 2025-2027 »)",
                    "url": URL_CAE, "annee": int(m.group(2)), "milliardsEuros": nombre(m.group(1))}
    raise SystemExit(f"CAE : phrase sur les dépenses d'indemnisation introuvable ; relire {URL_CAE}")


def main():
    d = json.load(open(SORTIE, encoding="utf-8"))
    avant = json.dumps(d, ensure_ascii=False, sort_keys=True)
    anciens = {k: dict(v) for k, v in d.items() if isinstance(v, dict)}
    aujourd_hui = dt.date.today().isoformat()
    bit = tableau_insee("insee/chomage-sexe-age.xlsx", URL_BIT)
    halo = tableau_insee("insee/halo-chomage-sexe-age.xlsx", URL_HALO)
    assert bit["annee"] == halo["annee"], (bit["annee"], halo["annee"])
    d["bit"] = {
        "source": f"Insee, « Chômage selon le sexe et l'âge », données annuelles {bit['annee']} (enquête Emploi) ; "
                  + " ".join(bit["notes"]),
        "url": PAGE_BIT, "fichier": URL_BIT, "lu": aujourd_hui, "annee": bit["annee"], "unite": "milliers",
        "sexes": {"1": "hommes", "2": "femmes"}, "tranches": BORNES, "chomeurs": bit["valeurs"], "total": bit["total"]}
    d["halo"] = {
        "source": f"Insee, « Personnes dans le halo autour du chômage selon le sexe et l'âge », données annuelles "
                  f"{halo['annee']} (enquête Emploi) ; " + " ".join(halo["notes"]),
        "url": PAGE_HALO, "fichier": URL_HALO, "lu": aujourd_hui, "annee": halo["annee"], "unite": "milliers",
        "personnes": halo["valeurs"], "total": halo["total"]}
    d["unedic"] = {**unedic(), "lu": aujourd_hui}
    d["allocations"] = {**cae(), "lu": aujourd_hui}
    for bloc in ("bit", "halo", "unedic", "allocations"):
        d[bloc].pop("verifie", None)
        # Date de lecture gardée tant que le contenu ne change pas (le fichier versionné ne bouge qu'avec la source).
        sans_date = lambda b: {k: v for k, v in b.items() if k not in ("lu", "verifie")}
        if bloc in anciens and "lu" in anciens[bloc] and sans_date(anciens[bloc]) == sans_date(d[bloc]):
            d[bloc]["lu"] = anciens[bloc]["lu"]
    d["note"] = ("Chiffres du chômage utilisés par le précalcul (precalc/population.py, main.py) : reclassement des "
                 "chômeurs du recensement, imputation des allocations et marges de calage. Blocs bit, halo, unedic et "
                 "allocations : téléchargés et lus par scripts/cibles_chomage.py (au manifeste ; « lu » : date de lecture). "
                 "Bloc recensement : citation recopiée de la fiche conseil Insee (date de relecture : « verifie »).")
    with open(SORTIE, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"BIT {bit['annee']} : {bit['total']} milliers ({bit['valeurs']}) ; halo : {halo['total']} milliers")
    print(f"Unédic {d['unedic']['periode']} : {d['unedic']['indemnises']:,} indemnisés, net moyen {d['unedic']['netMoyen']}")
    print(f"CAE : {d['allocations']['milliardsEuros']} Md€ en {d['allocations']['annee']}")
    print("inchangé" if json.dumps(d, ensure_ascii=False, sort_keys=True) == avant else f"mis à jour : {SORTIE}")


if __name__ == "__main__":
    main()
