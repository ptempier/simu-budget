# Analyse de l'interface (PC et téléphone)

> **État au 17/12/2026 (après l'analyse).** Les corrections proposées ont été codées (commit 9008819 : téléphone et PC), **sauf P4** (champs numériques à l'anglaise), **P12** (dix onglets, nom « Atelier ») et **P13 / T15** (page Méthode en un seul bloc). Ces trois points sont repris dans [TODO.md](../../TODO.md). Le reste de ce document est l'analyse telle qu'elle a été écrite ; les captures citées étaient dans le scratchpad de la session (temporaire).

Date : 17/12/2026. Analyse seule : aucun fichier de code n'a été modifié.

**Méthode.** J'ai lu le code de `src/ui/` (App, styles.css, les 18 composants). J'ai lancé le site en local à partir des sources (Vite dans un conteneur `node:26-alpine`, sources montées en lecture seule), puis je l'ai piloté avec Playwright (`mcr.microsoft.com/playwright:v1.66.0-noble`) :

- en 1440×900, 1024×800 et 768×800 ;
- en 390×844 avec `isMobile` et `hasTouch`.

Les dix onglets ont été chargés avec le programme LFI 2027 (`#o=<onglet>&p=lfi-2027`). Pour chacun, j'ai mesuré :

- le débordement horizontal de la page ;
- les blocs qui défilent en interne ;
- la taille des cibles tactiles ;
- la hauteur de l'en-tête.

J'ai aussi testé quelques interactions sur téléphone : « Régler » une mesure, déplier un ménage type, cliquer une case de la grille Population. Le site publié (ptempier.github.io) a le même en-tête et les mêmes onglets que la version locale. Les captures sont dans `/tmp/claude-1000/s/444715628793/scratchpad/ui/` (pleine page) et `.../ui/s/` (écrans de téléphone après défilement).

**Constat général.** La page ne déborde jamais horizontalement, ni sur PC ni en 390 px : la largeur du document reste celle de l'écran. Les règles du bloc « Petits écrans » de `styles.css` font déjà l'essentiel. Aucune erreur JavaScript dans la console.

Sur téléphone, les problèmes sont ailleurs :

- **l'en-tête collant** occupe plus de la moitié de l'écran ;
- **l'ordre des blocs dans l'Atelier** : les résultats arrivent après 7 800 px de cartes ;
- **les tableaux larges** n'ont pas de colonne de libellés fixe ;
- **certaines informations ne s'obtiennent qu'au survol.**

Légende des tableaux :

- **Gravité** : 🔴 bloquant ou trompeur · 🟠 gênant · 🟢 confort.
- **Coût** : S = quelques lignes de CSS ou de JSX · M = un composant à retoucher · L = refonte d'un écran.

---

## 1. Interface générale, version PC

### 1.1 Ce qui marche bien

- La mise en page est sobre et cohérente : cartes blanches à bord gris, les mêmes couleurs partout pour « améliore / dégrade le solde » (bleu / rouge) et pour « gain / perte des ménages » (bleu-vert / orange). La séparation est voulue et documentée dans `styles.css`.
- La Synthèse est une bonne page d'entrée : cartes des 7 programmes, barre « d'où viennent les chiffres », dix mesures les plus lourdes, liens vers les autres onglets.
- L'état complet est dans l'URL (`#o=…&d=…`) : on peut partager un lien, et le bouton Précédent ne casse rien.
- Les chiffres sont en `tabular-nums`, alignés à droite, et la plupart des en-têtes de tableau ont une infobulle.
- Les tableaux du Comparateur et de « Annoncé / simulé » se trient (avec `aria-sort`).

### 1.2 Problèmes, par gravité puis par rapport bénéfice/coût

| # | Gravité | Coût | Problème | Où | Correction proposée |
|---|---|---|---|---|---|
| P1 | 🔴 | S | **La page d'accueil est vide de synthèse.** Le programme par défaut est « Référence », donc la Synthèse affiche seulement les cartes, puis « Choisissez un programme ci-dessus ». La carte cliquée n'est pas signalée comme cliquable : seul un liseré violet apparaît au survol. | `SynthesePanel.tsx`, `state.ts` (`initialState`) | Ajouter une ligne d'invite au-dessus des cartes (« Cliquez sur un programme pour sa synthèse ») et un « → » ou « Voir la synthèse » dans chaque carte. On peut aussi faire défiler jusqu'à la synthèse après le clic (`scrollIntoView`). |
| P2 | 🟠 | S | **Horizon et Depuis ne servent pas partout.** Ces boutons sont visibles sur tous les onglets mais n'agissent que sur l'Atelier, Comparer et Ménages (horizon). Sur la Synthèse, les années sont fixes (2032 et 2036), et sur Population, Dépenses et Méthode ces boutons sont sans effet : on ne sait pas s'ils ont fait quelque chose. | `App.tsx` (en-tête) | Les afficher seulement sur les onglets concernés (`onglet === "simulation" \|\| onglet === "comparer"…`), ou les griser avec un `title` explicatif. L'en-tête perd aussi une ligne. |
| P3 | 🟠 | S | **Le titre du tableau comparatif est faux.** Il annonce « par tranches de 5 ans », alors que les colonnes sont des jalons (2032, 2035, 2036, 2040…). À 10 ans, on a 2032 et 2035. | `ComparePanel.tsx` (figcaption) | Remplacer par « Tableau comparatif : dette / déficit aux années clés ». |
| P4 | 🟠 | S | **Les champs numériques sont à l'anglaise** (« 3.4 », « 0.02 », « 8.5 ») dans Hypothèses et les cartes de mesure, alors que tout le reste du site affiche « 3,4 ». | `HypothesesPanel.tsx`, `MeasureCard.tsx` (`input type=number`) | Le plus simple : afficher à côté du curseur la valeur formatée avec `num()` en lecture seule, et garder le champ de saisie. Sinon, utiliser `input type="text" inputMode="decimal"` et accepter la virgule. |
| P5 | 🟠 | S | **La tuile « Solde primaire » n'a pas d'unité** (« −3,8 »), alors que les autres indiquent « 9,0 % ». Son explication (taux apparent, boule de neige) n'est que dans un `title`. | `KpiRow.tsx` | Écrire `… %` et ajouter une ligne courte visible : « taux 2,9 % > croissance 2,6 % ». |
| P6 | 🟠 | M | **Les légendes du Comparateur sont redondantes.** Chacun des 3 graphiques répète une légende de 10 entrées, dans un ordre différent de celui des cases à cocher. Plusieurs couleurs sont proches : LFI bleu-vert et Horizons vert, RN orange et LR jaune, Nouvelle Énergie rouge et PS rose. | `ComparePanel.tsx`, `colors.ts` | Supprimer les `<Legend>` des graphiques : la liste à cocher, avec ses pastilles, sert de légende commune. Trier l'infobulle comme la liste. Varier aussi les tirets entre familles proches. |
| P7 | 🟠 | M | **Beaucoup d'informations ne sont accessibles qu'au survol** (`title`) : explications des KPI, badges d'incertitude, cases de la grille Population, cases des programmes dans Dépenses (« Survolez une case pour voir ses mesures »), infobulles des en-têtes Ménages. Le clavier et le tactile n'y ont pas accès. | partout ; surtout `DepensesPanel.tsx` (l. 520, 535), `KpiRow.tsx` | Pour Dépenses, un clic sur une case affiche ses mesures sous le tableau (le même mécanisme que `setChoix` existe déjà pour la grille du haut). Ailleurs, garder `title` pour le détail, mais mettre l'information indispensable dans le texte. |
| P8 | 🟠 | S | **Onglets et boutons ne sont pas sémantiques.** `nav.tabs` contient des `<button>` sans `role="tab"` ni `aria-selected` ; les boutons Horizon et Depuis n'ont pas `aria-pressed`. Les lignes cliquables `<tr onClick>` (ménages types, missions, Europe) ne sont pas joignables au clavier. Aucun style `:focus-visible` hors des en-têtes triables. | `App.tsx`, `MenagesPanel.tsx`, `DepensesPanel.tsx`, `styles.css` | Ajouter `aria-current="page"` ou `aria-selected` sur l'onglet actif, `aria-pressed` sur Horizon et Depuis. Dans les lignes dépliables, mettre un `<button>` dans la première cellule (le chevron). Ajouter `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }`. |
| P9 | 🟢 | S | **L'avertissement jaune est répété sur chaque onglet** (2 lignes sur PC, 6 sur téléphone). | `App.tsx` | Le garder sur la Synthèse et l'Atelier ; ailleurs, le réduire à une ligne ou le rendre refermable (mémorisé dans `localStorage`). |
| P10 | 🟢 | S | **Les couleurs du graphique par décile (Ménages) sont incohérentes.** Barres gris-bleu foncé quel que soit le signe (D10 = −240 €), alors que le graphique juste au-dessus utilise bleu-vert pour un gain et orange pour une perte. La légende « Au prorata d'une assiette » (clair) apparaît même sans barre claire. | `MenagesPanel.tsx` (l. ~299) | Colorer selon le signe avec `--gain` et `--perte`, comme les ménages types, et n'afficher la légende que si la série existe. |
| P11 | 🟢 | S | **Le tableau « Les programmes 2027 par fonction » (Dépenses) est très large.** Les en-têtes portent le nom complet (« Raphaël Glucksmann (avec Yannick Jadot) »), ce qui élargit les colonnes. L'en-tête « Fonction » de la grille du haut est centré alors que les libellés sont alignés à gauche. | `DepensesPanel.tsx` (l. 526), `styles.css` | Utiliser le nom court (`p.candidat.split(" (")[0]` ou un champ `court`) et `th:first-child { text-align:left }` dans `.grille-depenses`. |
| P12 | 🟢 | M | **Dix onglets sur une ligne, dont « Atelier » au nom peu parlant.** Méthode, Chiffrages Polradar et Hypothèses sont des pages de référence. | `App.tsx` (`ONGLETS`) | Sans tout réorganiser : renommer « Atelier » en « Atelier (régler un programme) » ou « Simulateur », et séparer visuellement les 3 onglets de référence (marge à gauche, style plus discret). |
| P13 | 🟢 | M | **La page Méthode est un mur de texte** (≈ 7 900 px sur PC, 16 000 px sur téléphone). | `MethodePanel.tsx` et sous-composants | Mettre chaque section dans un `<details>`, avec la première ouverte et un sommaire en tête (liens d'ancre). |
| P14 | 🟢 | S | **Les liens d'action sont petits** : `button.lien` (Régler, Détails et hypothèses, Déplier toutes les mesures) en 0,8 rem. Ce sont les seules commandes des cartes de mesure. | `styles.css` | `button.lien { font-size: 0.85rem; padding: 4px 0 }`. |

**À faire en premier (bénéfice fort, coût faible)** : P1, P3, P5, P2, P4, P8 (la partie `aria` et `:focus-visible`), P6 (retirer les légendes).

---

## 2. Adaptation au téléphone (390 px)

Principe retenu : **une seule interface**. Tout ce qui suit est du CSS dans le bloc `@media (max-width: 640px)` existant, ou de petits ajustements de composant valables aussi sur PC. Il n'y a pas de seconde mise en page.

### 2.1 Mesures

| Onglet | Hauteur (px) | Blocs qui défilent en interne (largeur visible / largeur réelle) |
|---|---|---|
| Synthèse | 3 281 | tableau Trajectoire 340/394 |
| Atelier | 11 149 | tableau annuel 352/859 ; **KPI à y = 7 829** |
| Comparer | 2 751 | tableau comparatif 352/1 110 |
| Ménages | 3 947 | ménages types 340/1 011 ; déciles 340/858 |
| Population | 1 381 | grille 374/875 |
| Dépenses | 4 471 | grille 374/765 ; programmes 374/1 370 ; Europe 374/970 ; contrôles 684 et 476 |
| Annoncé / simulé | 5 302 | tableau 340/1 018 ; assiettes 318/1 129 |
| Polradar | 1 695 | 352/540 |
| Méthode | 15 935 | 6 tableaux de 440 à 760 px |

- **En-tête collant : 474 px sur 844**, sur tous les onglets.
- **Cibles tactiles** : tous les boutons font 29 px de haut. Les cases à cocher font 13 px. Les liens « Régler » et « Détails » font environ 16 px.
- **Polices** : `select` et `input` sont en 14,4 px. Sous 16 px, Safari iOS zoome la page dès qu'on touche le champ.

### 2.2 Problèmes et corrections

| # | Gravité | Coût | Problème | Fichier | Correction légère proposée |
|---|---|---|---|---|---|
| T1 | 🔴 | S | **L'en-tête collant occupe 56 % de l'écran** (474 px sur 844). Il contient le titre sur 2 lignes, les menus Programme et Hypothèses, Horizon (boutons « 5 / ans » sur deux lignes), Depuis et 10 onglets en grille de 2 colonnes sur 5 rangées. Il ne reste qu'environ 370 px pour le contenu, sur chaque onglet et pendant tout le défilement. | `styles.css` (`.top`, `.tabs`) | `@media (max-width:640px){ .top{ position:static } }` suffit à rendre le site utilisable. Mieux, en gardant les onglets accessibles : en-tête non collant, mais `nav.tabs` collante, sur une seule ligne défilante : `.tabs{ position:sticky; top:0; z-index:10; background:var(--fond); flex-wrap:nowrap; overflow-x:auto; scrollbar-width:none } .tabs button{ flex:0 0 auto }`. Supprimer la règle `.tabs button{flex:1 1 40%}` (l. 182). Masquer `h1 small` sous 640 px. |
| T2 | 🔴 | S | **Atelier : les résultats arrivent après 7 800 px de cartes.** Sous 1 000 px, la grille passe en une colonne : le panneau Mesures (programme, 30 à 100 cartes) vient en premier. On ne voit pas l'effet d'un réglage sans faire défiler 10 écrans. | `App.tsx`, `styles.css` (`.simulation`) | Option minimale : sous 1 000 px, `.simulation .resultats{ order:-1 }`. Les KPI et graphiques passent en tête, les mesures en dessous. Les tuiles KPI restent à portée en remontant. Option complémentaire (aussi utile sur PC) : un lien « ↓ Voir les résultats » en haut du panneau Mesures (ancre `#resultats`). |
| T3 | 🔴 | S | **Le détail d'un ménage type est hors de l'écran.** La ligne dépliée est une cellule `colSpan` dans un tableau de 1 011 px qui défile horizontalement : le bloc de détail fait 995 px. Au dépliage, la zone visible est vide (capture `s/menages-detail.png`) : il faut chercher le contenu en défilant à droite. | `styles.css` (`.detail-menage`), `MenagesPanel.tsx` | `.table-menages tr.detail > td > .detail-menage{ position:sticky; left:0; max-width:calc(100vw - 56px) }` et `.detail-menage > div{ flex-basis:280px }`. Le détail reste collé au bord gauche, à la largeur de l'écran. |
| T4 | 🟠 | S | **On perd le libellé de la ligne en faisant défiler un tableau large.** La première colonne défile avec le reste, et rien n'indique que le tableau défile. Concernés : grille Dépenses (on ne voit que la colonne État), Population, Annoncé / simulé, comparatif, déciles, tableau annuel. | `styles.css` | `.table-wrap td:first-child, .table-wrap th:first-child, .grille-population-cadre th[scope=row]{ position:sticky; left:0; z-index:1; background:var(--surface) }`. Indice visuel de défilement : `.table-wrap{ background: linear-gradient(to left, rgba(0,0,0,.08), transparent 12px) right / 12px 100% no-repeat local }`. Ces règles ne changent rien sur PC, où les tableaux tiennent dans l'écran. |
| T5 | 🟠 | S | **Les tableaux ont deux conteneurs qui défilent.** La règle `table{ display:block; overflow-x:auto }` (l. 178) s'ajoute à `.table-wrap{ overflow-x:auto }`. Un `display:block` sur un `<table>` casse aussi `width:100%` et la colonne fixe de T4. Le petit tableau Trajectoire de la Synthèse (394 px pour 340 de large) défile pour 50 px. | `styles.css` l. 178, `SynthesePanel.tsx` | Supprimer `table{display:block…}`. Entourer d'un `<div className="table-wrap">` les tableaux qui n'en ont pas : `table-synthese`, `tableau-compact` de Dépenses et Méthode, tableaux de détail. Pour Trajectoire : `.table-synthese th, td{ padding-right:6px }` sous 640 px, et l'écart (`+1,5 pt`) sous la valeur (`display:block` sur le `small`). |
| T6 | 🟠 | S | **Les lignes de « Annoncé / simulé » sont illisibles.** Le tableau fait 1 018 px. Les colonnes « Source » et « D'où vient l'écart » (`.wrap`, `max-width:320px`) font des lignes de 150 à 200 px de haut, et le libellé occupe tout l'écran : on ne voit jamais en même temps une mesure et son chiffre. | `styles.css` (`.annonces-table`) | Sous 640 px : `.annonces-table td.wrap{ max-width:220px }`, `.annonces-table td:first-child{ min-width:9em; max-width:45vw }` et colonne fixe (T4). Le libellé reste à gauche, les chiffres défilent à côté. |
| T7 | 🟠 | S | **iOS zoome dès qu'on touche un menu ou un champ** (polices de 14,4 px). Après chaque choix de programme ou saisie de paramètre, il faut dézoomer. | `styles.css` | `@media (max-width:640px){ select, input[type=number]{ font-size:16px } }`. |
| T8 | 🟠 | S | **Les cibles tactiles sont trop petites.** Boutons d'onglet et d'horizon de 29 px de haut (Apple recommande 44 px, Google 48 px). Cases à cocher de 13 px (mesures, programmes du Comparateur). Liens « Régler », « Détails », « Déplier toutes les mesures » d'environ 16 px. | `styles.css` | Sous 640 px : `.tabs button, .horizon button{ min-height:40px }`, `input[type=checkbox]{ width:20px; height:20px }`, `button.lien{ padding:8px 4px; font-size:.9rem }`, `.choix-programmes label{ padding:4px 0 }`. |
| T9 | 🟠 | S | **Les boutons Horizon sont coupés en deux lignes** (« 10 / ans ») et Depuis passe à la ligne suivante. | `styles.css` (`.horizon`) | `.horizon button{ white-space:nowrap; padding:4px 7px }` et `.horizon{ flex-wrap:wrap }`. Ou afficher « 5 », « 10 »… avec « ans » une seule fois dans le libellé (« Horizon (ans) »), ce qui est aussi plus compact sur PC. |
| T10 | 🟠 | M | **Les libellés des barres horizontales sont tronqués.** Dans « Effet direct de chaque mesure » (Atelier), ils sont coupés à 20 caractères sur 120 px : « Hausse de 10 % du p… », « Plan BTP et logemen… », « Abrogation des réfo… ». Même chose pour les ménages types (« Personne seule au S… », « Couple, 2 enfants, … ») : les ménages ne se distinguent plus. | `ImpactChart.tsx`, `MenagesPanel.tsx`, `useEtroit.ts` | Sur écran étroit, reprendre la liste à barres HTML de la Synthèse (`.top-mesures`). Le texte y passe à la ligne naturellement ; il suffit de remplacer `white-space:nowrap` par `normal` sous 640 px. Sinon, un `tick` personnalisé sur 2 lignes de 22 caractères avec `width` à 150 px. |
| T11 | 🟠 | S | **Les légendes de Comparer prennent plus de place que le graphique.** Elles font 10 lignes sous chacun des 3 graphiques (≈ 230 px pour un tracé de 280 px). | `ComparePanel.tsx` | Même correction que P6 : retirer `<Legend>`, les pastilles de la liste à cocher suffisent. Au moins la masquer si `useEtroit()`. |
| T12 | 🟠 | M | **L'information au survol n'existe pas au toucher** (voir P7). Le cas le plus visible est le tableau des programmes dans Dépenses : « Survolez une case pour voir ses mesures » est impossible sur téléphone. | `DepensesPanel.tsx` | Clic ou toucher sur la case, qui affiche la liste des mesures sous le tableau ; texte « Touchez ou cliquez une case ». |
| T13 | 🟢 | S | **L'unité « trimestres » déborde de la carte.** Dans les paramètres (`.param`), la colonne unité fait 44 px. | `styles.css` l. 175 | `grid-template-columns: 1fr 64px minmax(44px, auto)`. |
| T14 | 🟢 | S | **L'avertissement jaune prend 6 lignes (≈ 150 px) à chaque onglet.** | `App.tsx` | Voir P9 ; sur téléphone, une phrase suffit. |
| T15 | 🟢 | M | **La page Méthode fait 16 000 px de haut.** | `MethodePanel.tsx` | Voir P13 (`<details>`). |
| T16 | 🟢 | S | **La grille Population fait 875 px de large et ses cases font 52×30 px.** Elle reste utilisable en défilant. Une fois une case touchée, la liste et la fiche s'affichent bien en une colonne : la règle à 900 px fonctionne. | `styles.css` | Colonne de type de ménage fixe (T4). Les cases peuvent rester à cette taille. |

### 2.3 Ce qui fonctionne déjà sur téléphone

- La page ne déborde pas horizontalement, sur aucun onglet.
- Les graphiques en courbes (Recharts `ResponsiveContainer`) se redimensionnent correctement et restent lisibles.
- Les KPI passent en 2 colonnes (`auto-fit minmax(160px)`), les graphiques en 1 colonne.
- Les curseurs des paramètres passent sur leur propre ligne et sont faciles à manipuler.
- Les grilles Hypothèses, Population (liste et fiche) et la Synthèse (cartes en une colonne) s'empilent proprement.

### 2.4 Lot minimal conseillé (≈ 30 lignes de CSS et 2 retouches de composant)

1. T1 : en-tête non collant sous 640 px ; onglets sur une ligne défilante et collante.
2. T2 : `order:-1` sur `.resultats` sous 1 000 px.
3. T5 puis T4 : supprimer `table{display:block}`, entourer de `.table-wrap` les tableaux qui n'en ont pas, première colonne fixe.
4. T3 : détail du ménage en `position:sticky; left:0`, à la largeur de l'écran.
5. T7, T8, T9 : police de 16 px pour les champs, cibles de 40 px, Horizon sans retour à la ligne.
6. T11 / P6 : retirer les légendes du Comparateur.

Ce lot ne change presque rien sur PC : la seule différence visible est l'absence des légendes du Comparateur, que remplace la liste à cocher.
