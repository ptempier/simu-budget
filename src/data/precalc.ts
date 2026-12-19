import { z } from "zod";
import { getMeasure } from "../engine/registry";
import type { DonneesPrecalc, MeasureInstance } from "../engine/types";

/**
 * Résultats OpenFisca précalculés (precalc/, docker compose --profile tools run --rm precalc).
 * index.json est petit et jamais mis en cache ; chaque levier est un fichier dont le nom porte l'empreinte
 * du contenu, téléchargé seulement si une mesure en a besoin.
 */
const sourceSchema = z.object({ titre: z.string(), url: z.string().optional() });

export const indexPrecalcSchema = z.object({
  genere: z.string(),
  openfisca: z.string(),
  annee: z.number(),
  population: z.object({ version: z.string(), menages: z.number(), personnes: z.number(), foyers: z.number().optional(), graine: z.number() }),
  calage: z.object({
    bornes: z.array(z.number()), converge: z.boolean(),
    ecartMoyenAvantCalage: z.number().optional(), partAuxBornes: z.number().optional(), rapportPoids: z.array(z.number()).optional(),
  }),
  sources: z.array(sourceSchema),
  leviers: z.record(z.string(), z.object({ fichier: z.string(), titre: z.string(), octets: z.number() })),
});
export type IndexPrecalc = z.infer<typeof indexPrecalcSchema>;

const plafondAidesSchema = z.object({
  id: z.literal("plafond-aides"),
  titre: z.string(),
  smicNet: z.number(),
  taux: z.array(z.number()).min(2),
  perimetres: z.record(z.string(), z.object({
    label: z.string(), assiette: z.number(), economie: z.array(z.number()), foyersTouches: z.array(z.number()),
    parDecile: z.array(z.array(z.number()).length(10)).optional(),
  })),
  sources: z.array(sourceSchema),
  calage: z.array(z.object({ marge: z.string(), avantCalage: z.number(), apresCalage: z.number(), cible: z.number(), horsCalage: z.boolean().optional() })),
  recours: z.record(z.string(), z.number()).optional(),
  eligiblesModele: z.record(z.string(), z.number()).optional(),
  realisme: z.object({ ecartMoyenAvantCalage: z.number(), partAuxBornes: z.number(), rapportPoids: z.array(z.number()) }).optional(),
  intervalles: z.record(z.string(), z.object({ valeur: z.number(), bas: z.number(), haut: z.number(), menagesConcernes: z.number() })).optional(),
}).refine((c) => Object.values(c.perimetres).every((p) => p.economie.length === c.taux.length && p.foyersTouches.length === c.taux.length),
  "courbes et grille de taux de longueurs différentes");

const alLoyerSchema = z.object({
  id: z.literal("aides-logement-loyer"),
  titre: z.string(),
  taux: z.array(z.number()).min(2),
  assiette: z.number(),
  economie: z.array(z.number()),
  foyersTouches: z.array(z.number()),
  parDecile: z.array(z.array(z.number()).length(10)),
  sources: z.array(sourceSchema),
}).refine((c) => [c.economie, c.foyersTouches, c.parDecile].every((x) => x.length === c.taux.length), "courbes et grille de taux de longueurs différentes");

const decilesSchema = z.object({
  id: z.literal("deciles"),
  titre: z.string(),
  bornes: z.array(z.number()).length(9),
  bornesInsee: z.array(z.number()).length(9),
  deciles: z.array(z.object({
    menages: z.number(), personnes: z.number(), niveauVieMoyen: z.number(), revenuDisponibleMoyen: z.number(),
    prestations: z.record(z.string(), z.number()), impotRevenu: z.number(),
    salairesBruts: z.number(), retraitesBrutes: z.number(), revenuDisponible: z.number(),
  })).length(10),
  sources: z.array(sourceSchema),
});

const serie = z.array(z.number());
const smicSchema = z.object({
  id: z.literal("smic"),
  titre: z.string(),
  hypotheses: z.string(),
  hausses: serie.min(2),
  salariesConcernes: serie, salairesBruts: serie, revenuDisponible: serie, rsa: serie, ppa: serie, aide_logement: serie, impotRevenu: serie,
  parDecile: z.array(z.array(z.number()).length(10)),
  sources: z.array(sourceSchema),
}).refine((c) => [c.salariesConcernes, c.salairesBruts, c.revenuDisponible, c.rsa, c.ppa, c.aide_logement, c.impotRevenu, c.parDecile]
  .every((x) => x.length === c.hausses.length), "séries et grille de hausses de longueurs différentes");

const entiers = z.array(z.number());
const foyersSchema = z.object({
  id: z.literal("foyers-ir"),
  titre: z.string(),
  poids: entiers.min(100), decile: entiers, salaires: entiers, pensions: entiers, parts: entiers, couple: entiers,
  parentIsole: entiers, enfants: entiers, age65: entiers, irOpenFisca: entiers, autres: entiers.optional(),
  irTotal: z.number(),
  sources: z.array(sourceSchema),
}).refine((f) => [f.decile, f.salaires, f.pensions, f.parts, f.couple, f.parentIsole, f.enfants, f.age65, f.irOpenFisca, f.autres ?? f.poids]
  .every((x) => x.length === f.poids.length), "colonnes de longueurs différentes");

const dix = z.array(z.number()).length(10);
const csgPensionsSchema = z.object({
  id: z.literal("csg-pensions"),
  titre: z.string(),
  parDecile: z.object({ exonere: dix, reduit: dix, median: dix, plein: dix }),
  totaux: z.record(z.string(), z.number()),
  retraites: z.record(z.string(), z.number()),
  sources: z.array(sourceSchema),
});

const colonne = z.array(z.number());
const menagesSchema = z.object({
  id: z.literal("menages"),
  titre: z.string(),
  types: z.array(z.object({ id: z.string(), label: z.string() })).min(1),
  activites: z.array(z.string()), statutsLogement: z.array(z.string()), liens: z.array(z.string()),
  regions: z.record(z.string(), z.string()),
  poids: colonne.min(100), decile: colonne, type: colonne, region: z.array(z.string()), logement: colonne, loyer: colonne, zoneApl: colonne,
  foyers: colonne, niveauVie: colonne, revenuDisponible: colonne, patrimoine: colonne, impotRevenu: colonne, rsa: colonne, ppa: colonne, rsaNonDemande: colonne, ppaNonDemandee: colonne, aideLogement: colonne, aah: colonne,
  prestationsFamiliales: colonne, debut: colonne,
  personnes: z.object({ lien: colonne, age: colonne, sexe: colonne, activite: colonne, public: colonne, salaire: colonne, pension: colonne,
    chomage: colonne, independant: colonne, quotite: colonne })
    .refine((p) => Object.values(p).every((x) => x.length === p.lien.length), "colonnes des personnes de longueurs différentes"),
  sources: z.array(sourceSchema),
}).refine((m) => [m.decile, m.type, m.region, m.logement, m.loyer, m.zoneApl, m.foyers, m.niveauVie, m.revenuDisponible, m.patrimoine, m.impotRevenu,
  m.rsa, m.ppa, m.rsaNonDemande, m.ppaNonDemandee, m.aideLogement, m.aah, m.prestationsFamiliales, m.debut].every((x) => x.length === m.poids.length), "colonnes des ménages de longueurs différentes");

const SCHEMAS: { [K in keyof DonneesPrecalc]-?: z.ZodType<NonNullable<DonneesPrecalc[K]>> } = {
  "plafond-aides": plafondAidesSchema,
  "aides-logement-loyer": alLoyerSchema,
  deciles: decilesSchema,
  smic: smicSchema,
  "foyers-ir": foyersSchema,
  "csg-pensions": csgPensionsSchema,
  menages: menagesSchema,
};
export type LevierPrecalc = keyof DonneesPrecalc;
export type DetailPlafondAides = z.infer<typeof plafondAidesSchema>;
export type DetailDeciles = z.infer<typeof decilesSchema>;

/** Registre partagé : SERVICES.precalc pointe sur `donnees`, que le chargement remplit. */
export const PRECALC = {
  donnees: {} as DonneesPrecalc,
  details: {} as Partial<Record<LevierPrecalc, unknown>>,
  index: null as IndexPrecalc | null,
  erreur: null as string | null,
  /** Change à chaque chargement : entre dans les clés de cache des projections. */
  version: 0,
};

/** Leviers précalculés dont ont besoin ces mesures. */
export function leviersRequis(mesures: MeasureInstance[]): LevierPrecalc[] {
  const s = new Set<LevierPrecalc>();
  for (const m of mesures) for (const l of getMeasure(m.template).precalc ?? []) s.add(l);
  return [...s];
}

/** Lit un fichier du dossier precalc (fetch dans le navigateur, fs dans les tests). */
export type Lecteur = (fichier: string) => Promise<unknown>;

export async function chargerPrecalc(leviers: LevierPrecalc[], lire: Lecteur): Promise<void> {
  const manquants = leviers.filter((l) => !PRECALC.donnees[l]);
  if (manquants.length === 0) return;
  try {
    PRECALC.index ??= indexPrecalcSchema.parse(await lire("index.json"));
    for (const l of manquants) {
      const entree = PRECALC.index.leviers[l];
      if (!entree) throw new Error(`levier « ${l} » absent de index.json`);
      const d = SCHEMAS[l].parse(await lire(entree.fichier));
      PRECALC.donnees[l] = d as never;
      PRECALC.details[l] = d;
    }
    PRECALC.erreur = null;
  } catch (e) {
    PRECALC.erreur = e instanceof Error ? e.message : String(e);
  }
  PRECALC.version++;
}

export const lecteurHttp = (base: string): Lecteur => async (fichier) => {
  const r = await fetch(`${base}precalc/${fichier}`, { cache: fichier === "index.json" ? "no-cache" : "default" });
  if (!r.ok) throw new Error(`${fichier} : HTTP ${r.status}`);
  return r.json();
};
