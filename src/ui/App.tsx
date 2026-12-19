import { compterOnglet } from "./audience";
import { useEffect, useMemo, useReducer, useState } from "react";
import { BASELINE, PROGRAMMES, SERVICES } from "../data";
import { projeter } from "./projeter";
import { repartitionChiffres, type PresetId } from "../engine";
import { DEBUTS, type Debut } from "./historique";
import { HORIZONS, ecartsAuProgramme, encodeState, etatDepuisAdresse, reducer } from "./state";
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
import { VerificationsPanel } from "./components/VerificationsPanel";
import { SynthesePanel } from "./components/SynthesePanel";
import { FournisseurRenvoi, Renvoi, mettreEnVue, type Cible } from "./renvoi";
import { ESPACES, ecrireAdresse, espaceDe, lireAdresse, premierOnglet, type Espace, type Onglet } from "./navigation";

export function App() {
  const [state, dispatch] = useReducer(reducer, undefined, () => etatDepuisAdresse(window.location.hash));
  const [adresse] = useState(() => lireAdresse(window.location.hash));
  const [onglet, setOnglet] = useState<Onglet>(adresse.onglet);
  // Ancre d'un renvoi (#a=…) : l'élément visé est mis en vue une fois l'onglet affiché.
  const [ancre, setAncre] = useState<string | null>(adresse.ancre);
  const [saut, setSaut] = useState(0); // relance la mise en vue quand on renvoie deux fois vers la même ancre
  // Dernier onglet ouvert dans chaque espace : on y revient en changeant d'espace.
  const [dernier, setDernier] = useState<Record<Espace, Onglet>>(() => ({
    public: espaceDe(adresse.onglet) === "public" ? adresse.onglet : premierOnglet("public"),
    coulisses: espaceDe(adresse.onglet) === "coulisses" ? adresse.onglet : premierOnglet("coulisses"),
  }));
  const [debut, setDebut] = useState<Debut>(2015);
  const espace = espaceDe(onglet);

  /** Ouvre un onglet ; avec une ancre, met en vue l'élément qui porte cet identifiant. */
  const ouvrir = (o: Onglet, a: string | null = null) => {
    setOnglet(o);
    setAncre(a);
    setSaut((n) => n + 1);
    setDernier((d) => ({ ...d, [espaceDe(o)]: o }));
    if (!a) window.scrollTo({ top: 0 });
  };

  useEffect(() => compterOnglet(onglet), [onglet]);

  useEffect(() => {
    window.history.replaceState(null, "", ecrireAdresse(onglet, ancre, encodeState(state)));
  }, [state, onglet, ancre]);

  // Mise en vue de l'ancre : certains onglets chargent leurs données après coup, on réessaie pendant quelques secondes.
  useEffect(() => {
    if (!ancre) return;
    let essais = 0;
    let minuterie: ReturnType<typeof setTimeout>;
    const chercher = () => {
      const el = document.getElementById(ancre);
      if (el) {
        mettreEnVue(el);
        el.classList.add("cible-renvoi");
        minuterie = setTimeout(() => el.classList.remove("cible-renvoi"), 2500);
      } else if (essais++ < 40) minuterie = setTimeout(chercher, 100);
      else window.scrollTo({ top: 0 }); // élément absent (mesure retirée, ligne filtrée) : haut de l'onglet
    };
    minuterie = setTimeout(chercher, 0);
    return () => clearTimeout(minuterie);
  }, [onglet, ancre, saut]);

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

  /** Renvoi vers un programme : le choisir remplace le scénario en cours, d'où la confirmation s'il a été modifié. */
  const voirProgramme = (id: string, o: Onglet = "synthese", a: string | null = null) => {
    if (id !== state.programmeId) {
      const p = PROGRAMMES.find((x) => x.id === id);
      const n = ecarts.total;
      if (n > 0 && !window.confirm(`Ouvrir « ${p?.label ?? id} » remplace le programme en cours et efface vos réglages (${n} modification${n > 1 ? "s" : ""}). Continuer ?`)) return;
      dispatch({ type: "programme", id });
    }
    ouvrir(o, a ?? (o === "synthese" ? "synthese-programme" : null));
  };
  const renvoi = { aller: (c: Cible) => ouvrir(c.onglet, c.ancre ?? null), voirProgramme, ancre };

  return (
    <FournisseurRenvoi value={renvoi}>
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
        <nav className="navigation" aria-label="Navigation du site">
          <div className="espaces" role="group" aria-label="Espaces du site">
            {ESPACES.map((e) => (
              <button key={e.id} type="button" className={`espace-${e.id}${e.id === espace ? " on" : ""}`} aria-pressed={e.id === espace} title={e.aide}
                onClick={() => e.id !== espace && ouvrir(dernier[e.id])}>
                {e.label}
              </button>
            ))}
          </div>
          {ESPACES.find((e) => e.id === espace)!.rangees.map((r, _i, rs) => (
            <div key={r.titre} className="tabs" role="group" aria-label={r.titre}>
              {rs.length > 1 && <span className="rangee-titre">{r.titre}</span>}
              {r.onglets.map((o) => (
                <button key={o.id} type="button" className={o.id === onglet ? "on" : ""} aria-current={o.id === onglet ? "page" : undefined} onClick={() => ouvrir(o.id)}>{o.label}</button>
              ))}
            </div>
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
            {onglet !== "simulation" && <> <Renvoi vers="simulation" ancre="mesures">Voir les mesures dans l'Atelier</Renvoi>.</>}
          </span>
          <button onClick={() => dispatch({ type: "programme", id: state.programmeId })}>Revenir au programme d'origine</button>
        </div>
      )}

      <p className="avertissement">
        Outil d'<strong>ordres de grandeur</strong>, pas un modèle macroéconomique officiel. Les chiffrages sont ceux de nos hypothèses,
        toutes visibles et modifiables. Les programmes 2027 sont <strong>provisoires</strong>, les sources sont indiquées pour chaque mesure.
      </p>

      {onglet === "synthese" && <SynthesePanel state={state} dispatch={dispatch} ouvrir={ouvrir} />}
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
      {onglet === "verifications" && <VerificationsPanel />}
      <footer className="pied">
        <a href="https://github.com/ptempier/simu-budget" target="_blank" rel="noreferrer">Code source et données sur GitHub</a>
        {" · "}code sous licence AGPL v3, données sous ODbL 1.0, textes sous CC BY-SA 4.0
      </footer>
    </div>
    </FournisseurRenvoi>
  );
}
