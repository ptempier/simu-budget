# Méthode, architecture et données

Document pour un développeur : comment le simulateur est construit, d'où viennent ses données et comment les régénérer.
Ce qui reste à faire est dans [TODO.md](../TODO.md) ; ce qui a été fait, avec les chiffres mesurés à chaque étape, dans [HISTORIQUE.md](HISTORIQUE.md).

---

## 1. Principes

| Principe | Conséquence concrète |
|---|---|
| **Moteur de calcul pur** | `src/engine` : du TypeScript sans React, sans DOM ni I/O. Mêmes entrées → mêmes sorties. Un test d'architecture (`tests/architecture.test.ts`) interdit au moteur d'importer l'UI ou les données, et à une mesure d'en importer une autre. |
| **Une mesure = un module isolé** | Chaque modèle de mesure est un fichier qui expose ses paramètres et `apply()`. Il retourne des **deltas** et ne touche jamais l'état global. |
| **Données séparées du code** | La situation de départ et les programmes sont des fichiers JSON validés par zod, datés et sourcés. |
| **Hypothèses visibles** | Élasticités, multiplicateurs et taux d'intérêt sont des paramètres réglables. Chaque chiffre affiche sa source ou porte la mention « hypothèse ». |
| **Pas de backend** | Tout le calcul tourne dans le navigateur. Le site est statique : nginx en local (port 8095), GitHub Pages en ligne. Les calculs lourds (OpenFisca) sont faits hors ligne et exportés en JSON (section 7). |
| **Scénario = donnée sérialisable** | Le scénario (programme, mesures, paramètres, hypothèses) est encodé dans l'URL : partageable et réutilisable comme cas de test. |

**Neutralité.** Les programmes sont des données sourcées (lien, date). Le chiffrage vient de nos hypothèses et non des annonces des candidats, et l'interface le dit ; le chiffre annoncé par le candidat est affiché à côté (onglet « Annoncé / simulé »). C'est un outil d'**ordres de grandeur**, pas un modèle de l'Insee ni de l'OFCE.

**Programmes 2027.** Ils ne sont pas tous publiés et évoluent vite : le format JSON permet de les ajouter ou de les mettre à jour sans toucher au code. Revérifier les sources avant toute mise à jour.

## 2. Organisation du dépôt

```
src/engine/            moteur PUR (aucun import React/UI/données — vérifié par un test)
  types.ts             contrats : Baseline, MeasureDef, Effects, Scenario, YearResult
  hypotheses.ts        jeux prudent / central / optimiste
  projection.ts        boucle annuelle : PIB, recettes, dépenses, intérêts, dette, chômage
  registry.ts          catalogue des modèles de mesures
  measures/*.ts        UNE mesure par fichier, qui ne retourne que des deltas
                       (_assiettes.ts : assiettes sourcées ; _retraites.ts : modèle par génération)
  microsim/            micro-simulation de l'IR : population de cellules en colonnes, calage, barème
  annonces.ts, perimetre.ts, vraisemblance.ts, multiplicateurs.ts, menages.ts, casTypes.ts,
  deciles.ts, fonctions.ts, historique.ts
src/data/              données JSON validées par zod
  baseline-2025.json   comptes 2025 (Eurostat, INSEE, COR, Unédic, DGFiP) + trajectoire + sources
  programmes/*.json    un fichier par programme ; chaque mesure a une source et une fiabilité
  catalogue.json       mesures prêtes à l'emploi (Ukraine, défense, AME, revenu universel…)
  legislation/         paramètres IR (revenus 2024) exportés d'OpenFisca, barèmes alternatifs
  population/          agrégats DGFiP et IRCOM de calage de la micro-simulation IR
  menages/             cas types OpenFisca, consommation par quintile
  depenses/            arbres de dépenses publiques (Insee, opérateurs, OFGL, État, Sécu, Europe)
  historique.json      comptes des APU 1999-2025 (Eurostat)
  polradar/            chiffrages annoncés importés de Polradar
  microsim.ts          construit et cale la population IR au chargement, expose le service
src/ui/                React + Recharts, sans calcul métier
precalc/               précalcul Python / OpenFisca (population de ménages, leviers, cas types)
precalc/donnees/       entrées versionnées du précalcul (échantillon RP 2021, loyers, non-salariés…)
public/precalc/        sorties du précalcul (index.json + un JSON par levier, nommé par empreinte)
scripts/               imports et préparation des données (un service docker compose par script)
sources/manifeste.json fichiers sources téléchargés ou appelés, avec date et empreinte
bench/openfisca/       banc d'essai OpenFisca (scripts Python)
tests/                 vitest : mesures, invariants, données, golden snapshots, architecture, précalcul
donnees-brutes/        gros fichiers sources téléchargés (non versionnés)
```

Onglets de l'interface (`src/ui/App.tsx`, `ONGLETS`) : Synthèse (ouvert par défaut), Atelier (identifiant `simulation` dans l'URL), Comparer les programmes, Ménages, Population, Dépenses publiques, Annoncé / simulé, Chiffrages Polradar, Hypothèses, Méthode & sources.

## 3. Le contrat d'une mesure

`MeasureDef` (`src/engine/types.ts`) : `id`, `label`, `categorie`, `description`, `sources`, `params` (min, max, pas, unité, défaut : ils génèrent les curseurs), `incertitude`, `effetsNonChiffres` facultatifs, `instrument` (pour les multiplicateurs, défaut : demande), `precalc` (leviers précalculés requis, chargés à la demande) et `apply(params, ctx) → Effects`, **pure**, qui ne retourne que des deltas par rapport à la référence (Md€ par poste de recettes et de dépenses, plus `chomagePts`).

- Le moteur additionne les `Effects` de toutes les mesures actives, puis applique les rétroactions macro. Les mesures restent indépendantes les unes des autres (limite discutée dans [l'analyse du moteur](analyses/2026-12-17-moteur.md)).
- **Créer une mesure perso dans l'interface** consiste à instancier un modèle générique (`depense-ciblee`, `recette-ciblee`, `tva-taux-normal`…) avec ses propres chiffres.
- **Variante d'une mesure** : même modèle, autres paramètres. Le programme fournit les valeurs par défaut ; un bandeau « programme modifié » et un bouton de retour restaurent l'original (`ecartsAuProgramme`).

### Ajouter une mesure
1. Créer `src/engine/measures/ma-mesure.ts` qui exporte un `MeasureDef` (paramètres et fonction `apply` pure).
2. L'ajouter dans `registry.ts`.
3. Si ses paramètres par défaut ne sont pas neutres, déclarer des paramètres neutres dans `tests/measures.test.ts`, puis ajouter un test de sens ou d'ordre de grandeur.
4. Vérifier les fichiers qui aiguillent encore sur le nom du modèle (`menages.ts`, `deciles.ts`, `casTypes.ts`, `fonctions.ts`, `annonces.ts`, `vraisemblance.ts` : voir la section 4 de [l'analyse du moteur](analyses/2026-12-17-moteur.md)) ; aucun test ne signale un oubli.

### Ajouter ou mettre à jour un programme
Créer `src/data/programmes/xxx.json`, puis l'importer dans `src/data/index.ts`. Le schéma et la cohérence des paramètres sont vérifiés par les tests. Les snapshots golden changent ensuite : valider avec `test:update` en relisant les écarts.

## 4. Modèle de projection

### 4.1 Boucle annuelle (`projection.ts`)
- PIB nominal(t) = PIB(t−1) × (1 + croissance réelle + inflation) ; solde = recettes − dépenses − charge d'intérêts ; dette(t) = dette(t−1) − solde + ajustement stock-flux.
- Indicateurs : déficit, dette et prélèvements obligatoires en % du PIB, solde primaire, impact de chaque mesure en Md€.
- Horizon de 5 à 30 ans par pas de 5 ; la projection est toujours calculée à l'horizon maximal.

### 4.2 Trajectoire de référence calée
Données dans `baseline-2025.json` → `trajectoire`, chacune sourcée :
- base 2025 Eurostat : PIB 2 991,1, dette 3 460,1 (3 306,1 fin 2024), intérêts 65,7, recettes 1 562,5, dépenses 1 714,1 ; ventilation sourcée (gov_10a_main) : cotisations effectives 446,3 (D611 + D613), autres impôts 349,0, recettes non fiscales 234,2 ;
- croissance potentielle : DSM 2025 de la Commission (IP 332, fiche France) pour 2025-2036, puis Ageing Report 2024 (annexe statistique) ;
- écart de production : +0,2 % (2025), −0,5 % (2026), fermé en 2030 (convention de la Commission) ; déduit des soldes conjoncturels du HCFP ;
- santé, dépendance, éducation en % du PIB (Ageing Report 2024) : seule la variation depuis 2025 est appliquée ; la dépendance et l'éducation vont dans `autres` ;
- 2026 = année prévue : solde primaire −2,74 %, intérêts 2,7 %, stock-flux +0,5 point (HCFP, avis n° 2026-6 sur le PLFG 2026, 2 novembre 2026). Le calage (≈ +0,2 point de PIB) est mis dans `autresImpots` et maintenu ensuite en part du PIB ;
- années connues (`trajectoire.previsions`, `trajectoire.inflation`, `trajectoire.tauxMarche`) : solde primaire et stock-flux observés, intérêts calculés ; le calage cumule d'une année connue à l'autre.

Dans le moteur :
- les dépenses suivent le PIB potentiel, les recettes le PIB effectif ; exceptions : retraites (% du PIB du COR), santé, dépendance, éducation (vieillissement), chômage (loi d'Okun sur l'écart de production de référence) ;
- le taux de marché va de `tauxMarginal` à `tauxLongTerme` (4,4 / 4 / 3,6 selon le jeu d'hypothèses) en 2055 ;
- le taux apparent se renouvelle à 1/maturité plus la dette nouvelle de l'an passé ;
- **prime de risque** : le taux des nouveaux emprunts monte de `sensibiliteTauxDette` point par point de dette au-delà de la dette de l'année de base (115,7 % du PIB en 2025), plus `ecartSeuilDette` (0 par défaut). La dette de départ n'en déclenche pas, car les taux de marché saisis la rémunèrent déjà. Coefficients : 0,03 en central, effet moyen « de près de 3 points de base » en zone euro de 2000 à 2019 ([Pamies, Carnot et Pătărău 2021, European Economy DP 141](https://economy-finance.ec.europa.eu/system/files/2021-06/dp141_en.pdf), p. 15) ; 0,02 en optimiste et 0,04 en prudent, dans la fourchette de 2 à 7 points de base de la littérature citée par la même étude (effet plus fort au-delà de 100 % du PIB, p. 16). Recoupements : ≈ 4 points de base sur les taux longs américains ([Laubach, Réserve fédérale, FEDS 2003-12](https://www.federalreserve.gov/pubs/feds/2003/200312/200312pap.pdf), p. 14) ; +1,5 à 2 points de taux réel pour une dette des économies avancées passée de 18 à 68 % du PIB, soit 3 à 4 points de base par point ([Rachel et Summers, Brookings 2019](https://www.brookings.edu/wp-content/uploads/2019/03/On-Falling-Neutral-Real-Rates-Fiscal-Policy-and-the-Risk-of-Secular-Stagnation.pdf), p. 8) ; ≈ 1 point de base sur l'écart de taux France-Allemagne rapporté au stock d'OAT, par simple corrélation historique ([Trésor, rapport sur la dette des administrations publiques, annexe au PLF 2027](https://www.vie-publique.fr/files/rapport/pdf/304888.pdf), p. 32). Laubach et Rachel et Summers mesurent le niveau général des taux, Pamies et le Trésor l'écart propre à un pays : pour la France dans la zone euro, c'est l'écart qui compte, d'où 0,03 et pas plus en central. Non vérifiés (téléchargement refusé) : FMI WP/25/142, Poghosyan (FMI 2012), CBO 2019, autour de 2 à 3 points de base. La Commission retient 0,06 × (dette − 90 %), mais pendant un an seulement, dans son scénario de tension financière ([Debt Sustainability Monitor 2025](https://economy-finance.ec.europa.eu/document/download/39b3b61d-42c1-46d7-8088-0aad82e8731e_en?filename=ip332_en.pdf), p. 37 et 47) : appliqué chaque année, il porterait la dette de certains programmes au-delà de 600 % du PIB en 2050. L'effet reste linéaire (pas de crise de confiance soudaine), et les taux n'agissent pas sur la croissance ;
- `YearResult` porte `echelle` (euros de l'année de base, utilisé par `annonces.ts`) et `stockFlux`.

Hypothèses : `ajustementCroissance` (−0,3 / 0 / +0,3 pt/an autour du profil Commission) ; inflation 2 %. Les anciens liens qui portent `croissanceReelle` sont filtrés au décodage.

Validation (`tests/trajectoire.test.ts`) : nourri du point de départ de la Commission, le moteur donne 141,5 % en 2036 pour 144,0 %. Les intérêts 2036 sont à 4,7 % du PIB pour 5,3 % : la Commission fait monter le taux de marché plus tôt (taux à terme dès 2035).

### 4.3 Conventions (corrigées après l'audit du 13/12/2026)
- **Taux et inflation (effet de Fisher).** Les taux saisis supposent 2 % d'inflation (`INFLATION_TAUX`, `hypotheses.ts`). Un écart d'inflation s'ajoute au taux des nouvelles émissions, puis passe au taux apparent au rythme du refinancement.
- **Retraites.** La législation de référence est la réforme de 2023 suspendue par la LFSS 2026 (`LOI_SUSPENSION`, tableau 1.4 du COR, juin 2026), cohérente avec la trajectoire du COR qui l'intègre. Une cible égale au palier (64 ans, 172 trimestres) redonne exactement la loi en vigueur. Non modélisé : l'assouplissement des carrières longues (tableau 1.5 du COR), sauf via l'âge légal.
- **Année des euros.** Les montants repris (`recette-ciblee`, `depense-ciblee`) ont un paramètre `anneeEuros`, le champ `annonce` aussi. Un montant publié en euros de 2032 est ramené en euros de 2025 au rythme du PIB nominal (`echelleNominale`) ; « Annoncé / simulé » affiche « (x Md€ en € de 2032) ». Sans balise, 2025 est supposé. Balisage : contre-budget RN en euros 2027, trajectoire RN 2031, retraites RN et niveaux Retailleau en euros 2032.
- **Multiplicateurs.** La ligne du tableau OFCE suit l'écart de production de l'année de l'impulsion.
- **SMIC.**
  - Le coût public reste un chiffrage agrégé (0,23 Md€ par point, Montaigne ; 0,24 pour le groupe d'experts SMIC 2017, via la Fondation Jean-Jaurès, rapport original à relire).
  - Réduction générale en base : 58,7 Md€ avec l'ancienne population (tous les salariés dans le privé), 30,6 Md€ avec les ménages du recensement (PLACSS 2024, annexe 2, tableau 11 : 26,7 Md€ sur le seul champ des régimes de base).
  - Le précalcul exporte un bilan pour les finances publiques (`smic.budget` : cotisations et CSG du privé, allègements, traitements publics nets, IR, prestations), à titre de diagnostic : −12,1 Md€ pour +10 %, dont −15,1 Md€ d'allègements. Sans diffusion aux autres salaires, relever le SMIC de la législation déplace tous les seuils exprimés en SMIC (1,6 SMIC de la réduction générale, 2,5 et 3,5 SMIC des taux réduits maladie et famille) : le coût statique est très supérieur aux chiffrages publiés. Le budget garde le chiffrage agrégé tant que la diffusion n'est pas modélisée.
  - Le précalcul relève aussi le SMIC de la législation (seuils de la prime d'activité) et tient compte des heures des temps partiels.

### 4.4 Plafond des postes
Dans `project()`, fonction `plafonner()` : aucun poste de dépense ou de recette ne passe sous zéro. Les baisses cumulées d'un poste en dépassement sont réduites au prorata et signalées (`YearResult.plafonnements`). « social » et « fonction publique » sont plafonnés avec « autres », qui les contient. Interface : alerte rouge sous les indicateurs (Atelier), mention « dépasse le poste : économie plafonnée » sur la ligne dans « Annoncé / simulé ». Aucun programme publié n'est plafonné (test).

### 4.5 Rétroactions macro (`multiplicateurs.ts`)
Chaque mesure est classée par instrument : demande par défaut, offre pour l'IS, les impôts de production et les aides aux entreprises, investissement public, et « structurel » (pas de multiplicateur : l'effet sur l'emploi est calculé par la mesure, ex. `allegements-generaux`). Les mesures ciblées ont un paramètre `instrument`. Chaque variation d'impulsion agit sur le PIB les années suivantes avec le multiplicateur dynamique OFCE de son instrument (Revue de l'OFCE n° 155, 2018, annexe, tableaux A1 à A3). La ligne du tableau est choisie par l'écart de production de l'année de l'impulsion : celui de la référence (−0,5 % en 2026, refermé en 2030), plus une sous-activité supplémentaire réglable (0 par défaut). Loi d'Okun : effet sur le chômage et sur l'indemnisation.

## 5. Nature des chiffres simulés

**Annoncé / simulé.** Une mesure peut porter un champ `annonce` (`{ montant, source, note, anneeEuros }`), le chiffre publié en Md€ par an (+ = améliore le solde). Sans ce champ, le montant saisi d'une recette ou d'une dépense ciblée fait foi. L'onglet « Annoncé / simulé » compare, mesure par mesure, ce chiffre à l'effet direct simulé (fin du quinquennat, en euros de 2025) et explique l'écart (`src/engine/annonces.ts`).

**Type de chiffre** (`typeChiffre`) :
- *calculé* : les paramètres publiés sont appliqués à une assiette publique ;
- *reconstitué* : seul un montant est publié, et les paramètres du modèle ont été choisis pour le retrouver avant comportements (`parametres: "reconstitues"` dans l'instance). L'écart ne mesure alors que les hypothèses de comportement ;
- *non calculé* : montant saisi tel quel dans une recette ou une dépense ciblée. Ce n'est pas une vérification. (Terme imposé : jamais « recopié » ; dans le code `"non-calcule"`, `partNonCalculee`, classe CSS `type-non-calcule`, pastille rouge.)

**Familles des montants non calculés** (champ `chiffrage`, obligatoire sur toute recette ou dépense ciblée non nulle, test dans `perimetre.test.ts`) :
- *à calculer* (orange) : un module pourrait la chiffrer, pas encore fait. Distinct de « calculé » : la première est un reste à faire, la seconde une ligne déjà simulée ;
- *montant fixé* (bleu) : enveloppe de dépense décidée, le montant est la mesure (pas « enveloppe », mot réservé aux enveloppes non ventilées, champ `enveloppe`) ;
- *non calculable* (rouge, double bordure) : pas d'assiette publique, mécanisme vague, objectif non ventilé.

L'interface affiche la famille à la place de « non calculé » et la ventile dans la phrase de répartition (Atelier) et en pied de tableau (Annoncé / simulé) ; `repartitionChiffres().parFamille`.

**Périmètres de comparaison** (`src/engine/perimetre.ts`) : publié / « Calculées + reconstituées » (`"calcule-reconstitue"`) / calculé, avec ou sans les enveloppes du candidat ; écart à la référence ; part non calculée ; solde primaire stabilisant (« boule de neige », `bouleDeNeige()`).

**Vraisemblance** (`src/engine/vraisemblance.ts`) : économies rapportées à leur assiette, tableau dans « Annoncé / simulé » ; niveau « impossible » au-delà de 100 % de l'assiette. Quand aucune assiette précise n'est reconnue, les cases Insee de `assiettes-insee.json` servent (section 10).

**Assiettes publiques** (`src/engine/measures/_assiettes.ts`, sources dans le fichier), par exemple :
- `impot-patrimoine` : taxe Zucman, ISF ou IFF. Pareto par morceaux : 358 196 redevables de l'ISF en 2017, ≈1 800 foyers au-delà de 100 M€ pour ≈1 380 Md€. La forme ISF est calée sur le rendement de 2017 ;
- `impots-production` : CVAE, CFE et C3S sur leur produit 2025, avec un retour en impôt sur les sociétés ; garde-fou : 132,8 Md€ au total ; la CVAE peut être relevée ;
- `droits-succession` : flux hérité par fractile, CAE note n° 69 ;
- `niches-fiscales` : 88,3 Md€ (465 dépenses fiscales, prévision 2026 du PLF 2026, nouvelle convention TVA, déduit de la note d'exécution budgétaire 2026 de la Cour des comptes), les sept principales une par une sur leur coût 2026 (même note, tableau n° 11), le reste en bloc. Le chiffre de 105,6 Md€ souvent cité est le coût 2025 dans l'ancienne convention TVA : il compte la TVA perdue par toutes les administrations. La TVA réduite en restauration (4,2 Md€) et l'abattement de 10 % sur les pensions (4,7 Md€) se règlent dans `tva-produits` et `ir-bareme`, plus fins, et plus ici : on ne peut plus les supprimer deux fois ;
- `csg-taux` : produit d'un point par assiette ; paramètre `pensions` (tous / médian et plein / plein), part de la masse issue du levier `csg-pensions` ;
- `tva-produits` : TVA par classe de produits (alimentation, restauration, hygiène, bijouterie et montres, maroquinerie, services vétérinaires, ou « autre » à saisir), sur la consommation des ménages par fonction COICOP (Insee 2024) ; part de l'alimentation au taux de 5,5 % (83 %) déduite du CPO via Fipeco ; répercussion sur le prix et élasticité réglables ;
- modules par levier : `allegements-generaux` (Bozio-Wasmer), `assurance-chomage` (CAE note n° 90, Unédic ; levier ruptures conventionnelles), `fonction-publique` (versants, DGAFP 2026), `arrets-maladie` (IJ DREES), `aides-entreprises` (Sénat), `collectivites` (OFGL, DGF avec compensation), `retraites` (modèle par génération, `_retraites.ts`, calé sur la DREES et sur les 17,7 Md€ de la réforme de 2023 ; décote et plancher de trimestres), `ticpe-carburants` (tarifs du guide 2026 de la fiscalité des énergies, ventes 2025 de la DGEC ; kérosène des vols intérieurs déduit des émissions de CO₂ de la DGAC, hypothèse), `taxe-transferts`, `cotisation-salaires` (assiette totale ou sous plafond de la Sécurité sociale, COR), `dette-annulation` (voir ci-dessous), `rachats-actions`, `aides-logement`, `operateurs`, `soutien-enr`, `aide-developpement`, `maprimerenov`, `ttf`, `capital-jeunes`, `plafond-aides` et `aides-logement-loyer` (précalcul). Le détail des assiettes de chacun est dans [VERIF-PROGRAMMES.md](../VERIF-PROGRAMMES.md).
- `dette-annulation` : annulation ou conversion en dette perpétuelle à taux nul d'une part de la dette. Titres publics détenus par la Banque de France : 488 Md€ au 30/06/2026 (546 fin 2025), entièrement à ses risques (20 % seulement des achats publics de l'Eurosystème sont mutualisés). Une annulation passe par l'ajustement stock-flux ; une dette perpétuelle reste dans la dette au sens de Maastricht mais ne porte plus intérêt (le taux apparent affiché est alors les intérêts rapportés à toute la dette). Les intérêts économisés sur les titres de la Banque de France revenaient à l'État par son résultat : réglage « retour », 100 % par défaut (« jeu à somme nulle », rapport Arthuis). La dette annulée à la Banque de France reste comptée pour la prime de risque liée à la dette (perte du secteur public au sens large). Prime de crédibilité sur les nouvelles émissions : 0,5 point sur 5 ans par défaut (illustration BNP Paribas, aucune estimation publiée) ; une décote sur toute la dette ajoute l'effet de Cruces et Trebesch (0,0675 point par point de décote la première année, 0,0316 les années 4 et 5, nul après 7 ans).

Les comportements (évitement, rendement d'une suppression, retours sur d'autres impôts) sont des paramètres « hypothèse » réglables.

**Sources.** Chaque mesure de programme cite une source (test `data.test.ts`) ; celles qui n'ont pas été retrouvées lors de l'audit de décembre 2026 portent la mention « à vérifier ». Champ `references` : sources des chiffres cités dans la note, affichées dans la carte de la mesure.

## 6. Micro-simulation de l'impôt sur le revenu (moteur TypeScript)

La mesure « Impôt sur le revenu : barème détaillé » (`ir-bareme`) est chiffrée foyer type par foyer type, et non par un ratio global.

- **Législation** : barème, plafond du quotient familial, décote, abattements de 10 %, abattement des 65 ans et plus, CEHR et PFU. Ces paramètres sont exportés d'OpenFisca-France (`src/data/legislation/ir-2024.json`).
- **Population** : 11 520 cellules (12 bandes de revenu × 40 quantiles × 6 types de foyer × 2 profils × 2 âges), stockées en colonnes.
  - Bandes : D1…D9, P90-99, P99-99,9 et P99,9-100.
  - Types de foyer : célibataire, couple avec 0 à 3 enfants, parent isolé.
  - Profils : revenus du travail ou du patrimoine.
  - Âges : moins de 65 ans, ou 65 ans et plus.
- **Revenus de chaque cellule** : salaires et pensions, chacun avec son abattement de 10 % ; autres revenus au barème (indépendants, revenus fonciers) ; revenus du capital au PFU ; autres revenus hors barème.
- **Données de calage (revenus 2024)** :
  - DGFiP par décile (`population/dgfip-ir-2024.json`) : impôt au barème, réductions et crédits, impositions forfaitaires. Les revenus du capital s'en déduisent (impositions forfaitaires ÷ 12,8 %).
  - IRCOM national (`population/ircom-2024.json`, importé par `import-ircom`), par tranche de RFR par foyer : part des foyers de retraités, montants de salaires et de pensions.
- **Calage** : pour chaque bande, une seule inconnue, la part du RFR hors barème. Elle est ajustée pour reproduire l'impôt au barème publié.
- **Contrôles (tests)** : les formules correspondent à OpenFisca sur 79 cas types, retraités et revenus du capital compris ; l'impôt au barème est exact par bande ; l'impôt net total donne 90,8 Md€, contre 91,25 Md€ publiés ; PFU de 9,6 Md€ ; salaires de 919 Md€ (930 publiés), pensions de 388 Md€ (393) ; le nombre de foyers par tranche de RFR et par taux marginal est vérifié.
- **Limites connues** :
  - 0,23 M de foyers à 41 % au lieu de 0,43 M ;
  - l'impôt de la tranche de RFR de 30 à 50 k€ est sous-estimé d'environ 25 % par rapport à IRCOM, et compensé ailleurs ;
  - « 65 ans et plus » est assimilé aux foyers qui déclarent des pensions (14,2 M), ce qui surestime l'abattement « âge » ;
  - capital au barème sans l'abattement de 40 % sur les dividendes ;
  - l'effet sur le capital est statique, corrigé par une élasticité réglable (50 % par défaut) ;
  - abattements plafonnés par foyer et non par personne ;
  - réductions et crédits d'impôt tenus fixes ;
  - pas de critère d'âge du déclarant (IR des jeunes non calculable).

**Barèmes alternatifs** (`src/data/legislation/baremes-alternatifs.json`) : les 14 tranches LFI de 2022 et celles de l'amendement I-316 de 2026, avec leurs sources. On les choisit dans la mesure (paramètre « Barème »). Programmes branchés : LFI 2027 (14 tranches I-316 et fin de la flat tax), Mélenchon 2022 (14 tranches), PS 2027 (fin du PFU, `capital = bareme`), RN 2027 (part pleine dès le 2e enfant ; la demi-part des veufs est affichée comme non simulable).

## 7. Précalcul OpenFisca (ménages)

### 7.1 Pourquoi hors ligne
Mesures d'OpenFisca (IR, CSG, RSA, prime d'activité, APL, AF) : 6 s par scénario à 1 000 ménages, 12 s à 10 000 (RSA ≈ 60 % du temps), plus de 12,5 Go de mémoire à 100 000 (arrêté). D'où, décidé le 13/12/2026 :
- **précalcul hors ligne** dans un conteneur lancé à la demande (`precalc/`, service `precalc`) : une courbe de 10 à 15 points par levier ; pas de calcul en direct ;
- **cache SQLite** dans le volume `precalc-cache`, lots de 2 500 ménages ; clé = empreinte des paramètres, de la version de la population (empreinte du code et des hypothèses) et de celle d'OpenFisca ; le code de `openfisca_run.py` entre dans la clé (`VERSION_CALCUL`) ;
- **export découpé** : `public/precalc/index.json` (versions, fichiers), puis un JSON par levier nommé avec une empreinte du contenu (cache navigateur indéfini). Le navigateur ne charge que les leviers requis par une mesure connue, avant le premier rendu (`foyers-ir` à l'ouverture de l'onglet Ménages) ; le moteur interpole. Les tests les lisent via `tests/setup-precalc.ts` ;
- plus tard, éventuellement : un service de calcul à la demande (file de travaux, environ 15 s, même cache), en accès local seulement.

Fichiers : `population.py` (ménages, graine fixe), `openfisca_run.py`, `calage.py` (logit borné 0,2 à 6, Newton amorti, colonnes normalisées), `leviers.py`, `export.py`, `main.py`, `cas_types.py`.

**Déciles** : bornes calculées, comme l'Insee (ERFS), sur les ménages dont la personne de référence n'est pas étudiante (0,55 M de ménages exclus, à qui le modèle n'impute ni aide des parents ni bourse) ; ces ménages reçoivent le décile de leur niveau de vie.

**Durée et mémoire** : 20 000 ménages par défaut (`docker compose --profile tools run --rm precalc`), environ 3 min sans cache, pic ≈ 7,0 Go mesuré, `mem_limit: 14g` ; quelques secondes si le cache est à jour. Les lots de 2 500 ménages sont calculés en parallèle (`PRECALC_PROCESSUS`, 8 processus par défaut ; 4 : 5,0 Go et 5,5 min ; 1 : à la suite, environ 10 min). Le RFR de référence (n-2) est pris égal au RFR calculé de l'année, par itérations ; les quelques retraités au seuil d'un taux de CSG, sans point fixe, reçoivent la plus basse des deux valeurs entre lesquelles ils alternent. **Jamais plus de 20 000 ménages** : au-delà, la machine sature.

Pièges OpenFisca : le RFR de n−2 tourne en boucle (CSG des pensions) : il est fixé en entrée et itéré (`_simulation_rfr`, 5 passes au plus, écart résiduel journalisé) ; utiliser les sous-rôles (demandeur, conjoint, declarant_principal) ; les aides au logement lisent les revenus jusqu'à n−2 (renseigner trois ans d'entrées).

### 7.2 Population (ménages du recensement)
- **Échantillon** : 20 000 ménages ordinaires tirés du recensement 2021 (Insee, fichier détail « Individus localisés à la région », https://www.insee.fr/fr/statistiques/8205946), avec une probabilité proportionnelle au poids Insee (`scripts/extrait_rp.py`, service `extrait-rp`, pic ≈ 4,9 Go). Résultat versionné : `precalc/donnees/rp2021_menages.csv.gz` (335 Ko). Le fichier source (592 Mo) n'est pas versionné : `docker compose --profile tools run --rm telecharger rp2021` le télécharge dans `donnees-brutes/rp2021/`. Les n premiers ménages forment un échantillon de taille n. 43 093 personnes, 21 862 foyers fiscaux.
- **Vient du recensement** : composition des ménages, âge, sexe, activité, statut (salarié, indépendant, CDD, intérim, apprenti), temps partiel, secteur (NA38), catégorie sociale, profession (PROF) et secteur (NAF08), statut d'occupation (propriétaire, HLM, locatif vide ou meublé, logé gratuitement), surface, pièces et type du logement, région et grands départements.
- **Imputé** (`precalc/population.py`) :
  - salaires (`scripts/salaires_bts.py`, service `salaires-bts`) : salaire net et quotité tirés d'un salarié « donneur » de la base tous salariés 2023 de l'Insee (https://www.insee.fr/fr/statistiques/8730395) de même profession à 4 positions, public ou privé, contrat, temps partiel, sexe et âge, avec repli sur des cellules plus larges ; au-delà de 50 000 € net par an, loi de Pareto (paramètre 2,64, tiré des 95e et 99e centiles, Insee Première n° 2020 : hypothèse) ; salaires horaires du privé sous le SMIC portés au SMIC (marge de calage « 2,2 M de salariés au SMIC », Insee/Dares, https://www.insee.fr/fr/statistiques/8733087) ; apprentis au barème légal ;
  - salariés du public : tirés selon le secteur (administration, enseignement, santé, médico-social ; hypothèses), calés sur 5,5 M d'agents civils (Insee Première n° 2065 à 2067). Ils sont déclarés « contractuels » à OpenFisca (pas d'allègements généraux ; les titulaires ne sont pas distingués). Les cadres du privé sont déclarés comme tels ;
  - indépendants : par profession et secteur (Insee Première n° 2012, revenus 2022, `scripts/non_salaries.py`, service `non-salaries`) : par ligne Insee, part de micro-entrepreneurs, moyennes classiques / micro, part de revenus nuls, quantiles D1–D9 ; effet de l'ancienneté (tirée selon l'âge), écart femmes / hommes ; agriculture (réel / micro-BA) à part ; déclarés en bénéfices ;
  - pensions : loi log-normale par sexe, moyenne de la pension totale fin 2023 (DREES, fiche 05, tableau 1 : 1 580 € femmes, 2 118 € hommes) portée en 2025 (revalorisation de 6 %, à vérifier), dispersion ajustée sur la distribution publiée (fin 2020 : part à 1 000 € ou moins, au-dessus de 3 000 €) ;
  - loyers (`scripts/loyers.py`, service `loyers`) : surface, pièces et type du logement recensé × loyer au m² du département (RPLS 2025 ; carte des loyers 2025 pour la géographie du privé, niveau calé sur le compte du logement 2024 : 95,1 Md€ de loyers réels, 7,88 M de logements libres) ; lien faible au revenu (corrélation 0,3, dispersion 0,3 : hypothèses) ;
  - revenus du patrimoine (`scripts/patrimoine_erfs.py`, service `patrimoine-erfs`) : moyenne par ménage selon l'âge de la personne de référence (ERFS 2024, tableaux T03 et TRD04, https://www.insee.fr/fr/statistiques/9167299 : part du patrimoine dans le revenu disponible × revenu disponible moyen ; 5 865 € par ménage en moyenne, 12,6 % du revenu disponible), en euros 2024 non revalorisés. Répartition au sein d'une tranche d'âge : loi log-normale (dispersion 1,5, hypothèse) prolongée au-delà du 95e centile (hypothèse) par une loi de Pareto, liée au rang de revenu par UC, doublée pour les propriétaires (hypothèse). La corrélation au revenu et le paramètre de Pareto sont ajustés dans le précalcul, sur la population calée (`caler_patrimoine`), pour retrouver la forme publiée par Filosofi 2021 (Insee Références 2024, « Très hauts revenus », https://www.insee.fr/fr/statistiques/7941389, figure 2) : rapports entre la part du patrimoine dans le niveau de vie des 9 % suivants (14,1 %), du 1 % le plus aisé (49 %) et des 90 % restants (4,7 %), personnes classées selon leur revenu avant redistribution par UC. Le niveau reste celui de l'ERFS 2024, plus élevé qu'en 2021 (taux d'intérêt) : les parts du modèle (5,8 / 17,4 / 60,6 %) sont donc toutes environ 1,2 fois celles de 2021. Résultat : corrélation 0,90, Pareto 1,2 ; propriétaires 58 / 80 / 86 % (Filosofi, figure 3 : 57 / 83 / 86 %, contrôle). Montant avant prélèvements sociaux ; le revenu disponible retire 17,2 % (CSG, CRDS, prélèvement de solidarité, approximation). Non transmis à OpenFisca : l'impôt sur le revenu ne le voit pas ;
  - AAH : personnes de 20 à 64 ans déclarées en situation de handicap (taux d'incapacité de 80 %) par tirage selon leur situation au recensement : 42 % des « autres inactifs », 8 % des personnes au foyer, 3 % des chômeurs, 2,5 % des actifs occupés (hypothèses) ; OpenFisca calcule l'allocation (conditions de ressources, déconjugalisation) ; avant calage 1,47 M d'allocataires et 16,1 Md€ (montant moyen trop élevé : peu d'allocataires ont d'autres revenus), calés sur la DREES ;
  - chômeurs BIT : le recensement classe chômeur toute personne sans emploi qui dit chercher un emploi, sans vérifier la recherche active ni la disponibilité (fiche conseil Insee) ; il en compte 3,7 M. Dans chaque case sexe × âge (15-24, 25-49, 50 ans ou plus), on garde au hasard autant de chômeurs que le tableau BIT 2025 de l'Insee (2,45 M au total) ; les autres deviennent inactifs (halo autour du chômage, 1,9 M en 2025, plus nombreux que l'excédent dans chaque case) ;
  - allocations chômage : chômeurs BIT (75 %) et salariés payés moins d'un SMIC dans l'année (21 %, activité réduite) indemnisés par tirage, parts déduites des 2,7 M d'indemnisés dont 32 % en activité (Unédic) ; montant log-normal de moyenne Unédic (1 128 € nets sans activité, 856 € en cumul), porté en brut par le rapport 37 Md€ / (2,7 M × 12) / 1 040 €, dispersion 0,45 ajustée sur la répartition Unédic (`precalc/donnees/cibles_chomage.json`) ;
  - zone APL (Paris et petite couronne en zone 1, grande couronne et province par tirage), non-recours tiré par foyer éligible et retiré du revenu disponible : RSA, taux unique de 65 % (ER 1370) ; prime d'activité, taux par configuration familiale tiré du tableau 2 de l'ER 1379 (composition des 3 203 milliers de recourants et des 3 426 milliers de non-recourants, fin 2021), multiplié par le rapport des allocataires CAF-MSA en métropole fin 2021 (open data DREES) aux recourants de l'enquête (1,39 : écart non expliqué par la DREES, hypothèse), plafonné à 1. Effectifs comptés par foyer (`<prestation>_n`), plus par ménage.
- **Familles et foyers fiscaux** : le noyau (référence, conjoint, enfants de moins de 25 ans) forme une famille et un foyer ; chaque autre adulte du ménage (enfant de 25 ans ou plus, ascendant, ami, pensionnaire) forme les siens, ainsi que les enfants de 18 à 24 ans en emploi (pas à charge pour la prime d'activité, comme dans les travaux de la DREES). Aides au logement : celle du noyau et celles des colocataires (amis, pensionnaires et sous-locataires, LPRM 7 et 8), chacun détaché dans un ménage OpenFisca à part avec sa part du loyer (prorata des adultes, colocation déclarée) ; les autres familles hébergées n'en ont pas, et l'aide qu'OpenFisca leur calcule est retirée aussi du revenu disponible du ménage (OpenFisca l'y compte). Les résultats sont sommés par ménage ; le levier `foyers-ir` a un élément par foyer.
- **Calage** sur 36 marges : types de ménages et ménages avec mineurs (Insee RP 2023), emploi 29,0 M (Insee 2024) et chômage BIT 2,45 M (Insee 2025), indemnisés de l'assurance chômage 2,7 M (Unédic, 4e trimestre 2025) et allocations 37 Md€ (CAE, 2025), retraités 16,3 M (DREES fiche 01), statut d'occupation (Insee-SDES 2023), agents publics, salariés au SMIC, effectifs fin 2025 et dépenses 2025 du RSA, de la PPA et de l'AAH (DREES, open data, France, tous régimes ; AAH compléments compris), des aides au logement (toutes, y compris foyers et accession) et des AF, CF, ARS, ASF, PAJE de base (CNAF, open data `s_ben_nat`, champ CAF, MSA exclue). Indicateurs de réalisme avant calage exportés et testés. Aucune marge n'est écrite dans le code : les marges Insee sont dans `precalc/donnees/cibles_calage.json` (`scripts/cibles_calage.py`), celles du chômage dans `cibles_chomage.json`, celles de la DREES dans `cibles_drees.json`. Tous les chiffres DREES sont dans `precalc/donnees/cibles_drees.json`, avec leur source et la date de relecture : effectifs et dépenses des minima sociaux, de la prime d'activité, des aides au logement et des prestations familiales téléchargés de l'open data DREES et CNAF (`scripts/cibles_drees.py`, service `cibles-drees`, au manifeste ; les dépenses DREES sont en euros constants de l'année, donc courants pour 2025) ; retraites et non-recours recopiés des PDF (le site de la DREES refuse les téléchargements scriptés).
- **Limites** : recensement de mars 2021 (crise sanitaire) ; anomalies venant de la source, gardées telles quelles : le fichier détail de l'Insee (RP 2021) compte 40 800 ménages (0,13 %) dont la personne de référence a moins de 18 ans (14 à 17 ans ; surtout des élèves ou étudiants vivant seuls, quelques cas incohérents comme une référence de 15 ans avec une « ascendante » de 48 ans), soit 22 ménages de l'échantillon ; chômage déclaré plus large que le chômage BIT, ramené au BIT par un tirage par sexe et âge (hypothèse : à sexe et âge égaux, même chance d'être chômeur BIT) ; DOM traités comme la métropole ; Mayotte et les communautés (Ehpad, foyers) absents ; revenus du patrimoine hors impôt sur le revenu ; AAH attribuée sur hypothèses ; pas de très hauts revenus (aucun foyer au-dessus de 300 000 € de RFR). Les écarts mesurés sont dans [ETUDES.md](ETUDES.md) et les remèdes dans le TODO.

### 7.3 Leviers exportés
`plafond-aides` (plafond des aides en % du SMIC, avec économie par décile), `aides-logement-loyer` (plafond en % du loyer, courbe 50-100 %), `deciles` (bornes modèle / Insee 2024, ménages, salaires, pensions, prestations, IR, revenu disponible par décile ; chargé au démarrage), `smic` (7 hausses de 2,5 à 30 % : salaires, revenu disponible, RSA, prime d'activité, aides au logement, IR, par décile ; `smic.budget` en diagnostic), `foyers-ir` (≈ 330 Ko : salaires et chômage imposables, pensions imposables, parts `nbptr`, âge, IR d'OpenFisca), `csg-pensions` (pensions brutes par taux de CSG). Intervalles de confiance par bootstrap (200 tirages, poids calés conservés), affichés dans Méthode : ce sont un diagnostic (« résultat fragile » quand l'intervalle dépasse environ 30 % du montant), pas un affichage à mettre partout.

## 8. Ménages

**Indicateurs moyens** (`src/engine/menages.ts`, Atelier) : deux graphiques, avec l'historique Insee depuis 1999 (`src/data/menages-insee.json`, Insee 2830244 ; `prixConso` y est un taux annuel en %, pas un indice) :
- pouvoir d'achat du revenu disponible par unité de consommation, en indice 100 en 2025 ;
- revenu disponible brut des ménages, en % du PIB ;
- (pas de graphique des prix : seul l'effet des taxes sur la consommation est modélisé, un palier souvent nul ; il reste compté dans le pouvoir d'achat).

Chaque effet de mesure est attribué par poste, avec des exceptions par modèle (`effetMenages`) :
- **revenu** : prestations en espèces, impôt sur le revenu, CSG, 39 % des cotisations (cotisations des salariés et non-salariés de l'Insee rapportées aux cotisations de la référence), impôt annuel sur la fortune ;
- **prix** : 60 % de la TVA (Fipeco, recopié dans `src/data/menages/parametres.json`), part des ménages des taxes sur les carburants ; `tva-produits` entièrement à la charge des ménages ;
- **rien** : impôt sur les sociétés, impôts de production, santé en nature, services publics, et les transferts en capital (succession, contribution exceptionnelle), exclus du revenu disponible par l'Insee ;
- **non attribué** : « autres impôts » saisis sans module ; le montant est affiché.

Hypothèses : sans mesure, le revenu suit le PIB (62,8 % en 2025) ; un écart de PIB dû aux mesures se transmet au revenu dans la même proportion ; les taxes sur la consommation sont répercutées entièrement sur les prix ; les unités de consommation augmentent de 0,56 % par an (moyenne Insee des dix dernières années). Ces paramètres ne sont pas écrits dans le moteur : `parametresMenages` les calcule à partir de `menages-insee.json` et de la référence, et la couche données les passe dans `Baseline.menages`. Ces graphiques ne disent pas qui gagne ou qui perd : c'est le rôle de l'onglet « Ménages ».

**Onglet « Ménages »** (`src/engine/casTypes.ts`, `src/ui/components/MenagesPanel.tsx`) : effet du programme choisi (ou des réglages en cours) sur le revenu disponible de 8 ménages types, à la fin du quinquennat, en euros 2025 par mois.
- Budget 2025 de chaque ménage calculé par OpenFisca-France (`precalc/cas_types.py` → `src/data/menages/cas-types.json`, service `cas-types`) : SMIC (seul, parent isolé, couple), deux salaires médians, cadre au 95e centile (Insee Première n° 2020), retraités à pension moyenne (DREES 2025), RSA. Pour les profils au SMIC, budget aussi calculé pour des salaires relevés de 0 à 30 % (prime d'activité et aides recalculées). Le RFR de n−2 est itéré jusqu'à convergence (taux de CSG sur les pensions). Loyers hors charges.
- Trois méthodes, affichées par mesure : **calculé pour ce ménage** (`ir-bareme` recalculé par le moteur, `ir-variation`, `csg-taux`, `cotisation-salaires`, `smic`, `retraite-indexation`, `aides-logement`, `plafond-aides`) ; **prix** (taxes sur la consommation au prorata de la consommation du ménage : revenu disponible × (1 − taux d'épargne de son quintile, borné à 0), part alimentation / restauration pour `tva-produits` ; Insee Focus n° 338, `src/data/menages/conso-quintiles.json`) ; **moyenne par ménage** (autres effets sur le revenu des ménages ÷ 31,27 M de ménages, Insee RP 2023).
- Effets statiques, sans rétroactions ni comportements. Les autres impôts saisis sans module restent non attribués. L'IR du moteur s'écarte de 46 à 62 € de celui d'OpenFisca pour le couple médian et les retraités (barème revenus 2024 contre 2025, près de la décote) : seules les différences servent. Limites : aides au logement et indexation en % uniforme, quintile approché (concept des comptes nationaux plus large).
- Note « Ce que cette page ne montre pas » : la part de l'effet sur le solde qui ne passe pas par les ménages.
- **Par décile de niveau de vie** (`src/engine/deciles.ts`, `effetsParDecile`) : sur la population du précalcul (levier `deciles`, niveau de vie en UC OCDE, déciles pondérés par les personnes). « Calculé » pour les leviers précalculés et les mesures proportionnelles à une variable de la population (salaires, pensions, impôt payé, aides au logement) ; `ir-bareme` « calculé » = barème du moteur (réforme comprise, en direct) appliqué à chaque foyer (`foyersCalcules`, contrôle `controleIRFoyers`), total calé sur la micro-simulation nationale, écart (très hauts revenus absents) imputé au 10e décile, part « capital » non répartie ; « au prorata » ne concerne plus que les taxes sur la consommation ; le reste est listé comme non réparti. Bornes des déciles contrôlées face à l'Insee (ERFS 2024, https://www.insee.fr/fr/statistiques/2416808).

**Onglet « Population »** : grille type de ménage × décile, liste et fiche de chaque ménage du précalcul (le réalisme des fiches sert surtout à trouver des bugs).

## 9. Historique observé et contrôle du moteur

- `src/data/historique.json` : comptes des APU et agrégats 1999-2025 (Eurostat : gov_10dd_edpt1, gov_10a_main, nama_10_gdp, une_rt_a, irt_lt_mcby_a, gov_10a_exp). Régénérer : `docker compose --profile tools run --rm import-historique` (réponses de l'API inscrites dans `sources/manifeste.json`).
- `src/engine/historique.ts` : `rejouerHistorique(h, debut, fin, hyp, structure)` rejoue le passé sans programme ; `tests/historique.test.ts` vérifie la cohérence des données Eurostat, les identités comptables, l'écart moteur / publié (intérêts ±0,45 pt depuis 2015 sauf 2021-2023, dette ±2,5 pts depuis 2015, ±5,5 pts depuis 2000) et que les KPI se recoupent (déficit = intérêts − solde primaire, décomposition boule de neige). Limite : le solde primaire et le stock-flux sont imposés, seul le bloc intérêts/dette est vraiment testé.
- Écarts connus : 2009-2016 intérêts surestimés (refinancement tout au taux à 10 ans, alors que l'État empruntait aussi à court terme) ; 2021-2023 sous-estimés (OAT indexées non modélisées).
- Interface : sélecteur « Depuis » (2000, 2010, 2015, 2020, 2025) : courbes observées dans l'Atelier et Comparer ; section « Contrôle du moteur sur l'historique » dans Méthode.

## 10. Dépenses publiques (onglet consultatif)

Grille fonction × sous-secteur sans doubles comptes, 2019-2025 (tableaux Insee 3.301 à 3.307) ; un clic donne sous-fonctions et natures, et pour les organismes nationaux les opérateurs et les ODAC non opérateurs. Détails : État par mission, collectivités par niveau (OFGL), Sécurité sociale et ONDAM, opérateurs (PLF 2027), comparaison européenne (Eurostat). Chaque mesure de dépense porte une case Insee (`fonction` dans les programmes, sinon déduite du modèle ou du poste : `src/engine/fonctions.ts`). Les postes du moteur ne sont pas remplacés. Sources, contrôles et écarts : [ETUDES.md](ETUDES.md), section 3.

## 11. Données : pipeline et reproductibilité

Chaque script de `scripts/` ou de `precalc/` a son service docker compose (profil `tools`, image `outils.Dockerfile`, lancé sans root). Les fichiers sources volumineux vont dans `donnees-brutes/` (non versionné) ; chaque téléchargement ou appel d'API est inscrit dans `sources/manifeste.json` avec sa date et son empreinte.

| Service | Script | Sortie | Rôle |
|---|---|---|---|
| `import-polradar` | `scripts/import-polradar.mjs` | `src/data/polradar/budgets.json` | chiffrages annoncés (instantané daté, non relancé par la vérification) |
| `telecharger` | `scripts/telecharger.py <groupe>` | `donnees-brutes/<groupe>` | fichiers sources (`rp2021`, `bts2023`, `imports`, `entreprises`) |
| `import-publications` | `scripts/import_publications.py` | `src/data/…` | tableaux publiés (DGFiP IR par dixième, Insee pouvoir d'achat, consommation par quintile) |
| `import-historique` | `scripts/import-historique.py` | `src/data/historique.json` | séries Eurostat 1999-2025 |
| `import-ircom` | `scripts/import_ircom.py` | `src/data/population/ircom-2024.json` | IRCOM national (DGFiP) |
| `openfisca-export` | `bench/openfisca/export_ir.py` | `src/data/legislation/`, `tests/fixtures/` | paramètres IR et cas types de référence (contrôle de la micro-simulation) |
| `depenses-publiques`, `operateurs-etat`, `collectivites-ofgl`, `etat-missions`, `secu-ondam`, `europe-cofog` | scripts du même nom | `src/data/depenses/` | onglet Dépenses publiques |
| `extrait-rp` | `scripts/extrait_rp.py` | `precalc/donnees/rp2021_menages.csv.gz` | échantillon de ménages (pic ≈ 4,9 Go) |
| `loyers` | `scripts/loyers.py` | `precalc/donnees/loyers.json` | loyers au m² par département |
| `non-salaries` | `scripts/non_salaries.py` | `precalc/donnees/non_salaries.json` | revenus des indépendants |
| `salaires-bts` | `scripts/salaires_bts.py` | `precalc/donnees/salaires_bts.json` | salaires par profession (en cours) |
| `cibles-drees` | `scripts/cibles_drees.py` | `precalc/donnees/cibles_drees.json` | effectifs RSA, AAH, prime d'activité (open data DREES) |
| `cibles-calage` | `scripts/cibles_calage.py` | `precalc/donnees/cibles_calage.json` | marges Insee : types de ménages, statut d'occupation, emploi, agents publics, salariés au SMIC ; pic ≈ 54 Mo |
| `cibles-chomage` | `scripts/cibles_chomage.py` | `precalc/donnees/cibles_chomage.json` | chômeurs BIT et halo par sexe et âge (Insee), indemnisés et montants (Unédic), allocations (CAE) ; pic ≈ 42 Mo |
| `cas-types` | `precalc/cas_types.py` | `src/data/menages/cas-types.json` | 8 ménages types |
| `precalc` | `precalc/main.py` | `public/precalc/` | précalcul OpenFisca |
| `bench-openfisca` (profil `bench`) | `bench/openfisca/bench_openfisca.py` | — | banc d'essai (1 000, 3 000 et 10 000 ménages par défaut, jamais plus de 20 000) |
| `inpi-comptes`, `gleif-groupes`, `base-entreprises` | scripts du même nom | `donnees-brutes/entreprises` | base d'entreprises (étude, non branchée) |

Le calage de la micro-simulation IR est enregistré dans `src/data/population/calage-ir-2024.json`, avec une empreinte des données : la page s'ouvre en ≈0,2 s au lieu de ≈1,2 s. Un test échoue s'il est périmé ; le régénérer avec `docker compose run --rm test sh -c "npm run calage"`. Autres caches : LRU des réformes d'IR (500 entrées) ; LRU des projections côté interface (400 entrées, `src/ui/projeter.ts`).

**Tout régénérer, vérifier et comparer** (script maître local) : `scripts/verifier_reproductibilite.sh` enchaîne téléchargements, imports, OpenFisca et calage IR, précalcul, vérifications face aux chiffres publiés (rapports dans `donnees-brutes/verifications`, informatifs ; la population est jugée avec les poids de sondage, avant calage), tests et compilation ; `--complet` ajoute le recensement et la base tous salariés, `--entreprises` la base d'entreprises (le stock INPI reste à télécharger à la main). Le commit et le push restent manuels ; GitHub Actions ne fait que tests, compilation et déploiement. Sortie 0 : rien n'a changé ; sinon `git diff` montre les fichiers versionnés qui diffèrent, et le manifeste dit si c'est une source ou le traitement qui a changé.

**Sortie publique des vérificateurs** (`verifier-population`, `verifier-depenses`, `verifier-entreprises`) : en plus de leur rapport local complet, chacun écrit `public/verifications/<population|depenses|entreprises>.json` (fonction `ecrire(…, publique=…)` de `scripts/verification_commun.py`), lu à la demande par l'onglet « Vérifications » des coulisses. Le fichier ne contient que les seuils, les résumés par classe (toutes les lignes, contrôles indépendants), les comparaisons (champs agrégés d'une ligne : famille, indicateur, case, modèle, référence, unité, écart, classe, part de la référence, origine, écart attendu ou réserve, source), la date de génération, la date et la source des données. Entreprises : uniquement les comparaisons agrégées (secteur × catégorie, dixièmes, tranches, totaux), avec la mention « INPI, comptes annuels du RNE » ; jamais les contrôles unitaires (bilans aberrants) ni aucun SIREN ou nom de société : le script échoue si une clé, un texte ou un entier du fichier public ressemble à un SIREN (9 chiffres), et un test (`tests/verifications.test.ts`) le revérifie avec le schéma zod du fichier. Population : le verdict est celui des poids de sondage (avant calage) ; l'onglet montre l'écart après calage à côté, pour information, sans le compter. Ces fichiers sont versionnés ; il faut relancer les vérificateurs (puis commiter) après un précalcul ou une mise à jour des données.

## 12. Tests et non-régression

1. **Tests par mesure** : paramètres neutres → effet nul ; monotonie ; ordre de grandeur attendu (`measures.test.ts`, `leviers.test.ts`, `assiettes.test.ts`).
2. **Invariants du moteur** : sans aucune mesure, le scénario est identique à la référence ; l'ordre des mesures ne change pas le résultat ; la dette suit exactement les soldes cumulés.
3. **Golden snapshots** (`golden.test.ts`) : chaque programme et quelques combinaisons. Pour accepter un changement voulu : `npm run test:update` (ou `npx vitest run -u tests/golden.test.ts`), en relisant les écarts.
4. Validation zod de tous les JSON de `src/data/` : un programme mal formé casse le build et non l'application.
5. Données et cohérence : sources (`data.test.ts`), familles des montants (`perimetre.test.ts`), trajectoire, historique, dépenses, précalcul, cas types, déciles, architecture.
6. Les tests tournent au build Docker et dans la publication GitHub Pages (`.github/workflows/pages.yml` : typecheck, tests, build) : une image ne se construit pas si les tests échouent.

La plupart des tests vérifient la cohérence interne, pas la justesse : la confrontation aux évaluations officielles reste à faire (TODO).

## 13. Conteneurs et versions

- Node 26 (LTS), npm 12 dans l'image de production, nginx alpine (mainline) ; dépendances : TypeScript 7, Vite 8, Vitest 5, React 19, Recharts 3, Zod 4 (versions exactes : `package.json`, `Dockerfile`). Node 26 a changé des arrondis du calage IR itératif (3·10⁻⁵) : calage régénéré à ce moment-là.
- Python : 3.13 pour OpenFisca (cible `openfisca` de `outils.Dockerfile` ; openfisca-france 177.1.7, openfisca-core 46.1.1, numpy 2.3.5, épinglés), 3.15 pour les imports (cible `donnees`). Bibliothèques installées au build.
- Sans root : nginx tourne en utilisateur `nginx` sur le port 8080 (publié sur 8095 ; healthcheck sur 127.0.0.1, car localhost se résout en IPv6) ; étapes npm du build en utilisateur `node` (seul `npm install -g` reste en root) ; outils Python lancés en UID 1000 ; volume `precalc-cache` rendu à l'UID 1000.
- `mem_limit` sur chaque service, d'après le pic mesuré (memory.peak du cgroup) : valeurs et pics en commentaire dans `docker-compose.yml`.
- `.dockerignore` exclut `bench`, `precalc`, `*.md`, `donnees-brutes`.
