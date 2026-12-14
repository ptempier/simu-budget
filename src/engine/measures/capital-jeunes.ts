import type { MeasureDef } from "../types";
import { num, str } from "./_util";
import { NAISSANCES } from "./_assiettes";

/** Capital versé par l'État à chaque enfant ou jeune d'une génération (compte d'épargne, dotation). */
export const capitalJeunes: MeasureDef = {
  id: "capital-jeunes",
  label: "Capital versé aux enfants ou aux jeunes",
  categorie: "social",
  description: `Somme versée une fois à chaque membre d'une génération. À la naissance : ${NAISSANCES.nombre.toLocaleString("fr-FR")} naissances en 2025 (Insee). À un autre âge (premier emploi, majorité), l'effectif est à saisir.`,
  sources: [...NAISSANCES.sources],
  params: [
    { id: "montant", label: "Montant versé par bénéficiaire", unite: "€", min: 0, max: 20000, pas: 50, defaut: 0, nature: "politique" },
    {
      id: "beneficiaires", label: "Bénéficiaires", defaut: "naissances", nature: "politique",
      options: [{ valeur: "naissances", label: "Chaque naissance" }, { valeur: "autre", label: "Autre génération (effectif ci-dessous)" }],
    },
    { id: "effectif", label: "Effectif par an (autre génération)", unite: "milliers", min: 0, max: 1000, pas: 10, defaut: 700, nature: "hypothese", aide: "Hypothèse à vérifier : aucune statistique publiée retenue ici pour les premiers emplois" },
  ],
  instrument: "demande",
  incertitude: "faible",
  effetsNonChiffres: ["Épargne bloquée : effet sur la consommation différé"],
  apply(p, ctx) {
    const n = str(p, "beneficiaires") === "naissances" ? NAISSANCES.nombre : num(p, "effectif") * 1000;
    return { depenses: { social: (num(p, "montant") * n * 1e-9) * ctx.scale } };
  },
};
