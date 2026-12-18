# Études et diagnostics mesurés

Résultats d'études faites sur le dépôt : écarts mesurés, contrôles face aux sources publiées, essais abandonnés. Ce sont des constats datés, à revérifier avant d'agir (le précalcul et les données sont régénérés régulièrement). Les actions qui en découlent sont reportées dans [TODO.md](../TODO.md), qui renvoie aux sections ci-dessous.

Sommaire :
1. Sources d'imprécision, données manquantes, normalisation (13-14/12/2026)
2. Base d'entreprises (14-15/12/2026, non branchée sur le moteur)
3. Dépenses publiques par fonction (15/12/2026)

---

# Partie 1 — Sources d'imprécision, données manquantes, normalisation (13/12/2026)

Mesures faites sur le dépôt (commit 9de602c), jeu d'hypothèses central. « Effet » = effet direct des mesures en fin de quinquennat, en valeur absolue.

> Depuis ces mesures : loyers par logement recensé (15/12/2026), revenus des indépendants par profession (17/12/2026 ; IR OpenFisca 98,4 Md€ au lieu de 88,1), salaires par profession en cours. Les chiffres du précalcul ci-dessous sont donc datés ; voir [HISTORIQUE.md](HISTORIQUE.md).

## 1. Imprécision : ce qui pèse le plus

### 1.1 Hypothèses communes (même effet sur tous les programmes)
Un paramètre à la fois ; écart de déficit 2032 (points de PIB) et de dette 2050 (points de PIB), référence :

| Variation | Déficit 2032 | Dette 2050 |
|---|---|---|
| Taux d'emprunt +0,5 point | +0,49 | +21,5 |
| Prime de risque 0,04 au lieu de 0,02 | +0,11 | +27,4 (LFI : +49,2) |
| Inflation 1 % au lieu de 2 % | −0,65 | +13,8 |
| Inflation 3 % | +0,61 | −11,8 |
| Croissance −0,3 point par an | +0,10 | +16,9 |
| Maturité 6 ans au lieu de 8,5 | +0,20 | +6,6 |

Ce sont les plus grosses incertitudes sur les niveaux. Elles s'annulent en grande partie quand on compare des programmes, sauf la prime de risque (elle croît avec la dette : LFI +49 points contre +27 pour la référence).

### 1.2 Propres à chaque programme
- **Montants non calculés** (repris de l'annonce, sans modèle) :
  - RN 44 % non calculable (66 Md€) + 11 % à calculer (17 Md€) ;
  - Retailleau 31 % non calculable (57 Md€) ;
  - LFI 6 % + 6 % (26 Md€) ; PS 37 % de montants fixés (enveloppes, rien à calculer).
- **Paramètres reconstitués** (déduits d'un montant publié) : Philippe 80 % (deux lignes de ±40 Md€ qui s'annulent), Retailleau 37 %, LFI 23 %, PS 22 %.
- **Part réalisée des recettes nouvelles et des économies** (0,6 / 0,8 / 1) : RN ±0,56 point de déficit 2032, Retailleau ±0,45, LFI ±0,14. Un seul curseur, sans source, pour tous les programmes : c'est le plus gros paramètre arbitraire.
- **Multiplicateurs** : Retailleau −0,89 point de déficit 2032 sans multiplicateurs, +1,46 point avec 2 points de sous-activité en plus ; LFI ∓0,54.
- **Écart |simulé − annoncé|** cumulé : Retailleau 70 Md€ (41 lignes), RN 62 Md€ (96), Philippe 54 Md€ (3), LFI 47 Md€ (30).

### 1.3 Précalcul (ménages)
- Bruit d'échantillon (bootstrap, intervalle à 90 %) : plafond Retailleau 2,81 Md€ [2,20 ; 3,60] (±25 %) ; minima et logement 0,14 [0,08 ; 0,21] (±50 %) ; IR ±3 %.
- Biais avant calage encore marqués : chômeurs +55 % (chômage déclaré, pas BIT), ASF +60 %, foyers à la prime d'activité −34 %.
- Niveaux de vie 10 à 15 % sous l'Insee à tous les déciles : revenus du patrimoine absents. *Depuis leur imputation (17/12/2026, concentration calée sur Filosofi 2021) : D1 11 451 / 13 970, D5 24 080 / 26 740, D9 47 243 / 48 580 (modèle / Insee 2024) ; revenu disponible 43 721 € par ménage contre 46 550 € (ERFS 2024), −6 %. L'écart restant est surtout dans le bas de la distribution (D1 à D4 : −11 à −18 %). Après l'AAH et le champ hors étudiants : D1 12 424, D2 15 632, D5 24 503, D9 47 314 ; revenu disponible 44 771 € par ménage hors étudiants (−3,8 %).*
- SMIC : le coût public n'est pas modélisé (sans diffusion aux salaires voisins, −12 Md€ pour +10 %, implausible).

### 1.3 bis Précalcul : diagnostics du 14/12/2026
- **Le bruit vient du petit nombre de ménages concernés** (erreur relative en 1/√n) :
  - minima et logement : 43 ménages, ±50 % ;
  - aides au logement ≤ 90 % du loyer : 106 ménages ;
  - plafond Retailleau : 263 ménages, ±25 % ;
  - IR : 10 899 ménages, ±3 %.

  Remède : **sur-échantillonner** les ménages rares (monoparentaux, familles nombreuses, chômeurs et inactifs, HLM) au tirage dans `extrait_rp.py`, avec des poids corrigés, sans dépasser 20 000 ménages. Le tirage est aujourd'hui proportionnel à IPONDI. Le bootstrap sous-estime le bruit, car les revenus imputés et le non-recours y restent fixes.
- **Foyers du précalcul comparés à l'IRCOM 2024** (RFR approché par 0,9 × salaires + 0,9 × pensions + autres) :
  - seuils des déciles de RFR par part : écart inférieur à 2 % sauf D3 (+11 %) ;
  - foyers : 35,0 M contre 41,6 M (−16 %), les manquants presque tous sous 30 000 € de RFR. Causes probables, à vérifier : personnes hors ménages ordinaires, jeunes rattachés qui déclarent seuls dans la réalité, déclarations multiples ;
  - salaires −13 %, pensions −10 %, autres revenus dans le RFR 98 contre environ 184 Md€ (les revenus du patrimoine manquent) ;
  - aucun foyer au-dessus de 300 000 € de RFR. IR au-dessus de 200 000 € : environ 6 contre 29 Md€. Entre 50 000 et 200 000 € : environ 63 contre 47 Md€. Le total (88,1 contre 91,7) ne tient que par compensation, donc les mesures sur les hauts revenus sont fausses dans le précalcul.

  Remède : caler sur les tranches de RFR de l'IRCOM, ajouter une queue de distribution haute (salaires et capital) et les revenus du patrimoine (part fiscale : IRCOM et impositions forfaitaires DGFiP, déjà dans le dépôt ; part non fiscale : tableau Insee par décile, à trouver).
- **Lieu de vie** : seul le département sert, et seulement pour la zone APL (zone tirée au sort hors petite couronne). Le loyer ne dépend pas du lieu. Un loyer par département et par parc ne toucherait que la mesure RN « aides ≤ 90 % du loyer » (au plus environ 1 Md€) : remis à plus tard. *Fait depuis, le 15/12/2026 : loyer tiré du logement recensé et du département (METHODE.md, section 7.2).*
- **Ordre proposé** : sur-échantillonnage, puis lot de biais (ASF et pension alimentaire, AAH, chômage BIT et indemnisé, mois travaillés), puis patrimoine avec calage IRCOM et queue haute, puis fonctionnaires titulaires.

### 1.3 ter Vérifications face aux chiffres publiés (18/12/2026)

Trois scripts partagent le même classement (`scripts/verification_commun.py`) :
- `verifier_population.py` : précalcul exporté, 167 comparaisons (verdict sans calage, voir plus bas) ;
- `verifier_depenses.py` : comptes publics et dépenses, 52 comparaisons ;
- `verifier_entreprises.py` : partie 2.

**Méthode**
- **Classes** : concordant (≤ 1 %), similaire (≤ 10 %), possible (≤ 25 %), improbable (≤ 60 %), erreur (au-delà).
- **Rien n'est masqué.** Chaque ligne indique son origine (calé, imputé, recopié, ajusté : la concordance ne prouve alors rien) et l'écart attendu avec son sens.
- **Pas de nouveau téléchargement** : les scripts relisent les fichiers exportés et les JSON du dépôt.

**Population : verdict sans calage** (depuis le 18/12/2026)
- Le calage peut ramener n'importe quel échantillon sur ses marges. Le verdict porte donc sur la population pondérée par les poids de sondage du recensement (`menages.poidsInitiaux`, exportés par le précalcul).
- Chaque contrôle est refait avec les poids calés, dans des familles « — après calage ». Ces lignes sont données pour information : elles ne comptent ni dans les contrôles indépendants ni dans la liste à examiner.
- Les marges du calage elles-mêmes, mesurées avant calage, deviennent des contrôles indépendants.

Résultat sans calage, après le reclassement des chômeurs au BIT (voir plus bas) : 69 contrôles indépendants, dont 2 concordants, 37 similaires, 20 possibles, 9 improbables et 1 erreur. 8 lignes sont à examiner en priorité :

| Contrôle (poids de sondage) | Modèle | Référence | Écart |
|---|---|---|---|
| Prime d'activité, foyers | 2,62 M | 4,68 M | −44 % |
| Prime d'activité, montant | 6,8 Md€ | 10,5 Md€ | −36 % |
| Aides au logement, montant | 11,4 Md€ | 15,6 Md€ | −27 % |
| AAH, montant | 16,1 Md€ | 12,7 Md€ | +26 % |
| ASF, foyers (erreur) | 1,45 M | 0,90 M | +60 % |
| Taux d'effort, parc social, 4e quartile | 8,1 % | 11,2 % | −27 % |
| Taux d'effort, parc privé, 1er quartile | 50,9 % | 40,1 % | +27 % |
| Foyers déclarant des salaires | 19,2 M | 26,4 M | −27 % |

**Chômage, avant et après reclassement** (sans calage) : chômeurs 3,62 → 2,45 M (BIT : 2,45 M, imputé), indemnisés 3,56 → 2,73 M (2,7 M), allocations 50,2 → 37,6 Md€ (37), RSA −30 → −14 % de foyers. Le recensement complet compte 3,71 M de chômeurs : l'excédent vient de sa définition (fiche conseil Insee : pas de question sur la recherche active ni la disponibilité), pas du tirage.

Les chiffres ci-dessous datent d'avant le reclassement.

Autres constats sans calage :
- **Déciles de niveau de vie** : −3 à −7 %, tous similaires. Le calage les éloigne (−9 à −11 % de D1 à D4).
- **Foyers fiscaux** : −18 %, contre −16 % après calage.
- **Salaires déclarés** : −7 % sans calage, −13 % après. Le calage aggrave cet écart.
- **Taux d'effort du parc privé, 1er quartile** : +24 % sans calage, +38 % après.
- **IR** : 99,3 Md€ sans calage (+4,5 % face à la recette 2025), 96,7 Md€ après calage (+1,7 %).

Lecture :
- Les écarts de l'échantillon se concentrent sur le chômage et les minima sociaux. Le recensement compte trop de chômeurs. Les revenus imputés aux bas revenus semblent trop élevés pour le RSA et la prime d'activité.
- Pour plusieurs contrôles non calés (déciles, salaires déclarés, loyers du privé), le calage dégrade le résultat : il corrige ses marges au prix d'autres distributions.
- Ces écarts sont à corriger à la source, dans le tirage et les imputations, plutôt que par le calage.

**Dépenses** (contrôles indépendants : 16 concordants, 20 similaires, 9 possibles, 1 improbable, 1 erreur, aucun à examiner en priorité). Constats :
- **Cohérence** : le moteur, l'Insee et Eurostat concordent sur les totaux (dépenses, solde à −0,6 % de l'Insee, intérêts, COFOG 2024 par fonction).
- **Écarts restants, tous dans le sens attendu par différence de champ** :
  - aide internationale : 12,9 Md€ (APD) contre 5,3 (COFOG 01.2) ;
  - opérateurs : −28 % face aux ODAC ;
  - régimes de base de la Sécurité sociale : −17 % face à l'Insee ;
  - OFGL : +13 % face à l'Insee non consolidé.

### 1.4 Trois mesures de l'impôt sur le revenu
- Référence budgétaire : 95,0 Md€ (DGFiP 2025 : 94,9).
- Micro-simulation du moteur (11 520 cellules IRCOM) : 90,8 Md€ (publié 91,25) ; foyers à 41 % : −48 % ; impôt des RFR 30 000 à 50 000 € : −26 %, 200 000 à 300 000 € : +29 %.
- Précalcul OpenFisca (ménages du recensement) : 88,1 Md€.
Les réformes de l'IR passent par la micro-simulation, les effets par décile par le précalcul : deux populations pour un même impôt.

## 2. Données manquantes
- **Plus gros montants non calculables** :
  - Retailleau : budget base zéro 7,7 Md€, mesures « familles et transmission » −6,0, immigration 4,7, fraudes 4,4, réserves des retraites 4,1, alignement Agirc-Arrco 4,0, périmètre (privé, formation) 3,3 + 3,3, doublons État-collectivités 2,7, niches et zonages 2,7, fraude sociale 2,7 ;
  - RN : contribution à l'UE 6,7, prestations réservées 5,6, MaPrimeRénov' 3,8, IS sur le chiffre d'affaires 2,8, électricité exportée 2,8 ;
  - LFI : taxe sur les multinationales 4,0, superprofits 4,0.
- **« À calculer » (un module pourrait le faire)** :
  - heures supplémentaires (Retailleau −4,0), cantine gratuite (LFI −3,6), places à l'université (−3,5), taxe GAFAM (+3,1), hôpitaux (−3,0) ;
  - logement social / TFPB (RN +2,4), IR des jeunes (−1,9), proche aidant (−1,9), Dutreil (−1,6), flat tax 30 % (−1,4), dentaire (−1,3), successions immobilières (−1,1).

  Total : RN 17 Md€, LFI 13, Retailleau 6.
- **Population** : revenus du patrimoine, AAH, ~~loyers par zone et par parc~~ (fait le 15/12/2026), fonctionnaires titulaires (contre contractuels), militaires, DOM (traités comme la métropole), revalorisation des pensions 2023-2025, salaires publics par versant.
- **Sources** :
  - 9 mesures sans URL de source (Attal 3, Mélenchon 2022 3, Retailleau 3) et 2 annonces sans URL (PS 1, Retailleau 1) ;
  - 67 des 114 mesures RN sans note.

## 3. Ce qui n'est pas uniforme
- **Nature d'un chiffre répartie sur cinq champs** :
  - `template` (non-chiffree / montant saisi / modèle) ;
  - `parametres` (publiés / reconstitués) ;
  - `chiffrage` (à calculer / montant fixé / non calculable) ;
  - `enveloppe` (booléen, 14 mesures, recoupe « montant fixé ») ;
  - `fiabilite` (officiel / presse / tracker / hypothèse).

  Une seule propriété « nature » avec des valeurs exclusives simplifierait le schéma, l'interface et les tests.
- **Année des euros** : balisée pour RN et Retailleau (12 des 26 lignes reprises), absente partout ailleurs :
  - LFI 16 lignes reprises ;
  - PS 4, Attal 3, Philippe 2, RN 3 ;
  - programmes 2022.

  Sans balise, 2025 est supposé.
- **Constantes dupliquées** :
  - SMIC brut 1 801,80 € écrit dans `_assiettes.ts`, `population.py` (HYP), `main.py`, et lu dans OpenFisca par `cas_types.py` ;
  - SMIC net 1 426,30 € dans `casTypes.ts` et `leviers.py`.

  Une seule source : la législation exportée d'OpenFisca (`src/data/legislation`).
- **Années de législation et de revenus** : précalcul en législation 2025, micro-simulation en revenus 2024, recensement 2021, salaires 2023, pensions fin 2023. Chaque conversion est faite à la main (`evolution_salaires_2023_2025`, revalorisation des pensions…), sans table commune.
- **Hypothèses non visibles** : les hypothèses du précalcul (`HYP` dans `population.py`, une quinzaine, plusieurs « à vérifier ») n'apparaissent pas sur le site, contrairement à celles du moteur.
- **Sources** : `source`, `references`, `annonce.source`, sources de programme, sources de levier, sources du méta-précalcul : même forme {titre, url}, mais aucun identifiant commun ni numérotation (une même publication est recopiée plusieurs fois).
- **Textes périmés** :
  - Méthode : « effets par décile seulement pour l'impôt sur le revenu » (faux depuis le précalcul) ;
  - notes de mesures « la population synthétique ne connaît pas l'âge des enfants / ne distingue pas les veufs » (le recensement donne l'âge et le statut conjugal) ;
  - « population synthétique » dans 8 commentaires et descriptions du moteur.

## 4. Ordre proposé (rapport gain / coût)
1. **Peu coûteux, gain net** :
   - baliser `anneeEuros` partout (vérifier l'année de chaque source LFI, PS, Attal, Philippe) ;
   - constantes du SMIC tirées de la législation exportée ;
   - textes périmés ;
   - URL manquantes.
2. **« À calculer » les plus lourds** (heures supplémentaires, cantine, université, GAFAM, flat tax, Dutreil, IR des jeunes) : jusqu'à 36 Md€ d'effets qui passeraient de « repris » à « calculé ».
3. **Unifier la nature d'un chiffre** en un seul champ (schéma, données, interface, tests).
4. **Registre unique des sources** (identifiant, numérotation, une publication = une entrée).
5. **Une seule population pour l'IR** : remplacer les cellules IRCOM par les foyers du précalcul calés sur l'IRCOM et la DGFiP (corrige aussi la tranche à 41 %), ou l'inverse.
6. **Remplacer le curseur unique « part réalisée »** par une décote par nature de mesure (lutte contre la fraude, économies non documentées, recettes nouvelles), sourcée si possible (HCFP, Cour des comptes).
7. **Diffusion du SMIC**, puis brancher son coût public.

## 5. Un même objet, plusieurs modèles (le problème des ménages, ailleurs)
Pour les ménages, on avait plusieurs objets « ménage » calculés différemment selon la mesure. Le même schéma se retrouve presque partout. Chaque mesure a son propre agrégat (constante dans `_assiettes.ts` ou paramètre par défaut), avec sa source et son année. Rien ne garantit que deux mesures qui touchent le même objet voient le même objet, et leurs interactions ne sont pas comptées.

| Objet | Représentations actuelles | Incohérences constatées |
|---|---|---|
| **Ménages** | cas types OpenFisca (`cas-types.json`) ; micro-simulation IR (11 520 cellules IRCOM, revenus 2024) ; précalcul (20 000 ménages du recensement, législation 2025) ; consommation par quintile (`conso-quintiles.json`, taux d'épargne) ; agrégats Insee (`menages-insee.json`) | IR 90,8 Md€ (micro-simulation) contre 88,1 (précalcul) ; deux réformes de l'IR ne se cumulent pas ; TVA par décile estimée hors population |
| **Salariés du privé** | allègements (`ALLEGEMENTS` : 75 Md€, 4 tranches de SMIC, 47 % des bénéficiaires entre 1 et 1,2 SMIC) ; masse salariale (`MASSE_SALARIALE_PRIVEE` 739 Md€, Urssaf) ; CSG activité (111 Md€, Fipeco) ; SMIC (0,23 Md€ par point, Montaigne) ; précalcul (OpenFisca : 30,6 Md€ de réduction générale, sa propre distribution) ; IRCOM (930 Md€ de salaires déclarés, public compris) | cinq distributions des salaires, aucune partagée ; la distribution par tranche de SMIC des allègements n'est pas celle du précalcul |
| **Agents publics** | `EMPLOI_PUBLIC` (DGAFP fin 2024 : 5,85 M, 2 742 € net) ; point d'indice (240 Md€ de masse, paramètre) ; postes (coût moyen, paramètre) ; précalcul (5,5 M d'agents civils, Insee 2023) | deux effectifs (5,85 contre 5,5 M), deux années ; masse salariale publique sans lien avec les effectifs |
| **Retraités, pensions** | dépenses de retraite de la référence (COR, 422 Md€) ; modèle par génération (`_retraites.ts`) ; CSG remplacement (3,9 Md€ par point, Fipeco) ; précalcul (371 Md€ de pensions par taux de CSG, DREES) ; IRCOM (393 Md€ déclarées) | `csg-taux` mélange déjà deux sources (point de CSG Fipeco × parts du précalcul) |
| **Chômeurs** | assurance chômage (`ASSURANCE_CHOMAGE` : 37 Md€ d'allocations) ; coût d'un point de chômage (hypothèses : 45,3 Md€ Unédic / 7,7 points) ; précalcul (chômage déclaré au recensement) | 37 contre 45,3 Md€ pour la même dépense |
| **Entreprises** | IS (2,8 Md€ par point, paramètre ; 69,3 Md€ DGFiP) ; impôts de production (`PRODUCTION` : CVAE, CFE, C3S) ; allègements ; cotisation sur les salaires ; aides aux entreprises (Sénat : 211 Md€ au sens large) ; rachats d'actions ; TTF ; superprofits et multinationales (non calculables) | aucun objet « entreprises » : une baisse des impôts de production augmente l'IS (ils sont déductibles), une baisse d'allègements aussi ; ces interactions sont ignorées ; les aides (211 Md€) recoupent les allègements (75) et les dépenses fiscales sans contrôle de double compte entre mesures |
| **Aides au logement** | mesure `aides-logement` (16,5 Md€, PLF 2027) ; précalcul (15,6 Md€, DREES 2023) | deux montants de base pour la même prestation |

**Ce qu'unifier voudrait dire.** Un « compte de référence » par objet, chargé une fois, avec une année et une source, utilisé par toutes les mesures qui le touchent, et porté dans le temps par le même facteur (`ctx.scale`) :
1. **Ménages** : la population du précalcul devient la seule. La micro-simulation IR est recalée dessus (ou ses foyers sont calés sur l'IRCOM et la DGFiP). Cas types et déciles en sont des vues.
2. **Salariés** : une distribution par tranche de SMIC, public et privé séparés, tirée du précalcul. Elle sert aux allègements, au SMIC, aux cotisations et à la CSG activité, avec un contrôle sur les totaux Urssaf.
3. **Agents publics** : un seul compte (effectifs et masse par versant, DGAFP), partagé par point d'indice, postes, arrêts maladie et le calage du précalcul.
4. **Retraités** : la masse des pensions de la référence (COR), répartie par taux de CSG et par décile selon le précalcul.
5. **Entreprises** : une base de sociétés existe désormais en étude (partie 2, bilans INPI calés sur la DGFiP) ; à défaut, un compte agrégé unique (masse salariale par tranche, valeur ajoutée, excédent, base et produit de l'IS, impôts de production, aides). Les mesures le modifient et les interactions sont calculées une fois : déductibilité des impôts de production et des cotisations de la base de l'IS.
6. **Chômage** : une seule dépense d'indemnisation, partagée par la mesure et par la rétroaction d'Okun.

Coût : important, mais par objet et dans l'ordre ci-dessus. Les salariés et les agents publics sont les plus simples et règlent aussi le SMIC ; les entreprises demandent d'abord de choisir les sources du compte agrégé.


---

# Partie 2 — Base d'entreprises (étude du 14/12/2026, non branchée sur le moteur)
Scripts : `scripts/telecharger.py entreprises` (manifeste daté `sources/manifeste.json`), `scripts/inpi_comptes.py`, `scripts/gleif_groupes.py`, `scripts/base_entreprises.py` ; services compose `telecharger`, `inpi-comptes`, `gleif-groupes`, `base-entreprises`. Données dans `donnees-brutes/entreprises` (≈ 5,7 Go, non versionnées).

**Comptes saisis INPI** (15/12/2026) : stock JSON `stock_RNE_comptes_annuels_NIVEAU1_20260320_1400.zip` (4,3 Go, 6,6 M de dépôts depuis 2014), téléchargé à la main depuis data.inpi.fr (« Mes accès SFTP RNE », compte personnel de l'utilisateur, quota 10 Go/jour) dans `donnees-brutes/entreprises/inpi/`, inscrit au manifeste avec son SHA-256. Licence de réutilisation des informations du RNE (INPI, homologuée) : réutilisation libre, citer « INPI, comptes annuels du RNE » et la date des données ; on ne publie que des agrégats, on ne versionne pas les fichiers. 40 fichiers du stock ont une liste JSON non refermée : relus dépôt par dépôt. Banques (liasse B) et assurances (liasse A) : résumés de 9 à 15 postes, sans impôt (vérifié dans le stock et la documentation) ; le reste de la finance est pris à l'IS net DGFiP (3,4 Md€), sans modèle par société.

**Règle des sources** : un prélèvement, une source, celle de l'administration qui le perçoit (IS : DGFiP ; C3S : Urssaf via CCSS et CPO ; surtaxe des grandes entreprises : rapport AN n° 3189 ; cotisations et allègements : Urssaf). Eurostat et Ésane ne servent qu'aux recoupements (les données d'entreprises Eurostat pour la France sont Ésane). Pièges : groupe (Ésane, surtaxe) contre société juridique (INPI, C3S) ; redevable intégré fiscalement (DGFiP) ; produits bancaires bruts comptés comme CA (DGFiP, finance) ; années (Ésane 2023, DGFiP 2024 provisoire).

**Méthode** : 594 000 bilans publics INPI (2023, sinon 2024 ou 2022) sur l'univers Sirene des sociétés commerciales actives, calés sur la DGFiP (nombres et CA par dixième, nombres par secteur), Sirene (sociétés de 50 salariés et plus, unités GE et ETI) et Ésane (EBE GE+ETI et PME) ; poids 1 au-delà de 1 Md€ de CA, bornés au-delà de 19 M€.

**Contrôles indépendants (exercice 2023)** :
| Contrôle | Base | Référence |
|---|---|---|
| C3S | 5,09 Md€ | 5,23 Md€ (CCSS, recette 2024) |
| C3S de l'industrie B-E | 1,82 Md€ (36 %) | 1,43 Md€ (29,6 %, CPO, recette 2023) |
| Groupes ≥ 3 Md€ / 1-3 Md€ (GLEIF) | 112 / 344 | 135 / 239 redevables de la surtaxe 2025 |
| CA par secteur | −3 à −21 % ; immobilier +117 % | DGFiP 2023 |
| IS (résultat d'exploitation × barème) | dixièmes 2 à 9 proches ; dernier dixième 76 Md€ | 57,5 Md€ (DGFiP, IS brut) |
| IS déclaré (ligne HK ou 306 des comptes saisis INPI, 82 % des bilans appariés, le reste imputé par dixième) | 60,5 Md€ ; dernier dixième 48,9 Md€ | 61,6 Md€ IS net (50,7 au dernier dixième), DGFiP 2023 |
| IS déclaré par secteur (comparé à l'IS net DGFiP, comme la ligne comptable) | industrie +5 %, commerce +1 %, santé-enseignement +1 % ; construction −24 %, services aux entreprises −23 %, information −50 %, finance −42 %, immobilier +169 % | DGFiP 2023, IS net par secteur |

**Vérification face au macro** (18/12/2026, `scripts/verifier_entreprises.py`, service `verifier-entreprises`) :
- **Méthode** : 277 comparaisons avec Ésane 2023 (secteur × catégorie : CA, EBE, résultat courant, résultat net, nombre), la DGFiP (IS 2023 par dixième et par secteur), l'Urssaf (entreprises employeuses par tranche) et la CCSS (C3S).
- **Classement** : chaque écart est classé concordant (≤ 1 %), similaire (≤ 10 %), possible (≤ 25 %), improbable (≤ 60 %) ou erreur (au-delà, ou signes opposés). Rien n'est masqué. Chaque ligne indique si le chiffre est calé, et si l'écart est attendu par différence de champ et va dans le sens prévu.
- **Contrôles unitaires** : bilans aux montants invraisemblables, poids élevés de grandes sociétés. La liste des SIREN reste locale (`donnees-brutes/entreprises/verification_2023.json`).
- **Premiers résultats** :
  - **Proches du macro** : CA total (+0,7 % face à Ésane, concordant) ; résultat courant total (−3 %), IS net total (−2 %, DGFiP) et C3S (−3 %), similaires. PME de l'industrie, de la construction et du commerce : possibles. Hors chiffres calés, seules 7 comparaisons sur 247 sont concordantes à 1 %.
  - **EBE faux** : −2 438 Md€ au total contre 425. Quatre bilans dépassent 50 Md€ (−2 765 Md€ d'EBE à eux quatre). Le calage sur l'EBE Ésane des PME a donc été faussé par ces bilans.
  - **EBE mal réparti entre secteurs**, même là où le total des ETI+GE est calé : industrie −64 %, commerce +119 %.
  - **Résultat net** : +692 % (+1 884 Md€ dus aux quatre mêmes bilans), en plus des dividendes entre sociétés d'un même groupe.
  - **Immobilier** : nombre, CA, EBE et IS 1,8 à 2,7 fois trop élevés.
  - **Services aux entreprises (ETI+GE)** : résultat courant +292 %.
  - **Entreprises employeuses** : −14 à −22 % de 20 salariés et plus face à l'Urssaf. C'est dans le sens attendu : l'Urssaf compte aussi les associations, et la tranche Sirene date parfois.
- **Fiabilité par case** (pire statut du CA, de l'EBE et du résultat courant) : toutes les cases ETI+GE sont en erreur, sauf la santé-enseignement (possible une fois les écarts attendus excusés). Les PME de l'industrie, de la construction et du commerce sont « possibles ».

**Reste à faire, avec les essais déjà tentés** (résumé dans le TODO) :
1. ~~IS réel~~ fait le 15/12/2026 (comptes saisis INPI). La ligne comptable est nette des crédits d'impôt (CIR) : on la compare à l'IS net DGFiP. Fiable par taille (total −2 %, dernier dixième −3 %), pas par secteur. Essais du 15/12/2026 : plafonner l'impôt exceptionnel des petites sociétés au-delà du poids 1 (99e centile par secteur × dixième) ne ramène l'immobilier que de +169 à +119 % et abîme les dixièmes 3 à 5 (−25 à −48 %) : abandonné. Reclasser l'impôt des filiales GLEIF dans le secteur de leur mère française (hypothèse de l'intégration fiscale) : industrie −1 %, mais services aux entreprises +34 % et immobilier encore +107 % (l'excès vient de petites sociétés immobilières hors GLEIF) : non concluant. L'immobilier a aussi un CA deux fois trop élevé à nombre de sociétés calé : c'est la pondération du secteur qui est en cause.
   Piste complémentaire : rapports pays par pays publics des groupes de plus de 750 M€ (directive UE 2021/2101), rassemblés par Taxplorer (EU Tax Observatory, https://www.taxplorer.eu/data/, CC BY-NC-ND). Au 24/11/2026, seulement 17 groupes à siège français pour l'exercice 2025 ; leurs premiers rapports sont dus au 31/12/2026. À revoir au premier semestre 2027.
2. Immobilier (+117 %) : beaucoup de CA légitimement codé 68.20B (foncières de groupe, franchiseurs qui vivent des loyers de leurs franchisés comme McDonald's France), plus des sociétés HLM en partie exonérées d'IS et quelques codes douteux (START PEOPLE, intérim). Trouver comment la DGFiP classe ces sociétés avant de corriger quoi que ce soit.
3. C3S de l'industrie (+30 %) : non expliqué ; la déduction des taxes sur les produits pétroliers (L651-5 CSS) ne pèse qu'environ 0,05 Md€.
4. Groupes : GLEIF ne rattache que 11 227 sociétés françaises à une mère ; les petits groupes restent éclatés.
5. Masse salariale : absente de l'extrait INPI (comptes complets), d'où pas de calage sur l'Urssaf. Elle figure pourtant dans la liasse : postes FY (salaires) et FZ (charges sociales) des comptes complets, 250 et 252 des comptes simplifiés. Mesure du 18/12/2026 sur les bilans 2023 du parquet détaillé, rattachés à la tranche d'effectif Sirene :
   - les salaires ne sont présents que dans 64 % des dépôts publics et 6 % des dépôts « partiellement confidentiels » ;
   - total : 389 Md€, contre 703 Md€ pour l'Urssaf ;
   - rapport à l'Urssaf par tranche : 0,31 (0 à 9 salariés), 0,36 (10 à 19), 0,46 (20 à 49), 0,64 à 0,72 (50 à 1 999), 0,54 (2 000 et plus) ;
   - un calage par tranche est donc possible, en ajoutant ces postes à `inpi_comptes.py`.

   Le parquet détaillé lui-même (Signaux Faibles sur data.gouv.fr) ne remplace pas le stock RNE téléchargé à la main, pour deux raisons :
   - **montants plafonnés** : ils sont stockés en entiers 32 bits, donc bornés à ±2 147 483 647 €. En 2023, 645 montants sont plafonnés, dont le CA d'environ 560 grandes sociétés ;
   - **impôt sous-évalué** : l'impôt atteint 24,7 Md€ contre 59,8 Md€ dans le stock. L'écart vient de six impôts de comptes consolidés (type K) plafonnés.

   Hors de ces cas, les deux sources concordent : 97 % de montants identiques sur 684 000 bilans appariés.

   Les exonérations Urssaf par tranche de taille (77,4 Md€ d'allègements généraux en 2024) servent dès maintenant à répartir les allègements par taille.
6. Moteur : rendement d'un point d'IS à 2,57 Md€ (bénéfice taxé à 25 % : 256,8 Md€ en 2025, DGFiP) au lieu de 2,8 (proposé, non appliqué).


---

# Partie 3 — Dépenses publiques par fonction (étude du 15/12/2026)
**Onglet « Dépenses publiques »** (`src/ui/components/DepensesPanel.tsx`, consultatif) : grille fonction × sous-secteur sans doubles comptes, 2019-2025 ; un clic donne sous-fonctions et natures, et pour les organismes nationaux les opérateurs et les ODAC non opérateurs. Données chargées à la demande. Test `tests/depenses.test.ts` (la grille s'additionne, total 2025 = moteur). Détails rattachés le 15/12/2026, chacun avec son script, son service et son recoupement Insee (affichés dans l'onglet) :
- **État** (`etat_missions.py`) : exécution 2025 par mission et programme, d'après le projet de loi de règlement 2025 en HTML au Sénat (n° 726) ; economie.gouv.fr (situation mensuelle) bloque les robots. Budget général 578,0 Md€ dont remboursements et dégrèvements 141,4 ; compte Pensions 69,3 ; prélèvements sur recettes 69,0 (dont UE 23,0). Budget hors remboursements + Pensions + prélèvements = 575,0 contre 607,7 pour l'Insee (non consolidé) : 32,7 non expliqués (cotisations employeur au compte Pensions, intérêts courus, crédits d'impôt…). Rattachement mission → fonction fait à la main, indicatif.
- **Collectivités** (`collectivites_ofgl.py`) : 8 niveaux OFGL 2019-2025 (agrégation côté serveur). Personnel OFGL 100,6 contre 97,0 Insee en 2025 (écart de 2 à 4 % chaque année), équipement 71,5 contre 73,3 ; total additionné 380,4 contre 335,5 (flux entre niveaux).
- **Sécurité sociale** (`secu_ondam.py`) : branches 2025 (loi d'approbation des comptes, n° 727), ONDAM 2025 constaté 265,4, détaillé par sous-objectif d'après l'annexe 3 de la loi d'approbation des comptes (PDF de l'Assemblée, tableau 5 : soins de ville 113,7, établissements de santé 109,4, personnes âgées 17,3, handicapées 15,6, FIR 6,1, autres 3,3), ONDAM 2026 rectifié (273,3) et 2027 (278,7) par sous-objectif d'après le PLFSS 2027 transmis au Sénat (n° 138), pas la loi promulguée. Le FIR (6,0 en 2026) éclaire l'écart santé des ODAC (ARS).
**Version légère branchée sur le moteur (15/12/2026)**, sans toucher aux postes du moteur :
- chaque mesure de dépense porte une case Insee (`fonction` dans les programmes, sinon déduite du modèle ou du poste : `src/engine/fonctions.ts`) ; les 64 dépenses ciblées « autres » sont rattachées à la main (null si mixte ou non ventilable), test à l'appui ;
- `depenses_publiques.py` écrit aussi `assiettes-insee.json` (88 cases 2025 : fonctions, sous-fonctions, sous-secteurs, rémunérations D1) ; la vraisemblance s'en sert quand aucune assiette précise n'est reconnue. Les enveloppes (objectifs globaux désactivés) sont cumulées à part des mesures détaillées, pour ne pas compter deux fois ;
- onglet Dépenses publiques : programmes 2027 répartis par fonction, et comparaison européenne (`europe_cofog.py`, service `europe-cofog`, Eurostat gov_10a_exp en % du PIB, 2024 : France 57,3 % contre 49,2 % pour la zone euro, dont protection sociale +3,7 points, santé +1,5).
- Laissés hors rattachement : aide au développement (plus large que GF0102) et aides aux entreprises (mêlent subventions et niches fiscales).
Reste à faire, seulement si la version légère montre ses limites : refonte des postes du moteur sur la nomenclature Insee.

**Arbre (Insee, 2019-2025)** : `scripts/depenses_publiques.py`, service `depenses-publiques`, tableaux Insee 3.301 à 3.307 (comptes 2025, créés le 30/11/2026), inscrits au manifeste. Sortie `src/data/depenses/apu-cofog.json` : par année, sous-secteur (ensemble, administration centrale, **État**, **ODAC**, administrations locales, sécurité sociale), 10 fonctions et 69 sous-fonctions, dépense consolidée (le tronc) et non consolidée, 10 natures. Contrôles exacts à 0,003 Md€ près sur 2019-2025 (natures, fonctions, sous-fonctions, État + ODAC = centrale, somme des sous-secteurs = ensemble, consolidation bornée par les transferts). **Total 2025 : 1 714,1 Md€, égal à la référence du moteur** ; 2024 : 1 672,6 contre 1 671,8 chez Eurostat (révision). Tronc consolidé 2025 : État 479,4, ODAC 124,0, administrations locales 327,9, sécurité sociale 782,8.

**Opérateurs (PLF 2027)** : `scripts/operateurs_etat.py`, service `operateurs-etat`. Sortie `src/data/depenses/operateurs-2026.json` : 178 lignes (opérateurs seuls avec SIREN, ou catégories comme les 71 universités), budgets initiaux 2026, emplois LFI 2026, mission et programme chef de file, part classée ODAC par l'Insee (rapprochement par nom avec la liste OP-ODAC 27 : 423 sur 426, dont 5 par nom approché). Charges 97,0 Md€ (personnel 37,0, fonctionnement 28,1, intervention 31,8, amortissements 4,0), 478 000 ETPT ; part classée ODAC 80,2 Md€.
- Recoupement : **personnel des opérateurs classés ODAC 31,2 Md€ (2026) contre rémunérations des ODAC 31,1 (Insee 2025)**. Dépense hors investissement : 76,6 contre 107,0 Md€. L'écart vient d'ODAC qui ne sont pas opérateurs, visibles par fonction : radio et télévision 6,1 (audiovisuel public), transports 21,3 contre ≈ 4,4 pour AFITF et VNF (SNCF Réseau probablement, non vérifié), R-D en affaires économiques 21,8 et tutelle de l'économie 19,2 (organismes à identifier).
- Opérateurs classés hors ODAC : France Travail, agences de l'eau, CROUS (26 sur 27), ENIM, Société des grands projets, Pass Culture…
- **Écart de 30 Md€, analyse du 15/12/2026**, intégrée à `operateurs_etat.py` (champs `recoupement.par_fonction` et `odac_hors_operateurs` ; pypdf ajouté à l'image des données ; comptes INPI lus s'ils sont présents) : la [liste Insee des ODAC 2024](https://www.insee.fr/fr/statistiques/fichier/8988934/Liste_ODAC_SD2024.pdf) (PDF, 701 entités, mai 2026) range chaque organisme dans une fonction. Les opérateurs rattachés par nom à cette liste donnent, en Md€ (Insee 2025 hors investissement / opérateurs 2026 hors amortissements, part ODAC) :
  - services généraux et enseignement réunis : 30,1 / 31,0, donc **concordant** (la recherche des universités est classée par l'Insee en recherche fondamentale, d'où −7,9 en enseignement et +7,0 en services généraux) ;
  - affaires économiques : 48,0 / 33,2, écart 14,8. Hors opérateurs : **SNCF Réseau** (charges d'exploitation 2024 ≈ 7,3, soit le chiffre d'affaires moins le résultat d'exploitation des comptes sociaux INPI), les 11 OPCO (associations, absentes de l'INPI, non chiffrés), les entités Bpifrance, CDG Express, SAGESS, CPSSP, AMF, FGDR, CDR, Caisse nationale des autoroutes ;
  - santé : 10,1 / 2,5, écart 7,6. Hors opérateurs : EFS, comités de protection des personnes, maisons des adolescents. Piste à vérifier : le fonds d'intervention régional (FIR), versé par les ARS, est hors budget opérateur ; montant national non lu (l'enveloppe du Centre-Val de Loire est de 206 M€ en 2024) ;
  - culture et médias : 8,1 / 3,3, écart 4,8. **Audiovisuel public** d'après les comptes INPI 2024 (même approximation) : France Télévisions ≈ 3,2, Radio France ≈ 0,74, France Médias Monde ≈ 0,33, ARTE France ≈ 0,23, soit ≈ 4,5 ; plus INA et TV5 Monde (absents de l'INPI) ;
  - protection sociale : 3,5 / 0,5, écart 3,0 (AGS, garantie des salaires, et FIPHFP : non chiffrés) ;
  - autres fonctions : écarts inférieurs à 1.
  - Les opérateurs ne sont pas consolidés entre eux, alors que l'Insee l'est (France Compétences vers OPCO, AFITF vers SNCF Réseau, ANR vers universités) : l'écart réel est donc un peu plus grand que 30.

Première version (Eurostat gov_10a_exp, 2022-2024, État et opérateurs réunis), remplacée le même jour par l'Insee. Contrairement aux ménages et aux entreprises, ce n'est pas un échantillon pondéré : les comptes sont exhaustifs, rien n'est calé.

**Cohérence interne (2022 à 2024)** : exacte. Natures = total, fonctions = total, sous-fonctions = fonction, sous-secteurs − transferts internes = total consolidé, à 0,000 Md€ près (2024 : 1 778,5 − 106,7 = 1 671,8).

**Recoupement avec le moteur** (référence 2025, comptes 2024) :
| Élément | Moteur | COFOG 2024 | Lecture |
|---|---|---|---|
| Dépense totale | 1 714,1 (2025) | 1 671,8 | +2,5 % en un an |
| Intérêts | 65,7 (D41, 2025) | 60,2 (D4) | cohérent |
| Retraites | 422 (COR 2025) | pensions vieillesse 362,2 + survie 40,3 = 402,5 | ≈ +5 % : un an et un périmètre COR un peu plus large |
| Santé | 265 (ONDAM 2025) | 261,2 | périmètres différents (indemnités journalières en « maladie et invalidité » GF1001) |
| Chômage | 45,3 (Unédic) ; 37 d'allocations (`ASSURANCE_CHOMAGE`) | 48,5 (dont prestations 40,7) | la COFOG ajoute ASS et frais de gestion |
| Défense | 50,5 (budget des armées) | 54,2 | cotisations de retraite imputées des militaires |
| Emploi public | 5,85 M × 2 742 € nets ≈ 192 Md€ nets | rémunérations 362,1 (coût employeur) | cohérent |
| Collectivités | personnel 81,3 ; fonctionnement 221,2 (DGCL 2025) | 95,2 ; ≈ 235,7 | les comptes nationaux incluent les organismes locaux (SDIS, CCAS, EPLE) |

**Suite possible** (écrite pour la première version Eurostat ; fait depuis : arbre Insee 2025, missions de l'État, ONDAM par sous-objectif, OFGL) : 2025 dès publication par Eurostat (absente au 21/10/2026) ; séparer l'État de ses opérateurs (Insee, comptes des administrations par sous-secteur, à trouver) ; feuilles détaillées pour les grosses entités (missions de la loi de finances, jaune « Opérateurs », sous-objectifs de l'ONDAM, Unédic) avec un poste d'écart budget / comptabilité nationale ; enfin remplacer le poste « autres » (849 Md€) par l'arbre et rattacher les assiettes des mesures (emploi public, opérateurs, collectivités) à ses nœuds.

**Sources repérées le 15/12/2026 pour le détail** (fichiers ouverts, vérifiés sauf mention) :
- Insee, comptes nationaux 2025, « Dépenses des administrations publiques ventilées par fonction » (https://www.insee.fr/fr/statistiques/8988847, tableaux T_3301 à T_3307, créés le 30/11/2026) : **2025**, 2009-2025, par fonction et sous-fonction et par opération, avec **l'État (3.303) et les opérateurs (ODAC, 3.304) séparés**. Remplace Eurostat comme base de l'arbre (2025 au lieu de 2024).
- data.economie.gouv.fr, PLF 2027, opérateurs (publiés en nov. 2026) : budgets initiaux 2026 opérateur par opérateur avec SIREN (compte de résultat : personnel, fonctionnement, intervention ; dépenses par destination), emplois des opérateurs, subventions par opérateur et par programme et action, liste OP-ODAC (423 organismes, appartenance à la liste Insee des ODAC).
- data.economie.gouv.fr, « PLF 2025 - Dépenses 2025 du BG et des BA selon nomenclatures destination et nature » (2 415 lignes : mission, programme, action, titre). Pas d'équivalent ouvert repéré pour 2026-2027 ni pour l'exécution 2025 : la Situation mensuelle de l'État de décembre 2025 (définitive, PDF DGFiP) donne l'exécution par mission ; les PAP et l'état B du PLF 2027 sont en PDF.
- data.ofgl.fr (OFGL) : comptes consolidés des départements 2012-2025, des groupements à fiscalité propre 2018-2025, des syndicats 2018-2025 (collectivité par collectivité). Communes et régions : à confirmer.
- ONDAM 2025 par sous-objectif : annexe 3 du PLACSS 2025 et rapport de la CCSS (PDF) ; 265,9 Md€ votés, sous-exécution de 0,5 Md€ (Sénat).
- Emploi public par ministère : chiffres clés 2026 de la DGAFP (effectifs 2024 par employeur, PDF) ; fichiers par ministère non trouvés.
