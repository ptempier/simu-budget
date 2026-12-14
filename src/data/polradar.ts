// Chiffrages annoncés des programmes, importés de Polradar (ODbL 1.0) par scripts/import-polradar.mjs.
// Ce module convertit un chiffrage en mesure du simulateur (pur, testable).
import { z } from "zod";
import type { MeasureInstance } from "../engine/types";
import snapshot from "./polradar/budgets.json";

const budgetSchema = z.object({
  id: z.string(),
  candidat: z.string(),
  label: z.string(),
  nature: z.string(),
  euros: z.number().nullable(),
  periode: z.string(),
  horizon: z.string().nullable(),
  perimetre: z.string().nullable(),
  hypotheses: z.string().nullable(),
  statut: z.string(),
  origine: z.string().nullable().optional(),
  estimateur: z.string().nullable(),
  approximatif: z.boolean(),
  citation: z.string().nullable(),
  revuLe: z.string().nullable(),
  source: z.object({ titre: z.string(), url: z.string().optional(), publie: z.string().nullable().optional() }).nullable(),
});

export const polradarSchema = z.object({
  importeLe: z.string(),
  licence: z.string(),
  source: z.string(),
  candidats: z.array(z.object({ id: z.string(), nom: z.string(), organisation: z.string().nullable(), statut: z.string().nullable(), url: z.string().nullable() })),
  budgets: z.array(budgetSchema),
});

export type PolradarBudget = z.infer<typeof budgetSchema>;
export const POLRADAR = polradarSchema.parse(snapshot);

export const NATURES: Record<string, string> = {
  depense: "Dépense",
  economie: "Économie",
  recette: "Recette",
  "baisse-recette": "Baisse d'impôt",
  trajectoire: "Trajectoire globale",
  financement: "Financement (prêts, fonds)",
};

export const PERIODES: Record<string, string> = {
  annuel: "par an",
  horizon: "objectif à terme (par an)",
  pluriannuel: "sur plusieurs années",
  ponctuel: "une fois",
  "non-precise": "période non précisée",
};

/**
 * Conversion d'un chiffrage en mesure générique.
 * Une trajectoire ou un financement (prêts, prises de participation) ne se convertit pas : renvoie null.
 */
export function versMesure(b: PolradarBudget, uid: string): MeasureInstance | null {
  if (b.euros == null || b.euros === 0) return null;
  const md = Math.round((b.euros / 1e9) * 100) / 100;
  const signe = b.nature === "depense" || b.nature === "recette" ? 1 : b.nature === "economie" || b.nature === "baisse-recette" ? -1 : 0;
  if (signe === 0) return null;
  const template = b.nature === "recette" || b.nature === "baisse-recette" ? "recette-ciblee" : "depense-ciblee";
  const poste = template === "recette-ciblee" ? "autresImpots" : "autres";

  let montant = md;
  let duree = 0;
  let rampe = 1;
  let noteP = "";
  switch (b.periode) {
    case "ponctuel":
      duree = 1;
      break;
    case "pluriannuel":
      montant = md / 5;
      duree = 5;
      noteP = "Montant pluriannuel réparti sur 5 ans.";
      break;
    case "horizon":
      rampe = 5;
      noteP = "Objectif à terme : montée en charge sur 5 ans.";
      break;
    case "non-precise":
      noteP = "Période non précisée : traité comme un montant annuel.";
      break;
  }
  return {
    uid,
    template,
    label: b.label,
    enabled: true,
    params: { montant: Math.round(signe * montant * 100) / 100, poste, rampe, duree },
    fiabilite: "officiel",
    perso: true,
    source: b.source ? { titre: `${b.source.titre} (via Polradar)`, url: b.source.url } : { titre: "Polradar", url: "https://polradar.fr/budget-programmes/" },
    note: [noteP, b.horizon, b.hypotheses].filter(Boolean).join(" "),
  };
}
