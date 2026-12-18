import type { AssiettesInsee, Baseline, MeasureInstance, Programme, Services } from "../engine/types";
import type { Historique } from "../engine/historique";
import { MICROSIM_IR } from "./microsim";
import { PRECALC } from "./precalc";
import { baselineSchema, casTypesSchema, consoQuintilesSchema, historiqueSchema, measureInstanceSchema, menagesInseeSchema, parametresMenagesSchema, programmeSchema, type MenagesInsee } from "./schema";
import { parametresMenages } from "../engine/menages";
import type { DonneesCasTypes, DonneesConsoQuintiles } from "../engine/casTypes";
import casTypesJson from "./menages/cas-types.json";
import consoQuintilesJson from "./menages/conso-quintiles.json";
import menagesJson from "./menages-insee.json";
import parametresMenagesJson from "./menages/parametres.json";
import ciblesCalageJson from "../../precalc/donnees/cibles_calage.json";
import historiqueJson from "./historique.json";
import baselineJson from "./baseline-2025.json";
import assiettesInseeJson from "./depenses/assiettes-insee.json";
import catalogueJson from "./catalogue.json";
import reference from "./programmes/reference.json";
import rn2027 from "./programmes/rn-2027.json";
import lfi2027 from "./programmes/lfi-2027.json";
import attal2027 from "./programmes/attal-2027.json";
import retailleau2027 from "./programmes/retailleau-2027.json";
import ps2027 from "./programmes/ps-2027.json";
import philippe2027 from "./programmes/philippe-2027.json";
import lisnard2027 from "./programmes/lisnard-2027.json";
import macron2022 from "./programmes/macron-2022.json";
import lepen2022 from "./programmes/lepen-2022.json";
import melenchon2022 from "./programmes/melenchon-2022.json";
import pecresse2022 from "./programmes/pecresse-2022.json";

/** Données brutes, avant validation : utilisées par les tests. */
export const RAW_PROGRAMMES: unknown[] = [
  reference, rn2027, lfi2027, attal2027, philippe2027, retailleau2027, lisnard2027, ps2027,
  macron2022, lepen2022, melenchon2022, pecresse2022,
];

/** Revenu disponible et pouvoir d'achat des ménages observés depuis 1999 (Insee). */
export const MENAGES_INSEE: MenagesInsee = menagesInseeSchema.parse(menagesJson);
const BASE = baselineSchema.parse(baselineJson);
/**
 * Référence 2025, avec les assiettes de la dépense publique de l'Insee (contrôles de vraisemblance par case) et le
 * revenu des ménages de la même année (comptes nationaux).
 */
export const BASELINE: Baseline = {
  ...BASE,
  assiettesInsee: assiettesInseeJson as AssiettesInsee,
  menages: parametresMenages(MENAGES_INSEE, BASE.annee, BASE.recettes.cotisations, parametresMenagesSchema.parse(parametresMenagesJson).partTvaMenages),
};
export const PROGRAMMES: Programme[] = RAW_PROGRAMMES.map((p) => programmeSchema.parse(p));
/** Comptes publics observés depuis 1999 (Eurostat) : courbes passées et contrôle du moteur. */
export const HISTORIQUE: Historique = historiqueSchema.parse(historiqueJson);
export const CATALOGUE: MeasureInstance[] = measureInstanceSchema.array().parse(catalogueJson);
/** Budgets de ménages types, législation 2025 (OpenFisca-France). */
export const CAS_TYPES: DonneesCasTypes = casTypesSchema.parse(casTypesJson);
/** Épargne et structure de consommation par quintile (Insee Focus n° 338). */
export const CONSO_QUINTILES: DonneesConsoQuintiles = consoQuintilesSchema.parse(consoQuintilesJson);
/**
 * Nombre de ménages (Insee, recensement) : même total que les marges du précalcul (precalc/donnees/cibles_calage.json,
 * téléchargé par scripts/cibles_calage.py).
 */
export const NB_MENAGES = Math.round(ciblesCalageJson.menages.total * 1000);

/** Services de micro-simulation à passer à project(). */
export const SERVICES: Services = { ir: MICROSIM_IR, precalc: PRECALC.donnees };
export { PRECALC, chargerPrecalc, leviersRequis, lecteurHttp } from "./precalc";
