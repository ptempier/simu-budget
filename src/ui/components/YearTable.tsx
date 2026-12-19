import type { Projection } from "../../engine";
import { md, num, pct, ton } from "../format";
import { ThTri, useTri } from "./Triable";

interface Props { proj: Projection; ref: Projection; anneeFin: number }

type Annee = Projection["annees"][number];
type Col = "annee" | "pib" | "recettes" | "depenses" | "interets" | "deficit" | "dette" | "detteRef" | "chomage" | "taux";
const CLES: Record<Col, (y: Annee, r: Annee) => number> = {
  annee: (y) => y.annee, pib: (y) => y.pib, recettes: (y) => y.recettes, depenses: (y) => y.depensesPrimaires, interets: (y) => y.interets,
  deficit: (y) => y.deficitPct, dette: (y) => y.dettePct, detteRef: (_y, r) => r.dettePct, chomage: (y) => y.chomage, taux: (y) => y.tauxApparent,
};

export function YearTable({ proj, ref, anneeFin }: Props) {
  const base = proj.annees[0].annee;
  const t = useTri<Col>();
  const refDe = (a: number) => ref.annees.find((x) => x.annee === a)!;
  const lignes = t.appliquer(proj.annees.filter((y) => y.annee <= anneeFin && ((y.annee - base) % 5 === 0 || y.annee === base + 2)), (col, y) => CLES[col](y, refDe(y.annee)));
  return (
    <figure className="graphe large">
      <figcaption>Tableau tous les 5 ans, plus {base + 2} (Md€ courants et % du PIB)</figcaption>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <ThTri t={t} col="annee">Année</ThTri><ThTri t={t} col="pib">PIB</ThTri><ThTri t={t} col="recettes">Recettes</ThTri><ThTri t={t} col="depenses">Dépenses (hors intérêts)</ThTri><ThTri t={t} col="interets">Intérêts</ThTri>
              <ThTri t={t} col="deficit">Déficit</ThTri><ThTri t={t} col="dette">Dette</ThTri><ThTri t={t} col="detteRef">Dette (réf.)</ThTri><ThTri t={t} col="chomage">Chômage</ThTri><ThTri t={t} col="taux">Taux apparent</ThTri>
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
