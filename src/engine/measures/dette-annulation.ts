import type { MeasureDef } from "../types";
import { num, str } from "./_util";
import { DETTE_BANQUE_DE_FRANCE as BDF, PRIME_DEFAUT as PD } from "./_assiettes";

/**
 * Annulation ou gel (dette perpétuelle à taux nul) d'une partie de la dette publique.
 * - Annulation : le stock de dette baisse l'année de l'opération ; plus d'intérêts sur cette part.
 * - Dette perpétuelle à taux nul : le stock reste dans la dette (Maastricht), mais ne porte plus intérêt.
 * - Sur les titres de la Banque de France, les intérêts versés revenaient en partie à l'État (IS, dividende) :
 *   la part « retour » de l'économie d'intérêts est perdue en recettes.
 * - Prime de risque sur les nouvelles émissions : prime de crédibilité choisie, plus, en cas de décote sur toute
 *   la dette, l'effet mesuré par Cruces et Trebesch ; décroissance linéaire.
 */
export const detteAnnulation: MeasureDef = {
  id: "dette-annulation",
  label: "Annulation ou gel d'une partie de la dette publique",
  categorie: "etat",
  description: `Annuler une part de la dette, ou la convertir en dette perpétuelle à taux nul. La Banque de France détient ${BDF.encoursJuin2026} Md€ de titres publics français (30/06/2026, coût amorti ; ${BDF.encours2025} Md€ fin 2025), entièrement à ses risques. Les intérêts qu'elle encaisse reviennent en partie à l'État par son résultat (${BDF.versementEtat2019} Md€ versés en 2019, ${BDF.versementEtat2025} au titre de 2025) : selon le rapport Arthuis, annuler ces titres serait « un jeu à somme nulle » pour les comptes publics. Une annulation dépasserait de loin ses capitaux propres (${BDF.capitauxPropres} Md€). La BCE la juge contraire au traité (article 123 du TFUE) : la prime de risque sur les nouveaux emprunts mesure ce coût de crédibilité. Une conversion en dette perpétuelle laisse la dette au sens de Maastricht inchangée.`,
  sources: [...BDF.sources, ...PD.sources],
  params: [
    {
      id: "forme", label: "Forme", defaut: "perpetuelle", nature: "politique",
      options: [
        { valeur: "perpetuelle", label: "Dette perpétuelle à taux nul (« gel ») : reste dans la dette, sans intérêt" },
        { valeur: "annulation", label: "Annulation : la dette baisse" },
      ],
    },
    {
      id: "cible", label: "Dette visée", defaut: "banqueCentrale", nature: "politique",
      options: [
        { valeur: "banqueCentrale", label: "Titres détenus par la Banque de France (programmes d'achats de l'Eurosystème)" },
        { valeur: "toute", label: "Toute la dette : décote sur tous les créanciers (toujours une annulation)" },
      ],
    },
    { id: "part", label: "Part de la dette visée", unite: "%", min: 0, max: 100, pas: 5, defaut: 100, nature: "politique" },
    { id: "annee", label: "Année de l'opération", unite: "", min: 2027, max: 2040, pas: 1, defaut: 2027, nature: "politique" },
    {
      id: "encours", label: "Titres détenus par la Banque de France l'année de l'opération", unite: "Md€", min: 0, max: 700, pas: 10, defaut: BDF.encoursJuin2026, nature: "hypothese",
      aide: `${BDF.encoursJuin2026} Md€ au 30/06/2026 ; le stock baisse d'environ ${BDF.encours2025 - BDF.encoursJuin2026} Md€ par semestre, car les titres échus ne sont plus réinvestis`,
    },
    {
      id: "retour", label: "Part des intérêts économisés qui revenait à l'État par la Banque de France", unite: "%", min: 0, max: 100, pas: 5, defaut: 100, nature: "hypothese",
      aide: "100 % : « jeu à somme nulle » (rapport Arthuis). Moins si la Banque de France ne distribuait pas son résultat (pertes 2023-2024). Ne porte que sur les titres de la Banque de France",
    },
    {
      id: "prime", label: "Prime de crédibilité sur les nouveaux emprunts", unite: "pt", min: 0, max: 3, pas: 0.1, defaut: PD.primeCredibilite, nature: "hypothese",
      aide: "Aucune estimation publiée pour un pays de la zone euro : 0,5 point reprend une illustration de BNP Paribas (2021). Une décote sur toute la dette ajoute l'effet mesuré par Cruces et Trebesch (≈ 0,07 point par point de décote la 1re année)",
    },
    { id: "dureePrime", label: "Durée de la prime", unite: "ans", min: 1, max: 15, pas: 1, defaut: 5, nature: "hypothese", aide: "Décroissance linéaire jusqu'à zéro. Cruces et Trebesch : effet significatif jusqu'à 7 ans" },
  ],
  instrument: "structurel",
  incertitude: "forte",
  effetsNonChiffres: [
    "Fonds propres négatifs de la Banque de France, et recapitalisation éventuelle par l'État",
    "Pertes des créanciers privés (banques, assureurs, épargnants) en cas de décote sur toute la dette",
    "Sortie du cadre des traités européens (article 123 du TFUE)",
  ],
  apply(p, ctx) {
    const k0 = num(p, "annee") - ctx.hyp.anneeDebut;
    const t = ctx.k - Math.max(0, k0);
    if (t < 0) return {};
    const part = num(p, "part") / 100;
    const toute = str(p, "cible") === "toute";
    // Montant visé, figé l'année de l'opération (en Md€ courants).
    const visee = toute ? part * (ctx.dettePrecedente ?? 0) : part * num(p, "encours");
    // Part des titres de la Banque de France touchée (elle subit la même décote que les autres créanciers).
    const bdf = part * num(p, "encours");
    // Une décote sur toute la dette est une annulation (le montant est figé l'année de l'opération).
    const perpetuelle = !toute && str(p, "forme") === "perpetuelle";
    // Prime de risque : crédibilité choisie, plus l'effet d'une décote sur les créanciers privés (Cruces et Trebesch).
    const decroit = (duree: number) => Math.max(0, 1 - t / duree);
    let prime = num(p, "prime") * decroit(num(p, "dureePrime"));
    if (toute && t < PD.dureeMax) {
      const coef = t <= 3 ? PD.parPointDecoteAn1 + ((PD.parPointDecoteAn4 - PD.parPointDecoteAn1) * t) / 3 : PD.parPointDecoteAn4 * (PD.dureeMax - t) / (PD.dureeMax - 3);
      prime += coef * part * 100;
    }
    // Recettes perdues : ce que la Banque de France aurait reversé sur les intérêts de ses titres.
    const perte = (num(p, "retour") / 100) * (ctx.tauxApparentPrecedent ?? 0) * bdf;
    return {
      recettes: perte ? { autresRecettes: -perte } : undefined,
      dette: {
        annulee: !perpetuelle && t === 0 ? visee : 0,
        sansInteret: perpetuelle ? visee : 0,
        primeRisque: prime,
        // L'année de l'opération, la dette de l'année précédente contient encore ces titres.
        consolidee: !perpetuelle && t >= 1 ? bdf : 0,
      },
    };
  },
};
