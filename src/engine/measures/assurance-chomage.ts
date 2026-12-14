import type { MeasureDef } from "../types";
import { num, rampe, str } from "./_util";
import { ASSURANCE_CHOMAGE as AC } from "./_assiettes";

type Chiffrage = { comptable: number; simule: number };
const valeur = (c: Chiffrage, modele: string) => (modele === "comptable" ? c.comptable : modele === "simule" ? c.simule : (c.comptable + c.simule) / 2);

/**
 * Paramètres de l'assurance chômage, chiffrés à partir du CAE (note n° 90) : économies mécaniques et comportementales
 * (retours plus rapides à l'emploi, moins d'entrées au chômage indemnisé), en régime de croisière. Les variations sont
 * extrapolées linéairement depuis les réformes chiffrées.
 */
export const assuranceChomage: MeasureDef = {
  id: "assurance-chomage",
  label: "Assurance chômage (durée, montant, éligibilité)",
  categorie: "travail",
  description:
    `Réglages de l'indemnisation (${AC.allocations} Md€ d'allocations en 2025). Durée des droits : aujourd'hui 0,75 jour indemnisé par jour travaillé, 18 mois au plus hors seniors. Les économies incluent les effets de comportement estimés par le CAE ; une baisse de la durée en apporte le plus (+50 % sur l'économie mécanique). Allocations après rupture conventionnelle : ${Math.round(AC.partRuptures * 100)} % du total (Unédic) ; leur durée maximale, ramenée à 15 mois au 1er septembre 2026 (730 à 900 M€ d'économies en 2030 selon l'Unédic), n'est pas intégrée à la référence, construite sur 2025.`,
  sources: AC.sources,
  params: [
    {
      id: "coefficient", label: "Jours indemnisés par jour travaillé", unite: "", min: 0.4, max: 1, pas: 0.05, defaut: 0.75, nature: "politique",
      aide: "0,75 aujourd'hui (réforme 2023). 0,5 ≈ durée maximale ramenée de 18 à 12 mois, mais raccourcit aussi les droits courts (plancher de 6 mois conservé)",
    },
    { id: "montant", label: "Baisse du montant de l'allocation", unite: "%", min: -20, max: 30, pas: 1, defaut: 0, nature: "politique" },
    { id: "plafond", label: "Plafond de l'allocation abaissé à 2 500 € par mois", defaut: "non", nature: "politique", options: [{ valeur: "non", label: "Non" }, { valeur: "oui", label: "Oui" }] },
    { id: "affiliation", label: "Affiliation minimale de 6 à 8 mois", defaut: "non", nature: "politique", options: [{ valeur: "non", label: "Non" }, { valeur: "oui", label: "Oui" }] },
    { id: "seniors", label: "Durée maximale des 55-57 ans de 22,5 à 18 mois", defaut: "non", nature: "politique", options: [{ valeur: "non", label: "Non" }, { valeur: "oui", label: "Oui" }] },
    {
      id: "ruptures", label: "Baisse des allocations versées après une rupture conventionnelle", unite: "%", min: 0, max: 100, pas: 1, defaut: 0, nature: "politique",
      aide: "En % des ≈ 9,6 Md€ d'allocations liées aux ruptures conventionnelles individuelles (Unédic : 26 % des allocations). Chiffrage comptable, sans effet de comportement. Se cumule avec la durée et le montant : ne pas compter deux fois la même baisse",
    },
    { id: "rampe", label: "Montée en charge", unite: "ans", min: 1, max: 5, pas: 1, defaut: 2, nature: "hypothese", aide: "Les nouvelles règles ne s'appliquent qu'aux nouveaux droits" },
    {
      id: "modele", label: "Chiffrage du CAE", defaut: "moyenne", nature: "hypothese",
      options: [{ valeur: "comptable", label: "Modèle comptable (bas)" }, { valeur: "moyenne", label: "Moyenne des deux" }, { valeur: "simule", label: "Modèle simulé (haut)" }],
    },
  ],
  instrument: "demande",
  incertitude: "moyenne",
  effetsNonChiffres: [
    "Report vers le RSA et la prime d'activité des chômeurs en fin de droits",
    "Baisse du chômage par des retours plus rapides à l'emploi (comptée en économies, pas dans le taux de chômage)",
  ],
  apply(p, ctx) {
    const m = str(p, "modele");
    const L = AC.leviers;
    let mEur =
      ((AC.coefficientActuel - num(p, "coefficient")) / L.duree.pas) * valeur(L.duree, m) +
      num(p, "montant") * valeur(L.montant, m);
    if (str(p, "plafond") === "oui") mEur += valeur(L.plafond, m);
    if (str(p, "affiliation") === "oui") mEur += valeur(L.affiliation, m);
    if (str(p, "seniors") === "oui") mEur += valeur(L.seniors, m);
    mEur += (num(p, "ruptures") / 100) * AC.partRuptures * AC.allocations * 1000;
    return { depenses: { chomage: (-mEur / 1000) * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
