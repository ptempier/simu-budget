import { compterOnglet } from "./audience";
import { useEffect, useMemo, useReducer, useState } from "react";
import { BASELINE, PROGRAMMES, SERVICES } from "../data";
import { projeter } from "./projeter";
import { repartitionChiffres, type PresetId } from "../engine";
import { DEBUTS, type Debut } from "./historique";
import { HORIZONS, decodeState, decodeStateV1, ecartsAuProgramme, encodeState, initialState, reducer } from "./state";
import { MeasurePanel } from "./components/MeasurePanel";
import { KpiRow } from "./components/KpiRow";
import { AlertePlafonds } from "./components/AlertePlafonds";
import { TrajectoryCharts } from "./components/TrajectoryCharts";
import { ImpactChart } from "./components/ImpactChart";
import { YearTable } from "./components/YearTable";
import { ComparePanel } from "./components/ComparePanel";
import { HypothesesPanel } from "./components/HypothesesPanel";
import { MethodePanel } from "./components/MethodePanel";
import { PolradarPanel } from "./components/PolradarPanel";
import { AnnoncesPanel } from "./components/AnnoncesPanel";
import { MenagesPanel } from "./components/MenagesPanel";
import { PopulationPanel } from "./components/PopulationPanel";
import { DepensesPanel } from "./components/DepensesPanel";
import { SynthesePanel } from "./components/SynthesePanel";

type Onglet = "synthese" | "simulation" | "comparer" | "menages" | "population" | "depenses" | "annonces" | "chiffrages" | "hypotheses" | "methode";
const ONGLETS: { id: Onglet; label: string }[] = [
  { id: "synthese", label: "Synthèse" },
  { id: "simulation", label: "Atelier" },
  { id: "comparer", label: "Comparer les programmes" },
  { id: "menages", label: "Ménages" },
  { id: "population", label: "Population" },
  { id: "depenses", label: "Dépenses publiques" },
  { id: "annonces", label: "Annoncé / simulé" },
  { id: "chiffrages", label: "Chiffrages Polradar" },
  { id: "hypotheses", label: "Hypothèses" },
  { id: "methode", label: "Méthode & sources" },
];

/** #s=… : scénario complet partagé ; #p=<id> : ouvre directement un programme. */
function etatDepuisUrl() {
  const h = window.location.hash;
  const d = h.match(/[#&]d=([^&]+)/);
  if (d) {
    const etat = decodeState(d[1]);
    if (etat) return etat;
  }
  const s = h.match(/[#&]s=([^&]+)/); // ancien format
  if (s) {
    const etat = decodeStateV1(decodeURIComponent(s[1]));
    if (etat) return etat;
  }
  const p = h.match(/[#&]p=([^&]+)/);
  if (p) return reducer(initialState(), { type: "programme", id: decodeURIComponent(p[1]) });
  return initialState();
}

export function App() {
  const [state, dispatch] = useReducer(reducer, undefined, etatDepuisUrl);
  const [onglet, setOnglet] = useState<Onglet>(() => {
    const o = window.location.hash.match(/[#&]o=([a-z]+)/)?.[1];
    return ONGLETS.some((x) => x.id === o) ? (o as Onglet) : "synthese";
  });
  const [debut, setDebut] = useState<Debut>(2015);

  useEffect(() => compterOnglet(onglet), [onglet]);

  useEffect(() => {
    window.history.replaceState(null, "", `#o=${onglet}&d=${encodeState(state)}`);
  }, [state, onglet]);

  const scenario = useMemo(() => ({ mesures: state.mesures, hyp: state.hyp }), [state.mesures, state.hyp]);
  const proj = useMemo(() => projeter(scenario), [scenario]);
  const ref = useMemo(() => projeter({ mesures: [], hyp: state.hyp }), [state.hyp]);
  const repartition = useMemo(() => repartitionChiffres(BASELINE, state.mesures, state.hyp, SERVICES), [state.mesures, state.hyp]);
  const anneeFin = BASELINE.annee + state.horizon;
  const programme = PROGRAMMES.find((p) => p.id === state.programmeId);
  const ecarts = useMemo(() => ecartsAuProgramme(state), [state]);
  // Horizon et « Depuis » n'agissent que sur les onglets qui tracent une trajectoire datée.
  const temporel = onglet === "simulation" || onglet === "comparer";
  const allerA = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="app">
      <header className="top">
        <h1>
          <a
            href={import.meta.env.BASE_URL}
            className="accueil"
            title="Revenir à l'accueil (situation de référence, réglages effacés)"
            onClick={(e) => { e.preventDefault(); window.location.replace(import.meta.env.BASE_URL); }}
          >
            Simu-Budget
          </a>{" "}
          <small>projections des finances publiques françaises</small>
        </h1>
        <div className="controls">
          <label>
            Programme
            <select value={state.programmeId} onChange={(e) => dispatch({ type: "programme", id: e.target.value })}>
              {[2027, 2022].map((an) => (
                <optgroup key={an} label={an === 2027 ? "Présidentielle 2027" : "Présidentielle 2022"}>
                  {PROGRAMMES.filter((p) => p.election === an).map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label>
            Hypothèses
            <select value={state.presetId} onChange={(e) => dispatch({ type: "preset", id: e.target.value as PresetId })}>
              <option value="prudent">Prudentes</option>
              <option value="central">Centrales</option>
              <option value="optimiste">Optimistes</option>
              {state.presetId === "perso" && <option value="perso">Personnalisées</option>}
            </select>
          </label>
          {temporel && (
            <div className="horizon" role="group" aria-label="Horizon (ans)">
              <span>Horizon (ans)</span>
              {HORIZONS.map((h) => (
                <button key={h} className={h === state.horizon ? "on" : ""} aria-pressed={h === state.horizon} onClick={() => dispatch({ type: "horizon", value: h })}>
                  {h}
                </button>
              ))}
            </div>
          )}
          {temporel && (
            <div className="horizon" role="group" aria-label="Début des courbes" title="Les années avant 2025 sont les comptes observés (Eurostat)">
              <span>Depuis</span>
              {DEBUTS.map((d) => (
                <button key={d} className={d === debut ? "on" : ""} aria-pressed={d === debut} onClick={() => setDebut(d)}>{d}</button>
              ))}
            </div>
          )}
        </div>
        <nav className="tabs" aria-label="Onglets">
          {ONGLETS.map((o) => (
            <button key={o.id} className={o.id === onglet ? "on" : ""} aria-current={o.id === onglet ? "page" : undefined} onClick={() => setOnglet(o.id)}>{o.label}</button>
          ))}
        </nav>
      </header>

      {ecarts.total > 0 && (
        <div className="bandeau-modifie" role="status">
          <span>
            <strong>Programme « {programme?.label ?? state.programmeId} » modifié :</strong>{" "}
            {[
              [ecarts.modifiees, "mesure modifiée", "mesures modifiées"],
              [ecarts.activation, "mesure activée ou désactivée", "mesures activées ou désactivées"],
              [ecarts.ajoutees, "mesure ajoutée", "mesures ajoutées"],
              [ecarts.retirees, "mesure retirée", "mesures retirées"],
            ]
              .filter(([n]) => Number(n) > 0)
              .map(([n, un, plusieurs]) => `${n} ${Number(n) > 1 ? plusieurs : un}`)
              .join(", ")}
            . Les résultats ne sont plus ceux du programme publié.
          </span>
          <button onClick={() => dispatch({ type: "programme", id: state.programmeId })}>Revenir au programme d'origine</button>
        </div>
      )}

      <p className="avertissement">
        Outil d'<strong>ordres de grandeur</strong>, pas un modèle macroéconomique officiel. Les chiffrages sont ceux de nos hypothèses,
        toutes visibles et modifiables. Les programmes 2027 sont <strong>provisoires</strong>, les sources sont indiquées pour chaque mesure.
      </p>

      {onglet === "synthese" && <SynthesePanel state={state} dispatch={dispatch} ouvrir={setOnglet} />}
      {onglet === "simulation" && (
        <main className="simulation">
          <MeasurePanel state={state} dispatch={dispatch} programme={programme} baseline={BASELINE} voirResultats={() => allerA("resultats")} />
          <section className="resultats" id="resultats">
            <button type="button" className="lien saut" onClick={() => allerA("mesures")}>↓ Voir les mesures et les réglages</button>
            <KpiRow proj={proj} ref={ref} annee={anneeFin} repartition={repartition} />
            <AlertePlafonds proj={proj} />
            <TrajectoryCharts proj={proj} ref={ref} anneeFin={anneeFin} debut={debut} />
            <ImpactChart state={state} proj={proj} anneeFin={anneeFin} />
            <YearTable proj={proj} ref={ref} anneeFin={anneeFin} />
          </section>
        </main>
      )}
      {onglet === "comparer" && <ComparePanel state={state} anneeFin={anneeFin} debut={debut} />}
      {onglet === "menages" && <MenagesPanel state={state} />}
      {onglet === "population" && <PopulationPanel />}
      {onglet === "depenses" && <DepensesPanel />}
      {onglet === "annonces" && <AnnoncesPanel state={state} />}
      {onglet === "chiffrages" && <PolradarPanel state={state} dispatch={dispatch} />}
      {onglet === "hypotheses" && <HypothesesPanel state={state} dispatch={dispatch} />}
      {onglet === "methode" && <MethodePanel />}
    </div>
  );
}
