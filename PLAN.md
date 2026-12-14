# simu-budget — Plan

> **État au 12/12/2026 : la phase 0 (MVP) est livrée, avec une partie de la phase 1** (rétroactions macro, jeux d'hypothèses,
> comparaison, partage par URL, mesures perso). Écarts par rapport au plan initial :
> - Un seul package npm avec des dossiers isolés (`src/engine`, `src/data`, `src/ui`) plutôt qu'un monorepo à workspaces.
>   L'isolation est vérifiée par un test d'architecture.
> - Horizon de 5 à 30 ans par pas de 5 ans ; tableau par tranches de 5 ans.
> - CSS simple plutôt que Tailwind.
> - Programmes : 2027 (RN, LFI, Renaissance/Attal, LR/Retailleau, PS/Glucksmann), tous **provisoires**,
>   et 2022 (Macron, Le Pen, Mélenchon, Pécresse), historiques.
>
>
> **Prototype micro-simulation de l'IR** (12/12/2026) : population synthétique calée sur les déciles DGFiP 2024, législation et
> cas types issus d'OpenFisca, mesure `ir-bareme` avec effet par décile. Voir la section dédiée du README.
>
> Âge (65 ans et plus), revenus du capital (PFU) et autres revenus ajoutés le même jour, calés sur IRCOM.
>
> Ajoutés ensuite : barèmes alternatifs (LFI), part pleine 2e enfant (RN), onglet « Annoncé / simulé », section Méthode, caches.
>
> Prochaines étapes suggérées : étendre la micro-simulation à la CSG et aux prestations ; affiner la ventilation des recettes (tableaux INSEE 3.216/3.217) ; vérifier les
> hypothèses (AME, APD, CVAE) ; ajouter un module retraites démographique ; cas-types de ménages ; mode sombre.

Simulateur web pour projeter le budget de l'État, le déficit, la dette, les impôts, le chômage…
On compare des programmes présidentiels, on active ou désactive leurs mesures une à une, on règle les
paramètres (taux de TVA, âge de départ à la retraite…) et on ajoute ses propres mesures.

---

## 1. Principes d'architecture

| Principe | Conséquence concrète |
|---|---|
| **Moteur de calcul pur** | `packages/engine` : du TypeScript sans React, sans DOM ni I/O. Mêmes entrées → mêmes sorties. Testable à 100 %. |
| **Une mesure = un module isolé** | Chaque mesure est un fichier qui expose `params` et `apply()`. Elle retourne des **deltas** et ne touche jamais l'état global. Un bug reste confiné à sa mesure. |
| **Données séparées du code** | La situation de départ (PIB, recettes, dépenses, dette, chômage) et les programmes sont des fichiers JSON validés par schéma (zod), datés et sourcés. |
| **Hypothèses visibles** | Élasticités, multiplicateurs et taux d'intérêt sont des paramètres réglables, jamais codés en dur. Chaque chiffre affiche sa source ou porte la mention « hypothèse ». |
| **Pas de backend pour le MVP** | Tout le calcul tourne dans le navigateur. Le conteneur Docker se réduit à un nginx qui sert du statique. Un backend ne viendra que si on veut sauvegarder des scénarios. |
| **Scénario = donnée sérialisable** | `{ baseline, programme, mesures: [{id, actif, params}] }`. Le scénario est encodé dans l'URL : partageable, et réutilisable comme cas de test. |

## 2. Stack

- **Monorepo** npm workspaces, TypeScript strict
- **Front** : Vite + React + Recharts (ou ECharts), UI simple (Tailwind)
- **Validation** : zod (schémas de données et de paramètres)
- **Tests** : Vitest (unitaires et non-régression par snapshots « golden »)
- **Docker** : build multi-étapes (node → nginx:alpine), `docker-compose.yml`, `build_and_push.sh` comme dans les autres projets

## 3. Arborescence

```
simu-budget/
├── packages/
│   ├── engine/                 # moteur pur, zéro dépendance UI
│   │   ├── src/
│   │   │   ├── types.ts        # Baseline, Scenario, Effects, YearState…
│   │   │   ├── projection.ts   # boucle annuelle : PIB, recettes, dépenses, solde, dette
│   │   │   ├── macro.ts        # multiplicateur, loi d'Okun → chômage (phase 1)
│   │   │   ├── registry.ts     # catalogue des mesures
│   │   │   └── measures/       # UNE mesure (ou un modèle de mesure) par fichier
│   │   │       ├── tva-taux.ts
│   │   │       ├── is-taux.ts
│   │   │       ├── ir-bareme.ts
│   │   │       ├── retraite-age.ts
│   │   │       ├── retraite-indexation.ts
│   │   │       ├── secu-ondam.ts
│   │   │       ├── depense-ciblee.ts     # générique : Ukraine, défense, AME, aide au développement…
│   │   │       ├── recette-ciblee.ts     # générique : nouvelle taxe à montant fixe
│   │   │       └── revenu-universel.ts
│   │   └── test/
│   │       ├── measures/*.test.ts        # tests unitaires par mesure
│   │       └── golden/                   # scénarios figés et résultats attendus (non-régression)
│   └── data/
│       ├── baseline/france-2026.json     # situation de référence, sourcée (INSEE, PLF, Cour des comptes)
│       └── programmes/*.json             # listes de mesures avec leurs paramètres
├── apps/web/                   # React : UI seulement, aucun calcul métier
├── Dockerfile
├── docker-compose.yml
└── build_and_push.sh
```

## 4. Le contrat d'une mesure (cœur de la modularité)

```ts
export interface MeasureDef<P> {
  id: string;                     // "tva-taux"
  label: string;                  // "Taux normal de TVA"
  category: "fiscalite" | "retraites" | "secu" | "defense" | "social" | "international" | "autre";
  description: string;
  sources: Source[];              // d'où viennent les ordres de grandeur
  params: ParamSchema<P>;         // min/max/pas/unité/défaut → génère automatiquement les curseurs
  apply(p: P, year: YearContext): Effects;   // PURE : ne retourne que des deltas
}

export interface Effects {
  recettes: Partial<Record<PosteRecette, number>>;   // Md€
  depenses: Partial<Record<PosteDepense, number>>;   // Md€
  emploi?: number;                                    // milliers d'emplois (phase 1)
  notes?: string[];                                   // hypothèses utilisées, affichées dans l'UI
}
```

- Le moteur additionne les `Effects` de toutes les mesures actives, puis applique les rétroactions macro.
  Les mesures restent indépendantes les unes des autres.
- **Ajouter une mesure** revient à créer un fichier, l'enregistrer dans `registry.ts` et écrire son test.
- **Créer une mesure perso dans l'UI** consiste à instancier un modèle générique (`depense-ciblee`, `recette-ciblee`,
  `tva-taux`…) avec ses propres chiffres. On ajoute ainsi une mesure sans écrire de code.
- **Variante d'une mesure** : c'est la même mesure avec d'autres paramètres. Le programme fournit les valeurs
  par défaut, l'utilisateur les modifie avec les curseurs, et un bouton « revenir au programme » les restaure.

## 5. Modèle de projection

**MVP : un modèle comptable transparent**, horizon de 5 à 10 ans :
- PIB nominal(t) = PIB(t-1) × (1 + croissance réelle + inflation)
- Recettes et dépenses de référence indexées, auxquelles s'ajoutent les deltas des mesures
- Solde = recettes − dépenses − charge d'intérêts
- Dette(t) = Dette(t-1) − solde ; charge d'intérêts = taux apparent × dette
- Indicateurs : déficit en % du PIB, dette en % du PIB, prélèvements obligatoires en % du PIB, impact de chaque mesure en Md€

**Phase 1 : rétroactions simples, chacune désactivable**
- Multiplicateur budgétaire (réglable de 0 à 1,5) : effet sur le PIB
- Loi d'Okun : effet sur le chômage, et coût ou gain en allocations chômage
- Élasticités comportementales par mesure (ex. une hausse d'IS produit un rendement moindre que le calcul mécanique)
- Trois jeux d'hypothèses en un clic : **prudent / central / optimiste**

> On l'affichera clairement dans l'UI : c'est un outil d'**ordres de grandeur**, pas un modèle de l'INSEE ni de l'OFCE.

## 6. Interface (MVP)

```
┌──────────────────────────────────────────────────────────────────┐
│ Programme : [Référence ▼] [Programme A ▼]   Hypothèses: [Central ▼] │
├───────────────────────────┬──────────────────────────────────────┤
│ MESURES                   │  Déficit %PIB   ── réf  ── scénario   │
│ ☑ TVA taux normal  [20→22]│  Dette %PIB     (graphes 2026–2032)   │
│   ═══════○═══ 22 %        │                                      │
│ ☑ Retraite 62 ans         │  Impact par mesure (cascade, Md€/an) │
│ ☐ Aide Ukraine +5 Md€     │  ▇▇ TVA +16   ▇ IS -4   ▇ Retr. -12  │
│ ☑ Revenu universel …      │                                      │
│ [+ Ajouter une mesure]    │  Tableau annuel détaillé             │
└───────────────────────────┴──────────────────────────────────────┘
```
- Comparaison côte à côte de 2 ou 3 scénarios (phase 1)
- Le scénario est encodé dans l'URL et exportable/importable en JSON

## 7. Tests et non-régression

1. **Tests unitaires par mesure** : paramètres neutres → effet nul ; monotonie (plus de TVA → plus de recettes) ; ordre de grandeur attendu.
2. **Invariants du moteur** : sans aucune mesure, le scénario est identique à la référence ; l'ordre des mesures ne change pas le résultat ; la dette suit exactement les soldes cumulés.
3. **Golden snapshots** : 5 à 10 scénarios figés (chaque programme, plus quelques combinaisons). Toute variation des sorties fait échouer le test.
   Pour accepter un changement voulu, on lance `npm run test:update`.
4. Validation zod de tous les JSON de `data/` dans les tests : un programme mal formé casse le build et non l'application.
5. `npm test` est exécuté dans le build Docker : une image ne se construit pas si les tests échouent.

## 8. Phasage

### Phase 0 — MVP (objectif : quelque chose qui tourne vite)
- [ ] Squelette du monorepo, Docker, docker-compose
- [ ] Moteur comptable et projection sur 7 ans
- [ ] 8 modèles de mesures : TVA, IS, IR (taux marginal supérieur), âge de départ à la retraite, indexation des pensions, ONDAM (Sécu), dépense ciblée (Ukraine, AME, défense…), revenu universel (montant × population, mode de financement)
- [ ] Une référence « France 2026 » sourcée, plus 2 programmes de démonstration
- [ ] UI : choix du programme, cases à cocher et curseurs par mesure, 2 graphes, cascade, tableau
- [ ] Tests unitaires et golden

### Phase 1 — Crédibilité économique
- Rétroactions macro (multiplicateur, Okun et chômage), élasticités, jeux d'hypothèses prudent/central/optimiste
- Comparaison de scénarios, partage par URL, ajout de mesures personnalisées depuis l'UI

### Phase 2 — Profondeur
- Barème IR complet par tranches, cotisations sociales
- Module retraites démographique simplifié (actifs/retraités, inspiré des projections du COR)
- Cas-types de ménages : « combien je gagne ou je perds »
- Effets redistributifs par décile, si on trouve des données exploitables

### Phase 3 — Optionnel
- Petit backend (sauvegarde et partage de scénarios), import de programmes, historique des versions de données

## 9. Points de vigilance

- **Neutralité** : les programmes sont des données sourcées (lien, date). Le chiffrage vient de nos hypothèses et non des
  annonces des candidats, et l'UI le dit. On peut afficher à côté le chiffrage annoncé par le candidat lui-même.
- **Programmes 2027** : ils ne sont pas encore tous publiés. Le format JSON permet de les ajouter ou de les mettre à jour sans toucher au code.
- **Fourchettes** : à terme, chaque mesure donne un intervalle (bas, central, haut) plutôt qu'un chiffre unique.
