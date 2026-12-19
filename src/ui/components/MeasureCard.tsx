import { useState, type Dispatch } from "react";
import type { MeasureInstance, ParamDef, Params } from "../../engine";
import { getMeasure, resolveParams } from "../../engine";
import type { Action } from "../state";
import { md1, num, signe } from "../format";
import { IrDeciles } from "./IrDeciles";
import { idAncre } from "../navigation";
import { Renvoi, useRenvoi } from "../renvoi";

const FIABILITE: Record<string, string> = {
  officiel: "programme officiel",
  presse: "presse",
  tracker: "site de suivi",
  hypothese: "hypothèse",
};

interface Props {
  m: MeasureInstance;
  origin?: Params;
  effet?: { dette: number; direct: number };
  anneeQuinquennat: number;
  anneeFin: number;
  dispatch: Dispatch<Action>;
  /** Curseurs affichés d'emblée (sinon repliés derrière « Régler »). */
  deplie?: boolean;
}

export function MeasureCard({ m, origin, effet, anneeQuinquennat, anneeFin, dispatch, deplie = false }: Props) {
  const def = getMeasure(m.template);
  const params = resolveParams(m);
  const ancreCarte = idAncre("mesure", m.uid);
  const { ancre } = useRenvoi();
  // Carte visée par un renvoi (Synthèse, Ménages, Annoncé / simulé…) : détails ouverts d'emblée.
  const [ouvert, setOuvert] = useState(() => ancre === ancreCarte);
  const [regle, setRegle] = useState(deplie || !!m.perso);
  const modifie = origin !== undefined && JSON.stringify(m.params) !== JSON.stringify(origin);
  const politiques = def.params.filter((p) => p.nature !== "hypothese");
  const hypotheses = def.params.filter((p) => p.nature === "hypothese");
  const chiffree = m.template !== "non-chiffree";

  return (
    <div className={`carte ${m.enabled ? "" : "off"}`} id={ancreCarte}>
      <div className="carte-tete">
        <label className="toggle">
          <input type="checkbox" checked={m.enabled} onChange={() => dispatch({ type: "toggle", uid: m.uid })} />
          <span>{m.label}</span>
        </label>
        <div className="badges">
          {m.fiabilite && <span className={`badge f-${m.fiabilite}`}>{FIABILITE[m.fiabilite]}</span>}
          {m.perso && <span className="badge perso">ajoutée</span>}
          <span className={`badge inc-${def.incertitude}`} title="Incertitude du chiffrage">incertitude {def.incertitude}</span>
        </div>
      </div>
      {chiffree && m.enabled && effet && (
        <div className="effet">
          <span title={`Effet direct sur le solde public en ${anneeQuinquennat}, avant rétroactions`} className={effet.direct >= 0 ? "pos" : "neg"}>
            solde {anneeQuinquennat} : {signe(effet.direct, md1)}
          </span>
          <span title={`Effet total (avec rétroactions et intérêts) sur la dette en ${anneeFin}`} className={effet.dette <= 0 ? "pos" : "neg"}>
            dette {anneeFin} : {signe(effet.dette, (x) => `${num(x, 1)} pt PIB`)}
          </span>
        </div>
      )}
      {!chiffree && <div className="effet muted">Non chiffrée, sans effet sur les calculs</div>}
      {m.annonce && (
        <div className="annonce-ligne" title={m.annonce.note}>
          <Renvoi vers="annonces" ancre={idAncre("annonce", m.uid)} titre="Comparer au chiffre simulé (Annoncé / simulé)">Chiffre annoncé : {signe(m.annonce.montant, md1)}/an</Renvoi>
          {m.annonce.source && <> ({m.annonce.source.url ? <a href={m.annonce.source.url} target="_blank" rel="noreferrer">{m.annonce.source.titre}</a> : m.annonce.source.titre})</>}
        </div>
      )}

      {!regle && politiques.length > 0 && (
        <div className="resume-params muted">{politiques.slice(0, 3).map((p) => `${p.label} : ${valeurLisible(p, params[p.id])}`).join(" · ")}{politiques.length > 3 ? " …" : ""}</div>
      )}
      {regle && politiques.map((p) => (
        <ParamInput key={p.id} p={p} value={params[p.id]} disabled={!m.enabled} onChange={(v) => dispatch({ type: "param", uid: m.uid, id: p.id, value: v })} />
      ))}

      {regle && m.template === "ir-bareme" && m.enabled && <IrDeciles params={params} />}

      <div className="carte-actions">
        {politiques.length > 0 && <button className="lien" onClick={() => setRegle(!regle)} aria-expanded={regle}>{regle ? "Replier" : "Régler"}</button>}
        <button className="lien" onClick={() => setOuvert(!ouvert)}>{ouvert ? "Masquer les détails" : "Détails et hypothèses"}</button>
        {modifie && <button className="lien" onClick={() => dispatch({ type: "reset", uid: m.uid })}>↺ Revenir {m.perso ? "aux valeurs initiales" : "au programme"}</button>}
        {m.perso && <button className="lien danger" onClick={() => dispatch({ type: "remove", uid: m.uid })}>Supprimer</button>}
      </div>

      {ouvert && (
        <div className="details">
          <p>{def.description} <small className="muted">Modèle : <Renvoi vers="methode" ancre={idAncre("modele", def.id)} titre="Fiche du modèle dans la méthode (coulisses)">{def.label}</Renvoi>.</small></p>
          {m.note && <p className="note">⚠ {m.note}</p>}
          {hypotheses.length > 0 && <h4>Hypothèses de chiffrage</h4>}
          {hypotheses.map((p) => (
            <ParamInput key={p.id} p={p} value={params[p.id]} disabled={!m.enabled} onChange={(v) => dispatch({ type: "param", uid: m.uid, id: p.id, value: v })} />
          ))}
          {def.effetsNonChiffres && (
            <>
              <h4>Effets non chiffrés</h4>
              <ul>{def.effetsNonChiffres.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </>
          )}
          {(m.source || m.references?.length || def.sources.length > 0) && <h4>Sources</h4>}
          <ul>
            {[...(m.source ? [m.source] : []), ...(m.references ?? []), ...def.sources].map((s, i) => (
              <li key={i}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.titre}</a> : s.titre}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ParamInput({ p, value, disabled, onChange }: { p: ParamDef; value: number | string; disabled: boolean; onChange: (v: number | string) => void }) {
  if (p.options) {
    return (
      <label className="param">
        <span>{p.label}</span>
        <select value={String(value)} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
          {p.options.map((o) => <option key={o.valeur} value={o.valeur}>{o.label}</option>)}
        </select>
      </label>
    );
  }
  const v = Number(value);
  return (
    <label className="param" title={p.aide}>
      <span>{p.label}</span>
      <input type="range" min={p.min} max={p.max} step={p.pas} value={v} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
      <input type="number" className="valeur" min={p.min} max={p.max} step={p.pas} value={v} disabled={disabled}
        onChange={(e) => e.target.value !== "" && onChange(Number(e.target.value))} />
      <span className="unite">{p.unite}</span>
    </label>
  );
}

/** Valeur d'un paramètre en clair, pour le résumé d'une carte repliée. */
function valeurLisible(p: ParamDef, v: number | string): string {
  if (p.options) return p.options.find((o) => o.valeur === String(v))?.label ?? String(v);
  return `${num(Number(v), Number.isInteger(p.pas ?? 1) ? 0 : 2)}${p.unite ? ` ${p.unite}` : ""}`;
}
