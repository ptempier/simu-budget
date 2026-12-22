import type { MeasureDef, MeasureInstance, Params } from "./types";
import { tvaTauxNormal } from "./measures/tva-taux-normal";
import { tvaEnergie } from "./measures/tva-energie";
import { isTaux } from "./measures/is-taux";
import { irVariation } from "./measures/ir-variation";
import { irBareme } from "./measures/ir-bareme";
import { recetteCiblee } from "./measures/recette-ciblee";
import { depenseCiblee } from "./measures/depense-ciblee";
import { retraiteIndexation } from "./measures/retraite-indexation";
import { secuOndam } from "./measures/secu-ondam";
import { smic } from "./measures/smic";
import { fonctionPublique } from "./measures/fonction-publique";
import { pointIndice } from "./measures/point-indice";
import { revenuUniversel } from "./measures/revenu-universel";
import { nonChiffree } from "./measures/non-chiffree";
import { impotPatrimoine } from "./measures/impot-patrimoine";
import { impotsProduction } from "./measures/impots-production";
import { droitsSuccession } from "./measures/droits-succession";
import { nichesFiscales } from "./measures/niches-fiscales";
import { csgTaux } from "./measures/csg-taux";
import { allegementsGeneraux } from "./measures/allegements-generaux";
import { assuranceChomage } from "./measures/assurance-chomage";
import { arretsMaladie } from "./measures/arrets-maladie";
import { aidesEntreprises } from "./measures/aides-entreprises";
import { collectivites } from "./measures/collectivites";
import { retraites } from "./measures/retraites";
import { plafondAides } from "./measures/plafond-aides";
import { cotisationSalaires } from "./measures/cotisation-salaires";
import { ticpeCarburants } from "./measures/ticpe-carburants";
import { detteAnnulation } from "./measures/dette-annulation";
import { taxeTransferts } from "./measures/taxe-transferts";
import { rachatsActions } from "./measures/rachats-actions";
import { aidesLogement } from "./measures/aides-logement";
import { aidesLogementLoyer } from "./measures/aides-logement-loyer";
import { operateurs } from "./measures/operateurs";
import { soutienEnr } from "./measures/soutien-enr";
import { aideDeveloppement } from "./measures/aide-developpement";
import { maprimerenov } from "./measures/maprimerenov";
import { ttf } from "./measures/ttf";
import { capitalJeunes } from "./measures/capital-jeunes";
import { tvaProduits } from "./measures/tva-produits";

/** Catalogue des modèles de mesures. Pour ajouter une mesure : un fichier dans measures/, une ligne ici, un test. */
export const MEASURES: MeasureDef[] = [
  tvaTauxNormal,
  tvaEnergie,
  isTaux,
  irVariation,
  irBareme,
  impotPatrimoine,
  impotsProduction,
  droitsSuccession,
  nichesFiscales,
  csgTaux,
  allegementsGeneraux,
  assuranceChomage,
  arretsMaladie,
  aidesEntreprises,
  collectivites,
  retraites,
  plafondAides,
  cotisationSalaires,
  ticpeCarburants,
  detteAnnulation,
  taxeTransferts,
  rachatsActions,
  aidesLogement,
  aidesLogementLoyer,
  operateurs,
  soutienEnr,
  aideDeveloppement,
  maprimerenov,
  ttf,
  capitalJeunes,
  tvaProduits,
  recetteCiblee,
  retraiteIndexation,
  secuOndam,
  smic,
  fonctionPublique,
  pointIndice,
  depenseCiblee,
  revenuUniversel,
  nonChiffree,
];

const BY_ID = new Map(MEASURES.map((m) => [m.id, m]));

export function getMeasure(id: string): MeasureDef {
  const m = BY_ID.get(id);
  if (!m) throw new Error(`Modèle de mesure inconnu : ${id}`);
  return m;
}

export function defaultParams(def: MeasureDef): Params {
  return Object.fromEntries(def.params.map((p) => [p.id, p.defaut]));
}

/** Paramètres complets : valeurs par défaut du modèle, écrasées par celles de l'instance. */
export function resolveParams(inst: MeasureInstance): Params {
  return { ...defaultParams(getMeasure(inst.template)), ...inst.params };
}
