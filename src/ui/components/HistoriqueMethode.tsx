import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BASELINE, HISTORIQUE } from "../../data";
import { PRESETS, rejouerHistorique, soldePrimairePct } from "../../engine";
import { OBSERVE, SCENARIO_COLOR } from "../colors";
import { num, signe } from "../format";
import { ThTri, useTri } from "./Triable";

const DEPARTS = [2000, 2010, 2015, 2020];

interface Ligne { annee: number; detteObs: number; detteMoteur: number; deficitObs: number; deficitMoteur: number; interetsObs: number; interetsMoteur: number; primaire: number }
/** Tri du tableau : les colonnes « publié / moteur » se trient sur l'écart (moteur − publié). */
const CLES = {
  annee: (l: Ligne) => l.annee,
  primaire: (l: Ligne) => l.primaire,
  interets: (l: Ligne) => l.interetsMoteur - l.interetsObs,
  deficit: (l: Ligne) => l.deficitMoteur - l.deficitObs,
  dette: (l: Ligne) => l.detteMoteur - l.detteObs,
};
const TRI_ECART = "Trié sur l'écart moteur − publié";

/**
 * Contrôle du moteur sur les années passées : on lui donne ce qui est observé (croissance, déflateur, taux à 10 ans,
 * solde primaire, ajustement stock-flux) et il recalcule intérêts, déficit et dette, à comparer aux comptes publiés.
 */
export function HistoriqueMethode() {
  const [debut, setDebut] = useState(2015);
  const fin = BASELINE.annee;
  const rejeu = useMemo(() => rejouerHistorique(HISTORIQUE, debut, fin, PRESETS.central, BASELINE), [debut, fin]);
  const t = useTri<keyof typeof CLES>(); // le tableau seulement : le graphique garde l'ordre des années
  const lignes: Ligne[] = rejeu.annees.map((y) => {
    const o = HISTORIQUE.annees.find((a) => a.annee === y.annee)!;
    return {
      annee: y.annee,
      detteObs: o.dettePct, detteMoteur: y.dettePct,
      deficitObs: o.deficitPct, deficitMoteur: y.deficitPct,
      interetsObs: o.interetsPct, interetsMoteur: (y.interets / y.pib) * 100,
      primaire: soldePrimairePct(o),
    };
  });
  const f1 = (x: number) => num(x, 1);
  /** Écart du modèle : mis en relief au-delà de 0,5 point, sans sens « favorable » (ce n'est pas un résultat de politique). */
  const e = (x: number) => <small className={Math.abs(x) >= 0.5 ? "ecart-fort" : ""}>{signe(x, f1)}</small>;
  return (
    <section>
      <p>
        Pour les années passées, les résultats sont connus. On donne au moteur ce qui a été observé : croissance en volume, déflateur du PIB,
        taux à 10 ans, solde primaire (la politique effectivement menée) et ajustement stock-flux. Il recalcule lui-même la charge d'intérêts
        (renouvellement de la dette au taux de marché), le déficit (intérêts − solde primaire) et la dette (dette de l'an passé + déficit +
        ajustement stock-flux). Aucun programme n'intervient. Les tests automatiques vérifient ces écarts à chaque modification du moteur.
      </p>
      <div className="horizon" role="group" aria-label="Départ du rejeu">
        <span>Départ</span>
        {DEPARTS.map((d) => <button key={d} className={d === debut ? "on" : ""} aria-pressed={d === debut} onClick={() => setDebut(d)}>{d}</button>)}
      </div>
      <figure className="graphe">
        <figcaption>Dette publique (% du PIB) : comptes publiés et moteur</figcaption>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={lignes} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#eee" vertical={false} />
            <XAxis dataKey="annee" tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={{ stroke: "#ccc" }} />
            <YAxis tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={false} width={40} domain={["auto", "auto"]} tickFormatter={(v) => f1(Number(v))} />
            <Tooltip formatter={(v) => `${f1(Number(v))} %`} labelFormatter={(l) => `Année ${l}`} />
            <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: "#333" }}>{v}</span>} />
            <Line isAnimationActive={false} type="linear" dataKey="detteObs" name="Observé (Eurostat)" stroke={OBSERVE} strokeWidth={2} dot={false} />
            <Line isAnimationActive={false} type="linear" dataKey="detteMoteur" name="Recalculé par le moteur" stroke={SCENARIO_COLOR} strokeWidth={2} strokeDasharray="5 4" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </figure>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <ThTri t={t} col="annee">Année</ThTri><ThTri t={t} col="primaire">Solde primaire observé</ThTri>
              <ThTri t={t} col="interets" aide={TRI_ECART}>Intérêts : publiés / moteur</ThTri>
              <ThTri t={t} col="deficit" aide={TRI_ECART}>Déficit : publié / moteur</ThTri>
              <ThTri t={t} col="dette" aide={TRI_ECART}>Dette : publiée / moteur</ThTri>
            </tr>
          </thead>
          <tbody>
            {t.appliquer(lignes, (col, l) => CLES[col](l)).map((l) => (
              <tr key={l.annee}>
                <td>{l.annee}</td>
                <td>{signe(l.primaire, f1)}</td>
                <td>{f1(l.interetsObs)} / {f1(l.interetsMoteur)} {e(l.interetsMoteur - l.interetsObs)}</td>
                <td>{f1(l.deficitObs)} / {f1(l.deficitMoteur)} {e(l.deficitMoteur - l.deficitObs)}</td>
                <td>{f1(l.detteObs)} / {f1(l.detteMoteur)} {e(l.detteMoteur - l.detteObs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted petit">
        En % du PIB ; l'écart (moteur − publié) est mis en relief au-delà de 0,5 point. Écarts connus : de 2009 à 2016, le moteur refinance toute la dette
        au taux à 10 ans alors que l'État empruntait aussi à court terme, presque gratuitement : il surestime les intérêts. En 2021-2023, il ne
        modélise pas les obligations indexées sur l'inflation, dont l'indexation compte comme intérêts : il les sous-estime. Le chômage n'est pas
        rejoué (il faudrait l'écart de production observé).
      </p>
      <h3>Sources des données historiques</h3>
      <ul>
        {Object.entries(HISTORIQUE.sources).map(([k, s]) => (
          <li key={k}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.titre}</a> : s.titre}</li>
        ))}
      </ul>
    </section>
  );
}
