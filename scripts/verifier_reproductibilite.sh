#!/bin/sh
# Script maître local : régénère les données versionnées depuis leurs sources, dans les conteneurs, les vérifie face aux
# chiffres publiés, lance les tests et la compilation, puis montre ce qui a changé. Le commit et le push restent manuels
# (relire git diff d'abord) ; GitHub Actions ne fait que tests, compilation et déploiement des fichiers versionnés.
#
# Ordre : téléchargements → imports et transformations → OpenFisca et calage IR → précalcul (cache) → vérifications →
# tests et compilation → comparaison avec les fichiers versionnés.
#
#   scripts/verifier_reproductibilite.sh                 imports (DGFiP, Insee, Eurostat, IRCOM), OpenFisca, calage IR, précalcul
#   scripts/verifier_reproductibilite.sh --complet       + recensement (592 Mo) et nouvel échantillon de ménages
#   scripts/verifier_reproductibilite.sh --entreprises   + base d'entreprises (Sirene, INPI, GLEIF : plusieurs Go ; le stock
#                                                        INPI se télécharge à la main, voir ETUDES.md partie 2)
# Les options se combinent. La vérification des entreprises tourne dès que la base existe (donnees-brutes, non versionnée).
#
# Sortie 0 : rien n'a changé. Sortie 1 : des fichiers versionnés diffèrent (git diff les montre) ; le manifeste
# sources/manifeste.json dit alors si c'est une source qui a changé (nouvelle empreinte) ou le traitement.
# Polradar n'est pas relancé : son API évolue en continu et budgets.json est un instantané daté (import-polradar).
set -eu
cd "$(dirname "$0")/.."
DC="docker compose"

etape() { printf '\n== %s\n' "$1"; }

COMPLET=0; ENTREPRISES=0
for a in "$@"; do
  case "$a" in
    --complet) COMPLET=1 ;;
    --entreprises) ENTREPRISES=1 ;;
    *) echo "option inconnue : $a" >&2; exit 2 ;;
  esac
done

if [ "$COMPLET" = 1 ]; then
  etape "Recensement 2021 (téléchargement si absent) et échantillon de ménages"
  $DC --profile tools run --rm telecharger rp2021
  $DC --profile tools run --rm extrait-rp
  etape "Base tous salariés 2023 (téléchargement si absent) et salaires par profession"
  $DC --profile tools run --rm telecharger bts2023
  $DC --profile tools run --rm salaires-bts
fi

etape "Tableaux publiés (DGFiP, Insee)"
$DC --profile tools run --rm telecharger imports
$DC --profile tools run --rm import-publications

etape "Séries Eurostat"
$DC --profile tools run --rm import-historique
$DC --profile tools run --rm depenses-publiques
$DC --profile tools run --rm operateurs-etat
$DC --profile tools run --rm collectivites-ofgl
$DC --profile tools run --rm etat-missions
$DC --profile tools run --rm secu-ondam
$DC --profile tools run --rm europe-cofog

etape "IRCOM"
$DC --profile tools run --rm import-ircom

etape "Législation IR et cas types (OpenFisca)"
$DC --profile tools run --rm openfisca-export
$DC --profile tools run --rm cas-types

etape "Calage de la micro-simulation IR"
$DC --profile test run --rm test sh -c "npm install --no-audit --no-fund --silent && npm run calage"

etape "Précalcul OpenFisca (cache : quelques secondes si rien n'a changé, ≈ 10 min sinon)"
$DC --profile tools run --rm loyers
$DC --profile tools run --rm non-salaries
$DC --profile tools run --rm patrimoine-erfs
$DC --profile tools run --rm cibles-drees
$DC --profile tools run --rm cibles-chomage
$DC --profile tools run --rm cibles-calage
$DC --profile tools run --rm precalc

if [ "$ENTREPRISES" = 1 ]; then
  etape "Base d'entreprises (Sirene, INPI, GLEIF, DGFiP, Ésane, Urssaf)"
  $DC --profile tools run --rm telecharger entreprises
  if ls donnees-brutes/entreprises/inpi/stock_RNE_comptes_annuels_*.zip >/dev/null 2>&1; then
    $DC --profile tools run --rm inpi-comptes
  else
    echo "Stock INPI absent (téléchargement manuel) : comptes saisis non relus, la base garde l'IS estimé."
  fi
  $DC --profile tools run --rm gleif-groupes
  $DC --profile tools run --rm base-entreprises
fi

etape "Vérifications face aux chiffres publiés (informatives : écarts classés, rien ne bloque)"
# Rapport complet dans donnees-brutes/verifications/*.log (et .json) ; ici, le résumé seulement.
V=donnees-brutes/verifications
mkdir -p "$V"
$DC --profile tools run --rm verifier-population > "$V/population.log" 2>&1
$DC --profile tools run --rm verifier-depenses > "$V/depenses.log" 2>&1
for f in population depenses; do
  printf '%s : ' "$f"; grep -m1 "^contrôles indépendants" "$V/$f.log" || tail -5 "$V/$f.log"
done
if [ -f donnees-brutes/entreprises/base_2023.parquet ]; then
  $DC --profile tools run --rm verifier-entreprises > "$V/entreprises.log" 2>&1
  printf 'entreprises : '; grep -m1 "^contrôles indépendants" "$V/entreprises.log" || tail -5 "$V/entreprises.log"
else
  echo "entreprises : base absente (option --entreprises), non vérifiée"
fi
echo "Lignes à examiner en priorité : voir la section « À examiner en priorité » de chaque rapport dans $V."
echo "Versions publiques (onglet « Vérifications ») réécrites dans public/verifications : hors comparaison ci-dessous (leur date change à chaque passage) ; git diff public/verifications pour voir si des écarts ont bougé."

etape "Tests et compilation"
$DC --profile test run --rm test sh -c "npm install --no-audit --no-fund --silent && npm run typecheck && npm test && npm run build"

etape "Comparaison avec les fichiers versionnés"
CHEMINS="src/data public/precalc precalc/donnees tests/fixtures sources"
if [ -z "$(git status --porcelain -- $CHEMINS)" ]; then
  echo "Identique : toutes les données régénérées sont égales aux fichiers versionnés."
  exit 0
fi
git status --short -- $CHEMINS
git diff --stat -- $CHEMINS
echo "Différences : voir git diff ; sources/manifeste.json indique les sources dont l'empreinte a changé."
exit 1
