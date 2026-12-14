# Vérification ligne par ligne des montants non calculés : Retailleau, RN, PS et LFI (13/12/2026)

But : pour chaque ligne non calculée (montant fixe saisi tel quel), dire si un paramètre publié permet de la calculer, si elle est floue, juridiquement fragile, sans effet sur le déficit, ou mal encodée dans le simulateur. Les corrections appliquées sont décrites à la fin de chaque partie.

Catégories :
- **V** : vérifiable, l'assiette ou le paramètre est publié, un module peut la calculer.
- **D** : détaillée par le candidat (sous-lignes chiffrées avec une base), mais pas calculable telle quelle.
- **F** : floue, aucun mode opératoire.
- **J** : juridiquement fragile (Constitution, droit européen, unanimité).
- **S** : sans effet sur le déficit au sens de Maastricht, ou double compte avec le moteur.
- **E** : erreur ou approximation d'encodage dans le simulateur, à corriger.

Les catégories F, J et S reprennent la grille de l'Institut de l'Entreprise pour le RN (A plausible, B sans mode opératoire, C juridiquement fragile, D sans effet sur le déficit). L'Institut de l'Entreprise est un think tank patronal, La Grande Conversation un média engagé contre les extrêmes : leurs chiffres sont sourcés, leurs conclusions orientées.

## Retailleau

### Ce qui est réglé
- **Les 197 Md€ sont un niveau annuel en 2032**, pas un cumul. Le site du candidat dit « 197 Md€ d'économies en 2032 » et la fiche 2 donne la montée : 12 (2027), 58, 95, 131, 169, 197 (2032). L'AFP (France 24) écrivait « cumulées » : c'est faux. Le simulateur lit déjà un niveau annuel.
- **La source qui fait foi existe** : les fiches presse du 12/10/2026 détaillent chaque bloc en sous-lignes, avec une base pour chacune. Beaucoup de lignes « non calculées » sont donc en fait détaillées.

### Tableau

| Ligne du simulateur | Montant 2032 | Cat. | Ce que disent les sources | Proposition |
|---|---|---|---|---|
| lr27-retraites-autres « non détaillées » | −30 | **E**, D | Fiche 6 : réserves placées à long terme 7,5 ; alignement sur l'Agirc-Arrco 7,2 ; cotisation dédiée de 1 % du brut 6,0 (masse salariale privée ≈ 600 Md€) ; RAFP doublée sur les primes 4,3 ; fin des régimes spéciaux 3,0 ; fraude et gestion 2,0 | Le libellé est faux. Découper en 6 lignes. La cotisation de 1 % est calculable (V). La moitié employeur de la RAFP est un transfert interne aux administrations (S). Les 7,5 Md€ de produits financiers supposent ≈ 180 Md€ de réserves à 4,2 % : seul le surplus de rendement par rapport à aujourd'hui compte (F). |
| lr27-retraites-param (calculé) | −4,5 (coût) contre +12 annoncés | **E** | Fiche 6 : « aucun départ avant 63 ans hors handicap, invalidité et incapacité » ; taux plein à 65 ans indexé sur l'espérance de vie. Europe 1 (23/09, sous-titres) disait au contraire que les carrières longues étaient maintenues par accords de branche. | Le module garde les départs anticipés deux ans avant l'âge légal. Avec `ecartAnticipes = 0` (version écrite, la plus récente), le calcul doit se rapprocher des 12 Md€. L'indexation sur l'espérance de vie n'est pas modélisée. |
| lr27-perimetre-dispositifs / -politiques / -prive | −14 / −13 / −5 | D | Fiche 4 : immobilier, achats, SI 5 ; formation 6 (Dares : 56,6 Md€) ; énergies intermittentes 4 (programme 345 : 6,6 Md€) ; immigration volet État 3 ; coopération 3,5 ; culture et médias 2,6 (audiovisuel ≈ 4 Md€) ; MaPrimeRénov' 2 ; emploi jeunesse 1 ; niches et zonages 4,9 | Découper. Coopération, audiovisuel, MaPrimeRénov', formation et énergies : V (budgets connus, part supprimée calculable). Immobilier et « autres » : F. |
| lr27-immigration-eco | −10 | **E**, J | Fiche 9 : 10 au total = 7 social + 3 État. Les 3 « État » sont déjà dans la fiche 4 (ligne périmètre). Détail : prestations après 5 ans 3,6 (révision constitutionnelle) ; familial 1,5 ; étudiants 1,5 ; asile 0,9 ; AME 0,7 ; titres 0,5 ; hébergement 0,5 ; MNA et contentieux 0,8 (bases : OID) | **Double compte de 3 Md€** : ramener à −7. Prestations après 5 ans : J. AME : V (1,3 Md€ dans la base). |
| lr27-base-zero | −11,5 | F | Fiche 3 : « revues de dépenses IGF-IGAS 2023-2025 », aucun programme nommé | Laisser non calculé, marquer « intention ». |
| lr27-agences | −7,5 | F | Fiche 3 : structures 4 + concours recentrés 3,5. Metahodos : les travaux du Sénat identifiaient beaucoup moins. | Intention. |
| lr27-contrats | −5 | D | Fiche 3 : fonctions support des opérateurs | Intention. |
| lr27-doublons | −4 | F | Fiche 3 : rapport Ravignon 2024 | Intention. |
| lr27-absenteisme | −3 | V | Fiche 3 : trois jours de carence dans la fonction publique (Cour des comptes 2023) | Passer par le module arrêts maladie (jours de carence des agents publics). |
| lr27-fraudes | −8 | D, F | Fiche 5 : gel des avoirs 2,7 ; IA 1,6 ; aides publiques 0,7 ; associations 3 × 1,0 (revue IGF-IGÉSR, scénario 3). Pour comparaison, le CAE chiffre l'ensemble de la lutte contre la fraude à ≈ 4,1 Md€. | Associations : V (scénario publié). Fraude fiscale : F. |
| (absent) fraude sociale | 4 | **E** ? | Fiche 10 : 4 Md€ (prestations 2,7, travail dissimulé 1,6, −0,3 compté avec les retraites). Total du volet social : 42 + 4 + 30 + 7 + 4 + 4 = 91. | Aucune ligne correspondante trouvée dans le programme saisi : à vérifier. |
| lr27-arrets-maladie | −4 | V | Fiche 7 : réexamen à 3 et 6 mois 1,7 ; prescripteurs 1,0 ; plafonds 0,7 ; jour de carence d'ordre public dans le privé 0,6 | Passer par le module arrêts maladie (IJ 12,1 Md€). |
| lr27-gestion-secu | −4 | D | Fiche 11 : fusion des caisses 1,5 ; un départ sur deux non remplacé 1,1 (118 000 agents) ; régimes 0,4 ; outils 1,0 | Non-remplacement : V. Reste : intention. |
| lr27-chomage-autres | −9,6 | D | Fiche 8 : assurance chômage 14 au total, dont règles de 2024 (déjà calculées, 4,5) | Ruptures conventionnelles et frontaliers : chiffrages du CAE à rechercher (module assurance chômage). |
| lr27-travail-reste | −5,9 | **S** | = gain mécanique d'IS de 4 (15 Md€ de baisse de cotisations patronales × 25 %) + revenu d'incitation à l'activité 2 | Les 4 Md€ sont un effet de second tour de la baisse de cotisations : à retirer des économies, ou à traiter par le moteur. |
| lr27-heures-sup | −10 | **E**, V | Fiche 14 : « autofinancé ». Livret Travail (01/2026) : 4 Md€ sur les heures supplémentaires existantes + 6 Md€ si les autres salariés en faisaient autant. OFCE 2017 : 2,6 à 3 Md€ ; TEPA : 4,9 Md€. | Le coût statique est ≈ 4 Md€ : les heures nouvelles ne font pas perdre de recette. Le simulateur surestime le coût d'environ 6 Md€. |
| lr27-menages-autres | −11 | **E**, D | Fiche 14 : ménages 21 = cotisations salariales 15 + familles et transmission 3 + relais MaPrimeRénov' et TVA sur les CEE 3. Les heures supplémentaires (10) et la fin des CEE (4) s'ajoutent, « autofinancées ». | L'encodage a mis les heures sup dans les 21. Corriger : ménages −21, heures sup −4. La fin des CEE n'a pas d'effet budgétaire (mécanisme hors administrations publiques). |
| lr27-ia-budget, lr27-immigration, lr27-cpf | −1 / −2,4 / −1 | D | Montants publiés par le candidat | Garder. |
| lr27-aides-70-smic (calculé) | +3,1 contre +10 annoncés | — | OpenFisca : 3,1 Md€ | Garder le calcul. |

**Effet net des corrections Retailleau** (ordre de grandeur, à confirmer en simulant) :
- immigration : +3 de moins en économies (double compte) ;
- IS de second tour : −4 ;
- heures sup : +6 (moins de coût) ;
- ménages : −10 (plus de baisses) ;
- retraites paramétriques : jusqu'à +16 si l'absence de départ anticipé est confirmée ;
- fraude sociale : +4 si elle manque vraiment.

## RN

### Ce qui est réglé
- **Les 140 Md€ sont un niveau annuel en 2032** par rapport à 2026 : « 140 milliards d'euros nets d'économie en 2032 par rapport à 2026 » (Marine Le Pen, 06/10/2026, extrait diffusé sur franceinfo, sous-titres YouTube).
- **L'encodage du simulateur prend la colonne 2027 de l'annexe et la garde constante.** La trajectoire jusqu'en 2031 n'existe que sous forme d'enveloppes par thème, désactivées par défaut (rn27-2031-*). Conséquence : certaines lignes sont fausses dans les deux sens (tableau ci-dessous).
- L'annexe RN n'a pas de couche texte. Les montants 2031 viennent de la note de l'Institut de l'Entreprise, qui l'a retranscrite. Elle classe 80 % du financement 2031 en B, C ou D et retrouve 7,5 Md€ d'amélioration nette crédible en 2031 au lieu de 141,7.

### Tableau (lignes classées par poids)

| Ligne du simulateur | 2027 → 2031 (RN) | Cat. | Ce que disent les sources | Proposition |
|---|---|---|---|---|
| Taxe sur les rachats d'actions | 11,35 → 0,34 | **E**, F | Le RN lui-même : 11,35 en 2027 puis 0,34 par an. Rachats du CAC 40 : 34,8 Md€ en 2025 (IDEP), ≈ 30 Md€ pour le SBF 120 (Bersingéco). Il faudrait donc taxer un tiers des montants. La taxe américaine de 1 % a fait baisser les rachats de 25 %. La taxe française de 2026 a eu un rendement « décevant » et a été suspendue (rapport de l'Assemblée). | **Le simulateur la garde à 11,35 chaque année** : en faire une recette ponctuelle 2027, puis 0,34. Elle est calculable sur l'assiette des rachats, avec une élasticité. |
| Baisse de la contribution à l'UE | 8,9 → 13,1 | J | Décision ressources propres : unanimité. Contribution nette ≈ 9 Md€ ; prélèvement 2027 de 31,2 Md€ (Cour des comptes). Bardella à Politico : « réduite de moitié » (la contribution nette), soit ≈ 4,5 Md€. | Le candidat contredit sa propre annexe. Proposer 4,5 (sa déclaration) avec le marquage J. |
| Rebudgétisation des CEE | 8,0 | **S** | Les CEE sont hors administrations publiques. Les reprendre au budget ne rapporte que si l'on supprime les aides, ce qui revient à créer un prélèvement sur les factures (IDEP, La Grande Conversation). | Mettre à 0, ou en faire un prélèvement nouveau associé à la suppression des aides. Même chose pour le biogaz (1,3). |
| Prestations réservées après 5 ans d'emploi | 7,5 → 12,2 | J | Égalité, CEDH, directive 2003/109/CE | Garder, marquer J. Les données DREES et CNAF par nationalité permettraient un calcul. |
| Prix national de l'électricité | 5,6 → 9,3 | F | Compté comme une baisse de dépenses, sans mécanisme décrit | Intention, marquer F. |
| MaPrimeRénov' remplacé par « 100 % Rénov' » | 5,1 | V | Budget du programme 174 connu | Vérifier que l'économie ne dépasse pas l'enveloppe actuelle. |
| TICPE ramenée au niveau de 2017 | −3,9 (2027 seulement dans l'annexe) | V | Coût réel : 3,9 Md€ par an sur toute la période (IDEP) | Le simulateur la garde permanente, ce qui est juste. Calculable par les taux et les volumes. |
| TVA à 0 % sur 100 produits | −3,5 | V | Répercussion sur les prix incertaine (Benzarti et Carloni, 2019) | Calculable par la consommation. |
| Bons du Trésor à intérêt précompté | 4,2 | **S** | Aucun effet en comptabilité nationale (intérêts en droits constatés) | Mettre à 0. |
| IS assis sur le chiffre d'affaires | 3,75 → 7,5 | F | Assiette nouvelle, conventions fiscales | Intention. |
| Écrêtement de la TVA des collectivités | 3,4 | **S** | Transfert entre administrations publiques, neutre tant que les collectivités ne baissent pas leurs dépenses | Passer par le module collectivités (seule la part non compensée compte). |
| Coûts hospitaliers, ALD, dépenses indues | 3,2 / 3,0 / 2,2 → 8,3 / … / 9,5 | F | Aucune mesure détaillée | Intention. |
| Agences et opérateurs | 3,4 → 10,1 | F | Le périmètre comprend les universités | Intention. |
| Hausse de la cotisation employeur CNRACL | 1 → 3,2 | **S** | Transfert entre administrations publiques | Mettre à 0. |
| Économie sur le coût de la dette | 1,3 → 3,0 | **S** | Double compte avec la charge d'intérêts calculée par le moteur | Mettre à 0. |
| Retour de TVA lié à la baisse des « dépenses contraintes » | 2,6 | **S** | Effet de second tour | Le moteur macro le calcule déjà : mettre à 0. |
| TVA prélevée à la source | −0,1 → 18 | F | Dépasse l'écart de TVA total (12,1 Md€ en 2023, Commission européenne). CAE : ≈ 0,5 Md€. | Seulement dans l'enveloppe 2031. Plafonner au CAE si on la garde. |
| Taxe de 14 % sur les transferts vers les pays tiers | 1,9 | V, F | Assiette implicite de 13,7 Md€ non documentée ; pas d'effet de comportement | Calculable avec une assiette de la Banque de France et une élasticité. |
| Frais de scolarité des étudiants étrangers | 1,1 | V | ≈ 110 000 étudiants payants, soit ≈ 10 000 € de plus chacun | Calculable, avec une baisse d'effectifs. |
| Taxe de 1 000 € par an sur l'embauche d'un salarié extra-européen | 1,0 | V | Mésange : 12 500 à 25 000 emplois détruits par Md€ de coût du travail | Calculable, avec l'effet emploi (module structurel). |
| Retraite à 62 ans + plancher (calculé) | −18 contre −12,8 annoncés | — | Institut Montaigne : 26,5 Md€ (version 2022), 34,7 Md€ (version 2024) | Déjà calculé. |
| Décote modifiée | 2,7 | D | Taux non publié ; même doublée, la décote rapporte 1,3 Md€ | Déjà documenté. |
| « Réparation du système de retraite » | 3 → 15 | F | Aucune mesure décrite (La Grande Conversation, IDEP) | Seulement dans l'enveloppe 2031. Intention. |

Les quelque 65 lignes restantes (moins de 1,7 Md€ chacune, ≈ 30 % du poids) n'ont pas été vérifiées une à une.

**Effet net des corrections RN sur la colonne 2027 permanente** (ordre de grandeur) :
- rachats : −11 à partir de 2028 ;
- CEE et biogaz : −8,3 ;
- bons précomptés : −4,2 ;
- dette : −1,3 ;
- CNRACL : −1 ;
- retour de TVA : −2,6 ;
- écrêtement de TVA : −3,4 (sauf baisse de dépenses locales) ;
- UE : −4,4 si l'on retient la déclaration de Bardella.

Soit **environ −36 Md€ par an** sur ce que le simulateur crédite au RN aujourd'hui, avant tout jugement sur les lignes floues.

## Méthode et limites
- Sous-titres YouTube récupérés avec yt-dlp dans un conteneur Python (script dans le scratchpad, non versionné). Utiles pour Retailleau (Europe 1, 23/09/2026) ; pour le RN, les vidéos trouvées sont surtout des commentaires de journalistes.
- Europe 1 renvoie une erreur 403 aux requêtes automatiques : la citation de Bardella sur la contribution européenne vient du résumé de recherche, pas de la page.
- Les ordres de grandeur « effet net » ne sont pas simulés : ils additionnent les montants bruts, avant taux de réalisation et rétroactions.

## Sources
- Retailleau, fiches presse « Rétablir l'ordre dans les comptes publics » (12/10/2026) : https://www.avecretailleau.fr/api/media/file/20261011_Fiches_presse_comptes_publics_mise_en_page%20(1).pdf
- Retailleau, page trajectoire : https://avecretailleau.fr/projet/mesure/la-trajectoire-financiere-du-projet-197-md-dont-146-md-pour
- Les Républicains, présentation « Travail gagnant » (01/2026) : https://republicains.fr/wp-content/uploads/2026/01/Slide-presentation-Travail-gagnant-07-01-26.pdf
- Europe 1, reportage du 23/09/2026 sur la réforme des retraites de Retailleau (YouTube, sous-titres) : https://www.youtube.com/watch?v=Q-66eF6oXyI
- Metahodos, « Économiser 197 milliards d'ici 2032 » : https://metahodos.fr/2026/11/18/economiser-197-milliards-divi-2032/
- OFCE, Policy brief n° 23 (2017), heures supplémentaires : https://www.ofce.sciences-po.fr/pdf/pbrief/2017/pbrief23.pdf
- Institut de l'Entreprise, « Contre-budget du RN : 140 milliards affichés, moins de 10 milliards crédibles » : https://www.institut-entreprise.fr/wp-content/uploads/2026/10/Analyse-primaire-contre-budget-RN-Note-de-contexte-IDEP.pdf
- Bersingéco, « RN : la règle d'or est en toc » (06/10/2026) : https://img1.wsimg.com/blobby/go/65161c13-9a53-4a2b-b14f-eb8b783e98e3/downloads/a704fe07-0739-401f-8639-b56097dd6b31/Bersing%C3%A9co%20-%20Contre_budget_RN%20-%206%20octobre%2026.pdf?ver=1791289076377
- La Grande Conversation, « RN : les mauvais comptes d'un budget dopé à l'IA » : https://www.lagrandeconversation.com/politique/rn-les-mauvais-comptes-dun-budget-dope-a-lia/
- Assemblée nationale, rapport d'information n° 3189 (taxe sur les rachats d'actions) : https://www.assemblee-nationale.fr/dyn/17/rapports/cion_fin/l17b3189_rapport-information.pdf
- Public Sénat, pistes budgétaires du RN : https://www.publicsenat.fr/actualites/economie/vote-de-confiance-quelles-sont-les-pistes-budgetaires-du-rn
- Public Sénat, réforme des retraites du RN (17/11/2026) : https://www.publicsenat.fr/actualites/politique/presidentielle-2027-que-contient-la-reforme-des-retraites-presentee-par-marine-le-pen
- franceinfo, débat du 06/10/2026 sur le contre-budget (YouTube, sous-titres) : https://www.youtube.com/watch?v=F5fE_EvEHTo

## Corrections appliquées (13/12/2026)
Seules les lignes E et S ont été corrigées ; les lignes floues ou juridiquement fragiles restent non calculées.

**Retailleau** (`retailleau-2027.json`)
- Les « 30 Md€ de retraites non détaillés » deviennent 6 lignes (fiche 6). La part employeur du RAFP doublé (2,15 Md€) n'est pas retenue : c'est un transfert interne.
- Réforme d'âge : `ecartAnticipes = 0` (aucun départ avant 63 ans). Le calcul passe d'un coût de 4,5 Md€ à une économie de 2,4 Md€ en 2031, encore loin des 12 Md€ annoncés pour 2032. Il manque l'indexation sur l'espérance de vie et peut-être un écart de méthode avec le modèle Prisme.
- Immigration ramenée de 10 à 7 Md€ (double compte).
- Le reste du thème Travail ne garde que le RIA (2 Md€) ; le gain d'IS de second tour (4 Md€) est retiré.
- Heures supplémentaires : coût de 4 Md€ au lieu de 10.
- Ménages : 21 Md€ de baisses au lieu de 11.
- Ajout de la fraude sociale (4 Md€, fiche 10). Le total annoncé boucle désormais à 197 Md€ (test `assiettes.test.ts`).

**RN** (`rn-2027.json`)
- Rachats d'actions : 11,01 Md€ ponctuels en 2027 + 0,34 Md€ permanents, au lieu de 11,35 Md€ chaque année.
- Ramenées à 0, avec le montant de l'annexe conservé comme « annoncé » : CEE (8), biogaz (0,25), bons précomptés (4,2), économie sur la dette (1,3), cotisation CNRACL (1), retour de TVA (2,64), écrêtement de la TVA des collectivités (3,4).
- La contribution à l'UE n'est pas modifiée : la déclaration de Bardella (« réduite de moitié ») n'a pas pu être lue à la source.

**Effet, jeu central, dette 2050 par rapport à la référence** : RN −29,5 → −4,8 points ; Retailleau −75,9 → −74,7 points.

## Lignes vérifiables passées en calcul (13/12/2026)
Trois nouveaux modules, chacun sur une assiette sourcée (`_assiettes.ts`), testés dans `leviers.test.ts`.

| Ligne | Module | Annoncé | Calculé | Lecture |
|---|---|---|---|---|
| RN, TICPE au niveau de 2017 | `ticpe-carburants` : tarifs 2017 contre tarifs actuels × livraisons 2025 (Ufip), TVA sur la part des ménages | −3,9 | −2,8 | Coût réel plus faible, mais permanent (l'annexe ne le chiffre qu'en 2027). Majorant : les volumes ne réagissent pas au prix et les transporteurs déjà remboursés sont comptés. |
| RN, taxe de 14 % sur les transferts vers les pays tiers | `taxe-transferts` : 14 % × 11,2 Md€ d'envois de fonds (Banque de France, 2020) × (1 − 30 % d'évitement) | +1,9 | +1,1 | Le RN suppose une assiette de 13,7 Md€ sans réaction. Évitement et part des pays tiers sont des hypothèses réglables. |
| Retailleau, cotisation dédiée de 1 % | `cotisation-salaires` : 1 % × 739 Md€ de masse salariale privée (Urssaf) | +6,0 | +7,4 en régime plein (6,2 en 2031, montée en charge) | Le candidat sous-estime l'assiette (600 Md€). N'améliore le solde que si les fonds restent publics. |
| Retailleau, absentéisme dans la fonction publique | `arrets-maladie` : trois jours de carence | +3,0 | +0,3 | Seule la carence est chiffrable (inspections générales : 289 M€). Les « autorisations d'absence » ne sont pas détaillées. |

Effet, jeu central, dette 2050 par rapport à la référence : RN −4,8 → −5,5 points ; Retailleau −74,7 → −75,1 points. Part non calculée : RN 72 → 69 % ; Retailleau 66 → 62 %.

Lignes « V » non converties, faute de paramètre ou de donnée publiée :
- **TVA à 0 % sur 100 produits (RN)** : la liste des produits n'est pas publiée.
- **Frais de scolarité des étudiants étrangers (RN)** : le montant de la hausse n'est pas publié.
- **Taxe de 1 000 € par embauche d'un salarié extra-européen (RN)** : pas trouvé de décompte officiel des salariés de nationalité extra-européenne.
- **Arrêts maladie (Retailleau)** : réexamens et plafonds de prescription n'ont pas d'assiette publiée. Seul le jour de carence d'ordre public dans le privé (0,6 Md€) serait chiffrable, mais le module ne couvre pas encore le privé.
- **Lignes de périmètre (coopération, audiovisuel, MaPrimeRénov', formation)** : ce sont des baisses de budgets connus, déjà rapportées à leur assiette par l'onglet de vraisemblance.

## PS / Place publique (Glucksmann) — 13/12/2026

### Ce qui est réglé
- **Il n'existe pas de tableau budgétaire d'ensemble.** Le candidat a publié un livret « révolution écologique » (09/11/2026) ; le reste vient de la presse. L'Essentiel de l'Éco le note : « Il n'a toujours pas publié de tableau budgétaire reliant l'ensemble des dépenses, des recettes et des économies. »
- **Les paramètres de la contribution exceptionnelle (CEPIC) sont publiés** : 5 % des patrimoines de plus de 100 M€, une seule année (Public Sénat, Il Foglio). Elle remplace la taxe Zucman, que Glucksmann soutenait auparavant.
- **La réforme des héritages est décrite** : taux marginal de 45 % à 50 % au-delà de 2 M€ en ligne directe, réforme du pacte Dutreil, fin de la purge des plus-values latentes au décès. 15 Md€ selon l'équipe de campagne, affectés à la baisse des prélèvements sur les salaires jusqu'à 3 SMIC.
- **Objectif affiché : « stabilisation de la dette à l'horizon 2032 ».** Avec les lignes chiffrables, le simulateur ne la retrouve pas (voir l'effet plus bas). L'écart vient surtout des 200 Md€ supposés entièrement nouveaux.

### Tableau

| Ligne du simulateur | Montant | Cat. | Ce que disent les sources | Proposition |
|---|---|---|---|---|
| ps27-transition | −40/an pendant 5 ans | D, F | Livret : « 200 milliards d'euros d'argent public » sur le quinquennat. Public Sénat : engagés par État, collectivités et Sécurité sociale. Le livret y range le chèque énergie (500 € × 6 M + 200 € × 10 M ≈ 5 Md€), le leasing social (1 M voitures), 1 M de pompes à chaleur, le pass mobilité jeunes. | Garder non calculé. Calendrier et part nouvelle non publiés : c'est la ligne qui pèse le plus. Ne pas ajouter le chèque énergie à part (double compte). |
| ps27-contrib-exc | +50 annoncé, une fois | **E** → V | 5 % au-delà de 100 M€, une seule année. | Paramètres publiés (taux 5 %) au lieu de 3,6 % reconstitué. 69 Md€ bruts ; 34,5 Md€ avec 50 % d'évitement (défaut du module). Les 50 Md€ supposent ≈ 28 % d'évitement. |
| ps27-zucman (désactivée) | 20 | S | Remplacée par la CEPIC (Il Foglio, 25/11/2026). | Laisser désactivée, source mise à jour. |
| ps27-heritage | +15 | D | Barème (50 % au-delà de 2 M€), Dutreil, plus-values latentes. Chiffrage de campagne non certifié. | Garder la reconstitution (taux effectif de 28 % sur le 1 % qui hérite le plus). Le module ne sait pas appliquer un barème ; la hausse de la seule tranche haute rapporterait peu, l'essentiel doit venir de Dutreil et des plus-values (à vérifier). |
| ps27-csg | −15 | J (modélisation) | « Réduire les prélèvements sur les salaires jusqu'à trois fois le Smic. » Instrument non précisé. | Libellé corrigé. Toujours approché par une baisse uniforme de CSG ; la dégressivité jusqu'à 3 SMIC n'est pas modélisée. |
| ps27-smic | +11 % → +2,5 % | **E** | 1 600 € net en deux ans. Le SMIC est à 1 502 € net au 1er janvier 2027 (Public Sénat). | +6,5 % en nominal, dont ≈ 4 points de revalorisation automatique : coup de pouce ≈ 2,5 % au-delà de la référence. Les 11 % partaient du SMIC de 2025. Coût 2,5 → 0,6 Md€. |
| ps27-aviation | non chiffrée → +0,3 | V | Livret : fin des exonérations sur le carburant des vols intérieurs, hausse de la taxe sur les billets. Ministère (QE 89260) : ≈ 300 M€ en métropole, autant outre-mer. | Passée en recette de 0,3 Md€ (métropole). Outre-mer et taxe sur les billets non chiffrés. |
| ps27-superprofits | non chiffrée | J | Livret : taxe « au niveau européen ». | Reste non chiffrée, source et libellé corrigés. |
| ps27-secu-civile | −1, une fois | V | Livret : 1 Md€ d'investissement dès juin 2027. | Rien à changer. |
| ps27-violences | −1/an | S (source secondaire) | Repris de Poligraph, pas retrouvé dans le livret. | À vérifier. |
| ps27-defense-ue | non chiffrée | J | Fonds européen de 500 Md€ par emprunt commun. | Échelon européen, sans effet national direct. |
| ps27-pfu (nouvelle) | non chiffrée | F | Alignement de l'imposition du capital sur le travail. | Ajoutée pour mémoire, sans paramètre publié. |
| ps27-enseignants (nouvelle) | non chiffrée | F | Revalorisation continue sur 5 ans. | Ajoutée pour mémoire. |

### Corrections appliquées (13/12/2026)
`ps-2027.json` (sauvegarde : scratchpad `ps.bak.json`) : CEPIC en paramètres publiés, SMIC à +2,5 %, kérosène des vols intérieurs à 0,3 Md€, deux lignes non chiffrées ajoutées, sources et notes mises à jour sur toutes les lignes.

| | Avant | Après |
|---|---|---|
| CEPIC simulée (2027) | 24,8 | 34,5 |
| SMIC (2031) | −2,5 | −0,6 |
| Dette 2050 vs référence (jeu central) | +13,5 pts | +9,5 pts |
| Part non calculée | 45 % | 41 % |

Dette par rapport à la référence, jeu central : −0,3 pt en 2027 (CEPIC), +0,6 en 2030, +3,3 en 2032, +4,6 en 2036. Pas de stabilisation en 2032 dans le simulateur.

### Sources PS
- Livret « révolution écologique » (09/11/2026) : https://glucks2027.fr/wp-content/uploads/2026/11/livret_progr_revolution_ecologique_2027.pdf
- Public Sénat, « Raphaël Glucksmann met 200 milliards sur la table » : https://www.publicsenat.fr/actualites/politique/presidentielle-2027-raphael-glucksmann-met-200-milliards-sur-la-table-et-invite-le-senat-a-voter-en-faveur-dune-future-republique-ecologique
- L'Essentiel de l'Éco, « Raphaël Glucksmann est-il vraiment de gauche ? » : https://lessentieldeleco.fr/8543-raphael-glucksmann-est-il-vraiment-de-gauche/
- Il Foglio, CEPIC et taxe Zucman (25/11/2026) : https://www.ilfoglio.it/en/world/2026/11/25/news/permanent-wealth-tax-and-levy-on-arrears-gabriel-zucmans-plan-divides-france--414732
- Assemblée nationale, réponse à la QE 89260 (kérosène des vols intérieurs) : https://questions.assemblee-nationale.fr/dyn/14/questions/QANR5L14QE89260.pdf
- Votons 2027, programme cité mesure par mesure : https://votons-2027.fr/candidats/glucksmann/programme

## LFI (Mélenchon) — 13/12/2026

### Ce qui est réglé
- **La source qui fait foi existe** : le dossier de presse du budget 2027 (14/10/2026, 24 pages) détaille chaque ligne. Les recettes bouclent à 106,4 Md€ et les dépenses à 81,7 Md€ ; le simulateur n'en reprenait qu'une partie, à partir de la presse et de Poligraph.
- **Ce n'est pas le chiffrage du programme.** LFI l'écrit : le document « ne constitue pas un chiffrage complet du programme L'Avenir en commun ». Le chiffrage complet est annoncé pour début 2027.
- **Objectif affiché : « stabiliser notre dette par rapport au PIB en un quinquennat ».** Le simulateur ne le retrouve pas : +5,4 points par rapport à la référence en 2032. L'écart vient presque entièrement de la retraite à 60 ans (voir plus bas).
- **Les 100 Md€ par an du pôle public bancaire** sont financés par l'épargne (livret A, « livret B ») et restent hors du budget des administrations dans ce modèle.

### Tableau

| Ligne du simulateur | Montant | Cat. | Ce que dit le dossier | Proposition |
|---|---|---|---|---|
| lfi27-retraite-60 | −51,9 calculé | J (calendrier) | 2027 : abrogation de la réforme de 2023 (retour à 62 ans, 9 Md€), « premier pas » vers 60 ans et 40 annuités, « objectif sur un mandat ». | Garder la cible de 60 ans (l'état final compte pour 2050) ; le module ne sait pas l'étaler, les premières années sont surestimées. Avec 62 ans seulement, le retour coûte 18,3 Md€ en 2031 et la dette 2050 passe à −1,3 point de la référence. |
| lfi27-smic | +18 % → +13 % | **E** | SMIC à 1 700 € net, non chiffré. | +18 % partait du SMIC de 2026 ; 1 700 / 1 502 € (2027) = +13 %, supposé immédiat. |
| lfi27-zucman | 20 → 15 annoncés | **E** | Taxe Zucman au-delà de 100 M€ : 15 Md€. | Annonce corrigée ; paramètres publiés inchangés (12,4 Md€ simulés). |
| lfi27-isf-climat | non chiffrée → reconstituée | **E** → D | « Impôt sur la fortune renforcé » : 10 Md€. | Reconstitué : 0,5 % au-delà de 2 M€, biens professionnels compris, remplace l'IFI. 4,0 Md€ simulés avec 50 % d'évitement. |
| lfi27-cvae (nouvelle) | +3 | D | Rétablissement de la CVAE sur les plus grandes entreprises. | Reconstitué : CVAE relevée de 81 %. Le module accepte désormais une hausse (valeur négative). |
| lfi27-apl (nouvelle) | 8 annoncés → 1,65 | **S** en partie | Indexation des pensions, allocations familiales et APL, APL +10 % : 8 Md€. | La référence indexe déjà les prestations : seule la hausse de 10 % des APL (16,5 Md€ en 2027, Sénat) est nouvelle. |
| Garantie d'autonomie, cantine, enseignants, université, violences (nouvelles) | 9,5 / 3,6 / 0,5 / 3,5 / 4,6 | D | Montants du dossier. | Non calculés. Garantie d'autonomie : nombre de bénéficiaires non publié (F). |
| IS progressif, taxe multinationales, superprofits, TTF, crypto (nouvelles) | 3 / 5 / 5 / 5 / 1 | F, J | Montants sans taux ni assiette. La taxe sur les multinationales suppose de renégocier les conventions fiscales (J). | Non calculés, × 0,8 de réalisation comme toute recette nouvelle saisie. |
| lfi27-plan-nature (nouvelle) | −1,5 | D | Plan « restauration de la nature », part de l'État. | Ajouté à côté des plans BTP (12), automobile (1,4) et textile (0,24), vérifiés sur leurs tableaux. Les 10 Md€ de « planification écologique » du budget 2027 sont supposés inclus dans ces plans. |
| lfi27-chomage | −3 annoncés, −7,5 calculés | D | Abrogation des réformes depuis 2017 : 3 Md€. | Inchangé : le module extrapole au-delà des chiffrages du CAE (déjà noté). |
| lfi27-ir-14 | +3,7 calculé | J (calendrier) | « Au cours du mandat », sans montant. | Inchangé. |
| Niches, successions, point d'indice, flat tax, Gafam, fraude, rachats, hôpital, services, logement d'urgence | | V/D | Montants confirmés par le dossier. | Source remplacée par le dossier. Niches : l'arrêt des exonérations au-dessus de 2 SMIC est supposé inclus dans les 22 Md€. |
| Blocage du carburant à 1,70 €, pension minimum au SMIC, dette BCE, pôle public bancaire (nouvelles) | non chiffrées | J, F | Annoncés sans coût. | Ajoutés pour mémoire. |

### Corrections appliquées (13/12/2026)
`lfi-2027.json` (sauvegarde : scratchpad `lfi.bak.json`) passe de 19 à 36 lignes. `impots-production` accepte une CVAE relevée (test dans `leviers.test.ts`).

| | Avant | Après |
|---|---|---|
| Dette 2050 vs référence (jeu central) | +33,7 pts | +34,8 pts |
| Dette 2032 vs référence | +5,3 pts | +5,4 pts |
| Part non calculée | 22 % | 34 % |

La part non calculée augmente parce que le simulateur reprend maintenant tout le budget 2027, dont beaucoup de lignes n'ont qu'un montant. Le solde ne bouge presque pas : les recettes ajoutées (≈ 25 Md€ après réalisation et évitement) compensent les dépenses ajoutées (≈ 25 Md€).

### Sources LFI
- Dossier de presse « Comment nous allons remettre de l'ordre dans les comptes publics » (14/10/2026) : https://melenchon2027.fr/wp-content/uploads/2026/11/DOSSIER-DE-PRESSE-BUDGET_VF_ST.pdf
- Plans d'investissement : https://melenchon2027.fr/programme/plans-investissement/ (BTP-logement, automobile, textile, restauration de la nature)
- LCP, contre-budget du 14/10/2026 : https://lcp.fr/actualites/contre-budget-lfi-propose-1064-milliards-d-euros-de-recettes-supplementaires-et-817
- Public Sénat, même conférence : https://www.publicsenat.fr/actualites/politique/presidentielle-2027-jean-luc-melenchon-table-sur-106-milliards-de-recettes-supplementaires-et-82-milliards-de-depenses-nouvelles-pour-2027
- Sénat, avis n° 157 (2026-2027), tome VI : APL 2027 = 16,5 Md€ : https://www.senat.fr/rap/a26-157-6/a26-157-6-syn.pdf

## Modules communs, groupe 1 : modules existants étendus à d'autres programmes (13/12/2026)

Principe : une mesure semblable dans plusieurs programmes passe par le même module, avec une assiette sourcée, au lieu d'un montant non calculé par programme.

| Ligne | Avant | Après | Assiette et source |
|---|---|---|---|
| Retailleau, ruptures conventionnelles (7 à 8 Md€) | incluses dans « chômage autres » −9,6, non calculé | `assurance-chomage`, nouveau levier `ruptures` 78 %, reconstitué (7,5) ; « chômage autres » ramené à −2,1 non calculé (frontaliers 0,6 + alternance 1,5) | 26 % des 37 Md€ d'allocations, soit 9,4 Md€ en 2024 ([Unédic, panorama](https://www.unedic.org/publications/panorama-statistique-sur-les-ruptures-conventionnelles)). Garde-fou « peu plausible » : la mesure annoncée (limite à 6 mois et plafond) supprimerait 78 % des allocations, alors que le passage de 18 à 15 mois rapporte 730 à 900 M€ ([Unédic, étude d'impact](https://www.unedic.org/publications/etude-dimpact-de-la-reduction-de-la-duree-de-droit-post-rupture-conventionnelle)). |
| Retailleau, arrêts maladie (−4) | non calculé, poste santé | `arrets-maladie`, `baisseIJ` 41 %, reconstitué | 12,1 Md€ d'IJ maladie (DREES), net des 20 % reportés sur les employeurs publics. Le candidat ne détaille pas la mesure ([LCP](https://lcp.fr/actualites/face-a-une-france-quasiment-en-faillite-bruno-retailleau-presente-un-plan-d-economies-de)). Les 3 jours de carence restent dans la ligne « Absentéisme ». |
| RN, 35 h dans la FPT (−0,5, « baisse de DGF ») | non calculé | `collectivites`, `dgf` 0,5, paramètres publiés | Seule la part non compensée par les collectivités (50 % par défaut) réduit le déficit : effet 0,25. |
| Le Pen 2022, carrières longues à 60 ans (4) | non calculé, actif | désactivé | Double compte : le module retraites à 62 ans fait déjà partir les carrières longues 2 ans avant l'âge légal. La condition de 40 annuités n'est pas simulée. Le chiffrage Montaigne n'a pas pu être relu. |

Laissés en montants non calculés, faute de levier ou d'assiette :
- RN : rupture conventionnelle au plus tous les 10 ans (−0,9) et pointage mensuel (−0,15). Le levier `ruptures` permettrait de reconstituer la première ligne (9 %), mais on ne connaît pas la part des allocataires qui ont déjà eu une rupture conventionnelle dans les 10 ans : un « reconstitué » n'apprendrait rien.
- RN : effectifs (−0,8) et subventions aux associations (−2,0) des collectivités. Ce sont des décisions des collectivités, et l'État n'a pas de levier direct.
- Retailleau : doublons État-collectivités (−4), une dépense de l'État.

Les ruptures conventionnelles ont aussi leur propre assiette dans les garde-fous de vraisemblance.

Effet sur la dette en 2050 (en % du PIB, scénario central) :
- Retailleau : 135,3 → 133,2.
- Le Pen 2022 : 248,3 → 244,2.
- RN : 204,9 → 205,0.

L'écart Retailleau ne vient pas d'un changement de montant. Les modules évoluent comme leur assiette, au rythme du PIB nominal, alors qu'un montant non calculé reste en euros de 2025.

## Modules communs, groupe 2 : nouveaux modules à assiette sourcée (13/12/2026)

| Module | Assiette (source vérifiée) | Lignes rattachées | Résultat |
|---|---|---|---|
| `rachats-actions` | Taxe actuelle 8 % de la réduction de capital ; 297,3 M€ de mars à décembre 2025, soit ≈ 4,46 Md€ d'assiette par an ; rachats du CAC 40 34,8 Md€ en valeur de marché ([AN, rapport n° 3189](https://www.assemblee-nationale.fr/dyn/17/rapports/cion_fin/l17b3189_rapport-information.pdf)). Réaction : 0 en France en 2025 (AN), −25 % pour 1 % aux États-Unis ([Bersingéco](https://img1.wsimg.com/blobby/go/65161c13-9a53-4a2b-b14f-eb8b783e98e3/downloads/a704fe07-0739-401f-8639-b56097dd6b31/Bersing%C3%A9co%20-%20Contre_budget_RN%20-%206%20octobre%2026.pdf?ver=1791289076377), citant Autore et al. 2025) ; 10 % par point par défaut | LFI 2,5 (8 % de la valeur de marché) ; RN 0,34 permanent (15,5 % sur l'assiette actuelle) et 11,01 ponctuel (32,5 % de la valeur de marché) | Tout est reconstitué. Avec la réaction par défaut, LFI tombe vers 0,5 Md€ et le ponctuel RN est nul. **Note RN corrigée** : le « rendement décevant » et la « suspension » cités visaient d'autres taxes du rapport ; la taxe sur les rachats a rapporté 532 M€ en 2025, contre 200 prévus |
| `aides-logement` | APL 16,5 Md€ ([Sénat, avis 157 t. VI](https://www.senat.fr/rap/a26-157-6/a26-157-6-syn.pdf)) | LFI +10 % (paramètre publié) ; RN « plafond à 90 % du loyer » −6 % (reconstitué) | LFI 1,65 inchangé |
| `operateurs` | Personnel et fonctionnement des opérateurs ≈ 27,5 Md€, dont fonctions support ≈ 2,7 Md€ ([Sénat, CE agences, 2025](https://www.senat.fr/rap/r24-807-1/r24-807-1-syn.pdf)) | Retailleau agences 7,5 (27 %) et contrats 5 (18 %) ; RN 3,4 (12 %) | Reconstitué. Retailleau cumule 45 % des moyens, signalé « peu plausible » ; le Sénat juge 20 % des fonctions support (540 M€) « très volontariste » |
| `soutien-enr` | Éolien et photovoltaïque 5,31 Md€ constatés en 2025 ; ENR électriques 6,18 → 8,38 Md€ en 2027 ([CRE, délib. 2026-149](https://www.cre.fr/fileadmin/Documents/Deliberations/2026/260715_2026-149_CSPE_2026-2027.pdf)) | RN 5,6 (tous les contrats, 100 % : 5,31 calculé) ; Retailleau 4 (75 %, reconstitué) | Option « nouveaux projets » = croissance évitée ≈ 1,1 Md€ de plus par an, sur 10 ans au plus |
| `aide-developpement` | APD 12,9 Md€ en 2025, mission 3,57 Md€ en LFI 2026 ([Sénat, L'essentiel APD PLF 2027](https://www.senat.fr/fileadmin/cru-1792598966/Commissions/Finances/2026-2027/PLF_2027/Essentiels/Essentiel_APD_PLF_2027__post_commission.pdf)) | Retailleau 3,5 (98 % de la mission) ; RN 2,1 (59 %, ligne mêlée à l'action extérieure) | Reconstitué. **Référence corrigée** : l'APD passe de 12 (hypothèse) à 12,9 Md€ sourcés, compensés sur « autres » (total inchangé) |
| `maprimerenov` | Dotation de l'État à l'Anah ≈ 1,42 Md€ en 2026, 1,2 au PLF 2027 (Sénat, avis 157 t. VI) | aucune : Retailleau 2 et RN 5,1 dépassent toute la dotation | Restent non calculées, avec un garde-fou « Anah » : la ligne RN est signalée « peu plausible » |
| `ttf` | TTF 0,4 %, ≈ 3 Md€ par an (1,5 Md€ au 1er semestre 2026) ; −14 % de volumes à l'introduction (AN, rapport n° 3189) | LFI 5 (taux ≈ 1,05 %, reconstitué) ; RN TTF intra-journalière laissée non calculée (pas d'assiette publiée) | Avec la baisse des volumes par défaut, LFI tombe vers 1,3 Md€ |
| `capital-jeunes` | 643 905 naissances en 2025 ([Insee Focus 383](https://www.insee.fr/fr/statistiques/9017867)) | Attal 1 000 € à la naissance (0,64) ; Philippe 500 € au premier emploi (700 000 par an : **hypothèse à vérifier**) | Paramètres publiés |

Retailleau, ventilation des enveloppes « périmètre » : « trois politiques au tamis » (13) et « dispositifs sans résultat » (14) sont remplacées par les huit postes du tableau de la fiche 4 :
- formation 6 ;
- énergies intermittentes 4 ;
- immigration 3 ;
- coopération 3,5 ;
- culture 2,6 ;
- MaPrimeRénov' 2 ;
- emploi 1 ;
- autres 4,9.

Le rattachement des postes à chacun des deux gisements est déduit des sommes (6 + 4 + 3 = 13 ; 3,5 + 2,6 + 2 + 1 + 4,9 = 14). Ce n'est pas écrit par le candidat. Le total de 32 Md€ est inchangé.

Effet sur la dette en 2050 (écart à la référence, scénario central) :
- LFI : +34,8 → +39,5. La réaction des marchés réduit fortement les recettes sur les rachats et la TTF.
- Retailleau : −77,1 → −81,0.
- RN : −5,3 → −6,8.
- Attal : −12,1, inchangé.

Part des montants non calculés : RN 60 %, Retailleau 47 %, LFI 31 %, Le Pen 2022 17 %, Attal 7 %, Philippe 0 %.

## Familles des montants non calculés et TVA par produit (13/12/2026)

Chaque recette ou dépense ciblée non nulle est étiquetée :
- **à calculer** : un module pourrait la chiffrer, pas encore fait ;
- **montant fixé** : enveloppe de dépense décidée, rien à calculer ;
- **non calculable** : pas d'assiette publique, ou mécanisme trop vague.

| Programme | à calculer | montant fixé | non calculable |
|---|---|---|---|
| RN 2027 | 16 | 6 | 51 |
| Retailleau | 5 | 3 | 17 |
| LFI | 4 | 7 | 5 |
| PS | 1 | 3 | 0 |
| Attal | 0 | 2 | 0 |

(mesures actives ; les enveloppes non ventilées, désactivées par défaut, sont toutes « non calculable »)

### Converties ce jour

| Ligne | Module | Paramètres | Type | Source de l'assiette |
|---|---|---|---|---|
| RN — TVA 0 % sur 100 produits (−3,5) | `tva-produits` | alimentation, 0 %, part 43 % | reconstitué | Insee conso par fonction 2024 (CP01 187,5 Md€ TTC) ; part au taux de 5,5 % 83 % (CPO via Fipeco : taux nul = 7 Md€ en 2021) |
| RN — TVA vétérinaires 10 % (−0,42) | `tva-produits` | vétérinaires, 10 %, part 84 % | reconstitué | Insee CP0945 6,0 Md€ TTC 2024 |
| Le Pen 2022 — TVA 0 % panier (−6) | `tva-produits` | alimentation, 0 %, part 74 % | reconstitué | idem |
| Retailleau — cotisations salariales dès le 1er euro (−15 sur 21) | `cotisation-salaires` | −2,03 pt, rampe 3 | reconstitué | masse salariale privée 739,1 Md€ |
| LFI — 10 000 enseignants (−0,5) | `fonction-publique` | +10 000, État | calculé | DGAFP 2026 |
| LFI — garantie d'autonomie (−9,5) | `revenu-universel` | 1 337 €/mois, 0,6 M | reconstitué | montant publié par LFI ; effectif déduit |

### Restent « à calculer », avec la raison

- **Flat tax ramenée à 30 % (RN)** : la hausse de CSG de 2026 ne touche qu'une partie des revenus du capital. Le module `csg-taux` l'applique à toute la base et donnerait 2,5 Md€ au lieu de 1,5. Il faudrait une assiette « revenus du patrimoine visés », à sourcer.
- **Successions et donations (RN)** : il faudrait ajouter une exonération au module `droits-succession`.
- **IR des jeunes de moins de 30 ans (RN)** : il faudrait un critère d'âge dans la micro-simulation de l'IR.
- **RIA (Retailleau), AAH (RN)** : il faut un précalcul OpenFisca.
- **Autres lignes** (AME, frais de scolarité, mécénat, Dutreil…) : il faut une assiette à sourcer, une par une.

Sources : [Insee, consommation des ménages 2024](https://www.insee.fr/fr/statistiques/8574673), [Fipeco 14/12/2023 d'après CPO 2023](https://fipeco.fr/pdf/TauxReduitsTVA2023.pdf).
