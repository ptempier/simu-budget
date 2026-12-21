import type { RepartitionChiffres } from "../engine";

/** Part de l'effet direct des mesures actives (fin de quinquennat), par nature de chiffre ; mêmes pastilles que dans « Annoncé / simulé ». */
export const PARTS: { cle: string; label: string; cls: string; couleur: string; aide: string; valeur: (r: RepartitionChiffres) => number }[] = [
  { cle: "calcule", label: "calculé", cls: "type-calcule", couleur: "#1a7f37", aide: "Paramètres publiés appliqués à une assiette publique", valeur: (r) => r.parType.calcule },
  { cle: "reconstitue", label: "reconstitué", cls: "type-reconstitue", couleur: "#9a6700", aide: "Le candidat ne publie qu'un montant : réglage du module choisi pour le retrouver", valeur: (r) => r.parType.reconstitue },
  { cle: "a-calculer", label: "à calculer", cls: "type-non-calcule type-a-calculer", couleur: "#bc4c00", aide: "Non calculé, mais un module pourrait le chiffrer (pas encore fait)", valeur: (r) => r.parFamille["a-calculer"] + r.parFamille.inconnu },
  { cle: "montant-fixe", label: "montant fixé", cls: "type-non-calcule type-montant-fixe", couleur: "#0969da", aide: "Enveloppe de dépense décidée : rien à calculer", valeur: (r) => r.parFamille["montant-fixe"] },
  { cle: "non-calculable", label: "non calculable", cls: "type-non-calcule type-non-calculable", couleur: "#cf222e", aide: "Pas d'assiette publique ou mécanisme trop vague", valeur: (r) => r.parFamille["non-calculable"] },
];
