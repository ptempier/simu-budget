"""Opérateurs de l'État, un par un (ou par catégorie quand le PLF les regroupe) : budget 2026, emplois, classement
en comptabilité nationale, et recoupement avec la dépense des organismes divers d'administration centrale (ODAC).

Sources (data.economie.gouv.fr, PLF 2027, publiées en novembre 2026), inscrites au manifeste :
  - « Opérateurs - Budgets initiaux - Compte Résultat » : charges 2026 par opérateur ou catégorie (personnel,
    fonctionnement, intervention, amortissements), subventions de l'État, programme chef de file ;
  - « Liste d'opérateurs par programme et ministère » : les 426 opérateurs avec leur SIREN et leur catégorie ;
  - « Opérateurs - Liste OP-ODAC 27 » : appartenance de chaque opérateur à la liste Insee des ODAC (2024) ;
  - « Opérateurs - Emplois des opérateurs » : emplois (ETPT) sous et hors plafond, LFI 2026.
  - Insee, « Liste des organismes divers d'administration centrale (ODAC) » relative à 2024 (PDF, mai 2026) : les
    ~700 ODAC rangés par fonction, ce qui permet de comparer opérateurs et ODAC fonction par fonction et de nommer
    les ODAC qui ne sont pas opérateurs (SNCF Réseau, audiovisuel public, OPCO…).
  - Facultatif : comptes annuels INPI (RNE, déjà extraits par inpi_comptes.py) pour chiffrer en ordre de grandeur
    les plus gros ODAC non opérateurs qui sont des sociétés (charges d'exploitation ≈ chiffre d'affaires − résultat
    d'exploitation, comptes sociaux).
Recoupement : src/data/depenses/apu-cofog.json (depenses_publiques.py), ODAC 2025 (Insee, tableau 3.304).
Les années diffèrent (budget initial 2026 contre comptes 2025) et les périmètres aussi (les ODAC comptent aussi des
organismes qui ne sont pas opérateurs ; des opérateurs sont classés ailleurs, comme France Travail).

Sortie : src/data/depenses/operateurs-2026.json (étude, pas encore utilisée par le moteur).
Usage : docker compose --profile tools run --rm operateurs-etat
"""
from __future__ import annotations
import collections
import difflib
import io
import json
import os
import re
import sys
import unicodedata

import pandas as pd
from pypdf import PdfReader

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import lire_url  # noqa: E402

API = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/{}/exports/json"
JEUX = {"cr": "plf-2027-operateurs-budgets-initiaux-compte-resultat",
        "liste": "plf-2027-liste-d-operateurs-par-programme-et-ministere",
        "odac": "liste-op-odac-27",
        "emplois": "plf-2027-operateurs-emplois-des-operateurs"}
NOM = "operateur_ou_categorie_d_operateurs_en_nomenclature_2027"
LISTE_ODAC = "https://www.insee.fr/fr/statistiques/fichier/8988934/Liste_ODAC_SD2024.pdf"
FONCTIONS = {1: "Services généraux", 2: "Défense", 3: "Ordre et sécurité", 4: "Affaires économiques",
             5: "Environnement", 6: "Logement", 7: "Santé", 8: "Loisirs, culture, médias", 9: "Enseignement",
             10: "Protection sociale"}
# Catégories du PLF dont aucun membre ne se retrouve par son nom dans la liste Insee (noms trop différents) :
# fonction attribuée à la main d'après la liste (universités et écoles en enseignement, ARS en santé…).
FONCTION_MANUELLE = [(r"Univers|ingénieur|enseignement supérieur|Mines|Communautés|agricole et vétérinaire|œuvres univ"
                      r"|FEI|architecture|Ecoles d'art", 9),
                     (r"ONF|FranceAgriMer|IFPEN|propriété forestière", 4), (r"ARS|INCa|OFDT", 7), (r"EPIDE", 10),
                     (r"ASC|monuments|Universcience|Manufactures|arts décoratifs|CAPA|Musée|Badinter", 8),
                     (r"Parcs", 5), (r"SHOM", 2)]
# Fonction imposée : l'ONF est marqué ODAC dans OP-ODAC 27 mais absent de la liste Insee 2024, et son nom se
# rapproche à tort du « Parc national de forêts » ; sylviculture = affaires économiques (CFAP 04.2).
FONCTION_FORCEE = {"ONF - Office national des forêts": 4}
# ODAC non opérateurs déposant des comptes au RNE (SIREN relevés sur recherche-entreprises.api.gouv.fr, 15/12/2026).
SIREN_ODAC = {"SNCFR": ("SNCF Réseau", "412280737"), "FRANCETELE": ("France Télévisions", "432766947"),
              "RADIOFR": ("Radio France", "326094471"), "FRMEDIA_MONDE": ("France Médias Monde", "501524029"),
              "ARTE": ("ARTE France", "334689122"), "BPI_INVEST": ("Bpifrance Investissement", "433975224")}
INPI = "/inpi/comptes_saisis.parquet"


def lire(cle):
    return pd.DataFrame(json.loads(lire_url(f"data.economie.gouv.fr/{JEUX[cle]}", API.format(JEUX[cle]), timeout=120)))


def norm(s):
    s = str(s).replace("’", " ").replace("'", " ").replace("Œ", "OE").replace("œ", "oe")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z0-9]+", " ", s).strip()


def liste_insee():
    """Entités de la liste Insee : (fonction, code, nom). Une ligne commence par le code en capitales ; les lignes
    suivantes sans code prolongent le nom."""
    texte = "\n".join(p.extract_text() for p in PdfReader(io.BytesIO(lire_url("insee/liste-odac-sd2024.pdf", LISTE_ODAC, timeout=120))).pages)
    ent, f = [], None
    for l in texte.splitlines():
        l = l.strip()
        m = re.match(r"Fonction (\d+)", l)
        if m:
            f = int(m.group(1))
            continue
        if f is None or not l:
            continue
        m = re.match(r"^([A-Z0-9_]{2,}) (.+)$", l)
        if m and (not m.group(1).startswith("D") or m.group(2)[:1].isupper()):
            ent.append([f, m.group(1), m.group(2).strip()])
        elif ent:
            ent[-1][2] += " " + l
    return ent


def rapprocher(nom, cles):
    """Nom normalisé → clé la plus proche (exacte, approchée, ou l'une contenant l'autre), sinon None."""
    if nom in cles:
        return nom
    m = difflib.get_close_matches(nom, cles, n=1, cutoff=0.8)
    if m:
        return m[0]
    return next((c for c in cles if len(nom) > 12 and len(c) > 12 and (nom in c or c in nom)), None)


def comptes_inpi():
    """Ordre de grandeur des charges des ODAC sociétés, dernier exercice déposé (comptes sociaux de préférence)."""
    if not os.path.exists(INPI):
        print("  (comptes INPI absents : ODAC non opérateurs non chiffrés)")
        return {}
    d = pd.read_parquet(INPI, columns=["siren", "type_bilan", "date_cloture", "ca", "rex"],
                        filters=[("siren", "in", [s for _, s in SIREN_ODAC.values()])])
    d = d[d.ca.notna() & d.rex.notna()]
    d = d.assign(ordre=(d.type_bilan == "C").astype(int)).sort_values(["date_cloture", "ordre"])
    out = {}
    for code, (nom, siren) in SIREN_ODAC.items():
        x = d[d.siren == siren]
        if len(x):
            r = x.iloc[-1]
            out[code] = {"nom": nom, "siren": siren, "exercice": str(r.date_cloture)[:10], "comptes": r.type_bilan,
                         "charges_exploitation_approx": round((float(r.ca) - float(r.rex)) / 1e9, 2)}
    return out


def main():
    cr, liste, odac, emplois = (lire(k) for k in JEUX)
    insee_ent = liste_insee()
    print(f"Liste Insee des ODAC 2024 : {len(insee_ent)} entités")
    col = [c for c in odac.columns if c.startswith("odac_liste_insee")][0]
    odac["k"] = odac.nom_de_l_organisme.map(norm)
    oui = set(odac.k[odac[col] == "oui"])
    connus = set(odac.k)
    liste["k"] = liste.libelle_operateur.map(norm)
    # Noms écrits autrement dans les deux listes (« Université de Rennes » / « UNIVERSITÉ RENNES ») : rapprochement
    # approché, seulement pour les opérateurs sans correspondance exacte.
    def statut(k):
        if k in connus:
            return k
        m = difflib.get_close_matches(k, list(connus), n=1, cutoff=0.85)
        return m[0] if m else None
    liste["k_odac"] = liste.k.map(statut)
    liste["odac"] = liste.k_odac.isin(oui)
    appr = (liste.k_odac.notna() & (liste.k_odac != liste.k)).sum()
    print(f"Opérateurs : {len(liste)} ; trouvés dans la liste OP-ODAC : {liste.k_odac.notna().sum()} (dont {appr} par nom approché) ; "
          f"classés ODAC par l'Insee : {liste.odac.sum()}")

    e = emplois[emplois.nature_de_ligne == "Catégorie d'operateur"].groupby("categorie_d_operateur")[
        ["emplois_remuneres_par_l_operateur_sous_plafond_lfi_2026", "emplois_remuneres_par_l_operateur_hors_plafond_lfi_2026"]].sum()

    lignes = []
    for _, r in cr.iterrows():
        membres = liste[liste.nom_categorie == r[NOM]]
        part = float(membres.odac.mean()) if len(membres) else 0.0
        etp = e.loc[r[NOM]] if r[NOM] in e.index else None
        lignes.append({
            "nom": r[NOM], "nombre": int(r.nombre_d_operateurs),
            "siren": str(int(r.siren_si_un_seul_operateur)) if pd.notna(r.siren_si_un_seul_operateur) else None,
            "statut": r.statut_si_un_seul_operateur if pd.notna(r.statut_si_un_seul_operateur) else None,
            "mission": r.mission_du_programme_chef_de_file_en_nomenclature_2027,
            "programme": r.programme_chef_de_file_en_nomenclature_2027,
            "ministere": r.ministere_du_programme_chef_de_file_en_nomenclature_2027,
            "part_odac": round(part, 3),
            "charges": {"personnel": r.cr_personnel_bi_2026, "fonctionnement": r.cr_fonctionnement_autre_que_les_charges_de_personnel_bi_2026,
                        "intervention": r.cr_intervention_bi_2026, "amortissements": r.cr_dotations_aux_amortissements_depreciations_et_provisions_bi_2026,
                        "total": r.cr_total_des_charges_bi_2026},
            "subvention_etat": r.cr_subvention_de_l_etat_bi_2026, "fiscalite_affectee": r.cr_fiscalite_affectee_bi_2026,
            "etpt_2026": {"sous_plafond": float(etp.iloc[0]), "hors_plafond": float(etp.iloc[1])} if etp is not None else None,
        })
    for l in lignes:
        l["charges"] = {k: round(float(v or 0) / 1e9, 4) for k, v in l["charges"].items()}
        l["subvention_etat"] = round(float(l["subvention_etat"] or 0) / 1e9, 4)
        l["fiscalite_affectee"] = round(float(l["fiscalite_affectee"] or 0) / 1e9, 4)
    lignes.sort(key=lambda l: -l["charges"]["total"])

    # Fonction de chaque ligne : celle de ses membres retrouvés dans la liste Insee (la plus fréquente).
    cles_insee = [norm(n) for _, _, n in insee_ent]
    fonction_de = {norm(n): f for f, _, n in insee_ent}
    membres_de = liste.groupby("nom_categorie").libelle_operateur.apply(list).to_dict()
    for l in lignes:
        if l["nom"] in FONCTION_FORCEE:
            l["fonction"], l["fonction_source"] = FONCTION_FORCEE[l["nom"]], "attribuée à la main"
            continue
        noms = membres_de.get(l["nom"], []) + [l["nom"]]
        fs = [fonction_de[k] for k in (rapprocher(norm(n), cles_insee) for n in noms) if k]
        if fs:
            l["fonction"], l["fonction_source"] = collections.Counter(fs).most_common(1)[0][0], "liste Insee"
        else:
            f = next((f for motif, f in FONCTION_MANUELLE if re.search(motif, l["nom"])), None)
            l["fonction"], l["fonction_source"] = f, ("attribuée à la main" if f else None)
    sans = [l["nom"] for l in lignes if l["part_odac"] and not l["fonction"]]
    if sans:
        print("  ODAC sans fonction :", sans)

    # ODAC de la liste Insee qui ne sont pas opérateurs (ni dans le PLF, ni dans la liste OP-ODAC).
    noms_op = list(set(liste.k) | set(odac.k))
    hors = collections.defaultdict(list)
    for f, code, n in insee_ent:
        if not rapprocher(norm(n), noms_op):
            hors[(f, code)].append(n)
    inpi = comptes_inpi()
    odac_hors_operateurs = [{"fonction": f, "code": code, "nombre": len(ns), "noms": ns[:3],
                             "inpi": inpi.get(code)} for (f, code), ns in sorted(hors.items())]
    print(f"ODAC hors opérateurs : {sum(len(v) for v in hors.values())} entités en {len(hors)} groupes")
    for c, v in inpi.items():
        print(f"  {v['nom']:28s} charges d'exploitation ≈ {v['charges_exploitation_approx']:.2f} Md€ ({v['exercice']}, comptes {v['comptes']}, INPI)")

    def somme(cle, poids=None):
        return sum(l["charges"][cle] * (poids(l) if poids else 1) for l in lignes)
    od = lambda l: l["part_odac"]   # noqa: E731
    tot = {k: round(somme(k), 2) for k in ["personnel", "fonctionnement", "intervention", "amortissements", "total"]}
    tot_odac = {k: round(somme(k, od), 2) for k in ["personnel", "fonctionnement", "intervention", "amortissements", "total"]}
    etp = sum((l["etpt_2026"] or {}).get("sous_plafond", 0) + (l["etpt_2026"] or {}).get("hors_plafond", 0) for l in lignes)
    print(f"Charges 2026 (budgets initiaux) : {tot['total']:.1f} Md€ dont personnel {tot['personnel']:.1f}, fonctionnement "
          f"{tot['fonctionnement']:.1f}, intervention {tot['intervention']:.1f}, amortissements {tot['amortissements']:.1f} ; "
          f"{etp:,.0f} ETPT")
    print(f"  part classée ODAC : {tot_odac['total']:.1f} Md€ (personnel {tot_odac['personnel']:.1f})")

    recoupement = None
    p = "/out/depenses/apu-cofog.json"
    if os.path.exists(p):
        a = json.load(open(p))["arbre"]["2025"]["S13112"]["TOTAL"]
        n = a["natures"]
        insee = {"non_consolide": a["non_consolide"], "consolide": a["consolide"], "remunerations_D1": n.get("D1", 0),
                 "consommations_P2": n.get("P2", 0), "transferts_et_prestations": round(sum(n.get(k, 0) for k in ["D3", "D62", "D632", "D7", "D9"]), 2),
                 "investissement_P5L": n.get("P5L", 0)}
        recoupement = {"insee_odac_2025": insee, "operateurs_odac_2026": tot_odac,
                       "ecarts": {"personnel": round(tot_odac["personnel"] - insee["remunerations_D1"], 2),
                                  "hors_amortissements_contre_hors_investissement": round(
                                      tot_odac["total"] - tot_odac["amortissements"] - (insee["non_consolide"] - insee["investissement_P5L"]), 2)}}
        print(f"Recoupement avec l'Insee (ODAC 2025, tableau 3.304) : dépense {insee['non_consolide']:.1f} Md€ "
              f"(consolidée {insee['consolide']:.1f}), rémunérations {insee['remunerations_D1']:.1f}, investissement {insee['investissement_P5L']:.1f}")
        print(f"  opérateurs classés ODAC, 2026 : charges hors amortissements {tot_odac['total'] - tot_odac['amortissements']:.1f} "
              f"contre {insee['non_consolide'] - insee['investissement_P5L']:.1f} hors investissement ; personnel {tot_odac['personnel']:.1f} "
              f"contre {insee['remunerations_D1']:.1f}")
        fonctions = []
        arbre = json.load(open(p))["arbre"]["2025"]["S13112"]
        print("Par fonction (Md€) : Insee ODAC 2025 hors investissement / opérateurs ODAC 2026 hors amortissements")
        for f, lib in FONCTIONS.items():
            g = arbre[f"GF{f:02d}"]
            ins = round(g["non_consolide"] - g["natures"].get("P5L", 0), 2)
            op = round(sum((l["charges"]["total"] - l["charges"]["amortissements"]) * l["part_odac"]
                           for l in lignes if l["fonction"] == f), 2)
            fonctions.append({"fonction": f, "libelle": lib, "insee_hors_investissement": ins, "operateurs_hors_amortissements": op,
                              "ecart": round(ins - op, 2)})
            print(f"  {f:2d} {lib:26s} {ins:6.1f} {op:6.1f}  écart {ins - op:5.1f}")
        recoupement["par_fonction"] = fonctions
        recoupement["note_par_fonction"] = (
            "L'Insee classe la recherche des universités en services généraux (recherche fondamentale) : comparer les "
            "fonctions 1 et 9 ensemble. Les opérateurs ne sont pas consolidés entre eux (France Compétences vers OPCO, "
            "AFITF vers SNCF Réseau, ANR vers universités), l'Insee l'est : l'écart réel est un peu plus grand.")
    print("Plus gros opérateurs (charges 2026, Md€ ; part ODAC) :")
    for l in lignes[:15]:
        print(f"  {l['nom'][:70]:70s} {l['charges']['total']:6.2f}  personnel {l['charges']['personnel']:5.2f}  ODAC {l['part_odac']:.0%}  ({l['nombre']})")

    sortie = {
        "description": "Opérateurs de l'État (budgets initiaux 2026, PLF 2027), un par ligne ou par catégorie quand le PLF "
                       "les regroupe, en Md€. « part_odac » : part des opérateurs de la ligne que l'Insee classe en ODAC "
                       "(liste 2024) ; les autres sont classés ailleurs (sécurité sociale, administrations locales) ou hors "
                       "des administrations publiques. Étude : pas encore utilisée par le moteur.",
        "sources": [{"titre": f"data.economie.gouv.fr, PLF 2027 : {j}", "url": f"https://data.economie.gouv.fr/explore/dataset/{j}/"}
                    for j in JEUX.values()]
                   + [{"titre": "Insee, liste des ODAC relative à 2024 (mai 2026)", "url": LISTE_ODAC}],
        "totaux": tot, "totaux_odac": tot_odac, "etpt_2026": etp, "recoupement": recoupement,
        "odac_hors_operateurs": odac_hors_operateurs,
        "note_inpi": "Montants « inpi » : INPI, comptes annuels du RNE (stock du 20/03/2026), ordre de grandeur "
                     "(chiffre d'affaires − résultat d'exploitation).",
        "operateurs": lignes,
    }
    with open("/out/depenses/operateurs-2026.json", "w") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Écrit : /out/depenses/operateurs-2026.json ({len(lignes)} lignes)")


if __name__ == "__main__":
    main()
