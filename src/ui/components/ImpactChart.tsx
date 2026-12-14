import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Projection } from "../../engine";
import type { UiState } from "../state";
import { md1, signe } from "../format";
import { couper, useEtroit } from "../useEtroit";

interface Props { state: UiState; proj: Projection; anneeFin: number }

const POS = "#257de0"; // pôle « améliore le solde »
const NEG = "#ec4647"; // pôle « dégrade le solde »

export function ImpactChart({ state, proj, anneeFin }: Props) {
  const etroit = useEtroit();
  const annee = Math.min(state.hyp.anneeDebut + 4, anneeFin);
  const y = proj.annees.find((a) => a.annee === annee);
  if (!y) return null;
  const data = state.mesures
    .filter((m) => m.enabled && m.template !== "non-chiffree")
    .map((m) => ({ label: m.label, valeur: y.effetMesures[m.uid] ?? 0 }))
    .sort((a, b) => a.valeur - b.valeur);
  if (data.length === 0) return null;
  const total = data.reduce((s, d) => s + d.valeur, 0);
  return (
    <figure className="graphe large">
      <figcaption>
        Effet direct de chaque mesure sur le solde public en {annee} (Md€, avant rétroactions) — total {signe(total, md1)}
        <small> · bleu : améliore le solde · rouge : le dégrade</small>
      </figcaption>
      <ResponsiveContainer width="100%" height={Math.max(120, data.length * 30 + 40)}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }} barCategoryGap={2}>
          <CartesianGrid stroke="#eee" horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="label" width={etroit ? 120 : 260} tick={{ fontSize: 11, fill: "#333" }} tickLine={false} axisLine={false} tickFormatter={(v) => (etroit ? couper(String(v), 20) : String(v))} />
          <ReferenceLine x={0} stroke="#999" />
          <Tooltip formatter={(v) => signe(Number(v), md1)} />
          <Bar isAnimationActive={false} dataKey="valeur" name="Effet sur le solde" radius={4} maxBarSize={18}>
            {data.map((d, i) => <Cell key={i} fill={d.valeur >= 0 ? POS : NEG} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
