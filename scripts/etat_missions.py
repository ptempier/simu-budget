"""Dépenses de l'État exécutées en 2025, par mission et programme, d'après la loi de règlement (« loi relative aux
résultats de la gestion et portant approbation des comptes de l'année 2025 »), avec recoupement Insee.

Source : projet de loi n° 726 (2025-2026) déposé au Sénat, texte HTML (articles 4 et 6) : dépenses du budget général
(crédits de paiement et autorisations d'engagement consommés) par mission et programme, et dépenses des comptes
d'affectation spéciale (dont « Pensions »). Inscrit au manifeste. La situation mensuelle de l'État (DGFiP) donnerait
les mêmes montants, mais economie.gouv.fr bloque les téléchargements automatiques.

Rattachement à une fonction de l'Insee (CFAP) : fait à la main, par mission, à titre indicatif : une mission couvre
souvent plusieurs fonctions (Cohésion des territoires : aides au logement, en protection sociale, et politique de la
ville). Le budget de l'État ne se compare pas directement aux comptes nationaux : remboursements et dégrèvements
d'impôts (en moins des recettes chez l'Insee), cotisations de l'État employeur à son propre compte « Pensions »
(comptées deux fois si l'on additionne les deux), dette en trésorerie contre intérêts courus…

Contrôles (bloquants) : somme des programmes = mission ; somme des missions = total, pour les deux tableaux.
Sortie : src/data/depenses/etat-missions-2025.json. Usage : docker compose --profile tools run --rm etat-missions
"""
from __future__ import annotations
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import lire_url  # noqa: E402

URL = "https://www.senat.fr/leg/pjl25-726.html"
# Fonction principale (CFAP) de chaque mission, indicative.
FONCTION = {
    "Action extérieure de l’État": 1, "Administration générale et territoriale de l’État": 1,
    "Agriculture, alimentation, forêt et affaires rurales": 4, "Aide publique au développement": 1,
    "Anciens combattants, mémoire et liens avec la Nation": 10, "Audiovisuel public": 8, "Cohésion des territoires": 6,
    "Conseil et contrôle de l’État": 1, "Crédits non répartis": 1, "Culture": 8, "Défense": 2,
    "Direction de l’action du Gouvernement": 1, "Écologie, développement et mobilité durables": 4, "Économie": 4,
    "Engagements financiers de l’État": 1, "Enseignement scolaire": 9, "Gestion des finances publiques": 1,
    "Immigration, asile et intégration": 3, "Investir pour la France de 2030": 4, "Justice": 3,
    "Médias, livre et industries culturelles": 8, "Outre-mer": 4, "Plan de relance": 4, "Pouvoirs publics": 1,
    "Recherche et enseignement supérieur": 9, "Régimes sociaux et de retraite": 10,
    "Relations avec les collectivités territoriales": 1, "Remboursements et dégrèvements": None, "Santé": 7,
    "Sécurités": 3, "Solidarité, insertion et égalité des chances": 10, "Sport, jeunesse et vie associative": 8,
    "Transformation et fonction publiques": 1, "Travail, emploi et administration des ministères sociaux": 4,
}
TOL = 0.01  # euros relatifs : 1 %


def cellules(table: str) -> list[list[str]]:
    return [[re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<t[dh].*?</t[dh]>", tr, flags=re.S)]
            for tr in re.findall(r"<tr.*?</tr>", table, flags=re.S)]


def nombre(s: str) -> float:
    s = re.sub(r"[\s \xa0]", "", s or "").replace(",", ".")
    return float(s) if re.fullmatch(r"-?\d+(\.\d+)?", s) else 0.0


def nom(s: str) -> str:
    return re.sub(r"[ .]+$", "", s.lstrip("- ")).strip()


def missions(lignes: list[list[str]], erreurs: list[str], quoi: str) -> tuple[dict, float]:
    out, cour, total = {}, None, None
    for l in lignes:
        if len(l) < 2 or not re.search(r"\d", l[1]):
            continue
        if l[0].startswith("Total"):
            total = nombre(l[1])
        elif l[0].startswith("-"):
            out[cour]["programmes"][nom(l[0])] = round(nombre(l[1]) / 1e9, 4)
        else:
            cour = nom(l[0])
            out[cour] = {"montant": nombre(l[1]) / 1e9, "programmes": {}}
    for m, v in out.items():
        s = sum(v["programmes"].values())
        if v["programmes"] and abs(s - v["montant"]) > max(0.001, TOL * v["montant"]):
            erreurs.append(f"{quoi} {m} : programmes {s:.3f} ≠ mission {v['montant']:.3f}")
        v["montant"] = round(v["montant"], 4)
    s = sum(v["montant"] for v in out.values())
    if total is None or abs(s - total / 1e9) > 0.01:
        erreurs.append(f"{quoi} : somme des missions {s:.2f} ≠ total {total}")
    return out, round((total or 0) / 1e9, 3)


def main():
    t = html.unescape(lire_url("senat.fr/pjl25-726", URL, timeout=120).decode("utf-8"))
    tables = [cellules(tb) for tb in re.findall(r"<table.*?</table>", t, flags=re.S)]
    entete = lambda tb: " ".join(" ".join(l) for l in tb[:5])  # noqa: E731
    cp = next(tb for tb in tables if "Désignation des missions et des programmes" in entete(tb) and "Dépenses" in entete(tb)
              and "Autorisations d’engagement consommées" not in entete(tb))
    ae = next(tb for tb in tables if "Désignation des missions et des programmes" in entete(tb)
              and "Autorisations d’engagement consommées" in entete(tb))
    cs = next(tb for tb in tables if "Désignation des comptes spéciaux" in entete(tb) and "Opérations de l’année" in entete(tb))
    erreurs: list[str] = []
    m_cp, tot_cp = missions(cp, erreurs, "CP")
    m_ae, tot_ae = missions(ae, erreurs, "AE")
    # Comptes d'affectation spéciale : du début du tableau à « Total des comptes d'affectation spéciale ».
    cas, fin = [], False
    for l in cs:
        if fin or len(l) < 2:
            continue
        if l[0].startswith("Total des comptes d’affectation spéciale"):
            fin = True
            tot_cas = nombre(l[1]) / 1e9
        elif re.search(r"\d", l[1]) and not l[0].startswith("-"):
            cas.append({"compte": nom(l[0]), "depenses": round(nombre(l[1]) / 1e9, 4)})
    if abs(sum(c["depenses"] for c in cas) - tot_cas) > 0.01:
        erreurs.append(f"CAS : somme {sum(c['depenses'] for c in cas):.2f} ≠ total {tot_cas:.2f}")
    # Prélèvements sur recettes (collectivités, Union européenne) : en moins des recettes dans le budget, en dépenses
    # (transferts) chez l'Insee.
    psr = psr_ue = None
    for tb in tables:
        for l in tb:
            j = " | ".join(l)
            if psr is None and j.startswith("À déduire : Prélèvements sur recettes au profit des collectivités"):
                psr = max(nombre(c) for c in l[1:]) / 1e9
            if psr_ue is None and j.startswith("Prélèvement sur les recettes de l’État au profit de l’Union européenne"):
                v = abs(min(nombre(c) for c in l[1:]))
                psr_ue = v / 1e3 if v < 1e7 else v / 1e9  # ce tableau-là est en millions d'euros
    if psr is None or psr_ue is None:
        erreurs.append("prélèvements sur recettes introuvables")
    inconnues = [m for m in m_cp if m not in FONCTION]
    if inconnues:
        erreurs.append(f"missions sans fonction : {inconnues}")
    if erreurs:
        sys.exit("Contrôles en échec :\n  " + "\n  ".join(erreurs))

    liste = [{"mission": m, "fonction": FONCTION[m], "cp": v["montant"], "ae": m_ae.get(m, {}).get("montant"),
              "programmes": [{"programme": p, "cp": x} for p, x in sorted(v["programmes"].items(), key=lambda kv: -kv[1])]}
             for m, v in m_cp.items()]
    liste.sort(key=lambda x: -x["cp"])
    rd = m_cp["Remboursements et dégrèvements"]["montant"]
    pensions = next(c["depenses"] for c in cas if c["compte"] == "Pensions")
    print(f"Budget général 2025 : {tot_cp:.1f} Md€ de crédits de paiement ({len(liste)} missions), dont remboursements et "
          f"dégrèvements {rd:.1f} ; comptes d'affectation spéciale {tot_cas:.1f} (dont Pensions {pensions:.1f})")
    for x in liste[:8]:
        print(f"  {x['cp']:7.2f}  {x['mission']}")

    recoupement = None
    p = "/out/depenses/apu-cofog.json"
    if os.path.exists(p):
        e = json.load(open(p))["arbre"]["2025"]["S13111"]
        par_f = {}
        for x in liste:
            if x["fonction"]:
                par_f[x["fonction"]] = par_f.get(x["fonction"], 0) + x["cp"]
        recoupement = {
            "insee_etat_2025": {"consolide": e["TOTAL"]["consolide"], "non_consolide": e["TOTAL"]["non_consolide"],
                                "remunerations_D1": e["TOTAL"]["natures"].get("D1", 0)},
            "budget_general_hors_remboursements": round(tot_cp - rd, 2), "cas_pensions": pensions,
            "prelevements_sur_recettes": round(psr, 2), "dont_union_europeenne": round(psr_ue, 2),
            "ecart_restant": round(e["TOTAL"]["non_consolide"] - (tot_cp - rd) - pensions - psr, 2),
            "note": "Écart restant : différences de champ non détaillées ici (cotisations de l'État employeur au compte "
                    "Pensions comptées deux fois côté budget ; intérêts courus contre payés ; dépenses fiscales "
                    "traitées en dépenses par l'Insee (crédits d'impôt) ; autres comptes spéciaux…).",
            "par_fonction": [{"fonction": f, "missions_cp": round(par_f.get(f, 0), 2),
                              "insee_non_consolide": e[f"GF{f:02d}"]["non_consolide"]} for f in range(1, 11)],
        }
        print(f"Insee, État 2025 : {e['TOTAL']['non_consolide']:.1f} Md€ (consolidé {e['TOTAL']['consolide']:.1f}) contre "
              f"budget général hors remboursements {tot_cp - rd:.1f} + Pensions {pensions:.1f} + prélèvements sur recettes "
              f"{psr:.1f} (dont UE {psr_ue:.1f}) = {tot_cp - rd + pensions + psr:.1f}")
        for r in recoupement["par_fonction"]:
            print(f"  fonction {r['fonction']:2d} : missions {r['missions_cp']:6.1f}  Insee {r['insee_non_consolide']:6.1f}")

    sortie = {
        "description": "Dépenses de l'État exécutées en 2025 (loi de règlement), Md€ : budget général par mission et "
                       "programme (crédits de paiement, « cp », et autorisations d'engagement, « ae ») et comptes "
                       "d'affectation spéciale. « fonction » : fonction principale de la mission (CFAP), attribuée à la "
                       "main, indicative. Étude : pas encore utilisée par le moteur.",
        "source": {"titre": "Sénat, projet de loi relatif aux résultats de la gestion et portant approbation des comptes "
                            "de l'année 2025 (n° 726, 2025-2026), articles 4 et 6", "url": URL},
        "totaux": {"budget_general_cp": tot_cp, "budget_general_ae": tot_ae, "remboursements_degrevements": rd,
                   "comptes_affectation_speciale": round(tot_cas, 3)},
        "missions": liste, "comptes_affectation_speciale": sorted(cas, key=lambda c: -c["depenses"]),
        "recoupement": recoupement,
    }
    with open("/out/depenses/etat-missions-2025.json", "w") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("Écrit : /out/depenses/etat-missions-2025.json")


if __name__ == "__main__":
    main()
