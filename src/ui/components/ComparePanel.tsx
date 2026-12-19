import { useMemo, useState, type ReactNode } from "react";
import { ThTri, useTri } from "./Triable";
import { Renvoi, RenvoiProgramme } from "../renvoi";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BASELINE, PROGRAMMES, SERVICES } from "../../data";
import { projeter } from "../projeter";
import { LABELS_PERIMETRE, appliquerPerimetre, repartitionChiffres, type MeasureInstance, type Perimetre, type Projection, type RepartitionChiffres } from "../../engine";
import type { UiState } from "../state";
import { OBSERVE, SCENARIO_COLOR, couleurProgramme } from "../colors";
import { num, pct, signe, ton } from "../format";
import { anneesObservees, observe } from "../historique";

interface Props { state: UiState; anneeFin: number; debut: number }

import { PARTS } from "../natures";

interface Serie { id: string; label: string; color: string; dash?: string; proj: Projection; rep: RepartitionChiffres | null }

export function ComparePanel({ state, anneeFin, debut }: Props) {
  const [choix, setChoix] = useState<string[]>(() => PROGRAMMES.filter((p) => p.election === 2027).map((p) => p.id));
  const [avecScenario, setAvecScenario] = useState(true);
  const [perimetre, setPerimetre] = useState<Perimetre>("publie");
  const [enveloppes, setEnveloppes] = useState(false);
  const [ecart, setEcart] = useState(false);
  const ref = useMemo(() => projeter({ mesures: [], hyp: state.hyp }), [state.hyp]);

  const series: Serie[] = useMemo(() => {
    const serie = (id: string, label: string, color: string, mesures: MeasureInstance[], dash?: string): Serie => {
      const m = appliquerPerimetre(mesures, perimetre, enveloppes);
      const rep = id === "reference" ? null : repartitionChiffres(BASELINE, m, state.hyp, SERVICES);
      return { id, label, color, dash, proj: projeter({ mesures: m, hyp: state.hyp }), rep: rep && rep.total > 0 ? rep : null };
    };
    const s: Serie[] = PROGRAMMES.filter((p) => choix.includes(p.id)).map((p) =>
      serie(p.id, p.label, couleurProgramme(p.id), p.mesures, p.id === "reference" ? "5 4" : p.election === 2022 ? "2 3" : undefined),
    );
    if (avecScenario) s.push(serie("scenario", "Mon scénario", SCENARIO_COLOR, state.mesures));
    return s;
  }, [choix, avecScenario, state.hyp, state.mesures, perimetre, enveloppes]);

  // Tri du tableau : "programme", une part (clé de PARTS ou "non-calcule"), ou une année (tri sur la dette).
  const t = useTri();
  const cle = (s: Serie, col: string): number | string | null => {
    if (col === "programme") return s.label;
    if (col === "non-calcule") return s.rep ? s.rep.partNonCalculee : null;
    const part = PARTS.find((c) => c.cle === col);
    if (part) return s.rep ? part.valeur(s.rep) / s.rep.total : null;
    return s.proj.annees.find((x) => x.annee === Number(col))?.dettePct ?? null;
  };
  const lignes = t.appliquer(series, (col, s) => cle(s, col));
  const th = (col: string, contenu: ReactNode, aide?: string) => <ThTri key={col} t={t} col={col} aide={aide}>{contenu}</ThTri>;

  const toggle = (id: string) => setChoix((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  // Années mises en avant : fin du quinquennat et horizon de la Commission (2036), les plus robustes ; puis tous les 5 ans,
  // la dette lointaine dépendant fortement des taux et de la prime de risque.
  const finQuinquennat = state.hyp.anneeDebut + 5;
  const jalons = [...new Set([finQuinquennat, 2036, 2040, 2045, 2050, 2055, anneeFin])].filter((a) => a > BASELINE.annee && a <= anneeFin).sort((a, b) => a - b);

  const chart = (key: "dettePct" | "deficitPct" | "chomage", titre: string) => {
    const futur = series[0]?.proj.annees
      .filter((y) => y.annee <= anneeFin)
      .map((y, i) => Object.fromEntries([["annee", y.annee], ...series.map((s) => [s.id, s.proj.annees[i][key] - (ecart ? ref.annees[i][key] : 0)])]));
    // Passé observé (Eurostat) : seulement en niveaux, l'écart à la référence n'a pas de sens avant l'année de base.
    const passe = ecart ? [] : anneesObservees(debut, BASELINE.annee).map((annee) => ({ annee, observe: observe(key, annee) }));
    if (passe.length && futur?.length) futur[0] = { ...futur[0], observe: observe(key, BASELINE.annee) };
    const data = [...passe, ...(futur ?? [])];
    return (
      <figure className="graphe">
        <figcaption>{titre}</figcaption>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#eee" vertical={false} />
            <XAxis dataKey="annee" tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={{ stroke: "#ccc" }} />
            <YAxis tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={false} width={40} domain={["auto", "auto"]} tickFormatter={(v) => num(Number(v), 1)} />
            <Tooltip formatter={(v) => `${ecart && Number(v) > 0 ? "+" : ""}${num(Number(v), 1)} ${ecart ? "pt" : "%"}`} labelFormatter={(l) => `Année ${l}`} itemSorter={(i) => -Number(i.value)} />
            {passe.length > 0 && <ReferenceLine x={BASELINE.annee} stroke="#ccc" strokeDasharray="2 3" />}
            {passe.length > 0 && <Line isAnimationActive={false} type="linear" dataKey="observe" name="Observé (Eurostat)" stroke={OBSERVE} strokeWidth={2} dot={false} />}
            {series.map((s) => (
              <Line key={s.id} isAnimationActive={false} type="linear" dataKey={s.id} name={s.label} stroke={s.color} strokeWidth={2} strokeDasharray={s.dash} dot={false} activeDot={{ r: 4 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </figure>
    );
  };

  return (
    <main className="comparer">
      <div className="choix-programmes">
        {[2027, 2022].map((an) => (
          <fieldset key={an}>
            <legend>{an}</legend>
            {PROGRAMMES.filter((p) => p.election === an).map((p) => (
              <label key={p.id}>
                <input type="checkbox" checked={choix.includes(p.id)} onChange={() => toggle(p.id)} />
                <span className="pastille" style={{ background: couleurProgramme(p.id) }} /> {p.label}
              </label>
            ))}
          </fieldset>
        ))}
        <label>
          <input type="checkbox" checked={avecScenario} onChange={() => setAvecScenario(!avecScenario)} />
          <span className="pastille" style={{ background: SCENARIO_COLOR }} /> Mon scénario (onglet Atelier)
        </label>
      </div>
      <div className="options-comparaison">
        <label>
          Périmètre
          <select value={perimetre} onChange={(e) => setPerimetre(e.target.value as Perimetre)}>
            {(Object.keys(LABELS_PERIMETRE) as Perimetre[]).map((k) => <option key={k} value={k}>{LABELS_PERIMETRE[k]}</option>)}
          </select>
        </label>
        <label title="Objectifs globaux non ventilés par le candidat (désactivés par défaut). Ce sont des montants non calculés : sans effet hors du périmètre « Tel que publié ».">
          <input type="checkbox" checked={enveloppes} onChange={() => setEnveloppes(!enveloppes)} disabled={perimetre !== "publie"} /> Avec les enveloppes non ventilées du candidat
        </label>
        <label>
          <input type="checkbox" checked={ecart} onChange={() => setEcart(!ecart)} /> Écart à la référence (points)
        </label>
      </div>
      <p className="muted">
        {LABELS_PERIMETRE[perimetre]} : {perimetre === "publie"
          ? "montants annoncés compris, repris tels quels pour les lignes non modélisées."
          : perimetre === "calcule-reconstitue"
            ? "les lignes non calculées (montant repris de l'annonce) sont retirées ; les paramètres reconstitués à partir d'un montant restent."
            : "ne restent que les mesures dont les paramètres publiés sont appliqués à une assiette par le modèle."}{" "}
        Chaque programme est évalué avec ses paramètres par défaut et les hypothèses en cours. Couleur = famille politique (pastilles de la liste ci-dessus) ; pointillés courts = programme 2022 ; tirets = référence ; trait noir = observé (Eurostat).
      </p>
      {series.length > 0 && (
        <>
          <div className="graphes">
            {chart("dettePct", ecart ? "Dette publique : écart à la référence (points de PIB)" : "Dette publique (% du PIB)")}
            {chart("deficitPct", ecart ? "Déficit public : écart à la référence (points de PIB)" : "Déficit public (% du PIB)")}
            {chart("chomage", ecart ? "Chômage : écart à la référence (points)" : "Taux de chômage (%)")}
          </div>
          <figure className="graphe large">
            <figcaption>Tableau comparatif — dette / déficit {ecart ? "(écart à la référence, points de PIB)" : "(% du PIB)"} aux années clés</figcaption>
            <p className="muted petit">
              Dette en {finQuinquennat} (fin du quinquennat) et en 2036 (horizon des projections de la Commission) : les chiffres les plus solides{jalons.includes(2036) ? "" : " (2036 : choisissez un horizon de 15 ans ou plus)"}.
              Au-delà, la dette dépend fortement des taux d'intérêt et de la prime de risque ; comparez les programmes entre eux plutôt que les niveaux.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {th("programme", "Programme")}
                    {PARTS.map((c) => th(c.cle, <span className={`type-chiffre ${c.cls}`}>{c.label}</span>, c.aide))}
                    {th("non-calcule", "Part non calculée", "Somme des trois familles non calculées : montants repris de l'annonce, sans vérification")}
                    {jalons.map((a) => th(String(a), a, `Tri sur la dette ${a}`))}
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((s) => (
                    <tr key={s.id}>
                      <td><span className="pastille" style={{ background: s.color }} />{" "}
                        {s.id === "scenario" ? <Renvoi vers="simulation" className="discret" titre="Mon scénario dans l'Atelier">{s.label}</Renvoi>
                          : s.id === "reference" ? s.label
                          : <RenvoiProgramme id={s.id} className="discret" titre="Synthèse de ce programme (le choisit en haut de page)">{s.label}</RenvoiProgramme>}
                      </td>
                      {PARTS.map((c) => <td key={c.cle} className="part">{s.rep ? `${Math.round((c.valeur(s.rep) / s.rep.total) * 100)} %` : "—"}</td>)}
                      <td className="part"><strong>{s.rep && s.id !== "scenario" && s.id !== "reference"
                        ? <RenvoiProgramme id={s.id} vers="annonces" className="discret" titre="Montants non calculés, mesure par mesure (Annoncé / simulé)">{Math.round(s.rep.partNonCalculee * 100)} %</RenvoiProgramme>
                        : s.rep ? `${Math.round(s.rep.partNonCalculee * 100)} %` : "—"}</strong></td>
                      {jalons.map((a) => {
                        const y = s.proj.annees.find((x) => x.annee === a)!;
                        const r = ref.annees.find((x) => x.annee === a)!;
                        const cd = s.id === "reference" ? "" : ton(y.dettePct - r.dettePct, false, 0.5);
                        const cf = s.id === "reference" ? "" : ton(y.deficitPct - r.deficitPct, false, 0.1);
                        return ecart
                          ? <td key={a}><strong className={cd}>{signe(y.dettePct - r.dettePct, (x) => num(x, 1))}</strong> <small className={cf}>/ {signe(y.deficitPct - r.deficitPct, (x) => num(x, 1))}</small></td>
                          : <td key={a}><strong className={cd}>{pct(y.dettePct)}</strong> <small className={cf}>/ {pct(y.deficitPct)}</small></td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </figure>
        </>
      )}
    </main>
  );
}
