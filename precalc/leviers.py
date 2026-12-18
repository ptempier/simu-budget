"""Leviers précalculés : chaque levier transforme les résultats OpenFisca pondérés en courbes légères.

plafond-aides : Retailleau, mesure 03.05 : « le total ne pourra pas dépasser 70 % du SMIC net par
adulte, hors handicap, dépendance et vieillesse. Ni la retraite ni le chômage n'entrent dans ce calcul ».
Le plafond est un post-traitement : les prestations sont calculées une fois par ménage, puis on
écrête le total pour chaque taux de plafond. Effet statique, sans changement de comportement.
"""
from __future__ import annotations
import numpy as np

SMIC_NET_2025 = 1426.30  # €/mois, chiffre repris de la page de la mesure 03.05
SOURCE_MESURE = {
    "titre": "Bruno Retailleau, mesure 03.05 : plafonner les aides sociales à 70 % du SMIC",
    "url": "https://avecretailleau.fr/projet/mesure/plafonner-les-aides-sociales-a-70-du-smic",
}
PERIMETRES = {
    "minima-logement": {"label": "RSA, prime d'activité, aides au logement",
                        "variables": ["rsa", "ppa", "aide_logement"]},
    "avec-famille": {"label": "RSA, prime d'activité, aides au logement, prestations familiales (AF, CF, ASF, PAJE de base, ARS)",
                     "variables": ["rsa", "ppa", "aide_logement", "af", "cf", "asf", "paje_base", "ars"]},
}
TAUX = [round(0.30 + 0.05 * i, 2) for i in range(25)]  # 30 % à 150 % du SMIC net


def plafond_aides(res: dict[str, np.ndarray], poids: np.ndarray, n_adultes: np.ndarray, dec: np.ndarray | None = None) -> dict:
    perimetres = {}
    for cle, p in PERIMETRES.items():
        total = sum(res[v] for v in p["variables"])
        eco, foyers, parDec, assiette = [], [], [], float((poids * total).sum() / 1e9)
        for t in TAUX:
            plafond = t * SMIC_NET_2025 * 12 * np.maximum(n_adultes, 1)
            exces = np.maximum(total - plafond, 0.0)
            eco.append(round(float((poids * exces).sum() / 1e9), 4))
            foyers.append(round(float(poids[exces > 0].sum() / 1e6), 4))
            if dec is not None: parDec.append(par_decile(exces, poids, dec))
        perimetres[cle] = {"label": p["label"], "assiette": round(assiette, 3), "economie": eco, "foyersTouches": foyers,
                           **({"parDecile": parDec} if dec is not None else {})}
    return {
        "id": "plafond-aides",
        "titre": "Plafond du total des aides sociales par adulte",
        "unites": {"taux": "fraction du SMIC net", "economie": "Md€ (législation 2025)", "foyersTouches": "millions"},
        "smicNet": SMIC_NET_2025,
        "taux": TAUX,
        "perimetres": perimetres,
        "sources": [SOURCE_MESURE],
    }


# ── Déciles de niveau de vie ──
# Insee, « Distribution des niveaux de vie » (ERFS 2024, euros 2024, individus, France métropolitaine), D1 à D9.
SOURCE_DECILES_INSEE = {"titre": "Insee, Distribution des niveaux de vie, données annuelles de 1996 à 2024 (ERFS 2024, euros 2024)",
                        "url": "https://www.insee.fr/fr/statistiques/2416808"}
DECILES_INSEE_2024 = [13970, 17700, 20980, 23880, 26740, 29880, 33680, 38780, 48580]


def unites_consommation(menage: np.ndarray, role: np.ndarray, age: np.ndarray, n: int) -> np.ndarray:
    """Échelle de l'OCDE modifiée : 1 pour le premier adulte, 0,5 par autre personne de 14 ans ou plus, 0,3 en dessous."""
    premier = np.r_[True, menage[1:] != menage[:-1]]
    poids_uc = np.where(premier, 1.0, np.where(age >= 14, 0.5, 0.3))
    return np.bincount(menage, weights=poids_uc, minlength=n)


def deciles(niveau_vie: np.ndarray, poids_personnes: np.ndarray, champ: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray]:
    """Bornes D1..D9 (pondérées par les personnes, comme l'Insee) et décile (0 à 9) de chaque ménage. Les bornes sont
    calculées sur le champ (Insee : ménages dont la personne de référence n'est pas étudiante) ; les ménages hors champ
    reçoivent le décile de leur niveau de vie."""
    champ = np.ones(len(niveau_vie), bool) if champ is None else champ
    nv, pp = niveau_vie[champ], poids_personnes[champ]
    ordre = np.argsort(nv)
    cumul = np.cumsum(pp[ordre]) / pp.sum()
    bornes = np.array([nv[ordre][np.searchsorted(cumul, q / 10)] for q in range(1, 10)])
    return bornes, np.searchsorted(bornes, niveau_vie, side="right")


def par_decile(valeur: np.ndarray, poids: np.ndarray, dec: np.ndarray) -> list[float]:
    """Somme pondérée par décile, en Md€."""
    return [round(float((poids * valeur)[dec == d].sum() / 1e9), 5) for d in range(10)]


def description_deciles(res: dict, poids: np.ndarray, uc: np.ndarray, taille: np.ndarray, dec: np.ndarray, bornes: np.ndarray,
                        salaires: np.ndarray, retraites: np.ndarray) -> dict:
    nv = res["revenu_disponible"] / uc
    lignes = []
    for d in range(10):
        m = dec == d
        w = poids[m]
        lignes.append({
            "menages": round(float(w.sum() / 1e6), 4),
            "personnes": round(float((w * taille[m]).sum() / 1e6), 4),
            "niveauVieMoyen": round(float((w * taille[m] * nv[m]).sum() / (w * taille[m]).sum()), 1),
            "revenuDisponibleMoyen": round(float((w * res["revenu_disponible"][m]).sum() / w.sum()), 1),
            "prestations": {v: round(float((w * res[v][m]).sum() / 1e9), 4) for v in ["rsa", "ppa", "aide_logement", "af", "cf", "asf", "paje_base", "ars"]},
            "impotRevenu": round(float(-(w * res["impot_revenu_restant_a_payer"][m]).sum() / 1e9), 4),
            "salairesBruts": round(float((w * salaires[m]).sum() / 1e9), 4),
            "retraitesBrutes": round(float((w * retraites[m]).sum() / 1e9), 4),
            "revenuDisponible": round(float((w * res["revenu_disponible"][m]).sum() / 1e9), 4),
        })
    return {
        "id": "deciles",
        "titre": "Population par décile de niveau de vie",
        "unites": {"bornes": "€/an par unité de consommation", "menages": "millions", "prestations": "Md€", "impotRevenu": "Md€ payés",
                   "salairesBruts": "Md€", "retraitesBrutes": "Md€", "revenuDisponible": "Md€"},
        "bornes": [round(float(b), 0) for b in bornes],
        "bornesInsee": DECILES_INSEE_2024,
        "deciles": lignes,
        "sources": [SOURCE_DECILES_INSEE],
    }


# ── Aides au logement plafonnées à un pourcentage du loyer (RN) ──
TAUX_LOYER = [round(0.50 + 0.05 * i, 2) for i in range(11)]  # 50 % à 100 % du loyer
SOURCE_AL_LOYER = {"titre": "Rassemblement national, projet 2027 : aides au logement plafonnées à 90 % du loyer (voir la ligne du programme)"}


def aides_logement_loyer(res: dict, poids: np.ndarray, loyer_mensuel: np.ndarray, dec: np.ndarray) -> dict:
    al = res["aide_logement"]
    eco, foyers, parDec = [], [], []
    for t in TAUX_LOYER:
        exces = np.maximum(al - t * loyer_mensuel * 12, 0.0)
        eco.append(round(float((poids * exces).sum() / 1e9), 4))
        foyers.append(round(float(poids[exces > 0].sum() / 1e6), 4))
        parDec.append(par_decile(exces, poids, dec))
    return {
        "id": "aides-logement-loyer",
        "titre": "Aides au logement plafonnées à un pourcentage du loyer",
        "unites": {"taux": "fraction du loyer", "economie": "Md€ (législation 2025)", "foyersTouches": "millions", "parDecile": "Md€ par décile"},
        "taux": TAUX_LOYER,
        "assiette": round(float((poids * al).sum() / 1e9), 3),
        "economie": eco, "foyersTouches": foyers, "parDecile": parDec,
        "sources": [SOURCE_AL_LOYER],
    }


# ── Hausse du SMIC : effet sur le budget des ménages (OpenFisca recalcule salaires, prestations et impôt) ──
def smic(base: dict, salaires: np.ndarray, scenarios: list, poids: np.ndarray, dec: np.ndarray) -> dict:
    """scenarios : (hausse, résultats OpenFisca, salaires bruts annuels par ménage, salariés relevés par ménage).
    Effets en Md€ (législation 2025), par rapport à la situation sans hausse ; déciles de la situation de base."""
    md = lambda x: round(float((poids * x).sum() / 1e9), 4)
    out = {k: [0.0] for k in ["salairesBruts", "revenuDisponible", "rsa", "ppa", "aide_logement", "impotRevenu"]}
    parDec, concernes, hausses = [[0.0] * 10], [0.0], [0.0]
    for h, r, sal, touches in scenarios:
        hausses.append(h)
        out["salairesBruts"].append(md(sal - salaires))
        out["revenuDisponible"].append(md(r["revenu_disponible"] - base["revenu_disponible"]))
        for v in ["rsa", "ppa", "aide_logement"]:
            out[v].append(md(r[v] - base[v]))
        out["impotRevenu"].append(md(-(r["impot_revenu_restant_a_payer"] - base["impot_revenu_restant_a_payer"])))
        parDec.append(par_decile(r["revenu_disponible"] - base["revenu_disponible"], poids, dec))
        concernes.append(round(float((poids * touches).sum() / 1e6), 4))
    return {
        "id": "smic",
        "titre": "Hausse du SMIC : budget des ménages",
        "unites": {"hausses": "fraction du SMIC", "salariesConcernes": "millions", "autres": "Md€ (législation 2025), écart à la situation sans hausse",
                   "parDecile": "Md€ de revenu disponible par décile"},
        "hypotheses": "Tout salaire horaire sous le nouveau SMIC y est porté, à quotité de travail inchangée ; le SMIC de la législation (seuils de la prime d'activité) est relevé d'autant ; pas de diffusion aux salaires supérieurs ni d'effet sur l'emploi.",
        "hausses": hausses, "salariesConcernes": concernes, **out, "parDecile": parDec,
        "sources": [{"titre": "OpenFisca-France, législation 2025 : salaires, prime d'activité, RSA, aides au logement et impôt sur le revenu recalculés", "url": "https://github.com/openfisca/openfisca-france"}],
    }


PRESTATIONS = ["rsa", "ppa", "aide_logement", "af", "cf", "asf", "paje_base", "ars"]
SOURCE_ALLEGEMENTS = {"titre": "PLACSS 2024, annexe 2, tableau 11 : réduction générale des cotisations patronales de sécurité sociale, 26,7 Md€ en 2024 (champ des régimes de base, hors retraite complémentaire et chômage)",
                      "url": "https://questions.assemblee-nationale.fr/dyn/contenu/visualisation/922825/file/PLACSS%202024%20-%20Annexe%202.pdf"}


def smic_budget(pop, base: dict, emploi0: dict, scenarios: list, poids: np.ndarray) -> dict:
    """Effet d'une hausse du SMIC sur le solde des administrations publiques (Md€ par an, législation 2025, + = amélioration).

    - Privé : cotisations (employeur, salarié) et CSG-CRDS supplémentaires, moins les allègements généraux supplémentaires.
    - Public : hausse des traitements, nette de ce qui revient aux administrations (cotisations, CSG-CRDS) : seul le salaire
      net versé aux agents est une dépense consolidée.
    - Impôt sur le revenu et prestations recalculés (prime d'activité, RSA, aides au logement, prestations familiales).
    scenarios : résultats OpenFisca de chaque hausse (variables des ménages et des salariés, plus `salaire_brut` mensuel)."""
    w = poids[pop.menage]
    md = lambda x: float(x.sum() / 1e9)
    prive = (pop.quotite > 0) & ~pop.public
    public = pop.public
    prelev = lambda r: -(r["cotisations_employeur"] + r["cotisations_salariales"] + r["csg_deductible_salaire"] + r["csg_imposable_salaire"] + r["crds_salaire"])
    retenues = lambda r: -(r["cotisations_salariales"] + r["csg_deductible_salaire"] + r["csg_imposable_salaire"] + r["crds_salaire"])
    p0, al0, ret0 = prelev(emploi0), emploi0["allegement_general"], retenues(emploi0)
    out = {k: [0.0] for k in ["prelevementsPrive", "allegements", "traitementsPublics", "impotRevenu", "prestations", "solde"]}
    for r in scenarios:
        d_prelev = md(w * np.where(prive, prelev(r) - p0, 0.0))
        d_alleg = -md(w * np.where(prive, r["allegement_general"] - al0, 0.0))
        net_public = (r["salaire_brut"] - pop.salaire_brut) * 12 - (retenues(r) - ret0)
        d_public = -md(w * np.where(public, net_public, 0.0))
        d_ir = -md(poids * (r["impot_revenu_restant_a_payer"] - base["impot_revenu_restant_a_payer"]))
        d_prest = -md(poids * sum(r[v] - base[v] for v in PRESTATIONS))
        for k, v in zip(out, [d_prelev, d_alleg, d_public, d_ir, d_prest, d_prelev + d_alleg + d_public + d_ir + d_prest]):
            out[k].append(round(v, 4))
    out["allegementsBase"] = round(md(w * np.where(prive, al0, 0.0)), 3)
    out["sources"] = [SOURCE_ALLEGEMENTS]
    return out


# ── Foyers fiscaux : le moteur leur applique le barème de l'IR (toute réforme, en direct) ──
def foyers_ir(pop, fisc: dict, poids: np.ndarray, dec: np.ndarray) -> dict:
    """Un élément par foyer fiscal (fisc : variables des foyers non sommées par ménage) ; poids et décile de son ménage."""
    n = pop.n_foyers
    somme = lambda x: np.bincount(pop.foyer, weights=x, minlength=n)
    parent = pop.role == "parent"
    adultes = np.bincount(pop.foyer[parent], minlength=n)
    enfants = np.bincount(pop.foyer[~parent], minlength=n)
    age65 = np.bincount(pop.foyer[parent & (pop.age >= 65)], minlength=n)
    ir = -fisc["impot_revenu_restant_a_payer"]
    poids, dec = poids[pop.foyer_menage], dec[pop.foyer_menage]
    r0 = lambda x: [round(float(v)) for v in x]
    return {
        "id": "foyers-ir",
        "titre": "Foyers fiscaux de la population (revenus imposables et parts calculés par OpenFisca)",
        "unites": {"salaires": "€/an déclarés (salaires et allocations chômage imposables)", "pensions": "€/an déclarées", "autres": "€/an (bénéfices des indépendants imposables)", "irOpenFisca": "€/an payés"},
        "poids": [round(float(w), 2) for w in poids],
        "decile": [int(d) for d in dec],
        "salaires": r0(somme(fisc["salaire_imposable"] + fisc["chomage_imposable"])),
        "pensions": r0(somme(fisc["retraite_imposable"])),
        "autres": r0(somme(fisc["rpns_imposables"])),
        "parts": [round(float(x), 2) for x in fisc["nbptr"]],
        "couple": [int(a >= 2) for a in adultes],
        "parentIsole": [int(a == 1 and e > 0) for a, e in zip(adultes, enfants)],
        "enfants": [int(e) for e in enfants],
        "age65": [int(a) for a in age65],
        "irOpenFisca": r0(ir),
        "irTotal": round(float((poids * ir).sum() / 1e9), 3),
        "sources": [{"titre": "OpenFisca-France, législation 2025 : salaire, chômage et retraite imposables, nombre de parts, impôt sur le revenu", "url": "https://github.com/openfisca/openfisca-france"}],
    }


# ── CSG des pensions : masse des pensions par taux (exonéré, réduit 3,8 %, médian 6,6 %, plein 8,3 %) ──
TAUX_CSG_PENSIONS = ["exonere", "reduit", "median", "plein"]


def csg_pensions(pop, fisc: dict, poids: np.ndarray, dec: np.ndarray) -> dict:
    """Le taux de chaque retraité se lit sur sa CSG déductible (0 ; 3,8 % ; 4,2 % ; 5,9 % de la pension brute)."""
    brute, ded = fisc["retraite_brute"], -fisc["csg_deductible_retraite"]
    ratio = np.where(brute > 0, ded / np.maximum(brute, 1e-9), 0.0)
    taux = np.select([ratio < 0.01, ratio < 0.040, ratio < 0.050], ["exonere", "reduit", "median"], "plein")
    w = poids[pop.menage]
    out, retraites = {}, {}
    for t in TAUX_CSG_PENSIONS:
        m = (taux == t) & (brute > 0)
        out[t] = [round(float((w * brute)[m & (dec[pop.menage] == d)].sum() / 1e9), 4) for d in range(10)]
        retraites[t] = round(float(w[m].sum() / 1e6), 4)
    return {
        "id": "csg-pensions",
        "titre": "Pensions de retraite par taux de CSG et par décile",
        "unites": {"parDecile": "Md€ de pensions brutes", "retraites": "millions de personnes"},
        "parDecile": out,
        "totaux": {t: round(sum(v), 3) for t, v in out.items()},
        "retraites": retraites,
        "sources": [{"titre": "OpenFisca-France, législation 2025 : taux de CSG des pensions selon le revenu fiscal de référence de n−2", "url": "https://github.com/openfisca/openfisca-france"}],
    }


# ── Intervalles de confiance par bootstrap (diagnostic de précision de l'échantillon) ──
def intervalles_bootstrap(res: dict, poids: np.ndarray, pop, scenarios_smic: list, tirages: int = 200, graine: int = 7) -> dict:
    """Pour quelques résultats, valeur et intervalle à 90 % (5e et 95e centiles) quand on retire les ménages avec remise."""
    n = len(poids)
    total = sum(res[v] for v in PERIMETRES["avec-famille"]["variables"])
    minima = sum(res[v] for v in PERIMETRES["minima-logement"]["variables"])
    plafond = 0.7 * SMIC_NET_2025 * 12 * np.maximum(pop.n_adultes, 1)
    i10 = 3   # scénario +10 % (HAUSSES_SMIC de main.py : 2,5 ; 5 ; 7,5 ; 10…)
    grandeurs = {
        "plafond 70 % avec famille (Md€)": np.maximum(total - plafond, 0.0),
        "plafond 70 % minima et logement (Md€)": np.maximum(minima - plafond, 0.0),
        "aides au logement ≤ 90 % du loyer (Md€)": np.maximum(res["aide_logement"] - 0.9 * pop.loyer * 12, 0.0),
        "impôt sur le revenu (Md€)": -res["impot_revenu_restant_a_payer"],
        "prime d'activité, SMIC +10 % (Md€)": scenarios_smic[i10]["ppa"] - res["ppa"],
    }
    rng = np.random.default_rng(graine)
    out = {}
    tir = [np.bincount(rng.integers(0, n, n), minlength=n) for _ in range(tirages)]
    for nom, x in grandeurs.items():
        v = poids * x / 1e9
        sims = np.array([float((t * v).sum()) for t in tir])
        out[nom] = {"valeur": round(float(v.sum()), 3), "bas": round(float(np.quantile(sims, 0.05)), 3),
                    "haut": round(float(np.quantile(sims, 0.95)), 3), "menagesConcernes": int((x != 0).sum())}
    return out


# ── Population ménage par ménage (onglet « Population » : grille type × décile, fiche d'un ménage) ──
TYPES_MENAGE = [
    ("seul-retraite", "Personne seule, retraitée"),
    ("seul-autre", "Personne seule, active ou autre"),
    ("couple-retraite", "Couple sans enfant, référence retraitée"),
    ("couple-actif", "Couple sans enfant, référence active ou autre"),
    ("couple-1", "Couple, 1 enfant mineur"),
    ("couple-2", "Couple, 2 enfants mineurs"),
    ("couple-3", "Couple, 3 enfants mineurs ou plus"),
    ("couple-majeurs", "Couple, enfants majeurs seulement"),
    ("isole-1", "Parent isolé, 1 enfant mineur"),
    ("isole-2", "Parent isolé, 2 enfants mineurs ou plus"),
    ("isole-majeurs", "Parent isolé, enfants majeurs seulement"),
]
ACTIVITES = ["actif", "chomeur", "retraite", "etudiant", "inactif"]
STATUTS_LOGEMENT = ["proprietaire", "locataire_hlm", "locataire_vide", "locataire_meuble", "loge_gratuitement"]
REGIONS = {"01": "Guadeloupe", "02": "Martinique", "03": "Guyane", "04": "La Réunion", "11": "Île-de-France", "24": "Centre-Val de Loire",
           "27": "Bourgogne-Franche-Comté", "28": "Normandie", "32": "Hauts-de-France", "44": "Grand Est", "52": "Pays de la Loire",
           "53": "Bretagne", "75": "Nouvelle-Aquitaine", "76": "Occitanie", "84": "Auvergne-Rhône-Alpes", "93": "Provence-Alpes-Côte d'Azur", "94": "Corse"}


def typologie(pop) -> np.ndarray:
    """Type de ménage en 11 catégories (indice dans TYPES_MENAGE) : type Insee, activité de la personne de référence,
    nombre d'enfants mineurs du noyau."""
    n = pop.n_menages
    premier = np.r_[True, pop.menage[1:] != pop.menage[:-1]]
    ref_retraite = np.zeros(n, bool); ref_retraite[pop.menage[premier]] = pop.activite[premier] == "retraite"
    t, k = pop.type_menage, pop.mineurs
    seul = np.isin(t, ["homme_seul", "femme_seule"])
    return np.select(
        [seul & ref_retraite, seul, (t == "couple_sans_enfant") & ref_retraite, t == "couple_sans_enfant",
         (t == "couple_avec_enfants") & (k == 1), (t == "couple_avec_enfants") & (k == 2), (t == "couple_avec_enfants") & (k >= 3),
         t == "couple_avec_enfants", (t == "monoparentale") & (k == 1), (t == "monoparentale") & (k >= 2)],
        list(range(10)), 10)


def menages_detail(pop, res: dict, poids: np.ndarray, dec: np.ndarray, niveau_vie: np.ndarray, region: np.ndarray, source_rp: dict,
                   avant_recours: dict) -> dict:
    """Une ligne par ménage (colonnes), une ligne par personne (colonnes, rangées par ménage : `debut` donne la première).
    Montants en euros par an, arrondis à l'euro. Revenus imputés : ce ne sont pas les revenus de ménages réels."""
    n = pop.n_menages
    premier_m = np.r_[True, pop.menage[1:] != pop.menage[:-1]]
    noyau = np.isin(pop.foyer, pop.foyer[premier_m])
    lien = np.where(premier_m, 0, np.where(~noyau, 3, np.where(pop.role == "enfant", 2, 1)))
    e = lambda x: [int(round(float(v))) for v in x]
    pf = sum(res[v] for v in ["af", "cf", "asf", "paje_base", "ars"])
    return {
        "id": "menages",
        "titre": "Ménages de la population (recensement 2021, revenus imputés, OpenFisca 2025)",
        "unites": {"montants": "€ par an (législation 2025)", "poids": "ménages représentés (après calage)", "poidsInitiaux": "ménages représentés (poids de sondage, avant calage)", "niveauVie": "€ par an et par unité de consommation"},
        "types": [{"id": i, "label": l} for i, l in TYPES_MENAGE],
        "activites": ACTIVITES, "statutsLogement": STATUTS_LOGEMENT, "liens": ["référence", "conjoint", "enfant", "adulte hébergé"],
        "regions": REGIONS,
        "poids": [round(float(w), 1) for w in poids],
        # Poids de sondage avant calage : la vérification (scripts/verifier_population.py) juge le modèle sans calage.
        "poidsInitiaux": [round(float(w), 1) for w in pop.poids],
        "decile": [int(d) for d in dec],
        "type": [int(t) for t in typologie(pop)],
        "region": [str(r) for r in region],
        "logement": [STATUTS_LOGEMENT.index(s) for s in pop.statut_logement],
        "loyer": e(pop.loyer * 12),
        "zoneApl": [int(str(z)[-1]) for z in pop.zone_apl],
        "foyers": [int(x) for x in np.bincount(pop.foyer_menage, minlength=n)],
        "niveauVie": e(niveau_vie),
        "revenuDisponible": e(res["revenu_disponible"]),
        # Revenus du patrimoine imputés (ERFS 2024, répartition supposée), avant prélèvements sociaux ; compris, nets, dans revenuDisponible.
        "patrimoine": e(pop.patrimoine),
        "impotRevenu": e(-res["impot_revenu_restant_a_payer"]),
        "rsa": e(res["rsa"]), "ppa": e(res["ppa"]),
        # Non-recours (tiré au sort aux taux DREES) : montant auquel le ménage aurait droit mais qu'il ne demande pas.
        "rsaNonDemande": e(avant_recours["rsa"] - res["rsa"]), "ppaNonDemandee": e(avant_recours["ppa"] - res["ppa"]), "aideLogement": e(res["aide_logement"]), "aah": e(res["aah"]), "prestationsFamiliales": e(pf),
        "debut": [int(i) for i in np.flatnonzero(premier_m)],
        "personnes": {
            "lien": [int(x) for x in lien], "age": [int(a) for a in pop.age], "sexe": [int(s) for s in pop.sexe],
            "activite": [ACTIVITES.index(a) for a in pop.activite], "public": [int(x) for x in pop.public],
            "salaire": e(pop.salaire_brut * 12), "pension": e(pop.retraite_brute * 12), "chomage": e(pop.chomage_brut * 12),
            "independant": e(pop.revenu_independant), "quotite": [round(float(q), 2) for q in pop.quotite],
        },
        "sources": [source_rp, {"titre": "OpenFisca-France, législation 2025 : prestations, impôt sur le revenu et revenu disponible de chaque ménage", "url": "https://github.com/openfisca/openfisca-france"}],
    }


def controle_loyers(pop, res: dict, poids: np.ndarray, uc: np.ndarray, cibles: dict) -> dict:
    """Loyers rapportés aux revenus des locataires, par parc et quartile de revenu par UC (rapport des sommes), comparés à
    l'Insee (Insee Première n° 2128, enquête Logement 2023-2024). Revenu Insee ≈ revenu disponible hors aides au logement
    × le rapport publié entre les deux (tableau complémentaire 6). Diagnostic : rien n'est calé dessus, sauf le niveau
    d'ensemble du privé (coefficient prive_en_place_hors_charges de population.py)."""
    loyer = pop.loyer * 12
    rev = res["revenu_disponible"] - res["aide_logement"]
    rang = rev / uc
    # Champ Insee : hors ménages dont la personne de référence est étudiante, hors revenus négatifs ou nuls.
    premier = np.r_[True, pop.menage[1:] != pop.menage[:-1]]
    champ = (pop.activite[premier] != "etudiant") & (rev > 0)
    o = np.argsort(rang[champ]); cw = np.cumsum(poids[champ][o]) / poids[champ].sum()
    bornes = [rang[champ][o][np.searchsorted(cw, q)] for q in (0.25, 0.5, 0.75)]
    quart = np.searchsorted(bornes, rang, side="right")
    out = {}
    for parc, st in (("social", ["locataire_hlm"]), ("prive", ["locataire_vide", "locataire_meuble"])):
        m = np.isin(pop.statut_logement, st) & champ
        r = np.array(cibles["revenuSurRevenuDisponible"][parc])[quart] * rev
        par_q = [round(float(100 * (poids * loyer)[m & (quart == q)].sum() / (poids * r)[m & (quart == q)].sum()), 1) for q in range(4)]
        ens = round(float(100 * (poids * loyer)[m].sum() / (poids * r)[m].sum()), 1)
        au_dela = round(float(poids[m & (loyer > res["revenu_disponible"])].sum() / poids[m].sum()), 3)
        moyen = round(float((poids * loyer)[m].sum() / poids[m].sum() / 12))
        out[parc] = {"parQuartile": par_q, "ensemble": ens, "cibleParQuartile": cibles["loyersSurRevenus"][parc],
                     "cibleEnsemble": cibles["loyersSurRevenusEnsemble"][parc], "partLoyerSuperieurAuRevenu": au_dela,
                     "loyerMoyenMensuel": moyen}
    return out
