"""Importe le tableau national IRCOM (DGFiP, revenus 2024) : foyers, RFR, impôt, salaires et pensions
par tranche de revenu fiscal de référence PAR FOYER. Écrit src/data/population/ircom-2024.json.
Lancement : docker compose --profile tools run --rm import-ircom
"""
import io, json, os, re, sys, warnings, zipfile
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import lire_url  # noqa: E402

warnings.filterwarnings("ignore")
URL = ("https://static.data.gouv.fr/resources/limpot-sur-le-revenu-par-collectivite-territoriale-ircom/"
       "20260526-131537/ircom-2025-revenus-2024.zip")
PAGE = "https://www.data.gouv.fr/datasets/limpot-sur-le-revenu-par-collectivite-territoriale-ircom"

zf = zipfile.ZipFile(io.BytesIO(lire_url("ircom/ircom-2025-revenus-2024.zip", URL)))
nom = next(n for n in zf.namelist() if n.endswith("national/national.xls"))
df = pd.read_excel(io.BytesIO(zf.read(nom)), header=None)

def nombre(x):
    return float(x) if not isinstance(x, str) else None

tranches = []
for _, row in df.iterrows():
    lib = str(row[1]).strip()
    if lib in ("Plus de 100 000 dont:", "Total") or not re.match(r"^(\d|Plus de)", lib):
        continue
    chiffres = [int(c.replace(" ", "").replace(" ", "")) for c in re.findall(r"\d[\d  ]*\d|\d", lib)]
    mini = chiffres[0] if not lib.startswith("Plus de") else chiffres[0]
    maxi = chiffres[1] if len(chiffres) > 1 and not lib.startswith("Plus de") else None
    if lib.startswith("0 à"):
        mini = 0
    k = 1000.0  # montants publiés en milliers d'euros
    tranches.append({
        "libelle": lib, "min": mini, "max": maxi,
        "foyers": int(row[2]), "rfr": row[3] * k, "impotNet": row[4] * k,
        "foyersSalaires": int(row[7]), "salaires": row[8] * k,
        "foyersPensions": int(row[9]), "pensions": row[10] * k,
    })
total = df[df[1].astype(str).str.strip() == "Total"].iloc[0]
out = {
    "annee_revenus": 2024,
    "description": "IRCOM national : par tranche de revenu fiscal de référence du foyer (en €), nombre de foyers, RFR, impôt net émis par rôle, salaires et pensions déclarés. Montants en euros.",
    "sources": [{"titre": "DGFiP : IRCOM, impôt sur les revenus 2024 (fichier national)", "url": PAGE}],
    "tranches": tranches,
    "total": {"foyers": int(total[2]), "rfr": total[3] * 1000, "impotNet": total[4] * 1000,
              "foyersSalaires": int(total[7]), "salaires": total[8] * 1000,
              "foyersPensions": int(total[9]), "pensions": total[10] * 1000},
}
assert sum(t["foyers"] for t in tranches) == out["total"]["foyers"], "les tranches ne somment pas au total"
json.dump(out, open("/out/ircom-2024.json", "w"), ensure_ascii=False, indent=1)
print(len(tranches), "tranches ;", out["total"])
