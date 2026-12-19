import { useEffect, useMemo, useState, type Dispatch } from "react";
import { PROGRAMMES } from "../../data";
import { NATURES, PERIODES, POLRADAR, versMesure } from "../../data/polradar";
import type { Action, UiState } from "../state";
import { num } from "../format";
import { ThTri, useTri } from "./Triable";
import { candidatPolradar, programmeDuCandidat } from "../liens";
import { Renvoi, RenvoiProgramme } from "../renvoi";
import { idAncre } from "../navigation";

export function PolradarPanel({ state, dispatch }: { state: UiState; dispatch: Dispatch<Action> }) {
  const programme = PROGRAMMES.find((p) => p.id === state.programmeId);
  // Filtre calé par défaut sur le candidat du programme choisi en haut de page (Polradar ne couvre que 2027).
  const candidatDuProgramme = () =>
    candidatPolradar(programme) ?? "";
  const [candidat, setCandidat] = useState(candidatDuProgramme);
  useEffect(() => setCandidat(candidatDuProgramme()), [state.programmeId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [nature, setNature] = useState("");
  const [ajoutees, setAjoutees] = useState<Record<string, string>>({}); // montant Polradar → uid de la mesure ajoutée
  const t = useTri<"label" | "nature" | "montant" | "periode" | "source">(); // le même tri pour chaque candidat

  const noms = useMemo(() => Object.fromEntries(POLRADAR.candidats.map((c) => [c.id, c])), []);
  const presents = useMemo(() => [...new Set(POLRADAR.budgets.map((b) => b.candidat))].sort((a, b) => a.localeCompare(b)), [noms]);
  const liste = POLRADAR.budgets.filter((b) => (!candidat || b.candidat === candidat) && (!nature || b.nature === nature));
  const groupes = presents.filter((c) => liste.some((b) => b.candidat === c));
  const dejaLa = new Map(state.mesures.map((m) => [m.label, m.uid]));
  const presentes = new Set(state.mesures.map((m) => m.uid));

  const ajouter = (id: string) => {
    const b = POLRADAR.budgets.find((x) => x.id === id)!;
    const m = versMesure(b, `polradar-${b.id}-${Date.now().toString(36)}`);
    if (!m) return;
    m.label = `${noms[b.candidat]?.nom ?? b.candidat} — ${b.label}`;
    dispatch({ type: "add", mesure: m });
    setAjoutees((a) => ({ ...a, [id]: m.uid }));
  };

  return (
    <main className="polradar">
      <p>
        <strong>{POLRADAR.budgets.length} montants</strong> annoncés dans les programmes de {presents.length} candidats ou de leurs partis, relevés par{" "}
        <a href={POLRADAR.source} target="_blank" rel="noreferrer">Polradar</a> (import du {POLRADAR.importeLe}, {POLRADAR.licence}).
        Ce sont les chiffrages <em>des candidats</em>, non vérifiés ici. « Ajouter » ajoute la mesure au programme choisi en haut de page{programme ? ` (${programme.label})` : ""}, dans l'onglet Atelier, réglable ensuite comme les autres.
      </p>
      <div className="controls">
        <label>Afficher les chiffrages de
          <select value={candidat} onChange={(e) => setCandidat(e.target.value)}>
            <option value="">Tous les candidats</option>
            {presents.map((c) => <option key={c} value={c}>{noms[c]?.nom ?? c}</option>)}
          </select>
        </label>
        <label>Nature
          <select value={nature} onChange={(e) => setNature(e.target.value)}>
            <option value="">Toutes</option>
            {Object.entries(NATURES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      {groupes.map((c) => (
        <section key={c} className="graphe large">
          <h3>{noms[c]?.nom ?? c} <small>{noms[c]?.organisation}</small>
            {(() => { const p = programmeDuCandidat(c); return p && <small> · <RenvoiProgramme id={p.id} titre="Ouvrir la synthèse de ce programme (le choisit en haut de page)">synthèse du programme simulé</RenvoiProgramme></small>; })()}
          </h3>
          <div className="table-wrap"><table className="polradar-table">
            <thead><tr><ThTri t={t} col="label">Mesure</ThTri><ThTri t={t} col="nature">Nature</ThTri><ThTri t={t} col="montant">Montant</ThTri><ThTri t={t} col="periode">Période</ThTri><ThTri t={t} col="source">Source</ThTri><th /></tr></thead>
            <tbody>
              {t.appliquer(liste.filter((b) => b.candidat === c), (col, b) => (col === "label" ? b.label : col === "nature" ? NATURES[b.nature] ?? b.nature : col === "montant" ? b.euros : col === "periode" ? PERIODES[b.periode] ?? b.periode : b.source?.titre)).map((b) => {
                const convertible = versMesure(b, "x") !== null;
                // Mesure encore présente dans le scénario (ajoutée ici, ou déjà là sous le même intitulé)
                const uid = (ajoutees[b.id] && presentes.has(ajoutees[b.id]) ? ajoutees[b.id] : undefined) ?? dejaLa.get(`${noms[b.candidat]?.nom ?? b.candidat} — ${b.label}`);
                const fait = uid !== undefined;
                return (
                  <tr key={b.id}>
                    <td className="wrap">
                      {b.label}
                      {b.statut === "enveloppe-non-ventilee" && <span className="badge f-tracker">non ventilé</span>}
                      {b.hypotheses && <div className="muted petit">{b.hypotheses}</div>}
                    </td>
                    <td>{NATURES[b.nature] ?? b.nature}</td>
                    <td>{b.euros != null ? `${num(b.euros / 1e9, 2)} Md€` : "—"}</td>
                    <td className="wrap">{PERIODES[b.periode] ?? b.periode}{b.horizon && <div className="muted petit">{b.horizon}</div>}</td>
                    <td className="wrap">{b.source?.url ? <a href={b.source.url} target="_blank" rel="noreferrer">{b.source.titre}</a> : b.source?.titre}</td>
                    <td>
                      {convertible
                        ? fait
                          ? <span>Ajoutée ✓ <Renvoi vers="simulation" ancre={idAncre("mesure", uid)} titre="Voir et régler cette mesure dans l'Atelier">dans l'Atelier</Renvoi></span>
                          : <button onClick={() => ajouter(b.id)}>Ajouter</button>
                        : <span className="muted petit" title="Trajectoire globale ou financement : pas une mesure unitaire">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        </section>
      ))}
    </main>
  );
}
