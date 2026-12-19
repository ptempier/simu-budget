"""Classement commun des vérifications face aux données publiées (entreprises, population, dépenses publiques).

Rien n'est masqué ni corrigé : chaque comparaison est imprimée et classée selon l'écart relatif entre le modèle et la
référence :
  - concordant : |écart| ≤ 1 %
  - similaire  : 1 % < |écart| ≤ 10 %
  - possible   : 10 % < |écart| ≤ 25 %
  - improbable : 25 % < |écart| ≤ 60 %
  - erreur     : |écart| > 60 %, ou signes opposés
  - non comparable : référence ou valeur du modèle manquante, ou référence nulle.

Indications qui accompagnent chaque ligne sans changer son classement :
  - origine : « calé » (le modèle a été ajusté sur ce chiffre), « imputé » (le modèle tire ses valeurs de cette
    source), « recopié » (le chiffre du modèle est celui de la source), « ajusté » (paramètres estimés sur cette
    source). Dans ces cas, la concordance ne prouve rien ; elle vérifie seulement que la chaîne de calcul est intacte ;
  - « écart attendu » : écart connu dû au champ, à l'année ou à la définition, dont on connaît le sens ; la ligne dit
    si l'écart observé va dans ce sens ;
  - « réserve » : différence de définition connue, sans sens prévisible.
La liste « à examiner en priorité » reprend, sans rien retirer du reste, les écarts classés erreur ou improbable,
sans origine (contrôles indépendants), pesant au moins 1 % de leur référence (ou de poids inconnu) et non expliqués par
un écart attendu allant dans le bon sens.
"""
from __future__ import annotations
import json, os, re
from datetime import date
from collections import Counter
import numpy as np

SEUILS = [(0.01, "concordant"), (0.10, "similaire"), (0.25, "possible"), (0.60, "improbable")]
ORDRE = ["erreur", "improbable", "possible", "similaire", "concordant"]
TOUS = ORDRE + ["non comparable"]

lignes: list[dict] = []


def classer(base, ref) -> tuple[float | None, str]:
    if ref is None or base is None or not np.isfinite(ref) or not np.isfinite(base) or ref == 0:
        return None, "non comparable"
    e = base / ref - 1
    if base * ref < 0:
        return e, "erreur"
    for s, nom in SEUILS:
        if abs(e) <= s:
            return e, nom
    return e, "erreur"


def comparer(famille: str, indicateur: str, case: str, base, ref, unite: str, *, part: float | None = None,
             origine: str | None = None, cale: bool = False, attendu: str | None = None, sens: int = 0,
             source: str | None = None) -> dict:
    """sens : +1 si le modèle doit dépasser la référence, −1 s'il doit être en dessous, 0 si le sens est inconnu
    (attendu devient alors une réserve). source : titre court de la référence (le JSON garde le détail)."""
    base = None if base is None else float(base)
    ref = None if ref is None else float(ref)
    e, statut = classer(base, ref)
    l = {"famille": famille, "indicateur": indicateur, "case": case, "base": base, "reference": ref, "unite": unite,
         "ecart": e, "statut": statut, "part_reference": part, "origine": origine or ("calé" if cale else None),
         "attendu": attendu if sens else None, "reserve": None if sens else attendu, "sens_attendu": None,
         "source": source}
    if attendu and sens and e is not None and abs(e) > 0.01:
        l["sens_attendu"] = bool(np.sign(e) == sens)
    lignes.append(l)
    return l


def pct(x) -> str:
    return "     —" if x is None or not np.isfinite(x) else f"{100 * x:+6.1f} %" if abs(x) < 10 else f"{100 * x:+6.0f} %"


def nombre(x) -> str:
    if x is None or not np.isfinite(x):
        return "—"
    return f"{x:,.0f}" if abs(x) >= 1000 else f"{x:,.2f}" if abs(x) < 100 else f"{x:,.1f}"


def marques(l) -> str:
    m = []
    if l["origine"]:
        m.append(l["origine"])
    if l["attendu"]:
        s = l["sens_attendu"]
        m.append("écart attendu" + ("" if s is None else (", dans le sens attendu" if s else ", CONTRAIRE au sens attendu")))
    if l["reserve"]:
        m.append("réserve")
    return f"  ({'; '.join(m)})" if m else ""


def ligne(l) -> str:
    part = "" if l["part_reference"] is None else f" [{100 * l['part_reference']:4.1f} % de la réf.]"
    return (f"  {l['statut']:<14} {l['indicateur'][:34]:<34} {l['case'][:26]:<26} {nombre(l['base']):>12} / "
            f"{nombre(l['reference']):>12} {l['unite'][:11]:<11} {pct(l['ecart'])}{part}{marques(l)}")


def a_examiner(l) -> bool:
    return (l["statut"] in ("erreur", "improbable") and not l["origine"]
            and (l["part_reference"] is None or abs(l["part_reference"]) >= 0.01) and l["sens_attendu"] is not True)


def compter(ls) -> dict:
    c = Counter(l["statut"] for l in ls)
    return {s: c.get(s, 0) for s in TOUS}


def imprimer_comparaisons():
    print(f"\n{len(lignes)} comparaisons ; par statut :", compter(lignes))
    ind = [l for l in lignes if not l["origine"]]
    print(f"contrôles indépendants ({len(ind)}, sans chiffre calé, imputé, recopié ni ajusté) :", compter(ind))
    prio = sorted((l for l in lignes if a_examiner(l)), key=lambda l: -abs(l["part_reference"] if l["part_reference"] is not None else 1))
    print(f"\n=== À examiner en priorité ({len(prio)} lignes : erreur ou improbable, contrôle indépendant, ≥ 1 % de la "
          "référence, non expliqué par un écart attendu)")
    for l in prio:
        print(f"  {l['famille'][:20]:<20}" + ligne(l))
    familles = list(dict.fromkeys(l["famille"] for l in lignes))
    for fam in familles:
        print(f"\n=== {fam}")
        for l in lignes:
            if l["famille"] == fam:
                print(ligne(l))


def propre(x):
    """JSON strict : NaN et infinis → null, types numpy → types Python."""
    if isinstance(x, dict):
        return {k: propre(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [propre(v) for v in x]
    if isinstance(x, (np.bool_, bool)):
        return bool(x)
    if isinstance(x, np.integer):
        return int(x)
    if isinstance(x, (float, np.floating)):
        return float(x) if np.isfinite(x) else None
    return x


def ecrire(chemin: str, *, publique: dict | None = None, **extra):
    """Rapport local complet (chemin) ; avec publique, aussi la version publiée par le site (onglet « Vérifications »).

    publique : {"chemin": …, "donnees": date ou description des données vérifiées, "source": mention des sources,
    + champs agrégés à publier}. La version publique ne reprend que les seuils, les résumés et les comparaisons
    (champs connus d'une ligne), jamais les extra du rapport local ; elle échoue si une clé ou une valeur ressemble à
    un SIREN."""
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    commun = {"seuils": {n: s for s, n in SEUILS}, "resume": compter(lignes),
              "resume_independants": compter([l for l in lignes if not l["origine"]])}
    with open(chemin, "w") as f:
        json.dump(propre({**commun, **extra, "comparaisons": lignes}), f, ensure_ascii=False, indent=1)
    print(f"\nDétail : {chemin}")
    if publique:
        p = dict(publique)
        cible = p.pop("chemin")
        doc = propre({"genere": date.today().isoformat(), **p, **commun,
                      "comparaisons": [{k: l[k] for k in CHAMPS_PUBLICS} for l in lignes]})
        verifier_sans_siren(doc)
        os.makedirs(os.path.dirname(cible), exist_ok=True)
        with open(cible, "w") as f:
            json.dump(doc, f, ensure_ascii=False, indent=1)
        print(f"Version publique : {cible}")


CHAMPS_PUBLICS = ("famille", "indicateur", "case", "base", "reference", "unite", "ecart", "statut", "part_reference",
                  "origine", "attendu", "reserve", "sens_attendu", "source")
SIREN = re.compile(r"(?<!\d)\d{9}(?!\d)")


def verifier_sans_siren(x, ou: str = "") -> None:
    """Lève une erreur si une clé, un texte ou un entier ressemble à un SIREN (9 chiffres) : rien d'individuel ne doit
    être publié. Les nombres décimaux (agrégats) ne sont pas concernés."""
    if isinstance(x, dict):
        for k, v in x.items():
            if SIREN.search(str(k)):
                raise ValueError(f"clé qui ressemble à un SIREN dans la version publique : {ou}/{k}")
            verifier_sans_siren(v, f"{ou}/{k}")
    elif isinstance(x, list):
        for i, v in enumerate(x):
            verifier_sans_siren(v, f"{ou}[{i}]")
    elif isinstance(x, str) and SIREN.search(x) or isinstance(x, int) and not isinstance(x, bool) and SIREN.fullmatch(str(abs(x))):
        raise ValueError(f"valeur qui ressemble à un SIREN dans la version publique : {ou} = {x!r}")
