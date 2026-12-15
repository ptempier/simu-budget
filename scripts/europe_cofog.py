"""Dépense publique par fonction en Europe (% du PIB) : la France face à la zone euro, à l'Union et à quelques voisins.

Source : Eurostat gov_10a_exp (dépenses des administrations publiques par fonction COFOG, ensemble des administrations,
dépense totale TE, % du PIB), API JSON, inscrite au manifeste. Même nomenclature que l'Insee : les cases de l'onglet
« Dépenses publiques » se comparent donc directement. Les écarts en Md€ appliquent l'écart en points de PIB au PIB
français de la même année (src/data/historique.json).

Sortie : src/data/depenses/europe-cofog.json. Usage : docker compose --profile tools run --rm europe-cofog
"""
from __future__ import annotations
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import lire_url  # noqa: E402

PAYS = {"FR": "France", "EA20": "Zone euro (20 pays)", "EU27_2020": "Union européenne (27 pays)", "DE": "Allemagne",
        "IT": "Italie", "ES": "Espagne", "NL": "Pays-Bas", "BE": "Belgique", "SE": "Suède"}
URL = ("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/gov_10a_exp?format=JSON&lang=FR"
       "&unit=PC_GDP&sector=S13&na_item=TE&sinceTimePeriod=2019" + "".join(f"&geo={g}" for g in PAYS))


def main():
    d = json.loads(lire_url("eurostat/gov_10a_exp_europe_pc_pib", URL, timeout=300))
    dims, taille = d["id"], d["size"]
    cats = [list(d["dimension"][k]["category"]["index"]) for k in dims]
    lib = d["dimension"]["cofog99"]["category"]["label"]
    val: dict = {}
    for flat, v in d["value"].items():
        i, idx = int(flat), []
        for n in reversed(taille):
            idx.append(i % n)
            i //= n
        c = {k: cats[j][j_] for j, (k, j_) in enumerate(zip(dims, reversed(idx)))}
        val.setdefault(c["time"], {}).setdefault(c["geo"], {})[c["cofog99"]] = float(v)
    # Dernière année où la France et la zone euro ont toutes les grandes fonctions.
    grandes = [f"GF{i:02d}" for i in range(1, 11)]
    annees = sorted(a for a in val if all(f in val[a].get(g, {}) for g in ("FR", "EA20") for f in ["TOTAL", *grandes]))
    if not annees:
        sys.exit("Eurostat : aucune année complète pour la France et la zone euro")
    ref = annees[-1]
    # Contrôle : les grandes fonctions font le total (à l'arrondi de 0,1 point près sur 10 lignes).
    for g, v in val[ref].items():
        if all(f in v for f in ["TOTAL", *grandes]) and abs(sum(v[f] for f in grandes) - v["TOTAL"]) > 0.6:
            sys.exit(f"Eurostat {ref} {g} : somme des fonctions {sum(v[f] for f in grandes):.1f} ≠ total {v['TOTAL']}")
    pib = next(x["pib"] for x in json.load(open("/out/historique.json"))["annees"] if str(x["annee"]) == ref)
    fr, ea = val[ref]["FR"], val[ref]["EA20"]
    print(f"Année de référence {ref} (PIB France {pib:.1f} Md€). Dépense publique, % du PIB : France {fr['TOTAL']}, zone euro {ea['TOTAL']}")
    for f in grandes:
        e = fr[f] - ea[f]
        print(f"  {f} {lib[f][:45]:45s} France {fr[f]:5.1f}  zone euro {ea[f]:5.1f}  écart {e:+5.1f} pt = {e * pib / 100:+6.1f} Md€")
    sortie = {
        "description": "Dépense publique par fonction (COFOG), ensemble des administrations, % du PIB, Eurostat. "
                       "« annee_reference » : dernière année complète pour la France et la zone euro ; « pib_france » sert à "
                       "convertir les écarts en Md€.",
        "source": {"titre": "Eurostat, gov_10a_exp : dépenses des administrations publiques par fonction (COFOG), % du PIB",
                   "url": "https://ec.europa.eu/eurostat/databrowser/view/gov_10a_exp/default/table", "mise_a_jour": d.get("updated")},
        "pays": PAYS, "annee_reference": int(ref), "pib_france": pib,
        "libelles": {k: lib[k] for k in lib},
        "valeurs": {a: val[a] for a in sorted(val)},
    }
    with open("/out/depenses/europe-cofog.json", "w") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("Écrit : /out/depenses/europe-cofog.json")


if __name__ == "__main__":
    main()
