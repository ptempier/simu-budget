// Onglet « Vérifications » (coulisses) : schéma des fichiers publics des vérificateurs (public/verifications/<nom>.json,
// écrits par scripts/verification_commun.py), classes et liste « à examiner en priorité ».
// Module pur (sans React) : testé dans tests/verifications.test.ts.
import { z } from "zod";
import type { Onglet } from "./navigation";

export const CLASSES = ["erreur", "improbable", "possible", "similaire", "concordant", "non comparable"] as const;
export type Classe = (typeof CLASSES)[number];

const resumeSchema = z.object(Object.fromEntries(CLASSES.map((c) => [c, z.number().int().nonnegative()])) as Record<Classe, z.ZodNumber>);

export const comparaisonSchema = z.object({
  famille: z.string(),
  indicateur: z.string(),
  case: z.string(),
  base: z.number().nullable(),
  reference: z.number().nullable(),
  unite: z.string(),
  ecart: z.number().nullable(),
  statut: z.enum(CLASSES),
  part_reference: z.number().nullable(),
  origine: z.string().nullable(),
  attendu: z.string().nullable(),
  reserve: z.string().nullable(),
  sens_attendu: z.boolean().nullable(),
  source: z.string().nullable(),
}).strict();
export type Comparaison = z.infer<typeof comparaisonSchema>;

export const fichierVerificationSchema = z.object({
  genere: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  donnees: z.string(),
  source: z.string(),
  seuils: z.object({ concordant: z.number(), similaire: z.number(), possible: z.number(), improbable: z.number() }),
  resume: resumeSchema,
  resume_independants: resumeSchema,
  comparaisons: z.array(comparaisonSchema).min(1),
  annee: z.number().optional(),
  precalcul: z.string().optional(),
  verdict: z.string().optional(),
  population: z.object({ version: z.string(), menages: z.number(), personnes: z.number(), foyers: z.number().optional(), graine: z.number() }).optional(),
}).strict();
export type FichierVerification = z.infer<typeof fichierVerificationSchema>;

export type NomVerificateur = "population" | "depenses" | "entreprises";

export const VERIFICATEURS: { id: NomVerificateur; label: string; aide: string }[] = [
  { id: "population", label: "Population", aide: "Les ménages du précalcul, pondérés par les poids de sondage du recensement (avant calage), face aux chiffres publiés" },
  { id: "depenses", label: "Dépenses publiques", aide: "Les comptes publics du moteur et les données de dépenses face à leurs sources (Insee, Eurostat, Sénat, OFGL, PLF)" },
  { id: "entreprises", label: "Entreprises", aide: "La base d'entreprises (étude, pas encore utilisée par le moteur) face aux agrégats publiés (Insee, DGFiP, Urssaf, CCSS)" },
];

/** Suffixe des familles refaites avec les poids calés (population) : information, jamais dans le verdict. */
export const SUFFIXE_APRES_CALAGE = " — après calage";
export const ORIGINE_APRES_CALAGE = "après calage";

/** Une phrase par classe ; le repère (icône) accompagne toujours le nom, jamais une couleur seule. */
export const CLASSE_INFO: Record<Classe, { repere: string; phrase: string }> = {
  erreur: { repere: "✖", phrase: "écart de plus de 60 %, ou signes opposés : le modèle ne reproduit pas ce chiffre." },
  improbable: { repere: "▲", phrase: "écart de 25 à 60 % : à expliquer ou à corriger." },
  possible: { repere: "◆", phrase: "écart de 10 à 25 % : vraisemblable si le champ ou la définition diffèrent." },
  similaire: { repere: "≈", phrase: "écart de 1 à 10 %." },
  concordant: { repere: "✓", phrase: "écart d'au plus 1 %." },
  "non comparable": { repere: "—", phrase: "référence ou valeur du modèle absente, ou référence nulle." },
};

/** Libellé affiché d'une origine technique (« recopié » se dit « reprise d'une publication » sur le site). */
export function libelleOrigine(o: string | null): string {
  if (!o) return "contrôle indépendant";
  return o === "recopié" ? "reprise d'une publication" : o;
}

/** Contrôle indépendant : le modèle n'a été ni calé, ni nourri, ni ajusté sur ce chiffre (pas d'origine). */
export const independant = (l: Comparaison): boolean => !l.origine;

/** Seuil de poids sous lequel une ligne n'est pas « à examiner en priorité » (part de sa référence), comme verification_commun.py. */
export const PART_MIN_PRIORITE = 0.01;

/** Même règle que a_examiner (verification_commun.py) : erreur ou improbable, contrôle indépendant, ≥ 1 % de la
 * référence (ou poids inconnu), non expliqué par un écart attendu allant dans le bon sens. */
export function aExaminer(l: Comparaison): boolean {
  return (l.statut === "erreur" || l.statut === "improbable") && independant(l)
    && (l.part_reference === null || Math.abs(l.part_reference) >= PART_MIN_PRIORITE) && l.sens_attendu !== true;
}

/** Lignes à examiner, les plus lourdes d'abord (poids inconnu compté comme 100 %). */
export function prioritaires(ls: readonly Comparaison[]): Comparaison[] {
  return ls.filter(aExaminer).sort((a, b) => Math.abs(b.part_reference ?? 1) - Math.abs(a.part_reference ?? 1));
}

export const apresCalage = (l: Comparaison): boolean => l.origine === ORIGINE_APRES_CALAGE || l.famille.endsWith(SUFFIXE_APRES_CALAGE);

/** Ligne du verdict et, pour la population, la même comparaison refaite après calage (information). */
export interface LigneVerdict { l: Comparaison; apres: Comparaison | null }

const cleVerdict = (famille: string, l: Comparaison) => `${famille.replace(SUFFIXE_APRES_CALAGE, "")}\u0000${l.indicateur}\u0000${l.case}`;

/** Sépare le verdict des lignes « après calage », qu'on rattache à leur ligne du verdict (même famille, indicateur, case). */
export function lignesVerdict(ls: readonly Comparaison[]): LigneVerdict[] {
  const apres = new Map<string, Comparaison>();
  for (const l of ls) if (apresCalage(l)) apres.set(cleVerdict(l.famille, l), l);
  return ls.filter((l) => !apresCalage(l)).map((l) => ({ l, apres: apres.get(cleVerdict(l.famille, l)) ?? null }));
}

/** Lignes « après calage » sans ligne correspondante dans le verdict (contrôle fait seulement avec les poids calés). */
export function apresSeules(ls: readonly Comparaison[]): Comparaison[] {
  const verdict = new Set(ls.filter((l) => !apresCalage(l)).map((l) => cleVerdict(l.famille, l)));
  return ls.filter((l) => apresCalage(l) && !verdict.has(cleVerdict(l.famille, l)));
}

/** Compte par classe. */
export function compter(ls: readonly Comparaison[]): Record<Classe, number> {
  const r = Object.fromEntries(CLASSES.map((c) => [c, 0])) as Record<Classe, number>;
  for (const l of ls) r[l.statut]++;
  return r;
}

/** Page du site qui montre les données d'une famille de contrôles (renvoi), s'il y en a une. */
export function pageDe(nom: NomVerificateur, famille: string): { onglet: Onglet; ancre?: string; label: string } | null {
  if (nom === "population") return { onglet: "population", label: "Population" };
  if (nom === "depenses") {
    return famille.startsWith("Comptes publics")
      ? { onglet: "methode", ancre: "methode-reference", label: "Méthode : postes du moteur" }
      : { onglet: "depenses", label: "Dépenses publiques" };
  }
  return null; // entreprises : étude sans page sur le site
}

/** Clé d'un 9-chiffres isolé (forme d'un SIREN), cherchée dans les clés, les textes et les entiers du fichier public. */
const SIREN = /(?<!\d)\d{9}(?!\d)/;
export function contientSiren(x: unknown): boolean {
  if (Array.isArray(x)) return x.some(contientSiren);
  if (x && typeof x === "object") return Object.entries(x).some(([k, v]) => SIREN.test(k) || contientSiren(v));
  if (typeof x === "string") return SIREN.test(x);
  if (typeof x === "number") return Number.isInteger(x) && /^\d{9}$/.test(String(Math.abs(x)));
  return false;
}
