import { z } from "zod";
import { POSTES_DEPENSES, POSTES_RECETTES } from "../engine/types";

const source = z.object({ titre: z.string().min(1), url: z.string().optional() });
const montants = <T extends readonly [string, ...string[]]>(keys: T) =>
  z.object(Object.fromEntries(keys.map((k) => [k, z.number()])) as Record<T[number], z.ZodNumber>);

const prevision = z.object({ annee: z.number().int(), soldePrimairePct: z.number(), interetsPct: z.number().optional(), ajustementStockFluxPct: z.number() });

const points = z.array(z.object({ annee: z.number(), valeur: z.number() })).min(1);

export const baselineSchema = z.object({
  annee: z.number().int(),
  pib: z.number().positive(),
  dette: z.number().positive(),
  dettePrecedente: z.number().positive(),
  interets: z.number().nonnegative(),
  chomage: z.number().min(0).max(30),
  recettes: montants(POSTES_RECETTES),
  depenses: montants(POSTES_DEPENSES),
  retraitesPctPib: points,
  trajectoire: z.object({
    croissancePotentielle: points,
    ecartProduction: points,
    anneeTauxLongTerme: z.number().int(),
    santePctPib: points,
    dependancePctPib: points,
    educationPctPib: points,
    prevision: prevision.optional(),
    previsions: z.array(prevision).optional(),
    inflation: points.optional(),
    tauxMarche: points.optional(),
  }),
  sources: z.record(z.string(), source),
});

export const measureInstanceSchema = z.object({
  uid: z.string().min(1),
  template: z.string().min(1),
  label: z.string().min(1),
  enabled: z.boolean(),
  params: z.record(z.string(), z.union([z.number(), z.string()])),
  fiabilite: z.enum(["officiel", "presse", "tracker", "hypothese"]).optional(),
  source: source.optional(),
  note: z.string().optional(),
  references: z.array(source).optional(),
  perso: z.boolean().optional(),
  annonce: z.object({ montant: z.number(), source: source.optional(), note: z.string().optional(), anneeEuros: z.number().int().min(2025).max(2040).optional() }).optional(),
  parametres: z.enum(["publies", "reconstitues"]).optional(),
  chiffrage: z.enum(["a-calculer", "montant-fixe", "non-calculable"]).optional(),
  enveloppe: z.boolean().optional(),
  montantEstime: z.boolean().optional(),
  /** Case de la dépense publique (Insee) : fonction « GF09 », sous-fonction « GF0405 », sous-secteur « S1313 », masse salariale « D1 ». */
  fonction: z.string().regex(/^(GF\d{2}(\d{2})?|S13\d{1,3}|D1)(\+(GF\d{2}(\d{2})?))*$/).nullable().optional(),
});

export const programmeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  election: z.number().int(),
  candidat: z.string(),
  statut: z.enum(["officiel", "provisoire", "historique"]),
  description: z.string(),
  chiffrageAnnonce: z.string().optional(),
  sources: z.array(source),
  mesures: z.array(measureInstanceSchema),
});

// ── Micro-simulation de l'impôt sur le revenu ─────────────────────────
const tranche = z.object({ seuil: z.number(), taux: z.number().min(0).max(1) });
const abattement = z.object({ taux: z.number(), min: z.number(), max: z.number() });
export const legislationIRSchema = z.object({
  annee_revenus: z.number().int(),
  source: z.string(),
  bareme: z.array(tranche).min(2),
  plafondDemiPart: z.number().positive(),
  plafondDemiPartParentIsole: z.number().positive(),
  decote: z.object({ seuilCelib: z.number(), seuilCouple: z.number(), taux: z.number() }),
  abattementSalaires: abattement,
  abattementPensions: abattement,
  cehr: z.object({ celib: z.array(tranche), couple: z.array(tranche) }),
  abattementAge: z.array(z.object({ seuil: z.number(), montant: z.number().min(0) })).min(1),
  tauxPFU: z.number().min(0).max(1),
});
const ircomChiffres = {
  foyers: z.number().int().nonnegative(), rfr: z.number(), impotNet: z.number(),
  foyersSalaires: z.number().int().nonnegative(), salaires: z.number(), foyersPensions: z.number().int().nonnegative(), pensions: z.number(),
};
export const ircomSchema = z.object({
  annee_revenus: z.number().int(),
  tranches: z.array(z.object({ libelle: z.string(), min: z.number(), max: z.number().nullable(), ...ircomChiffres })).min(5),
  total: z.object(ircomChiffres),
});
const cibleTranche = z.object({
  seuilBasRfrPart: z.number().nullable(), parts: z.number().positive(), rfrPart: z.number(), baremePart: z.number(),
  forfaitairesPart: z.number(), cehrPart: z.number(), riciPart: z.number(), netPart: z.number(),
});
const colonne = z.array(z.number().nullable()).length(10);
export const ciblesIRSchema = z.object({
  annee_revenus: z.number().int(),
  foyers: z.number().positive(),
  deciles: z.object({
    seuilBasRfrPart: colonne, parts: colonne, rfrPart: colonne, baremePart: colonne,
    forfaitairesPart: colonne, cehrPart: colonne, riciPart: colonne, netPart: colonne,
  }),
  top1: cibleTranche,
  top01: cibleTranche,
  tranchesMarginales: z.object({
    taux: z.array(z.number()), foyers: z.array(z.number()), totalFoyers: z.number(), totalImpotNetMillions: z.number(),
  }),
});

export const variantesBaremeSchema = z.array(z.object({
  id: z.string().min(1),
  label: z.string(),
  bareme: z.array(tranche).min(2),
  source,
  note: z.string().optional(),
}));

// ── Historique observé (Eurostat) ─────────────────────────────────────
export const historiqueSchema = z.object({
  description: z.string(),
  sources: z.record(z.string(), source),
  annees: z
    .array(
      z.object({
        annee: z.number().int(),
        pib: z.number().positive(),
        croissanceReelle: z.number(),
        deflateur: z.number(),
        dette: z.number().positive(),
        solde: z.number(),
        interets: z.number(),
        recettes: z.number().positive(),
        depenses: z.number().positive(),
        dettePct: z.number(),
        deficitPct: z.number(),
        interetsPct: z.number(),
        recettesPct: z.number(),
        depensesPct: z.number(),
        chomage: z.number().optional(),
        taux10ans: z.number().optional(),
        vieillessePct: z.number().optional(),
      }),
    )
    .min(2),
});

/** Revenu et pouvoir d'achat des ménages observés (Insee). */
export const menagesInseeSchema = z.object({
  description: z.string(),
  sources: z.array(source),
  annees: z.array(z.object({
    annee: z.number().int(),
    rdb: z.number(),
    prixConso: z.number(),
    pouvoirAchatUc: z.number(),
    uc: z.number(),
    tauxEpargne: z.number(),
    cotisationsSalaries: z.number(),
    cotisationsNonSalaries: z.number(),
  })),
});
export type MenagesInsee = z.infer<typeof menagesInseeSchema>;

export const parametresMenagesSchema = z.object({
  description: z.string(),
  partTvaMenages: z.object({ valeur: z.number().min(0).max(1), source, recopie: z.boolean(), verifie: z.string().nullable() }),
});

const budgetCas = z.object({
  salaireBrut: z.number(), salaireNet: z.number(), retraiteBrute: z.number(), retraiteNette: z.number(),
  salaireImposable: z.number(), retraiteImposable: z.number(), impotRevenu: z.number(), revenuDisponible: z.number(),
  rsa: z.number(), ppa: z.number(), aide_logement: z.number(), af: z.number(), cf: z.number(), asf: z.number(),
  paje_base: z.number(), aspa: z.number(), ars: z.number(),
});
/** Cas types de ménages calculés par OpenFisca (precalc/cas_types.py). */
export const casTypesSchema = z.object({
  annee: z.number().int(),
  openfisca: z.string(),
  smicBrut: z.number(),
  sources: z.array(source).min(1),
  cas: z.array(z.object({
    id: z.string(), label: z.string(), adultes: z.number().int().min(1), enfants: z.number().int().min(0),
    logement: z.string(), loyer: z.number(), auSmic: z.boolean(), base: budgetCas,
    grilleSmic: z.array(budgetCas.extend({ hausse: z.number() })),
  })).min(1),
});
/** Consommation et épargne par quintile de niveau de vie (Insee, comptes nationaux distribués). */
export const consoQuintilesSchema = z.object({
  annee: z.number().int(),
  source,
  note: z.string(),
  quintiles: z.array(z.object({
    q: z.number().int(), revenuNetUc: z.number(), consommationUc: z.number(), tauxEpargne: z.number(),
    partAlimentation: z.number(), partRestaurationHotels: z.number(), partTransports: z.number(), partLogementEnergie: z.number(),
  })).length(5),
  tauxEpargneEnsemble: z.number(),
});
