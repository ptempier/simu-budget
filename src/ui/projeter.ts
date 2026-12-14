import { CacheLRU, HORIZON_MAX, project, type Projection, type Scenario } from "../engine";
import { BASELINE, PRECALC, SERVICES } from "../data";

/**
 * Projection avec cache : le moteur reste pur, l'interface mémorise les résultats.
 * Utile surtout pour les effets marginaux (une projection par mesure désactivée) et la comparaison des programmes,
 * qui refont les mêmes calculs à chaque mouvement de curseur.
 */
export const CACHE_PROJECTIONS = new CacheLRU<Projection>(400);

export function projeter(scenario: Scenario, horizon = HORIZON_MAX): Projection {
  const cle = JSON.stringify([PRECALC.version, scenario.hyp, horizon, scenario.mesures.filter((m) => m.enabled).map((m) => [m.uid, m.template, m.params])]);
  return CACHE_PROJECTIONS.get(cle, () => project(BASELINE, scenario, horizon, SERVICES));
}
