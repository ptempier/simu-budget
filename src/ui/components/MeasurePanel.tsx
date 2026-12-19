import { useEffect, useState, type Dispatch } from "react";

interface EffetMarginal { dette: number; direct: number }
const TAILLE_PAQUET = 8;
import type { Baseline, MeasureInstance, Programme } from "../../engine";
import { MEASURES, defaultParams, getMeasure } from "../../engine";
import { CATALOGUE } from "../../data";
import { projeter } from "../projeter";
import type { Action, UiState } from "../state";
import { MeasureCard } from "./MeasureCard";
import { Renvoi } from "../renvoi";
import { candidatPolradar } from "../liens";

interface Props {
  state: UiState;
  dispatch: Dispatch<Action>;
  programme?: Programme;
  baseline: Baseline;
  /** Écran étroit : les résultats passent au-dessus des mesures, ce lien y remonte. */
  voirResultats?: () => void;
}

export function MeasurePanel({ state, dispatch, programme, baseline, voirResultats }: Props) {
  const [deplie, setDeplie] = useState(false);
  const [versionDepli, setVersionDepli] = useState(0);
  const basculerTout = () => { setDeplie(!deplie); setVersionDepli((v) => v + 1); };
  const anneeFin = baseline.annee + state.horizon;
  const anneeQuinquennat = state.hyp.anneeDebut + 4;

  // Effet marginal de chaque mesure sur la dette : scénario − scénario sans la mesure.
  // Une projection par mesure active (≈ 100 pour un gros programme) : calcul différé de 250 ms après le dernier
  // changement, puis par paquets pour ne pas figer la page ; les cartes gardent l'ancien chiffre en attendant.
  // Toujours à l'horizon maximal (même cache que la projection principale), puis lecture de l'année voulue.
  const [marginal, setMarginal] = useState<Record<string, EffetMarginal>>({});
  const [enCours, setEnCours] = useState(false);
  useEffect(() => {
    let annule = false;
    const minuteries: ReturnType<typeof setTimeout>[] = [];
    setEnCours(true);
    minuteries.push(setTimeout(() => {
      const avec = projeter({ mesures: state.mesures, hyp: state.hyp });
      const dette = (p: typeof avec) => p.annees.find((y) => y.annee === anneeFin)?.dettePct ?? p.annees[p.annees.length - 1].dettePct;
      const quinq = avec.annees.find((y) => y.annee === anneeQuinquennat);
      const res: Record<string, EffetMarginal> = {};
      const actives = state.mesures.filter((m) => m.enabled);
      for (const m of state.mesures) if (!m.enabled) res[m.uid] = { dette: 0, direct: 0 };
      const paquet = (i: number) => {
        if (annule) return;
        for (const m of actives.slice(i, i + TAILLE_PAQUET)) {
          const sans = projeter({ mesures: state.mesures.map((x) => (x.uid === m.uid ? { ...x, enabled: false } : x)), hyp: state.hyp });
          res[m.uid] = { dette: dette(avec) - dette(sans), direct: quinq?.effetMesures[m.uid] ?? 0 };
        }
        if (i + TAILLE_PAQUET < actives.length) minuteries.push(setTimeout(() => paquet(i + TAILLE_PAQUET), 0));
        else { setMarginal(res); setEnCours(false); }
      };
      paquet(0);
    }, 250));
    return () => { annule = true; minuteries.forEach(clearTimeout); };
  }, [state.mesures, state.hyp, anneeFin, anneeQuinquennat]);

  return (
    <aside className="mesures" id="mesures">
      {voirResultats && <button type="button" className="lien saut" onClick={voirResultats}>↑ Voir les résultats</button>}
      {programme && (
        <div className="programme-info">
          <h2>{programme.label}</h2>
          <p className="candidat">{programme.candidat} · <span className={`statut ${programme.statut}`}>{programme.statut}</span>
            {programme.id !== "reference" && <> · <Renvoi vers="synthese" ancre="synthese-programme">synthèse</Renvoi></>}
            {candidatPolradar(programme) && <> · <Renvoi vers="chiffrages" titre="Montants publiés par le candidat, relevés par Polradar (coulisses)">chiffrages publiés</Renvoi></>}
          </p>
          <p>{programme.description}</p>
          {programme.chiffrageAnnonce && <p className="chiffrage"><strong>Chiffrage annoncé ou publié :</strong> {programme.chiffrageAnnonce}</p>}
          {programme.sources.length > 0 && (
            <details>
              <summary>Sources du programme</summary>
              <ul>{programme.sources.map((s, i) => <li key={i}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.titre}</a> : s.titre}</li>)}</ul>
            </details>
          )}
        </div>
      )}
      <h3>Mesures <small>(effet sur le solde en {anneeQuinquennat} · effet sur la dette en {anneeFin}){enCours && " · calcul…"}</small></h3>
      {state.mesures.length > 0 && <button className="lien" onClick={basculerTout}>{deplie ? "Replier toutes les mesures" : "Déplier toutes les mesures"}</button>}
      {state.mesures.length === 0 && <p className="vide">Aucune mesure : c'est la situation de référence. Ajoutez des mesures ci-dessous.</p>}
      {state.mesures.map((m) => (
        <MeasureCard key={`${m.uid}-${versionDepli}`} deplie={deplie} m={m} origin={state.origin[m.uid]} effet={marginal[m.uid]} anneeQuinquennat={anneeQuinquennat} anneeFin={anneeFin} dispatch={dispatch} />
      ))}
      <AddMeasure dispatch={dispatch} />
    </aside>
  );
}

function AddMeasure({ dispatch }: { dispatch: Dispatch<Action> }) {
  const [choix, setChoix] = useState("");
  const ajouter = () => {
    if (!choix) return;
    const uid = `perso-${Date.now().toString(36)}`;
    let mesure: MeasureInstance;
    if (choix.startsWith("cat:")) {
      const c = CATALOGUE.find((x) => x.uid === choix.slice(4))!;
      mesure = { ...c, uid, perso: true, params: { ...defaultParams(getMeasure(c.template)), ...c.params } };
    } else {
      const def = getMeasure(choix.slice(4));
      mesure = { uid, template: def.id, label: def.label, enabled: true, params: defaultParams(def), perso: true };
    }
    dispatch({ type: "add", mesure });
    setChoix("");
  };
  return (
    <div className="ajout">
      <select value={choix} onChange={(e) => setChoix(e.target.value)}>
        <option value="">+ Ajouter une mesure…</option>
        <optgroup label="Mesures prêtes à l'emploi">
          {CATALOGUE.map((c) => <option key={c.uid} value={`cat:${c.uid}`}>{c.label}</option>)}
        </optgroup>
        <optgroup label="Modèles à paramétrer">
          {MEASURES.map((m) => <option key={m.id} value={`tpl:${m.id}`}>{m.label}</option>)}
        </optgroup>
      </select>
      <button onClick={ajouter} disabled={!choix}>Ajouter</button>
    </div>
  );
}
