import { useEffect, useMemo, useState } from "react";

/**
 * Onglet « Dépenses publiques » : la dépense des administrations publiques (Insee, comptes nationaux 2019-2025) en
 * grille fonction × sous-secteur, sans doubles comptes. Un clic sur une case détaille ses sous-fonctions et ses
 * natures ; pour les organismes nationaux (ODAC), les opérateurs de l'État (PLF 2027) et les autres organismes.
 * Consultatif : le moteur n'utilise que le total (identique), pas ce détail.
 */

type Noeud = { consolide: number; non_consolide: number; natures: Record<string, number>; sous?: Record<string, Noeud> };
type Apu = {
  description: string;
  source: { titre: string; url: string };
  secteurs: Record<string, string>;
  natures: Record<string, string>;
  fonctions: Record<string, string>;
  recoupements: { moteur_2025: { insee: number; baseline: number } };
  arbre: Record<string, Record<string, Record<string, Noeud>>>;
};
type Operateur = {
  nom: string; nombre: number; mission: string; part_odac: number; fonction: number | null; fonction_source: string | null;
  charges: { personnel: number; fonctionnement: number; intervention: number; amortissements: number; total: number };
  etpt_2026: { sous_plafond: number; hors_plafond: number } | null;
};
type HorsOperateur = {
  fonction: number; code: string; nombre: number; noms: string[];
  inpi: { nom: string; exercice: string; comptes: string; charges_exploitation_approx: number } | null;
};
type Operateurs = {
  sources: { titre: string; url: string }[];
  totaux: Record<string, number>; totaux_odac: Record<string, number>; etpt_2026: number;
  recoupement: {
    insee_odac_2025: { non_consolide: number; remunerations_D1: number; investissement_P5L: number };
    operateurs_odac_2026: { personnel: number; total: number; amortissements: number };
    par_fonction: { fonction: number; libelle: string; insee_hors_investissement: number; operateurs_hors_amortissements: number; ecart: number }[];
    note_par_fonction: string;
  };
  odac_hors_operateurs: HorsOperateur[];
  note_inpi: string;
  operateurs: Operateur[];
};

const SECTEURS = [
  { id: "S13111", court: "État" },
  { id: "S13112", court: "Organismes nationaux" },
  { id: "S1313", court: "Collectivités" },
  { id: "S1314", court: "Sécurité sociale" },
];
const FONCTIONS = Array.from({ length: 10 }, (_, i) => `GF${String(i + 1).padStart(2, "0")}`);
const ODAC = "S13112";

const nf1 = (x: number) => x.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const md = (x: number) => `${nf1(x)} Md€`;
const libFonction = (apu: Apu, code: string) => apu.fonctions[code].replace(/^\s*[\d.]+ - /, "");

export function DepensesPanel() {
  const [apu, setApu] = useState<Apu | null>(null);
  const [ops, setOps] = useState<Operateurs | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [annee, setAnnee] = useState("2025");
  const [choix, setChoix] = useState<{ s: string; f: string } | null>(null);

  useEffect(() => {
    Promise.all([import("../../data/depenses/apu-cofog.json"), import("../../data/depenses/operateurs-2026.json")])
      .then(([a, o]) => { setApu(a.default as unknown as Apu); setOps(o.default as unknown as Operateurs); })
      .catch((e) => setErreur(String(e)));
  }, []);

  const arbre = apu?.arbre[annee];
  const max = useMemo(() => {
    if (!arbre) return 1;
    return Math.max(...SECTEURS.flatMap((s) => FONCTIONS.map((f) => arbre[s.id][f]?.consolide ?? 0)));
  }, [arbre]);

  if (erreur) return <section><p className="avertissement">Chargement impossible : {erreur}</p></section>;
  if (!apu || !ops || !arbre) return <section><p className="muted">Chargement des comptes…</p></section>;

  const annees = Object.keys(apu.arbre).sort();
  const total = arbre.S13.TOTAL.consolide;

  return (
    <>
      <section>
        <h2>La dépense publique par fonction</h2>
        <p className="muted petit">
          Dépense des administrations publiques en {annee} : {md(total)}, ventilée par l'Insee entre les dix fonctions de la nomenclature
          internationale (CFAP/COFOG) et les quatre sous-secteurs. Les versements d'une administration à une autre (dotations de l'État aux
          collectivités, subventions aux opérateurs…) ne sont comptés qu'une fois, chez celle qui dépense en dernier : les cases s'additionnent.
          Ce sont des comptes exhaustifs, pas un échantillon. Le moteur de simulation part du même total ({md(apu.recoupements.moteur_2025.baseline)} en
          2025) mais ne l'utilise pas encore à ce niveau de détail.
        </p>
        <div className="population-outils">
          <label>
            Année :{" "}
            <select value={annee} onChange={(e) => setAnnee(e.target.value)}>
              {annees.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
        </div>
        <div className="grille-population-cadre">
          <table className="grille-population grille-depenses">
            <thead>
              <tr>
                <th scope="col">Fonction</th>
                {SECTEURS.map((s) => <th key={s.id} scope="col" title={apu.secteurs[s.id]}>{s.court}</th>)}
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {FONCTIONS.map((f) => (
                <tr key={f}>
                  <th scope="row">{libFonction(apu, f)}</th>
                  {SECTEURS.map((s) => {
                    const v = arbre[s.id][f]?.consolide ?? 0;
                    const intensite = Math.round((85 * v) / max);
                    const on = choix?.s === s.id && choix.f === f;
                    return (
                      <td key={s.id}>
                        <button
                          className={`case-pop case-dep${on ? " on" : ""}${intensite > 50 ? " fonce" : ""}`}
                          style={{ background: `color-mix(in srgb, var(--accent) ${intensite}%, white)` }}
                          onClick={() => setChoix({ s: s.id, f })}
                          aria-label={`${libFonction(apu, f)}, ${s.court} : ${md(v)}`}
                          title={`${md(v)} (${nf1((100 * v) / total)} % de la dépense publique)`}
                        >
                          {v >= 0.05 ? nf1(v) : "·"}
                        </button>
                      </td>
                    );
                  })}
                  <td className="total">{nf1(arbre.S13[f].consolide)}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">Total</th>
                {SECTEURS.map((s) => <td key={s.id} className="total">{nf1(arbre[s.id].TOTAL.consolide)}</td>)}
                <td className="total"><strong>{nf1(total)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="muted petit">
          En milliards d'euros courants. Organismes nationaux : les organismes divers d'administration centrale (ODAC) de l'Insee, environ
          700 (universités, CNRS, France Compétences, SNCF Réseau, audiovisuel public…). Source : <a href={apu.source.url}>{apu.source.titre}</a>.
        </p>
      </section>

      {choix && <Detail apu={apu} ops={ops} noeud={arbre[choix.s][choix.f]} secteur={choix.s} fonction={choix.f} annee={annee} />}

      <Recoupement ops={ops} />
    </>
  );
}

function Detail({ apu, ops, noeud, secteur, fonction, annee }: { apu: Apu; ops: Operateurs; noeud: Noeud; secteur: string; fonction: string; annee: string }) {
  const sous = Object.entries(noeud.sous ?? {}).filter(([, n]) => n.non_consolide >= 0.005).sort((a, b) => b[1].non_consolide - a[1].non_consolide);
  const natures = Object.entries(noeud.natures).filter(([, v]) => v >= 0.005).sort((a, b) => b[1] - a[1]);
  const maxNat = Math.max(...natures.map(([, v]) => v), 0.001);
  const nf = Number(fonction.slice(2));
  const court = SECTEURS.find((s) => s.id === secteur)?.court;
  return (
    <section className="population-detail">
      <div>
        <h2>{libFonction(apu, fonction)} : {court}, {annee}</h2>
        <p className="muted petit">
          {md(noeud.consolide)} sans doubles comptes ; {md(noeud.non_consolide)} en comptant aussi ce que ce sous-secteur verse aux autres
          administrations. Le détail ci-dessous est sur cette seconde base.
        </p>
        {sous.length > 0 && (
          <table className="tableau-compact">
            <thead><tr><th>Sous-fonction</th><th>Md€</th></tr></thead>
            <tbody>
              {sous.map(([c, n]) => <tr key={c}><td>{libFonction(apu, c)}</td><td>{nf1(n.non_consolide)}</td></tr>)}
            </tbody>
          </table>
        )}
        <h3>Par nature</h3>
        <ul className="liste-natures">
          {natures.map(([c, v]) => (
            <li key={c}>
              <span className="nature-lib">{apu.natures[c] ?? c}</span>
              <span className="barre-poids" aria-hidden="true"><span style={{ width: `${(100 * v) / maxNat}%` }} /></span>
              <span className="nature-val">{nf1(v)}</span>
            </li>
          ))}
        </ul>
      </div>
      {secteur === ODAC ? <OrganismesNationaux ops={ops} fonction={nf} /> : (
        <aside className="fiche-menage">
          <p className="avertissement petit">
            {secteur === "S13111" && "Le détail de l'État par mission et programme (budget voté, exécution) n'est pas encore rattaché : il n'existe en données ouvertes que pour le PLF 2025."}
            {secteur === "S1313" && "Le détail par niveau de collectivité (communes, départements, régions, intercommunalités) n'est pas encore rattaché : les comptes de l'OFGL le permettraient."}
            {secteur === "S1314" && "Le détail par régime et par sous-objectif de l'ONDAM n'est pas encore rattaché (publié en PDF dans les annexes du PLFSS)."}
          </p>
        </aside>
      )}
    </section>
  );
}

function OrganismesNationaux({ ops, fonction }: { ops: Operateurs; fonction: number }) {
  const liste = ops.operateurs.filter((o) => o.fonction === fonction && o.part_odac > 0).sort((a, b) => b.charges.total - a.charges.total);
  const hors = ops.odac_hors_operateurs.filter((h) => h.fonction === fonction)
    .sort((a, b) => (b.inpi?.charges_exploitation_approx ?? 0) - (a.inpi?.charges_exploitation_approx ?? 0) || b.nombre - a.nombre);
  const pf = ops.recoupement.par_fonction.find((p) => p.fonction === fonction);
  return (
    <aside className="fiche-menage fiche-depenses">
      <h3>Opérateurs de l'État (budgets 2026)</h3>
      {pf && (
        <p className="petit">
          Opérateurs classés ici : {md(pf.operateurs_hors_amortissements)} de charges hors amortissements, contre {md(pf.insee_hors_investissement)} de
          dépense hors investissement pour l'Insee en 2025 (écart {md(pf.ecart)}).
        </p>
      )}
      {liste.length ? (
        <table className="tableau-compact">
          <thead><tr><th>Opérateur</th><th>Charges (Md€)</th><th>dont personnel</th><th>Emplois</th></tr></thead>
          <tbody>
            {liste.map((o) => (
              <tr key={o.nom} title={`${o.mission}${o.part_odac < 1 ? ` ; ${Math.round(o.part_odac * 100)} % des membres classés ODAC` : ""}${o.fonction_source === "attribuée à la main" ? " ; fonction attribuée à la main" : ""}`}>
                <td>{o.nom}{o.nombre > 1 && ` (${o.nombre})`}</td>
                <td>{o.charges.total.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</td>
                <td>{o.charges.personnel.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</td>
                <td>{o.etpt_2026 ? Math.round(o.etpt_2026.sous_plafond + o.etpt_2026.hors_plafond).toLocaleString("fr-FR") : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="muted petit">Aucun opérateur classé dans cette fonction.</p>}
      {hors.length > 0 && (
        <>
          <h3>Organismes nationaux qui ne sont pas opérateurs</h3>
          <p className="muted petit">D'après la liste Insee des ODAC (2024). Chiffrés seulement pour les sociétés qui déposent leurs comptes au registre national des entreprises.</p>
          <ul className="liste-hors">
            {hors.map((h) => (
              <li key={h.code}>
                {h.inpi ? <strong>{h.inpi.nom}</strong> : h.noms[0]}
                {h.nombre > 1 && <span className="muted"> et {h.nombre - 1} autre{h.nombre > 2 ? "s" : ""} du même type</span>}
                {h.inpi && <span className="muted"> : charges d'exploitation ≈ {md(h.inpi.charges_exploitation_approx)} ({h.inpi.exercice.slice(0, 4)})</span>}
              </li>
            ))}
          </ul>
          {hors.some((h) => h.inpi) && <p className="muted petit">{ops.note_inpi}</p>}
        </>
      )}
    </aside>
  );
}

function Recoupement({ ops }: { ops: Operateurs }) {
  const r = ops.recoupement;
  const horsOdac = ops.operateurs.filter((o) => o.part_odac === 0).sort((a, b) => b.charges.total - a.charges.total).slice(0, 6);
  return (
    <section>
      <h2>Contrôle : opérateurs de l'État et comptes de l'Insee</h2>
      <p className="muted petit">
        Les 426 opérateurs du PLF 2027 ({md(ops.totaux.total)} de charges en 2026, {Math.round(ops.etpt_2026).toLocaleString("fr-FR")} emplois en équivalent
        temps plein) sont rapprochés des organismes nationaux de l'Insee. <strong>Les rémunérations concordent</strong> : {md(r.operateurs_odac_2026.personnel)} pour
        les opérateurs classés ODAC contre {md(r.insee_odac_2025.remunerations_D1)} pour l'Insee. Les autres dépenses ne concordent qu'en partie : l'Insee
        compte aussi des organismes qui ne sont pas opérateurs.
      </p>
      <table className="tableau-compact">
        <thead><tr><th>Fonction</th><th>Insee 2025, hors investissement</th><th>Opérateurs 2026, hors amortissements</th><th>Écart</th></tr></thead>
        <tbody>
          {r.par_fonction.map((p) => (
            <tr key={p.fonction}><td>{p.libelle}</td><td>{nf1(p.insee_hors_investissement)}</td><td>{nf1(p.operateurs_hors_amortissements)}</td><td>{nf1(p.ecart)}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="muted petit">{r.note_par_fonction}</p>
      <p className="muted petit">
        Opérateurs classés hors des organismes nationaux (sécurité sociale, collectivités ou hors administrations) : {horsOdac.map((o) => o.nom.split(" - ")[0]).join(", ")}…
      </p>
      <p className="muted petit">
        Sources : {ops.sources.map((s, i) => <span key={s.url}>{i > 0 && " ; "}<a href={s.url}>{s.titre}</a></span>)}.
      </p>
    </section>
  );
}
