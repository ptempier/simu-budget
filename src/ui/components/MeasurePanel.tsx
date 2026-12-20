import { useEffect, useState, type Dispatch } from "react";

interface EffetMarginal { dette: number; direct: number }
const TAILLE_PAQUET = 8;
import type { Baseline, Categorie, MeasureInstance, Programme } from "../../engine";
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

/** Grands thèmes du menu d'ajout, dans l'ordre d'affichage. */
const THEMES: { id: Categorie; label: string }[] = [
  { id: "fiscalite", label: "Impôts et taxes" },
  { id: "retraites", label: "Retraites" },
  { id: "secu", label: "Santé et Sécurité sociale" },
  { id: "social", label: "Prestations sociales et logement" },
  { id: "travail", label: "Travail et emploi" },
  { id: "etat", label: "État, fonction publique et collectivités" },
  { id: "defense", label: "Défense et international" },
  { id: "autre", label: "Autres" },
];
/** « international » rejoint la défense ; les dépenses ciblées du catalogue sont rangées selon leur poste. */
const THEME_DE: Partial<Record<Categorie, Categorie>> = { international: "defense" };
const THEME_POSTE: Record<string, Categorie> = { ukraine: "defense", defense: "defense", aideInternationale: "defense", ame: "secu" };

interface Choix { valeur: string; label: string; theme: Categorie }

/** Texte cherché : nom de la mesure et nom de son thème (« retraite » trouve aussi l'indexation des pensions). */
const texteCherche = (c: Choix) => normaliser(`${c.label} ${THEMES.find((t) => t.id === c.theme)!.label}`);

function choixPossibles(): Choix[] {
  const theme = (c: Categorie) => THEME_DE[c] ?? c;
  return [
    ...CATALOGUE.map((c) => ({
      valeur: `cat:${c.uid}`,
      label: c.label,
      theme: THEME_POSTE[String(c.params.poste)] ?? theme(getMeasure(c.template).categorie),
    })),
    ...MEASURES.map((m) => ({ valeur: `tpl:${m.id}`, label: `${m.label} (à paramétrer)`, theme: theme(m.categorie) })),
  ];
}

/** Minuscules sans accents, pour une recherche tolérante. */
const normaliser = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function AddMeasure({ dispatch }: { dispatch: Dispatch<Action> }) {
  const [choix, setChoix] = useState("");
  const [recherche, setRecherche] = useState("");
  const tous = choixPossibles();
  const mots = normaliser(recherche).split(/\s+/).filter(Boolean);
  const trouves = tous.filter((c) => mots.every((m) => texteCherche(c).includes(m)));
  const ajouter = (valeur = choix) => {
    if (!valeur) return;
    const uid = `perso-${Date.now().toString(36)}`;
    let mesure: MeasureInstance;
    if (valeur.startsWith("cat:")) {
      const c = CATALOGUE.find((x) => x.uid === valeur.slice(4))!;
      mesure = { ...c, uid, perso: true, params: { ...defaultParams(getMeasure(c.template)), ...c.params } };
    } else {
      const def = getMeasure(valeur.slice(4));
      mesure = { uid, template: def.id, label: def.label, enabled: true, params: defaultParams(def), perso: true };
    }
    dispatch({ type: "add", mesure });
    setChoix("");
    setRecherche("");
  };
  const filtrer = (texte: string) => {
    setRecherche(texte);
    // Un seul résultat : il est présélectionné ; un choix devenu invisible est oublié.
    const m = normaliser(texte).split(/\s+/).filter(Boolean);
    const restants = tous.filter((c) => m.every((x) => texteCherche(c).includes(x)));
    if (restants.length === 1) setChoix(restants[0].valeur);
    else if (!restants.some((c) => c.valeur === choix)) setChoix("");
  };
  return (
    <div className="ajout">
      <label className="ajout-titre" htmlFor="ajout-recherche">Ajouter une mesure</label>
      <input
        id="ajout-recherche"
        type="search"
        placeholder="Rechercher (ex. TVA, retraite, défense)…"
        value={recherche}
        onChange={(e) => filtrer(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && trouves.length === 1) ajouter(trouves[0].valeur); }}
      />
      <div className="ajout-ligne">
        <select value={choix} onChange={(e) => setChoix(e.target.value)} aria-label="Mesure à ajouter">
          <option value="">{recherche ? `${trouves.length} mesure${trouves.length > 1 ? "s" : ""} trouvée${trouves.length > 1 ? "s" : ""}…` : "Choisir une mesure…"}</option>
          {THEMES.map((t) => {
            const liste = trouves.filter((c) => c.theme === t.id);
            return liste.length > 0 && (
              <optgroup key={t.id} label={t.label}>
                {liste.map((c) => <option key={c.valeur} value={c.valeur}>{c.label}</option>)}
              </optgroup>
            );
          })}
        </select>
        <button onClick={() => ajouter()} disabled={!choix}>Ajouter</button>
      </div>
    </div>
  );
}
