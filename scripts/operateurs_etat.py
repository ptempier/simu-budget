"""Opérateurs de l'État, un par un (ou par catégorie quand le PLF les regroupe) : budget 2026, emplois, classement
en comptabilité nationale, et recoupement avec la dépense des organismes divers d'administration centrale (ODAC).

Sources (data.economie.gouv.fr, PLF 2027, publiées en novembre 2026), inscrites au manifeste :
  - « Opérateurs - Budgets initiaux - Compte Résultat » : charges 2026 par opérateur ou catégorie (personnel,
    fonctionnement, intervention, amortissements), subventions de l'État, programme chef de file ;
  - « Liste d'opérateurs par programme et ministère » : les 426 opérateurs avec leur SIREN et leur catégorie ;
  - « Opérateurs - Liste OP-ODAC 27 » : appartenance de chaque opérateur à la liste Insee des ODAC (2024) ;
  - « Opérateurs - Emplois des opérateurs » : emplois (ETPT) sous et hors plafond, LFI 2026.
Recoupement : src/data/depenses/apu-cofog.json (depenses_publiques.py), ODAC 2025 (Insee, tableau 3.304).
Les années diffèrent (budget initial 2026 contre comptes 2025) et les périmètres aussi (les ODAC comptent aussi des
organismes qui ne sont pas opérateurs ; des opérateurs sont classés ailleurs, comme France Travail).

Sortie : src/data/depenses/operateurs-2026.json (étude, pas encore utilisée par le moteur).
Usage : docker compose --profile tools run --rm operateurs-etat
"""
from __future__ import annotations
import difflib
import json
import os
import re
import sys
import unicodedata

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources_commun import lire_url  # noqa: E402

API = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/{}/exports/json"
JEUX = {"cr": "plf-2027-operateurs-budgets-initiaux-compte-resultat",
        "liste": "plf-2027-liste-d-operateurs-par-programme-et-ministere",
        "odac": "liste-op-odac-27",
        "emplois": "plf-2027-operateurs-emplois-des-operateurs"}
NOM = "operateur_ou_categorie_d_operateurs_en_nomenclature_2027"


def lire(cle):
    return pd.DataFrame(json.loads(lire_url(f"data.economie.gouv.fr/{JEUX[cle]}", API.format(JEUX[cle]), timeout=120)))


def norm(s):
    s = str(s).replace("’", " ").replace("'", " ").replace("Œ", "OE").replace("œ", "oe")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z0-9]+", " ", s).strip()


def main():
    cr, liste, odac, emplois = (lire(k) for k in JEUX)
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
    print("Plus gros opérateurs (charges 2026, Md€ ; part ODAC) :")
    for l in lignes[:15]:
        print(f"  {l['nom'][:70]:70s} {l['charges']['total']:6.2f}  personnel {l['charges']['personnel']:5.2f}  ODAC {l['part_odac']:.0%}  ({l['nombre']})")

    sortie = {
        "description": "Opérateurs de l'État (budgets initiaux 2026, PLF 2027), un par ligne ou par catégorie quand le PLF "
                       "les regroupe, en Md€. « part_odac » : part des opérateurs de la ligne que l'Insee classe en ODAC "
                       "(liste 2024) ; les autres sont classés ailleurs (sécurité sociale, administrations locales) ou hors "
                       "des administrations publiques. Étude : pas encore utilisée par le moteur.",
        "sources": [{"titre": f"data.economie.gouv.fr, PLF 2027 : {j}", "url": f"https://data.economie.gouv.fr/explore/dataset/{j}/"}
                    for j in JEUX.values()],
        "totaux": tot, "totaux_odac": tot_odac, "etpt_2026": etp, "recoupement": recoupement, "operateurs": lignes,
    }
    with open("/out/depenses/operateurs-2026.json", "w") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Écrit : /out/depenses/operateurs-2026.json ({len(lignes)} lignes)")


if __name__ == "__main__":
    main()
