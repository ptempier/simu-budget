import type { CiblesIR, DonneesIrcom, LegislationIR, Population } from "./types";
import { calculIR } from "./ir";
import { bandes, trancheIrcom } from "./population";

export interface Controle {
  libelle: string;
  simule: number;
  publie: number;
  unite: string;
  source: string;
}

/** Comparaison des agrégats de la population synthétique aux statistiques publiées (affichée dans « Méthode »). */
export function controlesIR(pop: Population, leg: LegislationIR, cibles: CiblesIR, ircom: DonneesIrcom): { globaux: Controle[]; tmi: Controle[]; ircom: Controle[] } {
  const r = calculIR(pop, leg);
  let foyers = 0, sal = 0, pen = 0, f65 = 0;
  const parTranche = ircom.tranches.map(() => ({ foyers: 0, impot: 0 }));
  const tm = cibles.tranchesMarginales;
  const parTmi = tm.taux.map(() => 0);
  for (let i = 0; i < pop.n; i++) {
    const w = pop.poids[i];
    foyers += w; sal += w * pop.salaires[i]; pen += w * pop.pensions[i];
    if (pop.age65[i]) f65 += w;
    const t = parTranche[trancheIrcom(pop.rfr[i], ircom)];
    t.foyers += w; t.impot += w * r.net[i];
    const k = tm.taux.indexOf(r.tmi[i]);
    if (k >= 0) parTmi[k] += w;
  }
  const forfaitaires = bandes(cibles).reduce((s, b) => s + cibles.foyers * b.part * b.parts * b.forfaitairesPart, 0);
  const D = "DGFiP, IR par décile", I = "DGFiP, IRCOM";
  const globaux: Controle[] = [
    { libelle: "Foyers fiscaux", simule: foyers / 1e6, publie: cibles.foyers / 1e6, unite: "M", source: D },
    { libelle: "Impôt sur le revenu net", simule: r.totalNet / 1e9, publie: tm.totalImpotNetMillions / 1e3, unite: "Md€", source: "DGFiP, tranches marginales" },
    { libelle: "Prélèvement forfaitaire (part IR)", simule: r.totalPfu / 1e9, publie: forfaitaires / 1e9, unite: "Md€", source: D },
    { libelle: "Salaires déclarés", simule: sal / 1e9, publie: ircom.total.salaires / 1e9, unite: "Md€", source: I },
    { libelle: "Pensions déclarées", simule: pen / 1e9, publie: ircom.total.pensions / 1e9, unite: "Md€", source: I },
    { libelle: "Foyers de retraités (pensions déclarées)", simule: f65 / 1e6, publie: ircom.total.foyersPensions / 1e6, unite: "M", source: I },
  ];
  const tmi = tm.taux.map((t, k) => ({ libelle: `Foyers au taux marginal de ${Math.round(t * 100)} %`, simule: parTmi[k] / 1e6, publie: tm.foyers[k] / 1e6, unite: "M", source: "DGFiP" }));
  const ir = ircom.tranches
    .map((t, k) => ({ t, k }))
    .filter(({ t }) => t.foyers > 100000)
    .map(({ t, k }) => ({ libelle: `RFR ${t.libelle} € : impôt`, simule: parTranche[k].impot / 1e9, publie: t.impotNet / 1e9, unite: "Md€", source: I }));
  return { globaux, tmi, ircom: ir };
}
