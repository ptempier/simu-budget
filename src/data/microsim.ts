import {
  appliquerCalage, calerPopulation, creerMicrosimIR, empreinteCalage, VERSION_CALAGE,
  type Calage, type CalageEnregistre, type CiblesIR, type DonneesIrcom, type LegislationIR,
} from "../engine/microsim";
import { ciblesIRSchema, ircomSchema, legislationIRSchema, variantesBaremeSchema } from "./schema";
import variantesJson from "./legislation/baremes-alternatifs.json";
import ircomJson from "./population/ircom-2024.json";
import legislationJson from "./legislation/ir-2024.json";
import ciblesJson from "./population/dgfip-ir-2024.json";
import calageJson from "./population/calage-ir-2024.json";

/** Législation IR (revenus 2024) exportée d'OpenFisca. */
export const LEGISLATION_IR: LegislationIR = legislationIRSchema.parse(legislationJson);
/** Agrégats DGFiP de calage (revenus 2024). */
export const CIBLES_IR: CiblesIR = ciblesIRSchema.parse(ciblesJson) as CiblesIR;
/** IRCOM national (revenus 2024) : âge (foyers retraités) et part des pensions par tranche de RFR. */
export const IRCOM: DonneesIrcom = ircomSchema.parse(ircomJson);

/** Calage enregistré : valable seulement si l'empreinte des données et la version de l'algorithme correspondent. */
export const CALAGE_ENREGISTRE = calageJson as CalageEnregistre;
export const EMPREINTE_CALAGE = empreinteCalage(CIBLES_IR, IRCOM, LEGISLATION_IR);
export const CALAGE_A_JOUR = CALAGE_ENREGISTRE.version === VERSION_CALAGE && CALAGE_ENREGISTRE.empreinte === EMPREINTE_CALAGE;

/** Population synthétique calée. Calage enregistré si à jour (≈ 50 ms), sinon recalcul complet (≈ 1 s). */
export const CALAGE_IR: Calage = CALAGE_A_JOUR
  ? appliquerCalage(CIBLES_IR, IRCOM, LEGISLATION_IR, CALAGE_ENREGISTRE.partHorsBareme)
  : calerPopulation(CIBLES_IR, IRCOM, LEGISLATION_IR);
if (!CALAGE_A_JOUR) console.warn("Calage IR enregistré périmé : recalcul au chargement. Lancer « npm run calage ».");

/** Barèmes alternatifs publiés (14 tranches LFI…). */
export const VARIANTES_BAREME = variantesBaremeSchema.parse(variantesJson);
export const MICROSIM_IR = creerMicrosimIR(CALAGE_IR.population, LEGISLATION_IR, VARIANTES_BAREME);
