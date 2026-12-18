"""Vérification de la base d'entreprises (base_2023.parquet) face aux données macro publiées.

Rien n'est masqué ni corrigé : chaque comparaison est imprimée et classée, y compris celles qui échouent pour une raison
connue (différence de champ). Le classement porte sur l'écart relatif entre la base et la référence :
  - concordant : |écart| ≤ 1 %
  - similaire  : 1 % < |écart| ≤ 10 %
  - possible   : 10 % < |écart| ≤ 25 %
  - improbable : 25 % < |écart| ≤ 60 %
  - erreur     : |écart| > 60 %, ou signes opposés
Trois indications accompagnent chaque ligne, sans changer son classement :
  - « calé » : la base a été ajustée sur ce chiffre (base_entreprises.py), la concordance ne prouve rien ;
  - « écart attendu » : écart connu dû au champ ou au niveau (groupe ou société), dont on connaît le sens ; la ligne
    dit si l'écart observé va dans ce sens ;
  - « réserve » : différence de définition connue, sans sens prévisible (le texte est dans le JSON).
La liste « à examiner en priorité » reprend, sans rien retirer du reste, les écarts classés erreur ou improbable,
non calés, pesant au moins 1 % de leur référence et non expliqués par un écart attendu dans le bon sens. Une
synthèse donne la fiabilité de chaque case secteur × catégorie.
La part de la case dans le total de la référence situe le poids de chaque écart.

Références (donnees-brutes/entreprises, téléchargées par telecharger.py entreprises, manifeste sources/manifeste.json) :
  - Insee, Ésane 2023 (DD_esane23m23ep_caracteristiques_taille.xlsx) : secteur A10 × catégorie d'entreprise, au niveau
    du groupe ; champ : entreprises marchandes, y compris entrepreneurs individuels et micro-entrepreneurs, hors
    agriculture (sauf exploitation forestière) et hors finance (sauf auxiliaires et holdings) ;
  - DGFiP, IS 2023 par dixième de CA et par secteur (is_dixiemes.xls, n25480.xls) : redevables de l'IS ;
  - Urssaf, entreprises employeuses par tranche d'effectif, 2023 (urssaf_masse_tranche.csv) ;
  - CCSS, C3S perçue en 2024 sur le CA 2023 : 5,228 Md€ (même chiffre que base_entreprises.py).

Contrôles unitaires : bilans aux montants invraisemblables, poids élevés de grandes sociétés. Leur liste (SIREN) va
dans un fichier local non versionné ; la sortie imprimée n'en donne que le nombre et le poids dans les totaux.

Sorties : donnees-brutes/entreprises/verification_2023.json (local, non versionné).
Usage : docker compose --profile tools run --rm verifier-entreprises
"""
from __future__ import annotations
import json, os, sys
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base_entreprises import lire_dgfip  # noqa: E402

D = "/d"
AN = 2023
SORTIE = f"{D}/verification_{AN}.json"
C3S_CCSS = 5.228   # Md€, C3S perçue en 2024 (assiette 2023), CCSS

SEUILS = [(0.01, "concordant"), (0.10, "similaire"), (0.25, "possible"), (0.60, "improbable")]
ORDRE = ["erreur", "improbable", "possible", "similaire", "concordant"]

lignes: list[dict] = []


def classer(base: float, ref: float) -> tuple[float | None, str]:
    if ref is None or not np.isfinite(ref) or ref == 0 or base is None or not np.isfinite(base):
        return None, "non comparable"
    e = base / ref - 1
    if base * ref < 0:
        return e, "erreur"
    for s, nom in SEUILS:
        if abs(e) <= s:
            return e, nom
    return e, "erreur"


def comparer(famille: str, indicateur: str, case: str, base: float, ref: float, unite: str, *, part: float | None = None,
             cale: bool = False, attendu: str | None = None, sens: int = 0):
    """sens : +1 si la base doit dépasser la référence (champ plus large), −1 si elle doit être en dessous, 0 sinon."""
    e, statut = classer(base, ref)
    l = {"famille": famille, "indicateur": indicateur, "case": case, "base": base, "reference": ref, "unite": unite,
         "ecart": e, "statut": statut, "part_reference": part, "cale": cale,
         "attendu": attendu if sens else None, "reserve": None if sens else attendu, "sens_attendu": None}
    if attendu and sens and e is not None and abs(e) > 0.01:
        l["sens_attendu"] = bool(np.sign(e) == sens)
    lignes.append(l)


# ---------------------------------------------------------------------------------------------------------- données
def charger_base() -> pd.DataFrame:
    b = pd.read_parquet(f"{D}/base_{AN}.parquet")
    # Catégorie Insee (décret 2008-1354) approchée par société : Sirene donne « PME » aux microentreprises ; on les en
    # sépare par la tranche d'effectif (< 10 salariés ou inconnue) et le CA (≤ 2 M€).
    b["cat"] = b.categorieEntreprise.map({"GE": "ETI+GE", "ETI": "ETI+GE", "PME": "PME"}).fillna("MIC")
    mic = b.tranche.isin(["NN", "00", "01", "02", "03"]) & (b.chiffre_d_affaires <= 2e6) & (b.cat != "ETI+GE")
    b.loc[mic, "cat"] = "MIC"
    b.loc[~mic & (b.cat == "MIC"), "cat"] = "PME"
    # Résultat courant avant impôts : le fichier INPI ne donne que le ratio au CA (en %) ; inconnu sans CA (holdings).
    b["rcai"] = (b.resultat_courant_avant_impots_sur_ca / 100 * b.chiffre_d_affaires).fillna(0)
    b["is_v"] = b.is_estime.astype(float)
    return b


def lire_esane() -> pd.DataFrame:
    t = pd.read_excel(f"{D}/DD_esane23m23ep_caracteristiques_taille.xlsx", header=None)
    h = next(i for i in range(len(t)) if str(t.iloc[i, 0]).startswith("NIVEAU"))
    t = t.iloc[h + 1:, :17]
    t.columns = ["niv", "secteur", "act", "cat", "n", "eqtp", "emp", "e31", "ca", "exp", "va", "fp", "ebe", "caf",
                 "rcai", "rn", "inv"]
    t = t[(t.niv == "a10") & (t.secteur != "BEy")].copy()
    t["cat"] = t.cat.map({"Ensemble des catégories d'entreprise": "tout", "Microentreprises (MICRO)": "MIC",
                          "Petites et moyennes entreprises (PME), hors Microentreprises": "PME",
                          "Entreprises de taille intermédiaire (ETI) ou Grandes entreprises (GE)": "ETI+GE"})
    for c in ["n", "ca", "ebe", "rcai", "rn", "fp", "va"]:
        t[c] = pd.to_numeric(t[c], errors="coerce")   # M€ ; nombres en unités ; « N » (secret) → NaN
    return t.set_index(["secteur", "cat"])


# ------------------------------------------------------------------------------------------------- comparaisons macro
def esane(b: pd.DataFrame):
    e = lire_esane()
    w = b.w
    m = b.assign(n=w, ca=b.chiffre_d_affaires * w / 1e6, ebe=b.ebe * w / 1e6, rcai=b.rcai * w / 1e6,
                 rn=b.resultat_net * w / 1e6)
    g = m.groupby(["secteur", "cat"])[["n", "ca", "ebe", "rcai", "rn"]].sum()
    gt = m.groupby("secteur")[["n", "ca", "ebe", "rcai", "rn"]].sum()
    gt["cat"] = "tout"
    g = pd.concat([g, gt.set_index("cat", append=True)])
    noms = {"n": "nombre", "ca": "chiffre d'affaires", "ebe": "excédent brut d'exploitation",
            "rcai": "résultat courant avant impôts", "rn": "résultat net"}
    hors = ~e.index.get_level_values(0).isin(["AZ", "KZ"])
    totaux = {v: e.loc[hors & (e.index.get_level_values(1) == "tout"), v].sum() for v in noms}
    for (sec, cat), r in e.iterrows():
        x = g.loc[(sec, cat)] if (sec, cat) in g.index else pd.Series(0.0, index=g.columns)
        for v, nom in noms.items():
            att, sens = [], 0
            if sec == "AZ":
                att.append("Ésane ne couvre que l'exploitation forestière")
                sens = 1
            if sec == "KZ":
                att.append("Ésane ne couvre que les auxiliaires financiers et les holdings")
            if cat == "MIC":
                att.append("Ésane compte aussi les entrepreneurs individuels et micro-entrepreneurs")
                sens = sens or -1
            if cat == "MIC" or cat == "PME":
                att.append("catégorie approchée par société (tranche Sirene et CA), non par groupe")
            if cat == "ETI+GE" and v == "n":
                att.append("Ésane compte les groupes, la base leurs sociétés")
                sens = 1
            if cat in ("ETI+GE", "tout") and v in ("ca", "rn") and sec not in ("AZ", "KZ"):
                att.append("ventes et dividendes entre sociétés d'un même groupe comptés dans la base" if v == "rn"
                           else "ventes entre sociétés d'un même groupe comptées dans la base")
                sens = sens or 1
            if v == "rcai":
                att.append("résultat courant inconnu pour les sociétés sans CA (holdings) : compté nul")
                sens = sens or -1
            if cat == "tout" and v == "n" and sec != "AZ":
                att.append("Ésane compte aussi les entrepreneurs individuels et micro-entrepreneurs")
                sens = -1
            part = r[v] / totaux[v] if totaux[v] and np.isfinite(r[v]) else None
            div = 1 if v == "n" else 1e3
            comparer("Ésane 2023", nom, f"{sec} {cat}", x[v] / div, r[v] / div, "sociétés" if v == "n" else "Md€",
                     part=part, attendu="; ".join(att) or None, sens=sens)
    # Totaux hors agriculture et finance : seuls les EBE PME et ETI+GE sont calés (en somme sur ces secteurs).
    for v, nom in noms.items():
        bt = g.loc[(~g.index.get_level_values(0).isin(["AZ", "KZ"])) & (g.index.get_level_values(1) == "tout"), v].sum()
        att = {"n": "Ésane compte aussi les entrepreneurs individuels et micro-entrepreneurs",
               "rn": "dividendes entre sociétés d'un même groupe comptés dans la base",
               "rcai": "résultat courant inconnu pour les sociétés sans CA : compté nul",
               "ca": "ventes entre sociétés d'un même groupe comptées dans la base"}.get(v)
        sens = {"n": -1, "rn": 1, "rcai": -1, "ca": 1}.get(v, 0)
        comparer("Ésane 2023", nom, "total hors AZ, KZ", bt / (1 if v == "n" else 1e3),
                 totaux[v] / (1 if v == "n" else 1e3), "sociétés" if v == "n" else "Md€", part=1.0,
                 cale=(v == "ebe"), attendu=att, sens=sens)
        if v == "ebe":
            for cat in ("PME", "ETI+GE"):
                k = (~g.index.get_level_values(0).isin(["AZ", "KZ"])) & (g.index.get_level_values(1) == cat)
                ke = hors & (e.index.get_level_values(1) == cat)
                comparer("Ésane 2023", nom, f"total {cat} hors AZ, KZ", g.loc[k, v].sum() / 1e3,
                         e.loc[ke, v].sum() / 1e3, "Md€", cale=True)


def dgfip(b: pd.DataFrame):
    dix, sec, n_total = lire_dgfip()
    w, ca, isv = b.w.values, b.chiffre_d_affaires.values, b.is_v.values
    hors_fin = b.secteur.values != "KZ"
    for k in range(10):
        m = b.dixieme.values == k
        comparer("DGFiP IS 2023", "nombre de redevables", f"dixième {k + 1}", w[m].sum(), dix.n[k], "sociétés", cale=True)
        if 1 <= k <= 8:
            comparer("DGFiP IS 2023", "chiffre d'affaires", f"dixième {k + 1}", (w * ca)[m].sum() / 1e9,
                     dix.ca[k] / 1e3, "Md€", part=dix.ca[k] / dix.ca.sum(), cale=True)
        comparer("DGFiP IS 2023", "IS net (déclaré, sinon estimé)", f"dixième {k + 1}", (w * isv)[m].sum() / 1e9,
                 dix.is_net[k] / 1e3, "Md€", part=dix.is_net[k] / dix.is_net.sum())
    m = (b.dixieme.values == 9) & hors_fin
    comparer("DGFiP IS 2023", "chiffre d'affaires", "dixième 10 hors finance", (w * ca)[m].sum() / 1e9,
             (dix.ca[9] - sec.ca["KZ"]) / 1e3, "Md€", part=(dix.ca[9] - sec.ca["KZ"]) / dix.ca.sum(),
             attendu="la DGFiP compte des redevables hors univers (établissements publics, succursales étrangères)", sens=-1)
    for code in sec.index:
        m = b.secteur.values == code
        att = "banques et assurances absentes de la base (liasses résumées)" if code == "KZ" else None
        comparer("DGFiP IS 2023", "nombre de redevables", code, w[m].sum(), sec.n[code], "sociétés", cale=True)
        comparer("DGFiP IS 2023", "chiffre d'affaires", code, (w * ca)[m].sum() / 1e9, sec.ca[code] / 1e3, "Md€",
                 part=sec.ca[code] / sec.ca.sum(), attendu=att or "redevables hors univers (établissements publics, succursales étrangères)",
                 sens=-1)
        comparer("DGFiP IS 2023", "IS net (déclaré, sinon estimé)", code, (w * isv)[m].sum() / 1e9,
                 sec.is_net[code] / 1e3, "Md€", part=sec.is_net[code] / sec.is_net.sum(), attendu=att, sens=-1 if att else 0)
    comparer("DGFiP IS 2023", "IS net (déclaré, sinon estimé)", "total", isv @ w / 1e9, dix.is_net.sum() / 1e3, "Md€",
             part=1.0, attendu="banques et assurances absentes de la base", sens=-1)
    c3s = 0.0016 * np.clip(ca - 19e6, 0, None)
    comparer("CCSS", "C3S (0,16 % du CA au-delà de 19 M€)", "total", (w * c3s).sum() / 1e9, C3S_CCSS, "Md€", part=1.0,
             attendu="la C3S porte sur le CA social, dont celui des banques et assurances absentes de la base", sens=-1)


def urssaf(b: pd.DataFrame):
    u = pd.read_csv(f"{D}/urssaf_masse_tranche.csv", sep=";")
    u.columns = [c.lstrip("\ufeff") for c in u.columns]
    u = u[u.annee == AN].set_index("tranche_d_effectif")
    T = {"01": "a) 0 à 9", "02": "a) 0 à 9", "03": "a) 0 à 9", "11": "b) 10 à 19", "12": "c) 20 à 49",
         "21": "d) 50 à 99", "22": "e) 100 à 249", "31": "e) 100 à 249", "32": "f) 250 à 499", "41": "g) 500 à 1999",
         "42": "g) 500 à 1999", "51": "h) 2000 et plus", "52": "h) 2000 et plus", "53": "h) 2000 et plus"}
    n = b.assign(t=b.tranche.map(T)).groupby("t").w.sum()
    for t in sorted(u.index):
        att = ("l'Urssaf compte tous les employeurs privés (associations, entrepreneurs individuels) ; "
               "la tranche Sirene peut dater de plusieurs années")
        comparer("Urssaf 2023", "entreprises employeuses", t, float(n.get(t, 0.0)), float(u.nombre_d_entreprises[t]),
                 "entreprises", part=u.nombre_d_entreprises[t] / u.nombre_d_entreprises.sum(), attendu=att, sens=-1)
    comparer("Urssaf 2023", "masse salariale", "toutes tranches", float("nan"), float(u.masse_salariale.sum() / 1e9),
             "Md€", attendu="salaires pas encore extraits des comptes INPI")


# ------------------------------------------------------------------------------------------------ contrôles unitaires
def anomalies(b: pd.DataFrame) -> list[dict]:
    """Bilans invraisemblables : règles simples, chacune avec son niveau. Rien n'est retiré de la base."""
    ca = b.chiffre_d_affaires.astype(float)
    regles = [
        ("erreur", "montant au-delà de 50 Md€ (EBE ou résultat net)",
         (b.ebe.abs() > 5e10) | (b.resultat_net.abs() > 5e10)),
        ("erreur", "EBE au-delà de 10 fois le CA (CA > 1 M€)", (ca > 1e6) & (b.ebe.abs() > 10 * ca)),
        ("improbable", "EBE entre 2 et 10 fois le CA (CA > 1 M€)",
         (ca > 1e6) & (b.ebe.abs() > 2 * ca) & (b.ebe.abs() <= 10 * ca)),
        ("improbable", "résultat d'exploitation supérieur à l'EBE de plus de 100 M€ (l'EBE est avant amortissements)",
         b.ebit - b.ebe > 1e8),
        ("possible", "résultat net au-delà de 20 fois le CA et de 100 M€ (holding, ou erreur)",
         (b.resultat_net.abs() > np.maximum(20 * ca, 1e8)) & (b.resultat_net.abs() <= 5e10)),
        ("improbable", "poids supérieur à 3 pour une société de 500 salariés ou plus",
         b.tranche.isin(["41", "42", "51", "52", "53"]) & (b.w > 3)),
        ("improbable", "société de 2 000 salariés ou plus sans CA et de poids supérieur à 1",
         b.tranche.isin(["51", "52", "53"]) & (ca <= 0) & (b.w > 1)),
    ]
    tot = {v: float((b[v] * b.w).sum()) for v in ["chiffre_d_affaires", "ebe", "resultat_net"]}
    out = []
    for statut, nom, m in regles:
        x = b[m]
        out.append({
            "statut": statut, "regle": nom, "bilans": int(m.sum()), "societes_ponderees": float(x.w.sum()),
            "poids_dans_total": {v: float((x[v] * x.w).sum()) / tot[v] if tot[v] else None for v in tot},
            "contribution_md": {v: float((x[v] * x.w).sum()) / 1e9 for v in tot},
            "siren": x.sort_values("w", ascending=False).siren.tolist()[:200],   # local seulement
        })
    return out


# -------------------------------------------------------------------------------------------------------- impression
def ligne(l) -> str:
    part = "" if l["part_reference"] is None else f" [{100 * l['part_reference']:4.1f} % de la réf.]"
    b = "—" if l["base"] is None or not np.isfinite(l["base"]) else f"{l['base']:,.1f}"
    r = "—" if l["reference"] is None or not np.isfinite(l["reference"]) else f"{l['reference']:,.1f}"
    return (f"  {l['statut']:<14} {l['indicateur'][:32]:<32} {l['famille'][:6]:<6} {l['case']:<24} {b:>12} / {r:>12} "
            f"{l['unite']:<11} {pct(l['ecart'])}{part}{marques(l)}")


def pct(x):
    return "    —" if x is None or not np.isfinite(x) else f"{100 * x:+5.0f} %"


def marques(l) -> str:
    m = []
    if l["cale"]:
        m.append("calé")
    if l["attendu"]:
        s = l["sens_attendu"]
        m.append("écart attendu" + ("" if s is None else (", dans le sens attendu" if s else ", CONTRAIRE au sens attendu")))
    if l["reserve"]:
        m.append("réserve")
    return f"  ({'; '.join(m)})" if m else ""


def a_examiner(l) -> bool:
    """Écart notable, indépendant du calage, pesant au moins 1 % de sa référence, et non expliqué par le champ."""
    return (l["statut"] in ("erreur", "improbable") and not l["cale"] and (l["part_reference"] or 0) >= 0.01
            and l["sens_attendu"] is not True)


def synthese_cases(excuser: bool = False):
    """Fiabilité de chaque case secteur × catégorie : le pire statut du CA, de l'EBE et du résultat courant (Ésane).
    Le nombre (groupes contre sociétés) et le résultat net (dividendes) n'y entrent pas : ils sont listés plus haut.
    excuser : un écart attendu qui va dans le sens prévu compte comme « possible » (seconde grille, en plus de la première)."""
    rang = {s: i for i, s in enumerate(ORDRE)}
    cases = {}
    for l in lignes:
        if l["famille"] != "Ésane 2023" or l["indicateur"] not in ("chiffre d'affaires", "excédent brut d'exploitation",
                                                                    "résultat courant avant impôts") or " " not in l["case"]:
            continue
        sec, cat = l["case"].split(" ", 1)
        if sec == "total":
            continue
        s = l["statut"]
        if excuser and l["sens_attendu"] is True and s in ("erreur", "improbable"):
            s = "possible"
        if s == "non comparable":
            continue
        cases.setdefault((sec, cat), []).append(s)
    out = {k: min(v, key=lambda s: rang[s]) for k, v in cases.items()}
    cats = ["MIC", "PME", "ETI+GE", "tout"]
    print("\n=== Fiabilité par case (pire statut du CA, de l'EBE et du résultat courant face à Ésane)"
          + (" — écarts attendus dans le sens prévu comptés « possible »" if excuser else ""))
    print(f"  {'':4}" + "".join(f"{c:>15}" for c in cats))
    for sec in sorted({k[0] for k in out}):
        print(f"  {sec:4}" + "".join(f"{out.get((sec, c), '—'):>15}" for c in cats))
    return {f"{k[0]} {k[1]}": v for k, v in out.items()}


def imprimer(anom: list[dict]):
    df = pd.DataFrame(lignes)
    print(f"\n{len(df)} comparaisons ; par statut :", df.statut.value_counts().reindex(ORDRE + ["non comparable"]).fillna(0).astype(int).to_dict())
    nc = df[~df.cale]
    print("hors chiffres calés :", nc.statut.value_counts().reindex(ORDRE + ["non comparable"]).fillna(0).astype(int).to_dict())
    prio = sorted((l for l in lignes if a_examiner(l)), key=lambda l: -abs(l["part_reference"] or 0))
    print(f"\n=== À examiner en priorité ({len(prio)} lignes : écart notable, non calé, ≥ 1 % de la référence, non expliqué par le champ)")
    for l in prio:
        print(ligne(l))
    for fam, g in df.groupby("famille", sort=False):
        print(f"\n=== {fam}")
        for l in (x for x in lignes if x["famille"] == fam):
            print(ligne(l))
    print("\n=== Contrôles unitaires (rien n'est retiré de la base)")
    for a in anom:
        c = a["contribution_md"]
        print(f"  {a['statut']:<13} {a['regle']} : {a['bilans']} bilans, {a['societes_ponderees']:,.0f} sociétés pondérées ; "
              f"contribution CA {c['chiffre_d_affaires']:,.1f} Md€, EBE {c['ebe']:,.1f} Md€, résultat net {c['resultat_net']:,.1f} Md€")


def propre(x):
    """JSON strict : NaN et infinis → null, types numpy → types Python."""
    if isinstance(x, dict):
        return {k: propre(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [propre(v) for v in x]
    if isinstance(x, (np.bool_, bool)):
        return bool(x)
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, (float, np.floating)):
        return float(x) if np.isfinite(x) else None
    return x


def main():
    b = charger_base()
    print(f"Base {AN} : {len(b):,} bilans, {b.w.sum():,.0f} sociétés pondérées")
    esane(b)
    dgfip(b)
    urssaf(b)
    anom = anomalies(b)
    imprimer(anom)
    cases = {"brute": synthese_cases(), "ecarts_attendus_excuses": synthese_cases(excuser=True)}
    with open(SORTIE, "w") as f:
        json.dump(propre({"annee": AN, "seuils": {n: s for s, n in SEUILS}, "comparaisons": lignes, "anomalies": anom, "fiabilite_cases": cases}),
                  f, ensure_ascii=False, indent=1)
    print(f"\nDétail (local, non versionné) : {SORTIE}")


if __name__ == "__main__":
    main()
