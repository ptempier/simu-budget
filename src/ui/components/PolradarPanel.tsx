import { useEffect, useMemo, useState, type Dispatch } from "react";
import { PROGRAMMES } from "../../data";
import { NATURES, PERIODES, POLRADAR, versMesure } from "../../data/polradar";
import type { Action, UiState } from "../state";
import { num } from "../format";

export function PolradarPanel({ state, dispatch }: { state: UiState; dispatch: Dispatch<Action> }) {
  const programme = PROGRAMMES.find((p) => p.id === state.programmeId);
  // Filtre calé par défaut sur le candidat du programme choisi en haut de page (Polradar ne couvre que 2027).
  const candidatDuProgramme = () =>
    programme?.election === 2027 ? (POLRADAR.candidats.find((c) => programme.candidat?.startsWith(c.nom))?.id ?? "") : "";
  const [candidat, setCandidat] = useState(candidatDuProgramme);
  useEffect(() => setCandidat(candidatDuProgramme()), [state.programmeId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [nature, setNature] = useState("");
  const [ajoutees, setAjoutees] = useState<string[]>([]);

  const noms = useMemo(() => Object.fromEntries(POLRADAR.candidats.map((c) => [c.id, c])), []);
  const presents = useMemo(() => [...new Set(POLRADAR.budgets.map((b) => b.candidat))].sort((a, b) => a.localeCompare(b)), [noms]);
  const liste = POLRADAR.budgets.filter((b) => (!candidat || b.candidat === candidat) && (!nature || b.nature === nature));
  const groupes = presents.filter((c) => liste.some((b) => b.candidat === c));
  const dejaLa = new Set(state.mesures.map((m) => m.label));

  const ajouter = (id: string) => {
    const b = POLRADAR.budgets.find((x) => x.id === id)!;
    const m = versMesure(b, `polradar-${b.id}-${Date.now().toString(36)}`);
    if (!m) return;
    m.label = `${noms[b.candidat]?.nom ?? b.candidat} — ${b.label}`;
    dispatch({ type: "add", mesure: m });
    setAjoutees((a) => [...a, id]);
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
          <h3>{noms[c]?.nom ?? c} <small>{noms[c]?.organisation}</small></h3>
          <div className="table-wrap"><table className="polradar-table">
            <thead><tr><th>Mesure</th><th>Nature</th><th>Montant</th><th>Période</th><th>Source</th><th /></tr></thead>
            <tbody>
              {liste.filter((b) => b.candidat === c).map((b) => {
                const convertible = versMesure(b, "x") !== null;
                const fait = ajoutees.includes(b.id) || dejaLa.has(`${noms[b.candidat]?.nom ?? b.candidat} — ${b.label}`);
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
                        ? <button disabled={fait} onClick={() => ajouter(b.id)}>{fait ? "Ajoutée ✓" : "Ajouter"}</button>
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
