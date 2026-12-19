import { useEffect, useMemo, useRef, useState, type Dispatch } from "react";
import { BASELINE, PROGRAMMES, SERVICES } from "../../data";
import { repartitionChiffres, type Projection, type RepartitionChiffres } from "../../engine";
import { projeter } from "../projeter";
import type { Action, UiState } from "../state";
import { PARTS } from "../natures";
import { md1, num, pct, signe, ton } from "../format";

import { idAncre, type Onglet } from "../navigation";
import { Renvoi } from "../renvoi";
import { candidatPolradar } from "../liens";

interface Props { state: UiState; dispatch: Dispatch<Action>; ouvrir: (o: Onglet, ancre?: string | null) => void }

const an = (p: Projection, a: number) => p.annees.find((y) => y.annee === a)!;
/** Écart en points, « ≈ 0 » sous le dixième (évite « −0 pt »). */
const ecartPt = (d: number): string => (Math.abs(d) < 0.05 ? "≈ 0 pt" : signe(d, (x) => `${num(x, 1)} pt`));

/** Barre empilée : part de l'effet direct par nature de chiffre (calculé, reconstitué, non calculé par famille). */
function BarreFiabilite({ rep, legende = false }: { rep: RepartitionChiffres; legende?: boolean }) {
  const parts = PARTS.map((c) => ({ ...c, v: c.valeur(rep) / rep.total })).filter((c) => c.v > 0.005);
  return (
    <div className="fiabilite">
      <div className="barre-fiabilite" role="img" aria-label={parts.map((c) => `${Math.round(c.v * 100)} % ${c.label}`).join(", ")}>
        {parts.map((c) => <span key={c.cle} style={{ width: `${c.v * 100}%`, background: c.couleur }} title={`${c.label} : ${Math.round(c.v * 100)} % — ${c.aide}`} />)}
      </div>
      {legende && (
        <ul className="legende-fiabilite">
          {parts.map((c) => (
            <li key={c.cle} title={c.aide}><span className="pastille" style={{ background: c.couleur }} /> {c.label} {Math.round(c.v * 100)} %</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SynthesePanel({ state, dispatch, ouvrir }: Props) {
  const hyp = state.hyp;
  const fin = hyp.anneeDebut + 5; // fin du quinquennat (2032)
  const anneeEffet = hyp.anneeDebut + 4; // effets directs : dernière année pleine du quinquennat
  const ref = useMemo(() => projeter({ mesures: [], hyp }), [hyp]);
  // Après un clic sur une carte : défiler jusqu'à la synthèse du programme (rendue au tour suivant).
  const synthese = useRef<HTMLElement>(null);
  const [defiler, setDefiler] = useState(false);
  useEffect(() => {
    if (!defiler) return;
    synthese.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setDefiler(false);
  }, [defiler, state.programmeId]);

  const cartes = useMemo(() => PROGRAMMES.filter((p) => p.election === 2027 && p.id !== "reference").map((p) => ({
    p,
    proj: projeter({ mesures: p.mesures, hyp }),
    rep: repartitionChiffres(BASELINE, p.mesures, hyp, SERVICES),
  })), [hyp]);

  const programme = PROGRAMMES.find((p) => p.id === state.programmeId);
  const proj = useMemo(() => projeter({ mesures: state.mesures, hyp }), [state.mesures, hyp]);
  const rep = useMemo(() => repartitionChiffres(BASELINE, state.mesures, hyp, SERVICES), [state.mesures, hyp]);

  const effets = useMemo(() => {
    const y = an(proj, anneeEffet);
    const tous = state.mesures.filter((m) => m.enabled && m.template !== "non-chiffree")
      .map((m) => ({ uid: m.uid, label: m.label, v: y.effetMesures[m.uid] ?? 0 }))
      .filter((x) => Math.abs(x.v) >= 0.05)
      .sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
    const top = tous.slice(0, 10);
    const reste = tous.slice(10);
    return { top, reste: { n: reste.length, v: reste.reduce((s, x) => s + x.v, 0) }, total: tous.reduce((s, x) => s + x.v, 0) };
  }, [proj, state.mesures, anneeEffet]);
  const maxEffet = Math.max(1, ...effets.top.map((x) => Math.abs(x.v)));

  return (
    <main className="synthese">
      <section>
        <h2>Programmes 2027 : l'essentiel</h2>
        <p className="muted petit">
          Programmes tels que publiés, <Renvoi vers="hypotheses" titre="Voir et régler les hypothèses (coulisses)">hypothèses {state.presetId === "perso" ? "personnalisées" : state.presetId === "central" ? "centrales" : state.presetId === "prudent" ? "prudentes" : "optimistes"}</Renvoi>.
          Déficit en {fin} (fin du quinquennat) et écart de dette avec la référence en 2036. La barre colorée montre d'où vient l'effet des mesures : vert, calculé par le modèle ; ocre, reconstitué ; orange, bleu et rouge, montants repris des annonces.
        </p>
        <p className="invite">Cliquez sur un programme pour voir sa synthèse.</p>
        <div className="cartes-programmes">
          {cartes.map(({ p, proj: pr, rep: rp }) => {
            const ecartDette = an(pr, 2036).dettePct - an(ref, 2036).dettePct;
            return (
              <button key={p.id} className={`carte-programme ${p.id === state.programmeId ? "choisi" : ""}`} onClick={() => { dispatch({ type: "programme", id: p.id }); setDefiler(true); }}>
                <strong>{p.candidat}</strong>
                <span className="muted petit">{p.label}</span>
                <span>Déficit {fin} : <strong>{pct(an(pr, fin).deficitPct)}</strong> <small className="muted">(réf. {pct(an(ref, fin).deficitPct)})</small></span>
                <span>Dette 2036 : <strong className={ton(ecartDette, false, 0.5)}>{ecartPt(ecartDette)}</strong> <small className="muted">vs référence</small></span>
                {rp.total > 0.05 && <BarreFiabilite rep={rp} />}
                {rp.total > 0.05 && <span className="muted petit">{Math.round(rp.partCalculee * 100)} % calculé par le modèle</span>}
                <span className="voir-synthese">{p.id === state.programmeId ? "Synthèse ci-dessous ↓" : "Voir la synthèse →"}</span>
              </button>
            );
          })}
        </div>
      </section>

      {!programme || programme.id === "reference" ? (
        <section><p>Choisissez un programme ci-dessus (ou en haut de page) pour en voir la synthèse.</p></section>
      ) : (
        <section className="synthese-programme" id="synthese-programme" ref={synthese}>
          <h2>{programme.label}</h2>
          <p className="candidat">{programme.candidat} · <span className={`statut ${programme.statut}`}>{programme.statut}</span>
            {candidatPolradar(programme) && <> · <Renvoi vers="chiffrages" titre="Montants publiés par le candidat, relevés par Polradar (coulisses)">ses chiffrages publiés</Renvoi></>}
          </p>
          <p>{programme.description}</p>
          {programme.chiffrageAnnonce && <p className="chiffrage"><strong>Chiffrage annoncé ou publié :</strong> {programme.chiffrageAnnonce}</p>}

          <div className="synthese-grille">
            <div>
              <h3>Trajectoire</h3>
              <div className="table-wrap">
              <table className="table-synthese">
                <thead><tr><th /><th>{fin}</th><th>2036</th></tr></thead>
                <tbody>
                  {([["Déficit public", "deficitPct", 0.1], ["Dette publique", "dettePct", 0.5]] as const).map(([lib, k, seuil]) => (
                    <tr key={k}>
                      <th>{lib} <small className="muted">% du PIB</small></th>
                      {[fin, 2036].map((a) => {
                        const d = an(proj, a)[k] - an(ref, a)[k];
                        return <td key={a}><strong>{pct(an(proj, a)[k])}</strong> <small className={ton(d, false, seuil)}>{ecartPt(d)}</small></td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              <p className="muted petit">Écart avec la référence à politique inchangée, rétroactions macroéconomiques comprises. Au-delà de 2036, la dette dépend surtout des taux d'intérêt (<Renvoi vers="comparer">onglet Comparer</Renvoi>). <Renvoi vers="simulation" ancre="resultats">Trajectoire année par année (Atelier)</Renvoi>.</p>
            </div>
            <div>
              <h3>D'où viennent les chiffres</h3>
              {rep.total > 0.05 ? <BarreFiabilite rep={rep} legende /> : <p className="muted">Aucun effet chiffré.</p>}
              {rep.total > 0.05 && <p className="petit"><Renvoi vers="annonces">Chaque mesure, ligne par ligne : annoncé, simulé et nature du chiffre</Renvoi></p>}
              {rep.partNonCalculee > 0.5 && <p className="alerte petit">Plus de la moitié de l'effet reprend les montants annoncés, sans vérification : le résultat reflète surtout les chiffres du candidat.</p>}
            </div>
          </div>

          <h3>Les mesures qui pèsent le plus <small className="muted">effet direct sur le solde public en {anneeEffet}, Md€ · total {signe(effets.total, md1)}</small></h3>
          <ul className="top-mesures">
            {effets.top.map((x) => (
              <li key={x.uid}>
                <span className="top-label"><Renvoi vers="simulation" ancre={idAncre("mesure", x.uid)} className="discret" titre="Régler cette mesure dans l'Atelier">{x.label}</Renvoi></span>
                <span className="top-barre"><span className={x.v >= 0 ? "pos-fond" : "neg-fond"} style={{ width: `${(Math.abs(x.v) / maxEffet) * 100}%` }} /></span>
                <span className={`top-valeur ${x.v >= 0 ? "pos" : "neg"}`}><Renvoi vers="annonces" ancre={idAncre("annonce", x.uid)} className="discret" titre="Chiffre annoncé et chiffre simulé de cette mesure (Annoncé / simulé)">{signe(x.v, md1)}</Renvoi></span>
              </li>
            ))}
            {effets.reste.n > 0 && (
              <li className="muted"><span className="top-label">{effets.reste.n} autres mesures</span><span className="top-barre" /><span className="top-valeur">{signe(effets.reste.v, md1)}</span></li>
            )}
          </ul>
          <p className="muted petit">Bleu : améliore le solde ; rouge : le dégrade.</p>

          <div className="synthese-liens">
            <button onClick={() => ouvrir("simulation")}>Régler les mesures et les hypothèses (Atelier)</button>
            <button onClick={() => ouvrir("menages")}>Effet sur les ménages</button>
            <button onClick={() => ouvrir("menages", "menages-deciles")}>Effet par décile de niveau de vie</button>
            <button onClick={() => ouvrir("annonces")}>Chiffres annoncés et simulés, ligne par ligne</button>
            <button onClick={() => ouvrir("comparer")}>Comparer avec les autres programmes</button>
            <button onClick={() => ouvrir("depenses", "depenses-programmes")}>Ses dépenses par fonction (Dépenses publiques)</button>
          </div>

          <div className="limites">
            <strong>À garder en tête</strong>
            <ul>
              <li>Les montants « non calculés » sont repris des annonces, seulement modulés par la part réellement obtenue (hypothèses).</li>
              <li>Effets directs puis rétroactions simplifiées (multiplicateurs de l'OFCE, loi d'Okun) : pas un modèle macroéconomique complet.</li>
              <li>Un ordre de grandeur sous nos hypothèses, toutes visibles et modifiables (<button className="lien" onClick={() => ouvrir("methode")}>méthode et sources</button>).</li>
            </ul>
          </div>
        </section>
      )}
    </main>
  );
}
