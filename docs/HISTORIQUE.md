# Historique du projet

Journal de ce qui a été fait, avec les chiffres mesurés à chaque étape (avant → après). Les chiffres sont ceux du jour : ils ont souvent bougé depuis. Pour l'état actuel du modèle, voir [METHODE.md](METHODE.md) ; pour ce qui reste à faire, [TODO.md](../TODO.md). Le détail des commits est dans `git log` (dépôt propre au projet depuis le 13/12/2026).

Quand une entrée du TODO est terminée, la résumer ici (date, ce qui a changé, chiffres de contrôle), puis la retirer du TODO.

---

## 12/12/2026 — MVP et plan initial

Le plan initial (`PLAN.md`, supprimé le 17/12/2026 : il reste lisible dans l'historique git, commit 673c345) prévoyait un monorepo à workspaces (`packages/engine`, `apps/web`), Tailwind et un horizon de 7 ans, en quatre phases : 0 MVP (moteur comptable, 8 modèles de mesures, référence sourcée, UI à curseurs, tests unitaires et golden) ; 1 crédibilité économique (multiplicateur, Okun, élasticités, jeux d'hypothèses, comparaison, partage par URL, mesures perso) ; 2 profondeur (barème IR complet, cotisations, retraites démographiques, cas types, déciles) ; 3 optionnel (backend de sauvegarde, import de programmes, historique des versions de données). Ses principes, le contrat d'une mesure et la stratégie de tests sont repris dans METHODE.md ; les points non faits, dans le TODO.

État au 12/12/2026 : la phase 0 est livrée, avec une partie de la phase 1 (rétroactions macro, jeux d'hypothèses, comparaison, partage par URL, mesures perso). Écarts par rapport au plan :
- un seul package npm avec des dossiers isolés (`src/engine`, `src/data`, `src/ui`), isolation vérifiée par un test d'architecture ;
- horizon de 5 à 30 ans par pas de 5 ans ; tableau par tranches de 5 ans ;
- CSS simple plutôt que Tailwind ;
- programmes : 2027 (RN, LFI, Renaissance/Attal, LR/Retailleau, PS/Glucksmann), tous provisoires, et 2022 (Macron, Le Pen, Mélenchon, Pécresse), historiques. (Philippe et Lisnard ont été ajoutés ensuite.)

Prototype de micro-simulation de l'IR (12/12/2026) : population synthétique calée sur les déciles DGFiP 2024, législation et cas types issus d'OpenFisca, mesure `ir-bareme` avec effet par décile. Âge (65 ans et plus), revenus du capital (PFU) et autres revenus ajoutés le même jour, calés sur IRCOM. Ajoutés ensuite : barèmes alternatifs (LFI), part pleine 2e enfant (RN), onglet « Annoncé / simulé », section Méthode, caches. 235 tests verts.

## 13/12/2026 — Chantiers A à D (modules par levier, affichage équitable, précalcul, retraites)

### Constat qui motivait les chantiers
- Le classement des programmes reflète surtout leurs annonces. Retailleau est non calculé à 97 %, le RN à 61 %, le PS à 62 % et Philippe à 45 %. Sans les lignes non calculées, la dette 2050 de Retailleau passe de 137 % à 212 %, soit le niveau de la référence (216 %).
- Les montants non calculés se concentrent sur une dizaine de leviers communs à plusieurs candidats.
- Chaque mesure est aujourd'hui un modèle isolé. Il faut un module par levier : législation, assiette sourcée, comportements réglables, garde-fou d'assiette. Un programme devient alors une liste de changements de paramètres.

### Ce qui a été fait (295 tests verts, déployé)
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
- **Fait aussi :** signe de `rn27-retraite-parametres` réglé, Polradar classe les 8,5 Md€ en économies. Depuis le 13/12/2026, le module retraites calcule la décote (11 % des départs, DREES fiche 17) et un plancher de trimestres. RN : plancher de 160 trimestres intégré à `rn27-retraite-62` (0,3 Md€ calculés en 2032 contre 5,8 annoncés) ; décote non calculée à 2,7 (taux non publié ; le module plafonne à ≈ 1,3 même avec une décote doublée) ; `rn27-carrieres-longues` désactivée (double compte, ≈ 6,7 Md€ déjà dans le retour à 62 ans).
- Le « reste à faire » de ce jour-là est reporté dans le TODO (suite du chantier C, données trouvées et non intégrées) ou a été fait depuis (suspension de la réforme de 2023 : étape 2 de l'audit ; arrêts maladie de Retailleau : module commun, groupe 1).

### Plan des chantiers, tel qu'il avait été écrit

**Chantier A : modules par levier.**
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

**Chantier B : affichage équitable.**
- Part non calculée affichée à côté de chaque résultat.
- Interrupteur « mesures calculées seulement ».
- Interrupteur « avec les enveloppes du candidat ».
- Vue « écart à la référence ».
- Indicateur « boule de neige » : solde primaire stabilisant comparé au solde du programme. Le taux de 3,4 % dépasse la croissance nominale de 2,75 %.

**Chantier C : population de ménages.**
- Individus regroupés en ménages, calés simultanément sur plusieurs marges (calage sur marges à la manière de CALMAR) : DGFiP, IRCOM, CNAF, Drees, fichiers détail du recensement de l'Insee (ouverts).
- Législation calculée par OpenFisca dans un conteneur (petit serveur de calcul), et non recodée en TypeScript.
- Couvre : CSG, prestations (RSA, prime d'activité, allocations familiales, APL, AAH), TVA par décile, effets par décile.
- Le site est aujourd'hui statique sous nginx : il faut décider de l'architecture avant de coder.
- Premier levier : plafond des aides à 70 % du SMIC (Retailleau, mesure 03.05). L'architecture retenue (précalcul hors ligne, cache, export découpé) est décrite dans METHODE.md, section 7.1.

**Chantier D : retraites par génération.**
- Âge, durée, décote, carrières longues, indexation, calés sur le COR.
- Rend calculables le plancher de 160 trimestres et les carrières longues du RN, et les 12 Md€ paramétriques de Retailleau.

## 13/12/2026 — Revue externe (agent sans contexte)
- **Corrigé le jour même :**
  - Curseurs : les effets marginaux par mesure sont différés de 250 ms puis calculés par paquets de 8. RN : 10 crans en 0,9 s contre 6,3 s ; le reste suit en environ 2 s.
  - Horizon 5 ans : les cartes lisaient 2031 dans une projection qui s'arrêtait en 2030. Projection désormais toujours à l'horizon maximal.
  - Lien partagé : format compact `#d=` (programme + écarts, base64url, ≈ 150 caractères au lieu de 91 Ko). L'ancien `#s=` reste lu, les mesures de modèle inconnu sont écartées, filet d'erreur (`FiletErreur`) autour de l'application.
  - Mobile 390 px : plus aucun débordement (grilles en `minmax(0, 1fr)`, tableaux défilants, onglets repliés).
  - `.dockerignore` : bench, precalc, *.md.
- **À faire, par impact** (liste du jour) : dépôt git (fait le 13/12/2026) ; caler la référence sur une projection officielle (fait) ; écart de production qui se referme (fait pour la référence : `hyp.ecartProduction` (−0,5) ne sert plus qu'à choisir la ligne des multiplicateurs OFCE) ; retirer `retraite-age` (fait le 13/12/2026, fichier supprimé, tests migrés vers `retraites`). Les autres points (dépenses indexées sur les prix, préréglages, éventail d'incertitude, validation externe, ergonomie) sont dans le TODO.

## 13/12/2026 — Trajectoire de référence calée (295 tests verts, déployé)

Méthode et sources : METHODE.md, section 4.2. Résultats en jeu central, avant → après :
  - référence : 2036 à 148,2 % (Commission 144 %, dont l'écart vient de 2026, plus dégradé que prévu en 2025) ; 2050 : 216,2 → 210,4 % ;
  - les écarts des programmes à la référence en 2050 bougent de 1 à 2 points : RN −28,1 → −29,5 ; LFI +31,3 → +33,7 ; Attal −11,5 → −12,1 ; Philippe −21,1 → −22,0 ; Retailleau −73,9 → −75,9 ; PS +12,6 → +13,5.
- Non retenus ou pas faits ce jour-là (repris dans le TODO) : chômage structurel et inflation non constante de l'Ageing Report ; retraites de l'Ageing Report (le COR est gardé, plus récent).

## 13/12/2026 — Vérification des programmes et modules communs

- Tableau ligne par ligne et corrections : `VERIF-PROGRAMMES.md`. Sources : fiches presse de Retailleau (12/10/2026), note de l'Institut de l'Entreprise sur le contre-budget RN, Bersingéco, La Grande Conversation, sous-titres YouTube récupérés avec yt-dlp en conteneur.
- PS (Glucksmann), 13/12/2026 : CEPIC en paramètres publiés (5 % au-delà de 100 M€, une fois), SMIC ramené à +2,5 % (base 1 502 € en 2027), kérosène des vols intérieurs 0,3 Md€, lignes PFU et enseignants ajoutées en non chiffré. Dette 2050 vs référence : +13,5 → +9,5 pts.
- LFI, 13/12/2026 : tout le budget 2027 du dossier de presse (14/10/2026) repris, 19 → 36 lignes ; SMIC +13 %, Zucman annoncé 15, ISF renforcé et CVAE reconstitués (module impots-production : CVAE relevable), APL +10 % seule (l indexation est déjà dans la référence). Dette 2050 vs référence +34,8 pts, dont l essentiel vient de la retraite à 60 ans.
- Corrigées : les lignes mal encodées (E) et sans effet sur le déficit (S). Dette 2050 par rapport à la référence : RN −29,5 → −4,8 points ; Retailleau −75,9 → −74,7 points.
- Lignes vérifiables passées en calcul : TICPE, taxe sur les transferts, cotisation de 1 % et carence de la fonction publique passées en calcul (modules `ticpe-carburants`, `taxe-transferts`, `cotisation-salaires`). Ce qui reste (lignes sans donnée, réforme d'âge de Retailleau, petites lignes du RN, marquage F/J) est dans le TODO.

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
  - la suite proposée ce jour-là est dans le TODO (section précalcul et ménages).

## 13/12/2026 — Historique observé et contrôle du moteur

Méthode : METHODE.md, section 9. Ajouts du même jour :
- UI : sélecteur « Depuis » (2000, 2010, 2015, 2020, 2025) : courbes observées dans Simulation et Comparer ; section « Contrôle du moteur sur l'historique » dans Méthode. Couleurs discrètes (bleu = favorable, rouge = défavorable) via `ton()` dans `format.ts` : KPI (recettes colorées, tuile dépenses ajoutée), tableau annuel, tableau Comparer, Annoncé / simulé.
- Mesures : champ `references` (sources des chiffres cités dans la note), affiché dans la carte de la mesure. Rempli pour PS et LFI. Note LFI retraites corrigée : l'ancien « 26,5 Md€ Montaigne » était le chiffrage Le Pen 2022 ; seul l'IFRAP (20,3 à 40,7 Md€) est cité, le site Montaigne refusant les requêtes automatiques.

## 13/12/2026 — Audit global (trois analyses : moteur et données, outils ouverts, interface)

Synthèse telle qu'elle avait été rédigée avant les corrections (les chiffres « avant » y sont donc ceux du 13/12/2026 au matin).

- J'ai vérifié dans le code les affirmations les plus lourdes ; elles sont exactes :

- Inflation : elle augmente le PIB nominal, mais les taux d'intérêt restent fixes (projection.ts:164, hypotheses.ts:27).
- Retraites : la référence est toujours la loi de 2023. Le module l'écrit lui-même : « suspension non modélisée » (retraites.ts:44).
- Montants repris des annonces : ils sont multipliés par ctx.scale sans préciser en euros de quelle année ils sont exprimés (recette-ciblee.ts:30).
- Deux lignes RN mal codées : la prime d'activité étudiants est une dépense, codée en recette négative. MaPrimeRénov' est une économie de dépense, codée en recette.
- Interface : l'axe des cas types fait 300 px (MenagesPanel.tsx:86), d'où le graphique vide sur mobile. Et une baisse d'IR s'affiche en couleur « positive » dans la carte IR.
- Je n'ai pas revérifié moi-même les chiffres de dette 2050 cités par l'audit.

### Le verdict
- Il ne faut pas refaire le moteur. La boucle de projection est courte et ses identités comptables sont justes et testées. Le moteur est pur et le contrat « une mesure produit des écarts » est sain. Le classement calculé / reconstitué / non calculé, avec ses familles, fait la vraie valeur du projet. Une réécriture coûterait des semaines pour presque rien.

- Il faut refaire deux couches :

- Les conventions du moteur. Trois sont mal posées et faussent les résultats, sans que ce soit visible :

- L'inflation fait fondre la dette « gratuitement ». Sur la référence, la dette 2050 passe de 274 % avec 1 % d'inflation à 165 % avec 3 %.
- La référence retraites est fausse depuis septembre 2026. Les retours à 62 ans sont donc chiffrés trop cher.
- Les montants annoncés « en 2032 » sont gonflés d'environ 21 %.
- La couche ménages. Les ménages sont décrits de quatre façons qui ne se recoupent pas :

- les coefficients agrégés ;
- la micro-simulation IR : 90,8 Md€ d'IR ;
- la population OpenFisca : 65,8 Md€ d'IR ;
- les cas types.
- On le voit dans l'onglet Ménages : pour LFI, le 10e décile perd 314 € par mois en partie à cause de l'écart que j'y impute.

- Fiabilité. Le projet est honnête mais pas encore solide face à un public averti :

- Part non calculée. Une grande part de l'effet vient encore de montants repris des annonces : RN 58 %, PS 41 %, Retailleau 39 %.
- Tests. La plupart vérifient la cohérence interne, pas la justesse : aucun chiffrage n'est confronté à une évaluation officielle (PLF, PLFSS, LexImpact).
- Reproductibilité. Elle n'est pas garantie : pas de dépôt git, et la version d'OpenFisca n'est pas épinglée.
- Précalcul. La population de ménages est trop pauvre en structure, et c'est le calage qui la corrige :

- avant calage, il manque 12 % des emplois et 31 % des foyers à la prime d'activité ;
- les poids sont déformés jusqu'à leur limite ;
- il n'y a ni revenus du patrimoine, ni indépendants, ni AAH ;
- les loyers ne dépendent pas de la zone.
- Conséquence directe : le chiffrage RN « aides au logement plafonnées à 90 % du loyer » (0,02 Md€ calculés contre 1,0 annoncé) n'est pas fiable.

- Interface. Le fond est bon, mais il manque un écran de résumé :

- les couleurs changent de sens d'une vue à l'autre ;
- rien n'indique qu'on a modifié un programme ;
- sur mobile, le premier résultat arrive après environ 30 000 px de défilement ;
- dans l'onglet Ménages, le RN donne l'impression que tout le monde gagne : les gains sont répartis, mais pas les économies.
### Les outils ouverts à adopter
- Il n'existe ni PolicyEngine français, ni accès à l'ERFS hors CASD. Ces sources publiques suffisent pour faire nettement mieux :

- Structure des ménages : les fichiers détail du recensement (RP 2021) et de l'Enquête emploi, à la place du tirage synthétique actuel.
- Calage plus large :
- tranches de RFR de la DGFiP ;
- données ouvertes de la CNAF ;
- comptes par catégorie de ménage de l'Insee ;
- loyers de l'enquête logement.
- L'outil de calage serait microcalibrate, celui de PolicyEngine.
- Validation externe :
- redistribution publiée par l'Insee ;
- LexImpact ;
- EUROMOD ;
- barèmes de l'IPP.
- Macro :
- variantes publiées de Mésange pour les multiplicateurs ;
- mécanique de dette de la Commission (DSA, avec une version stochastique).
### Lignes non calculées qu'on peut maintenant calculer
- L'audit en liste une vingtaine. Les plus nettes :

- Convertibles tout de suite :
- PS « fin du PFU » : c'est exactement l'option capital: "bareme" de l'IR, déjà utilisée par LFI.
- Philippe « impôt jeunes enfants » : la note dit qu'on ne connaît pas l'âge des enfants, mais la population OpenFisca le connaît.
- À corriger dans le RN :
- deux lignes mal codées : prime d'activité étudiants et MaPrimeRénov' ;
- le prêt jeunes ménages se calcule avec les naissances de rang 3 × montant.
- À reclasser chez Retailleau : Agirc et RIA sont classées « à calculer », alors qu'aucune règle n'est publiée. Elles relèvent de « non calculable ».
- Grâce à un modèle générique « effectif × coût unitaire sourcé » : cantine, université, permis gratuit, frais de scolarité, AAH, taxe à l'embauche, etc.
- Le SMIC : son coût budgétaire ignore le précalcul OpenFisca, alors que l'onglet Ménages l'utilise. Deux modèles se contredisent.
### Plan d'action proposé
- Étape 1 — Corrections rapides et bloquantes (environ 1 à 2 jours) :

- Créer un dépôt git pour le projet et épingler la version d'OpenFisca.
- Lier les taux d'intérêt à l'inflation (effet de Fisher).
- Corriger les lignes RN mal codées, reclasser Agirc et RIA, convertir le PFU du PS.
- Prendre dans Eurostat le PIB, la dette et les intérêts de base : les valeurs sont déjà dans historique.json.
- Interface, gains rapides :
- corriger le mobile (axes de 300 px) ;
- unifier les couleurs ;
- ajouter un bandeau « programme modifié » avec un bouton de retour à l'original ;
- ajouter une note de couverture dans Ménages : « X Md€ d'économies non réparties ».
- Étape 2 — Conventions (environ 1 semaine) :

- Référence retraites intégrant la suspension, après avoir vérifié si la trajectoire du COR l'inclut déjà.
- Ajouter un champ « année des euros » sur chaque montant annoncé, puis déflater.
- Multiplicateurs : suivre l'écart de production de chaque année, et distinguer impôts et dépenses.
- Brancher le SMIC sur le précalcul.
- Mettre en avant 2032 et 2036 plutôt que la dette 2050, avec un éventail d'incertitude.
- Étape 3 — Interface (environ 1 semaine) :

- Une page d'accueil avec une carte par candidat.
- Une vue « Programme » de synthèse en lecture seule.
- Un « Atelier » pour les réglages experts, où les cartes de mesures sont repliées par défaut.
- Étape 4 — Couche ménages (plusieurs semaines, le gros morceau) :

- Une seule population :
- ménages tirés du recensement ;
- queue haute ajoutée à partir des données DGFiP ;
- calage sur de nombreuses marges publiques ;
- 20 000 ménages et des intervalles de confiance.
- Les déciles, les cas types et les coefficients agrégés deviennent des vues de cette population.
- On supprime la méthode « moyenne » des cas types, qui fait porter le coût du retour à 62 ans à un ménage au RSA.
- Calculer chaque programme comme un paquet complet dans OpenFisca, pour mesurer l'erreur faite en additionnant les mesures une à une.
- En parallèle : des tests confrontant nos chiffrages aux évaluations officielles (PLF, PLFSS, LexImpact, chiffrage Cnav de la réforme de 2023), et le modèle générique « effectif × coût » pour vider la liste « à calculer ».

Je recommande de commencer par l'étape 1, car ce sont les erreurs les moins coûteuses à corriger et les plus visibles par un lecteur averti. L'étape 4 peut attendre que les conventions soient propres.

La liste des lignes non calculées produite par l'audit était dans le scratchpad de la session (fichier temporaire, non conservé).

### Décisions prises avec l'utilisateur
#### Interface mobile
On la laisse de côté. Seule exception, peu coûteuse : la largeur fixe des axes (300 px dans `MenagesPanel.tsx:86`, 260 px dans `ImpactChart.tsx:31`), qui vide les graphiques sur petit écran. Il suffit de la réduire quand l'écran est étroit (environ 10 lignes).

#### « Année des euros » sur les montants annoncés
- **Problème.** `recette-ciblee` et `depense-ciblee` multiplient le montant par `ctx.scale`, comme s'il était exprimé en euros 2025. Un montant annoncé « 10 Md€ en 2032 » devient donc environ 12,1 Md€ en 2032.
- **Lignes concernées.** Sur 146 lignes de montants repris, 31 citent une année ou « à terme » dans leur texte : RN 14, Retailleau 13, LFI 3, Attal 1. Il faut relire chacune dans sa source pour savoir en euros de quelle année elle est exprimée. Le contre-budget RN est probablement en euros 2027, ce qui ne fait qu'environ 4 % d'écart.
- **Mise en œuvre.**
  - Ajouter un champ facultatif `anneeEuros` dans le schéma de chaque instance. Sans ce champ, le comportement actuel ne change pas.
  - Dans le moteur, multiplier le montant par `scale(année) / scale(anneeEuros)`.
  - Calculer la trajectoire de référence du PIB nominal avant la boucle, puisqu'elle ne dépend pas des mesures.
  - Ajouter un test.
- **Effort.** Environ une demi-journée de code, plus le temps de relire les sources des 31 lignes.

#### Population de ménages (précalcul) — plan décidé ce jour-là (le point 1 et le passage à 20 000 sont faits ; le reste est dans le TODO)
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

#### Intervalles de confiance
- **À quoi ils servent.** Ils ne servent dans aucun calcul. Ils disent si un résultat du précalcul est solide ou si c'est du bruit d'échantillon. Exemple : le plafond à 70 % du SMIC limité aux minima et aux aides au logement repose sur environ 60 ménages de l'échantillon.
- **Coût.** Faible : un bootstrap sur les poids, en Python, à partir des résultats par ménage déjà calculés, sans relancer OpenFisca.
- **Usage.**
  - Une fois, pour choisir la taille d'échantillon.
  - Ensuite, en permanence, comme un indicateur « résultat fragile » dans la méthode, quand l'intervalle dépasse environ 30 % du montant.
  - Ne pas les afficher partout.

## 13/12/2026 — Étape 1 de l'audit (faite)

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

## 13/12/2026 — Étape 2 de l'audit (faite)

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

## 13/12/2026 — Étape 3 de l'audit (faite)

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

Précalcul refait après l'étape 2 : environ 1,9 Go en pic.

## 13-17/12/2026 — Étape 4 de l'audit : population du précalcul (en cours)

Ce qui reste est dans le TODO, section « Population du précalcul ».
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
- **Écarts encore marqués avant calage** (au 13/12/2026) : chômeurs +55 % (chômage déclaré au recensement, plus large que le chômage BIT) ; ASF +60 % (part des parents isolés qui perçoivent une pension alimentaire, une hypothèse) ; foyers à la prime d'activité −34 % ; déciles de niveau de vie 10 à 15 % sous l'Insee (revenus du patrimoine absents).
- **Loyers par zone et par parc (15/12/2026)** (`scripts/loyers.py`, service `loyers`) : surface, pièces et type du
    logement recensé × loyer au m² du département (RPLS 2025 ; carte des loyers 2025 pour la géographie du privé, niveau calé sur
    le compte du logement 2024 : 95,1 Md€ de loyers réels, 7,88 M de logements libres). Loyer moyen 718 €/mois (privé),
    434 € (social). Lien faible au revenu (corrélation 0,3, dispersion 0,3 : hypothèses ; la DREES, fiche 13 des minima
    sociaux, montre que les ménages modestes ne paient pas des loyers beaucoup plus bas). Contrôle exporté : loyers / revenus
    par parc et quartile contre l'Insee (Insee Première n° 2128) : privé 58 / 30 / 23 / 14,5 % contre 40 / 23,6 / 19,4 / 13,6,
    social 34 / 17,6 / 13,6 / 8,9 contre 27,4 / 16,9 / 13,5 / 11,2. L'excès vient des revenus imputés (niveaux de vie 10 à
    17 % sous l'Insee), pas des loyers. Aides au logement avant calage 11,4 Md€ (13,0 avant ; cible 15,6). Plafond des aides à
    90 % du loyer (RN) : 0,21 Md€ au lieu de 0,03. Locataires du privé dont le loyer dépasse le revenu disponible : 0,75 M.
- **Revenus des indépendants par profession et secteur (17/12/2026)** (Insee Première n° 2012, revenus 2022,
    `scripts/non_salaries.py`). Le recensement donne la profession (PROF) et le secteur (NAF08) de chaque actif occupé.
    Par ligne Insee : part de micro-entrepreneurs, moyennes classiques / micro, part de revenus nuls, quantiles D1–D9 ;
    effet de l'ancienneté (tirée selon l'âge), écart femmes / hommes ; agriculture (réel / micro-BA) à part. Moyenne
    imputée 2 574 €/mois (Insee 2 420 hors agriculture), revenus nuls 8,3 % (5,9 %). Masse des bénéfices imposables
    120 Md€ (97 avant), cohérente avec l'agrégat Insee (environ 119 Md€ revalorisés). Effet : IR OpenFisca 98,4 Md€
    (88,2 avant), au-dessus de la cible DGFiP (91,3) ; 82 000 foyers déclarent plus de 200 000 € de bénéfices (13 000
    avant). À examiner : la queue haute (le haut de la loi est extrapolé au-delà du D9 pour retrouver la moyenne) et la
    part des revenus de libéraux perçue en dividendes (imposés au PFU, pas au barème) : à vérifier.
- **Pensions (fait ensuite).** Imputation par sexe : moyennes DREES fin 2023 (pension totale : 1 580 € femmes, 2 118 € hommes, fiche 05, tableau 1), dispersion ajustée sur la distribution publiée (fin 2020). Revalorisation 2023-2025 de 6 % : à vérifier.
  - Effet : IR OpenFisca 88,1 Md€ (83,1 avant) ; pensions par taux de CSG : exonéré 42,4, réduit 38,7, médian 106,8, plein 183,1 Md€ ; goldens Retailleau : ≤ 0,03 point.
- **Intervalles de confiance (fait).** Bootstrap, 200 tirages, poids calés conservés ; affichés dans Méthode. Plafond 70 % avec famille 2,81 Md€ [2,20 ; 3,60] ; minima et logement 0,14 [0,08 ; 0,21] ; IR 88,1 [85,8 ; 90,8].

## 14-15/12/2026 — Études : base d'entreprises et dépenses publiques

Base d'entreprises (bilans INPI + Sirene calés sur la DGFiP, IS déclaré) et onglet « Dépenses publiques » (arbre Insee 2019-2025, opérateurs, État, collectivités, Sécurité sociale, comparaison européenne, mesures rattachées aux cases Insee) : détail et contrôles dans [ETUDES.md](ETUDES.md), parties 2 et 3. Reproductibilité (14/12/2026) : manifeste des sources, imports scriptés, `scripts/verifier_reproductibilite.sh`. Programme Lisnard 2027 (Nouvelle Énergie) ajouté le 14/12/2026. Publication sur GitHub Pages et mesure d'audience GoatCounter (site publié seulement, nom de l'onglet seulement).

## 17/12/2026 — Analyses et interface sur téléphone

- Analyse du moteur (architecture, cohérence entre couches) : [analyses/2026-12-17-moteur.md](analyses/2026-12-17-moteur.md). Rien n'est encore fait ; actions reportées dans le TODO.
- Analyse de l'interface (PC et téléphone) : [analyses/2026-12-17-interface.md](analyses/2026-12-17-interface.md). Corrections codées (commit 9008819) : sur téléphone, seule la barre d'onglets reste collée (en-tête de 474 px auparavant), résultats de l'Atelier en tête, première colonne fixe des tableaux larges, détail des ménages types visible, champs à 16 px, cibles tactiles de 40 px, libellés des barres non tronqués ; sur PC, invite sur la Synthèse, Horizon et Depuis seulement là où ils agissent, légendes du Comparateur retirées, unité du solde primaire, cases de Dépenses cliquables, accès au clavier. Restent P4, P12 et P13/T15 (TODO).

## 17/12/2026 — Revenus des indépendants et salaires par profession

- **Indépendants** (commit 98ff202) : revenu selon la profession et le secteur fin du recensement (Insee Première n° 2012, revenus 2022, `scripts/non_salaries.py`). Masse des bénéfices imposables 97 → 120 Md€ ; IR OpenFisca 88,2 → 98,4 Md€ ; foyers à plus de 200 000 € de bénéfices 13 000 → 82 000 (estimation à partir de la fiche Insee Références 2025 n° 1.3 : environ 50 000 ; queue haute à corriger, voir TODO).
- **Salariés** : salaire et quotité tirés d'un « donneur » de la base tous salariés 2023 de l'Insee (fichier détail « Salariés », https://www.insee.fr/fr/statistiques/8730395 ; `telecharger bts2023`, `scripts/salaires_bts.py`, service `salaires-bts`, sortie `precalc/donnees/salaires_bts.json.gz`). Cellules : profession à 4 positions, public, contrat, temps partiel, sexe, âge, avec repli sur des cellules plus larges (91 % des professions du recensement trouvées telles quelles). Donneurs pondérés par la durée de paie ; quotité = durée de paie (temps complet) ou heures / 1 820 (temps partiel) ; au-delà de 50 000 € net par an (6,9 % des salariés), loi de Pareto de paramètre 2,64, tiré des 95e et 99e centiles du salaire net EQTP du privé (Insee Première n° 2020) : hypothèse à vérifier. Salaires horaires sous le SMIC portés au SMIC (2,52 M de salariés du privé avant calage, cible 2,2 M).
  - Déciles du salaire net EQTP du privé 2023, avant calage (modèle / Insee) : D1 1 333 / 1 512, D5 2 218 / 2 183, D9 4 369 / 4 302, C99 10 550 / 10 222 (ancienne méthode : 1 333, 2 161, 4 274, 10 431).
  - Masse des salaires (imposables, chômage compris) : 807,6 → 803,9 Md€ ; revenu disponible 1 226 → 1 219 Md€ ; IR 98,4 → 97,7 Md€ ; déciles de niveau de vie quasi inchangés (D1 11 401, D5 23 225, D9 42 300). Conclusion : les salaires étaient mal répartis entre professions mais leur total était déjà juste ; le revenu disponible trop bas vient surtout de l'absence des revenus du patrimoine (TODO, partie 1, point 4).

## 17/12/2026 — Revenus du patrimoine (ERFS 2024)

- Moyenne par ménage selon l'âge de la personne de référence (ERFS 2024, tableaux T03 et TRD04 : `scripts/patrimoine_erfs.py`, service `patrimoine-erfs`, sortie `precalc/donnees/patrimoine_erfs.json`) ; une seule source, pour ne pas mélanger les concepts. Répartition dans la tranche d'âge selon le revenu et le statut d'occupation : hypothèses. Ajoutée au revenu disponible après OpenFisca, nette de 17,2 % de prélèvements sociaux ; l'IR ne la voit pas. Exportée par ménage (`patrimoine`) et affichée dans la fiche ménage.
- 180,0 Md€ avant prélèvements, 149,0 Md€ nets ; 5 755 € par ménage (ERFS : 5 865 €).
- Revenu disponible 1 219 → 1 368 Md€, 43 749 € par ménage (ERFS 2024 : 46 550 €, −6 % au lieu de −16 %). Déciles de niveau de vie (modèle / Insee 2024) : D1 11 401 → 11 854 / 13 970, D5 23 225 → 24 938 / 26 740, D9 42 300 → 48 209 / 48 580. Leviers inchangés (calculés par différence), 417 tests passent sans mise à jour des références.
- Contrôle de concentration (Filosofi 2021) : 7,3 / 18,6 / 32,7 % contre 4,7 / 14,1 / 49 % : trop plate (TODO, partie 1, point 4).
- Concentration calée ensuite sur Filosofi 2021 (fiche « Très hauts revenus », figure 2 ; `caler_patrimoine` dans le précalcul, sur la population calée) : loi de Pareto au-delà du 95e centile, corrélation au revenu 0,90, Pareto 1,2. Seule la forme est visée (rapports entre groupes), le niveau reste celui de l'ERFS 2024 : parts 5,8 / 17,4 / 60,6 % (Filosofi 4,7 / 14,1 / 49, soit les mêmes rapports). Propriétaires par groupe 58 / 80 / 86 % (Filosofi 57 / 83 / 86). Déciles : D1 11 451, D5 24 080, D9 47 243 (le patrimoine passe au-dessus du D9). Revenu disponible 43 721 € par ménage.

## 17/12/2026 — Précalcul en parallèle

- Lots OpenFisca calculés en parallèle (`PRECALC_PROCESSUS`, 8 processus par défaut, un système socio-fiscal par processus, cache écrit par le seul processus principal) : précalcul complet 611 → 176 s, pic 3,2 → 7,0 Go (`mem_limit: 14g`). Avec 4 processus : 332 s, 5,0 Go. Lots de 10 000 ménages au lieu de 2 500 : seulement −20 % en un processus, non retenu.
- RFR de n-2 : les foyers sans point fixe (retraités au seuil d'un taux de CSG, 60 à 80 par lot de 5 000) alternaient entre deux valeurs jusqu'à la fin des itérations ; le cycle est détecté et la plus basse des deux valeurs retenue. Effet : dette 2032 du scénario Retailleau 127,85 → 127,86 % du PIB, le reste inchangé.
- Page population : les ménages d'une case sont triés par niveau de vie et non plus par poids ; le tri par poids écartait les locataires du privé (poids abaissés par le calage) des 40 ménages affichés.

## 17/12/2026 — Reste après loyer, déciles hors étudiants, AAH

- Fiche ménage : loyer et reste après loyer (aides au logement comprises). Ménages dont le loyer dépasse le revenu disponible : 0,93 M (7,3 % des locataires), surtout des personnes seules : étudiants sans revenu imputé, inactifs sans ressource (AAH absente), non-recours au RSA tiré au hasard.
- Déciles : bornes calculées hors ménages dont la personne de référence est étudiante (0,55 M), comme l'Insee. D1 11 451 → 11 966.
- Actifs occupés sans revenu (0,29 M) : indépendants à revenu nul, 8,3 % des non-salariés, part publiée par l'Insee : pas un bug.
- AAH : handicap tiré selon la situation au recensement (hypothèses), allocation calculée par OpenFisca, effectifs et dépense calés sur la DREES (1 352,8 milliers, 12 717 M€ ; avant calage 1,47 M et 16,1 Md€). RSA avant calage 1,95 → 1,58 M de foyers (des allocataires de l'AAH n'y ont plus droit). Déciles : D1 12 424, D2 15 632, D5 24 503, D9 47 314 (Insee 13 970 / 17 700 / 26 740 / 48 580) ; revenu disponible 44 771 € par ménage hors étudiants (ERFS 46 550). Références : dette 2032 de Retailleau 127,86 → 127,88 % du PIB, écarts de 0,04 point au plus.

## 18/12/2026 — Chiffres DREES regroupés, effectifs par l'open data

- Tous les chiffres DREES du précalcul (cibles de calage, non-recours, retraités, pensions, pension moyenne des cas types) sont regroupés dans `precalc/donnees/cibles_drees.json`, avec source, tableau et date de relecture (vue d'ensemble MS2025 relue le 17/12/2026 : tableau 2, page 5).
- Effectifs du RSA, de l'AAH et de la prime d'activité fin 2023 téléchargés de l'open data DREES (jeu « Minima sociaux, RSA et prime d'activité », https://data.drees.solidarites-sante.gouv.fr/explore/dataset/336_minima-sociaux-rsa-et-prime-d-activite/) par `scripts/cibles_drees.py` (service `cibles-drees`, pic 45 Mo) : identiques au PDF. L'open data va jusqu'à fin 2025 (effectifs) mais ne donne les dépenses qu'en euros constants 2025 : les dépenses restent recopiées du PDF.
- Résultats du précalcul inchangés.

## 18/12/2026 — Bilans INPI détaillés (Signaux Faibles) : étudiés, non retenus

- Le parquet « Données financières détaillées des entreprises » (data.gouv.fr, 6,37 M de bilans, tous les postes de la liasse) concorde avec notre stock RNE pour 97 % des montants. Mais il stocke les montants en entiers 32 bits, plafonnés à 2,15 Md€ : le CA d'environ 560 grandes sociétés et six impôts de comptes consolidés sont faux. Le stock RNE reste donc la source, et le fichier n'est pas ajouté au téléchargement.
- Masse salariale de la liasse (FY + FZ, 250 + 252) mesurée par tranche d'effectif Sirene : 389 Md€ de salaires contre 703 Md€ Urssaf en 2023, couverture de 31 % (moins de 10 salariés) à 72 % (250 à 1 999). Détails dans ETUDES.md, partie 2, point 5.

## 18/12/2026 — Vérification de la base d'entreprises face au macro

- Nouveau `scripts/verifier_entreprises.py` (service `verifier-entreprises`, pic 0,41 Go) : 277 comparaisons avec Ésane, la DGFiP, l'Urssaf et la CCSS, classées concordant (≤ 1 %) / similaire (≤ 10 %) / possible (≤ 25 %) / improbable (≤ 60 %) / erreur, sans rien masquer. Les chiffres calés et les écarts attendus par différence de champ sont signalés, avec le sens observé. S'y ajoutent des contrôles unitaires de bilans (liste locale) et une grille de fiabilité par secteur × catégorie.
- Constat : CA, résultat courant, IS et C3S retombent sur le macro au total. L'EBE et le résultat net sont faussés par quatre bilans aberrants, et l'EBE est mal réparti entre secteurs. Base non modifiée pour l'instant.

## 18/12/2026 — Vérifications de la population et des dépenses face aux chiffres publiés

- Classement commun dans `scripts/verification_commun.py` (concordant ≤ 1 %, similaire ≤ 10 %, possible ≤ 25 %, improbable ≤ 60 %, erreur ; origine calé / imputé / recopié / ajusté ; écarts attendus et leur sens). `verifier_entreprises.py` l'utilise désormais, avec des résultats inchangés.
- `verifier_population.py` (service `verifier-population`, pic 0,12 Go) : 121 comparaisons du précalcul exporté avec les marges de calage (avant et après), l'ERFS, les comptes nationaux, l'IRCOM, la DREES, l'Insee (loyers, Filosofi, base tous salariés, non-salariés).
- `verifier_depenses.py` (service `verifier-depenses`, pic 21 Mo) : 52 comparaisons de la référence 2025 et des données de dépenses avec Eurostat, l'Insee, le Sénat, le PLFSS, l'OFGL et le PLF.
- Ces deux vérifications s'ajoutent, à titre informatif, à `verifier_reproductibilite.sh`. Les sorties JSON restent locales (`donnees-brutes/verifications`). Constats dans ETUDES.md, 1.3 ter.

## 18/12/2026 — Allocations chômage du précalcul, script maître local

- **Allocations chômage** : avant, seuls la moitié des chômeurs du recensement étaient indemnisés, avec un montant tiré uniformément entre 700 et 2 200 € (16,5 Md€, 0,96 M d'indemnisés). Désormais :
  - **qui est indemnisé** : les chômeurs (78 %) et les salariés payés moins d'un SMIC dans l'année (17,5 %, activité réduite), par tirage (hypothèses) ;
  - **montant** : log-normal de moyenne Unédic (1 128 € nets sans activité, 856 € en cumul), dispersion 0,45 ajustée sur la répartition Unédic, porté en brut par 37 Md€ / (2,7 M × 12) / 1 040 € ;
  - **deux marges de calage** : 2,7 M d'indemnisés (Unédic, 4e trimestre 2025) et 37 Md€ d'allocations (CAE, 2025), dans `precalc/donnees/cibles_chomage.json` ;
  - **résultats** : avant calage 3,56 M et 50,2 Md€ ; D1 12 424 → 12 637 € ;
  - **références** : dette 2035 de Retailleau 129,06 → 129,09 % du PIB, RN 145,46 → 145,47.
- **Vérification de la population** : la référence du chômage devient les 37 Md€ d'allocations et les 2,7 M d'indemnisés (calés). La dépense totale de l'Unédic (45,3 Md€) reste comme écart attendu.
- **Script maître local** (`scripts/verifier_reproductibilite.sh`) : téléchargements, imports, OpenFisca, précalcul, vérifications (rapports `.log` et `.json` dans `donnees-brutes/verifications`), tests et compilation, puis comparaison. Option `--entreprises` pour reconstruire la base d'entreprises ; sa vérification tourne dès que la base existe. GitHub Actions reste inchangé.
- La méthode comptait 27 marges de calage, il y en avait 34 : il y en a maintenant 36.

## 18/12/2026 — Vérification de la population sans calage

- **Pourquoi** : le calage ramène l'échantillon sur ses marges, donc une vérification faite avec les poids calés masquait les écarts du modèle (le chômage en était l'exemple).
- **Export** : le précalcul exporte aussi les poids de sondage (`menages.poidsInitiaux`). Le site ne les lit pas ; les 417 tests passent.
- **`verifier_population.py`** :
  - tous les contrôles sont recalculés à partir des tableaux exportés (déciles, loyers, foyers, IR, chômage…), une fois avec les poids de sondage (verdict), une fois avec les poids calés (familles « — après calage », pour information seulement) ;
  - les marges du calage mesurées avant calage deviennent des contrôles indépendants ;
  - 167 comparaisons ; contrôles indépendants : 2 concordants, 37 similaires, 19 possibles, 14 improbables, 1 erreur ; 13 lignes à examiner (chômage, RSA, prime d'activité, aides au logement, AAH, ASF, foyers salariés).
- **Constat** : sans calage, les déciles (−3 à −7 %), les salaires déclarés (−7 %) et les loyers du privé (+24 % au 1er quartile) sont plus proches des chiffres publiés qu'après calage (−11 %, −13 %, +38 %). Détail : ETUDES.md, 1.3 ter.

## 18/12/2026 — Chômeurs du recensement ramenés au BIT

- **Constat** (vérification sans calage) : 3,62 M de chômeurs dans l'échantillon contre 2,33 M au BIT (+55 %). Le recensement complet en compte autant (3,71 M) : l'écart vient de sa définition, plus large que le BIT (fiche conseil Insee « Activité – Emploi – Chômage », juin 2026). L'excédent est du côté des 25 ans ou plus et reste inférieur au halo autour du chômage dans chaque case sexe × âge.
- **Correction** (`population.chomeurs_bit`) : dans chaque case sexe × âge, on garde au hasard autant de chômeurs que le tableau BIT 2025 de l'Insee (2,45 M) ; les autres deviennent inactifs. La marge du calage passe de 2,33 M (2024, actifs moins emploi) à 2,45 M (tableau 2025). Parts indemnisées : 78 % → 75 % des chômeurs, 17,5 % → 21 % des salariés sous un SMIC annuel.
- **Avant calage** : indemnisés 3,56 → 2,73 M ; allocations 50,2 → 37,6 Md€ ; RSA −30 % → −14 % de foyers, −37 % → −18 % en montant ; prime d'activité −46 % → −44 % ; écart moyen aux marges 15,7 → 11,0 %.
- **Vérification** : les marges BIT, indemnisés et montants sont désormais marquées imputée ou ajustées (plus des contrôles indépendants). Restent à examiner : prime d'activité, aides au logement, AAH, ASF, loyers (social Q4, privé Q1), foyers déclarant des salaires.
- **Références** : changements de dette de ±0,02 point de PIB au plus ; instantanés mis à jour.

## 18/12/2026 — Chiffres du chômage téléchargés par script

- Nouveau `scripts/cibles_chomage.py` (service `cibles-chomage`, pic 42 Mo, appelé par `verifier_reproductibilite.sh`) : télécharge les tableaux Insee (chômeurs BIT et halo par sexe et âge, xlsx), la page Unédic (indemnisés, montants moyens, répartition) et la note n° 90 du CAE (PDF), les inscrit au manifeste et met à jour `precalc/donnees/cibles_chomage.json`. Il s'arrête si une page ou un tableau change de forme. La date de lecture d'un bloc ne change qu'avec son contenu.
- Seule la définition du chômage au recensement (fiche conseil Insee) reste une citation recopiée ; le précalcul n'en lit aucun chiffre.
- Citation du CAE corrigée : le chiffre de 37 Md€ est en page 3 (« dépenses d'indemnisation chômage », renvoi à l'Unédic), pas dans un tableau 1. Valeurs inchangées.

## 18/12/2026 — Paramètres des ménages sortis du moteur

- `src/engine/menages.ts` contenait des chiffres de données (RDB 2025, taux d'épargne, croissance des unités de consommation, cotisations des ménages rapportées à 450 Md€). Ils sont désormais calculés par `parametresMenages` à partir de `src/data/menages-insee.json` (Insee, déjà importé par script) et des cotisations de la référence, puis passés au moteur dans `Baseline.menages`.
- Le dénominateur des cotisations était périmé : 450 Md€ au lieu des 446,3 de la référence. La part des ménages passe de 39,02 à 39,34 %.
- Seule la part de la TVA payée par les ménages (60 %, Fipeco) reste recopiée, dans `src/data/menages/parametres.json`, avec la phrase exacte. L'ancienne attribution « d'après le CPO » ne figure pas dans la phrase de Fipeco : retirée.

## 18/12/2026 — Marges de calage sorties du code

- Nouveau `scripts/cibles_calage.py` (service `cibles-calage`, pic 54 Mo, appelé par le script maître) : télécharge et lit les types de ménages et ménages avec mineurs (recensement, xlsx), le statut d'occupation (Insee-SDES, xlsx, même année que les ménages), l'emploi (France, portrait social, xlsx), les agents des trois versants de la fonction publique (trois Insee Première, pages HTML) et les salariés au SMIC (fiche Salaire minimum, page HTML), et écrit `precalc/donnees/cibles_calage.json`.
- `precalc/population.py` et `main.py` ne contiennent plus ces chiffres (types de ménages, total, statut d'occupation, 29 022 milliers, 5,5 M, 2,2 M, 5 732,2 et 1 785,4) : ils lisent le fichier. Valeurs identiques. Source « population active 31,4 M » retirée (plus utilisée depuis le passage au tableau BIT).
- `NB_MENAGES` du site (`src/data/index.ts`) est lu dans le même fichier : un seul total de ménages pour le précalcul et le site.
- Fonction publique : passage aux éditions 2024 (Insee Première n° 2100, 2101, 2102 : 2,3 M d'agents civils dans l'État, 2,0 M dans la territoriale, 1,3 M dans l'hospitalière fin 2024), plus proches de l'année simulée. Marge « salariés du public » : 5,5 → 5,6 M.

## 19/12/2026 — Cibles 2025 et corrections du diagnostic des aides (1 à 5)

Diagnostic : [analyses/2026-12-18-diagnostic-aides.md](analyses/2026-12-18-diagnostic-aides.md) ; années des sources : [analyses/2026-12-19-annees-donnees.md](analyses/2026-12-19-annees-donnees.md).
- **Cibles 2025** (`scripts/cibles_drees.py`) : RSA, AAH, prime d'activité (open data DREES, effectifs fin 2025 et dépenses 2025) ; aides au logement et prestations familiales (open data CNAF `s_ben_nat`, champ CAF). Plus aucune dépense recopiée d'un PDF.
- **Aides au logement ramenées aux locataires** : foyers et accession retirés par les parts DREES 2023 (fiche 34) : cible 5,18 M foyers et 14,9 Md€ (toutes aides CAF : 5,69 M, 16,0 Md€).
- **Comptage par foyer** : effectifs des prestations comptés par foyer (`<prestation>_n`), plus par ménage ; non-recours tiré par foyer.
- **Recours à la prime d'activité par configuration familiale** (ER 1379, tableau 2, × 1,39 = allocataires CAF-MSA en métropole fin 2021 / recourants de l'enquête) : de 53 % (homme seul avec enfants) à 99 % (mère isolée) ; 67 % en moyenne.
- **Jeunes de 18 à 24 ans en emploi** : leur propre foyer.
- **Colocataires** (LPRM 7 et 8) : ménage OpenFisca à part avec leur part du loyer, aide au logement versée. Bug corrigé : l'aide qu'OpenFisca calcule pour les autres familles hébergées (sur le loyer entier) était retirée de la variable « aides au logement » mais restait dans le revenu disponible du ménage.
- **Effectif de l'allocation de base de la PAJE hors calage** (contrôle seulement) : population statique contre stock de décembre, le calage ne convergeait pas ; le montant reste calé.

Avant calage (poids de sondage), avant → après :

| Marge | Avant | Après | Cible (nouvelle) |
|---|---|---|---|
| PPA foyers | −44 % | −12,4 % | 4,73 M |
| PPA Md€ | −36 % | −2,9 % | 10,7 |
| AL foyers | −22 % | −5,4 % | 5,18 M |
| AL Md€ | −27 % | −22,2 % | 14,9 |
| AAH Md€ | +26 % | +9,7 % | 14,6 |
| RSA Md€ | | −19,3 % | 12,6 |
| ASF foyers | +60 % | +49,2 % | 0,95 M |

Écart moyen aux marges avant calage 11,0 % → 7,7 % ; ménages aux bornes de poids : 0 %. Contrôles indépendants : 5 improbables (9 avant), 0 erreur. Goldens : ±0,01 point de PIB (RN, Retailleau).

## 19/12/2026 — Onglet « Vérifications » dans les coulisses

Demande du 18/12/2026 (TODO 5.0) : voir sur le site nos recoupements avec les chiffres publiés, et ce qu'on cherche à faire tendre vers zéro.
- **Sortie publique des vérificateurs** : `ecrire(…, publique=…)` (`scripts/verification_commun.py`) écrit aussi `public/verifications/{population,depenses,entreprises}.json` : seuils, résumés, comparaisons, date de génération, date et source des données. Entreprises : comparaisons agrégées seulement (secteur × catégorie, dixièmes, tranches, totaux), mention « INPI, comptes annuels du RNE », ni contrôles unitaires ni SIREN ; le script échoue si un 9-chiffres apparaît dans une clé, un texte ou un entier. Volume `./public/verifications:/public` ajouté aux trois services, limites mémoire inchangées (pics mesurés : population 141 Mo pour 512 Mo, dépenses 21 Mo pour 256 Mo, entreprises 435 Mo pour 1 Go).
- **Onglet « Vérifications »** (coulisses, 4e onglet, chargé à la demande) : par vérificateur, résumé par classe des contrôles indépendants (population : verdict sans calage), lignes « à examiner en priorité » (même règle que les scripts), tableau complet triable avec écart en %, classe (icône et nom, sans couleur), origine (« recopié » affiché « reprise d'une publication »), source, notes, filtres par famille, par classe et contrôles indépendants seulement ; population : écart après calage à côté, pour information. Renvois vers Population, Dépenses publiques ou la Méthode. Les liens partagés existants sont inchangés.
- Chiffres du jour (contrôles indépendants) : population 69 (0 erreur, 5 improbables, 24 possibles, 37 similaires, 3 concordants ; 4 à examiner) ; dépenses 47 (1 erreur, 1 improbable, 9 possibles ; 0 à examiner) ; entreprises 246 (94 erreurs, 54 improbables, 30 non comparables).
- Tests : schéma zod des trois fichiers, résumés recomptés, absence de SIREN, règle « à examiner », rendu de l'onglet (`tests/verifications.test.ts`).

## 21/12/2026 — Prime de risque sourcée

Question de l'utilisateur : la hausse des taux quand la dette augmente est-elle prise en compte ? Oui : la charge d'intérêts suit la dette, et une prime de risque s'ajoute aux nouveaux emprunts. Mais son coefficient (0 / 0,02 / 0,04) et son seuil (120 % du PIB) n'avaient pas de source.

- Coefficients : optimiste 0,02, central 0,03, prudent 0,04 point de taux par point de dette, d'après Pamies, Carnot et Pătărău (2021, European Economy DP 141) : près de 3 points de base en moyenne, fourchette de 2 à 7. Le 0,06 de la Commission (DSM 2025, scénario de tension) n'est pas retenu en prudent : c'est un choc d'un an, et appliqué chaque année il menait la dette 2050 de la référence à 404 % du PIB (Mélenchon 2022 : 714 %).
- Seuil : la dette de l'année de base (115,7 %) au lieu de 120 % écrits en dur. Nouvelle hypothèse `ecartSeuilDette` (points au-delà, 0 par défaut) à la place de `seuilDette` ; les anciens liens qui la réglaient l'ignorent.
- 4 tests du mécanisme (`tests/trajectoire.test.ts`) : coefficients, taux plus haut quand la dette dépasse le seuil, boucle de rétroaction, rien sous le seuil.

Dette 2050 (central), avant → après : référence 210,5 → 229,1 % ; RN 212,8 → 232,1 % ; LFI 249,0 → 278,4 % ; Retailleau 129,9 → 136,0 %. Dette 2035 : +1,1 à +1,5 point selon les programmes. Prudent, référence 2050 : 291,9 → 305,3 %. 450 tests verts.

Recherche complémentaire du même jour : Laubach (≈ 4 points de base, taux américains), Rachel et Summers (3 à 4), Trésor (≈ 1, écart France-Allemagne rapporté aux OAT) confirment la fourchette ; réglages inchangés, sources ajoutées à la Méthode et au code.

## 21/12/2026 — Doublons de niches et mesures déjà calculées

- **Niches fiscales** : la TVA réduite en restauration (4,2 Md€) et l'abattement de 10 % sur les pensions (4,7 Md€) ne se règlent plus dans le module niches. Elles se règlent dans « TVA sur une classe de produits » et dans le barème de l'IR, plus fins. On ne peut plus les supprimer deux fois dans l'Atelier. Le bloc « autres niches » reste à 47,65 Md€, donc le chiffrage LFI ne change pas.
- **Carrières longues (RN 2027, Le Pen 2022)** : elles étaient marquées « à calculer » alors que le module retraites les calcule déjà (départs anticipés deux ans avant l'âge légal). Elles sont ramenées à 0 et affichées « sans effet », comme les autres doubles comptes.
- **Compensation carbone (RN) et contrats aidés, service civique et SNU (Retailleau)** passent de « à calculer » à « montant fixé » : ce sont des crédits budgétaires.

## 21/12/2026 — Carburants : tarifs 2025, volumes DGEC, kérosène des vols intérieurs

- **Tarifs** : depuis le 1er août 2025, le tarif national d'accise inclut les anciennes majorations régionales : gazole 60,75 et SP95-E10 67,50 c€/l (guide 2026 de la fiscalité des énergies, p. 24 et 37), au lieu de 59,40 et 66,29. Le retour « au niveau de 2017 » du RN garde l'écart avec 2017 (−6,33 et −3,22 c€/l), soit 54,42 et 64,28. Hypothèse : les majorations régionales étaient les mêmes en 2017.
- **Volumes** : ventes 2025 de la DGEC (France continentale, relues dans le PDF) au lieu des chiffres Ufip relayés par l'AFP : gazole 31,58 Mm³, essences 14,66 Mm³ (E10, SP95, SP98 ; l'E85, au tarif réduit, à part).
- **Kérosène des vols intérieurs (PS)** : la ligne passe de « à calculer » (300 M€ repris de la question écrite n° 89260, 2016, au tarif de 33 €/hl) à « calculé ». Nouveau paramètre du module carburants. Volume déduit des 1,5 Mt de CO₂ de 2024 (DGAC) avec 3,16 t de CO₂ par tonne et 0,8 kg/l (hypothèses usuelles, à vérifier ; même rapport que dans la réponse de 2016), taxé à 72,56 €/hl : ≈ 0,43 Md€, sans baisse du trafic.
- Effet : dette 2050 du RN −0,1 point, du PS −0,2 point. 455 tests verts.

## 21/12/2026 — Reclassement des montants non calculés et reconstitués

Relecture des 171 lignes « non calculé » et « reconstitué » (sous-agent, lecture seule), avec une règle : le montant annoncé est-il la décision elle-même (montant fixé), un résultat attendu d'un levier précis (à calculer, ou calculé/reconstitué si un module existe), ou un résultat sans levier (non calculable) ? 21 changements proposés, validés par l'utilisateur.

- **Reconstitué → non calculable**, le réglage du module étant notre choix et non celui du candidat : chômage (Attal, 5 Md€), aides « improductives » (Philippe, 50 Md€), arrêts maladie (Retailleau, 4 Md€). Montants repris tels quels.
- **Reconstitué → calculé** : désindexation des pensions au-dessus de 2 200 € (Lisnard), tirée de la règle publiée.
- **Vers un module, reconstitué** : IS plus progressif (LFI, taux normal à 26,1 %), agences (Lisnard, module opérateurs à son maximum de 60 %, 16,5 Md€ pour 17), autres impôts de production (Lisnard, 28,5 Md€), une rupture conventionnelle tous les 10 ans (RN, 9 % des allocations après rupture).
- **Montant fixé** (crédits ou budget décidés) : hôpitaux (LFI), culture et médias (Retailleau), audiovisuel, presse et France Compétences, train de vie des pouvoirs publics (RN).
- **À calculer** : frontaliers et alternance (Retailleau), aide à l'apprentissage avant la licence, 30 000 places de prison (RN).
- **Ramenés à 0, chiffre du candidat gardé en annonce** : fermeture des régimes spéciaux (Retailleau, 3 Md€, déjà dans la projection du COR à législation en vigueur), TSCA aux SDIS (RN, transfert entre administrations).
- **Gardés en « reconstitué »**, faute de module ou de données, avec une note : héritages (PS, pas de barème par tranche dans le module), ruptures conventionnelles (Retailleau, pas de répartition des allocations par durée), TVA vétérinaire (RN, pas de séparation soins / toilettage). Baisse des cotisations de Lisnard (−87,5) gardée en montant fixé : le module des cotisations ne descend qu'à −5 points (≈ 37 Md€).
- **Textes du site** : « reconstitué » et « montant fixé » réécrits dans l'onglet Annoncé / simulé.

Dette 2050 (central), avant → après : Lisnard 259,8 → 248,7 % ; Philippe 203,0 → 194,3 % ; Retailleau 136,0 → 139,0 % ; Attal 214,2 → 215,4 % ; LFI 278,4 → 278,9 % ; RN 232,0 → 231,4 %.

## 21/12/2026 — Veille des programmes, lot 1 (mesures faciles et sourcées par les candidats)

Veille du jour : un sous-agent par candidat, en lecture seule ; constats détaillés dans TODO.md (section 3, point 14). Premier lot intégré : les changements calculables avec un module existant et sourcés par le candidat.

- **Retailleau, immigration** : la ligne de moyens (+2,4 Md€) est ramenée à 0. Le livret de novembre 2026 (p. 54-55) annonce « 10 milliards d'euros d'économies nettes par an à l'horizon 2032 - une fois intégralement payé le réarmement » (moyens portés de 1,6 à environ 4 Md€) : phrase relue dans le texte du PDF.
- **Retailleau, impôts de production** : ventilation officielle (C3S 5,3, CVAE 4,3, part industrielle de la CFE 1,9) ; la CFE n'est plus supprimée en entier (23 %). Nouvelle ligne « forfait social » (−2,8 Md€, à calculer). Le test du total de la fiche 14 tient compte de l'écart d'arrondi (14,3 au lieu de « près de 15 »).
- **Retailleau, IS à 20 %** : ligne désactivée, note mise à jour (aucune source du candidat ; son site compte au contraire 4 Md€ de hausse d'IS).
- **RN, décote** : 2,5 % par trimestre manquant, plafond 50 % (marinelepen.com, 24/11/2026), réglée dans le module retraites ; la ligne « paramètres » est ramenée à 0, chiffre du RN (2,7 Md€) gardé en annonce. Le module en tire ≈ 1,3 Md€.
- **Attal, droit au brut** : nouvelle ligne, CSG supprimée sur les salaires jusqu'à 3 000 € bruts, ≈ 40 Md€ (livret du 2/12/2026, p. 16-17), reconstituée par −3,3 points de CSG sur les revenus d'activité. Son financement fait partie des 150 Md€ d'économies, encore désactivés faute de ventilation intégrée : la dette d'Attal monte nettement en attendant.
- **Attal, enseignants** : +2,5 Md€ par an (livret, p. 13), montant fixé ; les 4 Md€ d'économies démographiques qui les financent ne sont pas ajoutés.
- **LFI, plan outre-mer** : 2 Md€ par an (melenchon2027.fr, 10/12/2026), montant fixé.

Dette 2050 (central), avant → après : Attal 215,4 → 265,0 % ; LFI 278,9 → 281,6 % ; Retailleau 139,0 → 134,8 % ; RN 231,4 → 231,0 %. 455 tests verts.

## 21/12/2026 — Attal : ventilation des 150 Md€ d'économies

Le livret du 2/12/2026 (p. 20-21) détaille les 150 Md€ en 17 lignes : 20 Md€ « dès l'été 2027 », 32 Md€ au budget 2028, 98 Md€ de « réformes structurelles (économies cumulées sur la période 2029-2032) ». L'enveloppe désactivée (« non ventilée ») est remplacée par ces lignes, toutes actives et sourcées par la page 21.

- **Lecture retenue** : 150 Md€ = niveau d'économies atteint en 2032 (20 + 32 + 98, « total effort quinquennat »), chaque bloc gardant son niveau ensuite. Montants en euros de l'année du bloc (2027, 2028, 2032). Montée en charge : 1 an, 2 ans et 6 ans à partir de 2027, faute de date de début dans le moteur, donc un peu trop tôt pour les deux derniers blocs (noté sur les lignes).
- **Montant fixé** (gel de crédits) : gel des enveloppes 2027 (17) et année blanche de l'État et de ses opérateurs (10).
- **Non calculable** (objectif sans levier) : arrêts maladie et transports sanitaires (3 + 3), efficacité de la santé (5 + 15), dépense locale (5), train de vie de l'État (22), dépenses sociales (16), mille-feuille (12), fraudes (8, tout en dépense faute de partage), durée du travail (5), taux d'emploi (5).
- **Lignes existantes** : l'assurance chômage passe de 5 à 13 Md€ (1 en 2028 et 12 sur 2029-2032 ; la page 17 ne cite que 5 Md€, la part qui finance le droit au brut). L'année blanche reste calculée par le module d'indexation des retraites (≈ 7,4 Md€) avec l'annonce de 8 Md€ pour toutes les prestations : rien n'est ajouté pour les autres prestations. Les 100 000 postes restent calculés, avec l'annonce de 3 Md€.
- Le financement du droit au brut (p. 17 : gel de l'État 15, mille-feuille 7 à 10, chômage 5, gel des prestations 5 à 10) est inclus dans ces 150 Md€ : il n'est pas ajouté à part.

Dette 2050 (central) d'Attal : 265,0 → 163,5 % du PIB. Les économies non calculables gardent la part de réalisation des hypothèses. 455 tests verts.

## 21/12/2026 — Veille des programmes, lot 2 (fort impact, mesures rendues calculables)

Un sous-agent par candidat, qui modifie seulement le fichier de son candidat ; leviers de module et tests ajoutés ensuite. Sources relues par les agents (pages et PDF du candidat, rapports publics), dates et pages dans les notes des lignes.

**Moteur**
- `cotisation-salaires` : levier « assiette » (tout le salaire, ou dans la limite du plafond de la Sécurité sociale : 83 % de la masse salariale, COR 2016, à vérifier pour 2025).
- `droits-succession` : levier « successions en ligne directe exonérées » (53 % des droits de succession, Cour des comptes 2024, annexe 7, données 2018 du Trésor).
- Champ `montantEstime` : un montant saisi calculé par le simulateur, et non par le candidat, n'est plus repris comme montant annoncé.

**Programmes**
- **Attal** : défense à 3 % du PIB en 2032 et 3,5 % en 2035 (livret p. 29), écart à la référence lu au sens OTAN (2,05 % en 2025), +43,4 Md€ de 2025 en 2035 (montant estimé). Chômage : les réglages publiés (8 mois d'affiliation, 15 mois au plus, décret de 2024 abandonné) rapporteraient 3 à 5 Md€ selon le CAE (note 90), contre 13 annoncés ; ligne inchangée, levier « période de référence » à créer.
- **PS** : simulateur de campagne monsalaire.glucks2027.fr. SMIC brut +7,5 % au 1/9/2027 (calculé) ; la baisse de CSG ne fait qu'≈ 84 € au SMIC, pas de double compte. Barème de CSG par tranche de SMIC noté, ligne toujours reconstituée (15 Md€). Enseignants : 6 Md€/an (à calculer, Polradar d'après franceinfo, à vérifier).
- **RN** : contribution à l'UE (à calculer : PSR-UE 2027 30,9 Md€, retours 16,4 Md€, Sénat), outre-mer (≈ 3 Md€ cumulés d'ici 2032, cohérent avec la ligne), nouvelle ligne non chiffrée pour la capitalisation (12 Md€/an pris sur PEEC, FNAL et formation : jusqu'à 12 Md€ de recettes publiques en moins si le fonds est hors des administrations publiques). Aucun montant changé.
- **LFI** : garantie d'autonomie libellée « volet jeunes » (le budget ne chiffre que lui) ; AAH au SMIC (≈ 10 Md€) et ASPA au seuil de pauvreté (≈ 2,7 Md€ au moins) ajoutées désactivées, hors budget publié ; 100 % Sécu non chiffré (les frais de gestion économisés ne sont pas du solde public) ; pôle bancaire : 200 Md€/an hors administrations publiques.
- **Lisnard** : suppression des droits de succession en ligne directe (calculée, −8,5 Md€), de l'IFI (module patrimoine, −2,3 Md€) et des droits de mutation (−16,7 Md€, OFGL, montant estimé, lecture à vérifier) ; enseignants +2 Md€ et handicap +1 Md€ (montants fixés).
- **Philippe** : enseignants +20 % (calculé, coût unitaire × effectif, ≈ 6,7 Md€) ; RSA −30 % d'allocataires (−3,7 Md€, montant estimé, non calculable) ; allocation de 350 € dès le premier enfant et heures au-delà de 35 h non chiffrées ; carence privée sans effet direct sur le solde.
- **Retailleau** : cotisation de 1 % sous plafond (calculée, ≈ 6,1 Md€) ; RIA à calculer (barème publié, précalcul OpenFisca nécessaire).

Dette 2050 (central), avant → après : Attal 163,5 → 202,8 % ; Lisnard 248,7 → 290,8 % ; PS 224,3 → 232,9 % ; Philippe 194,3 → 198,2 % ; Retailleau 134,8 → 135,9 % ; LFI 281,6 et RN 231,0 inchangés. 458 tests verts.

## 22/12/2026 — Module « annulation ou gel de la dette » ; position de LFI

**Moteur** : une mesure peut désormais agir sur la dette elle-même (`Effects.dette`) : dette annulée (par l'ajustement stock-flux), dette sans intérêt (perpétuelle à taux nul), prime de risque sur les nouvelles émissions, dette annulée à la Banque de France qui reste comptée pour la prime de risque liée à la dette. Le taux de la dette qui porte intérêt (`tauxPorteur`) est séparé du taux apparent affiché (intérêts / dette totale), pour que l'identité de la dette reste vraie.

**Module `dette-annulation`** : forme (annulation ou perpétuelle à taux nul), cible (titres de la Banque de France, ou toute la dette avec décote), part, année, encours (488 Md€ au 30/06/2026, Banque de France), retour vers l'État des intérêts de la Banque de France (100 %, rapport Arthuis), prime de crédibilité (0,5 point sur 5 ans, illustration BNP Paribas) et, pour une décote sur toute la dette, prime de Cruces et Trebesch. Sources dans `_assiettes.ts` (`DETTE_BANQUE_DE_FRANCE`, `PRIME_DEFAUT`).

Évaluation sur la référence (dette 2050 : 229,1 % du PIB) :
- gel de toute la dette de la Banque de France, prime 0,5 sur 5 ans : 2032 +0,9 pt, 2050 +3,6 pt (−23 Md€ de solde en 2050) ; sans prime : ≈ 0 ;
- même chose avec retour 0 % (la Banque de France ne reversait rien) : 2050 −19 pt ;
- annulation : −15,4 pt l'année de l'opération, puis l'écart s'efface (2050 : −4,1 pt avec la prime, −8,2 sans) ;
- décote de 20 % sur toute la dette : −23 pt en 2027, −39 pt en 2050, hors pertes des créanciers.

**LFI** (recherche du 22/12/2026) : LFI vise la seule dette détenue par la banque centrale, convertie en dette perpétuelle à taux nul (proposition de résolution n° 2914 de 2020, Avenir en commun 2022 p. 97, programme 2027 selon LCP) ; annulation dans l'amendement I-1047 de 2025 (« les 25 % ») et certains discours de 2026. LFI cite 18 % de la dette ; la Banque de France en détient ≈ 13,6 %. Absent du budget 2027 de LFI. Nouvelle ligne `lfi27-dette-bce` (gel, calculée) : dette 2050 de LFI 281,6 → 285,9 % (prime de crédibilité). 464 tests verts.

## 22/12/2026 — Sources des niches fiscales

Vérification des chiffres d'une vidéo militante sur les niches (agent, sources lues) et reprise des sources du module `niches-fiscales` :
- total de 88,3 Md€ retrouvé : prévision 2026 du PLF 2026 dans la nouvelle convention TVA (100,9 − (25,01 − 12,36), Cour des comptes, NEB 2026 « Dépenses fiscales », tableau n° 3 et note 10) ; les 105,6 Md€ sont le coût 2025 dans l'ancienne convention ;
- montants des sept niches nommées sourcés sur le tableau n° 11 de la même note (coûts 2026) : crédit d'impôt recherche 8,1 → 8,0 Md€, pacte Dutreil 4,5 → 4,0 Md€ (réévalué après le rapport de la Cour de novembre 2025 : 5 Md€ en 2024, 4 Md€ en 2025 et 2026) ; le bloc « autres » passe de 47,65 à 48,25 Md€ ;
- à vérifier : TVA réduite sur les travaux (4,6 Md€) et en restauration (4,2 Md€) ; le PLF 2026 ne compte plus que la part de l'État (2,47 et 2,28 Md€).

Hors module, pour mémoire (non ajoutés) : niche Copé 7,1 Md€ par an en moyenne 2019-2024 (Cour des comptes, juin 2026, coût théorique, hors liste des dépenses fiscales ; la Cour recommande de la garder) ; apport-cession : 23,5 Md€ de plus-values placées en report en 2023 par 84 foyers (note CPO de septembre 2026), un montant de plus-values et non d'impôt : la fin de l'effacement à la transmission rapporterait 0,5 Md€ en 2027 (PLF 2027).

Dette 2050 (central) : LFI 285,9 → 285,6 % (sa ligne niches est reconstituée sur le bloc « autres »).

## 23/12/2026 — Fichiers de données téléchargés, sur le site

L'onglet « Méthode & sources » liste désormais le manifeste des téléchargements (`sources/manifeste.json`) : 76 fichiers et réponses d'API lus par les scripts d'import, regroupés par producteur (Insee, OFGL, Eurostat, DGFiP…), avec lien, date de lecture, taille et empreinte SHA-256 (composant `FichiersSources`, test `fichiers-sources.test.ts` : chaque entrée est complète et chaque site a un nom de producteur). Le stock INPI n'apparaît que par sa mention ; aucune donnée individuelle n'est publiée.
