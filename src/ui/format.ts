const nf1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export const pct = (x: number) => `${nf1.format(x)} %`;
export const md = (x: number) => `${nf0.format(x)} Md€`;
export const md1 = (x: number) => `${nf1.format(x)} Md€`;
export const signe = (x: number, f: (n: number) => string) => (x > 0 ? "+" : x < 0 ? "−" : "") + f(Math.abs(x));
export const num = (x: number, digits = 2) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(x);

/**
 * Couleur discrète d'un écart : « pos » (bleu) s'il va dans le bon sens, « neg » (rouge) sinon, rien sous le seuil.
 * Réservé au solde public : plus de dette, de déficit, d'intérêts ou de chômage : moins bien ; plus de solde : mieux.
 * Les recettes et les dépenses ne sont pas colorées (ce serait un jugement de valeur) ; les ménages ont leur propre paire (gain, perte).
 */
export const ton = (delta: number, bonSiHausse: boolean, seuil = 0.05): "pos" | "neg" | "" =>
  Math.abs(delta) < seuil ? "" : (delta > 0) === bonSiHausse ? "pos" : "neg";
