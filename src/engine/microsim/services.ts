import type { LegislationIR, Population, ReformeIR, VarianteBareme } from "./types";
import { appliquerReforme, calculIR } from "./ir";
import { CacheLRU } from "../cache";

export interface ImpactDecile {
  bande: string;
  foyers: number;
  impotAvant: number; // € moyen par foyer
  impotApres: number;
}

export interface ImpactIR {
  totalAvant: number; // Md€ (année des revenus de la législation)
  totalApres: number;
  ratio: number; // totalApres / totalAvant − 1
  parBande: ImpactDecile[];
}

/** Service de micro-simulation injecté dans les mesures via le contexte (le moteur ne lit aucune donnée). */
export interface MicrosimIR {
  legislation: LegislationIR;
  variantes: VarianteBareme[];
  cache: CacheLRU<ImpactIR>;
  impact(r: ReformeIR): ImpactIR;
}

export function creerMicrosimIR(pop: Population, leg: LegislationIR, variantes: VarianteBareme[] = []): MicrosimIR {
  const base = calculIR(pop, leg);
  const cache = new CacheLRU<ImpactIR>(500);
  return {
    legislation: leg,
    variantes,
    cache,
    impact(r) {
      return cache.get(JSON.stringify(r), () => calculer(r));
    },
  };
  function calculer(r: ReformeIR): ImpactIR {
      // Une variante remplace tout le barème : les taux des 4 tranches actuelles sont alors ignorés.
      const v = r.variante ? variantes.find((x) => x.id === r.variante) : undefined;
      const res = calculIR(pop, v ? appliquerReforme({ ...leg, bareme: v.bareme }, { ...r, taux: undefined }) : appliquerReforme(leg, r));
      const parBande: ImpactDecile[] = pop.bandes.map((b) => ({ bande: b.id, foyers: 0, impotAvant: 0, impotApres: 0 }));
      for (let i = 0; i < pop.n; i++) {
        const d = parBande[pop.bande[i]], w = pop.poids[i];
        d.foyers += w;
        d.impotAvant += w * base.net[i];
        d.impotApres += w * res.net[i];
      }
      for (const d of parBande) { d.impotAvant /= d.foyers; d.impotApres /= d.foyers; }
      return { totalAvant: base.totalNet / 1e9, totalApres: res.totalNet / 1e9, ratio: res.totalNet / base.totalNet - 1, parBande };
  }
}
