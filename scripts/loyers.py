"""Loyers au m² par département, pour imputer le loyer de chaque ménage locataire du précalcul.

Sortie : /out/loyers.json (precalc/donnees/loyers.json), lue par precalc/population.py.

Sources (inscrites au manifeste) :
- parc social : SDES, RPLS au 1er janvier 2025, loyer moyen par m² de surface habitable et par département
  (loyer principal, hors charges, logements loués) ;
  https://www.statistiques.developpement-durable.gouv.fr/54-millions-de-logements-locatifs-sociaux-en-france-au-1er-janvier-2025
- parc privé : « Carte des loyers » 2025 (ministère du Logement, ANIL), loyers d'annonce charges comprises au m², par commune,
  pour un logement de référence : appartements de 1 ou 2 pièces (37 m²), de 3 pièces ou plus (72 m²), maisons (92 m²).
  Moyenne départementale pondérée par le nombre d'annonces de la commune (indicateur du volume du marché locatif) ;
  ce sont des loyers de relocation charges comprises : leur niveau est ramené à celui des locataires en place hors charges
  dans population.py (coefficient calé, voir HYP) ;
- cibles de contrôle : Insee Première n° 2128 (sept. 2026), enquête Logement 2023-2024, tableau complémentaire 2 :
  loyers rapportés aux revenus (rapport des sommes) des locataires par parc et quartile de revenu par UC ; tableau
  complémentaire 6 : rapport entre ce revenu et le revenu disponible ;
- niveau des loyers du privé : SDES, rapport du compte du logement 2024 (loyers réels acquittés par les locataires,
  résidences principales louées par secteur).
"""
from __future__ import annotations
import csv, io, json, sys, zipfile
from collections import defaultdict
import openpyxl

sys.path.insert(0, "/scripts")
from sources_commun import lire_url

URL_RPLS = "https://www.statistiques.developpement-durable.gouv.fr/media/8938/download?inline"
PAGE_RPLS = "https://www.statistiques.developpement-durable.gouv.fr/54-millions-de-logements-locatifs-sociaux-en-france-au-1er-janvier-2025"
BASE_CARTE = "https://static.data.gouv.fr/resources/carte-des-loyers-indicateurs-de-loyers-dannonce-par-commune-en-2025/"
CARTE = {"app12": BASE_CARTE + "20251211-144934/pred-app12-mef-dhup.csv",
         "app3": BASE_CARTE + "20251211-144951/pred-app3-mef-dhup.csv",
         "maison": BASE_CARTE + "20251211-145039/pred-mai-mef-dhup.csv"}
PAGE_CARTE = "https://www.data.gouv.fr/datasets/carte-des-loyers-indicateurs-de-loyers-dannonce-par-commune-en-2025"
URL_INSEE = "https://www.insee.fr/fr/statistiques/fichier/9053584/ip2128.xlsx"
PAGE_INSEE = "https://www.insee.fr/fr/statistiques/9053584"
QUARTILES = ["Inférieur à Q1", "Q1 à Q2", "Q2 à Q3", "Supérieur à Q3"]
URL_CSL = "https://www.statistiques.developpement-durable.gouv.fr/media/8828/download?inline"
PAGE_CSL = "https://www.statistiques.developpement-durable.gouv.fr/rapport-du-compte-du-logement-2024"


def compte_logement() -> dict:
    """SDES, rapport du compte du logement 2024 : loyers réels acquittés par les locataires (Md€, hors charges), nombre de
    résidences principales louées par secteur (milliers, figure 2.1), hausse des loyers du secteur libre en 2024."""
    import re
    from pypdf import PdfReader
    txt = "\n".join(pg.extract_text() or "" for pg in PdfReader(io.BytesIO(lire_url("loyers/compte-logement-2024.pdf", URL_CSL, timeout=300))).pages)
    def nombre(motif):
        m = re.search(motif, txt)
        if not m:
            raise SystemExit(f"Compte du logement : motif introuvable {motif!r}")
        return float(m.group(1).replace(" ", "").replace(",", "."))
    return {
        "annee": 2024,
        "loyersReelsMd": nombre(r"Les locataires acquittent ([\d,]+) Md€ de loyers"),
        "logementsLibresMilliers": nombre(r"Secteur libre\*\* \d \d{3} \d \d{3} (\d \d{3}) "),
        "logementsSociauxMilliers": nombre(r"Secteur social\*\* \d \d{3} \d \d{3} (\d \d{3}) "),
        "hausseLoyersLibres2024": nombre(r"Dans le secteur libre, les prix des loyers continuent d.accélérer \(\+ ([\d,]+) %") / 100,
    }


def rpls() -> dict[str, float]:
    z = zipfile.ZipFile(io.BytesIO(lire_url("loyers/rpls-2025.zip", URL_RPLS, timeout=300)))
    wb = openpyxl.load_workbook(io.BytesIO(z.read(z.namelist()[0])), read_only=True, data_only=True)
    rows = list(wb["DEPARTEMENT"].iter_rows(values_only=True))
    codes = list(rows[5])
    j_dep, j_loy, j_nb = codes.index("DEP"), codes.index("loymoy"), codes.index("nb_loues")
    out = {}
    for r in rows[6:]:
        if r[j_dep] and isinstance(r[j_loy], (int, float)):
            out[str(r[j_dep])] = round(float(r[j_loy]), 3)
    # Outre-mer : absents de la feuille des départements ; une région = un département (01 → 971, …, 04 → 974).
    rows = list(wb["REGION"].iter_rows(values_only=True))
    codes = list(rows[5])
    j_reg, j_loy = codes.index("REG"), codes.index("loymoy")
    for r in rows[6:]:
        if r[j_reg] in ("01", "02", "03", "04") and isinstance(r[j_loy], (int, float)):
            out.setdefault(f"97{int(r[j_reg])}", round(float(r[j_loy]), 3))
    if len(out) < 100:
        raise SystemExit(f"RPLS : {len(out)} départements lus, 100 attendus")
    return out


def carte(cle: str, url: str) -> dict[str, float]:
    txt = lire_url(f"loyers/carte-{cle}-2025.csv", url, timeout=300).decode("latin-1")
    somme, poids = defaultdict(float), defaultdict(float)
    for r in csv.DictReader(io.StringIO(txt), delimiter=";"):
        w = float(r["nbobs_com"] or 0) + 1.0          # +1 : les communes sans annonce gardent un poids minimal
        somme[r["DEP"]] += w * float(r["loypredm2"].replace(",", "."))
        poids[r["DEP"]] += w
    return {d: round(somme[d] / poids[d], 3) for d in sorted(somme)}


def cibles_insee() -> dict:
    wb = openpyxl.load_workbook(io.BytesIO(lire_url("loyers/insee-ip2128.xlsx", URL_INSEE)), read_only=True, data_only=True)
    lignes = [list(r) for r in wb["Tableau complémentaire 2"].iter_rows(values_only=True)]
    loyers, q, parc = {"social": {}, "prive": {}}, None, None
    for r in lignes:
        if r[0] == "France métropolitaine":
            break                                    # première partie : France hors Mayotte
        if r[0] in QUARTILES:
            q = QUARTILES.index(r[0])
        if r[1] in ("Locataires du parc social", "Locataires du parc privé"):
            parc = "social" if "social" in r[1] else "prive"
        if r[2] == 2024 and q is not None and parc:
            loyers[parc][q] = r[4]                   # colonne « Loyers » (en % des revenus)
    ratio = {"social": {}, "prive": {}}
    for r in wb["Tableau complémentaire 6"].iter_rows(values_only=True):
        if r[0] in QUARTILES:
            ratio["social"][QUARTILES.index(r[0])], ratio["prive"][QUARTILES.index(r[0])] = r[6], r[7]
    ens = {}
    for r in wb["Figure 1"].iter_rows(values_only=True):
        if r[0] in ("Locataires du parc social", "Locataires du parc privé"):
            parc = "social" if "social" in r[0] else "prive"
        if r[1] == 2024 and parc and parc not in ens and r[0] in (None, ""):
            ens[parc] = r[2]
    for p in ("social", "prive"):
        if len(loyers[p]) != 4 or len(ratio[p]) != 4 or p not in ens:
            raise SystemExit(f"Insee ip2128 : cibles incomplètes pour le parc {p}")
    return {"loyersSurRevenus": {p: [loyers[p][i] for i in range(4)] for p in loyers},
            "loyersSurRevenusEnsemble": ens,
            "revenuSurRevenuDisponible": {p: [ratio[p][i] for i in range(4)] for p in ratio}}


def main():
    social = rpls()
    prive = {k: carte(k, u) for k, u in CARTE.items()}
    cib = cibles_insee()
    cib["compteLogement"] = compte_logement()
    out = {
        "annee": 2025,
        "social": social,
        "prive": prive,
        "cibles": cib,
        "sources": [
            {"titre": "SDES, RPLS au 1er janvier 2025 : loyer moyen par m² de surface habitable, par département", "url": PAGE_RPLS},
            {"titre": "Ministère du Logement et ANIL, « Carte des loyers » 2025 : loyers d'annonce charges comprises par m², par commune", "url": PAGE_CARTE},
            {"titre": "Insee Première n° 2128, enquête Logement 2023-2024 : loyers rapportés aux revenus par parc et quartile de revenu", "url": PAGE_INSEE},
            {"titre": "SDES, rapport du compte du logement 2024 : loyers réels des locataires, résidences principales louées par secteur", "url": PAGE_CSL},
        ],
    }
    json.dump(out, open("/out/loyers.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    nat = lambda d: sum(d.values()) / len(d)
    print("Départements sans loyer social :", sorted(set(prive["app12"]) - set(social)))
    print(f"Social (RPLS) : {len(social)} départements, Paris {social.get('75')}, Creuse {social.get('23')}, moyenne simple {nat(social):.2f} €/m²")
    for k, d in prive.items():
        print(f"Privé {k} : {len(d)} départements, Paris {d.get('75')}, Creuse {d.get('23')}, moyenne simple {nat(d):.2f} €/m² CC")
    print("Cibles Insee (loyers / revenus, %) :", cib)


if __name__ == "__main__":
    main()
