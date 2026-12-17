# Reprise : consignes pour l'agent qui reprend le projet

À lire avant de toucher au projet. Ce fichier ne contient que les règles de travail ; le reste est ailleurs :

| Pour savoir… | Lire |
|---|---|
| ce qu'est le projet et comment le lancer | [README.md](README.md) |
| ce qui reste à faire, par priorité | [TODO.md](TODO.md) |
| comment le moteur, le précalcul et les données fonctionnent | [docs/METHODE.md](docs/METHODE.md) |
| ce qui a été fait, avec les chiffres avant → après | [docs/HISTORIQUE.md](docs/HISTORIQUE.md) |
| les écarts mesurés et les contrôles face aux sources | [docs/ETUDES.md](docs/ETUDES.md) |
| la vérification ligne par ligne des programmes | [VERIF-PROGRAMMES.md](VERIF-PROGRAMMES.md) |
| les analyses datées (moteur, interface) | [docs/analyses/](docs/analyses/) |

## Contraintes du projet

- **Tout dans Docker** : développement, tests, build, scripts Python. Pas de Node ni de Python sur l'hôte. Tests : `docker compose --profile test run --rm test` ; outils : `docker compose --profile tools run --rm <service>`.
- **Conteneurs sans root**, avec un `mem_limit` mesuré (memory.peak du cgroup) sur chaque nouveau service.
- **Git** : simu-budget a son propre dépôt. Commits locaux au fur et à mesure, un par étape cohérente ; **chaque `git push` demande l'accord de l'utilisateur** (le push publie le site sur GitHub Pages). Ne jamais versionner les fichiers de `donnees-brutes/` (en particulier les comptes INPI : licence, on ne publie que des agrégats avec la mention « INPI, comptes annuels du RNE » et la date des données).
- **Précalcul OpenFisca : 20 000 ménages au maximum**, banc d'essai compris : au-delà, la machine sature. Le précalcul complet dure environ 3 min sans cache sur 8 processus (`PRECALC_PROCESSUS`, 8 par défaut), pic ≈ 7,0 Go (`mem_limit: 14g`) ; sur une machine plus petite, `-e PRECALC_PROCESSUS=4` (5,0 Go, 5,5 min) ou 1. Pas de calcul OpenFisca en direct dans le navigateur.
- **Disque de l'hôte limité** : prévenir l'utilisateur avant tout gros téléchargement.
- **Sources** : chaque donnée garde sa source (test dans `data.test.ts`), sinon la mention « à vérifier ». Ne jamais inventer d'URL ; vérifier chaque URL avant de l'écrire (les URL devinées de service-public.fr pointent vers d'autres pages). Ne pas citer un chiffre qu'on n'a pas lu à la source (le site de l'Institut Montaigne bloque les requêtes automatiques).
- **Terminologie imposée** : « non calculé » (jamais « recopié »), « à calculer » (distinct de « calculé » ; ne jamais dire « calculable » seul), « montant fixé » (pas « enveloppe », réservé aux enveloppes non ventilées), « non calculable », « Calculées + reconstituées ».
- **Couleurs** : bleu / rouge réservés au solde public ; ménages : bleu-vert gain / orange perte ; recettes et dépenses jamais colorées.
- **Pas de score inventé** (bonheur, santé).
- **SMIC** : son coût public n'est **volontairement** pas branché sur le précalcul tant que la diffusion aux salaires voisins n'est pas modélisée (TODO, section 1).
- **Interface** : une seule mise en page pour PC et téléphone ; sur téléphone, viser « utilisable et pas buggé », sans version divergente.

## Fin de chaque étape

1. Typecheck et tests : `docker compose --profile test run --rm test`.
2. Si des résultats changent volontairement : `docker compose --profile test run --rm test npm run test:update` (ou `npx vitest run -u tests/golden.test.ts`), en relisant les écarts.
3. Image locale : `docker compose build simu-budget && docker compose up -d simu-budget` (http://localhost:8095).
4. Documentation : résumer l'étape dans `docs/HISTORIQUE.md` (avec les chiffres avant → après), mettre à jour `docs/METHODE.md` si la méthode a changé, retirer l'entrée du `TODO.md`.
5. Commit local.

## Pièges connus

- OpenFisca : le RFR de n−2 tourne en boucle (CSG des pensions) : le fixer en entrée et itérer ; utiliser les sous-rôles (demandeur, conjoint, declarant_principal) ; les aides au logement lisent les revenus jusqu'à n−2 (renseigner trois ans d'entrées) ; sans pension alimentaire, tous les parents isolés touchent l'ASF.
- Sites qui bloquent curl : pages DREES (passer par l'agent web-fetch, puis `pdftotext` sur le PDF enregistré), Europe 1 (403), economie.gouv.fr (situation mensuelle), DG Trésor, Institut Montaigne. Fichiers de la Commission : HTTP 429 (attendre) et téléchargements tronqués (`unzip -t`). PDF sans couche texte (annexe du contre-budget RN) : les lire page par page en image avec Read.
- En perl, un remplacement contenant `${…}` (template literal TS) est interpolé et vidé : échapper `\${` ou utiliser l'outil Edit.
