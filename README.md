# Simu-Budget

Simulateur web en TypeScript des finances publiques françaises : déficit, dette, recettes et dépenses, chômage.
Il projette les trajectoires de 5 à 30 ans, compare les programmes présidentiels (2027 provisoires, 2022 historiques)
et permet d'activer, de désactiver, de régler ou d'ajouter des mesures une par une.

Tout tourne dans Docker : aucun Node n'est requis sur l'hôte.

```bash
docker compose up -d --build                          # prod : http://localhost:8095  (typecheck + tests au build)
docker compose --profile dev up dev                   # dev  : http://localhost:5173  (hot reload)
docker compose --profile test run --rm test           # typecheck + tests de non-régression
docker compose --profile test run --rm test npm run test:update   # valider un changement volontaire des résultats
./build_and_push.sh                                   # build + push vers le registry
docker compose --profile tools run --rm import-polradar   # réimporter les chiffrages annoncés (Polradar)
```

## Sources des programmes

- **Polradar** ([API publique](https://polradar.fr/api/), ODbL 1.0) : chiffrages annoncés, structurés par nature et par période, avec le document source. Importés par `scripts/import-polradar.mjs` dans `src/data/polradar/budgets.json`, puis affichés dans l'onglet « Chiffrages annoncés ». Un serveur MCP est aussi disponible : `https://polradar.fr/api/mcp`.
- **Poligraph** ([montants annoncés](https://poligraph.fr/elections/presidentielle-2027/montants-annonces)) : sert à recouper. Le site est protégé par un contrôle Vercel et se lit avec un Chrome headless.
- **MonVote2027** : positions sur 100 sujets, utile pour le qualitatif.

Liens directs : `http://localhost:8095/#p=rn-2027`, `#o=comparer&p=reference`. L'URL encode le scénario complet, on peut donc la partager.

## Organisation

```
src/engine/            moteur PUR (aucun import React/UI/données — vérifié par un test)
  types.ts             contrats : Baseline, MeasureDef, Effects, Scenario, YearResult
  hypotheses.ts        jeux prudent / central / optimiste
  projection.ts        boucle annuelle : PIB, recettes, dépenses, intérêts, dette, chômage
  registry.ts          catalogue des modèles de mesures
  measures/*.ts        UNE mesure par fichier, qui ne retourne que des deltas
  microsim/            micro-simulation de l'IR : population synthétique en colonnes, calage, barème
src/data/              données JSON validées par zod
  baseline-2025.json   comptes 2025 (INSEE, COR, Unédic, DGFiP) + sources
  programmes/*.json    un fichier par programme ; chaque mesure a une source et une fiabilité
  catalogue.json       mesures prêtes à l'emploi (Ukraine, défense, AME, revenu universel…)
  legislation/         paramètres IR (revenus 2024) exportés d'OpenFisca
  population/          agrégats DGFiP de calage (IR par décile, revenus 2024)
  microsim.ts          construit et cale la population au chargement, expose le service
bench/openfisca/       scripts Python OpenFisca (banc d'essai, export législation + cas types)
src/ui/                React + Recharts, sans calcul métier
tests/                 vitest : mesures, invariants du moteur, données, golden snapshots, architecture
```

## Micro-simulation de l'impôt sur le revenu (prototype)

La mesure « Impôt sur le revenu : barème détaillé » est chiffrée foyer type par foyer type, et non par un ratio global.

- **Législation** : barème, plafond du quotient familial, décote, abattements de 10 %, abattement des 65 ans et plus, CEHR et PFU.
  Ces paramètres sont exportés d'OpenFisca-France (`src/data/legislation/ir-2024.json`).
- **Population** : 11 520 cellules (12 bandes de revenu × 40 quantiles × 6 types de foyer × 2 profils × 2 âges), stockées en colonnes.
  - Bandes : D1…D9, P90-99, P99-99,9 et P99,9-100.
  - Types de foyer : célibataire, couple avec 0 à 3 enfants, parent isolé.
  - Profils : revenus du travail ou du patrimoine.
  - Âges : moins de 65 ans, ou 65 ans et plus.
- **Revenus de chaque cellule** :
  - salaires et pensions, chacun avec son abattement de 10 % ;
  - autres revenus au barème (indépendants, revenus fonciers) ;
  - revenus du capital au PFU ;
  - autres revenus hors barème.
- **Données de calage (revenus 2024)** :
  - DGFiP par décile (`population/dgfip-ir-2024.json`) : impôt au barème, réductions et crédits, impositions forfaitaires. Les revenus du capital s'en déduisent (impositions forfaitaires ÷ 12,8 %).
  - IRCOM national (`population/ircom-2024.json`, importé par `import-ircom`), par tranche de RFR par foyer : part des foyers de retraités, montants de salaires et de pensions.
- **Calage** : pour chaque bande, une seule inconnue, la part du RFR hors barème. Elle est ajustée pour reproduire l'impôt au barème publié.
- **Contrôles (tests)** :
  - les formules correspondent à OpenFisca sur 79 cas types, retraités et revenus du capital compris ;
  - l'impôt au barème est exact par bande ;
  - l'impôt net total donne 90,8 Md€, contre 91,25 Md€ publiés ;
  - PFU de 9,6 Md€ ;
  - salaires de 919 Md€ (930 publiés), pensions de 388 Md€ (393) ;
  - le nombre de foyers par tranche de RFR et par taux marginal est vérifié.
- **Limites connues** :
  - 0,23 M de foyers à 41 % au lieu de 0,43 M ;
  - l'impôt de la tranche de RFR de 30 à 50 k€ est sous-estimé d'environ 25 % par rapport à IRCOM, et compensé ailleurs ;
  - « 65 ans et plus » est assimilé aux foyers qui déclarent des pensions (14,2 M), ce qui surestime l'abattement « âge » ;
  - capital au barème sans l'abattement de 40 % sur les dividendes ;
  - l'effet sur le capital est statique, corrigé par une élasticité réglable (50 % par défaut) ;
  - abattements plafonnés par foyer et non par personne ;
  - réductions et crédits d'impôt tenus fixes.

**Barèmes alternatifs** (`src/data/legislation/baremes-alternatifs.json`) : les 14 tranches LFI de 2022 et celles de l'amendement I-316 de 2026, avec leurs sources. On les choisit dans la mesure (paramètre « Barème »).

**Programmes branchés** :
- LFI 2027 : 14 tranches (I-316) et fin de la flat tax ;
- Mélenchon 2022 : 14 tranches ;
- RN 2027 : part pleine dès le 2e enfant ; la demi-part des veufs est affichée comme non simulable.

**Annoncé / simulé** : une mesure peut porter un champ `annonce` (`{ montant, source, note }`), le chiffre publié en Md€ par an (+ = améliore le solde). Sans ce champ, le montant saisi d'une recette ou d'une dépense ciblée fait foi. L'onglet « Annoncé / simulé » compare, mesure par mesure, ce chiffre à l'effet direct simulé (fin du quinquennat, en euros de 2025) et explique l'écart (`src/engine/annonces.ts`).

**Nature du chiffre simulé** : chaque ligne de la comparaison est typée (`typeChiffre`) :
- *calculé* : les paramètres publiés sont appliqués à une assiette publique ;
- *reconstitué* : seul un montant est publié, et les paramètres du modèle ont été choisis pour le retrouver avant comportements (`parametres: "reconstitues"` dans l'instance). L'écart ne mesure alors que les hypothèses de comportement ;
- *non calculé* : montant saisi tel quel dans une recette ou une dépense ciblée. Ce n'est pas une vérification.
  Chaque ligne non calculée porte une famille (champ `chiffrage`, obligatoire, test dans `perimetre.test.ts`) : *à calculer* (un module pourrait la chiffrer, pas encore fait), *montant fixé* (enveloppe de dépense décidée : le montant est la mesure) ou *non calculable* (pas d'assiette publique, mécanisme vague, objectif non ventilé). « À calculer » est distinct de « calculé » : la première est un reste à faire, la seconde une ligne déjà simulée. L'interface affiche la famille à la place de « non calculé » et la ventile dans la phrase de répartition (Simulation) et en pied de tableau (Annoncé / simulé).

Un total limité aux mesures calculées est affiché à part.

Aucun poste de dépense ou de recette ne peut passer sous zéro : si les baisses cumulées d'un poste dépassent son montant, le moteur les réduit au prorata et le signale (alerte dans Simulation, mention sur la ligne dans « Annoncé / simulé »). Le contrôle de vraisemblance classe « impossible » une économie supérieure à son assiette.

**Assiettes publiques** (`src/engine/measures/_assiettes.ts`, sources dans le fichier) servent aux mesures calculées :
- `impot-patrimoine` : taxe Zucman, ISF ou IFF. Pareto par morceaux : 358 196 redevables de l'ISF en 2017, ≈1 800 foyers au-delà de 100 M€ pour ≈1 380 Md€. La forme ISF est calée sur le rendement de 2017 ;
- `impots-production` : CVAE, CFE et C3S sur leur produit 2025, avec un retour en impôt sur les sociétés ; garde-fou : 132,8 Md€ au total ;
- `droits-succession` : flux hérité par fractile, CAE note n° 69 ;
- `niches-fiscales` : 88,3 Md€, les neuf principales une par une ;
- `csg-taux` : produit d'un point par assiette.
- `tva-produits` : TVA par classe de produits (alimentation, restauration, hygiène, bijouterie et montres, maroquinerie, services vétérinaires, ou « autre » à saisir), sur la consommation des ménages par fonction COICOP (Insee 2024) ; part de l'alimentation au taux de 5,5 % (83 %) déduite du CPO via Fipeco ; répercussion sur le prix et élasticité réglables.

Les comportements (évitement, rendement d'une suppression, retours sur d'autres impôts) sont des paramètres « hypothèse » réglables. Les mesures restées non calculées sont étiquetées *à calculer*, *montant fixé* ou *non calculable* (voir plus haut).

**Rétroactions macro** (`src/engine/multiplicateurs.ts`) : chaque mesure est classée par instrument : demande par défaut, offre pour l'IS, les impôts de production et les aides aux entreprises, investissement public. Les mesures ciblées ont un paramètre `instrument`. Chaque variation d'impulsion agit sur le PIB les années suivantes avec le multiplicateur dynamique OFCE de son instrument (Revue de l'OFCE n° 155, 2018, annexe, tableaux A1 à A3). La ligne du tableau est choisie par l'écart de production de l'année de l'impulsion : celui de la référence (−0,5 % en 2026, refermé en 2030), plus une sous-activité supplémentaire réglable (0 par défaut).

**Sources** : chaque mesure de programme cite une source (test `data.test.ts`). Celles qui n'ont pas été retrouvées lors de l'audit de décembre 2026 portent la mention « à vérifier ».

**Caches** :
- calage enregistré dans `src/data/population/calage-ir-2024.json`, avec une empreinte des données : la page s'ouvre en ≈0,2 s au lieu de ≈1,2 s. Un test échoue s'il est périmé ; le régénérer avec `docker compose run --rm test sh -c "npm run calage"` ;
- cache LRU des réformes d'IR (500 entrées) ;
- cache LRU des projections côté interface (400 entrées, `src/ui/projeter.ts`).

Régénérer la législation et les cas types après une mise à jour d'OpenFisca :
`docker compose --profile tools run --rm openfisca-export`. Réimporter IRCOM : `docker compose --profile tools run --rm import-ircom`.

### Ajouter une mesure
1. Créer `src/engine/measures/ma-mesure.ts` qui exporte un `MeasureDef` (paramètres et fonction `apply` pure).
2. L'ajouter dans `registry.ts`.
3. Si ses paramètres par défaut ne sont pas neutres, déclarer des paramètres neutres dans `tests/measures.test.ts`, puis ajouter un test de sens ou d'ordre de grandeur.

### Ajouter ou mettre à jour un programme
Créer `src/data/programmes/xxx.json`, puis l'importer dans `src/data/index.ts`. Le schéma et la cohérence des
paramètres sont vérifiés par les tests. Les snapshots golden changent ensuite : valider avec `test:update`.

**Ménages, en moyenne** (`src/engine/menages.ts`, onglet Simulation) : deux graphiques, avec l'historique Insee depuis 1999 (`src/data/menages-insee.json`) :
- pouvoir d'achat du revenu disponible par unité de consommation, en indice 100 en 2025 ;
- revenu disponible brut des ménages, en % du PIB ;
- (pas de graphique des prix : seul l'effet des taxes sur la consommation est modélisé, un palier souvent nul ; il reste compté dans le pouvoir d'achat).

Chaque effet de mesure est attribué par poste, avec des exceptions par modèle (`effetMenages`) :
- **revenu** : prestations en espèces, impôt sur le revenu, CSG, 39 % des cotisations (part des salariés et non-salariés, Insee 2025), impôt annuel sur la fortune ;
- **prix** : 60 % de la TVA (Fipeco d'après le CPO), part des ménages des taxes sur les carburants ;
- **rien** : impôt sur les sociétés, impôts de production, santé en nature, services publics, et les transferts en capital (succession, contribution exceptionnelle), exclus du revenu disponible par l'Insee ;
- **non attribué** : « autres impôts » saisis sans module ; le montant est affiché.

Hypothèses :
- sans mesure, le revenu suit le PIB (62,8 % en 2025) ;
- un écart de PIB dû aux mesures se transmet au revenu dans la même proportion ;
- les taxes sur la consommation sont répercutées entièrement sur les prix ;
- les unités de consommation augmentent de 0,56 % par an (moyenne Insee 2016-2025).

Ces graphiques ne disent pas qui gagne ou qui perd : c'est le rôle de l'onglet « Ménages ».

**Onglet « Ménages »** (`src/engine/casTypes.ts`, `src/ui/components/MenagesPanel.tsx`) : effet du programme choisi (ou des réglages en cours) sur le revenu disponible de 8 ménages types, à la fin du quinquennat, en euros 2025 par mois.
- Budget 2025 de chaque ménage calculé par OpenFisca-France (`precalc/cas_types.py` → `src/data/menages/cas-types.json`, `docker compose --profile tools run --rm cas-types`) : SMIC (seul, parent isolé, couple), deux salaires médians, cadre au 95e centile (Insee Première n° 2020), retraités à pension moyenne (DREES 2025), RSA. Pour les profils au SMIC, budget aussi calculé pour des salaires relevés de 0 à 30 % (prime d'activité et aides recalculées). Le RFR de n−2 est itéré jusqu'à convergence (taux de CSG sur les pensions).
- Trois méthodes, affichées par mesure : **calculé pour ce ménage** (`ir-bareme` recalculé par le moteur, `ir-variation`, `csg-taux`, `cotisation-salaires`, `smic`, `retraite-indexation`, `aides-logement`, `plafond-aides`) ; **prix** (taxes sur la consommation au prorata de la consommation du ménage : revenu disponible × (1 − taux d'épargne de son quintile, borné à 0), part alimentation / restauration pour `tva-produits` ; Insee Focus n° 338, `src/data/menages/conso-quintiles.json`) ; **moyenne par ménage** (autres effets sur le revenu des ménages ÷ 31,27 M de ménages, Insee RP 2023).
- Effets statiques, sans rétroactions ni comportements. Les autres impôts saisis sans module restent non attribués.
- **Par décile de niveau de vie** (`src/engine/deciles.ts`) : sur la population du précalcul (20 000 ménages tirés du recensement, revenus imputés, calés ; OpenFisca 2025 ; levier `deciles`). Leviers calculés ménage par ménage (plafond des aides, aides au logement plafonnées en % du loyer) ; autres mesures réparties au prorata d'une assiette (impôt payé, salaires, pensions, aides au logement, consommation) ; le reste listé comme non réparti. Bornes des déciles contrôlées face à l'Insee (ERFS 2024, https://www.insee.fr/fr/statistiques/2416808).

## Conventions corrigées après l'audit (13/12/2026)

- **Taux et inflation (effet de Fisher).** Les taux saisis supposent 2 % d'inflation (`INFLATION_TAUX`). Un écart d'inflation s'ajoute au taux des nouvelles émissions.
- **Retraites.** La législation de référence est la réforme de 2023 suspendue par la LFSS 2026 (`LOI_SUSPENSION`, tableau 1.4 du COR, juin 2026), cohérente avec la trajectoire du COR qui l'intègre.
- **Année des euros.** Les montants repris (`recette-ciblee`, `depense-ciblee`) ont un paramètre `anneeEuros`. Le champ `annonce` peut porter `anneeEuros`. Un montant publié en euros de 2032 est ramené en euros de 2025 au rythme du PIB nominal (`echelleNominale`).
  - Balisage : contre-budget RN en euros 2027, trajectoire RN 2031, retraites RN et niveaux Retailleau en euros 2032.
- **Multiplicateurs.** La ligne du tableau OFCE suit l'écart de production de l'année de l'impulsion.
- **SMIC.**
  - Le coût public reste un chiffrage agrégé (0,23 Md€ par point, Montaigne ; 0,24 pour le groupe d'experts SMIC 2017).
  - Réduction générale en base : 58,7 Md€ avec l'ancienne population (tous les salariés dans le privé), 30,6 Md€ avec les ménages du recensement (PLACSS 2024, annexe 2, tableau 11 : 26,7 Md€ sur le seul champ des régimes de base).
  - Le précalcul exporte un bilan pour les finances publiques (`smic.budget` : cotisations et CSG du privé, allègements, traitements publics nets, IR, prestations), à titre de diagnostic : −12,1 Md€ pour +10 %, dont −15,1 Md€ d'allègements. Sans diffusion aux autres salaires, relever le SMIC de la législation déplace tous les seuils exprimés en SMIC (1,6 SMIC de la réduction générale, 2,5 et 3,5 SMIC des taux réduits maladie et famille) : le coût statique est très supérieur aux chiffrages publiés. Le budget garde le chiffrage agrégé tant que la diffusion n'est pas modélisée.
  - Le précalcul relève désormais aussi le SMIC de la législation (seuils de la prime d'activité) et tient compte des heures des temps partiels.

## Population du précalcul (ménages du recensement)

- **Échantillon** : 20 000 ménages ordinaires tirés du recensement 2021 (Insee, fichier détail « Individus localisés à la région », https://www.insee.fr/fr/statistiques/8205946), avec une probabilité proportionnelle au poids Insee (`scripts/extrait_rp.py`, service `extrait-rp`, pic ≈ 4,9 Go). Résultat versionné : `precalc/donnees/rp2021_menages.csv.gz` (335 Ko). Le fichier source (592 Mo) n'est pas versionné : `docker compose --profile tools run --rm telecharger rp2021` le télécharge dans `donnees-brutes/rp2021/`. Les n premiers ménages forment un échantillon de taille n.
- **Vient du recensement** : composition des ménages, âge, sexe, activité, statut (salarié, indépendant, CDD, intérim, apprenti), temps partiel, secteur (NA38), catégorie sociale, statut d'occupation (propriétaire, HLM, locatif vide ou meublé, logé gratuitement), région et grands départements.
- **Imputé** (`precalc/population.py`) :
  - salaires : loi log-normale par catégorie sociale, de moyenne publiée (Insee Première n° 2020, figure 1), dont la dispersion est ajustée pour que le mélange retrouve les déciles publiés ; écart femmes-hommes à poste comparable (3,8 %) ; apprentis au barème légal ;
  - salariés du public : tirés selon le secteur (administration, enseignement, santé, médico-social ; hypothèses), calés sur 5,5 M d'agents civils (Insee Première n° 2065 à 2067). Ils sont déclarés « contractuels » à OpenFisca (pas d'allègements généraux ; les titulaires ne sont pas distingués) ;
  - indépendants : revenu log-normal de moyenne publiée (2 060 € par mois en 2022, Insee Première n° 2012), déclaré en bénéfices ;
  - pensions : loi log-normale par sexe, moyenne de la pension totale fin 2023 (DREES, fiche 05, tableau 1 : 1 580 € femmes, 2 118 € hommes) portée en 2025 (revalorisation à vérifier), dispersion ajustée sur la distribution publiée (part à 1 000 € ou moins, au-dessus de 3 000 €) ;
  - chômage, loyers, zone APL (Paris et petite couronne en zone 1, grande couronne et province par tirage) : hypothèses, comme avant.
- **Familles et foyers fiscaux** : le noyau (référence, conjoint, enfants de moins de 25 ans) forme une famille et un foyer ; chaque autre adulte du ménage (enfant de 25 ans ou plus, ascendant, pensionnaire) forme les siens. Une seule aide au logement par logement. Les résultats sont sommés par ménage ; le levier `foyers-ir` a un élément par foyer.
- **Limites** : recensement de mars 2021 (crise sanitaire) ; chômage déclaré, plus large que le chômage BIT (+55 % avant calage) ; DOM traités comme la métropole ; Mayotte et les communautés (Ehpad, foyers) absents ; pas de revenus du patrimoine ni d'AAH.
