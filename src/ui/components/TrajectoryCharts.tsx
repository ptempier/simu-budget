import { useMemo } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BASELINE } from "../../data";
import { indicateursMenages, type IndicateursMenages, type Projection, type YearResult } from "../../engine";
import { NEUTRE, OBSERVE, SCENARIO_COLOR } from "../colors";
import { md1, num } from "../format";
import { anneesObservees, observe, observeMenages, type CleMenages, type CleObservee } from "../historique";

interface Props { proj: Projection; ref: Projection; anneeFin: number; debut: number }

interface Serie {
  key: string;
  titre: string;
  unite: string;
  source: string; // libellé de la courbe observée
  /** Absent : pas de série observée (indicateur qui n'existe que par rapport à la référence). */
  observe?: (annee: number) => number | undefined;
  valeur: (y: YearResult, m: IndicateursMenages) => number | null;
}

const publique = (key: CleObservee, titre: string): Serie => ({
  key, titre, unite: "%", source: "Observé (Eurostat)", observe: (a) => observe(key, a), valeur: (y) => y[key] as number,
});
const menage = (key: Exclude<CleMenages, "inflation">, titre: string, unite: string): Serie => ({
  key, titre, unite, source: "Observé (Insee)", observe: (a) => observeMenages(key, a), valeur: (_y, m) => m[key],
});

const PUBLIQUES: Serie[] = [
  publique("dettePct", "Dette publique (% du PIB)"),
  publique("deficitPct", "Déficit public (% du PIB)"),
  publique("chomage", "Taux de chômage BIT (%)"),
  publique("depensesPct", "Dépenses publiques totales (% du PIB)"),
];
const MENAGES_SERIES: Serie[] = [
  menage("pouvoirAchatUc", "Pouvoir d'achat par unité de consommation (indice 100 en 2025)", ""),
  menage("rdbPct", "Revenu disponible des ménages (% du PIB)", "%"),
  // Pas de graphique des prix : seul l'effet des taxes sur la consommation est modélisé (un palier, souvent nul).
  // Il reste compté dans le pouvoir d'achat (indicateursMenages().ecartPrix).
];

function Graphe({ s, proj, ref, mProj, mRef, anneeFin, debut }: { s: Serie; proj: Projection; ref: Projection; mProj: IndicateursMenages[]; mRef: IndicateursMenages[]; anneeFin: number; debut: number }) {
  const base = proj.annees[0].annee;
  const obs = s.observe;
  // Sans série observée, les années passées restent sur l'axe (vides) pour aligner les graphiques.
  const passe = anneesObservees(debut, base).map((annee) => ({ annee, observe: obs ? obs(annee) : undefined }));
  const futur = proj.annees
    .filter((y) => y.annee <= anneeFin)
    .map((y, i) => ({
      annee: y.annee,
      // L'année de base porte aussi la valeur observée, pour raccorder les deux tracés.
      observe: i === 0 && obs && passe.length ? obs(y.annee) : undefined,
      scenario: s.valeur(y, mProj[i]) ?? undefined,
      reference: s.valeur(ref.annees[i], mRef[i]) ?? undefined,
    }));
  const data = [...passe, ...futur];
  return (
    <figure className="graphe">
      <figcaption>{s.titre}</figcaption>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#eee" vertical={false} />
          <XAxis dataKey="annee" tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={{ stroke: "#ccc" }} />
          <YAxis tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={false} width={40} domain={["auto", "auto"]} tickFormatter={(v) => num(Number(v), 1)} />
          <Tooltip formatter={(v) => `${num(Number(v), 1)}${s.unite ? " " + s.unite : ""}`} labelFormatter={(l) => `Année ${l}`} />
          <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: "#333" }}>{v}</span>} />
          {passe.length > 0 && <ReferenceLine x={base} stroke="#ccc" strokeDasharray="2 3" />}
          {obs && passe.length > 0 && (
            <Line isAnimationActive={false} type="linear" dataKey="observe" name={s.source} stroke={OBSERVE} strokeWidth={2} dot={false} connectNulls={false} />
          )}
          <Line isAnimationActive={false} type="linear" dataKey="reference" name="Référence (politique inchangée)" stroke={NEUTRE} strokeWidth={2} strokeDasharray="5 4" dot={false} />
          <Line isAnimationActive={false} type="linear" dataKey="scenario" name="Scénario" stroke={SCENARIO_COLOR} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function TrajectoryCharts({ proj, ref, anneeFin, debut }: Props) {
  const mProj = useMemo(() => indicateursMenages(proj, BASELINE.menages), [proj]);
  const mRef = useMemo(() => indicateursMenages(ref, BASELINE.menages), [ref]);
  const props = { proj, ref, mProj, mRef, anneeFin, debut };
  const nonAttribue = Math.max(...mProj.filter((m) => m.annee <= anneeFin).map((m) => Math.abs(m.nonAttribue)));
  return (
    <>
      <div className="graphes">
        {PUBLIQUES.map((s) => <Graphe key={s.key} s={s} {...props} />)}
      </div>
      <h3 className="sous-titre">Ménages, en moyenne</h3>
      <div className="graphes">
        {MENAGES_SERIES.map((s) => <Graphe key={s.key} s={s} {...props} />)}
      </div>
      <p className="muted petit">
        Moyenne de tous les ménages (comptabilité nationale), sans dire qui gagne ou perd. Le revenu disponible reçoit les
        prestations en espèces (retraites, allocations, chômage, indemnités journalières) et perd les impôts payés par les ménages
        (impôt sur le revenu, CSG, {Math.round(BASELINE.menages.partCotisationsMenages * 100)} % des cotisations, impôt annuel sur la fortune) ;
        les soins remboursés, les services publics, l'impôt sur les sociétés et les impôts de production n'y entrent pas ; droits de
        succession et contributions exceptionnelles sur le patrimoine non plus (transferts en capital pour l'Insee). Les taxes sur la
        consommation ({Math.round(BASELINE.menages.partTvaMenages * 100)} % de la TVA, carburants) passent dans les prix. Hypothèses : sans mesure, le revenu
        suit le PIB ; un écart de PIB dû aux mesures se transmet au revenu dans la même proportion ; unités de consommation + {num(BASELINE.menages.croissanceUc, 2)} % par an
        (moyenne 2016-2025).
        {nonAttribue > 0.05 && <> <strong>Non attribués :</strong> jusqu'à {md1(nonAttribue)} par an d'« autres impôts » ou « autres recettes » saisis sans module (on ne sait pas qui les paie), laissés hors du revenu des ménages.</>}
        {" "}Sources : <a href={BASELINE.menages.sources[0].url} target="_blank" rel="noreferrer">Insee, revenu disponible et pouvoir d'achat 1960-2025</a>, <a href={BASELINE.menages.sources.at(-1)!.url} target="_blank" rel="noreferrer">Fipeco</a>.
      </p>
    </>
  );
}
