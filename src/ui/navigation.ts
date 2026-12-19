// Navigation : onglets rangés en deux espaces (site public, coulisses), lecture et écriture de l'adresse (#o=…&a=…&d=…).
// Module pur (sans React) : testé dans tests/navigation.test.ts.

export type Onglet =
  | "synthese" | "simulation" | "comparer" | "annonces"
  | "menages" | "population" | "depenses"
  | "chiffrages" | "hypotheses" | "methode" | "verifications";

export type Espace = "public" | "coulisses";

export interface Rangee { titre: string; onglets: { id: Onglet; label: string }[] }

/** Site public : les programmes, puis les sources de données. Coulisses : l'outillage (chiffrages bruts, hypothèses, méthode, vérifications). */
export const ESPACES: { id: Espace; label: string; aide: string; rangees: Rangee[] }[] = [
  {
    id: "public",
    label: "Programmes et données",
    aide: "Les programmes 2027 simulés et les données sur lesquelles reposent les calculs",
    rangees: [
      {
        titre: "Programmes",
        onglets: [
          { id: "synthese", label: "Synthèse" },
          { id: "simulation", label: "Atelier" },
          { id: "comparer", label: "Comparer les programmes" },
          { id: "annonces", label: "Annoncé / simulé" },
        ],
      },
      {
        titre: "Sources de données",
        onglets: [
          { id: "menages", label: "Ménages" },
          { id: "population", label: "Population" },
          { id: "depenses", label: "Dépenses publiques" },
        ],
      },
    ],
  },
  {
    id: "coulisses",
    label: "Coulisses",
    aide: "Outillage : chiffrages bruts des candidats, hypothèses du moteur, méthode et sources, vérifications face aux chiffres publiés",
    rangees: [
      {
        titre: "Coulisses",
        onglets: [
          { id: "chiffrages", label: "Chiffrages Polradar" },
          { id: "hypotheses", label: "Hypothèses" },
          { id: "methode", label: "Méthode & sources" },
          { id: "verifications", label: "Vérifications" },
        ],
      },
    ],
  },
];

export const ONGLETS: { id: Onglet; label: string }[] = ESPACES.flatMap((e) => e.rangees.flatMap((r) => r.onglets));

export const estOnglet = (x: string | undefined | null): x is Onglet => ONGLETS.some((o) => o.id === x);

export function espaceDe(o: Onglet): Espace {
  return ESPACES.find((e) => e.rangees.some((r) => r.onglets.some((x) => x.id === o)))!.id;
}

export const libelleOnglet = (o: Onglet): string => ONGLETS.find((x) => x.id === o)!.label;

/** Premier onglet d'un espace (ouvert quand on passe d'un espace à l'autre pour la première fois). */
export const premierOnglet = (e: Espace): Onglet => ESPACES.find((x) => x.id === e)!.rangees[0].onglets[0].id;

/** Ancre : identifiant d'un élément de la page (lettres, chiffres, tirets, soulignés), pour les renvois. */
const ANCRE = /^[A-Za-z0-9_-]{1,120}$/;

/** Onglet et ancre lus dans l'adresse ; un onglet inconnu ou absent donne la Synthèse. */
export function lireAdresse(hash: string): { onglet: Onglet; ancre: string | null } {
  const o = hash.match(/[#&]o=([a-z]+)/)?.[1];
  const a = hash.match(/[#&]a=([^&]+)/)?.[1];
  let ancre: string | null = null;
  if (a) {
    try {
      const x = decodeURIComponent(a);
      if (ANCRE.test(x)) ancre = x;
    } catch {
      ancre = null;
    }
  }
  return { onglet: estOnglet(o) ? o : "synthese", ancre };
}

/** Adresse écrite par le site : onglet, ancre éventuelle d'un renvoi, puis l'état complet (#d=…, toujours en dernier). */
export function ecrireAdresse(onglet: Onglet, ancre: string | null, etat: string): string {
  return `#o=${onglet}${ancre && ANCRE.test(ancre) ? `&a=${ancre}` : ""}&d=${etat}`;
}

/** Identifiant sûr pour une ancre, à partir d'un uid de mesure ou d'un code. */
export const idAncre = (prefixe: string, x: string): string => `${prefixe}-${x.replace(/[^A-Za-z0-9_-]/g, "_")}`.slice(0, 120);
