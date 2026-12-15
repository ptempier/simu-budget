"""Dépenses des collectivités locales par niveau, 2019-2025, d'après les comptes de l'OFGL, avec recoupement Insee.

Source : Observatoire des finances et de la gestion publique locales (data.ofgl.fr), comptes consolidés de chaque niveau
(budget principal + budgets annexes − flux entre eux), agrégés côté serveur par agrégat et exercice (API Opendatasoft),
inscrits au manifeste. Niveaux : communes, groupements à fiscalité propre (intercommunalités), départements, régions
(dont collectivités uniques d'outre-mer et Corse), syndicats, SDIS, CCAS-CIAS, et EPA/régies personnalisées/GIP locaux.

Les niveaux se versent de l'argent entre eux (communes → intercommunalités, départements → SDIS, communes → CCAS…) :
leur somme compte ces flux deux fois. Le recoupement avec l'Insee (sous-secteur S1313, depenses_publiques.py) porte
donc surtout sur les frais de personnel, qui ne se transfèrent pas.

Contrôles (bloquants) : dépenses de fonctionnement = personnel + achats + intervention + charges financières + autres ;
investissement hors remboursements = équipement + subventions d'équipement + autres ; total = fonctionnement +
investissement hors remboursements.

Sortie : src/data/depenses/collectivites-ofgl.json. Usage : docker compose --profile tools run --rm collectivites-ofgl
"""
from __future__ import annotations
import json
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import lire_url  # noqa: E402

API = "https://data.ofgl.fr/api/explore/v2.1/catalog/datasets/{}/exports/json?"
DEBUT = 2019
NIVEAUX = {  # clé : (jeu OFGL, libellé)
    "communes": ("ofgl-base-communes-consolidee", "Communes"),
    "gfp": ("ofgl-base-gfp-consolidee", "Intercommunalités (groupements à fiscalité propre)"),
    "departements": ("ofgl-base-departements-consolidee", "Départements"),
    "regions": ("ofgl-base-regions-consolidee", "Régions et collectivités uniques"),
    "syndicats": ("ofgl-base-syndicats-consolidee", "Syndicats"),
    "sdis": ("ofgl-base-sdis", "Services d'incendie et de secours (SDIS)"),
    "ccas": ("ofgl-base-ccas-cias", "Centres d'action sociale (CCAS-CIAS)"),
    "epl": ("ofgl-base-epl-consolidee", "Établissements publics locaux (EPA, régies, GIP)"),
}
FONCT = ["Frais de personnel", "Achats et charges externes", "Dépenses d'intervention", "Charges financières",
         "Autres dépenses de fonctionnement"]
INVEST = ["Dépenses d'équipement", "Subventions d'équipement versées", "Autres dépenses d'investissement"]
DETAIL = ["Allocations RSA", "Allocations APA", "Allocations PCH", "Frais d'hébergement", "Contributions aux SDIS",
          "Subventions aux personnes de droit privé"]
GARDES = (["Dépenses totales hors remb", "Dépenses de fonctionnement", "Dépenses d'investissement hors remb"]
          + FONCT + INVEST + DETAIL
          + ["Remboursements d'emprunts hors GAD", "Recettes totales hors emprunts", "Capacité ou besoin de financement",
             "Encours de dette"])
TOL = 0.02  # Md€


def agreger(jeu: str) -> dict[int, dict[str, float]]:
    q = urllib.parse.urlencode({"select": "agregat,exer,sum(montant) as m", "group_by": "agregat,exer",
                                "where": f"year(exer)>={DEBUT}"})
    lignes = json.loads(lire_url(f"data.ofgl.fr/{jeu}/agregats-par-exercice", API.format(jeu) + q, timeout=300))
    out: dict[int, dict[str, float]] = {}
    for r in lignes:
        out.setdefault(int(r["exer"][:4]), {})[r["agregat"]] = (r["m"] or 0) / 1e9
    return out


def main():
    niveaux, erreurs = {}, []
    for cle, (jeu, lib) in NIVEAUX.items():
        a = agreger(jeu)
        annees = {}
        for an, v in sorted(a.items()):
            g = lambda k: v.get(k, 0.0)  # noqa: E731
            for nom, tot, parts in [("fonctionnement", "Dépenses de fonctionnement", FONCT),
                                    ("investissement", "Dépenses d'investissement hors remb", INVEST)]:
                e = g(tot) - sum(g(k) for k in parts)
                if abs(e) > TOL:
                    erreurs.append(f"{cle} {an} {nom} : écart {e:.3f}")
            e = g("Dépenses totales hors remb") - g("Dépenses de fonctionnement") - g("Dépenses d'investissement hors remb")
            if abs(e) > TOL:
                erreurs.append(f"{cle} {an} total : écart {e:.3f}")
            annees[str(an)] = {k: round(g(k), 3) for k in GARDES if k in v}
        niveaux[cle] = {"libelle": lib, "jeu": jeu, "annees": annees}
        d = annees.get("2025", {})
        print(f"{lib[:45]:45s} 2025 : {d.get('Dépenses totales hors remb', 0):6.1f} Md€ dont personnel "
              f"{d.get('Frais de personnel', 0):5.1f}, investissement {d.get('Dépenses d\'investissement hors remb', 0):5.1f}")
    if erreurs:
        sys.exit("Contrôles OFGL en échec :\n  " + "\n  ".join(erreurs))
    print("Contrôles internes : fonctionnement, investissement et total cohérents pour tous les niveaux et années.")

    recoupement = {}
    p = "/out/depenses/apu-cofog.json"
    if os.path.exists(p):
        arbre = json.load(open(p))["arbre"]
        for an in sorted(arbre):
            if an not in niveaux["communes"]["annees"]:
                continue
            t = arbre[an]["S1313"]["TOTAL"]
            s = lambda k: sum(n["annees"].get(an, {}).get(k, 0) for n in niveaux.values())  # noqa: E731
            recoupement[an] = {
                "ofgl_personnel": round(s("Frais de personnel"), 2), "insee_remunerations_D1": t["natures"].get("D1", 0),
                "ofgl_total_hors_remb": round(s("Dépenses totales hors remb"), 2),
                "insee_non_consolide": t["non_consolide"], "insee_consolide": t["consolide"],
                "ofgl_equipement": round(s("Dépenses d'équipement"), 2), "insee_investissement_P5L": t["natures"].get("P5L", 0),
            }
            r = recoupement[an]
            print(f"{an} : personnel OFGL {r['ofgl_personnel']:.1f} / Insee {r['insee_remunerations_D1']:.1f} ; "
                  f"total OFGL (avec flux entre niveaux) {r['ofgl_total_hors_remb']:.1f} / Insee {r['insee_non_consolide']:.1f} "
                  f"(consolidé {r['insee_consolide']:.1f}) ; équipement {r['ofgl_equipement']:.1f} / investissement Insee "
                  f"{r['insee_investissement_P5L']:.1f}")

    sortie = {
        "description": "Dépenses des collectivités locales par niveau (comptes consolidés OFGL : budget principal + budgets "
                       "annexes − flux entre eux), Md€ courants. Les niveaux se versent de l'argent entre eux : leur somme "
                       "compte ces flux deux fois. « Dépenses totales hors remb » = fonctionnement + investissement hors "
                       "remboursements d'emprunts. Étude : pas encore utilisée par le moteur.",
        "sources": [{"titre": f"OFGL, {lib} ({jeu})", "url": f"https://data.ofgl.fr/explore/dataset/{jeu}/"}
                    for jeu, lib in NIVEAUX.values()],
        "decomposition": {"fonctionnement": FONCT, "investissement": INVEST, "detail": DETAIL},
        "niveaux": niveaux, "recoupement_insee": recoupement,
    }
    os.makedirs("/out/depenses", exist_ok=True)
    with open("/out/depenses/collectivites-ofgl.json", "w") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("Écrit : /out/depenses/collectivites-ofgl.json")


if __name__ == "__main__":
    main()
