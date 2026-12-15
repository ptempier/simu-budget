"""Comptes annuels saisis du registre national des entreprises (INPI) : une ligne par dépôt, avec les postes utiles
au calcul de l'impôt sur les sociétés, dont l'impôt sur les bénéfices déclaré.

Entrée  : /d/inpi/stock_RNE_comptes_annuels_*.zip (stock JSON « données saisies » des comptes non confidentiels).
          Téléchargé à la main depuis data.inpi.fr, rubrique « Mes accès SFTP RNE », avec un compte personnel ;
          licence de réutilisation des informations du RNE (INPI, homologuée) : citer la source et la date des données.
          Non versionné (4,3 Go compressé, 33 Go de JSON).
Sortie  : /d/inpi/comptes_saisis.parquet (non versionné).

Codes de la liasse (documentation INPI « Accéder aux comptes annuels », v5, juin 2025) :
  comptes complets (C) et consolidés (K) : chiffre d'affaires FJ (page 3, total N = m3), résultat d'exploitation GG,
    résultat courant avant impôt GW (m3) ; participation HJ, impôt sur les bénéfices HK, résultat HN (page 4, N = m1) ;
    effectif moyen YP. Comptes consolidés : résultat de l'ensemble consolidé R6, part du groupe R8.
  comptes simplifiés (S) : ventes de marchandises 210, production vendue de biens 214 et de services 218
    (le chiffre d'affaires est leur somme), résultat d'exploitation 270, impôt sur les bénéfices 306, résultat 310,
    effectif 376 (N = m1).
  liasse A : les comptes d'assurances n'y sont qu'un résumé (A1-A2, P1-P3, R1-R4 : primes, sinistres, résultat
    technique, résultat), sans impôt ; les rares dépôts A au format des comptes complets sont lus avec les mêmes codes.
  Les comptes de banques (B) ne sont pas lus : 15 postes résumés seulement (A1-A3, P1-P9, R1-R3), sans impôt.
  Les comptes agricoles non plus.
Un même exercice déposé plusieurs fois (rectificatif) : on garde la version mise à jour en dernier. Les dépôts
marqués supprimés sont écartés.

Usage : docker compose --profile tools run --rm inpi-comptes
"""
from __future__ import annotations
import glob
import json
import os
import sys
import time
import zipfile
from multiprocessing import Pool

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import inscrire, sha_fichier  # noqa: E402

D = "/d/inpi"
SORTIE = f"{D}/comptes_saisis.parquet"
TRAVAILLEURS = int(os.environ.get("TRAVAILLEURS", "4"))

# (page, code, colonne) par type de bilan ; None si absent.
POSTES = {
    "C": {"ca": [(3, "FJ", "m3")], "rex": [(3, "GG", "m3")], "rcai": [(3, "GW", "m3")],
          "participation": [(4, "HJ", "m1")], "impot": [(4, "HK", "m1")], "resultat": [(4, "HN", "m1")],
          "effectif": [(None, "YP", "m1")]},
    # Liasse A : les assureurs n'y déposent qu'un résumé sans impôt (R3 résultat technique, R4 résultat) ; quelques
    # dépôts A suivent pourtant le format des comptes complets (pages 3 et 4, dont HK), lus comme tels.
    "A": {"ca": [(3, "FJ", "m3")], "rex": [(3, "GG", "m3")], "rcai": [(3, "GW", "m3")],
          "participation": [(4, "HJ", "m1")], "impot": [(4, "HK", "m1")], "resultat": [(4, "HN", "m1")],
          "effectif": [(None, "YP", "m1")]},
    "K": {"ca": [(3, "FJ", "m3")], "rex": [(3, "GG", "m3")], "rcai": [(3, "GW", "m3")],
          "participation": [(4, "HJ", "m1")], "impot": [(4, "HK", "m1")], "resultat": [(None, "R6", "m1")],
          "resultat_groupe": [(None, "R8", "m1")]},
    "S": {"ca": [(2, "210", "m1"), (2, "214", "m1"), (2, "218", "m1")], "rex": [(2, "270", "m1")],
          "impot": [(2, "306", "m1")], "resultat": [(2, "310", "m1")], "effectif": [(None, "376", "m1")]},
}
COLONNES = ["ca", "rex", "rcai", "participation", "impot", "resultat", "resultat_groupe", "effectif"]


def montant(s):
    if s is None:
        return None
    s = str(s).strip()
    if not s:
        return None
    try:
        return int(s)
    except ValueError:
        try:
            return int(float(s.replace(",", ".")))
        except ValueError:
            return None


def lire_depot(r):
    t = r.get("typeBilan")
    if t not in POSTES or r.get("deleted"):
        return None
    b = (r.get("bilanSaisi") or {}).get("bilan") or {}
    ident = b.get("identite") or {}
    cases = {}
    for p in (b.get("detail") or {}).get("pages") or []:
        for l in p.get("liasses") or []:
            cases[(p.get("numero"), l.get("code"))] = l
            cases.setdefault((None, l.get("code")), l)
    ligne = {
        "siren": r.get("siren"), "type_bilan": t, "date_cloture": r.get("dateCloture") or ident.get("dateClotureExercice"),
        "duree_mois": montant(ident.get("dureeExerciceN")), "date_depot": r.get("dateDepot"),
        "mis_a_jour": r.get("updatedAt"), "confidentialite": r.get("confidentiality"),
        "code_activite": ident.get("codeActivite"), "devise": ident.get("codeDevise"),
    }
    for col in COLONNES:
        postes = POSTES[t].get(col)
        if not postes:
            ligne[col] = None
            continue
        vals = [montant(cases[(pg, code)].get(m)) for pg, code, m in postes if (pg, code) in cases]
        vals = [v for v in vals if v is not None]
        ligne[col] = sum(vals) if vals else None
    return ligne


def lire_membre(args):
    chemin, nom = args
    with zipfile.ZipFile(chemin) as z:
        brut = z.read(nom)
    try:
        d = json.loads(brut)
    except json.JSONDecodeError as x:
        d = lire_tolerant(brut)
        extrait = brut[max(0, x.pos - 80): x.pos + 80].decode("utf-8", "replace")
        df, n, err = lire_liste(nom, d)
        return df, n, [f"{nom} : JSON invalide au caractère {x.pos} ({x.msg}), {n} dépôts relus un à un ; "
                       f"contexte : …{extrait}…"] + err
    return lire_liste(nom, d)


def lire_tolerant(brut):
    """Relit une liste JSON invalide dépôt par dépôt : les objets illisibles sont sautés jusqu'au suivant."""
    texte, dec, out, i = brut.decode("utf-8", "replace"), json.JSONDecoder(), [], 1
    while i < len(texte):
        j = texte.find('{"updatedAt"', i)
        if j < 0:
            break
        try:
            obj, fin = dec.raw_decode(texte, j)
            out.append(obj)
            i = fin
        except json.JSONDecodeError:
            i = j + 1
    return out


def lire_liste(nom, d):
    lignes, erreurs = [], []
    for r in d:
        try:
            l = lire_depot(r)
        except Exception as x:   # enregistrement mal formé : compté et signalé, pas d'arrêt
            erreurs.append(f"{nom} {r.get('id') if isinstance(r, dict) else '?'} : {type(x).__name__} {x}")
            continue
        if l is not None:
            lignes.append(l)
    return pd.DataFrame(lignes, columns=["siren", "type_bilan", "date_cloture", "duree_mois", "date_depot", "mis_a_jour",
                                         "confidentialite", "code_activite", "devise", *COLONNES]), len(d), erreurs


def main():
    (chemin,) = sorted(glob.glob(f"{D}/stock_RNE_comptes_annuels_*.zip"))[-1:]
    nom = os.path.basename(chemin)
    inscrire(f"entreprises/inpi/{nom}", "https://data.inpi.fr (Mes accès SFTP RNE, compte personnel, téléchargement manuel)",
             os.path.getsize(chemin), sha_fichier(chemin),
             note="Stock JSON des comptes annuels saisis non confidentiels (RNE). Licence de réutilisation des informations du RNE, INPI.")
    with zipfile.ZipFile(chemin) as z:
        membres = [i.filename for i in z.infolist() if i.filename.endswith(".json")]
    t0, parts, n, erreurs = time.time(), [], 0, []
    with Pool(TRAVAILLEURS) as pool:
        for k, (df, m, err) in enumerate(pool.imap_unordered(lire_membre, [(chemin, x) for x in membres]), 1):
            parts.append(df)
            n += m
            erreurs += err
            if k % 100 == 0:
                print(f"  {k}/{len(membres)} fichiers, {n} dépôts lus, {time.time() - t0:.0f} s", flush=True)
    if erreurs:
        print(f"{len(erreurs)} anomalies de lecture :", *erreurs[:10], sep="\n  ")
    d = pd.concat(parts, ignore_index=True)
    lus = len(d)
    d = d.sort_values("mis_a_jour").drop_duplicates(["siren", "date_cloture", "type_bilan"], keep="last")
    d["annee"] = pd.to_numeric(d.date_cloture.astype("string").str[:4], errors="coerce").astype("Int64")
    for c in ["duree_mois", *COLONNES]:
        d[c] = d[c].astype("Int64")
    d.reset_index(drop=True).to_parquet(SORTIE, index=False)
    print(f"{n} dépôts dans le stock, {lus} retenus (C, S, A, K), {len(d)} après doublons → {SORTIE} ({time.time() - t0:.0f} s)")
    print(d.groupby(["annee", "type_bilan"]).size().unstack(fill_value=0).loc[2019:].to_string())


if __name__ == "__main__":
    main()
