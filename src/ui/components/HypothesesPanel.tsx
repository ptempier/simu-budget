import type { Dispatch } from "react";
import { HYP_LABELS, type Hypotheses } from "../../engine";
import type { Action, UiState } from "../state";

export function HypothesesPanel({ state, dispatch }: { state: UiState; dispatch: Dispatch<Action> }) {
  const keys = Object.keys(HYP_LABELS) as (keyof Hypotheses)[];
  return (
    <main className="hypotheses">
      <p>
        Ces hypothèses s'appliquent à <strong>tous</strong> les programmes. Les multiplicateurs restent les mêmes dans les trois jeux
        prudent, central et optimiste, pour ne favoriser ni la relance ni la rigueur. Modifier une valeur passe en mode « personnalisé ».
      </p>
      <div className="hyp-grid">
        {keys.map((k) => {
          const d = HYP_LABELS[k];
          const v = state.hyp[k];
          if (typeof v === "boolean") {
            return (
              <label key={k} className="param">
                <span>{d.label}</span>
                <input type="checkbox" checked={v} onChange={(e) => dispatch({ type: "hyp", key: k, value: e.target.checked })} />
              </label>
            );
          }
          return (
            <label key={k} className="param">
              <span>{d.label}</span>
              <input type="range" min={d.min} max={d.max} step={d.pas} value={v} onChange={(e) => dispatch({ type: "hyp", key: k, value: Number(e.target.value) })} />
              <input type="number" className="valeur" min={d.min} max={d.max} step={d.pas} value={v}
                onChange={(e) => e.target.value !== "" && dispatch({ type: "hyp", key: k, value: Number(e.target.value) })} />
              <span className="unite">{d.unite}</span>
            </label>
          );
        })}
      </div>
    </main>
  );
}
