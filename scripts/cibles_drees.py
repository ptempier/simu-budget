"""Effectifs et dépenses des minima sociaux, de la prime d'activité, des aides au logement et des prestations familiales :
marges de calage et contrôles du précalcul.

Met à jour les blocs minimaSociaux et prestationsFamiliales de /out/cibles_drees.json (precalc/donnees/cibles_drees.json),
lu par precalc/main.py et scripts/verifier_population.py. Les autres blocs (non-recours, retraites) restent recopiés des
publications, avec leur citation.

Année : ANNEE (2025), la plus récente publiée pour tous ces dispositifs (audit du 19/12/2026,
docs/analyses/2026-12-19-annees-donnees.md), et la législation simulée par le précalcul.

Sources (inscrites au manifeste) :
- DREES, open data, jeu « Minima sociaux, RSA et prime d'activité »
  (https://data.drees.solidarites-sante.gouv.fr/explore/dataset/336_minima-sociaux-rsa-et-prime-d-activite/), champ France,
  tous régimes : RSA, AAH, prime d'activité.
  - effectifs au 31 décembre : « minima sociaux, données nationales par dispositif », tableau 2 (RSA, AAH) ; « RSA et
    prime d'activité, données nationales », tableau 1, bloc France (prime d'activité) ;
  - dépenses de l'année : « minima sociaux, données de dépenses par dispositif », tableau 1, en euros constants de
    l'année ANNEE, donc en euros courants pour ANNEE. L'AAH y comprend ses deux compléments.
- CNAF, open data, « Toutes prestations : répartition des allocataires selon la prestation, national » (s_ben_nat,
  https://data.caf.fr/explore/dataset/s_ben_nat/), données mensuelles, champ CAF seul (MSA exclue) : aides au
  logement (toutes, y compris foyers et accession), AF, CF, ASF, allocation de base de la PAJE, ARS. Effectif : foyers
  bénéficiaires en décembre (mois du versement pour l'ARS, versée une fois l'an) ; dépense : somme des douze mois.
"""
from __future__ import annotations
import io
import json
import sys
import urllib.parse

import openpyxl

sys.path.insert(0, "/scripts")
from sources_commun import lire_url

ANNEE = 2025
JEU = "https://data.drees.solidarites-sante.gouv.fr/explore/dataset/336_minima-sociaux-rsa-et-prime-d-activite/"
API = "https://data.drees.solidarites-sante.gouv.fr/api/explore/v2.1/catalog/datasets/336_minima-sociaux-rsa-et-prime-d-activite/attachments/"
URL_MINIMA = API + "minima_sociaux_donnees_nationales_par_dispositifxlsx"
URL_RSA_PPA = API + "rsa_et_prime_dactivite_donnees_nationalesxlsx"
URL_DEPENSES = API + "minima_sociaux_donnees_de_depenses_par_dispositifxlsx"
JEU_CNAF = "https://data.caf.fr/explore/dataset/s_ben_nat/"
# Prestations CNAF : clé du JSON -> (suffixe des champs indfoy_/indmtt_, mois de l'effectif ; None : mois du maximum,
# pour l'ARS versée une fois l'an, inscrite en décembre dans s_ben_nat)
CNAF = {"aide_logement": ("ndural", 12), "af": ("af", 12), "cf": ("cf", 12), "asf": ("asf", 12),
        "paje_base": ("ab", 12), "ars": ("ars", None)}
# Total « entretien des enfants » et « petite enfance » de la CNAF : contrôle hors calage des prestations familiales.
CNAF_TOTAL_PF = ("ndurej", "ndurpaje")
SORTIE = "/out/cibles_drees.json"


def feuille(cle, url, nom):
    wb = openpyxl.load_workbook(io.BytesIO(lire_url(cle, url)), read_only=True, data_only=True)
    return [list(r) for r in wb[nom].iter_rows(values_only=True)]


def colonnes_annees(r):
    return {x: j for j, x in enumerate(r) if isinstance(x, int) and 1990 <= x <= 2100}


def bloc_france(lignes, titre):
    """Lignes du bloc « France » (pas « France métropolitaine ») dont le titre contient `titre` : {libellé: {année: valeur}}."""
    texte = lambda r: " ".join(str(x) for x in r if x is not None)
    # Le titre général de la feuille (« Tableau n … ») ne sert que s'il n'y a pas de bloc France à part.
    candidats = [i for i, r in enumerate(lignes) if titre in texte(r) and "France" in texte(r) and "métropolitaine" not in texte(r)]
    blocs = [i for i in candidats if not texte(lignes[i]).startswith("Tableau")]
    debut = (blocs or candidats)[0]
    return lignes_annees(lignes, debut + 1, arret=titre)


def bloc_champ(lignes, titre, champ):
    """Bloc dont le titre contient `titre` et dont la ligne « Champ » qui le suit vaut exactement `champ`."""
    texte = lambda r: " ".join(str(x) for x in r if x is not None).strip()
    for i, r in enumerate(lignes):
        if titre in texte(r) and not texte(r).startswith("Tableau"):
            ligne_champ = next((texte(x) for x in lignes[i + 1:] if texte(x).startswith("Champ")), "")
            if ligne_champ.rstrip(" .") == f"Champ : {champ}":
                return lignes_annees(lignes, i + 1, arret=titre)
    raise SystemExit(f"bloc « {titre} », champ « {champ} » introuvable : mise en page changée ?")


def lignes_annees(lignes, debut, arret=None):
    """À partir de la ligne `debut` : première ligne d'années, puis les lignes de données jusqu'aux notes."""
    entete = next(r for r in lignes[debut:] if len(colonnes_annees(r)) >= 3)
    cols = colonnes_annees(entete)
    out = {}
    for r in lignes[lignes.index(entete) + 1:]:
        lib = next((str(x).strip() for x in r if x is not None), "")
        if not lib or lib[0].isdigit() or lib.startswith(("Note", "(", "Lecture", "Champ", "Source", "nd ", "ns ")) or (arret and arret in lib):
            break
        out[lib] = {a: r[j] for a, j in cols.items()}
    return out


def valeur(bloc, debut_libelle, annee=ANNEE):
    lib = debut_libelle if debut_libelle in bloc else next(k for k in bloc if k.startswith(debut_libelle))
    v = bloc[lib][annee]
    if not isinstance(v, (int, float)):
        raise SystemExit(f"{lib} : pas de valeur numérique pour {annee} ({v!r}) : mise en page changée ?")
    return float(v), lib


def cnaf_mensuel():
    champs = ["dtreffre"] + [f"ind{t}_{s}" for s, _ in CNAF.values() for t in ("foy", "mtt")] + [f"indmtt_{s}" for s in CNAF_TOTAL_PF]
    q = urllib.parse.urlencode({"select": ",".join(champs), "where": f'dtreffre>="{ANNEE}-01-01" and dtreffre<"{ANNEE + 1}-01-01"'})
    url = f"https://data.caf.fr/api/explore/v2.1/catalog/datasets/s_ben_nat/exports/json?{q}"
    lignes = json.loads(lire_url(f"cnaf/s_ben_nat-{ANNEE}.json", url))
    mois = {int(r["dtreffre"][5:7]): r for r in lignes}
    if sorted(mois) != list(range(1, 13)):
        raise SystemExit(f"CNAF s_ben_nat : mois {sorted(mois)} pour {ANNEE}, il en faut douze")
    return mois, url


def main():
    minima = bloc_france(feuille("drees/minima-sociaux-donnees-nationales.xlsx", URL_MINIMA, "Tableau 2"), "Nombre d'allocataires")
    t1 = feuille("drees/rsa-prime-activite-donnees-nationales.xlsx", URL_RSA_PPA, "Tableau 1")
    rsa_ppa = bloc_france(t1, "Nombre d'allocataires")
    # Allocataires de la prime d'activité en métropole à la date de l'étude du non-recours (ER 1379 : fin 2021) :
    # rapportés aux recourants de l'enquête, ils donnent le facteur qui passe des taux de l'enquête aux allocataires.
    nr = json.load(open(SORTIE, encoding="utf-8"))["nonRecours"]["valeurs"]["ppa"]["parConfiguration"]
    ppa_metro, _ = valeur(bloc_champ(t1, "Nombre d'allocataires", "France métropolitaine"), "Prime d'activité", nr["annee"])
    lignes_dep = feuille("drees/minima-sociaux-donnees-depenses.xlsx", URL_DEPENSES, "Tableau 1")
    unite = " ".join(str(x) for r in lignes_dep[:4] for x in r if x is not None)
    if f"euros constants {ANNEE}" not in unite:
        raise SystemExit(f"dépenses DREES : unité « {unite[:120]} », attendu des euros constants {ANNEE}")
    depenses = lignes_annees(lignes_dep, 0)
    drees = {
        "rsa": (valeur(minima, "Revenu de solidarité active"), valeur(depenses, "RSA")),
        "aah": (valeur(minima, "Allocation aux adultes handicapés"), valeur(depenses, "AAH")),
        "ppa": (valeur(rsa_ppa, "Prime d'activité"), valeur(depenses, "Prime d'activité")),
    }
    mois, url_cnaf = cnaf_mensuel()
    cnaf = {}
    for cle, (s, m) in CNAF.items():
        eff = mois[m][f"indfoy_{s}"] if m else max(r[f"indfoy_{s}"] for r in mois.values())
        dep = sum(r[f"indmtt_{s}"] for r in mois.values())
        if not eff or not dep:
            raise SystemExit(f"CNAF {cle} ({s}) : effectif {eff}, dépense {dep} : champ vide ?")
        cnaf[cle] = (eff, dep / 1e6)
    total_pf = sum(r[f"indmtt_{s}"] for r in mois.values() for s in CNAF_TOTAL_PF) / 1e6

    d = json.load(open(SORTIE, encoding="utf-8"))
    ms, pf = d["minimaSociaux"], d["prestationsFamiliales"]
    avant = {k: dict(v) for b in (ms, pf) for k, v in b["valeurs"].items()}
    ms["valeurs"] = {}
    for v, ((eff, lib_e), (dep, lib_d)) in drees.items():
        ms["valeurs"][v] = {"effectif": round(eff / 1000, 1), "depense": round(dep), "source": "DREES"}
    # Aides au logement : le modèle n'a que des locataires en logement ordinaire ; foyers et accession retirés (parts DREES
    # 2023, bloc champAidesLogement, recopié de la fiche 34).
    ch = d["champAidesLogement"]
    e = ch["effectifs"]
    part_eff = e["locataires"] / (e["locataires"] + e["residentsEnFoyer"] + e["accedants"])
    ms["valeurs"]["aide_logement"] = {"effectif": round(cnaf["aide_logement"][0] * part_eff / 1000, 1),
                                      "depense": round(cnaf["aide_logement"][1] * ch["depenses"]["partLocataires"]),
                                      "source": "CNAF, locataires (parts DREES 2023)",
                                      "toutesAides": {"effectif": round(cnaf["aide_logement"][0] / 1000, 1),
                                                      "depense": round(cnaf["aide_logement"][1])}}
    ms["valeurs"]["prestations_familiales_total"] = {"depense": round(total_pf), "source": "CNAF"}
    d["nonRecours"]["valeurs"]["ppa"]["parConfiguration"]["allocatairesMetropole"] = {
        "valeur": round(ppa_metro / 1000, 1), "unite": "milliers, au 31 décembre",
        "source": f"DREES, open data, RSA et prime d'activité, données nationales, tableau 1, champ France métropolitaine, "
                  f"fin {nr['annee']} ; téléchargé par scripts/cibles_drees.py", "url": JEU}
    print(f"prime d'activité, métropole fin {nr['annee']} : {ppa_metro:,.0f} allocataires")
    pf["valeurs"] = {k: {"effectif": round(e / 1000, 1), "depense": round(m)} for k, (e, m) in cnaf.items() if k != "aide_logement"}

    ms["annee"] = pf["annee"] = ANNEE
    ms["unites"] = (f"effectif : allocataires (ou foyers) au 31 décembre {ANNEE}, en milliers ; depense : dépenses {ANNEE}, "
                    "en M€ courants")
    ms["source"] = (f"RSA, AAH, prime d'activité : DREES, open data « Minima sociaux, RSA et prime d'activité », France, "
                    f"allocataires au 31 décembre {ANNEE} (données nationales par dispositif, tableau 2 ; RSA et prime "
                    f"d'activité, tableau 1) et dépenses {ANNEE} (données de dépenses par dispositif, tableau 1 ; AAH "
                    f"compléments compris). Aides au logement : CNAF, open data s_ben_nat, champ CAF (MSA exclue), foyers "
                    f"bénéficiaires en décembre {ANNEE} et somme des montants mensuels {ANNEE}, ramenés aux locataires "
                    f"(hors foyers et accession) par les parts DREES 2023 (bloc champAidesLogement). Total des prestations familiales : CNAF, prestations d'entretien et de petite enfance, "
                    f"champ CAF. Téléchargé par scripts/cibles_drees.py")
    ms["url"] = JEU
    ms["urlCnaf"] = JEU_CNAF
    ms["fichiers"] = [URL_MINIMA, URL_RSA_PPA, URL_DEPENSES, url_cnaf]
    ms.pop("sourceEffectifs", None)
    ms.pop("verifie", None)
    pf["source"] = (f"CNAF, open data « Toutes prestations : répartition des allocataires selon la prestation, national » "
                    f"(s_ben_nat), champ CAF (MSA exclue) : foyers bénéficiaires en décembre {ANNEE} (ARS : mois du versement) et "
                    f"somme des montants mensuels {ANNEE} ; téléchargé par scripts/cibles_drees.py")
    pf["url"] = JEU_CNAF
    pf["unites"] = f"effectif : foyers bénéficiaires {ANNEE}, en milliers ; depense : dépenses {ANNEE}, en M€ courants"
    pf.pop("verifie", None)
    d["note"] = ("Chiffres utilisés par le précalcul (precalc/main.py, population.py, cas_types.py) et le vérificateur. Les "
                 "blocs minimaSociaux et prestationsFamiliales sont téléchargés (open data DREES et CNAF) par "
                 "scripts/cibles_drees.py (service cibles-drees). Les blocs nonRecours et retraites sont recopiés des "
                 "publications, avec leur citation : pour une nouvelle édition, relire chaque tableau cité.")

    for b in (ms, pf):
        for k, v in b["valeurs"].items():
            a = avant.get(k, {})
            print(f"{k:30s} effectif {a.get('effectif')} -> {v.get('effectif')} milliers ; dépense {a.get('depense')} -> {v['depense']} M€")
    with open(SORTIE, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
        f.write("\n")


if __name__ == "__main__":
    main()
