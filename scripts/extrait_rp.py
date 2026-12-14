"""Échantillon de ménages tirés du recensement (Insee, RP 2021, fichier détail « individus localisés à la région »).

Entrée  : /rp/RP2021_indreg.parquet (592 Mo, https://www.insee.fr/fr/statistiques/8205946, licence ouverte Etalab).
Sortie  : /out/rp2021_menages.csv.gz, une ligne par personne des ménages tirés.
Téléchargement (non versionné, 620 Mo) :
  curl -L -o donnees-brutes/rp2021/RP2021_indreg.parquet https://www.insee.fr/fr/statistiques/fichier/8205946/RP2021_indreg.parquet

Tirage : ménages ordinaires (CATPC = 0), probabilité proportionnelle au poids Insee (IPONDI de la personne de référence),
sans remise, par la méthode d'Efraimidis et Spirakis (clé u^(1/poids)). Les ménages sont écrits dans l'ordre des clés :
les n premiers forment un échantillon de taille n, de poids égaux (total des ménages / n). Graine fixe.

Usage : python -I extrait_rp.py [n_menages] [--diagnostic]
"""
from __future__ import annotations
import sys
import numpy as np
import pyarrow.compute as pc
import pyarrow.parquet as pq

GRAINE = 20211231
COLONNES = ["REGION", "DEPT", "NUMMR", "IPONDI", "CATPC", "LPRM", "AGEREV", "SEXE", "TACT", "STAT", "EMPL", "TP",
            "NA38", "CS1", "CS2", "STOCD", "HLML", "INPER", "COUPLE"]


def lire(chemin: str):
    """Colonnes en codes entiers (dictionnaire Arrow) : 17 M de lignes en chaînes Python dépasseraient 8 Go."""
    t = pq.read_table(chemin, columns=COLONNES, filters=[("CATPC", "=", "0")])
    cle = pc.binary_join_element_wise(t["REGION"], t["NUMMR"], "-")
    d = {"_menage": pc.dictionary_encode(cle).combine_chunks().indices.to_numpy(), "IPONDI": t["IPONDI"].to_numpy()}
    del cle
    for c in COLONNES:
        if c in ("CATPC", "NUMMR", "IPONDI"):
            continue
        enc = pc.dictionary_encode(t[c]).combine_chunks()
        d[c] = Code(enc.indices.to_numpy(zero_copy_only=False).astype(np.int16), enc.dictionary.to_pylist())
    return d


class Code:
    """Colonne catégorielle : codes entiers + valeurs. `col == "11"` compare sans décoder."""
    def __init__(self, codes, valeurs):
        self.codes, self.valeurs = codes, list(valeurs)

    def __eq__(self, v):
        return self.codes == (self.valeurs.index(v) if v in self.valeurs else -1)

    def isin(self, vs):
        return np.isin(self.codes, [self.valeurs.index(v) for v in vs if v in self.valeurs])

    def __getitem__(self, i):
        return self.valeurs[self.codes[i]]

    def entiers(self):
        return np.array([int(v) if v.isdigit() else -1 for v in self.valeurs])[self.codes]


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    n = int(args[0]) if args else 20_000
    d = lire("/rp/RP2021_indreg.parquet")
    ipondi = d["IPONDI"].astype(float)
    print(f"Personnes des ménages ordinaires : {len(ipondi):,} lignes, {ipondi.sum() / 1e6:.2f} M pondérées")

    menage = d["_menage"]
    ref = d["LPRM"] == "1"
    nm = int(menage.max()) + 1
    poids_m = np.zeros(nm); poids_m[menage[ref]] = ipondi[ref]
    print(f"Ménages : {nm:,} dont {int((poids_m > 0).sum()):,} avec personne de référence ; {poids_m.sum() / 1e6:.2f} M pondérés")

    if "--diagnostic" in sys.argv:
        age = d["AGEREV"].entiers()
        lprm = d["LPRM"]
        noyau = lprm.isin(["1", "2"]) | ((lprm == "3") & (age < 25))
        print(f"Personnes hors noyau (ni référence, ni conjoint, ni enfant de moins de 25 ans) : {ipondi[~noyau].sum() / 1e6:.2f} M "
              f"({ipondi[~noyau].sum() / ipondi.sum():.1%})")
        for code in ["3", "4", "5", "6", "7", "8", "9"]:
            m = lprm == code
            print(f"  LPRM {code} : {ipondi[m].sum() / 1e6:.2f} M, dont 25 ans ou plus {ipondi[m & (age >= 25)].sum() / 1e6:.2f} M")
        hors = np.bincount(menage, weights=(~noyau).astype(float), minlength=nm) > 0
        print(f"Ménages avec au moins une personne hors noyau : {poids_m[hors].sum() / 1e6:.2f} M ({poids_m[hors].sum() / poids_m.sum():.1%})")
        sal = d["STAT"] == "10"
        for na in ["OZ", "PZ", "QA", "QB"]:
            print(f"  salariés {na} : {ipondi[sal & (d['NA38'] == na)].sum() / 1e6:.2f} M")
        print(f"  salariés : {ipondi[sal].sum() / 1e6:.2f} M ; en emploi (TACT 11) : {ipondi[d['TACT'] == '11'].sum() / 1e6:.2f} M ; "
              f"retraités (TACT 21) : {ipondi[d['TACT'] == '21'].sum() / 1e6:.2f} M")

    rng = np.random.default_rng(GRAINE)
    valides = np.flatnonzero(poids_m > 0)
    cles = np.log(rng.random(len(valides))) / poids_m[valides]     # log(u^(1/w)) : même ordre, sans sous-flux numérique
    tires = valides[np.argsort(-cles)[:n]]
    rang = np.full(nm, -1); rang[tires] = np.arange(n)
    garde = rang[menage] >= 0
    ordre = np.lexsort((d["LPRM"].entiers()[garde], rang[menage[garde]]))
    idx = np.flatnonzero(garde)[ordre]

    import csv, gzip
    with gzip.open("/out/rp2021_menages.csv.gz", "wt", newline="") as f:
        w = csv.writer(f)
        champs = [c for c in COLONNES if c not in ("CATPC", "NUMMR", "IPONDI")]
        w.writerow(["menage"] + champs)
        for i in idx:
            w.writerow([rang[menage[i]]] + [d[c][i] for c in champs])
    print(f"Échantillon : {n} ménages, {len(idx)} personnes → /out/rp2021_menages.csv.gz ; total pondéré {poids_m.sum():.0f} ménages")


if __name__ == "__main__":
    main()
