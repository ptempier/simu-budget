# Reprise : modules par levier et ventilation des enveloppes

## Avancement au 13/12/2026 (295 tests verts, déployé)
- **Fait, chantier B :**
  - Périmètre « publié / calculées + reconstituées / calculé » et enveloppes dans « Comparer » (`src/engine/perimetre.ts`, champ `enveloppe` des mesures).
  - Écart à la référence.
  - Part non calculée et solde primaire stabilisant dans « Simulation ».
- **Fait, chantier A, modules 1 à 3 :**
  - `allegements-generaux`, calé sur Bozio-Wasmer, avec le nouvel instrument « structurel » (pas de multiplicateur, car l'effet sur l'emploi est calculé par la mesure).
  - `assurance-chomage`, calé sur la note n° 90 du CAE.
  - Paramètre `versant` dans `fonction-publique` (DGAFP 2026).
- **Fait, ventilations :**
  - Retailleau : chômage (03.04, dont les règles de juin 2024 calculées à 4,2 pour 4,5 annoncés), aides plafonnées à 70 % du SMIC (03.05), 56 Md€ de fonctionnement en 6 postes (Acteurs publics ; l'IA, mesure 102, est désactivée pour éviter un double compte), 32 Md€ de périmètre en 3 postes.
  - Philippe : 12 mois de chômage et 250 000 postes.
  - Attal : chômage 5 Md€.
  - LFI : abrogation des réformes chômage, calculée.
  - RN : l'enveloppe de 140 est remplacée par 10 lignes d'écart entre 2027 et 2031 par catégorie (Institut de l'Entreprise), désactivées par défaut.
- **Fait, modules 4 à 7 :**
  - `arrets-maladie` : IJ DREES, carence des agents publics.
  - `aides-entreprises` : catégories du Sénat.
  - `collectivites` : OFGL, modération et DGF avec compensation.
  - `src/engine/vraisemblance.ts` : économies rapportées à l'assiette, tableau dans « Annoncé / simulé ».
  - Lignes reliées aux modules : Philippe (carence, aides à 50 reconstituées), Retailleau (collectivités reconstituées), RN (DGF).
- **Fait, chantier D :**
  - `retraites`, avec le moteur générationnel dans `measures/_retraites.ts`, calé sur la DREES et sur les 17,7 Md€ de la réforme de 2023.
  - Toutes les mesures d'âge des programmes passent par ce module, et Retailleau (63/65 ans) est calculé.
  - L'ancien `retraite-age` a été supprimé le 13/12/2026.
- **Fait, chantier C, premier levier (plafond des aides, Retailleau 03.05) :**
  - `precalc/` (Python) : `population.py` (ménages synthétiques, graine fixe, version = empreinte du code et des hypothèses), `openfisca_run.py` (lots de 2 500 ménages, cache SQLite dans le volume `precalc-cache`), `calage.py` (logit borné 0,2 à 6), `leviers.py`, `export.py`, `main.py`.
  - Lancement : `docker compose --profile tools run --rm precalc 10000` (plafonné à 20 000, `mem_limit: 4g`). Environ 30 s à froid, 0 s depuis le cache.
  - Marges : types de ménages et ménages avec mineurs (Insee RP 2023) ; effectifs et dépenses 2023 de RSA, PPA, aides au logement (DREES MS2025, vue d'ensemble), AF, CF, ARS, ASF, PAJE de base (DREES MS2025, fiche 33). Toutes retrouvées après calage.
  - Population réaliste (même jour) : salaires tirés des déciles Insee 2023 (net EQTP, Insee Première n° 2020) avec temps partiel et emploi discontinu ; jeunes de 18 à 24 ans pouvant travailler ; parts de logement Insee-SDES modulées par revenu et âge. 27 marges : types, mineurs, emploi 29,0 M et chômage 2,33 M (Insee 2024), retraités 16,3 M (DREES fiche 01), statut d'occupation (Insee-SDES 2023), prestations (DREES).
  - Non-recours fixé aux taux DREES (RSA 35 %, ER 1370 ; PPA 50 %, ER 1379). Éligibles dans le modèle : RSA 2,77 M, PPA 6,06 M (DREES métropole 2021 : 6,6 M).
  - Réalisme exporté et testé : écart moyen avant calage 14,5 %, 1,6 % des ménages aux bornes. Calage par Newton amorti, colonnes normalisées.
  - Défauts restants : ASF trop fréquente avant calage (1,4 M contre 0,9 M), PPA et aides au logement sous-estimées avant calage (2,9 M et 4,6 M contre 4,7 M et 5,9 M), PAJE surestimée ; pensions en loi log-normale (pas de déciles publiés trouvés) ; pas d'indépendants ni de ménages complexes.
  - Export : `public/precalc/index.json` + `plafond-aides.<empreinte>.json`. Le navigateur ne charge que les leviers requis par une mesure connue, avant le premier rendu ; les tests les lisent via `tests/setup-precalc.ts`.
  - Mesure `plafond-aides` (taux, périmètre). Retailleau 70 % : ≈ 3,2 Md€ calculés (périmètre avec prestations familiales), 0,2 sans elles, contre 10 annoncés (qui comprennent fraude et compte social unique).
- **Reste :**
  - Chantier C, suite : autres leviers (RSA, PPA, AL, PF, IR/CSG via des réformes OpenFisca), courbes par programme pour l'erreur d'additivité.
  - Modéliser la suspension de la réforme de 2023 (fin 2025) dans la législation de référence `LOI_2023`.
  - ~~Signe de `rn27-retraite-parametres`~~ : réglé, Polradar classe les 8,5 Md€ en économies. Depuis le 13/12/2026, le module retraites calcule la décote (11 % des départs, DREES fiche 17) et un plancher de trimestres. RN : plancher de 160 trimestres intégré à `rn27-retraite-62` (0,3 Md€ calculés en 2032 contre 5,8 annoncés) ; décote non calculée à 2,7 (taux non publié ; le module plafonne à ≈ 1,3 même avec une décote doublée) ; `rn27-carrieres-longues` désactivée (double compte, ≈ 6,7 Md€ déjà dans le retour à 62 ans).
  - Retailleau : arrêts maladie (4) et absentéisme (3) restent non calculés, mais sont signalés à 33 % et 20 % de leur assiette.
  - Données trouvées et non intégrées :
    - Philippe : retraites ≈ 30 Md€ en année pleine (AFP via lagazettefrance.fr, 29/09/2026) ; deal 50/50 aides contre impôts de production (Public Sénat).
    - Attal : frein d'urgence de 20 Md€ en 2027, composition non publiée ; 100 000 postes = 7 Md€ selon la presse, attribution incertaine.
    - Retailleau : retraite à 63 ans et taux plein à 65 ans = « près de 9 Md€ » (mesure 14.01, à calculer avec `retraites`) ; compte capital retraite coûtant 6 Md€ (mesure 14.06).
    - RN : rachats d'actions, assiette CAC 40 de 34,8 Md€ en 2025 (Vernimmen) ; prestations aux étrangers 6 à 7 Md€ (IFRAP) contre 18,1 annoncés en 2031.

État au 12/12/2026 :
- 235 tests verts, image redéployée sur le port 8095, rien n'est commité.
- Tout se fait via Docker : `docker compose run --rm test ...`. Pas de Node sur l'hôte.

## Constat qui motive le chantier
- Le classement des programmes reflète surtout leurs annonces. Retailleau est non calculé à 97 %, le RN à 61 %, le PS à 62 % et Philippe à 45 %. Sans les lignes non calculées, la dette 2050 de Retailleau passe de 137 % à 212 %, soit le niveau de la référence (216 %).
- Les montants non calculés se concentrent sur une dizaine de leviers communs à plusieurs candidats.
- Chaque mesure est aujourd'hui un modèle isolé. Il faut un module par levier : législation, assiette sourcée, comportements réglables, garde-fou d'assiette. Un programme devient alors une liste de changements de paramètres.

## Chantier A : modules par levier
Même structure que `impot-patrimoine` et `impots-production`, avec les constantes sourcées dans `src/engine/measures/_assiettes.ts`. Les lignes de programme passent alors de `recette-ciblee`/`depense-ciblee` à un module, avec `parametres: "publies"` ou `"reconstitues"`.

1. **Cotisations et allègements généraux.**
   - Barème des allègements appliqué à la distribution des salaires (Insee, déciles de salaire).
   - Couvre : baisse des charges (Retailleau 15), heures supplémentaires (Retailleau 10, Philippe), SMIC (LFI, PS).
   - Instrument « offre » pour les cotisations employeurs.
2. **Assurance chômage.**
   - Assiette : indemnisation Unédic environ 45 Md€ (coutPointChomage = 45,3 / 7,7 points). Paramètres : durée maximale, taux de remplacement, dégressivité.
   - Utiliser les chiffrages publiés par l'Unédic pour les réformes de 2019, 2021 et 2023.
   - Couvre : Philippe 12 mois, Retailleau « chômage et solidarité » 30, LFI abrogation 3, RN pointage.
3. **Emploi public par versant** (État, territoriale, hospitalière).
   - Effectifs et coûts DGAFP. Neutraliser le CAS Pensions (déjà fait dans `fonction-publique` : 48 k€).
   - Couvre les postes, le point d'indice (retour 37 %), le temps de travail (35 h dans la territoriale, RN) et les agences.
4. **Arrêts maladie.**
   - Indemnités journalières environ 17 Md€ (chiffre cité par Philippe, à sourcer : Cnam ou LFSS).
   - Couvre : Retailleau 4, Philippe (3 jours de carence), Attal.
5. **Aides aux entreprises.**
   - Catégories du rapport du Sénat 2025 (environ 211 Md€, à vérifier).
   - Couvre : Philippe −50, récupération des aides en cas de délocalisation (RN).
6. **Collectivités.**
   - Dépenses de fonctionnement, DGF.
   - Couvre : Retailleau 10, plusieurs lignes du RN (FCTVA, DGF, EPCI).
7. **Plausibilité automatique.**
   - Drapeau dans l'onglet « Annoncé / simulé » quand une économie dépasse une part réaliste de son assiette.
   - Applicable aussi aux enveloppes.

## Chantier B : affichage équitable (petit)
- Part non calculée affichée à côté de chaque résultat.
- Interrupteur « mesures calculées seulement ».
- Interrupteur « avec les enveloppes du candidat ».
- Vue « écart à la référence ».
- Indicateur « boule de neige » : solde primaire stabilisant comparé au solde du programme. Le taux de 3,4 % dépasse la croissance nominale de 2,75 %.

## Chantier C : décision d'architecture (13/12/2026)
- **Mesures d'OpenFisca** (IR, CSG, RSA, prime d'activité, APL, AF) : 6 s par scénario à 1 000 ménages, 12 s à 10 000 (RSA ≈ 60 % du temps), plus de 12,5 Go de mémoire à 100 000 (arrêté). Pas de calcul en direct.
- **Retenu : précalcul hors ligne** dans un conteneur lancé à la demande.
  - Population synthétique de 10 000 à 20 000 ménages pondérés.
  - Une courbe de 10 à 15 points par levier, plus le paquet social exact de chaque programme pour mesurer l'erreur d'additivité.
  - 6 calculs en parallèle.
- **Cache SQLite dans un volume :** clé = empreinte des paramètres, de la version de la population et de celle d'OpenFisca.
- **Export découpé :** `index.json` (versions, fichiers), puis un JSON par levier ou programme, nommé avec une empreinte du contenu (cache navigateur indéfini). Chargement à la demande quand une mesure qui l'utilise est active ; le moteur interpole.
- **Plus tard, éventuellement :** un service de calcul à la demande (file de travaux, environ 15 s, même cache), en accès local seulement.
- **Premier levier :** plafond des aides à 70 % du SMIC (Retailleau, mesure 03.05).

## Chantier C : population synthétique des ménages (gros)
- Individus regroupés en ménages, calés simultanément sur plusieurs marges (calage sur marges à la manière de CALMAR) : DGFiP, IRCOM, CNAF, Drees, fichiers détail du recensement de l'Insee (ouverts).
- Législation calculée par OpenFisca dans un conteneur (petit serveur de calcul), et non recodée en TypeScript.
- Couvre : CSG, prestations (RSA, prime d'activité, allocations familiales, APL, AAH), TVA par décile, effets par décile.
- Le site est aujourd'hui statique sous nginx : il faut décider de l'architecture avant de coder.

## Chantier D : retraites par génération
- Âge, durée, décote, carrières longues, indexation, calés sur le COR.
- Rend calculables le plancher de 160 trimestres et les carrières longues du RN, et les 12 Md€ paramétriques de Retailleau.

## Recherche en parallèle : ventiler les enveloppes
Agents web-fetch en arrière-plan, sources primaires d'abord. Lire les PDF sans couche texte avec Read, en image page par page.

| Enveloppe | Ce qui manque | Pistes |
|---|---|---|
| Philippe 150 Md€ | Pas de ventilation officielle : seulement ½ social, ¼ État et collectivités, ¼ croissance | Plan de redressement annoncé « dans quelques jours » (fin 2026) ; edouardphilippe.fr ; monpresident2027.fr (estimations tierces, environ 47 Md€ identifiés) |
| Attal 150 Md€ sur 5 ans | Seuls le frein d'urgence de 20 Md€ et le chômage 5 Md€ sont chiffrés | Le Parisien du 02/07/2026 (lien dans l'historique) ; attalpresident.fr/programme ; site X « 32 Md€ dès 2028 » non vérifié |
| RN 140 Md€ en 2032 | Seul 2027 est ventilé (PDF, déjà intégré) | Institut de l'Entreprise, par catégorie pour 2031 (via PGE, lignes incohérentes) ; Reuters ; trajectoire pluriannuelle du RN |
| Retailleau, postes non détaillés | Retraites 30, périmètre 32, IA 15, chômage-solidarité 30 | avecretailleau.fr, mesures numérotées (paramètres retraites, chômage, arrêts maladie) ; document LR « Rétablir l'ordre dans les comptes publics » ; L'Opinion (Christine Ollivier) |
| RN, grosses lignes non calculées | Rachats d'actions 11,35, prestations réservées aux étrangers 7,5 | Montant annuel des rachats des entreprises françaises ; prestations par nationalité (CAF, Drees) |

## Ordre conseillé
1. Lancer la recherche sur les enveloppes en arrière-plan.
2. Chantier B.
3. Chantier A, modules 1 à 3, puis 4 à 7.
4. Décider de l'architecture du chantier C.
5. Chantier D.

## À garder en tête
- **Sources :** chaque donnée garde sa source (test dans `data.test.ts`), sinon la mention « à vérifier ». Ne jamais inventer d'URL.
- **Fin de chaque étape :**
  - typecheck et tests ;
  - `npx vitest run -u tests/golden.test.ts`, en relisant les écarts ;
  - `docker compose build simu-budget && docker compose up -d simu-budget`.

## Revue externe du 13/12/2026 (agent sans contexte) : suites
- **Corrigé le jour même :**
  - Curseurs : les effets marginaux par mesure sont différés de 250 ms puis calculés par paquets de 8. RN : 10 crans en 0,9 s contre 6,3 s ; le reste suit en environ 2 s.
  - Horizon 5 ans : les cartes lisaient 2031 dans une projection qui s'arrêtait en 2030. Projection désormais toujours à l'horizon maximal.
  - Lien partagé : format compact `#d=` (programme + écarts, base64url, ≈ 150 caractères au lieu de 91 Ko). L'ancien `#s=` reste lu, les mesures de modèle inconnu sont écartées, filet d'erreur (`FiletErreur`) autour de l'application.
  - Mobile 390 px : plus aucun débordement (grilles en `minmax(0, 1fr)`, tableaux défilants, onglets repliés).
  - `.dockerignore` : bench, precalc, *.md.
- **À faire, par impact :**
  1. Git : le projet n'est suivi par aucun dépôt (décision de l'utilisateur).
  2. ~~Caler la référence sur une projection officielle~~ : fait (voir plus bas). Reste : dépenses indexées sur les prix plutôt que sur le PIB.
  3. ~~Écart de production qui se referme~~ : fait pour la référence. `hyp.ecartProduction` (−0,5) ne sert plus qu'à choisir la ligne des multiplicateurs OFCE.
  4. Préréglages prudent et optimiste : ils ne touchent que les montants non calculés et l'ONDAM ; prévoir un facteur sur les comportements des mesures calculées (à arbitrer).
  5. Éventail d'incertitude (tirages de croissance et de taux, à la manière de la DSA ; Bruegel publie un code Python ouvert).
  6. Tests de validation externes : la référence face au HCFP, des mesures face aux évaluations préalables des PLF et PLFSS, l'IR face à LexImpact.
  7. Ergonomie : cartes groupées par catégorie et repliables, avec une recherche ; graphique d'impact limité aux 15 plus grosses mesures plus « autres » ; découpage du JavaScript (≈ 1 Mo) ; moteur dans un Web Worker si les curseurs restent lents.
  8. ~~Retirer `retraite-age`~~ : fait le 13/12/2026 (fichier supprimé, tests migrés vers `retraites`).

## Trajectoire de référence calée (13/12/2026, 295 tests verts, déployé)
- Données dans `baseline-2025.json` → `trajectoire`, chacune sourcée :
  - croissance potentielle : DSM 2025 de la Commission (IP 332, fiche France) pour 2025-2036, puis Ageing Report 2024 (annexe statistique) ;
  - écart de production : +0,2 % (2025), −0,5 % (2026), fermé en 2030 (convention de la Commission) ; déduit des soldes conjoncturels du HCFP ;
  - santé, dépendance, éducation en % du PIB (Ageing Report 2024) : seule la variation depuis 2025 est appliquée ; la dépendance et l'éducation vont dans `autres` ;
  - 2026 = année prévue : solde primaire −2,74 %, intérêts 2,7 %, stock-flux +0,5 point (HCFP, avis n° 2026-6 sur le PLFG 2026, 2 novembre 2026). Le calage (≈ +0,2 point de PIB) est mis dans `autresImpots` et maintenu ensuite en part du PIB.
- Moteur (`projection.ts`) :
  - les dépenses suivent le PIB potentiel, les recettes le PIB effectif ;
  - chômage de référence par Okun sur l'écart de production ;
  - le taux de marché va de `tauxMarginal` à `tauxLongTerme` (nouvelle hypothèse : 4,4 / 4 / 3,6) en 2055 ;
  - le taux apparent se renouvelle à 1/maturité plus la dette nouvelle de l'an passé ;
  - `YearResult` gagne `echelle` (euros de l'année de base, utilisé par `annonces.ts`) et `stockFlux`.
- Hypothèses : `croissanceReelle` remplacée par `ajustementCroissance` (−0,3 / 0 / +0,3 pt/an autour du profil Commission) ; inflation 2 % (au lieu de 1,75). Les anciens liens qui portent `croissanceReelle` sont filtrés au décodage.
- Validation (`tests/trajectoire.test.ts`) : nourri du point de départ de la Commission, le moteur donne 141,5 % en 2036 pour 144,0 %. Les intérêts 2036 sont à 4,7 % du PIB pour 5,3 % : la Commission fait monter le taux de marché plus tôt (taux à terme dès 2035). C'est la piste si l'on veut resserrer l'écart.
- Résultats en jeu central, avant → après :
  - référence : 2036 à 148,2 % (Commission 144 %, dont l'écart vient de 2026, plus dégradé que prévu en 2025) ; 2050 : 216,2 → 210,4 % ;
  - les écarts des programmes à la référence en 2050 bougent de 1 à 2 points : RN −28,1 → −29,5 ; LFI +31,3 → +33,7 ; Attal −11,5 → −12,1 ; Philippe −21,1 → −22,0 ; Retailleau −73,9 → −75,9 ; PS +12,6 → +13,5.
- Pas fait : chômage structurel de l'Ageing Report (7,0 → 6,3 %), retraites de l'Ageing Report (le COR est gardé, plus récent), inflation non constante (1,7 → 2,3 % chez la Commission).

## Vérification des programmes Retailleau et RN (13/12/2026)
- Tableau ligne par ligne et corrections : `VERIF-PROGRAMMES.md`. Sources : fiches presse de Retailleau (12/10/2026), note de l'Institut de l'Entreprise sur le contre-budget RN, Bersingéco, La Grande Conversation, sous-titres YouTube récupérés avec yt-dlp en conteneur.
- PS (Glucksmann), 13/12/2026 : CEPIC en paramètres publiés (5 % au-delà de 100 M€, une fois), SMIC ramené à +2,5 % (base 1 502 € en 2027), kérosène des vols intérieurs 0,3 Md€, lignes PFU et enseignants ajoutées en non chiffré. Dette 2050 vs référence : +13,5 → +9,5 pts.
- LFI, 13/12/2026 : tout le budget 2027 du dossier de presse (14/10/2026) repris, 19 → 36 lignes ; SMIC +13 %, Zucman annoncé 15, ISF renforcé et CVAE reconstitués (module impots-production : CVAE relevable), APL +10 % seule (l indexation est déjà dans la référence). Dette 2050 vs référence +34,8 pts, dont l essentiel vient de la retraite à 60 ans.
- Corrigées : les lignes mal encodées (E) et sans effet sur le déficit (S). Dette 2050 par rapport à la référence : RN −29,5 → −4,8 points ; Retailleau −75,9 → −74,7 points.
- Reste à faire :
  - ~~lignes vérifiables~~ : TICPE, taxe sur les transferts, cotisation de 1 % et carence de la fonction publique passées en calcul (modules `ticpe-carburants`, `taxe-transferts`, `cotisation-salaires`). Restent, faute de donnée : TVA à 0 % (liste non publiée), frais des étudiants étrangers, taxe à l'embauche, jour de carence dans le privé ;
  - réforme d'âge de Retailleau : 2,4 Md€ calculés contre 12 annoncés (indexation sur l'espérance de vie non modélisée) ;
  - les 65 petites lignes du RN ; marquer à l'écran les lignes floues (F) et juridiquement fragiles (J).

- Modules communs, groupe 1 (13/12/2026) : `assurance-chomage` gagne un levier ruptures conventionnelles (26 % des allocations, Unédic), utilisé par Retailleau (reconstitué 78 %) ; arrêts maladie Retailleau → module (reconstitué, IJ −41 %) ; RN 35 h FPT → module collectivités (DGF 0,5) ; Le Pen 2022 carrières longues désactivée (double compte avec le module retraites). Groupe 2 fait le même jour : modules `rachats-actions`, `aides-logement`, `operateurs`, `soutien-enr`, `aide-developpement`, `maprimerenov`, `ttf`, `capital-jeunes`, chacun avec son assiette sourcée dans `_assiettes.ts` et un test dans `leviers.test.ts` ; APD de la référence sourcée (12,9 Md€) ; enveloppes « périmètre » de Retailleau ventilées en 8 postes (voir VERIF-PROGRAMMES.md) ; groupe 3 (fraude, AME, superprofits, TVA 0 %) en attente de l'avis de l'utilisateur.

- Terminologie (13/12/2026, demande de l'utilisateur) : le type de chiffre « recopié » s'appelle désormais **« non calculé »** partout (interface, code, tests, docs) ; dans le code : `TypeChiffre` `"non-calcule"`, `partNonCalculee`, classe CSS `type-non-calcule` (pastille rouge). Le périmètre de comparaison « sans les montants recopiés » devient **« Calculées + reconstituées »** (`"calcule-reconstitue"`).

- Plafond des postes (13/12/2026) : dans `project()`, fonction `plafonner()`, aucun poste de dépense ou de recette ne passe sous zéro ; les baisses cumulées d'un poste en dépassement sont réduites au prorata et signalées (`YearResult.plafonnements`). « social » et « fonction publique » sont plafonnés avec « autres », qui les contient. Interface : alerte rouge sous les indicateurs (onglet Simulation), mention « dépasse le poste : économie plafonnée » sur la ligne dans « Annoncé / simulé ». Vraisemblance : nouveau niveau « impossible » au-delà de 100 % de l'assiette (MaPrimeRénov' RN 360 %, Retailleau 141 %). Aucun programme publié n'est plafonné (test).

- Familles des montants non calculés (13/12/2026) : champ `chiffrage` des instances (`"a-calculer"` | `"montant-fixe"` | `"non-calculable"`), obligatoire sur toute recette ou dépense ciblée non nulle (test). Libellés à l'écran : « à calculer » (orange, distinct de « calculé » à la demande de l'utilisateur), « montant fixé » (bleu ; pas « enveloppe », déjà pris par les enveloppes non ventilées), « non calculable » (rouge, double bordure). `repartitionChiffres().parFamille`. Classement initial : 32 à calculer, 21 montants fixés, 72 non calculables (mesures actives) ; après conversions : 26 / 21 / 73.
- TVA par classe de produits (13/12/2026) : module `tva-produits`, assiette `TVA_PRODUITS` (Insee T_CONSO_EFF_FONCTION 2024 + CPO via Fipeco). Reconstitués : RN 100 produits 0 % (43 % de l'alimentation), RN vétérinaires 10 % (84 %), Le Pen 2022 panier (74 %). Classe luxe (bijouterie, maroquinerie) disponible, aucun programme ne la propose.
- Conversions avec des modules existants (13/12/2026) : Retailleau cotisations salariales 15 Md€ → `cotisation-salaires` −2,03 pt (reconstitué ; reste 6 Md€ non calculable) ; LFI 10 000 enseignants → `fonction-publique` (publiés) ; LFI garantie d'autonomie → `revenu-universel` 1 337 €, 0,6 M (reconstitué ; bornes du module élargies : montant ≤ 1 500, population ≥ 0,1 M). Pas convertis : flat tax RN (la hausse de CSG de 2026 ne vise qu'une partie du capital ; `csg-taux` l'applique à tout), successions et donations RN (`droits-succession` ne sait pas exonérer), IR des jeunes RN (pas de critère d'âge dans la micro-simulation), RIA et AAH (précalcul OpenFisca).

- Indicateurs ménages (13/12/2026, demande de l'utilisateur : graphiques séparés sur la page Simulation) : `menages.ts` (`effetMenages`, `indicateursMenages`, `MENAGES`), champ `YearResult.menages` (revenuDirect, taxesConso, nonAttribue, indicePrix), données `menages-insee.json` (Insee 2830244, 1999-2025). Tableau comparatif : colonnes triables et parts par famille. Pistes suivantes proposées et acceptées dans le principe : onglet « Ménages » (cas types, puis « Mon profil », puis déciles et gagnants/perdants via OpenFisca). Bonheur et santé : pas de score inventé.

- Versions (13/12/2026) : Node 22 → 26.15.0 (LTS), npm 12.2.3 dans l'image de production (Node 26 livre npm 11.21.3), nginx 1.31.11 (alpine, mainline), dépendances npm toutes à la dernière version (TypeScript 7.0.2, Vite 8.4.2, Vitest 5.1.2, React 19.3.1, Recharts 3.11.3, Zod 4.6.7). Python : 3.13 pour OpenFisca (dernière version déclarée par openfisca-france 177.1.7), 3.15 pour les imports IRCOM et historique. Node 26 change des arrondis du calage IR itératif (3·10⁻⁵) : calage régénéré (`npm run calage`) et un golden mis à jour (LFI prudent, dette 2055 : −0,01). Export OpenFisca, IRCOM et historique : sorties identiques.

- Sans root (13/12/2026, demande de l'utilisateur) : nginx tourne en utilisateur `nginx` sur le port 8080 (publié sur 8095 ; healthcheck sur 127.0.0.1, car localhost se résout en IPv6) ; étapes npm du build en utilisateur `node` (seul `npm install -g` reste en root) ; outils Python dans `outils.Dockerfile` (cibles `openfisca` en Python 3.13 et `donnees` en 3.15, bibliothèques installées au build), lancés en UID 1000, plus de `pip install` ni de `chown` au lancement ; volume `precalc-cache` rendu à l'UID 1000 une fois. `mem_limit` sur tous les services, d'après les pics mesurés (memory.peak du cgroup) : nginx 10 Mo → 128m ; tests + build 730 Mo → 1536m ; dev 403 Mo → 1g ; Polradar 23 Mo → 128m ; export OpenFisca 150 Mo et IRCOM 80 Mo → 512m ; banc OpenFisca 1,7 Go à 10 000 ménages → 4g (garde-fou au-delà de ≈ 20 000) ; précalcul 4g. Banc d'essai par défaut ramené de 30 000 à 10 000 ménages.

- Onglet « Ménages » (13/12/2026, demande de l'utilisateur) : 8 cas types OpenFisca (`precalc/cas_types.py`, service compose `cas-types`, 258 Mo, mem_limit 1g ; correction : la pension nette sortait égale à la brute car le RFR de n−2 tourne en boucle dans OpenFisca, il est maintenant fixé en entrée et itéré). Moteur `casTypes.ts` (`evaluerCasTypes`, `effetSurCas`, `impotCas`, `facteurInflation`), effets par mesure dans `YearResult.menages.parMesure`. `tva-produits` : la TVA est désormais entièrement à la charge des ménages dans `effetMenages` (classes de leur consommation). L'IR du moteur s'écarte de 46 à 62 € de celui d'OpenFisca pour le couple médian et les retraités (barème revenus 2024 contre 2025, près de la décote), seules les différences servent. Limites : aides au logement et indexation en % uniforme, CSG des pensions au seul taux plein, quintile approché (concept des comptes nationaux plus large). Suites possibles : « Mon profil » (saisie libre), déciles via le précalcul OpenFisca.

- Chantier C, étape 2 (13/12/2026, « lance ce chantier ») :
  - correction du précalcul : la CSG sur les pensions valait 0 (RFR de n−2 en boucle dans OpenFisca) ; le RFR est maintenant fixé en entrée et itéré (`_simulation_rfr`, 5 passes au plus, écart résiduel journalisé). Le code de `openfisca_run.py` entre dans la clé du cache (`VERSION_CALCUL`). Effet : plafond des aides Retailleau légèrement plus fort (dette 2050 −0,02 pt, goldens mis à jour) ;
  - nouvelles variables : revenu disponible et IR par ménage ; niveau de vie (UC OCDE), déciles pondérés par les personnes ; levier `deciles` (bornes modèle / Insee 2024, ménages, salaires, pensions, prestations, IR, revenu disponible par décile), chargé au démarrage ;
  - bornes modèle 3 % (D1) à 18 % (D9) sous l'Insee (pas de revenus du patrimoine ni d'indépendants) ; IR de la population 70,5 Md€ ;
  - nouveau levier et module `aides-logement-loyer` (plafond en % du loyer, courbe 50-100 %, par décile) ; ligne RN « 90 % du loyer » convertie : 0,02 Md€ calculés contre 1,0 annoncé (dépend de la distribution des loyers, hypothèse) ; `plafond-aides` exporte aussi l'économie par décile ;
  - moteur `deciles.ts` (`effetsParDecile`) : « calculé » pour les leviers précalculés, « au prorata » d'une assiette pour IR (impôt payé), cotisations et CSG d'activité (salaires), indexation et CSG des pensions (pensions), aides au logement, taxes sur la consommation ; le reste « non réparti » (listé) ;
  - onglet Ménages : section « Par décile de niveau de vie » (graphique empilé calculé / au prorata, tableau mesures × déciles, non répartis, contrôle de la population) ;
  - SMIC sur la population (13/12/2026) : quotité de travail par salarié (`Population.quotite`), scénario `avec_smic(h)` (salaires horaires sous le nouveau SMIC relevés, quotité inchangée, sans diffusion ni effet emploi), 7 hausses de 2,5 à 30 % recalculées par OpenFisca (cache), levier `smic` (Md€ : salaires, revenu disponible, RSA, prime d'activité, aides au logement, IR ; par décile). Le module `smic` garde son coût public (Montaigne) ; le précalcul sert à la répartition par décile. Population : 12,4 % des salariés tirés au SMIC et nouvelle marge de calage « 2,2 M de salariés au SMIC » (Insee/Dares, revalorisation du 1er novembre 2024, https://www.insee.fr/fr/statistiques/8733087) ; sans elle, +5 % ne touchait que 1,2 M de salariés. Résultats : +5 % → 3,1 M salariés, +2,2 Md€ bruts, +1,3 Md€ de revenu disponible ; +10 % → 4,8 M, +5,8 / +3,4 Md€. Corrigé aussi : le non-recours (RSA, prime d'activité) est retiré du revenu disponible. Goldens RN et Retailleau mis à jour (plafond 70 % : 3,28 Md€) ;
  - IR et CSG des pensions sur la population (13/12/2026, demande de l'utilisateur) : leviers `foyers-ir` (10 000 foyers : salaires et chômage imposables, pensions imposables, parts `nbptr`, âge, IR d'OpenFisca ; ≈ 330 Ko, chargé à l'ouverture de l'onglet Ménages) et `csg-pensions` (pensions brutes par taux de CSG, lu sur la CSG déductible de chaque retraité : exonéré 45, réduit 46, médian 108, plein 140 Md€). `deciles.ts` : `ir-bareme` « calculé » = barème du moteur (réforme comprise, en direct) appliqué à chaque foyer (`foyersCalcules`, contrôle `controleIRFoyers` : 65,0 Md€ contre 65,8 OpenFisca), total calé sur la micro-simulation nationale, écart (très hauts revenus absents) imputé au 10e décile, part « capital » non répartie ; LFI 14 tranches : classes moyennes gagnantes (+14 à +55 €/mois D5-D9), D10 −314 €/mois. Module `csg-taux` : nouveau paramètre `pensions` (tous / médian et plein / plein ; défaut « tous », goldens inchangés), part de la masse issue de `csg-pensions` ; cas types selon le taux de CSG du retraité. Les mesures proportionnelles à une variable de la population (salaires, pensions, impôt payé, aides au logement) passent en « calculé » ; « au prorata » ne concerne plus que les taxes sur la consommation ;
  - suite : baisse de prélèvements « jusqu'à 3 SMIC » (PS) répartie au prorata de tous les salaires, à borner à 3 SMIC ; IR jeunes (âge), RIA Retailleau, CSG des pensions par taux, prestations familiales ; remplacer les « au prorata » de l'IR par un calcul OpenFisca des réformes du barème ; distribution des loyers à sourcer (enquête logement / SDES).

## Historique observé et contrôle du moteur (13/12/2026)
- `src/data/historique.json` : comptes des APU et agrégats 1999-2025 (Eurostat : gov_10dd_edpt1, gov_10a_main, nama_10_gdp, une_rt_a, irt_lt_mcby_a, gov_10a_exp). Régénérer : `docker run --rm -u 1000:1000 --memory 256m -v "$PWD":/w -w /w python:3.15-slim python -I scripts/import-historique.py`.
- Moteur : `trajectoire.previsions` (années connues, solde primaire et stock-flux observés, intérêts calculés), `trajectoire.inflation` et `trajectoire.tauxMarche` (séries observées). Le calage cumule d'une année connue à l'autre. Sans ces champs, les projections sont inchangées (goldens identiques).
- `src/engine/historique.ts` : `rejouerHistorique(h, debut, fin, hyp, structure)` rejoue le passé sans programme ; `tests/historique.test.ts` vérifie la cohérence des données Eurostat, les identités comptables, l'écart moteur / publié (intérêts ±0,45 pt depuis 2015 sauf 2021-2023, dette ±2,5 pts depuis 2015, ±5,5 pts depuis 2000) et que les KPI se recoupent (déficit = intérêts − solde primaire, décomposition boule de neige).
- Écarts connus : 2009-2016 intérêts surestimés (refinancement tout au taux à 10 ans, alors que l'État empruntait aussi à court terme) ; 2021-2023 sous-estimés (OAT indexées non modélisées). Pistes : part de dette à court terme, part indexée.
- UI : sélecteur « Depuis » (2000, 2010, 2015, 2020, 2025) : courbes observées dans Simulation et Comparer ; section « Contrôle du moteur sur l'historique » dans Méthode. Couleurs discrètes (bleu = favorable, rouge = défavorable) via `ton()` dans `format.ts` : KPI (recettes colorées, tuile dépenses ajoutée), tableau annuel, tableau Comparer, Annoncé / simulé.
- Mesures : champ `references` (sources des chiffres cités dans la note), affiché dans la carte de la mesure. Rempli pour PS et LFI. Note LFI retraites corrigée : l'ancien « 26,5 Md€ Montaigne » était le chiffrage Le Pen 2022 ; seul l'IFRAP (20,3 à 40,7 Md€) est cité, le site Montaigne refusant les requêtes automatiques.

## Audit global et étape 1 des corrections (13/12/2026, 390 tests verts, déployé)

Trois analyses indépendantes : moteur et données, outils ouverts, interface. La synthèse et le plan en 4 étapes sont dans `TODO.md`.

Étape 1 faite (détail dans `TODO.md`) :
- dépôt git propre au projet ;
- OpenFisca épinglé ;
- effet de Fisher sur les taux ;
- base 2025 Eurostat avec ventilation des recettes sourcée ;
- 2 lignes RN recodées, PFU du PS calculé, 2 lignes Retailleau reclassées ;
- bandeau « programme modifié » ;
- convention de couleurs (solde : bleu / rouge, ménages : bleu-vert / orange) ;
- note de couverture dans Ménages ;
- axes sur mobile.

Suite prévue (étape 2) :
- référence retraites avec la suspension ;
- `anneeEuros` sur les montants annoncés ;
- multiplicateurs indexés sur l'écart de production ;
- SMIC branché sur le précalcul ;
- 2032 et 2036 mis en avant.

## Étape 2 de l'audit (13/12/2026, 397 tests verts, déployé)

Les détails sont dans `TODO.md` :
- retraites de référence avec la suspension (COR, tableau 1.4) ;
- année des euros des montants annoncés ;
- multiplicateurs indexés sur l'écart de production annuel ;
- SMIC laissé sur un chiffrage agrégé (la population surestime les allègements : 58,7 Md€) ;
- Comparer centré sur 2032 et 2036.

Précalcul refait : environ 1,9 Go en pic.

## Étape 3 de l'audit : interface (13/12/2026, 397 tests verts, déployé)

- Onglet Synthèse (cartes des programmes, puis résumé du programme choisi).
- Atelier : ex-Simulation, avec des cartes repliées.

Détails dans `TODO.md`.
