import { useEffect, useMemo, useState } from "react";
import { chargerPrecalc, lecteurHttp, PRECALC } from "../../data/precalc";
import type { MenagesDetail } from "../../engine/types";
import { OCCUPATIONS, SANS_FILTRE, TRANCHES_AGE, TYPES_INSEE, filtreActif, filtrerMenages, ligneDe, personnesDe, type Filtres, type Lignes, type Occupation, type TrancheAge } from "../population";
import { Renvoi, mettreEnVue } from "../renvoi";

/**
 * Onglet « Population » : les ménages du précalcul (recensement 2021, revenus imputés, OpenFisca 2025),
 * en grille type de ménage × décile de niveau de vie, puis la liste de tous les ménages, filtrable (type, décile,
 * âge de la personne de référence, statut d'occupation). Un clic sur une case filtre la liste sur ses ménages ; un clic
 * sur un ménage ouvre sa fiche. Les cases qui reposent sur moins de SEUIL ménages de l'échantillon sont hachurées.
 */
const SEUIL = 30;
const LISTE_PAS = 40;
const LOGEMENT: Record<string, string> = {
  proprietaire: "propriétaire", locataire_hlm: "locataire HLM", locataire_vide: "locataire (privé)",
  locataire_meuble: "locataire (meublé)", loge_gratuitement: "logé gratuitement",
};
const ACTIVITE: Record<string, [string, string]> = {
  actif: ["en emploi", "en emploi"], chomeur: ["au chômage", "au chômage"], retraite: ["retraité", "retraitée"],
  etudiant: ["élève ou étudiant", "élève ou étudiante"], inactif: ["sans activité", "sans activité"],
};

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const euros = (x: number) => `${nf0.format(x)} €`;
const mois = (x: number) => `${nf0.format(Math.round(x / 12))} €`;
const partPct = (x: number) => `${x.toLocaleString("fr-FR", { maximumFractionDigits: x < 0.1 ? 3 : 1 })} %`;


/** Résumé d'une ligne : composition, âges des enfants, logement, région. */
function resume(m: MenagesDetail, i: number): string {
  const P = m.personnes;
  const ps = personnesDe(m, i);
  const adultes = ps.filter((k) => P.lien[k] <= 1);
  const enfants = ps.filter((k) => P.lien[k] === 2).map((k) => P.age[k]).sort((a, b) => a - b);
  const heberges = ps.filter((k) => P.lien[k] === 3).length;
  const qui = adultes.length === 2 ? "Couple" : P.sexe[adultes[0]] === 2 ? "Femme" : "Homme";
  const ages = adultes.map((k) => P.age[k]).join(" et ");
  let s = `${qui} (${ages} ans)`;
  if (enfants.length) s += `, ${enfants.length} enfant${enfants.length > 1 ? "s" : ""} (${enfants.join(", ")} ans)`;
  if (heberges) s += `, ${heberges} adulte${heberges > 1 ? "s" : ""} hébergé${heberges > 1 ? "s" : ""}`;
  return `${s} ; ${LOGEMENT[m.statutsLogement[m.logement[i]]] ?? ""}, ${m.regions[m.region[i]] ?? "région inconnue"}`;
}


export function PopulationPanel() {
  const [charge, setCharge] = useState(0);
  useEffect(() => {
    chargerPrecalc(["menages", "deciles"], lecteurHttp(import.meta.env.BASE_URL)).then(() => setCharge((x) => x + 1));
  }, []);
  const m = PRECALC.donnees.menages;
  const [lignes, setLignes] = useState<Lignes>("detail");
  const [filtres, setFiltres] = useState<Filtres>(SANS_FILTRE);
  const [menage, setMenage] = useState<number | null>(null);
  const [nListe, setNListe] = useState(LISTE_PAS);

  const labels = m ? (lignes === "detail" ? m.types.map((t) => t.label) : TYPES_INSEE) : [];
  const grille = useMemo(() => {
    if (!m) return null;
    const L = lignes === "detail" ? m.types.length : TYPES_INSEE.length;
    const poids = Array.from({ length: L }, () => Array(10).fill(0));
    const nb = Array.from({ length: L }, () => Array(10).fill(0));
    let total = 0, maxPoids = 0;
    for (let i = 0; i < m.poids.length; i++) {
      const l = ligneDe(m, i, lignes);
      poids[l][m.decile[i]] += m.poids[i];
      nb[l][m.decile[i]]++;
      total += m.poids[i];
      maxPoids = Math.max(maxPoids, m.poids[i]);
    }
    const max = Math.max(...poids.flat());
    return { poids, nb, total, max, maxPoids };
  }, [m, lignes, charge]);

  const liste = useMemo(() => (m ? filtrerMenages(m, filtres, lignes) : []), [m, filtres, lignes, charge]);

  if (!m || !grille) {
    return <section><h2>Population</h2><p className="muted">{PRECALC.erreur ? `Données indisponibles : ${PRECALC.erreur}` : "Chargement des ménages (≈ 0,6 Mo)…"}</p></section>;
  }
  const bornes = PRECALC.donnees.deciles?.bornes;
  const filtrer = (f: Partial<Filtres>) => { setFiltres((x) => ({ ...x, ...f })); setMenage(null); setNListe(LISTE_PAS); };
  /** Clic sur une case : filtre la liste sur ce type et ce décile (un second clic retire ces deux filtres). */
  const choisir = (l: number, d: number) => {
    const deja = filtres.type === l && filtres.decile === d;
    filtrer({ type: deja ? null : l, decile: deja ? null : d });
    const liste = document.getElementById("population-liste");
    if (!deja && liste) mettreEnVue(liste, true);
  };
  const auHasard = () => {
    let u = Math.random() * grille.total;
    let i = 0;
    for (; i < m.poids.length - 1 && u > m.poids[i]; i++) u -= m.poids[i];
    // Filtres réduits à la case du ménage tiré, pour qu'il figure dans la liste
    setFiltres({ ...SANS_FILTRE, type: ligneDe(m, i, lignes), decile: m.decile[i] });
    setNListe(Number.MAX_SAFE_INTEGER);
    setMenage(i);
  };
  const poidsListe = liste.reduce((s, i) => s + m.poids[i], 0);
  const libDecile = (d: number) => `D${d + 1}${bornes ? ` (${d === 0 ? `sous ${euros(bornes[0])}` : d === 9 ? `au-dessus de ${euros(bornes[8])}` : `${euros(bornes[d - 1])} à ${euros(bornes[d])}`} par an)` : ""}`;

  return (
    <>
      <section>
        <h2>La population du modèle</h2>
        <p className="muted petit">
          {nf0.format(m.poids.length)} ménages tirés du recensement de 2021 (Insee) ; chacun représente environ {nf0.format(grille.total / m.poids.length)} ménages
          ({(grille.total / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} millions au total, après <Renvoi vers="methode" ancre="methode-precalc" titre="Marges de calage, non-recours et sources (Méthode, coulisses)">calage sur l'Insee et la DREES</Renvoi>). La composition des ménages, l'âge, l'activité
          et le logement sont ceux du recensement ; les revenus sont imputés et les prestations et l'impôt calculés par OpenFisca-France (législation 2025).
          Chaque case donne la part des ménages qui ont ce type et ce niveau de vie ; hachurées, les cases qui reposent sur moins de {SEUIL} ménages de l'échantillon.
          Cliquer sur une case filtre la liste des ménages, plus bas.
        </p>
        <div className="population-outils">
          <label>
            Lignes :{" "}
            <select value={lignes} onChange={(e) => { setLignes(e.target.value as Lignes); filtrer({ type: null }); }}>
              <option value="detail">11 types détaillés</option>
              <option value="insee">5 types de l'Insee</option>
            </select>
          </label>
          <button onClick={auHasard}>Un ménage au hasard</button>
        </div>
        <div className="grille-population-cadre">
          <table className="grille-population">
            <thead>
              <tr>
                <th scope="col">Type de ménage</th>
                {Array.from({ length: 10 }, (_, d) => (
                  <th key={d} scope="col" title={bornes ? `Niveau de vie ${d === 0 ? `sous ${euros(bornes[0])}` : d === 9 ? `au-dessus de ${euros(bornes[8])}` : `de ${euros(bornes[d - 1])} à ${euros(bornes[d])}`} par an et par unité de consommation` : undefined}>
                    D{d + 1}
                  </th>
                ))}
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {labels.map((lab, l) => (
                <tr key={lab}>
                  <th scope="row">{lab}</th>
                  {grille.poids[l].map((w, d) => {
                    const part = (100 * w) / grille.total;
                    const intensite = Math.round((85 * w) / grille.max);
                    const fragile = grille.nb[l][d] < SEUIL;
                    const on = filtres.type === l && filtres.decile === d;
                    return (
                      <td key={d}>
                        <button
                          className={`case-pop${fragile ? " fragile" : ""}${on ? " on" : ""}${intensite > 50 ? " fonce" : ""}`}
                          style={{ background: `color-mix(in srgb, var(--accent) ${intensite}%, white)` }}
                          onClick={() => choisir(l, d)}
                          aria-pressed={on}
                          aria-label={`${lab}, décile ${d + 1} : ${partPct(part)} des ménages, ${grille.nb[l][d]} ménages de l'échantillon`}
                          title={`${partPct(part)} des ménages (${nf0.format(w)}), ${grille.nb[l][d]} ménages de l'échantillon${fragile ? " : peu fiable" : ""}`}
                        >
                          {part >= 0.05 ? part.toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : "·"}
                        </button>
                      </td>
                    );
                  })}
                  <td className="total">{partPct((100 * grille.poids[l].reduce((a, b) => a + b, 0)) / grille.total)}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">Total</th>
                {Array.from({ length: 10 }, (_, d) => (
                  <td key={d} className="total">{partPct((100 * grille.poids.reduce((s, r) => s + r[d], 0)) / grille.total)}</td>
                ))}
                <td className="total">100 %</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="muted petit">
          En % des ménages. Les déciles partagent les personnes (et non les ménages) en dix parts égales, comme l'Insee : les déciles du bas comptent
          plus de ménages, car les personnes seules y sont nombreuses.
        </p>
      </section>

      <section className="population-liste" id="population-liste">
        <h2>Les ménages{filtreActif(filtres) ? " retenus par les filtres" : ""}</h2>
        <div className="population-outils filtres-population" role="group" aria-label="Filtres de la liste des ménages">
          <label>
            Type de ménage{" "}
            <select value={filtres.type ?? ""} onChange={(e) => filtrer({ type: e.target.value === "" ? null : Number(e.target.value) })}>
              <option value="">tous</option>
              {labels.map((lab, l) => <option key={lab} value={l}>{lab}</option>)}
            </select>
          </label>
          <label>
            Décile de niveau de vie{" "}
            <select value={filtres.decile ?? ""} onChange={(e) => filtrer({ decile: e.target.value === "" ? null : Number(e.target.value) })}>
              <option value="">tous</option>
              {Array.from({ length: 10 }, (_, d) => <option key={d} value={d}>{libDecile(d)}</option>)}
            </select>
          </label>
          <label title="Âge de la personne de référence du ménage">
            Âge{" "}
            <select value={filtres.age ?? ""} onChange={(e) => filtrer({ age: e.target.value === "" ? null : (e.target.value as TrancheAge) })}>
              <option value="">tous</option>
              {TRANCHES_AGE.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label>
            Logement{" "}
            <select value={filtres.occupation ?? ""} onChange={(e) => filtrer({ occupation: e.target.value === "" ? null : (e.target.value as Occupation) })}>
              <option value="">tous</option>
              {OCCUPATIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          {filtreActif(filtres) && <button type="button" className="lien" onClick={() => filtrer(SANS_FILTRE)}>Retirer les filtres</button>}
        </div>
        <div className="population-detail">
          <div>
            <p className="muted petit" aria-live="polite">
              {nf0.format(liste.length)} ménage{liste.length > 1 ? "s" : ""} de l'échantillon, représentant {partPct((100 * poidsListe) / grille.total)} des ménages ({nf0.format(poidsListe)})
              {liste.length > 0 && liste.length < SEUIL && " : trop peu pour une moyenne fiable"}, du niveau de vie le plus bas au plus haut. La barre montre combien de ménages français chacun représente.
            </p>
            <ul className="liste-menages">
              {liste.slice(0, nListe).map((i) => (
                <li key={i}>
                  <button className={i === menage ? "on" : ""} aria-pressed={i === menage} onClick={() => setMenage(i)}>
                    <span className="resume">{resume(m, i)}</span>
                    <span className="niveau">{mois(m.niveauVie[i])} par mois et par unité de consommation · D{m.decile[i] + 1}</span>
                    <span className="barre-poids" aria-hidden="true"><span style={{ width: `${(100 * m.poids[i]) / grille.maxPoids}%` }} /></span>
                    <span className="poids">représente {nf0.format(m.poids[i])} ménages ({partPct((100 * m.poids[i]) / grille.total)})</span>
                  </button>
                </li>
              ))}
            </ul>
            {liste.length > nListe && <button onClick={() => setNListe((x) => x + LISTE_PAS)}>Afficher {Math.min(LISTE_PAS, liste.length - nListe)} de plus</button>}
          </div>
          {menage !== null && <FicheMenage m={m} i={menage} total={grille.total} />}
        </div>
      </section>
    </>
  );
}

function FicheMenage({ m, i, total }: { m: MenagesDetail; i: number; total: number }) {
  const P = m.personnes;
  const ps = personnesDe(m, i);
  const somme = (col: number[]) => ps.reduce((s, k) => s + col[k], 0);
  const lignesBudget: [string, number][] = [
    ["Salaires (bruts)", somme(P.salaire)],
    ["Revenus d'indépendant", somme(P.independant)],
    ["Retraites (brutes)", somme(P.pension)],
    ["Allocations chômage (brutes)", somme(P.chomage)],
    ["Revenus du patrimoine (avant prélèvements sociaux)", m.patrimoine[i]],
    ["RSA", m.rsa[i]],
    ["Prime d'activité", m.ppa[i]],
    ["Aides au logement", m.aideLogement[i]],
    ["Allocation aux adultes handicapés", m.aah[i]],
    ["Prestations familiales", m.prestationsFamiliales[i]],
    ["Impôt sur le revenu payé", -m.impotRevenu[i]],
  ];
  return (
    <aside className="fiche-menage">
      <h3>Ménage n° {i + 1}</h3>
      <p className="avertissement petit">
        Ménage réel du recensement de 2021 : composition, âges, activité et logement sont ceux d'un vrai ménage (anonyme). Les revenus sont imputés
        (tirés de distributions publiées) : ce n'est pas le budget de cette famille.
      </p>
      <p>
        Représente <strong>{nf0.format(m.poids[i])}</strong> ménages, soit {partPct((100 * m.poids[i]) / total)} de la population.
        Décile {m.decile[i] + 1} ; {m.regions[m.region[i]] ?? "région inconnue"} ; {LOGEMENT[m.statutsLogement[m.logement[i]]]}
        {m.loyer[i] > 0 && <>, loyer {mois(m.loyer[i])} par mois hors charges (zone APL {m.zoneApl[i]})</>}.
        {m.foyers[i] > 1 && <> {m.foyers[i]} foyers fiscaux : les adultes hébergés déclarent leurs revenus séparément.</>}
      </p>
      <div className="table-wrap"><table className="tableau-compact">
        <thead><tr><th>Personne</th><th>Âge</th><th>Situation</th><th>Revenu imputé (par mois)</th></tr></thead>
        <tbody>
          {ps.map((k) => {
            const act = m.activites[P.activite[k]];
            const situation = (ACTIVITE[act]?.[P.sexe[k] === 2 ? 1 : 0] ?? act)
              + (act === "actif" && P.salaire[k] > 0 ? (P.public[k] ? ", salarié du public" : ", salarié du privé") + (P.quotite[k] > 0 && P.quotite[k] < 0.99 ? ` (${Math.round(P.quotite[k] * 100)} % d'un temps plein sur l'année)` : "") : "")
              + (P.independant[k] > 0 ? ", indépendant" : "");
            const rev = P.salaire[k] + P.pension[k] + P.chomage[k] + P.independant[k];
            return (
              <tr key={k}>
                <td>{m.liens[P.lien[k]]} ({P.sexe[k] === 2 ? "F" : "H"})</td>
                <td>{P.age[k]}</td>
                <td>{situation}</td>
                <td>{rev > 0 ? mois(rev) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      <div className="table-wrap"><table className="tableau-compact">
        <thead><tr><th>Budget (législation 2025)</th><th>Par mois</th><th>Par an</th></tr></thead>
        <tbody>
          {lignesBudget.filter(([, v]) => v !== 0).map(([l, v]) => <tr key={l}><td>{l}</td><td>{mois(v)}</td><td>{euros(v)}</td></tr>)}
          <tr className="total"><td>Revenu disponible (après cotisations, CSG, impôt et prestations)</td><td>{mois(m.revenuDisponible[i])}</td><td>{euros(m.revenuDisponible[i])}</td></tr>
          <tr><td>Niveau de vie (par unité de consommation)</td><td>{mois(m.niveauVie[i])}</td><td>{euros(m.niveauVie[i])}</td></tr>
          {m.loyer[i] > 0 && (
            <>
              <tr><td>Loyer (hors charges)</td><td>{mois(-m.loyer[i])}</td><td>{euros(-m.loyer[i])}</td></tr>
              <tr className="total"><td>Reste après loyer (aides au logement comprises ; avant charges, énergie et autres dépenses)</td><td>{mois(m.revenuDisponible[i] - m.loyer[i])}</td><td>{euros(m.revenuDisponible[i] - m.loyer[i])}</td></tr>
            </>
          )}
        </tbody>
      </table></div>
      {(m.rsaNonDemande[i] > 0 || m.ppaNonDemandee[i] > 0) && (
        <p className="avertissement petit">
          Non-recours : ce ménage aurait droit à{" "}
          {[m.rsaNonDemande[i] > 0 && `${mois(m.rsaNonDemande[i])} de RSA`, m.ppaNonDemandee[i] > 0 && `${mois(m.ppaNonDemandee[i])} de prime d'activité`].filter(Boolean).join(" et ")}{" "}
          par mois, mais n'en fait pas la demande. Le simulateur tire au sort les ménages qui ne demandent pas leurs droits, aux taux de non-recours
          estimés par la DREES : c'est un tirage, pas une observation de ce ménage (<Renvoi vers="methode" ancre="methode-precalc" titre="Taux de non-recours et marges de calage (Méthode, coulisses)">méthode</Renvoi>).
        </p>
      )}
    </aside>
  );
}
