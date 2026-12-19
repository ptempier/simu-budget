import { Fragment, useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BASELINE, CAS_TYPES, CONSO_QUINTILES, MENAGES_INSEE, NB_MENAGES, PRECALC, PROGRAMMES, SERVICES, chargerPrecalc, lecteurHttp } from "../../data";
import { MODELES_CAS, controleIRFoyers, effetsParDecile, evaluerCasTypes, facteurInflation, resolveParams, type MeasureInstance, type MethodeCas, type ResultatCas, type YearResult } from "../../engine";
import { projeter } from "../projeter";
import type { UiState } from "../state";
import { md1, signe } from "../format";
import { NEUTRE } from "../colors";
import { useEtroit } from "../useEtroit";
import { CAR_PAR_LIGNE, TickMultiligne, hauteurLigne } from "./ImpactChart";
import { ThTri, useTri } from "./Triable";
import { Renvoi } from "../renvoi";
import { idAncre } from "../navigation";

interface Props { state: UiState }

/** Gains et pertes des ménages : paire distincte du bleu et du rouge, réservés au solde public. */
const GAIN = "#0f7c8c";
const PERTE = "#c4610a";
const eur = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const euros = (x: number) => `${eur.format(x)} €`;
const mois = (x: number) => signe(Math.round(x / 12), euros);
const pctRevenu = (x: number, ref: number) => `${signe((x / ref) * 100, (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 }))} %`;

const METHODES: Record<MethodeCas, { label: string; titre: string }> = {
  cas: { label: "calculé pour ce ménage", titre: "Calculé sur le budget du ménage : barème, taux, montant de ses prestations" },
  conso: { label: "prix", titre: "Taxe sur la consommation : effet sur les prix au prorata de la consommation du ménage" },
  moyenne: { label: "moyenne par ménage", titre: "Effet national sur le revenu des ménages, réparti également entre les 31,3 millions de ménages : on ne sait pas qui est concerné" },
};

/** Seuils de quintile (euros de l'année des données Insee) revalorisés en euros 2025 : prix à la consommation (Insee). */
const FACTEUR_PRIX = facteurInflation(MENAGES_INSEE.annees, CONSO_QUINTILES.annee, CAS_TYPES.annee);

export function MenagesPanel({ state }: Props) {
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  const [avecReglages, setAvecReglages] = useState(false);
  const etroit = useEtroit();
  const tm = useTri<"label" | "reference" | "calcule" | "moyenne" | "total" | "quintile">();
  const annee = state.hyp.anneeDebut + 4;
  const programme = PROGRAMMES.find((p) => p.id === state.programmeId);
  const mesures = avecReglages ? state.mesures : (programme?.mesures ?? []);
  const y = useMemo(() => projeter({ mesures, hyp: state.hyp }).annees.find((a) => a.annee === annee), [mesures, state.hyp, annee]);
  const res = useMemo(() => {
    if (!y) return null;
    return evaluerCasTypes({
      donnees: CAS_TYPES,
      quintiles: CONSO_QUINTILES,
      facteurPrixQuintiles: FACTEUR_PRIX,
      mesures: mesures.map((m) => ({ ...m, params: resolveParams(m) })),
      anneeDebut: state.hyp.anneeDebut,
      annee: y,
      nbMenages: NB_MENAGES,
      menages: BASELINE.menages,
      ir: SERVICES.ir,
    });
  }, [y, mesures, state.hyp.anneeDebut]);
  if (!res || !y) return null;

  const basculer = (id: string) => setOuverts((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const data = res.resultats.map((r) => ({ label: r.cas.label, calcule: r.effetCalcule / 12, moyenne: r.effetMoyen / 12 }));
  const nonCalcules = mesures.filter((m) => m.enabled && (m.template === "non-chiffree" || ((m.template === "recette-ciblee" || m.template === "depense-ciblee") && !res.resultats.some((r) => r.lignes.some((l) => l.uid === m.uid)))));
  const totalNonAttribue = res.nonAttribues.reduce((s, x) => s + x.montant, 0);
  // Couverture : part de l'effet sur le solde public qui passe par le revenu ou les prix des ménages (Md€ courants de l'année).
  const actives = mesures.filter((m) => m.enabled);
  const effetSolde = actives.reduce((s, m) => s + (y.effetMesures[m.uid] ?? 0), 0);
  const porteParMenages = actives.reduce((s, m) => {
    const e = y.menages.parMesure[m.uid];
    return e ? s - e.revenu + e.taxesConso : s;
  }, 0);
  const horsMenages = effetSolde - porteParMenages;

  return (
    <main className="menages">
      <section>
        <h2>Ménages types : effet sur le revenu disponible en {annee}</h2>
        <div className="annonces-tete">
          <div>
            <p><strong>{programme && programme.id !== "reference" ? <Renvoi vers="synthese" ancre="synthese-programme" titre="Synthèse de ce programme">{programme.label}</Renvoi> : programme?.label}</strong> <span className="muted">(programme choisi en haut de page)</span></p>
            <label title="Sans cette case : le programme tel que publié. Avec : les mesures et réglages en cours dans l'onglet Atelier (paramètres modifiés, mesures ajoutées ou retirées).">
              <input type="checkbox" checked={avecReglages} onChange={() => setAvecReglages(!avecReglages)} /> Avec mes réglages en cours
            </label>
          </div>
        </div>
        {mesures.length === 0 && <p className="alerte">La trajectoire de référence n'a pas de mesures : choisissez un programme en haut de page.</p>}
        <p className="muted petit">
          Fin du quinquennat ({annee}, mesures appliquées depuis {state.hyp.anneeDebut}) · euros de 2025, par mois · effets directs,
          sans rétroactions macroéconomiques ni changements de comportement. Hypothèses : celles choisies en haut de page.
        </p>
        {actives.length > 0 && Math.abs(horsMenages) >= 1 && (
          <p className="couverture">
            <strong>Ce que cette page ne montre pas.</strong> En {annee}, les mesures {effetSolde >= 0 ? "améliorent" : "dégradent"} le solde public
            de {md1(Math.abs(effetSolde))} (effet direct). Les ménages en {porteParMenages >= 0 ? "paient" : "reçoivent"} directement {md1(Math.abs(porteParMenages))},
            par leur revenu ou par les prix : c'est ce qui est réparti ci-dessous. Le reste, soit {md1(Math.abs(horsMenages))} {horsMenages >= 0 ? "d'économies ou de recettes" : "de dépenses ou de baisses d'impôts"},
            passe par les entreprises, les services publics, les administrations ou des mesures non attribuées : il n'apparaît dans aucun gain
            ni aucune perte ci-dessous{horsMenages >= 0 ? ", alors que quelqu'un finira par le porter" : ", alors que quelqu'un en bénéficiera"}.
          </p>
        )}

        <figure className="graphe large">
          <figcaption>
            Variation du revenu disponible mensuel (€/mois)
            <small> · couleur : effet calculé pour le ménage (bleu-vert : gain, orange : perte) · gris : effets nationaux répartis en moyenne</small>
          </figcaption>
          <ResponsiveContainer width="100%" height={data.length * (etroit ? hauteurLigne(data.map((d) => d.label), CAR_PAR_LIGNE, 34) : 34) + 60}>
            <BarChart data={data} layout="vertical" stackOffset="sign" margin={{ top: 4, right: 24, bottom: 4, left: 8 }} barCategoryGap={4}>
              <CartesianGrid stroke="#eee" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={false} tickFormatter={(v) => eur.format(Number(v))} />
              <YAxis type="category" dataKey="label" width={etroit ? 170 : 300} tick={etroit ? <TickMultiligne max={CAR_PAR_LIGNE} /> : { fontSize: 11, fill: "#333" }} tickLine={false} axisLine={false} interval={0} />
              <ReferenceLine x={0} stroke="#999" />
              <Tooltip formatter={(v, n) => [signe(Math.round(Number(v)), euros) + "/mois", n]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar isAnimationActive={false} dataKey="calcule" stackId="e" name="Effet calculé pour ce ménage" fill={GAIN} maxBarSize={18} stroke="#fff" strokeWidth={1}>
                {data.map((d, i) => <Cell key={i} fill={d.calcule >= 0 ? GAIN : PERTE} />)}
              </Bar>
              <Bar isAnimationActive={false} dataKey="moyenne" stackId="e" name="Effets répartis en moyenne" fill={NEUTRE} maxBarSize={18} stroke="#fff" strokeWidth={1} />
            </BarChart>
          </ResponsiveContainer>
        </figure>

        <div className="table-wrap">
        <table className="table-menages">
          <thead>
            <tr>
              <ThTri t={tm} col="label">Ménage type</ThTri>
              <ThTri t={tm} col="reference" aide="Législation 2025, calcul OpenFisca-France">Revenu disponible 2025</ThTri>
              <ThTri t={tm} col="calcule" aide="Mesures calculées sur le budget du ménage, et effet des taxes sur la consommation au prorata de sa consommation">Effet calculé</ThTri>
              <ThTri t={tm} col="moyenne" aide="Effet national sur le revenu des ménages des autres mesures, divisé par le nombre de ménages">Effets répartis en moyenne</ThTri>
              <ThTri t={tm} col="total">Total</ThTri>
              <ThTri t={tm} col="quintile" aide="Quintile de niveau de vie approché (revenu disponible par unité de consommation)">Quintile</ThTri>
            </tr>
          </thead>
          <tbody>
            {tm.appliquer(res.resultats, (col, r) => (col === "label" ? r.cas.label : col === "reference" ? r.reference : col === "calcule" ? r.effetCalcule : col === "moyenne" ? r.effetMoyen : col === "total" ? r.effetCalcule + r.effetMoyen : r.quintile)).map((r) => <LigneMenage key={r.cas.id} r={r} ouvert={ouverts.has(r.cas.id)} basculer={() => basculer(r.cas.id)} />)}
          </tbody>
        </table>
        </div>
        <p className="muted petit">Cliquer sur un ménage pour le détail par mesure et la composition de son budget 2025 (montants mensuels).</p>
      </section>

      <SectionDeciles mesures={mesures} annee={y} anneeDebut={state.hyp.anneeDebut} />

      <section className="notes-menages">
        <h3>Comment c'est calculé</h3>
        <ul>
          <li>
            <strong>Budget 2025</strong> de chaque ménage : OpenFisca-France {CAS_TYPES.openfisca}, législation {CAS_TYPES.annee} (salaires, pensions, impôt sur le revenu,
            RSA, prime d'activité, aides au logement, prestations familiales), zone 2 des aides au logement. Loyers hors charges : 720 €/mois dans le parc privé, 430 € en HLM (hypothèses).
          </li>
          <li>
            <strong>Effet calculé pour le ménage</strong> ({MODELES_CAS.length} modèles de mesures) : barème de l'impôt sur le revenu (recalculé par le moteur), variation de l'IR,
            taux de CSG (pensions : selon le taux de CSG du retraité et les retraités visés), cotisation sur les salaires, SMIC (budget recalculé par OpenFisca pour des salaires relevés de 0 à 30 % :
            la prime d'activité et les aides baissent en partie), indexation des retraites, aides au logement, plafond des aides sociales.
          </li>
          <li>
            <strong>Taxes sur la consommation</strong> (TVA, accises sur les carburants) : répercutées en totalité sur les prix ; le ménage paie au prorata de sa consommation,
            estimée par son revenu disponible moins le taux d'épargne de son quintile (borné à 0). Pour la TVA sur l'alimentation ou la restauration, la part de ces produits dans
            le budget du quintile est prise en compte.
          </li>
          <li>
            <strong>Effets répartis en moyenne</strong> : les autres mesures qui changent le revenu des ménages (prestations ou impôts saisis en montant, revenu universel ciblé…)
            sont divisées par {(NB_MENAGES / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} millions de ménages. C'est une moyenne : un ménage donné peut n'être
            pas du tout concerné, ou l'être beaucoup plus.
          </li>
          <li>
            Limites : les aides au logement et l'indexation des retraites sont des variations uniformes en % (une règle propre au loyer ou au montant
            de la pension n'est pas suivie) ; le quintile est approché, les comptes nationaux
            distribués ayant un revenu plus large (loyers imputés…), ce qui classe les ménages plutôt bas.
          </li>
          <li>
            Montants ramenés à l'économie de 2025 (divisés par la croissance nominale depuis 2025), comme si la mesure s'appliquait aujourd'hui.
          </li>
          {totalNonAttribue !== 0 && (
            <li>
              <strong>Non attribués</strong> : {signe(totalNonAttribue, md1)} d'autres impôts ou recettes saisis sans module ({res.nonAttribues.length} mesure{res.nonAttribues.length > 1 ? "s" : ""}) :
              on ne sait pas s'ils pèsent sur les ménages ou sur les entreprises, ils ne sont pas comptés ici.
            </li>
          )}
          {nonCalcules.length > 0 && (
            <li>
              {nonCalcules.length} mesure{nonCalcules.length > 1 ? "s" : ""} sans effet sur le revenu des ménages dans le modèle (non chiffrées, ou dépenses de services publics, d'investissement, de défense…).
            </li>
          )}
        </ul>
        <h3>Sources</h3>
        <ul className="sources">
          {CAS_TYPES.sources.map((s) => <li key={s.titre}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.titre}</a> : s.titre}</li>)}
          <li><a href={CONSO_QUINTILES.source.url} target="_blank" rel="noreferrer">{CONSO_QUINTILES.source.titre}</a></li>
          <li><a href="https://www.insee.fr/fr/statistiques/2381514" target="_blank" rel="noreferrer">Insee, ménages selon la structure familiale, recensement 2023 : 31,27 millions de ménages</a></li>
        </ul>
      </section>
    </main>
  );
}

const POSTES_BUDGET: { cle: keyof ResultatCas["cas"]["base"]; label: string; signe?: -1 }[] = [
  { cle: "salaireNet", label: "Salaires nets" },
  { cle: "retraiteNette", label: "Retraites nettes" },
  { cle: "impotRevenu", label: "Impôt sur le revenu", signe: -1 },
  { cle: "rsa", label: "RSA" },
  { cle: "ppa", label: "Prime d'activité" },
  { cle: "aide_logement", label: "Aides au logement" },
  { cle: "af", label: "Allocations familiales" },
  { cle: "cf", label: "Complément familial" },
  { cle: "asf", label: "Allocation de soutien familial" },
  { cle: "paje_base", label: "PAJE (base)" },
  { cle: "aspa", label: "Minimum vieillesse" },
  { cle: "ars", label: "Allocation de rentrée scolaire" },
];

function LigneMenage({ r, ouvert, basculer }: { r: ResultatCas; ouvert: boolean; basculer: () => void }) {
  const total = r.effetCalcule + r.effetMoyen;
  const ton = (x: number) => (Math.abs(x) < 6 ? "" : x > 0 ? "gain" : "perte"); // moins de 0,50 €/mois : neutre
  return (
    <Fragment>
      <tr className="cliquable" onClick={basculer}>
        {/* Le clic du bouton remonte jusqu'à la ligne : joignable au clavier, sans double bascule. */}
        <td><button type="button" className="btn-ligne" aria-expanded={ouvert}><span className="chevron">{ouvert ? "▾" : "▸"}</span> {r.cas.label}</button></td>
        <td className="num">{euros(r.reference / 12)}</td>
        <td className={`num ${ton(r.effetCalcule)}`}>{mois(r.effetCalcule)} <small>({pctRevenu(r.effetCalcule, r.reference)})</small></td>
        <td className={`num ${ton(r.effetMoyen)}`}>{mois(r.effetMoyen)}</td>
        <td className={`num ${ton(total)}`}><strong>{mois(total)}</strong> <small>({pctRevenu(total, r.reference)})</small></td>
        <td className="num">Q{r.quintile}</td>
      </tr>
      {ouvert && (
        <tr className="detail">
          <td colSpan={6}>
            <div className="detail-menage">
              <div>
                <h4>Effet des mesures (€/mois)</h4>
                {r.lignes.length === 0 ? <p>Aucune mesure ne change le revenu de ce ménage.</p> : (
                  <table>
                    <tbody>
                      {[...r.lignes].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant)).map((l) => (
                        <tr key={l.uid + l.methode}>
                          <td><Renvoi vers="simulation" ancre={idAncre("mesure", l.uid)} className="discret" titre="Régler cette mesure dans l'Atelier">{l.label}</Renvoi></td>
                          <td><span className={`badge-methode badge-${l.methode}`} title={METHODES[l.methode].titre}>{METHODES[l.methode].label}</span></td>
                          <td className={`num ${ton(l.montant)}`}>{signe(l.montant / 12, (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: 2, minimumFractionDigits: 2 }))} €</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              <div>
                <h4>Budget 2025 (€/mois)</h4>
                <table>
                  <tbody>
                    {POSTES_BUDGET.filter((p) => r.cas.base[p.cle] > 0.5).map((p) => (
                      <tr key={p.cle}><td>{p.label}</td><td className="num">{p.signe ? "−" : ""}{euros(r.cas.base[p.cle] / 12)}</td></tr>
                    ))}
                    <tr className="total"><td>Revenu disponible</td><td className="num">{euros(r.reference / 12)}</td></tr>
                  </tbody>
                </table>
                <p className="muted petit">
                  {r.cas.adultes} adulte{r.cas.adultes > 1 ? "s" : ""}{r.cas.enfants > 0 && `, ${r.cas.enfants} enfants`} · {r.uc.toLocaleString("fr-FR")} unités de consommation ·
                  consommation estimée {euros(r.consommation / 12)}/mois (épargne du quintile {r.quintile}).
                </p>
              </div>
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  );
}

const EPARGNE_QUINTILES = CONSO_QUINTILES.quintiles.map((q) => q.tauxEpargne);

function SectionDeciles({ mesures, annee, anneeDebut }: { mesures: MeasureInstance[]; annee: YearResult; anneeDebut: number }) {
  // Foyers fiscaux (≈ 400 Ko) et CSG des pensions : chargés à l'ouverture de l'onglet.
  const [charges, setCharges] = useState(0);
  const td = useTri(); // "label", "methode", "d0"…"d9", "total"
  useEffect(() => {
    chargerPrecalc(["foyers-ir", "csg-pensions"], lecteurHttp(import.meta.env.BASE_URL)).then(() => setCharges((x) => x + 1));
  }, []);
  const desc = PRECALC.donnees.deciles;
  const r = useMemo(() => desc && effetsParDecile({
    description: desc, precalc: PRECALC.donnees, mesures: mesures.map((m) => ({ ...m, params: resolveParams(m) })),
    anneeDebut, annee, tauxEpargneQuintiles: EPARGNE_QUINTILES, ir: SERVICES.ir,
  }), [desc, mesures, anneeDebut, annee, charges]);
  if (!desc || !r) return <section id="menages-deciles"><h2>Par décile de niveau de vie</h2><p className="alerte">Données précalculées indisponibles{PRECALC.erreur ? ` : ${PRECALC.erreur}` : ""}.</p></section>;

  const parMethode = (meth: "calcule" | "prorata", d: number) => r.mesures.filter((m) => m.methode === meth).reduce((s, m) => s + m.parDecile[d], 0);
  const data = desc.deciles.map((_, d) => ({ label: `D${d + 1}`, calcule: parMethode("calcule", d) / 12, prorata: parMethode("prorata", d) / 12 }));
  const avecProrata = data.some((x) => Math.abs(x.prorata) >= 0.005);
  const nonReparti = r.nonRepartis.reduce((s, x) => s + x.montant, 0);
  const reparti = r.mesures.reduce((s, x) => s + x.total, 0);
  const idx = PRECALC.index;

  return (
    <section id="menages-deciles">
      <h2>Par décile de niveau de vie, en {r.annee}</h2>
      <p className="muted petit">
        {idx?.population.menages.toLocaleString("fr-FR")} ménages tirés du recensement, revenus imputés, calés sur l'Insee et la DREES, budgets calculés par OpenFisca-France
        (législation {idx?.annee}). Déciles de niveau de vie (revenu disponible par unité de consommation), chacun environ 3 millions de ménages.
        Effet moyen par ménage du décile, en euros 2025 par mois. Mesures réparties : {signe(reparti, md1)} ; effets sur le revenu des ménages non répartis : {signe(nonReparti, md1)}.
      </p>
      <figure className="graphe large">
        <figcaption>
          Variation moyenne du revenu disponible par ménage (€/mois)
          <small>
            {" "}· bleu-vert : gain, orange : perte
            {avecProrata ? " · foncé : calculé ménage par ménage (OpenFisca) · clair : effet national réparti au prorata d'une assiette" : " · calculé ménage par ménage (OpenFisca)"}
          </small>
        </figcaption>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data} stackOffset="sign" margin={{ top: 8, right: 16, bottom: 4, left: 8 }} barCategoryGap={6}>
            <CartesianGrid stroke="#eee" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#333" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={false} tickFormatter={(v) => eur.format(Number(v))} />
            <ReferenceLine y={0} stroke="#999" />
            <Tooltip formatter={(v, n) => [signe(Math.round(Number(v)), euros) + "/mois", n]} />
            <Bar isAnimationActive={false} dataKey="calcule" stackId="d" name="Calculé (OpenFisca)" fill={GAIN} maxBarSize={36} stroke="#fff" strokeWidth={1}>
              {data.map((x, i) => <Cell key={i} fill={x.calcule >= 0 ? GAIN : PERTE} />)}
            </Bar>
            {avecProrata && (
              <Bar isAnimationActive={false} dataKey="prorata" stackId="d" name="Au prorata d'une assiette" fill={GAIN} fillOpacity={0.45} maxBarSize={36} stroke="#fff" strokeWidth={1}>
                {data.map((x, i) => <Cell key={i} fill={x.prorata >= 0 ? GAIN : PERTE} fillOpacity={0.45} />)}
              </Bar>
            )}
          </BarChart>
        </ResponsiveContainer>
      </figure>

      <div className="table-wrap">
        <table className="table-menages table-deciles">
          <thead>
            <tr>
              <ThTri t={td} col="label">Mesure (€/mois par ménage)</ThTri>
              <ThTri t={td} col="methode">Méthode</ThTri>
              {desc.deciles.map((_, d) => <ThTri key={d} t={td} col={`d${d}`}>D{d + 1}</ThTri>)}
              <ThTri t={td} col="total" aide="Md€ de 2025">Total</ThTri>
            </tr>
          </thead>
          <tbody>
            {td.appliquer([...r.mesures].sort((a, b) => Math.abs(b.total) - Math.abs(a.total)), (col, m) => (col === "label" ? m.label : col === "methode" ? m.methode : col === "total" ? m.total : m.parDecile[Number(col.slice(1))])).map((m) => (
              <tr key={m.uid + m.methode + m.cle}>
                <td><Renvoi vers="simulation" ancre={idAncre("mesure", m.uid)} className="discret" titre="Régler cette mesure dans l'Atelier">{m.label}</Renvoi></td>
                <td><span className={`badge-methode ${m.methode === "calcule" ? "badge-cas" : "badge-conso"}`} title={m.cle}>{m.methode === "calcule" ? "calculé" : "au prorata"}</span></td>
                {m.parDecile.map((x, d) => <td key={d} className={`num ${Math.abs(x) < 6 ? "" : x > 0 ? "gain" : "perte"}`}>{mois(x)}</td>)}
                <td className="num">{signe(m.total, md1)}</td>
              </tr>
            ))}
            <tr className="total">
              <td colSpan={2}><strong>Total réparti</strong></td>
              {r.totalParDecile.map((x, d) => <td key={d} className={`num ${Math.abs(x) < 6 ? "" : x > 0 ? "gain" : "perte"}`}><strong>{mois(x)}</strong></td>)}
              <td className="num"><strong>{signe(reparti, md1)}</strong></td>
            </tr>
            <tr>
              <td colSpan={2} className="muted">Niveau de vie moyen (€/mois par UC)</td>
              {desc.deciles.map((x, d) => <td key={d} className="num muted">{eur.format(x.niveauVieMoyen / 12)}</td>)}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      {r.mesures.length === 0 && <p className="muted">Aucune mesure de ce programme ne peut être répartie par décile.</p>}

      {r.nonRepartis.length > 0 && (
        <details className="petit">
          <summary>{r.nonRepartis.length} mesure{r.nonRepartis.length > 1 ? "s" : ""} non répartie{r.nonRepartis.length > 1 ? "s" : ""} ({signe(nonReparti, md1)} sur le revenu des ménages)</summary>
          <p className="muted">Montants saisis sans module, ou mesures dont la population ne permet pas de savoir qui est concerné (âge, handicap, revenus du patrimoine…). Ils figurent dans la moyenne des ménages types ci-dessus.</p>
          <ul>{[...r.nonRepartis].sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant)).map((x) => <li key={x.uid}><Renvoi vers="simulation" ancre={idAncre("mesure", x.uid)} className="discret" titre="Régler cette mesure dans l'Atelier">{x.label}</Renvoi> : {signe(x.montant, md1)}</li>)}</ul>
        </details>
      )}
      <details className="petit">
        <summary>Méthode et contrôle de la population</summary>
        <ul>
          <li><strong>Calculé</strong> : plafond des aides sociales, aides au logement plafonnées en % du loyer (prestations calculées par OpenFisca puis écrêtées ménage par ménage) ; hausse du SMIC (salaires horaires sous le nouveau SMIC relevés à quotité inchangée, puis prime d'activité, RSA, aides au logement et impôt recalculés par OpenFisca ; ni diffusion aux salaires supérieurs, ni effet sur l'emploi) ; barème de l'impôt sur le revenu (le barème du moteur, réforme comprise, est appliqué à chaque foyer de la population : revenus imposables et parts calculés par OpenFisca ; total calé sur la micro-simulation nationale, l'écart dû aux très hauts revenus absents de la population étant imputé au 10e décile) ; mesures proportionnelles à une variable de chaque ménage : salaires (cotisations, CSG d'activité), pensions selon le taux de CSG de chaque retraité (exonéré, réduit, médian, plein, calculé par OpenFisca d'après son revenu fiscal), pensions (indexation), impôt payé (variation de l'IR), aides au logement.</li>
          <li><strong>Au prorata</strong> : taxes sur la consommation, réparties selon la consommation estimée de chaque décile (revenu disponible moins l'épargne du quintile, Insee Focus n° 338).</li>
          <li><strong>Non répartis</strong> : montants saisis sans module ; parts « revenus du capital » (prélèvement forfaitaire, CSG du capital) : la population n'a pas de revenus du patrimoine.</li>
          <li>Bornes des déciles, modèle / Insee 2024 (€/an par UC) : {desc.bornes.map((b, i) => `D${i + 1} ${eur.format(b)} / ${eur.format(desc.bornesInsee[i])}`).join(" · ")}. Les bornes du modèle sont plus basses, surtout en haut : la population n'a pas de revenus du patrimoine ni d'indépendants.</li>
          <li>Impôt sur le revenu de la population : {eur.format(desc.deciles.reduce((s, x) => s + x.impotRevenu, 0))} Md€, sans les revenus du patrimoine.</li>
          {PRECALC.donnees["foyers-ir"] && SERVICES.ir && (() => {
            const c = controleIRFoyers(PRECALC.donnees["foyers-ir"]!, SERVICES.ir!);
            const t = (x: number[]) => x.reduce((s, v) => s + v, 0);
            return <li>Barème du moteur appliqué aux foyers de la population : {md1(t(c.moteur))} contre {md1(t(c.openfisca))} calculés par OpenFisca (par décile, moteur / OpenFisca : {c.moteur.map((m, d) => `D${d + 1} ${m.toFixed(1)} / ${c.openfisca[d].toFixed(1)}`).join(" · ")}).</li>;
          })()}
          <li>Source des déciles : <a href="https://www.insee.fr/fr/statistiques/2416808" target="_blank" rel="noreferrer">Insee, Distribution des niveaux de vie (ERFS 2024)</a>.</li>
        </ul>
      </details>
    </section>
  );
}
