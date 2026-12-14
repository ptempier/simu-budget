"""Import des tableaux publiés auparavant recopiés à la main (donnees-brutes/imports, groupe « imports » de telecharger.py) :

  - src/data/population/dgfip-ir-2024.json  : DGFiP, IR 2025 (revenus 2024) par dixième de RFR par part et par tranche
                                               marginale ;
  - src/data/menages-insee.json             : Insee, revenu disponible brut et pouvoir d'achat 1999-2025 ;
  - src/data/menages/conso-quintiles.json   : Insee Focus n° 338, épargne et consommation par quintile (2022).

Les arrondis sont ceux des fichiers d'origine (montants DGFiP publiés en milliers d'euros, à 10 € près).

Usage : docker compose --profile tools run --rm import-publications
"""
from __future__ import annotations
import json
import re
from decimal import Decimal, ROUND_HALF_UP
import pandas as pd

D = "/d/imports"
OUT = "/out"


def ecrire(chemin, obj):
    with open(f"{OUT}/{chemin}", "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
        f.write("\n")


def arrondi(x, n):
    """Arrondi au plus proche, demi vers le haut (13,975 → 13,98), comme une lecture à la main du tableau publié."""
    v = float(Decimal(repr(float(x))).quantize(Decimal(1).scaleb(-n), rounding=ROUND_HALF_UP))
    return int(v) if v.is_integer() else v


def feuille(fichier, nom):
    return pd.read_excel(f"{D}/{fichier}", sheet_name=nom, header=None, engine="openpyxl")


# ── DGFiP : IR par dixième de RFR par part et par tranche marginale ───────────────────────────────────
def dgfip_ir():
    t = feuille("dgfip_ir_25518.xls", "a2024")
    h = next(i for i in range(len(t)) if str(t.iloc[i, 0]).startswith("Numéro du dixième"))
    # colonnes, dans l'ordre du fichier : n°, borne inf., borne sup., parts, RFR, barème, forfaitaires, CEHR, RICI, net
    def ligne(i):
        v = [t.iloc[i, j] for j in range(10)]
        k = lambda x: None if pd.isna(x) else int(round(float(x) * 1000))   # milliers d'euros → euros
        return {"seuilBasRfrPart": k(v[1]), "parts": round(float(v[3]), 2), "rfrPart": k(v[4]), "baremePart": k(v[5]),
                "forfaitairesPart": k(v[6]), "cehrPart": k(v[7]), "riciPart": k(v[8]), "netPart": k(v[9])}
    rangs = {str(t.iloc[i, 0]).strip(): i for i in range(h + 2, len(t))}
    dix = [ligne(rangs[str(n)]) for n in range(1, 11)]
    top1 = ligne(next(i for c, i in rangs.items() if c.startswith("dont dernier cen")))
    top01 = ligne(next(i for c, i in rangs.items() if c.startswith("dont dernier mil")))
    ens = ligne(next(i for c, i in rangs.items() if c.startswith("Moyenne")))
    foyers = float(t.iloc[next(i for c, i in rangs.items() if c.startswith("Nombre de foyers")), 1]) * 1e6

    m = feuille("dgfip_ir_25519.xls", "2024")
    lignes = [i for i in range(len(m)) if str(m.iloc[i, 0]).startswith(("Inférieur", "Supérieur"))]
    tot = next(i for i in range(len(m)) if str(m.iloc[i, 0]).strip() == "TOTAL")
    return {
        "annee_revenus": 2024,
        "description": "Impôt sur le revenu 2025 (revenus 2024) par dixième de revenu fiscal de référence (RFR) par part, plus les 1 % et 0,1 % les plus aisés. Montants en euros par part fiscale, moyennes de la tranche.",
        "sources": [
            {"titre": "DGFiP : IR par dixième de RFR par part (revenus 2024, feuille a2024)", "url": "https://www.impots.gouv.fr/node/25518"},
            {"titre": "DGFiP : foyers et impôt par tranche marginale du quotient familial (revenus 2024)", "url": "https://www.impots.gouv.fr/node/25519"},
            {"titre": "DGFiP : réductions et crédits d'impôt par décile (revenus 2024)", "url": "https://www.impots.gouv.fr/node/25535"},
            {"titre": "Page DGFiP « Impôt sur le revenu » (statistiques)", "url": "https://www.impots.gouv.fr/impot-sur-le-revenu"},
        ],
        "foyers": int(round(foyers)),
        "deciles": {k: [d[k] for d in dix] for k in ["seuilBasRfrPart", "parts", "rfrPart", "baremePart", "forfaitairesPart", "cehrPart", "riciPart", "netPart"]},
        "top1": top1,
        "top01": top01,
        "ensemble": {k: ens[k] for k in ["parts", "rfrPart", "baremePart", "riciPart", "netPart"]},
        "tranchesMarginales": {
            "taux": [round(float(m.iloc[i, 1]), 2) for i in lignes],
            "foyers": [int(round(float(m.iloc[i, 2]) * 1000)) for i in lignes],
            "impotNetMillions": [round(float(m.iloc[i, 4]), 1) for i in lignes],
            "totalFoyers": int(round(float(m.iloc[tot, 2]) * 1000)),
            "totalImpotNetMillions": round(float(m.iloc[tot, 4]), 1),
        },
        "note": "Montants publiés par la DGFiP en milliers d'euros par part (arrondis à 10 €), convertis en euros. Le premier dixième n'a pas de borne inférieure.",
    }


# ── Insee : revenu disponible brut et pouvoir d'achat ─────────────────────────────────────────────────
def menages_insee():
    f = "econ-gen-revenu-dispo-pouv-achat-2.xlsx"
    def serie(nom_feuille, debut):
        t = feuille(f, nom_feuille)
        h = next(i for i in range(len(t)) if str(t.iloc[i, 0]).strip() == "Indicateur")
        # années en nombre, ou en texte pour les dernières : « 2024 (sd) », « 2025 (p) »
        annees = {int(re.match(r"\d{4}", str(a).strip()).group()): j for j, a in enumerate(t.iloc[h])
                  if re.match(r"\d{4}", str(a).strip())}
        i = next(i for i in range(h + 1, len(t)) if str(t.iloc[i, 0]).strip().startswith(debut))
        return {a: float(t.iloc[i, j]) for a, j in annees.items()}
    rdb = serie("Figure 2", "Revenu disponible brut")
    cot_s = serie("Figure 2", "Cotisations sociales à la charge des salariés")
    cot_ns = serie("Figure 2", "Cotisations des non salariés")
    prix = serie("Figure 1", "Indice du prix de la dépense de consommation")
    pa_uc = serie("Figure 1", "Pouvoir d'achat par unité de consommation")
    uc = serie("Figure 1", "Nombre d'unités de consommation")
    epargne = serie("Figure 1", "Taux d'épargne")
    return {
        "description": "Revenu disponible brut des ménages, prix de la consommation et pouvoir d'achat par unité de consommation (Insee, comptes nationaux annuels base 2020 ; 2024 semi-définitif, 2025 provisoire). Évolutions en % par an, montants en Md€ courants.",
        "sources": [
            {"titre": "Insee, « Revenu disponible brut et pouvoir d'achat — données annuelles de 1960 à 2025 » (fichier econ-gen-revenu-dispo-pouv-achat-2.xlsx, figures 1 et 2)", "url": "https://www.insee.fr/fr/statistiques/2830244"},
            {"titre": "Insee, « Revenu et pouvoir d'achat des ménages en 2025 », comptes nationaux annuels base 2020", "url": "https://www.insee.fr/fr/statistiques/8988851"},
        ],
        "annees": [{"annee": a, "rdb": arrondi(rdb[a], 2), "prixConso": arrondi(prix[a], 3), "pouvoirAchatUc": arrondi(pa_uc[a], 3),
                    "uc": arrondi(uc[a], 3), "tauxEpargne": arrondi(epargne[a], 2), "cotisationsSalaries": arrondi(cot_s[a], 2),
                    "cotisationsNonSalaries": arrondi(cot_ns[a], 2)} for a in sorted(rdb) if a >= 1999],
    }


# ── Insee Focus n° 338 : consommation et épargne par quintile ─────────────────────────────────────────
def conso_quintiles():
    def lignes(nom):
        t = feuille("if338.xlsx", nom)
        return {str(t.iloc[i, 0]).strip(): [t.iloc[i, j] for j in range(1, 7)] for i in range(len(t))}
    f1a, f2 = lignes("Figure 1a"), lignes("Figure 2")
    def cherche(d, debut):
        return next(v for k, v in d.items() if k.startswith(debut))
    epargne, revenu, conso = cherche(f2, "Taux d'épargne"), cherche(f2, "Revenu disponible net"), cherche(f2, "Consommation finale")
    alim, resto = cherche(f1a, "Produits alimentaires"), cherche(f1a, "Restaurants et hôtels")
    transp, logt = cherche(f1a, "Transports"), cherche(f1a, "Logement")
    return {
        "annee": 2022,
        "source": {"titre": "Insee Focus n° 338, « Les comptes nationaux distribués » : épargne et consommation par quintile de niveau de vie, 2022 (fichier if338.xlsx)",
                   "url": "https://www.insee.fr/fr/statistiques/8272803"},
        "note": "Quintiles de revenu disponible net par unité de consommation. Taux d'épargne net (en % du revenu disponible net), revenu disponible net et consommation par UC en euros 2022, parts de la consommation en %.",
        "quintiles": [{"q": q + 1, "revenuNetUc": int(revenu[q]), "consommationUc": int(conso[q]), "tauxEpargne": int(epargne[q]),
                       "partAlimentation": round(float(alim[q]), 2), "partRestaurationHotels": round(float(resto[q]), 2),
                       "partTransports": round(float(transp[q]), 2), "partLogementEnergie": round(float(logt[q]), 2)} for q in range(5)],
        "tauxEpargneEnsemble": int(epargne[5]),
    }


def main():
    ecrire("population/dgfip-ir-2024.json", dgfip_ir())
    ecrire("menages-insee.json", menages_insee())
    ecrire("menages/conso-quintiles.json", conso_quintiles())
    print("Écrits : population/dgfip-ir-2024.json, menages-insee.json, menages/conso-quintiles.json")


if __name__ == "__main__":
    main()
