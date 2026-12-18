"""Précalcul OpenFisca : population → prestations (cache SQLite) → calage → leviers → JSON découpé.

Usage : python main.py [n_menages]   (défaut 20 000, plafond : 20 000 pour ménager la mémoire)
"""
from __future__ import annotations
import datetime, json, pathlib, sys, time
import numpy as np
import population as P
from calage import BORNES, caler
from export import ecrire
from leviers import aides_logement_loyer, controle_loyers, csg_pensions, deciles, description_deciles, foyers_ir, plafond_aides, smic, smic_budget, intervalles_bootstrap, menages_detail, unites_consommation
from openfisca_run import VARIABLES, VARIABLES_EMPLOI, VARIABLES_FISCALES, Cache, calculer, version_openfisca

MAX_MENAGES = 20_000
SOURCES = {
    "insee_rp": P.SOURCE_RP,
    "insee_fp": {"titre": "Insee Première n° 2065, 2066 et 2067 : salaires dans la fonction publique de l'État (2,3 millions d'agents civils), territoriale (2,0 millions) et hospitalière (1,2 million) en 2023",
                 "url": "https://www.insee.fr/fr/statistiques/8612453"},
    "insee_independants": {"titre": "Insee Première n° 2012 : revenus d'activité des non-salariés en 2022 (2 060 € par mois en moyenne)", "url": "https://www.insee.fr/fr/statistiques/8246378"},
    "unedic": {"titre": P.CHOMAGE["unedic"]["source"], "url": P.CHOMAGE["unedic"]["url"]},
    "cae_chomage": {"titre": P.CHOMAGE["allocations"]["source"], "url": P.CHOMAGE["allocations"]["url"]},
    "insee_menages": {"titre": "Insee, ménages selon la structure familiale (RP 2023)", "url": "https://www.insee.fr/fr/statistiques/2381514"},
    "drees_pf": {"titre": P.DREES["prestationsFamiliales"]["source"], "url": P.DREES["prestationsFamiliales"]["url"]},
    "insee_salaires": {"titre": "Insee Première n° 2020 : salaires du secteur privé en 2023 (déciles)", "url": "https://www.insee.fr/fr/statistiques/8270416"},
    "insee_logement": {"titre": "Insee-SDES, statut d'occupation des résidences principales", "url": "https://www.insee.fr/fr/statistiques/2415555"},
    "insee_emploi": {"titre": "Insee, France portrait social 2025 : emploi (29,0 millions en 2024)", "url": "https://www.insee.fr/fr/statistiques/8612530"},
    "insee_bit": {"titre": P.CHOMAGE["bit"]["source"], "url": P.CHOMAGE["bit"]["url"]},
    "insee_actifs": {"titre": "Insee, France portrait social 2025 : population active (31,4 millions en 2024)", "url": "https://www.insee.fr/fr/statistiques/8612528"},
    "drees_retraites": {"titre": f"{P.DREES['retraites']['source']} : {str(P.DREES['retraites']['effectifDroitDirect']['valeur'] / 1e6).replace('.', ',')} "
                                 f"millions de {P.DREES['retraites']['effectifDroitDirect']['detail']}",
                        "url": P.DREES["retraites"]["effectifDroitDirect"]["url"]},
    "insee_smic": {"titre": "Insee, Emploi, chômage, revenus du travail, édition 2026, fiche Salaire minimum : 2,2 millions de salariés du privé (12,4 %) ont bénéficié de la revalorisation du 1er novembre 2024 (Dares, Acemo)",
                   "url": "https://www.insee.fr/fr/statistiques/8733087"},
    "drees_ms": {"titre": P.DREES["minimaSociaux"]["source"], "url": P.DREES["minimaSociaux"]["url"]},
    "drees_effectifs": {"titre": P.DREES["minimaSociaux"]["sourceEffectifs"]["source"], "url": P.DREES["minimaSociaux"]["sourceEffectifs"]["url"]},
}
# Chiffres DREES (donnees/cibles_drees.json) : taux de recours ; effectifs fin 2023 (milliers) et dépenses 2023 (M€) des
# minima sociaux et aides au logement (vue d'ensemble) et des prestations familiales (fiche 33).
RECOURS = {v: (d["recours"], {"titre": d["source"], "url": d["url"]}) for v, d in P.DREES["nonRecours"]["valeurs"].items()}
CIBLES_PRESTATIONS = {v: (d["effectif"], d["depense"]) for bloc in ("minimaSociaux", "prestationsFamiliales")
                      for v, d in P.DREES[bloc]["valeurs"].items() if "effectif" in d}
DEPENSE_PF_DREES = P.DREES["minimaSociaux"]["valeurs"]["prestations_familiales_total"]["depense"] / 1000   # Md€


def appliquer_recours(res: dict, masques: dict) -> dict:
    res = dict(res)
    for v, m in masques.items():
        perdu = np.where(m, 0.0, res[v])
        res[v] = res[v] - perdu
        res["revenu_disponible"] = res["revenu_disponible"] - perdu
    return res


HAUSSES_SMIC = [0.025, 0.05, 0.075, 0.10, 0.15, 0.20, 0.30]


def main():
    n = min(int(sys.argv[1]) if len(sys.argv) > 1 else 20_000, MAX_MENAGES)
    sortie = pathlib.Path("/out/precalc")
    t0 = time.perf_counter()
    pop = P.generer(n)
    vpop = P.version(n)
    print(f"Population : {n} ménages, {len(pop.menage)} personnes (version {vpop}), OpenFisca-France {version_openfisca()}")
    res = calculer(pop, vpop, Cache("/cache/openfisca.sqlite"))

    # Non-recours : taux publiés par la DREES (fin 2021) appliqués par tirage au sort aux foyers éligibles.
    # Les effectifs DREES de bénéficiaires restent des marges de calage : l'écart avant calage mesure le réalisme
    # de la population. Les éligibles du modèle sont comparés aux éligibles estimés par la DREES.
    # Le revenu disponible d'OpenFisca suppose le recours : on en retire les prestations non demandées.
    rng = np.random.default_rng(P.GRAINE + 1)
    recours, eligibles, masques = {}, {}, {}
    for v, (taux, src) in RECOURS.items():
        eligibles[v] = round(float(pop.poids[res[v] > 0].sum()) / 1e6, 3)
        masques[v] = rng.random(n) < taux
        recours[v] = taux
        print(f"Recours {v} : {eligibles[v]:.2f} M foyers éligibles (poids initiaux), recours {taux:.0%} ({src['titre']})")
    res_avant_recours = res
    res = appliquer_recours(res, masques)

    # Marges : types de ménages (Insee, complexes répartis) + effectifs et montants des 3 prestations (DREES).
    facteur = P.MENAGES_TOTAL_2023 / sum(P.MENAGES_INSEE_2023.values())
    colonnes, cibles, noms = [], [], []
    for t, v in P.MENAGES_INSEE_2023.items():
        colonnes.append((pop.type_menage == t).astype(float)); cibles.append(v * 1000 * facteur); noms.append(f"ménages {t}")
    for t, k in (("couple_avec_enfants", 5732.2), ("monoparentale", 1785.4)):   # même tableau Insee : « dont avec enfant(s) de moins de 18 ans »
        colonnes.append(((pop.type_menage == t) & (pop.mineurs > 0)).astype(float)); cibles.append(k * 1000 * facteur); noms.append(f"{t} avec mineurs")
    # Personnes : emploi 2024 et chômage BIT 2025 (Insee), retraités de droit direct résidant en France fin 2023 (DREES).
    for act, cible, nm in (("actif", 29022e3, "personnes en emploi"), ("chomeur", P.CHOMAGE["bit"]["total"] * 1e3, "chômeurs BIT"),
                           ("retraite", P.DREES["retraites"]["effectifDroitDirect"]["valeur"], "retraités")):
        colonnes.append(np.bincount(pop.menage[pop.activite == act], minlength=n).astype(float)); cibles.append(cible); noms.append(nm)
    # Assurance chômage : indemnisés (Unédic, 4e trimestre 2025) et allocations versées (CAE, 2025).
    indemnise = pop.chomage_brut > 0
    colonnes.append(np.bincount(pop.menage[indemnise], minlength=n).astype(float)); cibles.append(P.CHOMAGE["unedic"]["indemnises"]); noms.append("chômage indemnisés")
    colonnes.append(np.bincount(pop.menage, weights=12 * pop.chomage_brut, minlength=n) / 1e9); cibles.append(P.CHOMAGE["allocations"]["milliardsEuros"]); noms.append("chômage Md€")
    # Salariés du public : 5,5 M d'agents civils fin 2023 (Insee : FPE 2,3 M, FPT 2,0 M, FPH 1,2 M) ; militaires non comptés (à vérifier).
    colonnes.append(np.bincount(pop.menage[pop.public], minlength=n).astype(float)); cibles.append(5.5e6); noms.append("salariés du public")
    # Salariés au SMIC : 2,2 M ont bénéficié directement de la revalorisation du 1er novembre 2024 (DARES, Acemo).
    colonnes.append(np.bincount(pop.menage[pop.au_smic], minlength=n).astype(float)); cibles.append(2.2e6); noms.append("salariés au SMIC")
    for st, part in P.STATUT_OCCUPATION_2023.items():
        statut = np.where(pop.statut_logement == "locataire_meuble", "locataire_vide", pop.statut_logement)   # meublés : comptés avec le locatif privé
        colonnes.append((statut == st).astype(float)); cibles.append(part / 100 * P.MENAGES_TOTAL_2023 * 1000); noms.append(f"logement {st}")
    for v, (eff, md) in CIBLES_PRESTATIONS.items():
        colonnes.append(res.get(f"{v}_n", (res[v] > 0).astype(float))); cibles.append(eff * 1000)
        noms.append(f"{v} {'allocataires' if f'{v}_n' in res else 'foyers'}")
        colonnes.append(res[v] / 1e9); cibles.append(md / 1000); noms.append(f"{v} Md€")
    X, c = np.column_stack(colonnes), np.array(cibles)
    avant = X.T @ pop.poids
    poids, ok = caler(X, c, pop.poids)
    apres = X.T @ poids
    print(f"Calage {'convergé' if ok else 'NON convergé'} (bornes {BORNES}) :")
    controles = []
    for nm, a, b, ci in zip(noms, avant, apres, c):
        print(f"  {nm:28s} avant {a:14,.2f}  après {b:14,.2f}  cible {ci:14,.2f}")
        controles.append({"marge": nm, "avantCalage": round(float(a), 3), "apresCalage": round(float(b), 3), "cible": round(float(ci), 3)})
    rapport = poids / pop.poids
    aux_bornes = float(np.mean((rapport < BORNES[0] * 1.01) | (rapport > BORNES[1] * 0.99)))
    ecart_avant = float(np.mean(np.abs(avant / c - 1)))
    print(f"  rapport poids final / initial : min {rapport.min():.2f}, médiane {np.median(rapport):.2f}, max {rapport.max():.2f}")
    print(f"  réalisme : écart moyen aux marges avant calage {ecart_avant:.1%}, ménages aux bornes {aux_bornes:.1%}")
    realisme = {"ecartMoyenAvantCalage": round(ecart_avant, 4), "partAuxBornes": round(aux_bornes, 4),
                "rapportPoids": [round(float(np.quantile(rapport, q)), 3) for q in (0.1, 0.5, 0.9)]}
    if not ok:
        sys.exit("Calage non convergé : export annulé.")

    # Contrôle hors calage : prestations familiales du périmètre modélisé.
    for v in ["af", "cf", "asf", "paje_base", "ars"]:
        print(f"    {v:10s} {float((poids * res[v]).sum()) / 1e9:6.2f} Md€, {float(poids[res[v] > 0].sum()) / 1e6:5.2f} M familles")
    pf = sum(float((poids * res[v]).sum()) for v in ["af", "cf", "asf", "paje_base", "ars"]) / 1e9
    print(f"  prestations familiales modélisées (AF, CF, ASF, PAJE base, ARS) : {pf:.1f} Md€ (DREES, toutes PF : {str(round(DEPENSE_PF_DREES, 1)).replace('.', ',')})")

    # Revenus du patrimoine (imputés hors OpenFisca, ERFS 2024) : ajoutés au revenu disponible, nets de prélèvements
    # sociaux, pour le niveau de vie, les déciles, les fiches ménages et le contrôle des loyers. Les leviers, calculés par
    # différence avec la situation de base d'OpenFisca, n'en dépendent que par le classement en déciles. Répartition ajustée
    # ici, sur la population calée, sur Filosofi 2021 (part du patrimoine dans le niveau de vie des 90 % / 9 % / 1 %).
    uc = unites_consommation(pop.menage, pop.role, pop.age, n)
    taille = np.bincount(pop.menage, minlength=n).astype(float)
    pop.patrimoine, info_pat = P.caler_patrimoine(pop, poids, res["revenu_disponible"], uc, taille, P.TAUX_PRELEVEMENTS_PATRIMOINE)
    pc = lambda xs: " / ".join(f"{100 * x:.1f}" for x in xs)
    print(f"  patrimoine ajusté sur Filosofi 2021 : sigma {info_pat['sigma']}, corrélation au revenu {info_pat['correlation']}, "
          f"alpha {info_pat['alpha']} ; part dans le niveau de vie (90 % / 9 % / 1 %) {pc(info_pat['parts'])} % "
          f"(Filosofi {pc(info_pat['cibles'])}) ; propriétaires {pc(info_pat['proprietaires'])} % (Filosofi "
          f"{pc(info_pat['proprietairesFilosofi'])}) ; revenu initial par UC D9 {info_pat['seuils']['D9']:,.0f} €, "
          f"Q99 {info_pat['seuils']['Q99']:,.0f} € (Filosofi 2021 : {info_pat['seuilsFilosofi']['D9']:,.0f}, "
          f"{info_pat['seuilsFilosofi']['Q99']:,.0f})")
    pat_net = pop.patrimoine * (1 - P.TAUX_PRELEVEMENTS_PATRIMOINE)
    res_rd = dict(res, revenu_disponible=res["revenu_disponible"] + pat_net)
    print(f"  revenus du patrimoine imputés : {float((poids * pop.patrimoine).sum()) / 1e9:.1f} Md€ avant prélèvements, "
          f"{float((poids * pat_net).sum()) / 1e9:.1f} Md€ nets ; {float((poids * pop.patrimoine).sum() / poids.sum()):,.0f} € par ménage "
          f"(ERFS 2024 : {json.loads(P.FICHIER_PATRIMOINE.read_text(encoding='utf-8'))['revenuDisponibleMoyenEnsemble'] * json.loads(P.FICHIER_PATRIMOINE.read_text(encoding='utf-8'))['partPatrimoineEnsemble']:,.0f} €)")

    # Niveau de vie et déciles (pondérés par les personnes, comme l'Insee) sur la population calée. Champ de l'Insee (ERFS) :
    # ménages dont la personne de référence n'est pas étudiante (le modèle ne leur impute ni aide des parents ni bourse).
    premier = np.r_[True, pop.menage[1:] != pop.menage[:-1]]
    champ = pop.activite[premier] != "etudiant"
    print(f"  ménages dont la personne de référence est étudiante (hors champ des déciles) : {float(poids[~champ].sum()) / 1e6:.2f} M")
    bornes, dec = deciles(res_rd["revenu_disponible"] / uc, poids * taille, champ)
    salaires = np.bincount(pop.menage, weights=pop.salaire_brut * 12, minlength=n)
    retraites = np.bincount(pop.menage, weights=pop.retraite_brute * 12, minlength=n)
    lev_dec = description_deciles(res_rd, poids, uc, taille, dec, bornes, salaires, retraites)
    print("Déciles de niveau de vie (modèle / Insee 2024) : " + ", ".join(f"D{k + 1} {b:,.0f}/{i:,}" for k, (b, i) in enumerate(zip(bornes, lev_dec["bornesInsee"]))))
    ir = float(-(poids * res["impot_revenu_restant_a_payer"]).sum() / 1e9)
    print(f"  impôt sur le revenu modélisé : {ir:.1f} Md€ ; revenu disponible : {float((poids * res_rd['revenu_disponible']).sum() / 1e9):.0f} Md€ "
          f"({float((poids * res_rd['revenu_disponible'])[champ].sum() / poids[champ].sum()):,.0f} € par ménage hors étudiants ; ERFS 2024 : "
          f"{json.loads(P.FICHIER_PATRIMOINE.read_text(encoding='utf-8'))['revenuDisponibleMoyenEnsemble']:,.0f} €, métropole)")
    lev_al = aides_logement_loyer(res, poids, pop.loyer, dec)
    i90 = lev_al["taux"].index(0.9)
    print(f"  aides au logement ≤ 90 % du loyer : {lev_al['economie'][i90]:.2f} Md€, {lev_al['foyersTouches'][i90]:.2f} M foyers (assiette {lev_al['assiette']:.1f} Md€)")
    ctrl_loyers = controle_loyers(pop, res_rd, poids, uc, json.loads(P.FICHIER_LOYERS.read_text(encoding="utf-8"))["cibles"])
    for parc, c in ctrl_loyers.items():
        print(f"  loyers / revenus, parc {parc} : quartiles {c['parQuartile']} (Insee {c['cibleParQuartile']}), ensemble {c['ensemble']} "
              f"(Insee {c['cibleEnsemble']}) ; loyer moyen {c['loyerMoyenMensuel']} €/mois ; loyer > revenu disponible : {c['partLoyerSuperieurAuRevenu']:.1%}")

    # Hausse du SMIC : population recalculée par OpenFisca pour chaque hausse (cache), mêmes tirages de non-recours.
    cache = Cache("/cache/openfisca.sqlite")
    scenarios, budgets = [], []
    for h in HAUSSES_SMIC:
        pop_h = pop.avec_smic(h)
        r_h = appliquer_recours(calculer(pop_h, f"{vpop}-smic{h}", cache, journal=lambda *_: None, variables=VARIABLES + VARIABLES_EMPLOI, hausse_smic=h), masques)
        sal_h = np.bincount(pop_h.menage, weights=pop_h.salaire_brut * 12, minlength=n)
        touches = np.bincount(pop_h.menage, weights=(pop_h.salaire_brut > pop.salaire_brut + 0.01).astype(float), minlength=n)
        scenarios.append((h, r_h, sal_h, touches))
        budgets.append(r_h | {"salaire_brut": pop_h.salaire_brut})
    lev_smic = smic(res, salaires, scenarios, poids, dec)
    # Coût pour les administrations publiques : cotisations, CSG, allègements (privé), traitements (public), IR, prestations.
    emploi0 = calculer(pop, vpop, cache, journal=lambda *_: None, variables=VARIABLES_EMPLOI)
    lev_smic["budget"] = smic_budget(pop, res, emploi0, budgets, poids)
    for k, h in enumerate(HAUSSES_SMIC):
        b = {c: v[k + 1] for c, v in lev_smic["budget"].items() if isinstance(v, list) and c != "sources"}
        print(f"  SMIC +{h:.1%} : solde public {b['solde']:+.2f} Md€ (cotisations et CSG du privé {b['prelevementsPrive']:+.2f}, allègements {b['allegements']:+.2f}, "
              f"traitements publics {b['traitementsPublics']:+.2f}, IR {b['impotRevenu']:+.2f}, prestations {b['prestations']:+.2f})")
    pi = poids[pop.menage]
    tot = lambda x: float((pi * x).sum() / 1e9)
    print(f"  base : allègements généraux {tot(emploi0['allegement_general']):.1f} Md€, cotisations employeur {-tot(emploi0['cotisations_employeur']):.1f}, "
          f"salariales {-tot(emploi0['cotisations_salariales']):.1f}, salaires bruts {tot(pop.salaire_brut * 12):.0f} Md€")
    smic_m = 1801.80
    eqtp = np.where(pop.quotite > 0, pop.salaire_brut / np.maximum(pop.quotite, 1e-9) / smic_m, 0)
    for a, b in ((0.01, 1.0), (1.0, 1.01), (1.01, 1.3), (1.3, 1.6), (1.6, 2.5), (2.5, 99)):
        sel = (eqtp >= a) & (eqtp < b)
        print(f"    salariés {a:.2f}-{b:.2f} SMIC : {pi[sel].sum() / 1e6:5.2f} M, allègements {tot(np.where(sel, emploi0['allegement_general'], 0)):5.1f} Md€")
    for k, h in enumerate(lev_smic["hausses"]):
        if h in (0.05, 0.10):
            print(f"  SMIC +{h:.0%} : {lev_smic['salariesConcernes'][k]:.2f} M salariés, salaires bruts {lev_smic['salairesBruts'][k]:+.2f} Md€, "
                  f"revenu disponible {lev_smic['revenuDisponible'][k]:+.2f} Md€, prime d'activité {lev_smic['ppa'][k]:+.2f}, RSA {lev_smic['rsa'][k]:+.2f}, "
                  f"aides au logement {lev_smic['aide_logement'][k]:+.2f}, IR payé {lev_smic['impotRevenu'][k]:+.2f}")

    # Foyers fiscaux (barème de l'IR du moteur) et CSG des pensions par taux.
    fisc = calculer(pop, vpop, cache, variables=VARIABLES_FISCALES, par_foyer=True)
    lev_foyers = foyers_ir(pop, fisc, poids, dec)
    lev_csg = csg_pensions(pop, fisc, poids, dec)
    print(f"  foyers : {len(lev_foyers['poids'])}, IR OpenFisca {lev_foyers['irTotal']:.1f} Md€ ; pensions par taux de CSG (Md€) : "
          + ", ".join(f"{k} {v:.1f}" for k, v in lev_csg["totaux"].items()))

    lev = plafond_aides(res, poids, pop.n_adultes, dec)
    lev["calage"] = controles
    lev["recours"] = recours
    lev["eligiblesModele"] = eligibles
    lev["realisme"] = realisme
    # Intervalles de confiance (diagnostic, non utilisés par le moteur) : 200 rééchantillonnages des ménages, poids calés
    # conservés (pas de recalage : l'incertitude est un peu surestimée sur les marges calées, sous-estimée ailleurs).
    lev["intervalles"] = intervalles_bootstrap(res, poids, pop, budgets)
    for k, v in lev["intervalles"].items():
        print(f"  IC 90 % {k:42s} {v['valeur']:8.2f}  [{v['bas']:.2f} ; {v['haut']:.2f}]")
    lev["controleHorsCalage"] = {"prestationsFamilialesModelisees": round(pf, 2), "prestationsFamilialesDrees": DEPENSE_PF_DREES, "loyers": ctrl_loyers}
    meta = {
        "genere": datetime.date.today().isoformat(),
        "openfisca": version_openfisca(), "annee": P.ANNEE,
        "population": {"version": vpop, "menages": n, "personnes": int(len(pop.menage)), "foyers": pop.n_foyers, "graine": P.GRAINE},
        "calage": {"bornes": list(BORNES), "converge": ok, **realisme},
        "sources": list(SOURCES.values()) + [src for _, src in RECOURS.values()],
    }
    rp = P.lire_rp(n)
    region = np.empty(n, dtype=object); ref_rp = rp["LPRM"] == "1"
    region[rp["menage"][ref_rp].astype(int)] = rp["REGION"][ref_rp]
    lev_menages = menages_detail(pop, res_rd, poids, dec, res_rd["revenu_disponible"] / uc, region, P.SOURCE_RP, res_avant_recours)
    idx = ecrire(sortie, meta, [lev, lev_al, lev_dec, lev_smic, lev_foyers, lev_csg, lev_menages])
    print(f"Export : {', '.join(v['fichier'] for v in idx['leviers'].values())} en {time.perf_counter() - t0:.0f} s")
    i = lev["taux"].index(0.7)
    for k, p in lev["perimetres"].items():
        print(f"  plafond 70 % ({k}) : {p['economie'][i]:.2f} Md€, {p['foyersTouches'][i]:.2f} M foyers (assiette {p['assiette']:.1f} Md€)")


if __name__ == "__main__":
    main()
