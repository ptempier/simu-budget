"""Sécurité sociale : dépenses 2025 par branche et ONDAM par sous-objectif (2026 rectifié, 2027), avec recoupement Insee.

Sources (textes HTML du Sénat, inscrits au manifeste) :
  - projet de loi portant approbation des comptes de la sécurité sociale de l'année 2025 (n° 727, 2025-2026) :
    tableau d'équilibre par branche des régimes obligatoires de base (article 1er) et ONDAM constaté (article 2) ;
  - projet de loi de financement de la sécurité sociale pour 2027 transmis au Sénat (n° 138, 2026-2027) : ONDAM 2026
    rectifié et ONDAM 2027 par sous-objectif, objectifs de dépenses 2027 par branche. C'est le texte transmis, pas la
    loi promulguée : les montants votés peuvent différer de quelques centaines de millions.

Le champ diffère de l'Insee (sous-secteur S1314) : celui-ci compte aussi l'assurance chômage, les retraites
complémentaires, les hôpitaux publics et les autres organismes dépendant des assurances sociales.

Contrôles (bloquants) : somme des sous-objectifs = total de l'ONDAM pour chaque année.
Sortie : src/data/depenses/secu-2025.json. Usage : docker compose --profile tools run --rm secu-ondam
"""
from __future__ import annotations
import html
import io
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import lire_url  # noqa: E402
from pypdf import PdfReader  # noqa: E402

URL_LACSS = "https://www.senat.fr/leg/pjl25-727.html"
URL_PLFSS = "https://www.senat.fr/leg/pjl26-138.html"
# Annexe 3 du projet de loi d'approbation des comptes 2025 (« L'ONDAM en 2025 »), tableau 5 : constat par sous-objectif.
URL_ANNEXE3 = "https://www.assemblee-nationale.fr/dyn/dyn/contenu/visualisation/1112982/file/PLACSS2025-Annexe%203.pdf"
MOTS_2025 = [("Soins de ville", "Soins de ville"), ("Etablissements de santé", "Établissements de santé"),
             ("personnes âgées", "Personnes âgées (établissements et services)"),
             ("personnes handicapées", "Personnes handicapées (établissements et services)"),
             ("Fonds d'intervention régional", "Fonds d'intervention régional et investissement"),
             ("Autres prises en charge", "Autres prises en charge")]
COURT = {"Dépenses de soins de ville": "Soins de ville", "Dépenses relatives aux établissements de santé": "Établissements de santé",
         "Dépenses relatives aux établissements et services pour personnes âgées": "Personnes âgées (établissements et services)",
         "Dépenses relatives aux établissements et services pour personnes handicapées": "Personnes handicapées (établissements et services)",
         "Dépenses relatives au Fonds d’intervention régional et soutien à l’investissement": "Fonds d'intervention régional et investissement",
         "Autres prises en charge": "Autres prises en charge"}


def texte(cle, url):
    return html.unescape(lire_url(cle, url, timeout=120).decode("utf-8"))


def tableaux(t):
    for tb in re.findall(r"<table.*?</table>", t, flags=re.S):
        yield [[re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<t[dh].*?</t[dh]>", tr, flags=re.S)]
               for tr in re.findall(r"<tr.*?</tr>", tb, flags=re.S)]


def nombre(s):
    s = re.sub(r"[\s \xa0]", "", s or "").replace(",", ".")
    return float(s) if re.fullmatch(r"-?\d+(\.\d+)?", s) else None


def libelle(s):
    return re.sub(r"[ .]+$", "", s).strip()


def main():
    erreurs = []
    # ── 2025 constaté ──
    t = texte("senat.fr/pjl25-727", URL_LACSS)
    branches = {}
    for tb in tableaux(t):
        if any(r and r[0] == "Maladie" for r in tb):
            for r in tb:
                if len(r) == 4 and nombre(r[2]) is not None:
                    branches[r[0]] = {"recettes": nombre(r[1]), "depenses": nombre(r[2]), "solde": nombre(r[3])}
            break
    m = re.search(r"objectif national de dépenses d’assurance maladie, s’élevant à ([\d ,]+) milliards", re.sub(r"<[^>]+>", " ", t))
    ondam_2025 = nombre(m.group(1)) if m else None
    if not branches or ondam_2025 is None:
        erreurs.append("approbation des comptes 2025 : tableau par branche ou ONDAM introuvable")

    # ── ONDAM 2025 constaté par sous-objectif (annexe 3, tableau 5 : objectif initial, rectifié, constat, …) ──
    pdf = PdfReader(io.BytesIO(lire_url("assemblee-nationale.fr/placss2025-annexe3", URL_ANNEXE3, timeout=120)))
    txt = "\n".join(pg.extract_text() for pg in pdf.pages)
    bloc = txt[txt.find("Tableau 5"):txt.find("Tableau 6")]
    so25, total25, lib = {}, None, ""
    for ligne in bloc.splitlines():
        m = re.search(r"^(.*?)\s*(\d+,\d) (\d+,\d) (\d+,\d) -?\d+,\d ?% -?\d+,\d -?\d+,\d\s*$", ligne)
        if not m:
            lib += " " + ligne.strip()
            continue
        lib = (lib + " " + m.group(1)).strip().replace("’", "'")
        constat = nombre(m.group(4))
        if "ONDAM TOTAL" in lib:
            total25 = constat
        else:
            cle = next((c for mot, c in MOTS_2025 if mot.lower() in lib.lower()), None)
            if cle:
                so25[cle] = constat
        lib = ""
    if total25 is None or len(so25) != 6 or abs(sum(so25.values()) - total25) > 0.3:
        erreurs.append(f"ONDAM 2025 (annexe 3) : {so25} total {total25}")
    elif ondam_2025 is not None and abs(total25 - ondam_2025) > 0.05:
        erreurs.append(f"ONDAM 2025 : annexe 3 {total25} ≠ loi d'approbation {ondam_2025}")

    # ── ONDAM 2026 rectifié et 2027 ──
    t = texte("senat.fr/pjl26-138", URL_PLFSS)
    ondam = {}
    for tb in tableaux(t):
        if not any(r and r[0] == "Sous-objectif" for r in tb):
            continue
        intro = " ".join(" ".join(r) for r in tb[:3])
        an = "2027" if "2027" in intro else "2026"
        so, total = {}, None
        for r in tb:
            if len(r) >= 2 and nombre(r[-1]) is not None:
                lib = libelle(r[0])
                if lib.startswith("Total"):
                    total = nombre(r[-1])
                else:
                    cle = next((c for c in COURT if lib.startswith(c) or c.startswith(lib)), lib)
                    so[COURT.get(cle, lib)] = nombre(r[-1])
        if total is None or abs(sum(so.values()) - total) > 0.3:  # six lignes arrondies au dixième
            erreurs.append(f"ONDAM {an} : somme {sum(so.values()):.1f} ≠ total {total}")
        ondam[an] = {"total": total, "sous_objectifs": so}
    ondam["2025"] = {"total": total25, "sous_objectifs": so25, "statut": "constaté (comptes arrêtés en mars 2026)"}
    for an in ("2026", "2027"):
        if an in ondam:
            ondam[an]["statut"] = "rectifié (PLFSS 2027)" if an == "2026" else "objectif (PLFSS 2027)"
    if set(ondam) != {"2025", "2026", "2027"}:
        erreurs.append(f"ONDAM : années trouvées {sorted(ondam)}")
    plain = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t))
    obj_2027 = {b: nombre(v) for b, v in re.findall(
        r"Pour l’année 2027, l’objectif de dépenses de la branche (.{3,60}?)(?: de la sécurité sociale)? est fixé à ([\d ,]+?) milliards d’euros", plain)}
    if len(obj_2027) != 5:
        erreurs.append(f"objectifs 2027 par branche : {len(obj_2027)} trouvés au lieu de 5")
    if erreurs:
        sys.exit("Contrôles en échec :\n  " + "\n  ".join(erreurs))

    print(f"2025 constaté : ONDAM {ondam_2025} Md€ ; dépenses par branche : "
          + ", ".join(f"{b} {v['depenses']}" for b, v in branches.items()))
    for an, o in sorted(ondam.items()):
        print(f"ONDAM {an} : {o['total']} Md€ = " + ", ".join(f"{k} {v}" for k, v in o["sous_objectifs"].items()))
    print("Objectifs de dépenses 2027 par branche :", obj_2027)

    recoupement = None
    p = "/out/depenses/apu-cofog.json"
    if os.path.exists(p):
        s = json.load(open(p))["arbre"]["2025"]["S1314"]
        rb = branches.get("Toutes branches (hors transferts entre branches)", {})
        recoupement = {
            "insee_secu_2025": {"consolide": s["TOTAL"]["consolide"], "non_consolide": s["TOTAL"]["non_consolide"],
                                "sante_GF07": s["GF07"]["non_consolide"], "protection_sociale_GF10": s["GF10"]["non_consolide"]},
            "regimes_de_base_2025": rb.get("depenses"), "ondam_2025": ondam_2025,
            "note": "L'Insee couvre aussi l'assurance chômage, les retraites complémentaires et les hôpitaux publics ; l'ONDAM "
                    "inclut le médico-social (classé en protection sociale par l'Insee) et le Fonds d'intervention régional "
                    "versé par les ARS (classées parmi les organismes nationaux).",
        }
        print(f"Insee sécurité sociale 2025 : {s['TOTAL']['non_consolide']:.1f} Md€ (consolidé {s['TOTAL']['consolide']:.1f}), "
              f"dont santé {s['GF07']['non_consolide']:.1f} ; régimes de base {rb.get('depenses')} ; ONDAM {ondam_2025}")

    sortie = {
        "description": "Sécurité sociale : dépenses 2025 constatées par branche des régimes obligatoires de base, ONDAM 2025 "
                       "constaté, ONDAM 2026 rectifié et 2027 par sous-objectif (PLFSS transmis au Sénat), objectifs de "
                       "dépenses 2027 par branche, Md€. Étude : pas encore utilisée par le moteur.",
        "sources": [{"titre": "Sénat, projet de loi d'approbation des comptes de la sécurité sociale de l'année 2025 (n° 727, 2025-2026)", "url": URL_LACSS},
                    {"titre": "Sénat, projet de loi de financement de la sécurité sociale pour 2027 transmis au Sénat (n° 138, 2026-2027)", "url": URL_PLFSS},
                    {"titre": "Assemblée nationale, projet de loi d'approbation des comptes de la sécurité sociale 2025, annexe 3 « L'ONDAM en 2025 », tableau 5", "url": URL_ANNEXE3}],
        "branches_2025": branches, "ondam_2025": ondam_2025, "ondam": ondam, "objectifs_branches_2027": obj_2027,
        "recoupement": recoupement,
    }
    with open("/out/depenses/secu-2025.json", "w") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("Écrit : /out/depenses/secu-2025.json")


if __name__ == "__main__":
    main()
