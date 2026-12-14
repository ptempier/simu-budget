"""Séries observées des administrations publiques françaises (1999-dernière année), depuis l'API Eurostat.

Usage : docker compose --profile tools run --rm import-historique

Écrit src/data/historique.json. Chaque série garde son jeu de données Eurostat, son URL et sa date de mise à jour.
"""
import itertools
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import lire_url  # noqa: E402

API = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
DEBUT = 1999

REQUETES = {
    "edp": ("gov_10dd_edpt1", "geo=FR&sector=S13&unit=MIO_EUR&unit=PC_GDP&na_item=B9&na_item=GD&na_item=D41PAY",
            "Eurostat gov_10dd_edpt1 : déficit (B9), dette de Maastricht (GD) et intérêts versés (D41PAY), notifications PDE"),
    "main": ("gov_10a_main", "geo=FR&sector=S13&unit=MIO_EUR&unit=PC_GDP&na_item=TE&na_item=TR",
             "Eurostat gov_10a_main : recettes (TR) et dépenses (TE) totales des administrations publiques"),
    "pib": ("nama_10_gdp", "geo=FR&na_item=B1GQ&unit=CP_MEUR&unit=CLV_PCH_PRE&unit=PD_PCH_PRE_EUR",
            "Eurostat nama_10_gdp : PIB en valeur, croissance en volume, déflateur"),
    "chomage": ("une_rt_a", "geo=FR&age=Y15-74&sex=T&unit=PC_ACT",
                "Eurostat une_rt_a : taux de chômage BIT, 15-74 ans (série disponible depuis 2003)"),
    "taux": ("irt_lt_mcby_a", "geo=FR&int_rt=MCBY",
             "Eurostat irt_lt_mcby_a : rendement des emprunts d'État à 10 ans (critère de convergence), moyenne annuelle"),
    "vieillesse": ("gov_10a_exp", "geo=FR&sector=S13&unit=PC_GDP&cofog99=GF1002&na_item=TE",
                   "Eurostat gov_10a_exp : dépenses de vieillesse (COFOG 10.2), % du PIB"),
}


def lire(code, filtre):
    url = f"{API}{code}?{filtre}&sinceTimePeriod={DEBUT}"
    d = json.loads(lire_url(f"eurostat/{code}", url))
    ids, tailles, dims = d["id"], d["size"], d["dimension"]
    libelles = [sorted(dims[i]["category"]["index"].items(), key=lambda kv: kv[1]) for i in ids]
    it = ids.index("time")
    series = {}
    for combo in itertools.product(*[range(n) for n in tailles]):
        idx = 0
        for c, n in zip(combo, tailles):
            idx = idx * n + c
        v = d["value"].get(str(idx))
        if v is None:
            continue
        cle = "/".join(libelles[j][combo[j]][0] for j in range(len(ids)) if j != it and tailles[j] > 1)
        series.setdefault(cle, {})[int(libelles[it][combo[it]][0])] = v
    return url, d.get("updated", ""), series


def main():
    brut, sources = {}, {}
    for nom, (code, filtre, titre) in REQUETES.items():
        url, maj, s = lire(code, filtre)
        brut[nom] = s
        sources[nom] = {"titre": f"{titre} (mise à jour {maj[:10]})", "url": url}

    edp, main_, pib = brut["edp"], brut["main"], brut["pib"]
    annees = sorted(a for a in edp["MIO_EUR/GD"] if a >= DEBUT)
    lignes = []
    for a in annees:
        md = lambda s, k: round(s[k][a] / 1000, 1) if a in s[k] else None  # noqa: E731
        ligne = {
            "annee": a,
            "pib": md(pib, "CP_MEUR"),
            "croissanceReelle": pib["CLV_PCH_PRE"].get(a),
            "deflateur": pib["PD_PCH_PRE_EUR"].get(a),
            "dette": md(edp, "MIO_EUR/GD"),
            "solde": md(edp, "MIO_EUR/B9"),
            "interets": md(edp, "MIO_EUR/D41PAY"),
            "recettes": md(main_, "MIO_EUR/TR"),
            "depenses": md(main_, "MIO_EUR/TE"),
            "dettePct": edp["PC_GDP/GD"].get(a),
            "deficitPct": -edp["PC_GDP/B9"][a] if a in edp["PC_GDP/B9"] else None,
            "interetsPct": edp["PC_GDP/D41PAY"].get(a),
            "recettesPct": main_["PC_GDP/TR"].get(a),
            "depensesPct": main_["PC_GDP/TE"].get(a),
            "chomage": brut["chomage"][""].get(a),
            "taux10ans": brut["taux"][""].get(a),
            "vieillessePct": brut["vieillesse"][""].get(a),
        }
        lignes.append({k: v for k, v in ligne.items() if v is not None})
    out = {
        "description": "Comptes des administrations publiques (S13) et agrégats macroéconomiques observés, France. Md€ courants et % du PIB.",
        "sources": sources,
        "annees": lignes,
    }
    with open("src/data/historique.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"{len(lignes)} années, {lignes[0]['annee']}-{lignes[-1]['annee']}")


if __name__ == "__main__":
    main()
