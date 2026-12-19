"""Population de ménages pondérés tirés du recensement (Insee, RP 2021, fichier détail), revenus imputés.

Structure : les ménages, leurs membres, l'âge, le sexe, l'activité, le statut d'emploi (salarié, indépendant, CDD, apprenti),
le temps partiel, le secteur d'activité, la catégorie sociale et le logement (propriétaire, HLM, locataire, meublé) viennent
du recensement (donnees/rp2021_menages.csv.gz, voir scripts/extrait_rp.py). Le recensement ne donne aucun revenu : salaires,
revenus des indépendants, pensions, allocations chômage, loyers et zone APL sont imputés à partir de distributions publiées
(sources ci-dessous) ou d'hypothèses marquées « à vérifier », puis rattrapés par le calage (calage.py).

Familles et foyers fiscaux : le noyau du ménage (personne de référence, conjoint, enfants de moins de 25 ans) forme une famille
et un foyer fiscal ; chaque autre adulte (enfant de 25 ans ou plus, ascendant, ami, pensionnaire) forme les siens, comme
le prévoient le RSA, la prime d'activité et l'impôt sur le revenu. Un logement, un loyer, une aide au logement : ceux du noyau (aide des autres familles du ménage mise à zéro).

Tout est déterministe (graine fixe) : la version de la population est le hachage des paramètres, de l'échantillon et du code.
"""
from __future__ import annotations
import csv, gzip, hashlib, json, pathlib
from dataclasses import dataclass, replace
import numpy as np

ANNEE = 2025
FICHIER_RP = pathlib.Path(__file__).parent / "donnees" / "rp2021_menages.csv.gz"
FICHIER_LOYERS = pathlib.Path(__file__).parent / "donnees" / "loyers.json"   # scripts/loyers.py (service loyers)
SOURCE_RP = {"titre": "Insee, recensement de la population 2021, fichier détail « Individus localisés à la région » (ménages tirés au sort, voir scripts/extrait_rp.py)",
             "url": "https://www.insee.fr/fr/statistiques/8205946"}

# Marges de calage publiées par l'Insee (types de ménages, statut d'occupation, emploi, fonction publique, SMIC) :
# donnees/cibles_calage.json, téléchargé et lu par scripts/cibles_calage.py.
CALAGE = json.loads((pathlib.Path(__file__).parent / "donnees" / "cibles_calage.json").read_text(encoding="utf-8"))
# Ménages par type (recensement, en milliers) ; les ménages complexes sont répartis au prorata (voir main.py).
MENAGES_INSEE = {k: v for k, v in CALAGE["menages"]["types"].items() if k != "complexes"}
MENAGES_TOTAL = CALAGE["menages"]["total"]

# Salaires du secteur privé en 2023 (Insee Première n° 2020, https://www.insee.fr/fr/statistiques/8270416).
# Figure 3 : déciles du salaire mensuel net en EQTP ; bornes 0 et 100 % : hypothèses (SMIC net, plafond).
QUANTILES_SALAIRE_NET_2023 = [
    (0.0, 1383.0), (0.1, 1512.0), (0.2, 1671.0), (0.3, 1821.0), (0.4, 1988.0), (0.5, 2183.0), (0.6, 2432.0),
    (0.7, 2769.0), (0.8, 3281.0), (0.9, 4302.0), (0.95, 5562.0), (0.99, 10222.0), (1.0, 20000.0),
]
# Figure 1 : salaires mensuels moyens en EQTP par catégorie sociale (brut, net) et part des effectifs EQTP (%).
SALAIRES_CS_2023 = {"3": (6132.0, 4573.0, 23.4), "4": (3519.0, 2656.0, 20.4), "5": (2551.0, 1959.0, 26.9), "6": (2638.0, 2031.0, 29.3)}
# Salaires par profession : base tous salariés 2023 de l'Insee (fichier détail « Salariés »), cellules de donneurs préparées par
# scripts/salaires_bts.py dans donnees/salaires_bts.json.gz ; voir salaires_salaries. Les tranches de salaire net annuel
# s'arrêtent à 50 000 € et plus : au-delà, loi de Pareto dont le paramètre vient des 95e et 99e centiles de la figure 3
# ci-dessus (salaire net EQTP du privé ; même pente supposée pour les salaires annuels de tous les salariés : à vérifier).
FICHIER_SALAIRES_BTS = pathlib.Path(__file__).parent / "donnees" / "salaires_bts.json.gz"
# Revenus du patrimoine : montant moyen par ménage selon l'âge de la personne de référence (Insee, ERFS 2024, tableaux T03 et
# TRD04 ; scripts/patrimoine_erfs.py, donnees/patrimoine_erfs.json) ; voir patrimoine_menages.
FICHIER_PATRIMOINE = pathlib.Path(__file__).parent / "donnees" / "patrimoine_erfs.json"
# Prélèvements sociaux sur les revenus du patrimoine et de placement, législation 2025 : 17,2 % (CSG 9,2 %, CRDS 0,5 %,
# prélèvement de solidarité 7,5 %). Appliqués à tous les revenus du patrimoine imputés (les livrets réglementés en sont
# exonérés, l'impôt sur le revenu de ces revenus n'est pas retiré : approximation, à vérifier).
TAUX_PRELEVEMENTS_PATRIMOINE = 0.172
# Indépendants : revenus par secteur, micro-entrepreneurs, ancienneté (Insee Première n° 2012, revenus 2022), lus par
# scripts/non_salaries.py dans donnees/non_salaries.json ; voir revenus_independants.
FICHIER_NON_SALARIES = pathlib.Path(__file__).parent / "donnees" / "non_salaries.json"
# Même publication (texte) : à secteur identique, les femmes gagnent 31 % de moins que les hommes (non-salariés classiques),
# 13 % de moins (micro-entrepreneurs) ; part des femmes parmi les classiques : 37,4 % (tableau complémentaire 3).
ECART_FEMMES_NON_SALARIES = {"classiques": 0.31, "micro": 0.13, "partFemmesClassiques": 0.374}
# Statut d'occupation des résidences principales, même année que les ménages (Insee-SDES), en % (marges de calage).
STATUT_OCCUPATION = CALAGE["statutOccupation"]["parts"]
# Chiffres DREES recopiés des publications, avec leur source : donnees/cibles_drees.json (retraites, minima sociaux, non-recours).
FICHIER_DREES = pathlib.Path(__file__).parent / "donnees" / "cibles_drees.json"
DREES = json.loads(FICHIER_DREES.read_text(encoding="utf-8"))
# Pensions (DREES, Les retraités et les retraites, édition 2025, fiche 05) : pension totale brute mensuelle moyenne fin 2023 ;
# fin 2020 : pension de droit direct moyenne, part à 1 000 € ou moins et au-dessus de 3 000 €.
# Assurance chômage (Unédic, 4e trimestre 2025 ; CAE, allocations 2025) : donnees/cibles_chomage.json.
CHOMAGE = json.loads((pathlib.Path(__file__).parent / "donnees" / "cibles_chomage.json").read_text(encoding="utf-8"))
PENSION_TOTALE_2023 = {s: DREES["retraites"]["pensionTotale2023"][s] for s in ("femmes", "hommes")}
DISTRIBUTION_PENSIONS_2020 = {s: (d["moyenne"], d["partMoins1000"], d["partPlus3000"])
                              for s, d in ((s, DREES["retraites"]["distributionPensions2020"][s]) for s in ("femmes", "hommes"))}
# Apprentis : salaire minimum légal de première année en % du SMIC selon l'âge (Code du travail, art. D6222-26).
APPRENTIS_PART_SMIC = [(18, 0.27), (21, 0.43), (26, 0.53), (200, 1.00)]

# Hypothèses (à vérifier) : corrigées en partie par le calage.
HYP = {
    "smic_brut": 1801.8, "evolution_salaires_2023_2025": 1.04, "evolution_revenus_2022_2025": 1.05,
    # Indépendants (voir revenus_independants) : ancienneté tirée uniformément entre 0 et (âge − 20) ans, au plus 45 ;
    # part de micro-entrepreneurs des professions où l'Insee la juge non significative ; revenu au plus bas (u = 0) en part
    # du 1er décile ; aides familiaux (conjoints collaborateurs) sans revenu propre.
    "anciennete_debut_age": 20, "part_micro_ns": 0.05, "plancher_sur_d1": 0.1,
    # Salariés du public selon le secteur (NA38) ; le calage ramène l'effectif aux 5,5 M d'agents civils (Insee).
    "part_public": {"OZ": 0.95, "PZ": 0.80, "QA": 0.70, "QB": 0.30},
    # Allocations chômage (voir allocations_chomage) : part des chômeurs (BIT, après reclassement) indemnisés et part des
    # salariés payés moins d'un SMIC dans l'année qui cumulent salaire et allocation (activité réduite). Déduites, avant
    # calage, des 2,7 M d'indemnisés de l'Unédic dont 32 % en activité (part tirée des montants moyens : voir
    # verifier_population.py) : 1,84 M de chômeurs indemnisés sur 2,45 M, 0,86 M sur 4,2 M de salariés sous un SMIC annuel.
    # Dispersion log-normale des montants : ajustée sur la répartition Unédic (54 % sous 1 000 € nets, 7 % au-dessus
    # de 2 000 €) ; 0,45 donne 56 % et 5 %.
    "chomage_part_chomeurs": 0.75, "chomage_part_activite_reduite": 0.21, "chomage_sigma": 0.45,
    "revalorisation_pensions_2023_2025": 1.06,   # revalorisations de fin 2023 à 2025, base et complémentaires confondues (à vérifier)
    # Loyers (voir loyers_menages) : surface tirée uniformément dans la tranche du recensement (bornes extrêmes : hypothèses),
    # loyer au m² du département (RPLS pour le social ; Carte des loyers pour le privé : loyers d'annonce charges comprises,
    # dont seule la géographie est gardée), dispersion log-normale liée au rang de revenu du ménage. Niveau du privé : calé sur
    # le compte du logement (loyers réels des locataires moins ceux du social, par logement loué du secteur libre), qui ne
    # dépend pas des revenus imputés. Corrélation et dispersion (grille du 15/12/2026, hypothèses) : un lien faible, car la
    # DREES (Minima sociaux, édition 2024, fiche 13) montre que les ménages modestes ne paient pas des loyers beaucoup plus
    # bas (« les écarts de revenus contribuent le plus aux différences de taux d'efforts bruts ») ; un lien fort (0,7)
    # reproduisait les taux d'effort de l'Insee mais donnait des loyers trop bas aux ménages pauvres (aides au logement
    # avant calage 10,5 Md€, aide > 90 % du loyer pour 1,25 M de foyers).
    "surface_tranches": [[14, 30], [30, 40], [40, 60], [60, 80], [80, 100], [100, 120], [120, 170]],
    "sigma_loyer": 0.3, "correlation_loyer_revenu": 0.3,
    # Zone APL : Paris et petite couronne en zone 1 ; grande couronne en zone 1 avec cette probabilité, sinon zone 2 ;
    # ailleurs, zone 2 avec cette probabilité, sinon zone 3 (communes de plus ou moins 100 000 habitants : non fourni par le RP).
    "zone1_grande_couronne": 0.75, "zone2_province": 0.42,
    # Revenus du patrimoine (voir patrimoine_menages) : moyenne par tranche d'âge publiée (ERFS 2024) ; répartition entre
    # ménages d'une même tranche : loi log-normale (dispersion sigma) prolongée au-delà du quantile « debut_pareto » par une
    # loi de Pareto (paramètre alpha), liée au rang de revenu du ménage (corrélation). Corrélation et alpha sont ajustés dans
    # le précalcul (caler_patrimoine) sur Filosofi 2021 ; les valeurs ci-dessous ne servent qu'avant ce calage. Sigma, le
    # début de la loi de Pareto et le facteur des propriétaires restent des hypothèses (à vérifier).
    "sigma_patrimoine": 1.5, "correlation_patrimoine_revenu": 0.5, "alpha_patrimoine": 1.5,
    "patrimoine_debut_pareto": 0.95, "facteur_patrimoine_proprietaire": 2.0,
    # AAH : personnes de 20 à 64 ans déclarées en situation de handicap (taux d'incapacité de 80 %), tirées selon leur
    # situation au recensement (hypothèses, à vérifier) ; OpenFisca calcule l'allocation (ressources, déconjugalisation) et
    # le calage aligne effectifs et dépenses sur la DREES (donnees/cibles_drees.json, fin 2025).
    "aah_part_autres_inactifs": 0.42, "aah_part_au_foyer": 0.08, "aah_part_chomeurs": 0.03, "aah_part_actifs": 0.025,
    "pension_alimentaire_part": 0.72, "pension_alimentaire_enfant": 190.0,   # parents isolés : part qui la perçoit, €/enfant/mois
}
GRAINE = 20251213
NET_SUR_BRUT_INDEPENDANTS = 1.0   # revenu des indépendants : déjà net de cotisations (définition Insee), déclaré tel quel


@dataclass
class Population:
    n_menages: int
    type_menage: np.ndarray          # str, par ménage
    mineurs: np.ndarray              # nombre d enfants de moins de 18 ans du noyau
    poids: np.ndarray                # poids initiaux (avant calage)
    statut_logement: np.ndarray      # str, valeurs de statut_occupation_logement (par ménage)
    loyer: np.ndarray                # € / mois, par ménage
    zone_apl: np.ndarray             # str, par ménage
    foyer_menage: np.ndarray         # ménage de chaque foyer (famille et foyer fiscal)
    patrimoine: np.ndarray           # revenus du patrimoine du ménage, € / an avant prélèvements (hors OpenFisca)
    age_reference: np.ndarray        # âge de la personne de référence, par ménage
    # personnes
    menage: np.ndarray               # indice du ménage de chaque personne
    foyer: np.ndarray                # indice du foyer de chaque personne
    role: np.ndarray                 # "parent" | "enfant" (dans son foyer)
    age: np.ndarray
    sexe: np.ndarray                 # 1 homme, 2 femme
    activite: np.ndarray             # actif | chomeur | etudiant | retraite | inactif
    salaire_brut: np.ndarray         # € / mois
    chomage_brut: np.ndarray
    retraite_brute: np.ndarray
    revenu_independant: np.ndarray   # € / an (bénéfices imposables)
    pension_alimentaire: np.ndarray  # perçue, € / mois
    quotite: np.ndarray              # salariés : fraction d'un temps plein sur l'année (0 sinon) ; salaire / quotité = salaire EQTP
    public: np.ndarray               # salarié du public (bool)
    cadre: np.ndarray                # cadre (CS 3, bool)
    handicap: np.ndarray             # en situation de handicap, taux d'incapacité de 80 % (bool) : AAH
    colocataire: np.ndarray          # ami, pensionnaire ou sous-locataire hors noyau (bool) : paie sa part du loyer

    @property
    def n_foyers(self) -> int:
        return len(self.foyer_menage)

    @property
    def n_adultes(self) -> np.ndarray:
        return np.bincount(self.menage[self.role == "parent"], minlength=self.n_menages)

    def lot(self, debut: int, fin: int) -> "Population":
        """Sous-population des ménages [debut, fin[, indices renumérotés (personnes et foyers rangés par ménage)."""
        m = (self.menage >= debut) & (self.menage < fin)
        fm = (self.foyer_menage >= debut) & (self.foyer_menage < fin)
        f0 = int(np.flatnonzero(fm)[0]) if fm.any() else 0
        sl = slice(debut, fin)
        perso = {k: getattr(self, k)[m] for k in PERSONNES}
        perso["menage"] = self.menage[m] - debut
        perso["foyer"] = self.foyer[m] - f0
        return Population(fin - debut, self.type_menage[sl], self.mineurs[sl], self.poids[sl], self.statut_logement[sl], self.loyer[sl],
                          self.zone_apl[sl], self.foyer_menage[fm] - debut, self.patrimoine[sl], self.age_reference[sl], **perso)

    @property
    def au_smic(self) -> np.ndarray:
        """Salariés du privé payés au SMIC horaire (salaire EQTP au plus 0,1 % au-dessus)."""
        eqtp = np.where(self.quotite > 0, self.salaire_brut / np.maximum(self.quotite, 1e-9), np.inf)
        return (eqtp <= HYP["smic_brut"] * 1.001) & ~self.public

    def avec_smic(self, hausse: float) -> "Population":
        """Salaires après une hausse du SMIC de `hausse` (fraction) : tout salaire horaire sous le nouveau SMIC y est
        porté, à quotité inchangée (public compris : le minimum de traitement suit le SMIC). Hypothèse : pas de diffusion
        aux salaires supérieurs, pas d'effet sur l'emploi. Les apprentis gardent leur pourcentage du SMIC, relevé d'autant."""
        smic = HYP["smic_brut"] * (1 + hausse)
        eqtp = np.where(self.quotite > 0, self.salaire_brut / np.maximum(self.quotite, 1e-9), 0.0)
        sal = np.where((self.quotite > 0) & (eqtp < smic), smic * self.quotite, self.salaire_brut)
        return replace(self, salaire_brut=sal)


PERSONNES = ["menage", "foyer", "role", "age", "sexe", "activite", "salaire_brut", "chomage_brut", "retraite_brute", "revenu_independant",
             "pension_alimentaire", "quotite", "public", "cadre", "handicap", "colocataire"]


def version(n: int) -> str:
    code = (pathlib.Path(__file__).read_bytes() + FICHIER_RP.read_bytes() + FICHIER_LOYERS.read_bytes() + FICHIER_NON_SALARIES.read_bytes()
            + FICHIER_SALAIRES_BTS.read_bytes() + FICHIER_PATRIMOINE.read_bytes())
    h = hashlib.sha256(code + json.dumps([n, GRAINE, HYP, MENAGES_INSEE, QUANTILES_SALAIRE_NET_2023, SALAIRES_CS_2023,
                                          STATUT_OCCUPATION, PENSION_TOTALE_2023, DISTRIBUTION_PENSIONS_2020,
                                          ECART_FEMMES_NON_SALARIES], sort_keys=True).encode())
    return h.hexdigest()[:12]


def lire_rp(n: int) -> dict[str, np.ndarray]:
    """Les n premiers ménages de l'échantillon (chacun d'eux en est un tirage de taille n)."""
    with gzip.open(FICHIER_RP, "rt", newline="") as f:
        r = list(csv.DictReader(f))
    r = [x for x in r if int(x["menage"]) < n]
    if not r or int(r[-1]["menage"]) != n - 1:
        raise SystemExit(f"L'échantillon {FICHIER_RP.name} compte moins de {n} ménages : relancer scripts/extrait_rp.py.")
    return {k: np.array([x[k] for x in r]) for k in r[0]}


def pareto_salaires() -> float:
    """Paramètre de la loi de Pareto du haut des salaires, tiré des 95e et 99e centiles publiés (figure 3, Insee Première n° 2020)."""
    q = dict(QUANTILES_SALAIRE_NET_2023)
    return float(np.log(0.05 / 0.01) / np.log(q[0.99] / q[0.95]))


def salaires_salaries(rng, salarie, prof, public, empl, tp, sexe, age) -> tuple[np.ndarray, np.ndarray]:
    """Salaire net annuel 2023 et quotité de chaque salarié : « donneur » tiré dans la base tous salariés 2023 (Insee), dans la
    cellule la plus fine qui a assez de donneurs (profession, public, contrat, temps partiel, sexe, âge ; voir
    scripts/salaires_bts.py). Le donneur donne une tranche de salaire (tirage uniforme dedans ; Pareto au-delà de 50 000 €) et
    une classe de quotité (heures de l'année / temps plein ; tirage uniforme dans le dixième, 1 pour un temps plein)."""
    b = json.loads(gzip.decompress(FICHIER_SALAIRES_BTS.read_bytes()))
    cel, bornes, ages = b["cellules"], b["bornesTranches"], b["agesTranches"]
    p = len(salarie)
    prof = np.char.upper(prof.astype(str))
    pub = np.where(public, "1", "0")
    contrat = np.select([empl == "11", np.isin(empl, ["12", "13", "14", "15"])], ["app", "court"], "long")
    tpc = np.where(tp == "2", "P", "C")
    agec = np.searchsorted(ages, age, side="right").astype(str)
    sx = sexe.astype(str)
    cles = [
        lambda i: f"1|{prof[i]}|{pub[i]}|{contrat[i]}|{tpc[i]}|{sx[i]}|{agec[i]}",
        lambda i: f"2|{prof[i]}|{pub[i]}|{contrat[i]}|{tpc[i]}",
        lambda i: f"3|{prof[i]}|{contrat[i]}|{tpc[i]}",
        lambda i: f"4|{prof[i][:3]}|{contrat[i]}|{tpc[i]}",
        lambda i: f"5|{prof[i][:2]}|{contrat[i]}|{tpc[i]}",
        lambda i: f"6|{contrat[i]}|{tpc[i]}",
    ]
    cellule = np.full(p, "", dtype=object)
    for i in np.flatnonzero(salarie):
        cellule[i] = next(c for c in (f(i) for f in cles) if c in cel)
    net = np.zeros(p); quot = np.zeros(p)
    alpha = pareto_salaires()
    for c in sorted(set(cellule[salarie])):
        idx = np.flatnonzero(cellule == c)
        d = np.array(cel[c], float)
        k = rng.choice(len(d), size=len(idx), p=d[:, 2] / d[:, 2].sum())
        tr, qb = d[k, 0].astype(int), d[k, 1].astype(int)
        u = rng.random(len(idx))
        bas = np.array(bornes)[tr]
        haut = np.array(bornes[1:] + [bornes[-1]])[tr]
        net[idx] = np.where(tr < len(bornes) - 1, bas + u * (haut - bas), bornes[-1] * (1 - u) ** (-1 / alpha))
        quot[idx] = np.where(qb >= 10, 1.0, np.maximum((qb + rng.random(len(idx))) / 10, 0.02))
    return net, quot


def sigmas_pensions() -> dict[str, float]:
    """Dispersion (log) des pensions par sexe : la loi log-normale de moyenne DREES (2020) qui reproduit au mieux les parts
    publiées à 1 000 € ou moins et au-dessus de 3 000 €."""
    from math import erf, log, sqrt
    phi = lambda x: 0.5 * (1 + erf(x / sqrt(2)))
    out = {}
    for s, (m, bas, haut) in DISTRIBUTION_PENSIONS_2020.items():
        def err(sig):
            mu = log(m) - sig * sig / 2
            return (phi((log(1000) - mu) / sig) - bas) ** 2 + (1 - phi((log(3000) - mu) / sig) - haut) ** 2
        out[s] = float(min(np.linspace(0.2, 1.2, 201), key=err))
    return out


# Ligne Insee (Insee Première n° 2012, tableaux complémentaires 1 et 2) de chaque indépendant : d'abord la profession pour
# les professions réglementées, sinon le secteur fin (NAF rév. 2) du recensement. Correspondance faite à la main.
PROFESSION_LIGNE = {"311A": "Médecins et dentistes", "311B": "Médecins et dentistes", "311C": "Médecins et dentistes",
                    "311E": "Vétérinaires", "311F": "Commerce pharmaceutique",
                    "312A": "Activités juridiques et comptables", "312B": "Activités juridiques et comptables",
                    "312C": "Activités juridiques et comptables"}
METIERS_DE_BOUCHE = {"1013B", "1071B", "1071C", "1071D", "4722Z", "4723Z", "4724Z"}


def ligne_insee(naf: str, prof: str) -> str:
    if prof in PROFESSION_LIGNE:
        return PROFESSION_LIGNE[prof]
    if len(naf) < 4 or not naf[:2].isdigit():
        return "Indéterminé"
    d2 = int(naf[:2])
    if naf in METIERS_DE_BOUCHE:
        return "Métiers de bouche"
    if d2 <= 3:
        return "Agriculture"
    if d2 <= 39:
        return "Industrie (hors artisanat commercial)"
    if d2 <= 43:
        return "Construction"
    if d2 == 45:
        return "Commerce et réparation d'automobiles"
    if d2 == 46:
        return "Commerce de gros"
    if d2 == 47:
        return "Commerce pharmaceutique" if naf == "4773Z" else "Commerce de détail hors magasin" if naf[:3] in ("478", "479") else "Commerce de détail en magasin"
    if d2 <= 53:
        return "Taxis et voitures de transport avec chauffeurs (VTC)" if naf == "4932Z" else "Autres activités de transport et entreposage"
    if d2 <= 56:
        return "Hébergement et restauration"
    if d2 <= 63:
        return "Information et communication"
    if d2 <= 66:
        return "Activités financières et d'assurance"
    if d2 == 68:
        return "Activités immobilières"
    if d2 == 69:
        return "Activités juridiques et comptables"
    if d2 == 70:
        return "Conseil de gestion"
    if d2 == 71:
        return "Architecture, ingénierie"
    if d2 == 75:
        return "Vétérinaires"
    if d2 <= 74:
        return "Autres activités spécialisées"
    if d2 <= 82:
        return "Services administratifs et de soutien aux entreprises"
    if d2 == 85:
        return "Enseignement"
    if d2 == 86:
        return "Médecins et dentistes" if naf[:3] in ("862",) else "Professions paramédicales, sages-femmes" if naf[:3] == "869" else "Autres services de santé et action sociale"
    if d2 <= 88:
        return "Autres services de santé et action sociale"
    if d2 <= 93:
        return "Arts, spectacles et activités récréatives"
    if naf[:5] in ("9602A", "9602B"):
        return "Coiffure et soins de beauté"
    return "Autres services personnels"


def tirer_quantiles(u: np.ndarray, q: list[float], moyenne: float, plancher: float) -> np.ndarray:
    """Tirage dans une loi définie par ses quantiles publiés (D1, Q1, médiane, Q3, D9), interpolée en log entre eux ;
    la borne haute (u = 1) est choisie pour que la moyenne soit la moyenne publiée (revenus positifs)."""
    us = np.array([0.0, 0.1, 0.25, 0.5, 0.75, 0.9, 1.0])

    def points(haut):
        return np.array([q[0] * plancher] + list(q) + [haut])

    def moy(haut):
        v = np.log(points(haut)); du = np.diff(us); dv = np.diff(v)
        seg = np.where(np.abs(dv) < 1e-9, np.exp(v[:-1]), (np.exp(v[1:]) - np.exp(v[:-1])) / np.where(np.abs(dv) < 1e-9, 1, dv))
        return float(np.sum(seg * du))

    bas, haut = q[-1] * 1.01, q[-1] * 200
    if moy(bas) >= moyenne:
        haut = bas
    else:
        for _ in range(60):
            mil = (bas + haut) / 2
            bas, haut = (mil, haut) if moy(mil) < moyenne else (bas, mil)
    return np.exp(np.interp(u, us, np.log(points(haut))))


def chomeurs_bit(rng, chomeur: np.ndarray, sexe: np.ndarray, age: np.ndarray, poids_personne: float) -> np.ndarray:
    """Chômeurs au sens du BIT parmi les chômeurs du recensement. Le recensement classe chômeur toute personne sans emploi
    qui dit chercher un emploi, sans vérifier la recherche active ni la disponibilité (fiche conseil Insee) : il en compte
    3,7 M en 2021, contre 2,45 M au sens du BIT en 2025 (enquête Emploi). Dans chaque case sexe × âge du tableau Insee,
    on garde au hasard autant de chômeurs que le BIT en compte (poids de sondage uniformes) ; les autres deviennent
    inactifs : ils correspondent au halo autour du chômage (1,9 M en 2025), plus nombreux que l'excédent dans chaque
    case. Hypothèse : à sexe et âge égaux, tous les chômeurs déclarés ont la même chance d'être chômeurs BIT."""
    b = CHOMAGE["bit"]
    garde = np.zeros(len(chomeur), bool)
    for s, nombres in b["chomeurs"].items():
        for (amin, amax), k in zip(b["tranches"], nombres):
            idx = np.flatnonzero(chomeur & (sexe == int(s)) & (age >= amin) & (age <= amax))
            garde[rng.permutation(idx)[:int(round(k * 1e3 / poids_personne))]] = True
    return garde


def allocations_chomage(rng, chomeur: np.ndarray, activite_reduite: np.ndarray) -> np.ndarray:
    """Allocation chômage brute mensuelle (€) : chômeurs du recensement indemnisés avec la probabilité
    chomage_part_chomeurs, salariés payés moins d'un SMIC dans l'année avec chomage_part_activite_reduite. Montant net
    log-normal de moyenne Unédic (1 128 € sans activité, 856 € en cumul avec un salaire), porté en brut par le rapport
    des allocations annuelles (CAE, 37 Md€) aux indemnisés (Unédic, 2,7 M) et au montant net moyen (1 040 €)."""
    u, net = CHOMAGE["unedic"], CHOMAGE["unedic"]["netMoyen"]
    brut_sur_net = CHOMAGE["allocations"]["milliardsEuros"] * 1e9 / (u["indemnises"] * 12) / net["ensemble"]
    sig = HYP["chomage_sigma"]
    p = len(chomeur)
    tirage, z = rng.random(p), rng.standard_normal(p)
    moyenne = np.where(chomeur, net["sansActivite"], net["avecActivite"])
    montant = moyenne * np.exp(sig * z - sig ** 2 / 2) * brut_sur_net
    indemnise = (chomeur & (tirage < HYP["chomage_part_chomeurs"])) | (~chomeur & activite_reduite & (tirage < HYP["chomage_part_activite_reduite"]))
    return np.where(indemnise, montant, 0.0)


def revenus_independants(independant, stat, naf, prof, cs1, age, sexe) -> np.ndarray:
    """Revenu mensuel 2022 de chaque indépendant (€). Ligne Insee de la profession ou du secteur ; statut tiré : micro-
    entrepreneur avec la probabilité du secteur (jamais pour un employeur), sinon classique ; part de revenus nuls ;
    revenu positif tiré dans les quantiles publiés (classiques : ceux du secteur, multipliés par l'effet d'ancienneté ;
    micro-entrepreneurs : ceux de l'ensemble, ramenés à la moyenne du secteur) ; écart femmes-hommes à secteur égal."""
    N = json.loads(FICHIER_NON_SALARIES.read_text(encoding="utf-8"))
    S, M, A = N["secteurs"], N["micro"], N["agriculture"]
    rng = np.random.default_rng(GRAINE + 2)
    p = len(independant)
    lignes = np.array([ligne_insee(str(a), str(b)) if i else "" for a, b, i in zip(naf, prof, independant)], dtype=object)
    agri = independant & ((lignes == "Agriculture") | (cs1 == "1"))
    lignes[agri] = "Agriculture"
    employeur = stat == "22"
    # Probabilité d'être micro-entrepreneur, corrigée pour que les employeurs (toujours classiques) ne la diluent pas.
    p_micro = np.zeros(p)
    for l in set(lignes[independant]):
        m = independant & (lignes == l)
        if l == "Agriculture":
            part = A["microBA"]["effectif"] / (A["microBA"]["effectif"] + A["reel"]["effectif"])
        else:
            part = S.get(l, S["Indéterminé"])["partMicro"]
            part = HYP["part_micro_ns"] if part is None else part
        non_emp = (m & ~employeur).sum()
        p_micro[m & ~employeur] = min(0.95, part * m.sum() / non_emp) if non_emp else 0.0
    micro = independant & (rng.random(p) < p_micro)
    # Ancienneté (classiques) : effet relatif sur le revenu moyen et sur la part de revenus nuls (tableau complémentaire 3).
    bornes = np.array([1, 2, 3, 6, 11, 21])
    anc = rng.random(p) * np.clip(age - HYP["anciennete_debut_age"], 0.5, 45)
    k = np.searchsorted(bornes, anc, side="right")
    tranches = N["anciennete"]
    moy_cl = S["Ensemble"]["moyenneClassiques"]
    f_anc = np.array([t["moyenne"] for t in tranches])[k] / moy_cl
    nuls_tot = S["Ensemble des classiques"]["partNuls"]
    f_nuls = np.array([t["partNuls"] for t in tranches])[k] / nuls_tot
    cl = independant & ~micro
    f_anc = f_anc / np.average(f_anc[cl]) if cl.any() else f_anc
    rev = np.zeros(p)
    u = rng.random(p); v = rng.random(p)
    ensemble_cl = S["Ensemble des classiques"]
    for l in set(lignes[independant]):
        for est_micro in (False, True):
            m = independant & (lignes == l) & (micro == est_micro)
            if not m.any():
                continue
            if l == "Agriculture":
                a = A["microBA"] if est_micro else A["reel"]
                nuls, moy = a["partNuls"], a["moyenne"]
                base = M if est_micro else ensemble_cl
                q = [x * moy / (S["Ensemble"]["moyenneMicro"] if est_micro else moy_cl) for x in base["quantiles"]]
            elif est_micro:
                sect = S.get(l, S["Indéterminé"])
                moy = sect["moyenneMicro"] or S["Ensemble"]["moyenneMicro"]
                nuls = M["partNuls"]
                q = [x * moy / S["Ensemble"]["moyenneMicro"] for x in M["quantiles"]]
            else:
                sect = S.get(l, S["Indéterminé"])
                nuls, moy, q = sect["partNuls"], sect["moyenneClassiques"], sect["quantiles"]
            pnul = np.clip(nuls * (1.0 if est_micro else f_nuls[m]), 0, 0.6)
            positif = tirer_quantiles(u[m], q, moy / (1 - nuls), HYP["plancher_sur_d1"])
            rev[m] = np.where(v[m] < pnul, 0.0, positif * (1.0 if est_micro else f_anc[m]))
    # Écart femmes-hommes à secteur égal, sans changer la moyenne du groupe (même forme que pour les salaires).
    E = ECART_FEMMES_NON_SALARIES
    for est_micro, g in ((False, E["classiques"]), (True, E["micro"])):
        m = independant & (micro == est_micro)
        pf = float(np.mean(sexe[m] == 2)) if m.any() else 0.5
        rev[m] *= np.where(sexe[m] == 2, 1 - g * (1 - pf), 1 + g * pf)
    rev[independant & (stat == "23")] = 0.0      # aides familiaux : pas de revenu propre (hypothèse)
    return rev


def _par_menage(x: np.ndarray, menage: np.ndarray, ref: np.ndarray, n: int) -> np.ndarray:
    out = np.empty(n, dtype=object); out[menage[ref]] = x[ref]
    return out


def _quantiles_normale(n: int) -> np.ndarray:
    """Quantiles de la loi normale aux rangs (k + 0,5) / n, k = 0..n-1."""
    from statistics import NormalDist
    nd = NormalDist()
    return np.array([nd.inv_cdf((k + 0.5) / n) for k in range(n)])


def _rangs(x: np.ndarray) -> np.ndarray:
    return np.argsort(np.argsort(x, kind="stable"), kind="stable")


def bruit_patrimoine(n: int) -> np.ndarray:
    """Part individuelle (non liée au revenu) du patrimoine : générateur à part, le reste du flux aléatoire est inchangé."""
    return np.random.default_rng(GRAINE + 4).standard_normal(n)


def patrimoine_menages(tranche, proprietaire, revenu_uc, bruit, poids, sigma, rho, alpha, qn=None) -> np.ndarray:
    """Revenus du patrimoine de chaque ménage (€ / an, euros 2024 : la hausse 2024-2025 n'est pas appliquée).

    Indice de patrimoine e = rho × (rang normal du revenu par UC hors patrimoine) + sqrt(1 - rho²) × bruit ; selon son rang u,
    le ménage reçoit exp(sigma × quantile normal de u) jusqu'au quantile p0, puis une loi de Pareto de paramètre alpha
    raccordée en p0 ; propriétaires × facteur. Dans chaque tranche d'âge, la moyenne (pondérée) est celle de l'ERFS 2024."""
    d = json.loads(FICHIER_PATRIMOINE.read_text(encoding="utf-8"))
    n = len(tranche)
    qn = _quantiles_normale(n) if qn is None else qn
    e = rho * qn[_rangs(revenu_uc)] + np.sqrt(1 - rho * rho) * bruit
    r = _rangs(e)
    u = (r + 0.5) / n
    p0 = HYP["patrimoine_debut_pareto"]
    k0 = int(p0 * n)
    g = np.where(u <= p0, np.exp(sigma * qn[r]), np.exp(sigma * qn[min(k0, n - 1)]) * ((1 - p0) / (1 - u)) ** (1 / alpha))
    g = g * np.where(proprietaire, HYP["facteur_patrimoine_proprietaire"], 1.0)
    pat = np.zeros(n)
    for k, moyenne in enumerate(d["patrimoineMoyen"]):
        m = tranche == k
        if m.any():
            pat[m] = g[m] * moyenne / np.average(g[m], weights=poids[m])
    return pat


def tranche_age_patrimoine(age_reference) -> np.ndarray:
    d = json.loads(FICHIER_PATRIMOINE.read_text(encoding="utf-8"))
    return np.searchsorted(d["bornesAge"], age_reference, side="right")


def revenu_initial_menages(pop: "Population") -> np.ndarray:
    """Revenu avant redistribution hors patrimoine, € / an par ménage : salaires bruts, chômage, pensions, bénéfices."""
    return np.bincount(pop.menage, weights=12 * (pop.salaire_brut + pop.chomage_brut + pop.retraite_brute) + pop.revenu_independant,
                       minlength=pop.n_menages)


def parts_filosofi(pat, rd_hors_patrimoine, revenu_initial, uc, poids_personnes, taux_prelevements):
    """Part des revenus du patrimoine (bruts) dans le niveau de vie des 90 % / 9 % / 1 % de personnes classées selon leur
    revenu avant redistribution par UC (patrimoine compris), comme dans la fiche Insee « Très hauts revenus »."""
    nv = (rd_hors_patrimoine + pat * (1 - taux_prelevements)) / uc
    o = np.argsort((revenu_initial + pat) / uc, kind="stable")
    c = np.cumsum(poids_personnes[o]) / poids_personnes.sum()
    groupes = [o[c <= 0.90], o[(c > 0.90) & (c <= 0.99)], o[c > 0.99]]
    return [float(np.dot(poids_personnes[g], pat[g] / uc[g]) / np.dot(poids_personnes[g], nv[g])) for g in groupes], groupes


def caler_patrimoine(pop: "Population", poids, rd_hors_patrimoine, uc, taille, taux_prelevements):
    """Ajuste la corrélation au revenu et alpha pour retrouver la forme de la répartition Filosofi 2021 : rapports entre la
    part du patrimoine dans le niveau de vie des 9 % suivants, du 1 % le plus aisé, et celle des 90 % restants. Le niveau
    reste celui de l'ERFS 2024 (moyennes par âge) : en 2024 le patrimoine pèse plus qu'en 2021 (taux d'intérêt), les parts
    Filosofi ne peuvent donc pas être visées telles quelles. Sur la population calée ; recherche sur grille puis affinage
    (écart quadratique des logarithmes des rapports)."""
    d = json.loads(FICHIER_PATRIMOINE.read_text(encoding="utf-8"))["repartition"]
    c = np.log(d["partPatrimoineNiveauVie"])
    cibles = c[1:] - c[0]
    s = HYP["sigma_patrimoine"]
    n = pop.n_menages
    qn = _quantiles_normale(n)
    tranche = tranche_age_patrimoine(pop.age_reference)
    proprio = pop.statut_logement == "proprietaire"
    rev = revenu_initial_menages(pop)
    bruit = bruit_patrimoine(n)
    wp = poids * taille

    def ecart(rho, a):
        pat = patrimoine_menages(tranche, proprio, rev / uc, bruit, poids, s, rho, a, qn)
        lp = np.log(parts_filosofi(pat, rd_hors_patrimoine, rev, uc, wp, taux_prelevements)[0])
        return float(((lp[1:] - lp[0] - cibles) ** 2).sum())

    meilleur = min((ecart(r, a), r, a) for r in np.arange(0.1, 0.96, 0.05) for a in np.arange(1.1, 4.01, 0.1))
    pas = [0.025, 0.05]
    for _ in range(4):
        _, r0, a0 = meilleur
        meilleur = min([meilleur] + [(ecart(r, a), r, a) for r in (r0 - pas[0], r0, r0 + pas[0]) if 0 <= r <= 0.99
                                     for a in (a0 - pas[1], a0, a0 + pas[1]) if a > 1.02])
        pas = [x / 2 for x in pas]
    _, rho, a = meilleur
    pat = patrimoine_menages(tranche, proprio, rev / uc, bruit, poids, s, rho, a, qn)
    parts, groupes = parts_filosofi(pat, rd_hors_patrimoine, rev, uc, wp, taux_prelevements)
    proprietaires = [float(np.average(proprio[g], weights=wp[g])) for g in groupes]
    o = np.argsort((rev + pat) / uc); c = np.cumsum(wp[o]) / wp.sum()
    seuils = {q: float(((rev + pat) / uc)[o][np.searchsorted(c, x)]) for q, x in (("D9", 0.9), ("Q99", 0.99))}
    return pat, {"sigma": s, "correlation": round(float(rho), 3), "alpha": round(float(a), 3), "parts": parts,
                 "cibles": d["partPatrimoineNiveauVie"], "proprietaires": proprietaires,
                 "proprietairesFilosofi": d["partProprietaires"], "seuils": seuils, "seuilsFilosofi": d["seuilsRevenuInitialUC"]}


def loyers_menages(statut, dep, surf, nbpi, typl, revenu_uc, alea) -> np.ndarray:
    """Loyer mensuel hors charges de chaque ménage locataire : surface du logement (tranche du recensement) × loyer au m²
    de son département et de son parc, × une dispersion log-normale dont une part suit le rang de revenu par UC."""
    L = json.loads(FICHIER_LOYERS.read_text(encoding="utf-8"))
    rng = np.random.default_rng(GRAINE + 1)
    n = len(statut)
    tr = np.array(HYP["surface_tranches"], float)
    k = np.clip(np.array([int(s) if str(s).isdigit() else 3 for s in surf]) - 1, 0, len(tr) - 1)
    surface = tr[k, 0] + (tr[k, 1] - tr[k, 0]) * rng.random(n)
    pieces = np.array([int(x) if str(x).isdigit() else 3 for x in nbpi])
    nat = lambda d: float(np.mean(list(d.values())))
    social = np.array([L["social"].get(str(d), nat(L["social"])) for d in dep])
    cle = np.where(typl == "1", "maison", np.where(pieces <= 2, "app12", "app3"))
    prive = np.array([L["prive"][c].get(str(d), nat(L["prive"][c])) for c, d in zip(cle, dep)])
    m2 = np.where(statut == "locataire_hlm", social, prive)
    # Rang de revenu (0-1) → score normal, mêlé à l'aléa : corrélation ρ entre la dispersion et le revenu.
    from statistics import NormalDist
    rang = (np.argsort(np.argsort(revenu_uc)) + 0.5) / n
    z = np.array([NormalDist().inv_cdf(r) for r in rang])
    rho = HYP["correlation_loyer_revenu"]
    s = HYP["sigma_loyer"]
    e = rho * z + np.sqrt(1 - rho * rho) * alea
    loyer = surface * m2 * np.exp(s * e - s * s / 2)
    # Niveau du privé : loyer moyen par logement libre = (loyers réels − loyers du social) / logements libres, porté en 2025.
    C = L["cibles"]["compteLogement"]
    hlm, libre = statut == "locataire_hlm", np.isin(statut, ["locataire_vide", "locataire_meuble"])
    social_total = loyer[hlm].mean() * 12 * C["logementsSociauxMilliers"] * 1e3
    cible = (C["loyersReelsMd"] * 1e9 - social_total) / (C["logementsLibresMilliers"] * 1e3 * 12) * (1 + C["hausseLoyersLibres2024"])
    loyer = np.where(libre, loyer * cible / loyer[libre].mean(), loyer)
    return np.where(hlm | libre, loyer, 0.0)


def generer(n: int) -> Population:
    rng = np.random.default_rng(GRAINE)
    d = lire_rp(n)
    menage = d["menage"].astype(int)
    p = len(menage)
    age = d["AGEREV"].astype(int)
    lprm, tact, stat, empl = d["LPRM"], d["TACT"], d["STAT"], d["EMPL"]
    sexe = d["SEXE"].astype(int)

    # ── Familles et foyers : noyau (référence, conjoint, enfants de moins de 25 ans, petits-enfants et autres mineurs),
    # puis un foyer par autre adulte. Les enfants de 18 à 24 ans en emploi forment leur propre foyer (ils ne sont pas à
    # charge de leurs parents pour la prime d'activité : même hypothèse que la DREES, ER 1379 et MS2025 fiche 30).
    jeune_en_emploi = (lprm == "3") & (age >= 18) & (age < 25) & (tact == "11")
    noyau = np.isin(lprm, ["1", "2"]) | ((lprm == "3") & (age < 25) & ~jeune_en_emploi) | (~np.isin(lprm, ["1", "2", "3"]) & (age < 18))
    role = np.where(np.isin(lprm, ["1", "2"]) | ~noyau, "parent", "enfant")
    foyer = np.zeros(p, int); f = -1
    foyer_menage = []
    for i in range(p):
        if i == 0 or menage[i] != menage[i - 1]:
            f += 1; foyer_menage.append(menage[i]); f_noyau = f
        if noyau[i]:
            foyer[i] = f_noyau
        else:
            f += 1; foyer_menage.append(menage[i]); foyer[i] = f
    foyer_menage = np.array(foyer_menage)
    # Ordre des personnes : par ménage puis par foyer (le noyau d'abord), la personne de référence en tête.
    ordre = np.lexsort((np.where(lprm == "1", 0, np.where(role == "parent", 1, 2)), foyer))
    menage, foyer, role, age, sexe, lprm, tact, stat, empl = (x[ordre] for x in (menage, foyer, role, age, sexe, lprm, tact, stat, empl))
    tp, na38, cs1 = d["TP"][ordre], d["NA38"][ordre], d["CS1"][ordre]
    region, dept = d["REGION"][ordre], d["DEPT"][ordre]
    stocd, noyau = d["STOCD"][ordre], noyau[ordre]
    # Colocataires : amis (LPRM 7), pensionnaires et sous-locataires (LPRM 8) hors noyau, chacun son foyer ; ils paient
    # leur part du loyer et ont droit à une aide au logement sur cette part (hypothèse : part au prorata des adultes).
    colocataire = ~noyau & np.isin(lprm, ["7", "8"])
    surf, nbpi, typl = d["SURF"][ordre], d["NBPI"][ordre], d["TYPL"][ordre]

    # ── Type de ménage (définition Insee : enfants de tout âge) et mineurs du noyau.
    ref = lprm == "1"
    conj = np.bincount(menage[lprm == "2"], minlength=n) > 0
    enf = np.bincount(menage[lprm == "3"], minlength=n) > 0
    taille = np.bincount(menage, minlength=n)
    sexe_ref = np.zeros(n, int); sexe_ref[menage[ref]] = sexe[ref]
    tm = np.where(conj & enf, "couple_avec_enfants", np.where(conj, "couple_sans_enfant", np.where(enf, "monoparentale",
                  np.where(sexe_ref == 1, "homme_seul", "femme_seule"))))
    # Ménages sans conjoint ni enfant mais à plusieurs (ascendants, amis) : classés selon le sexe de la référence (complexes répartis).
    mineurs = np.bincount(menage[noyau & (role == "enfant") & (age < 18)], minlength=n)

    # ── Activité.
    activite = np.select([tact == "11", tact == "12", tact == "21", tact == "22", (tact == "23") & (age >= 3)],
                         ["actif", "chomeur", "retraite", "etudiant", "etudiant"], "inactif")
    # Chômeurs du recensement ramenés au BIT par sexe et âge ; les autres passent inactifs (voir chomeurs_bit).
    bit = chomeurs_bit(np.random.default_rng(GRAINE + 7), activite == "chomeur", sexe, age, MENAGES_TOTAL * 1000 / n)
    activite = np.where((activite == "chomeur") & ~bit, "inactif", activite)
    salarie = (tact == "11") & (stat == "10")
    # Handicap (AAH) : tirage selon la situation au recensement (24 : au foyer ; 25 : autres inactifs), générateur à part.
    part_aah = np.select([tact == "25", tact == "24", tact == "12", tact == "11"],
                         [HYP["aah_part_autres_inactifs"], HYP["aah_part_au_foyer"], HYP["aah_part_chomeurs"], HYP["aah_part_actifs"]], 0.0)
    handicap = (age >= 20) & (age <= 64) & (np.random.default_rng(GRAINE + 5).random(p) < part_aah)
    independant = (tact == "11") & np.isin(stat, ["21", "22", "23"])

    # ── Salaires : donneur de la base tous salariés 2023 (Insee) dans la cellule de la profession (voir salaires_salaries) ;
    # salaire net annuel et quotité du donneur, salaire brut par le rapport brut / net de la catégorie sociale (privé, 2023 :
    # pour le public, à vérifier). Tirages dans un générateur à part ; ceux de l'ancienne méthode sont gardés pour ne pas
    # déplacer le reste du flux aléatoire.
    cs_sal = np.select([cs1 == "3", cs1 == "4", cs1 == "5"], ["3", "4", "5"], np.where(cs1 == "2", "4", "6"))
    for c in SALAIRES_CS_2023:
        rng.lognormal(0, 1, (salarie & (cs_sal == c)).sum())
    public = np.zeros(p, bool)
    for na, q in HYP["part_public"].items():
        m = salarie & (na38 == na)
        public[m] = rng.random(m.sum()) < q
    rng.random(p)
    rng.uniform(size=(salarie & (tp == "2")).sum())
    rng.uniform(size=(salarie & np.isin(empl, ["12", "15"])).sum())
    net_an, quot = salaires_salaries(np.random.default_rng(GRAINE + 3), salarie, d["PROF"][ordre], public, empl, tp, sexe, age)
    brut_sur_net = np.array([SALAIRES_CS_2023[c][0] / SALAIRES_CS_2023[c][1] for c in cs_sal])
    brut_eqtp = np.where(salarie, net_an * brut_sur_net / 12 / np.maximum(quot, 1e-9) * HYP["evolution_salaires_2023_2025"], 0.0)
    smic = HYP["smic_brut"]
    # Salariés au SMIC : ceux du privé dont le salaire horaire tiré est sous le SMIC (2,5 M avant calage ; le calage ramène
    # l'effectif à 2,2 M, DARES), portés au SMIC comme tous les autres salaires horaires plus bas.
    au_smic = salarie & ~public & (brut_eqtp < smic)
    brut_eqtp = np.where(salarie, np.maximum(brut_eqtp, smic), 0.0)
    brut_eqtp = np.where(au_smic, smic, brut_eqtp)
    apprenti = salarie & (empl == "11")
    part_app = np.select([age < a for a, _ in APPRENTIS_PART_SMIC], [x for _, x in APPRENTIS_PART_SMIC], 1.0)
    brut_eqtp = np.where(apprenti, smic * part_app, brut_eqtp)
    sal = brut_eqtp * quot

    # ── Indépendants : revenu du secteur et de la profession (Insee, 2022), selon le statut tiré (micro-entrepreneur ou
    # classique), l'ancienneté et le sexe, porté en 2025 (€ / an).
    rng.lognormal(0, 1, p)                   # garde la place de l'ancien tirage dans le flux aléatoire
    rev_ind = revenus_independants(independant, stat, d["NAF08"][ordre], d["PROF"][ordre], cs1, age, sexe) * 12 * HYP["evolution_revenus_2022_2025"]

    # ── Chômage, pensions.
    rng.random(p); rng.uniform(0, 1, p)      # gardent la place des anciens tirages du chômage dans le flux aléatoire
    cho = allocations_chomage(np.random.default_rng(GRAINE + 6), activite == "chomeur", salarie & (sal < smic))
    # Pension totale (droit direct, réversion, majoration) : log-normale par sexe, moyenne DREES fin 2023 portée en 2025,
    # dispersion ajustée sur la distribution DREES fin 2020 (part à 1 000 € ou moins, part au-dessus de 3 000 €).
    sig_p = sigmas_pensions()
    moy_p = np.where(sexe == 2, PENSION_TOTALE_2023["femmes"], PENSION_TOTALE_2023["hommes"]) * HYP["revalorisation_pensions_2023_2025"]
    s_p = np.where(sexe == 2, sig_p["femmes"], sig_p["hommes"])
    ret = np.where(activite == "retraite", np.exp(np.log(moy_p) - s_p * s_p / 2 + s_p * rng.standard_normal(p)), 0.0)

    # ── Logement : statut du recensement pour le noyau ; les autres foyers sont hébergés.
    st_m = np.full(n, "loge_gratuitement", dtype=object)
    st_rp = {"10": "proprietaire", "21": "locataire_vide", "22": "locataire_hlm", "23": "locataire_meuble", "30": "loge_gratuitement"}
    st_m[menage[ref]] = [st_rp.get(x, "loge_gratuitement") for x in stocd[ref]]
    dep_m = np.empty(n, dtype=object); dep_m[menage[ref]] = dept[ref]
    alea = np.log(rng.lognormal(0, 1, n))    # même place dans le flux aléatoire que l'ancien tirage du loyer
    rev_m = np.bincount(menage, weights=sal + cho + ret + rev_ind / 12, minlength=n)
    uc_m = 1 + 0.5 * np.maximum(taille - mineurs - 1, 0) + 0.3 * mineurs
    loyer_m = loyers_menages(st_m, dep_m, _par_menage(surf, menage, ref, n), _par_menage(nbpi, menage, ref, n),
                             _par_menage(typl, menage, ref, n), rev_m / uc_m, alea)
    reg_m = np.empty(n, dtype=object); reg_m[menage[ref]] = region[ref]
    u = rng.random(n)
    zone_m = np.where(np.isin(dep_m, ["75", "92", "93", "94"]), "zone_1",
                      np.where(reg_m == "11", np.where(u < HYP["zone1_grande_couronne"], "zone_1", "zone_2"),
                               np.where(u < HYP["zone2_province"], "zone_2", "zone_3")))
    st_m = st_m.astype(str)

    # ── Pension alimentaire : parents isolés (noyau), enfants de moins de 20 ans.
    enfants_20 = np.bincount(menage[noyau & (role == "enfant") & (age < 20)], minlength=n)
    percoit = (tm == "monoparentale") & (rng.random(n) < HYP["pension_alimentaire_part"])
    pa_m = np.where(percoit, enfants_20 * HYP["pension_alimentaire_enfant"], 0.0)
    pension_alimentaire = np.where(ref, pa_m[menage], 0.0)

    # ── Revenus du patrimoine : moyenne de la tranche d'âge de la personne de référence (ERFS 2024), répartie selon le revenu
    # et le statut de propriétaire (générateur à part : le reste du flux aléatoire est inchangé).
    age_ref = np.zeros(n, int); age_ref[menage[ref]] = age[ref]
    poids = np.full(n, MENAGES_TOTAL * 1000 / n)
    pat_m = patrimoine_menages(tranche_age_patrimoine(age_ref), st_m == "proprietaire", rev_m / uc_m, bruit_patrimoine(n), poids,
                               HYP["sigma_patrimoine"], HYP["correlation_patrimoine_revenu"], HYP["alpha_patrimoine"])

    return Population(n, tm, mineurs, poids, st_m, loyer_m, zone_m.astype(str), foyer_menage, pat_m, age_ref, menage, foyer, role, age, sexe, activite,
                      sal, cho, ret, rev_ind, pension_alimentaire, quot, public, cs1 == "3", handicap, colocataire)
