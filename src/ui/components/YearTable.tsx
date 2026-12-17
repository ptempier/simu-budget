import type { Projection } from "../../engine";
import { md, num, pct, ton } from "../format";

interface Props { proj: Projection; ref: Projection; anneeFin: number }

export function YearTable({ proj, ref, anneeFin }: Props) {
  const base = proj.annees[0].annee;
  const lignes = proj.annees.filter((y) => y.annee <= anneeFin && ((y.annee - base) % 5 === 0 || y.annee === base + 2));
  return (
    <figure className="graphe large">
      <figcaption>Tableau tous les 5 ans, plus {base + 2} (Md€ courants et % du PIB)</figcaption>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Année</th><th>PIB</th><th>Recettes</th><th>Dépenses (hors intérêts)</th><th>Intérêts</th>
              <th>Déficit</th><th>Dette</th><th>Dette (réf.)</th><th>Chômage</th><th>Taux apparent</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((y) => {
              const r = ref.annees.find((a) => a.annee === y.annee)!;
              /** Couleur selon l'écart à la référence, en points de PIB. */
              const c = (v: number, vr: number, bonSiHausse: boolean) => ton(v - vr, bonSiHausse);
              const pp = (x: number, p: number) => (x / p) * 100;
              return (
                <tr key={y.annee}>
                  <td>{y.annee}</td>
                  <td>{md(y.pib)}</td>
                  <td>{md(y.recettes)} <small>({pct(y.recettesPct)})</small></td>
                  <td>{md(y.depensesPrimaires)}</td>
                  <td className={c(pp(y.interets, y.pib), pp(r.interets, r.pib), false)}>{md(y.interets)}</td>
                  <td className={c(y.deficitPct, r.deficitPct, false)}>{pct(y.deficitPct)}</td>
                  <td className={c(y.dettePct, r.dettePct, false)}><strong>{pct(y.dettePct)}</strong></td>
                  <td className="muted">{pct(r.dettePct)}</td>
                  <td className={c(y.chomage, r.chomage, false)}>{pct(y.chomage)}</td>
                  <td>{num(y.tauxApparent * 100, 2)} %</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
