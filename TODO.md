# Reste à faire

Seulement ce qui reste à faire, par chantier, du plus utile au moins utile dans chaque section.
- Le détail des constats et des chiffres mesurés est dans [docs/ETUDES.md](docs/ETUDES.md) et dans les analyses datées de [docs/analyses/](docs/analyses/) ; ce qui est fait, dans [docs/HISTORIQUE.md](docs/HISTORIQUE.md).
- Quand une entrée est terminée : la résumer dans `docs/HISTORIQUE.md` (date, ce qui a changé, chiffres de contrôle avant → après), mettre à jour `docs/METHODE.md` si la méthode a changé, puis la retirer d'ici.
- Les choix marqués **(à arbitrer)** demandent l'avis de l'utilisateur avant de commencer.

---

## 0. En cours

**Sortir du code les chiffres de données (« magic numbers »)** : chaque chiffre publié va dans un JSON sourcé, lu par script quand la source se télécharge, recopié avec sa citation sinon.
- Fait le 18/12/2026 : paramètres des ménages du moteur (`src/engine/menages.ts` → `Baseline.menages`) ; marges Insee du calage (`scripts/cibles_calage.py` → `precalc/donnees/cibles_calage.json`) ; chiffres du chômage (`scripts/cibles_chomage.py`) ; `NB_MENAGES` du site, lu dans `cibles_calage.json`.
- Reste, dans cet ordre :
  1. `precalc/population.py` : quantiles de salaires du privé, salaires par catégorie sociale, part du SMIC des apprentis, taux de prélèvements sur le patrimoine (0,172), écart femmes-hommes des non-salariés ;
  2. `precalc/leviers.py` : déciles Insee 2024, SMIC net 2025 ;
  3. C3S de la CCSS (5,228 Md€), écrite deux fois (`base_entreprises.py`, `verifier_entreprises.py`) ;
  4. paramètres de législation hors de `src/data/legislation` : assiette de CSG 0,9825 et taux 0,091 (`casTypes.ts`), plafond du quotient familial 1 791 (`ir-bareme.ts`).
- Ne pas déplacer : les hypothèses réglables (`HYP`, curseurs du moteur) et les nomenclatures.
- Fonction publique : éditions 2024 adoptées (Insee Première n° 2100 à 2102, 5,6 M d'agents fin 2024 au lieu de 5,5 M fin 2023) ; **précalcul à relancer** après les diagnostics en cours. À arbitrer : statut d'occupation plus récent que l'année des ménages.
- Avant tout push (décision du 18/12/2026) : rapprocher les données de leurs cibles. Diagnostic en cours des marges à plus de 25 % avant calage (prime d'activité, aides au logement, AAH, ASF) : une cause commune d'abord, puis un dispositif à la fois. Règle des 25 % : pas pour l'instant.
- Ensuite, **salariés du public par versant** : aujourd'hui le statut public est tiré par secteur (NA38) avec quatre parts sans source (`HYP["part_public"]` : administration 95 %, enseignement 80 %, santé 70 %, hébergement médico-social 30 %), puis calé sur un seul total (5,6 M). Proposé (18/12/2026) : caler aussi la **masse salariale publique par fonction COFOG**, déjà dans le dépôt (`src/data/depenses/apu-cofog.json`, rémunérations D1 2025 par fonction et sous-secteur : enseignement 105 Md€, santé 72, ordre et sécurité 37, défense 22, services généraux 48, protection sociale 34…, total 370), en reliant le secteur NA38 de chaque salarié à une fonction (enseignement → 09, santé → 07, médico-social → 10, culture → 08, administration → 01/03/04…, correspondance approchée) ; garder les effectifs des trois versants (État 2,3 M, territoriale 2,0 M, hospitalière 1,3 M) ; remplacer les parts par secteur par des effectifs publiés (Insee, Siasp). Limites : D1 = montants (cotisations employeur comprises), militaires inclus dans la défense mais absents du modèle. Utile pour le point d'indice, les effectifs publics et les salaires par décile. Corriger au passage le commentaire de `part_public` (« 5,5 M »).

## 1. Population du précalcul (couche ménages)

Constats et chiffres : [ETUDES.md](docs/ETUDES.md), partie 1 (sections 1.3, 1.3 bis, 1.4) ; méthode actuelle : [METHODE.md](docs/METHODE.md), section 7.

1. **Indépendants : examiner la queue haute** (le haut de la loi est extrapolé au-delà du D9 pour retrouver la moyenne) et la part des revenus de libéraux perçue en dividendes (imposés au PFU, pas au barème) : IR OpenFisca 98,4 Md€, au-dessus de la cible DGFiP (91,3) ; 82 000 foyers déclarent plus de 200 000 € de bénéfices (13 000 avant).
2. **Sur-échantillonner les ménages rares** (monoparentaux, familles nombreuses, chômeurs et inactifs, HLM) au tirage dans `extrait_rp.py`, avec des poids corrigés, sans dépasser 20 000 ménages. Le tirage est aujourd'hui proportionnel à IPONDI ; le bruit vient du petit nombre de ménages concernés (minima et logement : 43 ménages, ±50 %).
3. **Lot de biais avant calage** : ASF +60 % (pension alimentaire des parents isolés, une hypothèse) ; chômage BIT et indemnisé (chômage déclaré +55 %) ; mois travaillés ; foyers à la prime d'activité −34 %.
4. **Revenus du patrimoine : suite** (imputés le 17/12/2026 par âge, ERFS 2024, voir METHODE 7.2 ; revenu disponible 43 749 € par ménage contre 46 550 €). Reste à faire :
   - concentration calée sur Filosofi 2021 (fait). Restent des hypothèses : dispersion 1,5, début de la loi de Pareto au 95e centile, facteur 2 des propriétaires. Le revenu initial par UC du modèle est au-dessus de Filosofi (D9 61 800 contre 50 100 € ; Q99 150 000 contre 121 400 €) : salaires comptés bruts dans le classement, à mettre en net ;
   - **déciles du bas** encore 10 à 12 % sous l'Insee après l'AAH et le champ hors étudiants (D1 12 424 / 13 970, D2 15 632 / 17 700) : pistes, minimum vieillesse (723 milliers d'allocataires fin 2023, 4,1 Md€, DREES MS2025 : à vérifier dans le modèle), non-recours tiré sans lien avec le montant (un chômeur sans ressource renonce à 644 € de RSA), étudiants sans aide des parents ni bourse (fiches ménage) ;
   - **part fiscale** à transmettre à OpenFisca (dividendes, intérêts, revenus fonciers) pour que l'IR et le PFU la voient, puis calage sur l'IRCOM (foyers et IR par tranche de RFR) ; 35,0 M de foyers contre 41,6 M (causes à vérifier) ; total d'IR juste par compensation ;
   - revalorisation 2024 → 2025 (non faite) et taux de prélèvements sociaux (17,2 %, approximation).
   Sources lues le 17/12/2026 (seule l'ERFS 2024 est utilisée, pour ne pas mélanger les sources) :
   - **Montants déclarés, revenus 2024** (DGFiP, cases de la déclaration 2042, https://www.data.gouv.fr/datasets/limpot-sur-le-revenu-les-declarations-nationales) : revenus fonciers au réel 35,0 Md€ (2,86 M foyers, case 4BA), micro-foncier 8,5 Md€ de recettes brutes (1,43 M, 4BE), dividendes 50,1 Md€ (11,5 M, 2DC), produits de placement à revenu fixe 10,4 Md€ (12,2 M, 2TR), assurance-vie 1,9 + 4,3 Md€ (2CH, 2DH), plus-values 18,8 Md€ (3VG). Totaux nationaux, sans répartition.
   - **Répartition par niveau de vie** : comptes nationaux distribués 2022 (Insee Première n° 2022, https://www.insee.fr/fr/statistiques/8275760, fichier ip2022.xlsx, tableau complémentaire) : revenus du patrimoine par vingtième de niveau de vie (248 Md€ au total, concept des comptes nationaux, loyers imputés compris : à retrancher).
   - **Très hauts revenus** (Insee Références 2024, fiche « Très hauts revenus », https://www.insee.fr/fr/statistiques/7941389, RPM2024-F10.xlsx, Filosofi 2021) : part des revenus du patrimoine dans le niveau de vie : 49 % pour les 1 % les plus aisés (mobiliers 34,6, fonciers 9,1, financiers imputés 5,3), 14,1 % pour les 9 % suivants, 4,7 % pour les 90 % restants.
   - **Détention par dixième de revenu et par âge** (enquête Patrimoine 2021, https://www.insee.fr/fr/statistiques/8262352, hvp_txdetention_fr.xlsx et hvp_mtpatbrut_composante_det_fr.xlsx) : taux de détention (autres logements, valeurs mobilières, assurance-vie, livrets…) et composition du patrimoine brut par dixième de revenu disponible, âge, catégorie sociale.
   - **Par type et âge de ménage** : ERFS 2022, tableau T02 (ci-dessus) ; revenu disponible moyen par dixième de niveau de vie : ERFS 2022, tableau DIS01 (https://www.insee.fr/fr/statistiques/8278898).
   - **Compte des ménages** (Insee, comptes nationaux 2024, tableau T_7401, https://www.insee.fr/fr/statistiques/8574695) : revenus de la propriété reçus 214,8 Md€ en 2024 (intérêts 72,9 ; dividendes 68,2 ; revenus d'investissement, dont assurance-vie, 72,0). Revenu disponible brut 2022 → 2025 : +14 % (1 646 → 1 877 Md€) : la revalorisation de 10 % supposée plus haut est sans doute trop faible.
5. **Fonctionnaires titulaires** (cotisations retraite propres) distingués des contractuels ; compter les militaires ; salaires publics par versant.
6. **SMIC : modéliser la diffusion** (hausse dégressive des salaires jusqu'à environ 1,4 à 1,6 SMIC, source à trouver : DARES ou groupe d'experts SMIC) avant de brancher le coût public sur le précalcul (aujourd'hui −12,1 Md€ pour +10 %, implausible). Réduction générale en base : 30,6 Md€ dans le modèle contre 26,7 Md€ (PLACSS 2024, régimes de base) ; part retraite complémentaire et chômage : non trouvée.
7. **Leviers suivants** : RSA, prime d'activité, aides au logement, prestations familiales, IR et CSG par des réformes OpenFisca ; baisse de prélèvements « jusqu'à 3 SMIC » (PS), aujourd'hui répartie au prorata de tous les salaires, à borner à 3 SMIC ; IR des jeunes (âge) ; RIA de Retailleau ; remplacer le prorata de l'IR par un calcul OpenFisca des réformes du barème.
8. **Revenu arbitrable** (« reste après dépenses contraintes ») dans les fiches ménage et les ménages types, à titre indicatif : revenu disponible moins dépenses pré-engagées (logement, énergie, assurances, télécoms, cantine, frais bancaires). Le modèle a déjà les loyers ; manquent les remboursements d'emprunt et les autres postes. Source unique proposée : DREES, Dossier n° 25 (2018, Budget de famille 2011), https://drees.solidarites-sante.gouv.fr/sites/default/files/2020-08/dd25_depenses_pre-engagees_quel_poids_dans_le_budget_des_menages.pdf : part dans le revenu disponible 61 % (pauvres), 39 % (modestes non pauvres), 31 % (classes moyennes), 23 % (aisés), détail par âge, configuration familiale et statut d'occupation (graphiques seulement). Plus récent : DREES, Minima sociaux 2024, fiche 10 (Budget de famille 2017 : 35 % pour l'ensemble des ménages, 42 % pour les bénéficiaires de revenus minima garantis), sans détail par décile. Ne change ni le solde public ni les déciles.
9. **Calculer chaque programme comme un paquet complet dans OpenFisca**, pour mesurer l'erreur faite en additionnant les mesures une à une (courbes par programme).
10. **Cas types** : supprimer la méthode « moyenne par ménage », qui fait porter par exemple le coût du retour à 62 ans à un ménage au RSA (les cas types deviendraient des vues de la population, voir section 2).
11. Petits points : revalorisation des pensions 2023-2025 de 6 % à vérifier ; lien loyer / revenu (corrélation et dispersion 0,3 : hypothèses, enquête logement ou SDES à sourcer) ; DOM traités comme la métropole.

## 2. Cohérence du moteur

D'après [l'analyse du moteur du 17/12/2026](docs/analyses/2026-12-17-moteur.md), section 6 (rien n'est commencé ; faire valider chaque étape), et [ETUDES.md](docs/ETUDES.md), partie 1, sections 3 à 5.

1. **Référentiel unique des agrégats et constantes** (`src/data/referentiel.json`, lu par TypeScript et Python) : SMIC brut et net (aujourd'hui écrits dans `_assiettes.ts`, `population.py`, `main.py`, `casTypes.ts`, `leviers.py`), masse des retraites (422 contre 371), allègements (75 / 30,5 / 26,7), masse salariale, agents publics (5,85 contre 5,5 M), population active, allocations chômage (45,3 contre 37), RDB, CSG par assiette. Une même notion sur deux champs = deux entrées, avec leur passage documenté. Y joindre une table commune des années de législation et de revenus.
2. **Regrouper tout le comportement d'une mesure dans son fichier** (`menages`, `parDecile`, `surCas`, `fonctionInsee`, `assietteReference` dans `MeasureDef`) et supprimer les aiguillages sur `template` de `menages.ts`, `deciles.ts`, `casTypes.ts`, `fonctions.ts`, `annonces.ts`, `vraisemblance.ts` ; test d'architecture qui l'interdit. Corriger au passage : le point d'indice et le coût du SMIC n'ajoutent rien au revenu des ménages ; les taux de réalisation ne s'appliquent qu'à 3 modèles.
3. **Une seule population** : celle du précalcul pour les foyers, les déciles et les cas types ; la micro-simulation IR devient un contrôle ; écart de champ explicite au lieu de l'imputation au 10e décile ; une seule formule d'unités de consommation, une seule définition des déciles, un seul déflateur.
4. **Tests de cohérence entre couches** : même total d'IR (à une tolérance près), règle ménages explicite pour chaque poste, somme des déciles = effet sur le revenu des ménages, aucune constante en dur présente dans le référentiel.
5. **Unifier la nature d'un chiffre** en un seul champ (aujourd'hui `template`, `parametres`, `chiffrage`, `enveloppe`, `fiabilite`) : schéma, données, interface, tests.
6. **Registre unique des sources** (identifiant, numérotation, une publication = une entrée).
7. **Remplacer le curseur unique « part réalisée »** par une décote par nature de mesure (fraude, économies non documentées, recettes nouvelles), sourcée si possible (HCFP, Cour des comptes). **(à arbitrer)**
8. **Entreprises** : un compte agrégé unique (masse salariale, valeur ajoutée, bénéfice, IS, impôts de production, aides) pour calculer une fois les interactions (déductibilité des impôts de production et des cotisations de la base de l'IS). Rendement d'un point d'IS à 2,57 Md€ au lieu de 2,8 (proposé, non appliqué).

## 3. Programmes et données des mesures

1. **Baliser `anneeEuros` partout** : LFI 16 lignes reprises, PS 4, Attal 3, Philippe 2, RN 3, programmes 2022 (euros antérieurs à 2025 : il faudrait l'historique nominal). À vérifier : les autres lignes Retailleau des fiches presse sont sans doute aussi en niveau 2032 ; les lignes RN « trajectoire 2031 » (écarts 2031 − 2027) sont entièrement converties en euros 2031 (approximation).
2. **Textes périmés** : Méthode « effets par décile seulement pour l'impôt sur le revenu » ; notes de mesures « la population synthétique ne connaît pas l'âge des enfants / ne distingue pas les veufs » (le recensement donne l'âge et le statut conjugal) ; « population synthétique » dans les commentaires et descriptions du moteur (`deciles.ts`, `ir-bareme.ts`, `aides-logement-loyer.ts`, `csg-taux.ts`…).
3. **Sources manquantes** : 9 mesures sans URL (Attal 3, Mélenchon 2022 3, Retailleau 3), 2 annonces sans URL (PS 1, Retailleau 1) ; 67 des 114 mesures RN sans note. Hypothèse à vérifier : `capital-jeunes` de Philippe (700 000 premiers emplois par an).
4. **« À calculer » les plus lourds** (jusqu'à 36 Md€ d'effets) : heures supplémentaires (Retailleau −4,0), cantine gratuite (LFI −3,6), places à l'université (−3,5), taxe GAFAM (+3,1), hôpitaux (−3,0), logement social / TFPB (RN +2,4), IR des jeunes (−1,9, critère d'âge à ajouter), proche aidant, Dutreil, flat tax 30 % du RN (assiette « revenus du patrimoine visés » à sourcer : `csg-taux` donnerait 2,5 au lieu de 1,5), successions et donations du RN (exonération à ajouter à `droits-succession`), dentaire, successions immobilières, AME, frais de scolarité, mécénat. Outil proposé : un modèle générique « effectif × coût unitaire sourcé » (cantine, université, permis gratuit, frais de scolarité, AAH, taxe à l'embauche). Aussi : prêt jeunes ménages du RN (naissances de rang 3 × montant) ; « impôt jeunes enfants » de Philippe (la population connaît maintenant l'âge des enfants).
5. **Modules communs, groupe 3** (fraude, AME, superprofits) : en attente de l'avis de l'utilisateur. **(à arbitrer)**
6. **Suites de [VERIF-PROGRAMMES.md](VERIF-PROGRAMMES.md)** : réforme d'âge de Retailleau (2,4 Md€ calculés contre 12 annoncés : indexation sur l'espérance de vie non modélisée) ; les quelque 65 petites lignes du RN non vérifiées ; marquer à l'écran les lignes floues (F) et juridiquement fragiles (J) ; lignes « V » sans donnée (frais de scolarité des étudiants étrangers, taxe à l'embauche, jour de carence dans le privé, que le module arrêts maladie ne couvre pas) ; contribution à l'UE du RN (la déclaration de Bardella, « réduite de moitié », n'a pas pu être lue à la source).
7. **Données trouvées et non intégrées** (13/12/2026) :
   - Philippe : retraites ≈ 30 Md€ en année pleine (AFP via lagazettefrance.fr, 29/09/2026) ; deal 50/50 aides contre impôts de production (Public Sénat).
   - Attal : frein d'urgence de 20 Md€ en 2027, composition non publiée ; 100 000 postes = 7 Md€ selon la presse, attribution incertaine.
   - Retailleau : retraite à 63 ans et taux plein à 65 ans = « près de 9 Md€ » (mesure 14.01, à calculer avec `retraites`) ; compte capital retraite coûtant 6 Md€ (mesure 14.06).
   - RN : rachats d'actions, assiette CAC 40 de 34,8 Md€ en 2025 (Vernimmen) ; prestations aux étrangers 6 à 7 Md€ (IFRAP) contre 18,1 annoncés en 2031.
8. **Ventiler les enveloppes** (état au 13/12/2026, à revérifier). Agents web-fetch en arrière-plan, sources primaires d'abord ; lire les PDF sans couche texte avec Read, en image page par page.

   | Enveloppe | Ce qui manque | Pistes |
   |---|---|---|
   | Philippe 150 Md€ | Pas de ventilation officielle : seulement ½ social, ¼ État et collectivités, ¼ croissance | Plan de redressement annoncé « dans quelques jours » (fin 2026) ; edouardphilippe.fr ; monpresident2027.fr (estimations tierces, environ 47 Md€ identifiés) |
   | Attal 150 Md€ sur 5 ans | Seuls le frein d'urgence de 20 Md€ et le chômage 5 Md€ sont chiffrés | Le Parisien du 02/07/2026 ; attalpresident.fr/programme ; site X « 32 Md€ dès 2028 » non vérifié |
   | RN 140 Md€ en 2032 | Seul 2027 est ventilé (PDF, déjà intégré) | Institut de l'Entreprise, par catégorie pour 2031 (via PGE, lignes incohérentes) ; Reuters ; trajectoire pluriannuelle du RN |
   | Retailleau, postes non détaillés | Retraites 30, périmètre 32, IA 15, chômage-solidarité 30 (ventilés depuis en partie : voir VERIF-PROGRAMMES.md) | avecretailleau.fr, mesures numérotées ; document LR « Rétablir l'ordre dans les comptes publics » ; L'Opinion (Christine Ollivier) |
   | RN, grosses lignes non calculées | Rachats d'actions 11,35, prestations réservées aux étrangers 7,5 | Montant annuel des rachats des entreprises françaises ; prestations par nationalité (CAF, Drees) |
9. Vérifier les hypothèses de la référence sur l'AME et la CVAE (l'APD est sourcée depuis le 13/12/2026).

## 4. Modèle macro, incertitude et validation

1. **Tests de validation externes** : la référence face au HCFP ; des mesures face aux évaluations préalables des PLF et PLFSS ; l'IR face à LexImpact ; la réforme de 2023 face au chiffrage Cnav ; redistribution publiée par l'Insee, EUROMOD, barèmes de l'IPP.
2. **Éventail d'incertitude** : tirages sur la croissance et les taux, à la manière de la DSA de la Commission (Bruegel publie un code Python ouvert). À terme, une fourchette (bas, central, haut) par mesure plutôt qu'un chiffre unique.
3. **Préréglages prudent et optimiste** : ils ne touchent que les montants non calculés et l'ONDAM ; prévoir un facteur sur les comportements des mesures calculées. **(à arbitrer)**
4. **Dépenses de référence indexées sur les prix** plutôt que sur le PIB.
5. **Intérêts** : part de dette à court terme et part indexée (écarts sur l'historique : 2009-2016 surestimés, 2021-2023 sous-estimés) ; la Commission fait monter le taux de marché plus tôt (piste pour resserrer l'écart de 2036).
6. **Ageing Report non repris** : chômage structurel (7,0 → 6,3 %), inflation non constante (1,7 → 2,3 %).
7. **Multiplicateurs distincts pour les impôts et les dépenses** (pas de source chiffrée trouvée ; piste : variantes publiées de Mésange).
8. Bouclage macro partiel (élasticité unitaire de toutes les recettes, Okun dans un seul sens, inflation exogène) : voir l'étape 5 de l'analyse du moteur, qui relève d'un autre projet. **(à arbitrer)**

## 5. Interface

0. **Réorganisation demandée par l'utilisateur (18/12/2026)**, à faire une fois les données corrigées :
   - **navigation à deux niveaux** : un menu du haut sépare le site public des « coulisses » (outillage interne : Chiffrages Polradar, Hypothèses, Méthode & sources). Dans le site public, une ligne « Programmes » (Synthèse, Atelier, Comparer les programmes, Annoncé / simulé) et, en dessous, une ligne « Sources de données » (Ménages, Population, Dépenses publiques). Les liens partagés (`#o=…`) doivent continuer de marcher ;
   - **tableaux triables** : cliquer sur un en-tête de colonne trie le tableau (Dépenses publiques : colonnes « État », sous-secteurs, fonctions, et colonnes des programmes, pour voir qui dépense plus ou moins) ; à généraliser aux autres tableaux ;
   - **renvois partout (« drill down »)** : le principe apprécié de la Synthèse (un candidat → sa synthèse → « effet sur les ménages » → l'onglet Ménages au bon endroit) et de Population (une case → les ménages de la case) est à étendre aux autres pages ;
   - **Population** : la liste des ménages d'une case est chargée d'éléments ; afficher tous les ménages par défaut, avec en haut deux ou trois filtres (tranche d'âge, statut d'occupation locataire / propriétaire, type de ménage, décile… ; la région n'est pas prioritaire) au lieu d'obliger à choisir une case d'abord.
   - **onglet « Vérifications » dans les coulisses** : exposer sur le site les résultats des vérificateurs (population, dépenses, entreprises) : comparaisons et classes, lignes à examiner en priorité, verdict sans calage et valeurs après calage, pour contrôler de visu nos propres recoupements. Il faut que les vérificateurs écrivent aussi une version publiable (aujourd'hui `donnees-brutes/verifications`, local). Entreprises : agrégats seulement (secteur × catégorie), mention « INPI, comptes annuels du RNE » et date des données, jamais la liste des bilans aberrants (SIREN).
   Remplace P12 ci-dessous et la fusion des onglets proposée en 2.
1. Restes de [l'analyse de l'interface](docs/analyses/2026-12-17-interface.md) : **P4** champs numériques à l'anglaise (« 3.4 ») ; **P12** dix onglets sur une ligne, « Atelier » peu parlant, onglets de référence à séparer ; **P13 / T15** page Méthode d'un seul bloc (≈ 7 900 px sur PC, 16 000 sur téléphone) : sections repliables et sommaire.
2. Proposés par l'audit d'interface du 13/12/2026 : fusionner « Chiffrages Polradar » dans « Annoncé / simulé » et « Hypothèses » dans l'Atelier ou la Méthode ; numéroter les sources ; ARIA complet.
3. Ergonomie (revue externe du 13/12/2026) : cartes de mesures groupées par catégorie, avec une recherche ; graphique d'impact limité aux 15 plus grosses mesures plus « autres » ; découpage du JavaScript (≈ 1 Mo ; seules les données de Dépenses sont chargées à la demande) ; moteur dans un Web Worker si les curseurs restent lents.
4. Afficher sur le site les hypothèses du précalcul (`HYP` dans `population.py`, une quinzaine, plusieurs « à vérifier »), comme celles du moteur.
5. « Mon profil » dans l'onglet Ménages (saisie libre d'un ménage).
6. Export et import du scénario en JSON (prévu au plan initial ; aujourd'hui seulement le lien partagé).
7. Mode sombre.

## 6. Études non branchées sur le moteur

- **Vérifications face aux chiffres publiés** ([ETUDES.md](docs/ETUDES.md), 1.3 ter) : verdict sans calage (poids de sondage). Chômage corrigé (reclassement BIT). À corriger à la source : prime d'activité −44 % de foyers, aides au logement −27 %, AAH +26 %, ASF (foyers) +60 %, loyers (social Q4 −27 %, privé Q1 +27 %), foyers déclarant des salaires −27 % et foyers fiscaux −18 % face à l'IRCOM. Le calage dégrade les déciles, les salaires déclarés et les loyers du privé. **(à arbitrer)** règle proposée : ne caler une marge que si l'écart avant calage est au plus de 25 %.
- **Base d'entreprises** ([ETUDES.md](docs/ETUDES.md), partie 2) : vérification face au macro en place (`verifier-entreprises`) : EBE et résultat net faussés par 4 bilans aberrants (corriger leur filtre puis recaler), EBE mal réparti entre secteurs ; classement de l'immobilier par la DGFiP (+117 % de CA, +169 % d'IS) à comprendre avant de corriger ; C3S de l'industrie (+30 %) non expliquée ; petits groupes éclatés (GLEIF) ; masse salariale à extraire du stock INPI (postes FY/FZ, 250/252 ; 389 Md€ couverts sur 703 Urssaf en 2023, calage par tranche de taille possible) ; rapports pays par pays (Taxplorer) à revoir au premier semestre 2027. Fiable par taille, pas par secteur.
- **Dépenses publiques** ([ETUDES.md](docs/ETUDES.md), partie 3) : ODAC hors opérateurs à identifier (OPCO, AGS, FIPHFP, organismes de R-D et de tutelle de l'économie) ; montant national du FIR ; refonte des postes du moteur sur la nomenclature Insee seulement si la version légère montre ses limites.

## 7. Plus tard, éventuellement

- Service de calcul OpenFisca à la demande (file de travaux, environ 15 s par scénario, même cache), en accès local seulement.
- Petit backend : sauvegarde et partage de scénarios, import de programmes, historique des versions de données.
- Vers un modèle général de l'économie (état explicite, mesures qui renvoient des chocs, résolution itérative, entreprises) : étape 5 de l'analyse du moteur, autre projet. **(à arbitrer)**
