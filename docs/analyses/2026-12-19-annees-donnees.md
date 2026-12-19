# Années des données : ce que le projet utilise, ce qui est publié (audit du 19/12/2026)

Ce que l'utilisateur veut : des données 2025 partout pour les comparer à la législation 2025, qui est celle qu'OpenFisca simule dans `precalc/`. À défaut, la même année récente pour toutes les sources.

Méthode : les années utilisées viennent des champs `source`/`annee`, de `sources/manifeste.json` et des scripts. Les éditions plus récentes ont été vérifiées sur le site de l'éditeur le 19/12/2026. « Non vérifié » signale ce que je n'ai pas pu établir.

Effort de mise à jour :
- **relancer** : relancer le script, qui prend déjà la dernière année ;
- **adapter** : changer une URL ou une constante dans le script, voire la lecture du tableau ;
- **manuel** : recopier les chiffres d'un PDF ou d'une page.

## 1. Cibles des aides (`precalc/donnees/cibles_drees.json`) : la priorité

**Constat principal.** La DREES a mis à jour le 11/12/2026 l'open data « Minima sociaux, RSA et prime d'activité ». On y trouve désormais les **effectifs fin 2025** et les **dépenses 2025**. Le projet en est resté à **2023**.

- Jeu de données : https://data.drees.solidarites-sante.gouv.fr/api/explore/v2.1/catalog/datasets/336_minima-sociaux-rsa-et-prime-d-activite. La métadonnée `modified` vaut 2026-12-11.
- Communiqué : https://drees.solidarites-sante.gouv.fr/communique-de-presse-jeux-de-donnees/jeux-de-donnees/261211-le-nombre-dallocataires-de-minima-sociaux-poursuit-sa-croissance-en-2025.
- J'ai lu les fichiers xlsx (34 Ko) dans un conteneur sans réseau :
  - les en-têtes vont jusqu'à **2025** ;
  - les dépenses sont en « millions d'euros constants 2025 », donc **en euros courants pour 2025**. L'obstacle « l'open data ne donne que des euros constants » ne vaut donc plus pour l'année 2025.

**Le Panorama « Minima sociaux et prestations de solidarité » n'a pas d'édition 2026.** La dernière est l'édition 2025, parue le 04/12/2025.
- Elle contient déjà les **effectifs fin 2024** (tableau 2, p. 12 : RSA 1 840,2 milliers ; AAH 1 397,8 ; minimum vieillesse 752,8 ; aides au logement 5 809,4 ; prime d'activité 4 812,9).
- Ses dépenses s'arrêtent à 2023.
- Le projet a lu cette édition (p. 5 du PDF) mais n'a retenu que la colonne 2023. `scripts/cibles_drees.py` fixe `ANNEE = 2023` pour que les effectifs aillent avec ces dépenses 2023.

| Cible | Utilisée | Plus récente publiée (URL) | Effort |
|---|---|---|---|
| RSA : effectif / dépense | fin 2023 : 1 849,7 k / 12 218 M€ | **2025** : 1 856,5 k foyers ; 12 634 M€ (open data DREES, tableau 2 et fichier « dépenses par dispositif ») | adapter (`ANNEE = 2025` ; lire aussi le fichier dépenses) |
| Prime d'activité | fin 2023 : 4 683,7 k / 10 545 M€ | **2025** : 4,73 M foyers ; 10,7 Md€ (communiqué DREES du 11/12/2026) | adapter |
| AAH | fin 2023 : 1 352,8 k / 12 717 M€ | **2025** : 1 431,5 k ; 14 556 M€ (open data DREES). Le Sénat (n° 736) donne 14,5 Md€ | adapter |
| Minimum vieillesse (ASPA, ASV) | pas de cible dans `cibles_drees.json` ; ASPA calculée par `cas_types.py` | **2025** : 785,2 k ; 4 926 M€ (open data DREES) | à ajouter (adapter) |
| Aides au logement | fin 2023 : 5 871,2 k / 15 624 M€ (Panorama 2025) | **2025** : 15 957 M€ versés par les CAF (somme des 12 mois 2025, champ CAF, MSA exclue) ; open data CNAF `s_ben_nat`, mis à jour le 10/12/2026, données jusqu'à mai 2026 : https://data.caf.fr/api/explore/v2.1/catalog/datasets/s_ben_nat (fiche : https://www.data.gouv.fr/datasets/toutes-prestations-repartition-des-allocataires-selon-la-prestation-national). Recoupement : FNAL 2025 ≈ 16,6 Md€ (Sénat, rapport n° 736 sur l'exécution 2025, annexe 26 « Cohésion des territoires », p. 22-23 : https://www.senat.fr/rap/l25-736-26-1/l25-736-26-11.pdf) | adapter (nouvelle source CNAF, appel API) |
| Prestations familiales : AF, CF, ASF, PAJE de base | fin 2023 / dépenses 2023 (Panorama 2025, fiche 33, `verifie: null`) | **2025, CAF seules** : AF 13 535 M€, CF 2 529 M€, ASF 3 269 M€, allocation de base PAJE 2 839 M€ (CNAF `s_ben_nat`, mêmes URL). Effectifs mensuels disponibles (`indfoy_*`). Pas de chiffre tous régimes 2025 vérifié | adapter (CNAF) |
| ARS | dans `prestations_familiales_total` (2023) | absente de `s_ben_nat` (exclue par la CNAF) ; à prendre ailleurs (non vérifié) | manuel |
| Non-recours RSA / prime d'activité | fin 2021 (ER 1370, ER 1379) | non vérifié qu'il y ait plus récent | — |
| Retraites (effectifs, pensions) | fin 2023 (DREES, « Les retraités et les retraites », éd. 2025) | **fin 2024** : éd. 2026 parue en octobre 2026, 17,3 M retraités de droit direct, pension moyenne 1 752 € bruts (https://drees.solidarites-sante.gouv.fr/sites/default/files/2026-10/Les%20retrait%C3%A9s%20et%20les%20retraites%20-%20%C3%89dition%202026.pdf). Données 2025 : pas avant l'éd. 2027 | manuel (fiches 01 et 05 de l'éd. 2026) |

Pour mémoire, totaux CAF 2025 tirés du même jeu : RSA 12 241 M€, prime d'activité 10 410 M€, AAH 13 595 M€. Ils ne couvrent ni la MSA ni, selon le cas, les départements. Les totaux DREES ci-dessus restent la référence.

## 2. Population et revenus : micro-données et marges

| Source | Usage dans le projet | Utilisée | Plus récente publiée (URL) | Effort |
|---|---|---|---|---|
| Recensement, individus localisés à la région (`rp2021_menages.csv.gz`, `scripts/extrait_rp.py`) | population synthétique du précalcul | **RP2021** | **RP2023** au format parquet (`RP2023_indreg.parquet`, 608 Mo), paru le 29/06/2026 : https://www.insee.fr/fr/statistiques/9004831. RP2022 : https://www.insee.fr/fr/statistiques/8590183 | adapter (chemin et nom du fichier en dur ; vérifier les variables, NATNC supprimée en 2023) puis recalculer tout le précalcul |
| Base tous salariés, fichier « Salariés » (`salaires_bts.json.gz`, `scripts/salaires_bts.py`) | salaires imputés | **2023** (FD_SALAAN_2023) | 2023 reste le dernier fichier détail grand public : https://www.insee.fr/fr/statistiques/8730395, paru en mars 2026. Le fichier BTS 2024 n'a pas été trouvé sur insee.fr (seuls des tableaux 2024 et l'accès CASD existent) ; attendu vers mars 2027 (non vérifié) | bloqué |
| Ménages selon la structure familiale (`cibles_calage.menages`) | marges de calage | RP2023 | RP2023 est le dernier (page mise à jour le 25/06/2026) : https://www.insee.fr/fr/statistiques/2381514 | rien à faire (le script prend la dernière année) |
| Statut d'occupation (`cibles_calage.statutOccupation`) | marges de calage | 1er janvier 2023 | page mise à jour le 30/09/2026 : https://www.insee.fr/fr/statistiques/2415555. Le script s'aligne volontairement sur l'année des ménages et écarte les années provisoires « (p) » ; présence d'une année plus récente définitive non vérifiée | relancer après le changement d'année RP |
| Emploi BIT (`cibles_calage.emploi`) | marge de calage | **2024** (France, portrait social 2025, FPORSOC25-F13) | **2025** : « Emploi selon le sexe et l'âge », `marc-empl-nbr-taux-empl-sexe-age-2.xlsx`, https://www.insee.fr/fr/statistiques/2490449 (même série que le chômage, déjà en 2025). Portrait social 2026 (https://www.insee.fr/fr/statistiques/9092603) : pas de xlsx FPORSOC26 vu | adapter (changer de fichier) |
| Fonction publique (`cibles_calage.fonctionPublique`) | marge de calage | fin 2024 | fin 2024 (Insee Première n° 2100 à 2102). Fin 2025 pas encore publié (non vérifié) | — |
| Smic (`cibles_calage`) | part des salariés au Smic | Smic du 1er novembre 2024 (ERT éd. 2026) | non vérifié | — |
| Chômage BIT et halo (`cibles_chomage`) | calage | **2025** | 2025 | à jour |
| Unédic, CAE (`cibles_chomage`) | allocations chômage | **4e trimestre 2025 / 2025** | à jour | — |
| Non-salariés (`non_salaries.json`, `scripts/non_salaries.py`) | revenus des indépendants | **2022** (Insee Première n° 2012) | **2024** : Insee Première n° 2114, parue le 30/06/2026 : https://www.insee.fr/fr/statistiques/9013403. 2023 : n° 2060, https://www.insee.fr/fr/statistiques/8590189 | adapter (URL du xlsx en dur ; structure à revérifier) |
| ERFS, patrimoine (`patrimoine_erfs.json`) | revenus du patrimoine par âge | revenus **2024** | 2024 est le dernier (« Revenu, niveau de vie et pauvreté en 2024 », décembre 2026). ERFS 2025 attendue fin 2027 | à jour |
| Filosofi, très hauts revenus (`patrimoine_erfs.repartition`) | concentration du patrimoine | **Filosofi 2021** (RPM 2024, fiche F10) | la fiche n'a pas été republiée. Filosofi 2023 existe (https://www.insee.fr/fr/statistiques/8986545, 06/08/2026), mais sans le même tableau | manuel ou laisser |
| Loyers sociaux RPLS (`loyers.json`) | loyers HLM | 1er janvier 2025 | 1er janvier 2025 est le dernier. Le 1er janvier 2026 n'est pas trouvé (vraisemblablement janvier 2027) | — |
| Carte des loyers (`loyers.json`) | loyers du parc libre | **2025** | 2025 (millésime 2026 non trouvé) | — |
| Enquête Logement 2023-2024 (Insee Première n° 2128) | taux d'effort | 2023-2024 | dernière enquête | — |
| Compte du logement (`loyers.json.compteLogement`) | loyers réels | **2024** | **2025** : rapport paru le 14/09/2026, loyers réels ≈ 96 Md€ : https://www.statistiques.developpement-durable.gouv.fr/rapport-du-compte-du-logement-2025 | manuel ou adapter (URL du PDF en dur) |
| IRCOM (`src/data/population/ircom-2024.json`) | calage de l'impôt sur le revenu | revenus **2024** | revenus 2024 (IRCOM 2025) est le dernier sur data.gouv.fr. Revenus 2025 : 2027 | à jour |
| Statistiques IR de la DGFiP (`dgfip-ir-2024.json`) | calage de l'impôt sur le revenu | revenus **2024** | revenus 2025 non vérifié (même calendrier que l'IRCOM, donc probablement 2027) | — |

## 3. Agrégats macro et dépenses (`src/data/`)

| Fichier | Année utilisée | État |
|---|---|---|
| `baseline-2025.json` (Insee, Eurostat, DGFiP, COR, HCFP) | 2025 | à jour |
| `menages-insee.json` (revenu disponible brut, Insee) | 2025 | à jour |
| `depenses/apu-cofog.json`, `assiettes-insee.json` (Insee, tableaux 3.301 à 3.307) | 2025 | à jour |
| `depenses/europe-cofog.json`, Eurostat | jusqu'à 2025 | à jour |
| `depenses/collectivites-ofgl.json` | 2019 à 2025 | à jour |
| `depenses/etat-missions-2025.json` (loi d'approbation des comptes 2025, n° 726) | 2025 | à jour |
| `depenses/secu-2025.json` (approbation des comptes de la Sécurité sociale 2025, PLFSS 2027) | 2025 | à jour |
| `depenses/operateurs-2026.json` (PLF 2027 ; liste ODAC 2024) | budgets 2027, comptes 2024 | autre objet (prévision), sans effet sur la comparaison |
| `legislation/ir-2024.json` (OpenFisca, barème appliqué aux revenus 2024) | 2024 | cohérent avec le calage DGFiP sur les revenus 2024 |
| `menages/cas-types.json` | législation 2025 ; salaires 2023 (Insee Première n° 2020) revalorisés de 4 % ; pension fin 2023 | salaires du privé 2024 publiés (Insee Première n° 2079, https://www.insee.fr/fr/statistiques/fichier/8657156/ip2079.pdf) ; pension fin 2024 (DREES, éd. 2026) : manuel |
| `menages/conso-quintiles.json` (Insee Focus n° 338, comptes distribués) | 2022 | il existe « Revenus des ménages élargis… en 2023 » (Insee Analyses, 16/04/2026, https://www.insee.fr/fr/statistiques/8974371). Non vérifié qu'il donne le même découpage |
| `menages/parametres.json` (taux réduits de TVA, Fipeco) | 2023 | non vérifié |

## 4. Recommandation

1. **« 2025 partout » n'est pas possible pour les micro-données.** Le recensement s'arrête à 2023, la BTS à 2023, l'ERFS et l'IRCOM aux revenus 2024. Aucune de ces sources ne publiera 2025 avant 2027 ou 2028.
2. **2025 est en revanche possible pour toutes les cibles agrégées**, qui pèsent le plus dans la comparaison avec la législation 2025 : effectifs et dépenses des aides, chômage, emploi, comptes publics, budget. Il faut viser **2025** pour :
   - **RSA, prime d'activité, AAH, minimum vieillesse** (et ASS) : open data DREES du 11/12/2026. Passer `ANNEE` à 2025 et lire les dépenses dans « données de dépenses par dispositif », en euros constants 2025, donc courants. Cela remplace la recopie du PDF 2023.
   - **Aides au logement, AF, CF, ASF, PAJE** : open data CNAF `s_ben_nat`, somme des 12 mois de 2025, champ CAF. À compléter éventuellement par la MSA, puis recouper avec le FNAL (Sénat n° 736).
   - **Emploi BIT 2025** : https://www.insee.fr/fr/statistiques/2490449.
   - **Compte du logement 2025.**
3. **Micro-données : prendre la plus récente et la caler sur les cibles 2025.** C'est déjà le principe du précalcul.
   - RP2021 → **RP2023**. C'est le plus gros chantier : tout le précalcul est à recalculer. Les marges ménages et statut d'occupation sont déjà en 2023.
   - BTS : 2023 (pas de 2024).
   - Non-salariés 2022 → **2024**.
   - Retraites fin 2023 → **fin 2024**.
4. **Si l'on veut une même année partout, la seule possible aujourd'hui est 2023**, que publient le RP, la BTS, Filosofi et la DREES. Mais il faudrait alors simuler la législation 2023, ce qui coupe le lien avec le budget 2025 et les programmes 2027 : je ne le recommande pas.
5. **Ce qui bloque 2025** :
   - BTS (2024 non publiée) ;
   - recensement (2023 au plus) ;
   - ERFS, IRCOM et DGFiP (revenus 2024) ;
   - dépenses des aides au logement et des prestations familiales **tous régimes** en 2025 : la CNAF donne le champ CAF seul, la DREES ne publie plus de Panorama en 2026 ;
   - ARS 2025 (absente de `s_ben_nat`) ;
   - non-recours (2021).
