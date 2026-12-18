#!/bin/sh
# Régénère les données versionnées depuis leurs sources, dans les conteneurs, puis montre ce qui a changé.
#
#   scripts/verifier_reproductibilite.sh            imports (DGFiP, Insee, Eurostat, IRCOM), OpenFisca, calage IR, précalcul
#   scripts/verifier_reproductibilite.sh --complet  + recensement (592 Mo) et nouvel échantillon de ménages
#
# Sortie 0 : rien n'a changé. Sortie 1 : des fichiers versionnés diffèrent (git diff les montre) ; le manifeste
# sources/manifeste.json dit alors si c'est une source qui a changé (nouvelle empreinte) ou le traitement.
# Polradar n'est pas relancé : son API évolue en continu et budgets.json est un instantané daté (import-polradar).
set -eu
cd "$(dirname "$0")/.."
DC="docker compose"

etape() { printf '\n== %s\n' "$1"; }

if [ "${1:-}" = "--complet" ]; then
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
$DC --profile tools run --rm precalc

etape "Vérifications face aux chiffres publiés (informatives : écarts classés, rien ne bloque)"
mkdir -p donnees-brutes/verifications
$DC --profile tools run --rm verifier-population | sed -n '1,4p'
$DC --profile tools run --rm verifier-depenses | sed -n '1,3p'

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
