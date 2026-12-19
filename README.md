# Simu-Budget

Simulateur web des finances publiques françaises : déficit, dette, recettes et dépenses, chômage.
Il projette les trajectoires de 5 à 30 ans, compare les programmes présidentiels (2027 provisoires, 2022 historiques)
et permet d'activer, de désactiver, de régler ou d'ajouter des mesures une par une.

Chaque chiffre simulé dit d'où il vient : **calculé** (paramètres publiés appliqués à une assiette publique), **reconstitué** (paramètres déduits d'un montant publié) ou **non calculé** (montant de l'annonce repris tel quel). Le chiffre annoncé par le candidat est affiché à côté. C'est un outil d'ordres de grandeur, pas un modèle de l'Insee ni de l'OFCE.

- **Site** : publié sur GitHub Pages à chaque push sur `main` (`.github/workflows/pages.yml`), sous https://ptempier.github.io/simu-budget/.
- **Programmes 2027** : RN, LFI, PS / Place publique (Glucksmann), Renaissance (Attal), Horizons (Philippe), LR (Retailleau), Nouvelle Énergie (Lisnard). **2022** : Macron, Le Pen, Mélenchon, Pécresse.
- **Onglets** : Synthèse, Atelier (régler un programme), Comparer les programmes, Ménages (ménages types et déciles), Population, Dépenses publiques, Annoncé / simulé, Chiffrages Polradar, Hypothèses, Méthode & sources.
- Liens directs : `#p=rn-2027` (un programme), `#o=comparer&p=reference` (un onglet). L'URL encode le scénario complet, on peut donc la partager.

## Lancer

Tout tourne dans Docker : aucun Node ni Python n'est requis sur l'hôte.

```bash
docker compose up -d --build                          # prod : http://localhost:8095  (typecheck + tests au build)
docker compose --profile dev up dev                   # dev  : http://localhost:5173  (rechargement à chaud)
docker compose --profile test run --rm test           # typecheck + tests de non-régression
docker compose --profile test run --rm test npm run test:update   # valider un changement volontaire des résultats
docker compose --profile tools run --rm import-polradar   # réimporter les chiffrages annoncés (Polradar)
scripts/verifier_reproductibilite.sh                  # script maître : régénérer, vérifier, tester, compiler, comparer
./build_and_push.sh                                   # build + push vers le registry
```

Les autres services (imports de données, précalcul OpenFisca, cas types…) sont listés dans [docs/METHODE.md](docs/METHODE.md), section 11, et en tête de `docker-compose.yml`.

## Sources des programmes

- **Polradar** ([API publique](https://polradar.fr/api/), ODbL 1.0) : chiffrages annoncés, structurés par nature et par période, avec le document source. Importés par `scripts/import-polradar.mjs` dans `src/data/polradar/budgets.json`, puis affichés dans l'onglet « Chiffrages Polradar ». Un serveur MCP est aussi disponible : `https://polradar.fr/api/mcp`.
- **Poligraph** ([montants annoncés](https://poligraph.fr/elections/presidentielle-2027/montants-annonces)) : sert à recouper. Le site est protégé par un contrôle Vercel et se lit avec un Chrome headless.
- **MonVote2027** : positions sur 100 sujets, utile pour le qualitatif.
- Documents des candidats, presse et notes d'analyse : cités mesure par mesure dans `src/data/programmes/*.json` et, pour Retailleau, RN, PS et LFI, dans [VERIF-PROGRAMMES.md](VERIF-PROGRAMMES.md).

Les données publiques du modèle (Insee, Eurostat, DGFiP, DREES, COR, Unédic, OpenFisca-France…) sont décrites dans [docs/METHODE.md](docs/METHODE.md).

## Documents du projet

| Fichier | Usage |
|---|---|
| `README.md` | ce fichier : présentation et lancement |
| [TODO.md](TODO.md) | ce qui reste à faire, par chantier et par priorité |
| [REPRISE.md](REPRISE.md) | consignes pour qui reprend le projet (règles de travail, pièges connus) |
| [VERIF-PROGRAMMES.md](VERIF-PROGRAMMES.md) | vérification ligne par ligne des programmes Retailleau, RN, PS et LFI, avec sources ; cité par les notes de certaines mesures |
| [docs/METHODE.md](docs/METHODE.md) | architecture, moteur, micro-simulation, précalcul OpenFisca, ménages, données et reproductibilité, tests |
| [docs/HISTORIQUE.md](docs/HISTORIQUE.md) | journal de ce qui a été fait, avec les chiffres avant → après |
| [docs/ETUDES.md](docs/ETUDES.md) | études et diagnostics mesurés : sources d'imprécision, base d'entreprises, dépenses publiques |
| [docs/analyses/](docs/analyses/) | analyses datées (moteur et interface du 17/12/2026), avec en tête ce qui en a été fait |

## Licence

Le projet est libre. Chaque licence impose de **citer le projet** et de **publier sous la même licence** toute version modifiée.

| Partie | Licence | Fichier |
|---|---|---|
| Code (site, moteur, scripts, précalcul) | GNU AGPL v3 ou ultérieure | [LICENSE](LICENSE) |
| Données produites par le projet (`src/data/`, `precalc/donnees/`, `public/`) | ODbL 1.0 | [LICENCES/ODbL-1.0.txt](LICENCES/ODbL-1.0.txt) |
| Textes (documentation, notes de méthode, analyses) | CC BY-SA 4.0 | [LICENCES/CC-BY-SA-4.0.txt](LICENCES/CC-BY-SA-4.0.txt) |

Avec l'AGPL, quiconque met en ligne une version modifiée du site doit en publier le code source. En application de l'article 7 b de l'AGPL, toute version modifiée qui affiche une interface doit garder une mention visible de l'origine du projet : « Simu-Budget », avec un lien vers https://github.com/ptempier/simu-budget.

Les données de tiers gardent les conditions de leur producteur, et leur source est citée à chaque usage :
- **Licence Ouverte 2.0** : Insee, DREES, CNAF, OFGL, DGFiP, data.economie.gouv.fr ;
- **réutilisation libre en citant la source** : Eurostat ;
- **CC0** : GLEIF ;
- **ODbL 1.0**, d'où la même licence pour nos données : Polradar et Urssaf ;
- **AGPL v3** : OpenFisca-France et OpenFisca-Core, utilisés par le précalcul.

Les comptes annuels du RNE de l'INPI ne sont pas versionnés : le site n'en publie que des agrégats.
