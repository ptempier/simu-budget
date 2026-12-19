import type { Projection } from "../../engine";
import { LABELS_DEPENSES, LABELS_RECETTES } from "../../engine/measures/_util";
import { md1 } from "../format";
import { Renvoi } from "../renvoi";

/** Signale les postes que les mesures auraient fait passer sous zéro (baisses plafonnées par le moteur). */
export function AlertePlafonds({ proj }: { proj: Projection }) {
  const parPoste = new Map<string, { label: string; premiere: number; baisse: number; montant: number }>();
  for (const y of proj.annees) {
    for (const p of y.plafonnements) {
      const c = `${p.nature}:${p.poste}`;
      if (parPoste.has(c)) continue;
      const label = p.nature === "recette" ? LABELS_RECETTES[p.poste as keyof typeof LABELS_RECETTES] : LABELS_DEPENSES[p.poste as keyof typeof LABELS_DEPENSES];
      parPoste.set(c, { label: `${p.nature === "recette" ? "recette" : "dépense"} « ${label ?? p.poste} »`, premiere: y.annee, baisse: p.baisseDemandee / y.echelle, montant: p.montant / y.echelle });
    }
  }
  if (!parPoste.size) return null;
  return (
    <p className="repartition alerte-forte" role="alert">
      ⚠ Baisses impossibles, plafonnées par le moteur :{" "}
      {[...parPoste.values()].map((p) => `${p.label} (baisse de ${md1(p.baisse)} pour ${md1(p.montant)} disponibles, dès ${p.premiere})`).join(" ; ")}.
      Le poste est ramené à zéro au lieu de devenir négatif. Montants en euros de l'année de base, après le taux de réalisation des économies.
      {" "}<Renvoi vers="annonces" titre="Les mesures plafonnées y sont signalées « dépasse le poste »">Mesures concernées (Annoncé / simulé)</Renvoi>.
    </p>
  );
}
