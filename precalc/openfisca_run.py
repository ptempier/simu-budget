"""Calcul OpenFisca par lots de ménages, avec cache SQLite.

Clé du cache : (version de la population, version d'openfisca-france, année, variable, lot).
Un résultat déjà calculé n'est jamais recalculé : relancer l'export après une modification de
leviers.py ou export.py est instantané. Les lots bornent la mémoire (~2 500 ménages par simulation).
Les lots manquants sont calculés en parallèle (PRECALC_PROCESSUS processus, 8 par défaut ; 1 = à la suite) ; chaque
processus garde son système socio-fiscal OpenFisca d'un appel à l'autre. Le cache n'est écrit que par le processus principal.
"""
from __future__ import annotations
import atexit, hashlib, importlib.metadata as md, multiprocessing as mp, os, pathlib, sqlite3, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from population import ANNEE, Population

# Montants annuels par ménage (sommes des familles et foyers fiscaux du ménage) : prestations, puis revenu disponible
# (niveau de vie, déciles) et impôt sur le revenu (+ = remboursement, convention OpenFisca).
VARIABLES = ["rsa", "ppa", "aide_logement", "af", "cf", "asf", "paje_base", "ars", "revenu_disponible", "impot_revenu_restant_a_payer", "aah"]
# Foyers fiscaux pour le barème de l'IR du moteur (nombre de parts) et revenus imposables, CSG des pensions (par personne).
VARIABLES_FISCALES = ["nbptr", "impot_revenu_restant_a_payer", "rpns_imposables", "salaire_imposable", "chomage_imposable", "retraite_imposable", "retraite_brute", "csg_deductible_retraite"]
# Cotisations, CSG et allègements par salarié (individu) : coût de la hausse du SMIC pour les administrations publiques.
# cotisations_employeur et cotisations_salariales sont négatives (prélevées) ; allegement_general est positif.
VARIABLES_EMPLOI = ["allegement_general", "cotisations_employeur", "cotisations_salariales", "csg_deductible_salaire", "csg_imposable_salaire", "crds_salaire"]
TAILLE_LOT = 2500
PROCESSUS = max(1, int(os.environ.get("PRECALC_PROCESSUS", "8")))
# Le code de calcul entre dans la clé du cache : une correction (ex. RFR ci-dessous) invalide les anciens résultats.
VERSION_CALCUL = hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest()[:8]


def version_openfisca() -> str:
    return md.version("openfisca-france")


class Cache:
    def __init__(self, chemin: str):
        self.db = sqlite3.connect(chemin)
        self.db.execute("""CREATE TABLE IF NOT EXISTS resultat (
            population TEXT, openfisca TEXT, annee INT, variable TEXT, lot INT, n INT, valeurs BLOB,
            secondes REAL, PRIMARY KEY (population, openfisca, annee, variable, lot))""")

    def lire(self, pop: str, of: str, annee: int, variable: str, lot: int):
        r = self.db.execute("SELECT valeurs FROM resultat WHERE population=? AND openfisca=? AND annee=? AND variable=? AND lot=?",
                            (pop, of, annee, variable, lot)).fetchone()
        return None if r is None else np.frombuffer(r[0], dtype=np.float64)

    def ecrire(self, pop, of, annee, variable, lot, valeurs: np.ndarray, secondes: float):
        self.db.execute("INSERT OR REPLACE INTO resultat VALUES (?,?,?,?,?,?,?,?)",
                        (pop, of, annee, variable, lot, len(valeurs), valeurs.astype(np.float64).tobytes(), secondes))
        self.db.commit()


def _simulation(tbs, pop: Population, rfr: np.ndarray | None = None):
    from openfisca_core.simulation_builder import SimulationBuilder
    n, p = pop.n_menages, len(pop.menage)
    ids = [f"i{k}" for k in range(p)]
    grp = [f"m{k}" for k in range(n)]
    fgrp = [f"f{k}" for k in range(pop.n_foyers)]
    sb = SimulationBuilder()
    sb.create_entities(tbs)
    sb.declare_person_entity("individu", ids)
    # Une famille et un foyer fiscal par foyer (noyau du ménage, ou adulte hébergé), un ménage par logement.
    # Sous-rôles explicites : famille.demandeur, foyer_fiscal.declarant_principal… ne voient pas le rôle générique.
    # Personnes rangées par foyer, la personne de référence du ménage en tête du premier foyer (le noyau).
    premier_f = np.r_[True, pop.foyer[1:] != pop.foyer[:-1]]
    premier_m = np.r_[True, pop.menage[1:] != pop.menage[:-1]]
    noyau = np.zeros(p, bool)
    noyau[np.isin(pop.foyer, pop.foyer[premier_m])] = True
    roles_fam = np.where(pop.role == "enfant", "enfant", np.where(premier_f, "demandeur", "conjoint"))
    roles_ff = np.where(pop.role == "enfant", "personne_a_charge", np.where(premier_f, "declarant_principal", "conjoint"))
    roles_men = np.where(premier_m, "personne_de_reference", np.where(~noyau, "autre", np.where(pop.role == "enfant", "enfant", "conjoint")))
    for cle, roles, ids_g, rattache in (("famille", roles_fam, fgrp, pop.foyer), ("foyer_fiscal", roles_ff, fgrp, pop.foyer),
                                        ("menage", roles_men, grp, pop.menage)):
        ent = sb.declare_entity(cle, ids_g)
        sb.join_with_persons(ent, [ids_g[m] for m in rattache], list(roles))
    sim = sb.build(tbs)

    naissance = np.array([f"{ANNEE - a}-06-15" for a in pop.age], dtype="datetime64[D]")
    sim.set_input("date_naissance", "ETERNITY", naissance)
    for an in (ANNEE - 2, ANNEE - 1, ANNEE):   # les aides au logement remontent jusqu à n-2 (ressources glissantes)
        for mois in range(1, 13):
            per = f"{an}-{mois:02d}"
            sim.set_input("salaire_de_base", per, pop.salaire_brut)
            # Temps partiel : le SMIC de référence des allègements est proratisé selon les heures payées.
            sim.set_input("contrat_de_travail", per, np.where((pop.quotite > 0) & (pop.quotite < 0.999), "temps_partiel", "temps_plein"))
            sim.set_input("heures_remunerees_volume", per, 151.67 * np.where(pop.quotite > 0, pop.quotite, 1.0))
            sim.set_input("chomage_brut", per, pop.chomage_brut)
            sim.set_input("retraite_brute", per, pop.retraite_brute)
            sim.set_input("pensions_alimentaires_percues", per, pop.pension_alimentaire)
            sim.set_input("activite", per, pop.activite)
            # Public : contractuels (cotisations du privé, sans allègements généraux) ; titulaires non distingués (à vérifier).
            sim.set_input("categorie_salarie", per, np.where(pop.public, "public_non_titulaire", np.where(pop.cadre, "prive_cadre", "prive_non_cadre")))
            sim.set_input("statut_occupation_logement", per, pop.statut_logement)
            sim.set_input("loyer", per, pop.loyer)
            sim.set_input("zone_apl", per, pop.zone_apl)
            sim.set_input("handicap", per, pop.handicap)
            sim.set_input("taux_incapacite", per, np.where(pop.handicap, 0.8, 0.0))
    for an in (ANNEE - 2, ANNEE - 1, ANNEE):   # indépendants : bénéfices imposables (régime réel, BIC)
        sim.set_input("abic_impn", str(an), pop.revenu_independant)
    if rfr is not None:   # RFR de n-2 et n-1 fixé : sinon la CSG sur les pensions, qui en dépend, boucle et tombe à 0
        for an in (ANNEE - 2, ANNEE - 1):
            sim.set_input("rfr", str(an), rfr)
    return sim


def _simulation_rfr(tbs, pop: Population, journal):
    """Revenus supposés stables : RFR de n-2 = RFR calculé de l'année, par itérations (2 ou 3 suffisent). Quelques retraités
    proches d'un seuil de taux de CSG n'ont pas de point fixe (le taux dépend du RFR, la CSG déductible le modifie) : leur
    RFR alterne entre deux valeurs ; dès que ce cycle apparaît, on retient la plus basse des deux."""
    rfr = np.asarray(_simulation(tbs, pop).calculate("rfr", str(ANNEE)), dtype=np.float64)
    precedent = None
    for k in range(4):
        sim = _simulation(tbs, pop, rfr)
        nouveau = np.asarray(sim.calculate("rfr", str(ANNEE)), dtype=np.float64)
        ecart = np.abs(nouveau - rfr)
        if ecart.max() < 1:
            return sim
        del sim
        if precedent is not None:
            cycle = (ecart >= 1) & (np.abs(nouveau - precedent) < 1)
            if cycle.sum() == (ecart >= 1).sum():
                journal(f"  RFR : {int(cycle.sum())} foyers alternent entre deux valeurs (seuil de CSG) : la plus basse est retenue")
                return _simulation(tbs, pop, np.minimum(rfr, nouveau))
        precedent, rfr = rfr, nouveau
    journal(f"  RFR : écart résiduel {ecart.max():.0f} € après itérations")
    return _simulation(tbs, pop, rfr)


_SYSTEME: dict = {}     # par processus : hausse du SMIC -> système socio-fiscal (le dernier seulement)
_POOL = None


def _systeme(hausse_smic: float):
    if hausse_smic not in _SYSTEME:
        _SYSTEME.clear()                    # un seul système en mémoire par processus
        from openfisca_france import CountryTaxBenefitSystem
        tbs = CountryTaxBenefitSystem()
        if hausse_smic:
            relever_smic(tbs, hausse_smic)
        _SYSTEME[hausse_smic] = tbs
    return _SYSTEME[hausse_smic]


def _calculer_lot(sous_pop: Population, hausse_smic: float, variables: list[str]):
    """Un lot : (valeurs et durée par variable, messages, durée totale)."""
    tbs = _systeme(hausse_smic)
    messages = []
    t0 = time.perf_counter()
    sim = _simulation_rfr(tbs, sous_pop, messages.append)
    vals = {}
    for v in variables:
        t = time.perf_counter()
        periode = tbs.variables[v].definition_period
        val = sim.calculate(v, str(ANNEE)) if str(periode) == "year" else sim.calculate_add(v, str(ANNEE))
        vals[v] = (np.asarray(val, dtype=np.float64), time.perf_counter() - t)
    del sim
    return vals, messages, time.perf_counter() - t0


def _pool():
    global _POOL
    if _POOL is None:
        _POOL = ProcessPoolExecutor(PROCESSUS, mp_context=mp.get_context("fork"))
        atexit.register(_POOL.shutdown)
    return _POOL


def calculer(pop: Population, version_pop: str, cache: Cache, journal=print, variables: list[str] = VARIABLES, hausse_smic: float = 0.0,
             par_foyer: bool = False) -> dict[str, np.ndarray]:
    """Montants annuels de chaque variable (lit le cache, calcule le manquant) : un par ménage (famille, foyer, ménage :
    une entité par ménage ici) ou un par personne pour les variables individuelles."""
    of = f"{version_openfisca()}+{VERSION_CALCUL}"
    lots = [(d, min(d + TAILLE_LOT, pop.n_menages)) for d in range(0, pop.n_menages, TAILLE_LOT)]
    manquants = {k: [v for v in variables if cache.lire(version_pop, of, ANNEE, v, k) is None] for k in range(len(lots))}
    a_faire = [k for k in range(len(lots)) if manquants[k]]
    if PROCESSUS > 1 and len(a_faire) > 1:
        futurs = {k: _pool().submit(_calculer_lot, pop.lot(*lots[k]), hausse_smic, manquants[k]) for k in a_faire}
        resultats = (futurs[k].result() for k in a_faire)
    else:
        resultats = (_calculer_lot(pop.lot(*lots[k]), hausse_smic, manquants[k]) for k in a_faire)
    for k, (vals, messages, duree) in zip(a_faire, resultats):
        for m in messages:
            journal(m)
        for v, (val, secondes) in vals.items():
            cache.ecrire(version_pop, of, ANNEE, v, k, val, secondes)
        d, f = lots[k]
        journal(f"  lot {k + 1}/{len(lots)} ({f - d} ménages) : {', '.join(manquants[k])} en {duree:.1f} s")
    for k in range(len(lots)):
        if not manquants[k]:
            journal(f"  lot {k + 1}/{len(lots)} : cache")
    out = {v: [cache.lire(version_pop, of, ANNEE, v, k) for k in range(len(lots))] for v in variables}
    brut = {v: np.concatenate(x) for v, x in out.items()}
    if par_foyer:
        return brut
    res = par_menage(pop, brut)
    if "aah" in res and len(res["aah"]) == len(pop.menage) != pop.n_menages:   # AAH individuelle : somme et effectif par ménage
        res["aah_n"] = np.bincount(pop.menage, weights=(res["aah"] > 0).astype(float), minlength=pop.n_menages)
        res["aah"] = np.bincount(pop.menage, weights=res["aah"], minlength=pop.n_menages)
    return res


def par_menage(pop: Population, res: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
    """Variables des familles et foyers fiscaux sommées par ménage (individus et ménages inchangés). Une aide au
    logement par logement : celle de la famille du noyau ; les familles hébergées n'en reçoivent pas (loyer non partagé)."""
    nf = pop.n_foyers
    noyau_f = np.r_[True, pop.foyer_menage[1:] != pop.foyer_menage[:-1]]
    out = {}
    for v, x in res.items():
        if len(x) == nf and nf != pop.n_menages and nf != len(pop.menage):
            if v == "aide_logement":
                x = np.where(noyau_f, x, 0.0)
            x = np.bincount(pop.foyer_menage, weights=x, minlength=pop.n_menages)
        out[v] = x
    return out


def relever_smic(tbs, hausse: float) -> None:
    """Relève le SMIC de l'année (horaire et mensuel) : allègements, proratisations et bonification de la prime
    d'activité suivent le nouveau SMIC, comme le prévoit la loi. `version_pop` doit déjà distinguer le scénario."""
    from openfisca_core import periods
    smic = tbs.parameters.marche_travail.salaire_minimum.smic
    for nom in ("smic_b_horaire", "smic_b_mensuel"):
        node = getattr(smic, nom)
        node.update(period=periods.period(f"year:{ANNEE}"), value=round(float(node(f"{ANNEE}-01-01")) * (1 + hausse), 4))
