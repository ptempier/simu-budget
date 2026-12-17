Synthèse des trois analyses (projet, outils ouverts, interface)
J'ai vérifié dans le code les affirmations les plus lourdes ; elles sont exactes :

Inflation : elle augmente le PIB nominal, mais les taux d'intérêt restent fixes (projection.ts:164, hypotheses.ts:27).
Retraites : la référence est toujours la loi de 2023. Le module l'écrit lui-même : « suspension non modélisée » (retraites.ts:44).
Montants repris des annonces : ils sont multipliés par ctx.scale sans préciser en euros de quelle année ils sont exprimés (recette-ciblee.ts:30).
Deux lignes RN mal codées : la prime d'activité étudiants est une dépense, codée en recette négative. MaPrimeRénov' est une économie de dépense, codée en recette.
Interface : l'axe des cas types fait 300 px (MenagesPanel.tsx:86), d'où le graphique vide sur mobile. Et une baisse d'IR s'affiche en couleur « positive » dans la carte IR.
Je n'ai pas revérifié moi-même les chiffres de dette 2050 cités par l'audit.

Le verdict
Il ne faut pas refaire le moteur. La boucle de projection est courte et ses identités comptables sont justes et testées. Le moteur est pur et le contrat « une mesure produit des écarts » est sain. Le classement calculé / reconstitué / non calculé, avec ses familles, fait la vraie valeur du projet. Une réécriture coûterait des semaines pour presque rien.

Il faut refaire deux couches :

Les conventions du moteur. Trois sont mal posées et faussent les résultats, sans que ce soit visible :

L'inflation fait fondre la dette « gratuitement ». Sur la référence, la dette 2050 passe de 274 % avec 1 % d'inflation à 165 % avec 3 %.
La référence retraites est fausse depuis septembre 2026. Les retours à 62 ans sont donc chiffrés trop cher.
Les montants annoncés « en 2032 » sont gonflés d'environ 21 %.
La couche ménages. Les ménages sont décrits de quatre façons qui ne se recoupent pas :

les coefficients agrégés ;
la micro-simulation IR : 90,8 Md€ d'IR ;
la population OpenFisca : 65,8 Md€ d'IR ;
les cas types.
On le voit dans l'onglet Ménages : pour LFI, le 10e décile perd 314 € par mois en partie à cause de l'écart que j'y impute.

Fiabilité. Le projet est honnête mais pas encore solide face à un public averti :

Part non calculée. Une grande part de l'effet vient encore de montants repris des annonces : RN 58 %, PS 41 %, Retailleau 39 %.
Tests. La plupart vérifient la cohérence interne, pas la justesse : aucun chiffrage n'est confronté à une évaluation officielle (PLF, PLFSS, LexImpact).
Reproductibilité. Elle n'est pas garantie : pas de dépôt git, et la version d'OpenFisca n'est pas épinglée.
Précalcul. La population de ménages est trop pauvre en structure, et c'est le calage qui la corrige :

avant calage, il manque 12 % des emplois et 31 % des foyers à la prime d'activité ;
les poids sont déformés jusqu'à leur limite ;
il n'y a ni revenus du patrimoine, ni indépendants, ni AAH ;
les loyers ne dépendent pas de la zone.
Conséquence directe : le chiffrage RN « aides au logement plafonnées à 90 % du loyer » (0,02 Md€ calculés contre 1,0 annoncé) n'est pas fiable.

Interface. Le fond est bon, mais il manque un écran de résumé :

les couleurs changent de sens d'une vue à l'autre ;
rien n'indique qu'on a modifié un programme ;
sur mobile, le premier résultat arrive après environ 30 000 px de défilement ;
dans l'onglet Ménages, le RN donne l'impression que tout le monde gagne : les gains sont répartis, mais pas les économies.
Les outils ouverts à adopter
Il n'existe ni PolicyEngine français, ni accès à l'ERFS hors CASD. Ces sources publiques suffisent pour faire nettement mieux :

Structure des ménages : les fichiers détail du recensement (RP 2021) et de l'Enquête emploi, à la place du tirage synthétique actuel.
Calage plus large :
tranches de RFR de la DGFiP ;
données ouvertes de la CNAF ;
comptes par catégorie de ménage de l'Insee ;
loyers de l'enquête logement.
L'outil de calage serait microcalibrate, celui de PolicyEngine.
Validation externe :
redistribution publiée par l'Insee ;
LexImpact ;
EUROMOD ;
barèmes de l'IPP.
Macro :
variantes publiées de Mésange pour les multiplicateurs ;
mécanique de dette de la Commission (DSA, avec une version stochastique).
Lignes non calculées qu'on peut maintenant calculer
L'audit en liste une vingtaine. Les plus nettes :

Convertibles tout de suite :
PS « fin du PFU » : c'est exactement l'option capital: "bareme" de l'IR, déjà utilisée par LFI.
Philippe « impôt jeunes enfants » : la note dit qu'on ne connaît pas l'âge des enfants, mais la population OpenFisca le connaît.
À corriger dans le RN :
deux lignes mal codées : prime d'activité étudiants et MaPrimeRénov' ;
le prêt jeunes ménages se calcule avec les naissances de rang 3 × montant.
À reclasser chez Retailleau : Agirc et RIA sont classées « à calculer », alors qu'aucune règle n'est publiée. Elles relèvent de « non calculable ».
Grâce à un modèle générique « effectif × coût unitaire sourcé » : cantine, université, permis gratuit, frais de scolarité, AAH, taxe à l'embauche, etc.
Le SMIC : son coût budgétaire ignore le précalcul OpenFisca, alors que l'onglet Ménages l'utilise. Deux modèles se contredisent.
Plan d'action proposé
Étape 1 — Corrections rapides et bloquantes (environ 1 à 2 jours) :

Créer un dépôt git pour le projet et épingler la version d'OpenFisca.
Lier les taux d'intérêt à l'inflation (effet de Fisher).
Corriger les lignes RN mal codées, reclasser Agirc et RIA, convertir le PFU du PS.
Prendre dans Eurostat le PIB, la dette et les intérêts de base : les valeurs sont déjà dans historique.json.
Interface, gains rapides :
corriger le mobile (axes de 300 px) ;
unifier les couleurs ;
ajouter un bandeau « programme modifié » avec un bouton de retour à l'original ;
ajouter une note de couverture dans Ménages : « X Md€ d'économies non réparties ».
Étape 2 — Conventions (environ 1 semaine) :

Référence retraites intégrant la suspension, après avoir vérifié si la trajectoire du COR l'inclut déjà.
Ajouter un champ « année des euros » sur chaque montant annoncé, puis déflater.
Multiplicateurs : suivre l'écart de production de chaque année, et distinguer impôts et dépenses.
Brancher le SMIC sur le précalcul.
Mettre en avant 2032 et 2036 plutôt que la dette 2050, avec un éventail d'incertitude.
Étape 3 — Interface (environ 1 semaine) :

Une page d'accueil avec une carte par candidat.
Une vue « Programme » de synthèse en lecture seule.
Un « Atelier » pour les réglages experts, où les cartes de mesures sont repliées par défaut.
Étape 4 — Couche ménages (plusieurs semaines, le gros morceau) :

Une seule population :
ménages tirés du recensement ;
queue haute ajoutée à partir des données DGFiP ;
calage sur de nombreuses marges publiques ;
20 000 ménages et des intervalles de confiance.
Les déciles, les cas types et les coefficients agrégés deviennent des vues de cette population.
On supprime la méthode « moyenne » des cas types, qui fait porter le coût du retour à 62 ans à un ménage au RSA.
Calculer chaque programme comme un paquet complet dans OpenFisca, pour mesurer l'erreur faite en additionnant les mesures une à une.
En parallèle : des tests confrontant nos chiffrages aux évaluations officielles (PLF, PLFSS, LexImpact, chiffrage Cnav de la réforme de 2023), et le modèle générique « effectif × coût » pour vider la liste « à calculer ».

Je recommande de commencer par l'étape 1, car ce sont les erreurs les moins coûteuses à corriger et les plus visibles par un lecteur averti. L'étape 4 peut attendre que les conventions soient propres.

Les rapports complets sont dans cette conversation, et la liste des lignes non calculées est dans /tmp/claude-1000/s/444715628793/scratchpad/audit/lignes.txt. Je peux en faire une page à partager si vous voulez.

Je n'ai rien modifié. Je lance l'étape 1 ?
---

# Décisions et détails (13/12/2026)

## Interface mobile
On la laisse de côté. Seule exception, peu coûteuse : la largeur fixe des axes (300 px dans `MenagesPanel.tsx:86`, 260 px dans `ImpactChart.tsx:31`), qui vide les graphiques sur petit écran. Il suffit de la réduire quand l'écran est étroit (environ 10 lignes).

## « Année des euros » sur les montants annoncés
- **Problème.** `recette-ciblee` et `depense-ciblee` multiplient le montant par `ctx.scale`, comme s'il était exprimé en euros 2025. Un montant annoncé « 10 Md€ en 2032 » devient donc environ 12,1 Md€ en 2032.
- **Lignes concernées.** Sur 146 lignes de montants repris, 31 citent une année ou « à terme » dans leur texte : RN 14, Retailleau 13, LFI 3, Attal 1. Il faut relire chacune dans sa source pour savoir en euros de quelle année elle est exprimée. Le contre-budget RN est probablement en euros 2027, ce qui ne fait qu'environ 4 % d'écart.
- **Mise en œuvre.**
  - Ajouter un champ facultatif `anneeEuros` dans le schéma de chaque instance. Sans ce champ, le comportement actuel ne change pas.
  - Dans le moteur, multiplier le montant par `scale(année) / scale(anneeEuros)`.
  - Calculer la trajectoire de référence du PIB nominal avant la boucle, puisqu'elle ne dépend pas des mesures.
  - Ajouter un test.
- **Effort.** Environ une demi-journée de code, plus le temps de relire les sources des 31 lignes.

## Population de ménages (précalcul)
**Constat.** Il manque surtout de la structure, pas des ménages. Les écarts avant calage (emplois −12 %, prime d'activité −31 %, ASF +56 %, PAJE +55 %) sont des biais du générateur (`population.py`) : âges uniformes, taux d'emploi trop bas, salaires du privé appliqués à tous. Doubler l'échantillon ne corrige pas un biais, cela ne réduit que le bruit.

**Plan, par ordre d'intérêt :**
1. **Tirer les ménages dans les fichiers détail du recensement** (RP 2021, https://www.insee.fr/fr/information/8183122, à vérifier). On y trouve :
   - la composition réelle des ménages, l'âge et le sexe ;
   - l'activité, le temps partiel, salarié ou indépendant ;
   - le statut d'occupation (propriétaire, locataire HLM ou privé) et la commune, donc la zone APL.

   Cela corrige directement l'emploi, les familles, les indépendants et les loyers.
2. **Imputer les revenus** à partir des distributions publiées :
   - salaires par âge, sexe, quotité et catégorie (Insee) ;
   - pensions (DREES) ;
   - ~~loyers par zone et par parc~~ (fait le 15/12/2026) ;
   - revenus du patrimoine (tables DGFiP par tranche de RFR) ;
   - AAH (effectifs DREES).
3. **Caler sur plus de marges** : IR et foyers par tranche de RFR (IRCOM, déjà dans le dépôt), données ouvertes CNAF.
4. **Passer à 20 000 ménages** en suréchantillonnant les bas revenus et les familles.
   - Le précalcul actuel (10 000 ménages) prend environ 4,5 min et 1,73 Go en pic.
   - À 20 000, on peut s'attendre à environ 9 à 10 min et 3,5 Go : il faut relever `mem_limit` à 8 Go, ce qui reste dans les 16 Go disponibles.
   - Ne pas dépasser 20 000 ménages.

## Intervalles de confiance
- **À quoi ils servent.** Ils ne servent dans aucun calcul. Ils disent si un résultat du précalcul est solide ou si c'est du bruit d'échantillon. Exemple : le plafond à 70 % du SMIC limité aux minima et aux aides au logement repose sur environ 60 ménages de l'échantillon.
- **Coût.** Faible : un bootstrap sur les poids, en Python, à partir des résultats par ménage déjà calculés, sans relancer OpenFisca.
- **Usage.**
  - Une fois, pour choisir la taille d'échantillon.
  - Ensuite, en permanence, comme un indicateur « résultat fragile » dans la méthode, quand l'intervalle dépasse environ 30 % du montant.
  - Ne pas les afficher partout.

---

# Étape 1 : fait le 13/12/2026

- **Git.** `simu-budget` a son propre dépôt (commit initial `a72f5c2`). Les modifications de l'étape 1 ne sont pas encore commitées.
- **OpenFisca épinglé** dans `outils.Dockerfile` : openfisca-france 177.1.7, openfisca-core 46.1.1, numpy 2.3.5 (les versions déjà installées : le précalcul ne change pas).
- **Effet de Fisher.**
  - Les taux saisis supposent 2 % d'inflation (`INFLATION_TAUX`, `hypotheses.ts`). Tout écart d'inflation s'ajoute au taux des nouvelles émissions, puis passe au taux apparent au rythme du refinancement.
  - Dette 2050 de la référence : 224 / 210 / 198 % pour 1 / 2 / 3 % d'inflation, contre 274 / 210 / 165 % avant.
  - Testé dans `trajectoire.test.ts`.
- **Lignes de programme.**
  - RN : la prime d'activité étudiants passe en dépense sociale +0,6. MaPrimeRénov' / « 100 % Rénov' » passe en économie de dépense −5,1 sur « autres ».
  - PS : `ps27-pfu` est calculé avec `ir-bareme` et `capital = bareme` : +10,9 Md€ en 2031, comme LFI.
  - Retailleau : Agirc et travail-reste (RIA) reclassées en « non calculable ».
- **Base 2025 Eurostat.**
  - PIB 2 991,1, dette 3 460,1 (3 306,1 fin 2024), intérêts 65,7, recettes 1 562,5, dépenses 1 714,1.
  - Ventilation sourcée (gov_10a_main) : cotisations effectives 446,3 (D611 + D613), autres impôts 349,0, recettes non fiscales 234,2.
  - Les goldens bougent d'environ 0,1 point de dette.
- **Interface.**
  - Bandeau « programme modifié » avec un bouton de retour (`ecartsAuProgramme`, testé).
  - Couleurs :
    - bleu et rouge = solde public uniquement ;
    - ménages : bleu-vert = gain, orange = perte (carte IR, onglet Ménages) ;
    - recettes et dépenses ne sont plus colorées (KPI, tableau) ;
    - méthode des déciles en gris.
  - Note « Ce que cette page ne montre pas » dans Ménages : la part de l'effet sur le solde qui ne passe pas par les ménages.
  - Axes des libellés réduits sur écran étroit (`useEtroit`).
- **Non fait :** le validateur de palette n'était pas disponible ; la paire bleu-vert / orange suit la règle bleu / orange (sûre pour les daltoniens), sans mesure.

# Étape 2 : fait le 13/12/2026

- **Retraites.**
  - Référence `LOI_SUSPENSION` (LFSS 2026), d'après le tableau 1.4 du COR de juin 2026 (lu). La trajectoire du COR intègre déjà la suspension : le module et la référence sont maintenant cohérents.
  - Corrigé au passage : la durée de la loi 2023 était décalée d'un trimestre pour les générations 1962 à 1964.
  - Une cible égale au palier (64 ans, 172 trimestres) redonne exactement la loi en vigueur.
  - Effet : les retours à 62 ans coûtent un peu moins cher.
  - Non modélisé : l'assouplissement des carrières longues (tableau 1.5 du COR), sauf via l'âge légal.
- **Année des euros.**
  - Paramètre `anneeEuros` (montants repris) et `annonce.anneeEuros`, avec `echelleNominale` ; affichage « (x Md€ en € de 2032) » dans « Annoncé / simulé ».
  - Balisage : RN 2027 (79 lignes du contre-budget), RN 2031 (10 lignes de trajectoire), RN 2032 (retraites), Retailleau 2032 (12 lignes + 10 annonces dont la note dit « 2032 »).
  - Effet en 2035 : déficit RN +0,12 point, Retailleau +0,26 point.
  - À vérifier :
    - les autres lignes Retailleau des fiches presse sont sans doute aussi en niveau 2032, mais leur note ne le dit pas ;
    - les lignes RN « trajectoire 2031 » sont des écarts 2031 − 2027, entièrement convertis en euros 2031 (approximation) ;
    - les programmes 2022 ne sont pas convertis (euros antérieurs à 2025 : il faudrait l'historique nominal).
- **Multiplicateurs.**
  - La ligne OFCE suit l'écart de production de l'année de l'impulsion (référence + sous-activité réglable, 0 par défaut).
  - Effet en 2045 : dette Retailleau −2,7 points.
  - Non fait : multiplicateurs distincts pour les impôts et les dépenses (pas de source chiffrée trouvée).
- **SMIC : non branché sur le précalcul, volontairement.**
  - Le précalcul calcule maintenant les cotisations et les allègements par salarié (contrôle, non exporté).
  - Mais la population donne 58,7 Md€ de réduction générale en base : tous les salariés y sont dans le privé, et il y en a trop entre 1 et 1,3 SMIC. D'où +12,6 Md€ d'allègements pour +5 %, contre ≈ 0,6 à 0,7 Md€ par point publiés.
  - Le budget garde donc 0,23 Md€ par point (Montaigne), proche du groupe d'experts SMIC 2017 (0,24 dont 0,26 de salaires publics, via la Fondation Jean-Jaurès, rapport original à relire).
  - À refaire après l'étape 4 (population).
  - Gardé : le SMIC de la législation est relevé dans les scénarios (seuils de la prime d'activité : −0,99 Md€ de prime d'activité à +10 %, contre −0,54 avant) ; heures des temps partiels transmises à OpenFisca.
- **Comparer.** Colonnes 2032 (fin du quinquennat), 2036, puis tous les 5 ans ; note sur la fragilité des années lointaines.
- **Non fait :** éventail stochastique (tirages sur la croissance et les taux).

# Étape 3 : fait le 13/12/2026

- **Onglet « Synthèse » (ouvert par défaut).**
  - Une carte par programme 2027 : déficit 2032, écart de dette 2036 avec la référence, barre « d'où viennent les chiffres », part calculée.
  - Pour le programme choisi :
    - trajectoire 2032 et 2036 ;
    - barre de fiabilité avec légende ;
    - les 10 mesures qui pèsent le plus (le reste agrégé) ;
    - liens vers l'Atelier, Ménages, Annoncé / simulé et Comparer ;
    - encadré « À garder en tête ».
- **« Simulation » devient « Atelier »** (même identifiant `simulation` dans l'URL). Les cartes de mesures sont repliées : effet, chiffre annoncé et résumé des 3 premiers réglages. « Régler » ouvre les curseurs ; « Déplier toutes les mesures » les ouvre tous. Page RN : 15 500 px au lieu d'environ 24 700.
- `src/ui/natures.ts` : natures de chiffre et couleurs partagées (Comparer, Synthèse).
- **Non fait (proposé par l'audit d'interface) :**
  - fusionner « Chiffrages Polradar » dans « Annoncé / simulé » et « Hypothèses » dans l'Atelier ou la Méthode ;
  - numéroter les sources ;
  - ARIA complet.

# Étape 4 (population) : 1re partie faite le 13/12/2026

- **Fait.**
  - Ménages tirés du recensement 2021 : 20 000 ménages, 43 093 personnes, 21 862 foyers fiscaux (un foyer par adulte hors noyau).
  - Public et privé séparés : 5,5 M d'agents civils calés, déclarés contractuels à OpenFisca. Les cadres du privé sont déclarés comme tels.
  - Salaires par catégorie sociale (moyennes Insee, dispersion ajustée sur les déciles), revenus des indépendants, apprentis.
  - Défaut du précalcul porté à 20 000 ménages : 10 min, pic de 3,2 Go (`mem_limit` 7g).
- **Réalisme avant calage.**
  - Écart moyen aux marges : 11,6 % au lieu de 13,4 % ; plus aucun ménage aux bornes (1,5 % avant).
  - Emploi −1,8 % (−12 % avant).
  - Allègements généraux en base : 30,6 Md€ (58,7 avant).
  - IR OpenFisca : 83,1 Md€ (65,9 avant). Le barème du moteur appliqué aux foyers reste à moins de 8 % d'OpenFisca, avec les bénéfices des indépendants exportés.
- **Effets sur les programmes.**
  - Plafond Retailleau à 70 % (avec prestations familiales) : 2,82 Md€ au lieu de 3,28.
  - Aides au logement RN plafonnées à 90 % du loyer : 0,03 Md€ au lieu de 0,02.
  - Goldens : au plus +0,04 point de déficit et +0,5 point de dette en 2050 (Retailleau).
- **Test assoupli.** Le premier décile paie un peu d'IR (foyers d'indépendants et d'adultes hébergés). Seuil : moins de 2 % de l'effet du dernier décile, au lieu de 0.
- **Reste à faire.**
  - Écarts encore marqués avant calage :
    - chômeurs +55 % : le chômage déclaré au recensement est plus large que le chômage BIT ;
    - ASF +60 % : part des parents isolés qui perçoivent une pension alimentaire, une hypothèse ;
    - foyers à la prime d'activité −34 %.
  - Déciles de niveau de vie 10 à 15 % sous l'Insee : il manque les revenus du patrimoine.
  - ~~Loyers par zone et par parc~~ fait le 15/12/2026 (`scripts/loyers.py`, service `loyers`) : surface, pièces et type du
    logement recensé × loyer au m² du département (RPLS 2025 ; carte des loyers 2025 pour la géographie du privé, niveau calé sur
    le compte du logement 2024 : 95,1 Md€ de loyers réels, 7,88 M de logements libres). Loyer moyen 718 €/mois (privé),
    434 € (social). Lien faible au revenu (corrélation 0,3, dispersion 0,3 : hypothèses ; la DREES, fiche 13 des minima
    sociaux, montre que les ménages modestes ne paient pas des loyers beaucoup plus bas). Contrôle exporté : loyers / revenus
    par parc et quartile contre l'Insee (Insee Première n° 2128) : privé 58 / 30 / 23 / 14,5 % contre 40 / 23,6 / 19,4 / 13,6,
    social 34 / 17,6 / 13,6 / 8,9 contre 27,4 / 16,9 / 13,5 / 11,2. L'excès vient des revenus imputés (niveaux de vie 10 à
    17 % sous l'Insee), pas des loyers. Aides au logement avant calage 11,4 Md€ (13,0 avant ; cible 15,6). Plafond des aides à
    90 % du loyer (RN) : 0,21 Md€ au lieu de 0,03. Locataires du privé dont le loyer dépasse le revenu disponible : 0,75 M.
  - **Fait : revenus des indépendants par profession et secteur** (Insee Première n° 2012, revenus 2022,
    `scripts/non_salaries.py`). Le recensement donne la profession (PROF) et le secteur (NAF08) de chaque actif occupé.
    Par ligne Insee : part de micro-entrepreneurs, moyennes classiques / micro, part de revenus nuls, quantiles D1–D9 ;
    effet de l'ancienneté (tirée selon l'âge), écart femmes / hommes ; agriculture (réel / micro-BA) à part. Moyenne
    imputée 2 574 €/mois (Insee 2 420 hors agriculture), revenus nuls 8,3 % (5,9 %). Masse des bénéfices imposables
    120 Md€ (97 avant), cohérente avec l'agrégat Insee (environ 119 Md€ revalorisés). Effet : IR OpenFisca 98,4 Md€
    (88,2 avant), au-dessus de la cible DGFiP (91,3) ; 82 000 foyers déclarent plus de 200 000 € de bénéfices (13 000
    avant). À examiner : la queue haute (le haut de la loi est extrapolé au-delà du D9 pour retrouver la moyenne) et la
    part des revenus de libéraux perçue en dividendes (imposés au PFU, pas au barème) : à vérifier.
  - **Salaires par profession et secteur** (même logique que les indépendants) : base tous salariés 2023 de l'Insee,
    fichiers détail (https://www.insee.fr/fr/statistiques/8730395 : PCS sur 4 positions, A38, public/privé, âge, sexe,
    EQTP, salaire brut en 24 tranches plafonnées à 50 000 € et plus). Le fichier parquet « Salariés » téléchargé n'a pas
    pu être lu (pas un parquet) : essayer le zip csv. Problème : la tranche ouverte au-delà de 50 000 € pour les cadres.
  - **Précalcul sur plusieurs cœurs** : un seul cœur pour 12 disponibles ; les 8 lots de 2 500 ménages sont indépendants (pool de
    3-4 processus, mesurer la mémoire : un TaxBenefitSystem par processus).
  - Imputer :
    - les revenus du patrimoine ;
    - l'AAH.
  - Caler sur l'IRCOM (foyers et IR par tranche de RFR).
  - Distinguer les titulaires du public (cotisations retraite propres) ; compter les militaires.
  - RFR de n−2 : écart résiduel jusqu'à environ 3 000 € après itérations sur certains lots (indépendants ?), à examiner.
  - Coût du SMIC : bilan public exporté en diagnostic (`smic.budget`), non branché. −12,1 Md€ pour +10 %, dont −15,1 Md€ d'allègements : sans diffusion, les seuils en SMIC (1,6 ; 2,5 ; 3,5) se déplacent et font entrer des millions de salariés dans les allègements. Il faut modéliser la diffusion (hausse dégressive des salaires jusqu'à environ 1,4 à 1,6 SMIC, source à trouver : DARES ou groupe d'experts SMIC) avant de brancher.
  - Réduction générale en base : 30,6 Md€ dans le modèle ; 26,7 Md€ en 2024 sur le champ des régimes de base (PLACSS 2024, annexe 2, tableau 11). Part retraite complémentaire et chômage : non trouvée.
  - Intervalles de confiance par bootstrap (diagnostic).
  - Philippe « impôt jeunes enfants » : la population connaît maintenant l'âge réel des enfants.
- **Pensions (fait ensuite).** Imputation par sexe : moyennes DREES fin 2023 (pension totale : 1 580 € femmes, 2 118 € hommes, fiche 05, tableau 1), dispersion ajustée sur la distribution publiée (fin 2020). Revalorisation 2023-2025 de 6 % : à vérifier.
  - Effet : IR OpenFisca 88,1 Md€ (83,1 avant) ; pensions par taux de CSG : exonéré 42,4, réduit 38,7, médian 106,8, plein 183,1 Md€ ; goldens Retailleau : ≤ 0,03 point.
- **Intervalles de confiance (fait).** Bootstrap, 200 tirages, poids calés conservés ; affichés dans Méthode. Plafond 70 % avec famille 2,81 Md€ [2,20 ; 3,60] ; minima et logement 0,14 [0,08 ; 0,21] ; IR 88,1 [85,8 ; 90,8].

# Étude : sources d'imprécision, données manquantes, normalisation (13/12/2026)

Mesures faites sur le dépôt (commit 9de602c), jeu d'hypothèses central. « Effet » = effet direct des mesures en fin de quinquennat, en valeur absolue.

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
- Niveaux de vie 10 à 15 % sous l'Insee à tous les déciles : revenus du patrimoine absents.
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
- **Lieu de vie** : seul le département sert, et seulement pour la zone APL (zone tirée au sort hors petite couronne). Le loyer ne dépend pas du lieu. Un loyer par département et par parc ne toucherait que la mesure RN « aides ≤ 90 % du loyer » (au plus environ 1 Md€) : remis à plus tard.
- **Ordre proposé** : sur-échantillonnage, puis lot de biais (ASF et pension alimentaire, AAH, chômage BIT et indemnisé, mois travaillés), puis patrimoine avec calage IRCOM et queue haute, puis fonctionnaires titulaires.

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
- **Population** : revenus du patrimoine, AAH, loyers par zone et par parc, fonctionnaires titulaires (contre contractuels), militaires, DOM (traités comme la métropole), revalorisation des pensions 2023-2025, salaires publics par versant.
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
5. **Entreprises** : une base de sociétés existe désormais en étude (section 6, bilans INPI calés sur la DGFiP) ; à défaut, un compte agrégé unique (masse salariale par tranche, valeur ajoutée, excédent, base et produit de l'IS, impôts de production, aides). Les mesures le modifient et les interactions sont calculées une fois : déductibilité des impôts de production et des cotisations de la base de l'IS.
6. **Chômage** : une seule dépense d'indemnisation, partagée par la mesure et par la rétroaction d'Okun.

Coût : important, mais par objet et dans l'ordre ci-dessus. Les salariés et les agents publics sont les plus simples et règlent aussi le SMIC ; les entreprises demandent d'abord de choisir les sources du compte agrégé.

## 6. Base d'entreprises (étude du 14/12/2026, non branchée sur le moteur)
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

**Reste à faire** :
1. ~~IS réel~~ fait le 15/12/2026 (comptes saisis INPI). La ligne comptable est nette des crédits d'impôt (CIR) : on la compare à l'IS net DGFiP. Fiable par taille (total −2 %, dernier dixième −3 %), pas par secteur. Essais du 15/12/2026 : plafonner l'impôt exceptionnel des petites sociétés au-delà du poids 1 (99e centile par secteur × dixième) ne ramène l'immobilier que de +169 à +119 % et abîme les dixièmes 3 à 5 (−25 à −48 %) : abandonné. Reclasser l'impôt des filiales GLEIF dans le secteur de leur mère française (hypothèse de l'intégration fiscale) : industrie −1 %, mais services aux entreprises +34 % et immobilier encore +107 % (l'excès vient de petites sociétés immobilières hors GLEIF) : non concluant. L'immobilier a aussi un CA deux fois trop élevé à nombre de sociétés calé : c'est la pondération du secteur qui est en cause.
   Piste complémentaire : rapports pays par pays publics des groupes de plus de 750 M€ (directive UE 2021/2101), rassemblés par Taxplorer (EU Tax Observatory, https://www.taxplorer.eu/data/, CC BY-NC-ND). Au 24/11/2026, seulement 17 groupes à siège français pour l'exercice 2025 ; leurs premiers rapports sont dus au 31/12/2026. À revoir au premier semestre 2027.
2. Immobilier (+117 %) : beaucoup de CA légitimement codé 68.20B (foncières de groupe, franchiseurs qui vivent des loyers de leurs franchisés comme McDonald's France), plus des sociétés HLM en partie exonérées d'IS et quelques codes douteux (START PEOPLE, intérim). Trouver comment la DGFiP classe ces sociétés avant de corriger quoi que ce soit.
3. C3S de l'industrie (+30 %) : non expliqué ; la déduction des taxes sur les produits pétroliers (L651-5 CSS) ne pèse qu'environ 0,05 Md€.
4. Groupes : GLEIF ne rattache que 11 227 sociétés françaises à une mère ; les petits groupes restent éclatés.
5. Masse salariale : absente de l'extrait INPI (comptes complets), d'où pas de calage sur l'Urssaf. Les exonérations Urssaf par tranche de taille (77,4 Md€ d'allègements généraux en 2024) servent dès maintenant à répartir les allègements par taille.
6. Moteur : rendement d'un point d'IS à 2,57 Md€ (bénéfice taxé à 25 % : 256,8 Md€ en 2025, DGFiP) au lieu de 2,8 (proposé, non appliqué).

## 7. Dépenses publiques par fonction (étude du 15/12/2026, non branchée sur le moteur)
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

**Suite possible** : 2025 dès publication par Eurostat (absente au 21/10/2026) ; séparer l'État de ses opérateurs (Insee, comptes des administrations par sous-secteur, à trouver) ; feuilles détaillées pour les grosses entités (missions de la loi de finances, jaune « Opérateurs », sous-objectifs de l'ONDAM, Unédic) avec un poste d'écart budget / comptabilité nationale ; enfin remplacer le poste « autres » (849 Md€) par l'arbre et rattacher les assiettes des mesures (emploi public, opérateurs, collectivités) à ses nœuds.

**Sources repérées le 15/12/2026 pour le détail** (fichiers ouverts, vérifiés sauf mention) :
- Insee, comptes nationaux 2025, « Dépenses des administrations publiques ventilées par fonction » (https://www.insee.fr/fr/statistiques/8988847, tableaux T_3301 à T_3307, créés le 30/11/2026) : **2025**, 2009-2025, par fonction et sous-fonction et par opération, avec **l'État (3.303) et les opérateurs (ODAC, 3.304) séparés**. Remplace Eurostat comme base de l'arbre (2025 au lieu de 2024).
- data.economie.gouv.fr, PLF 2027, opérateurs (publiés en nov. 2026) : budgets initiaux 2026 opérateur par opérateur avec SIREN (compte de résultat : personnel, fonctionnement, intervention ; dépenses par destination), emplois des opérateurs, subventions par opérateur et par programme et action, liste OP-ODAC (423 organismes, appartenance à la liste Insee des ODAC).
- data.economie.gouv.fr, « PLF 2025 - Dépenses 2025 du BG et des BA selon nomenclatures destination et nature » (2 415 lignes : mission, programme, action, titre). Pas d'équivalent ouvert repéré pour 2026-2027 ni pour l'exécution 2025 : la Situation mensuelle de l'État de décembre 2025 (définitive, PDF DGFiP) donne l'exécution par mission ; les PAP et l'état B du PLF 2027 sont en PDF.
- data.ofgl.fr (OFGL) : comptes consolidés des départements 2012-2025, des groupements à fiscalité propre 2018-2025, des syndicats 2018-2025 (collectivité par collectivité). Communes et régions : à confirmer.
- ONDAM 2025 par sous-objectif : annexe 3 du PLACSS 2025 et rapport de la CCSS (PDF) ; 265,9 Md€ votés, sous-exécution de 0,5 Md€ (Sénat).
- Emploi public par ministère : chiffres clés 2026 de la DGAFP (effectifs 2024 par employeur, PDF) ; fichiers par ministère non trouvés.
