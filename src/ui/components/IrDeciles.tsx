import { useMemo } from "react";
import type { Params } from "../../engine";
import { reformeIR } from "../../engine";
import { SERVICES } from "../../data";
import { num, signe } from "../format";

/** Effet d'une réforme du barème de l'IR par tranche de revenu (€ par foyer et par an, revenus 2024). */
export function IrDeciles({ params }: { params: Params }) {
  const impact = useMemo(() => SERVICES.ir?.impact(reformeIR(params)), [params]);
  if (!impact) return null;
  const max = Math.max(1, ...impact.parBande.map((b) => Math.abs(b.impotApres - b.impotAvant)));
  return (
    <div className="ir-deciles">
      <div className="ir-titre">
        Variation de l'IR par foyer, selon le revenu par part (micro-simulation, revenus 2024) :{" "}
        <strong>{signe(impact.totalApres - impact.totalAvant, (x) => `${num(x, 2)} Md€`)}</strong>
      </div>
      <div className="table-wrap"><table>
        <thead>
          <tr><th>Tranche</th><th>Impôt moyen</th><th colSpan={2}>Variation €/an</th></tr>
        </thead>
        <tbody>
          {impact.parBande.map((b) => {
            const d = b.impotApres - b.impotAvant;
            return (
              <tr key={b.bande}>
                <td>{b.bande}</td>
                <td className="nombre">{num(b.impotAvant, 0)} €</td>
                <td className="nombre">{Math.abs(d) < 0.5 ? "0" : signe(d, (x) => num(x, 0))}</td>
                <td className="barre"><span className={d >= 0 ? "hausse" : "baisse"} style={{ width: `${(Math.abs(d) / max) * 100}%` }} /></td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      <div className="muted petit">Bleu-vert : le foyer paie moins ; orange : il paie plus. D1…D9 : déciles de foyers ; P90-99, P99-99,9, P99,9-100 : les 10 % les plus aisés découpés. Hors réactions des contribuables.</div>
    </div>
  );
}
