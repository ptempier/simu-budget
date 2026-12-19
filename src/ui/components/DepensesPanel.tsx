import { useEffect, useMemo, useState } from "react";
import { ThTri, useTri } from "./Triable";
import { Renvoi, RenvoiProgramme } from "../renvoi";
import { idAncre } from "../navigation";
import { BASELINE, PROGRAMMES } from "../../data";
import { GRANDES_FONCTIONS, TRANSVERSALES, libelleGrandeFonction, repartitionParFonction } from "../../engine";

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

type Etat = {
  source: { titre: string; url: string };
  totaux: { budget_general_cp: number; remboursements_degrevements: number; comptes_affectation_speciale: number };
  missions: { mission: string; fonction: number | null; cp: number; programmes: { programme: string; cp: number }[] }[];
  comptes_affectation_speciale: { compte: string; depenses: number }[];
  recoupement: {
    insee_etat_2025: { non_consolide: number; consolide: number };
    budget_general_hors_remboursements: number; cas_pensions: number; prelevements_sur_recettes: number;
    dont_union_europeenne: number; ecart_restant: number; note: string;
  };
};
type Collectivites = {
  sources: { titre: string; url: string }[];
  niveaux: Record<string, { libelle: string; annees: Record<string, Record<string, number>> }>;
  recoupement_insee: Record<string, { ofgl_personnel: number; insee_remunerations_D1: number; ofgl_total_hors_remb: number;
    insee_non_consolide: number; ofgl_equipement: number; insee_investissement_P5L: number }>;
};
type Secu = {
  sources: { titre: string; url: string }[];
  branches_2025: Record<string, { recettes: number; depenses: number; solde: number }>;
  ondam_2025: number;
  ondam: Record<string, { total: number; sous_objectifs: Record<string, number> }>;
  objectifs_branches_2027: Record<string, number>;
  recoupement: { insee_secu_2025: { non_consolide: number; sante_GF07: number }; regimes_de_base_2025: number; note: string };
};
type Europe = {
  source: { titre: string; url: string };
  pays: Record<string, string>;
  annee_reference: number;
  pib_france: number;
  libelles: Record<string, string>;
  valeurs: Record<string, Record<string, Record<string, number>>>;
};
type Donnees = { apu: Apu; ops: Operateurs; etat: Etat; coll: Collectivites; secu: Secu; europe: Europe };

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
  const [d, setD] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [annee, setAnnee] = useState("2025");
  const [choix, setChoix] = useState<{ s: string; f: string } | null>(null);
  const tg = useTri(); // grille : "fonction", un sous-secteur ou "S13" (total)

  useEffect(() => {
    Promise.all([import("../../data/depenses/apu-cofog.json"), import("../../data/depenses/operateurs-2026.json"),
      import("../../data/depenses/etat-missions-2025.json"), import("../../data/depenses/collectivites-ofgl.json"),
      import("../../data/depenses/secu-2025.json"), import("../../data/depenses/europe-cofog.json")])
      .then(([a, o, e, c, s, eu]) => setD({
        apu: a.default as unknown as Apu, ops: o.default as unknown as Operateurs, etat: e.default as unknown as Etat,
        coll: c.default as unknown as Collectivites, secu: s.default as unknown as Secu, europe: eu.default as unknown as Europe,
      }))
      .catch((e) => setErreur(String(e)));
  }, []);

  const apu = d?.apu;
  const arbre = apu?.arbre[annee];
  const max = useMemo(() => {
    if (!arbre) return 1;
    return Math.max(...SECTEURS.flatMap((s) => FONCTIONS.map((f) => arbre[s.id][f]?.consolide ?? 0)));
  }, [arbre]);

  if (erreur) return <section><p className="avertissement">Chargement impossible : {erreur}</p></section>;
  if (!d || !apu || !arbre) return <section><p className="muted">Chargement des comptes…</p></section>;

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
          Ce sont des comptes exhaustifs, pas un échantillon. <Renvoi vers="methode" ancre="methode-reference" titre="Postes de recettes et de dépenses du moteur (Méthode, coulisses)">Le moteur de simulation</Renvoi> part du même total ({md(apu.recoupements.moteur_2025.baseline)} en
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
                <ThTri t={tg} col="fonction">Fonction</ThTri>
                {SECTEURS.map((s) => <ThTri key={s.id} t={tg} col={s.id} aide={apu.secteurs[s.id]}>{s.court}</ThTri>)}
                <ThTri t={tg} col="S13">Total</ThTri>
              </tr>
            </thead>
            <tbody>
              {tg.appliquer(FONCTIONS, (col, f) => (col === "fonction" ? libFonction(apu, f) : arbre[col]?.[f]?.consolide ?? 0)).map((f) => (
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

      {choix && <Detail d={d} noeud={arbre[choix.s][choix.f]} secteur={choix.s} fonction={choix.f} annee={annee} />}

      <ProgrammesParFonction />

      <ComparaisonEurope eu={d.europe} />

      <Recoupement ops={d.ops} />
      <RecoupementAutres d={d} />
    </>
  );
}

function Detail({ d, noeud, secteur, fonction, annee }: { d: Donnees; noeud: Noeud; secteur: string; fonction: string; annee: string }) {
  const { apu, ops } = d;
  const ts = useTri<"lib" | "md">();
  const sous = ts.appliquer(Object.entries(noeud.sous ?? {}).filter(([, n]) => n.non_consolide >= 0.005).sort((a, b) => b[1].non_consolide - a[1].non_consolide),
    (col, [c, n]) => (col === "lib" ? libFonction(apu, c) : n.non_consolide));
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
          <div className="table-wrap"><table className="tableau-compact">
            <thead><tr><ThTri t={ts} col="lib">Sous-fonction</ThTri><ThTri t={ts} col="md">Md€</ThTri></tr></thead>
            <tbody>
              {sous.map(([c, n]) => <tr key={c}><td>{libFonction(apu, c)}</td><td>{nf1(n.non_consolide)}</td></tr>)}
            </tbody>
          </table></div>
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
      {secteur === ODAC && <OrganismesNationaux ops={ops} fonction={nf} />}
      {secteur === "S13111" && <MissionsEtat etat={d.etat} fonction={nf} />}
      {secteur === "S1313" && <NiveauxCollectivites coll={d.coll} annee={annee} fonction={nf} />}
      {secteur === "S1314" && <SecuriteSociale secu={d.secu} fonction={nf} />}
    </section>
  );
}

function OrganismesNationaux({ ops, fonction }: { ops: Operateurs; fonction: number }) {
  const to = useTri<"nom" | "total" | "personnel" | "emplois">();
  const liste = to.appliquer(ops.operateurs.filter((o) => o.fonction === fonction && o.part_odac > 0).sort((a, b) => b.charges.total - a.charges.total),
    (col, o) => (col === "nom" ? o.nom : col === "total" ? o.charges.total : col === "personnel" ? o.charges.personnel : o.etpt_2026 ? o.etpt_2026.sous_plafond + o.etpt_2026.hors_plafond : null));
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
        <div className="table-wrap"><table className="tableau-compact">
          <thead><tr><ThTri t={to} col="nom">Opérateur</ThTri><ThTri t={to} col="total">Charges (Md€)</ThTri><ThTri t={to} col="personnel">dont personnel</ThTri><ThTri t={to} col="emplois" aide="Emplois en équivalent temps plein travaillé, 2026">Emplois</ThTri></tr></thead>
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
        </table></div>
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

function MissionsEtat({ etat, fonction }: { etat: Etat; fonction: number }) {
  const [ouverte, setOuverte] = useState<string | null>(null);
  const tm = useTri<"mission" | "cp">();
  const liste = tm.appliquer(etat.missions.filter((m) => m.fonction === fonction), (col, m) => (col === "mission" ? m.mission : m.cp));
  return (
    <aside className="fiche-menage fiche-depenses">
      <h3>Missions du budget de l'État (exécution 2025)</h3>
      <p className="muted petit">
        Crédits de paiement consommés en 2025, d'après la loi de règlement. Rattachement des missions aux fonctions fait à la main et
        indicatif : une mission couvre souvent plusieurs fonctions. Le budget ne se compare pas case à case aux comptes de l'Insee (voir le
        contrôle en bas de page). Un clic sur une mission affiche ses programmes.
      </p>
      {liste.length ? (
        <div className="table-wrap"><table className="tableau-compact">
          <thead><tr><ThTri t={tm} col="mission">Mission</ThTri><ThTri t={tm} col="cp">Md€</ThTri></tr></thead>
          <tbody>
            {liste.flatMap((m) => [
              <tr key={m.mission} className="cliquable" onClick={() => setOuverte(ouverte === m.mission ? null : m.mission)}>
                <td><button type="button" className="btn-ligne" aria-expanded={ouverte === m.mission}>{ouverte === m.mission ? "▾" : "▸"} {m.mission}</button></td><td>{nf1(m.cp)}</td>
              </tr>,
              ...(ouverte === m.mission ? m.programmes.map((p) => (
                <tr key={m.mission + p.programme} className="sous-ligne"><td>{p.programme}</td><td>{p.cp.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</td></tr>
              )) : []),
            ])}
          </tbody>
        </table></div>
      ) : <p className="muted petit">Aucune mission rattachée à titre principal à cette fonction.</p>}
      {fonction === 10 && (
        <p className="petit">
          Les pensions des fonctionnaires de l'État passent par un compte spécial, hors missions :{" "}
          {md(etat.comptes_affectation_speciale.find((c) => c.compte === "Pensions")?.depenses ?? 0)} en 2025.
        </p>
      )}
      <p className="muted petit">Source : <a href={etat.source.url}>{etat.source.titre}</a>.</p>
    </aside>
  );
}

const NIVEAUX_COLONNES: [string, string][] = [
  ["Dépenses totales hors remb", "Total"], ["Frais de personnel", "Personnel"], ["Dépenses d'investissement hors remb", "Investissement"],
];
const SOCIAL_DEPARTEMENTS = ["Allocations RSA", "Allocations APA", "Allocations PCH", "Frais d'hébergement"];

function NiveauxCollectivites({ coll, annee, fonction }: { coll: Collectivites; annee: string; fonction: number }) {
  const tn = useTri();
  const niveaux = tn.appliquer(Object.entries(coll.niveaux).filter(([, n]) => n.annees[annee]), (col, [, n]) => (col === "niveau" ? n.libelle : n.annees[annee][col] ?? 0));
  const dep = coll.niveaux.departements?.annees[annee];
  return (
    <aside className="fiche-menage fiche-depenses">
      <h3>Collectivités par niveau ({annee})</h3>
      <p className="muted petit">
        Comptes de l'OFGL, toutes fonctions confondues : ils ne sont pas ventilés par fonction pour tous les niveaux. Les niveaux se
        versent de l'argent entre eux (communes vers intercommunalités, départements vers SDIS…) : la somme des lignes compte ces
        flux deux fois.
      </p>
      {niveaux.length ? (
        <div className="table-wrap"><table className="tableau-compact">
          <thead><tr><ThTri t={tn} col="niveau">Niveau</ThTri>{NIVEAUX_COLONNES.map(([c, l]) => <ThTri key={l} t={tn} col={c}>{l}</ThTri>)}</tr></thead>
          <tbody>
            {niveaux.map(([k, n]) => (
              <tr key={k}><td>{n.libelle}</td>{NIVEAUX_COLONNES.map(([c]) => <td key={c}>{nf1(n.annees[annee][c] ?? 0)}</td>)}</tr>
            ))}
          </tbody>
        </table></div>
      ) : <p className="muted petit">Pas de comptes OFGL pour {annee}.</p>}
      {dep && (fonction === 10 || fonction === 1) && (
        <>
          <h3>Aides sociales des départements</h3>
          <div className="table-wrap"><table className="tableau-compact">
            <tbody>
              {SOCIAL_DEPARTEMENTS.map((c) => <tr key={c}><td>{c}</td><td>{nf1(dep[c] ?? 0)}</td></tr>)}
            </tbody>
          </table></div>
        </>
      )}
      <p className="muted petit">Sources : {coll.sources.map((s, i) => <span key={s.url}>{i > 0 && " ; "}<a href={s.url}>{s.titre.replace("OFGL, ", "").replace(/ \(.*\)$/, "")}</a></span>)} (OFGL).</p>
    </aside>
  );
}

function SecuriteSociale({ secu, fonction }: { secu: Secu; fonction: number }) {
  const annees = Object.keys(secu.ondam).sort();
  const tb = useTri<"branche" | "depenses" | "solde">();
  const branches = tb.appliquer(Object.entries(secu.branches_2025).filter(([b]) => !b.startsWith("Toutes")), (col, [b, v]) => (col === "branche" ? b : v[col]));
  const tso = useTri();
  const tot = secu.branches_2025["Toutes branches (hors transferts entre branches)"];
  return (
    <aside className="fiche-menage fiche-depenses">
      {fonction === 7 ? (
        <>
          <h3>Objectif de dépenses d'assurance maladie (ONDAM)</h3>
          <p className="muted petit">
            2025 : constat (comptes arrêtés en mars 2026, annexe 3 de la loi d'approbation des comptes) ; 2026 rectifié et 2027 : projet de
            loi de financement transmis au Sénat (les montants votés peuvent différer légèrement). L'ONDAM inclut le médico-social, que l'Insee range en
            protection sociale, et le fonds d'intervention régional versé par les agences régionales de santé.
          </p>
          <div className="table-wrap"><table className="tableau-compact">
            <thead><tr><ThTri t={tso} col="so">Sous-objectif</ThTri>{annees.map((a) => <ThTri key={a} t={tso} col={a}>{a}</ThTri>)}</tr></thead>
            <tbody>
              {tso.appliquer(Object.keys(secu.ondam[annees[0]].sous_objectifs), (col, so) => (col === "so" ? so : secu.ondam[col]?.sous_objectifs[so] ?? null)).map((so) => (
                <tr key={so}><td>{so}</td>{annees.map((a) => <td key={a}>{nf1(secu.ondam[a].sous_objectifs[so] ?? 0)}</td>)}</tr>
              ))}
              <tr className="total"><td>Total</td>{annees.map((a) => <td key={a}>{nf1(secu.ondam[a].total)}</td>)}</tr>
            </tbody>
          </table></div>
        </>
      ) : (
        <>
          <h3>Régimes obligatoires de base, par branche (2025)</h3>
          <p className="muted petit">
            Dépenses constatées en 2025 (loi d'approbation des comptes) et objectifs 2027. L'Insee compte en plus l'assurance chômage, les
            retraites complémentaires et les hôpitaux publics.
          </p>
          <div className="table-wrap"><table className="tableau-compact">
            <thead><tr><ThTri t={tb} col="branche">Branche</ThTri><ThTri t={tb} col="depenses">Dépenses 2025</ThTri><ThTri t={tb} col="solde">Solde 2025</ThTri></tr></thead>
            <tbody>
              {branches.map(([b, v]) => <tr key={b}><td>{b}</td><td>{nf1(v.depenses)}</td><td>{nf1(v.solde)}</td></tr>)}
              {tot && <tr className="total"><td>Toutes branches (hors transferts entre elles)</td><td>{nf1(tot.depenses)}</td><td>{nf1(tot.solde)}</td></tr>}
            </tbody>
          </table></div>
        </>
      )}
      <p className="muted petit">Sources : {secu.sources.map((s, i) => <span key={s.url}>{i > 0 && " ; "}<a href={s.url}>{s.titre}</a></span>)}.</p>
    </aside>
  );
}

function RecoupementAutres({ d }: { d: Donnees }) {
  const e = d.etat.recoupement;
  const c = d.coll.recoupement_insee["2025"];
  const s = d.secu.recoupement;
  return (
    <section>
      <h2>Contrôle : budgets et comptes de l'Insee (2025)</h2>
      <div className="grille-population-cadre">
      <table className="tableau-compact tableau-controle">
        <thead><tr><th>Sous-secteur</th><th>Source détaillée</th><th>Md€</th><th>Insee</th><th>Lecture</th></tr></thead>
        <tbody>
          <tr>
            <td>État</td>
            <td>Budget général hors remboursements d'impôts + compte Pensions + prélèvements sur recettes (collectivités, Union européenne)</td>
            <td>{nf1(e.budget_general_hors_remboursements + e.cas_pensions + e.prelevements_sur_recettes)}</td>
            <td>{nf1(e.insee_etat_2025.non_consolide)}</td>
            <td>écart {nf1(e.ecart_restant)} non détaillé</td>
          </tr>
          {c && (
            <>
              <tr>
                <td>Collectivités</td><td>Frais de personnel, tous niveaux (OFGL)</td>
                <td>{nf1(c.ofgl_personnel)}</td><td>{nf1(c.insee_remunerations_D1)}</td><td>proches</td>
              </tr>
              <tr>
                <td>Collectivités</td><td>Dépenses d'équipement, tous niveaux (OFGL)</td>
                <td>{nf1(c.ofgl_equipement)}</td><td>{nf1(c.insee_investissement_P5L)}</td><td>proches</td>
              </tr>
              <tr>
                <td>Collectivités</td><td>Dépenses totales, tous niveaux additionnés (OFGL)</td>
                <td>{nf1(c.ofgl_total_hors_remb)}</td><td>{nf1(c.insee_non_consolide)}</td><td>flux entre niveaux comptés deux fois</td>
              </tr>
            </>
          )}
          <tr>
            <td>Sécurité sociale</td><td>Régimes obligatoires de base, toutes branches</td>
            <td>{nf1(s.regimes_de_base_2025)}</td><td>{nf1(s.insee_secu_2025.non_consolide)}</td><td>l'Insee inclut chômage, complémentaires, hôpitaux</td>
          </tr>
          <tr>
            <td>Sécurité sociale</td><td>ONDAM constaté</td>
            <td>{nf1(d.secu.ondam_2025)}</td><td>{nf1(s.insee_secu_2025.sante_GF07)}</td><td>champs différents (médico-social, FIR)</td>
          </tr>
        </tbody>
      </table>
      </div>
      <p className="muted petit">{e.note} {s.note}</p>
    </section>
  );
}

function Recoupement({ ops }: { ops: Operateurs }) {
  const r = ops.recoupement;
  const horsOdac = ops.operateurs.filter((o) => o.part_odac === 0).sort((a, b) => b.charges.total - a.charges.total).slice(0, 6);
  const tr = useTri<"lib" | "insee" | "ops" | "ecart">();
  const parFonction = tr.appliquer(r.par_fonction, (col, p) => (col === "lib" ? p.libelle : col === "insee" ? p.insee_hors_investissement : col === "ops" ? p.operateurs_hors_amortissements : p.ecart));
  return (
    <section>
      <h2>Contrôle : opérateurs de l'État et comptes de l'Insee</h2>
      <p className="muted petit">
        Les 426 opérateurs du PLF 2027 ({md(ops.totaux.total)} de charges en 2026, {Math.round(ops.etpt_2026).toLocaleString("fr-FR")} emplois en équivalent
        temps plein) sont rapprochés des organismes nationaux de l'Insee. <strong>Les rémunérations concordent</strong> : {md(r.operateurs_odac_2026.personnel)} pour
        les opérateurs classés ODAC contre {md(r.insee_odac_2025.remunerations_D1)} pour l'Insee. Les autres dépenses ne concordent qu'en partie : l'Insee
        compte aussi des organismes qui ne sont pas opérateurs.
      </p>
      <div className="table-wrap"><table className="tableau-compact">
        <thead><tr><ThTri t={tr} col="lib">Fonction</ThTri><ThTri t={tr} col="insee">Insee 2025, hors investissement</ThTri><ThTri t={tr} col="ops">Opérateurs 2026, hors amortissements</ThTri><ThTri t={tr} col="ecart">Écart</ThTri></tr></thead>
        <tbody>
          {parFonction.map((p) => (
            <tr key={p.fonction}><td>{p.libelle}</td><td>{nf1(p.insee_hors_investissement)}</td><td>{nf1(p.operateurs_hors_amortissements)}</td><td>{nf1(p.ecart)}</td></tr>
          ))}
        </tbody>
      </table></div>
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

const signe = (x: number) => (x > 0 ? "+" : x < 0 ? "−" : "") + nf1(Math.abs(x));

/** Dépenses annoncées par chaque programme 2027, rangées par fonction de l'Insee (chiffres publiés, Md€/an). */
function ProgrammesParFonction() {
  const [sel, setSel] = useState<{ p: string; f: string } | null>(null);
  const tp = useTri(); // "lib", "assiette" ou l'identifiant d'un programme
  const A = BASELINE.assiettesInsee;
  const progs = PROGRAMMES.filter((p) => p.election === 2027 && p.id !== "reference")
    .map((p) => ({ p, r: repartitionParFonction(p.mesures) }))
    .filter((x) => x.r.total !== 0 || Object.keys(x.r.parFonction).length);
  if (!A || !progs.length) return null;
  const lignes: [string, string][] = [
    ...GRANDES_FONCTIONS.map((f) => [f, libelleGrandeFonction(A, f)] as [string, string]),
    ...TRANSVERSALES.map((f) => [f, `Transversal : ${libelleGrandeFonction(A, f)}`] as [string, string]),
  ];
  const valeur = (r: ReturnType<typeof repartitionParFonction>, f: string) => (f === "nonVentile" ? r.nonVentile : r.parFonction[f] ?? 0);
  const titre = (r: ReturnType<typeof repartitionParFonction>, f: string) =>
    (r.detail[f] ?? []).map((m) => `${signe(m.montant)} : ${m.label}`).join("\n");
  return (
    <section id="depenses-programmes">
      <h2>Les programmes 2027 par fonction</h2>
      <p className="muted petit">
        Variation de dépense annoncée par chaque programme (Md€ par an, chiffres publiés ; « − » : économie, « + » : dépense nouvelle),
        rangée selon la fonction de l'Insee que touche chaque mesure. Le rattachement des mesures est fait à la main quand le modèle de
        la mesure ne suffit pas : il est indicatif. Les lignes « transversal » regroupent les mesures qui touchent un employeur ou un
        sous-secteur entier (salaires de tous les agents publics, opérateurs, collectivités, État). Touchez ou cliquez une case pour voir ses
        mesures. Les recettes (impôts, cotisations) ne figurent pas ici.
      </p>
      <div className="grille-population-cadre">
        <table className="tableau-compact tableau-programmes">
          <thead>
            <tr><ThTri t={tp} col="lib">Fonction</ThTri><ThTri t={tp} col="assiette">Dépense {A.annee}</ThTri>{progs.map(({ p }) => <ThTri key={p.id} t={tp} col={p.id} aide={`${p.candidat} : ${p.label}`}>{p.candidat ? p.candidat.split(" (")[0] : p.label}</ThTri>)}</tr>
          </thead>
          <tbody>
            {[...tp.appliquer(lignes, (col, [f, lib]) => (col === "lib" ? lib : col === "assiette" ? A.assiettes[f] ?? 0 : valeur(progs.find((x) => x.p.id === col)!.r, f))), ["nonVentile", "Non ventilé"] as [string, string]].map(([f, lib]) => (
              <tr key={f}>
                <td>{lib}</td>
                <td className="muted">{f === "nonVentile" ? "" : nf1(A.assiettes[f] ?? 0)}</td>
                {progs.map(({ p, r }) => {
                  const v = valeur(r, f);
                  const t = titre(r, f);
                  const on = sel?.p === p.id && sel.f === f;
                  return (
                    <td key={p.id} title={t || undefined} className={on ? "on" : undefined}>
                      {t ? (
                        <button type="button" className="case-prog" aria-pressed={on} onClick={() => setSel(on ? null : { p: p.id, f })}>
                          {Math.abs(v) >= 0.05 ? signe(v) : "·"}
                        </button>
                      ) : Math.abs(v) >= 0.05 ? signe(v) : ""}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="total">
              <td>Total des dépenses annoncées</td><td></td>
              {progs.map(({ p, r }) => <td key={p.id}>{signe(r.total)}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      {(() => {
        const x = sel && progs.find(({ p }) => p.id === sel.p);
        if (!sel || !x) return null;
        const lib = [...lignes, ["nonVentile", "Non ventilé"] as [string, string]].find(([f]) => f === sel.f)?.[1] ?? sel.f;
        return (
          <div className="mesures-case" role="region" aria-live="polite">
            <strong><RenvoiProgramme id={x.p.id} titre="Synthèse de ce programme (le choisit en haut de page)">{x.p.candidat ? x.p.candidat.split(" (")[0] : x.p.label}</RenvoiProgramme> · {lib}</strong>{" "}
            <button type="button" className="lien" onClick={() => setSel(null)}>Fermer</button>
            <ul>
              {(x.r.detail[sel.f] ?? []).map((m, i) => (
                <li key={i}>
                  <RenvoiProgramme id={x.p.id} vers="annonces" ancre={idAncre("annonce", m.uid)} className="discret nombre" titre="Chiffre annoncé et chiffre simulé (Annoncé / simulé)">{signe(m.montant)}</RenvoiProgramme>{" "}
                  <RenvoiProgramme id={x.p.id} vers="simulation" ancre={idAncre("mesure", m.uid)} className="discret" titre="Régler cette mesure dans l'Atelier">{m.label}</RenvoiProgramme>
                </li>
              ))}
            </ul>
          </div>
        );
      })()}
      <p className="muted petit">
        Seules les mesures dont le programme publie un chiffrage figurent ici ; les objectifs globaux désactivés par défaut (enveloppes) sont
        exclus. Dépense {A.annee} : dépense publique consolidée de la fonction, pour l'ordre de grandeur.
      </p>
    </section>
  );
}

/** La France face à la zone euro et à quelques voisins, fonction par fonction (Eurostat, % du PIB). */
function ComparaisonEurope({ eu }: { eu: Europe }) {
  const [ouverte, setOuverte] = useState<string | null>(null);
  const te = useTri(); // "lib", un pays, "ecart"
  const an = String(eu.annee_reference);
  const v = eu.valeurs[an];
  const geos = Object.keys(eu.pays).filter((g) => v[g]);
  const lib = (c: string) => eu.libelles[c] ?? c;
  const pt = (x: number | undefined) => (x === undefined ? "—" : x.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const ecart = (c: string) => (v.FR?.[c] ?? NaN) - (v.EA20?.[c] ?? NaN);
  const ligne = (c: string, sous = false) => {
    const e = ecart(c);
    return (
      <tr key={c} className={sous ? "sous-ligne" : c === "TOTAL" ? "total" : "cliquable"} onClick={sous || c === "TOTAL" ? undefined : () => setOuverte(ouverte === c ? null : c)}>
        <td>{!sous && c !== "TOTAL" ? <button type="button" className="btn-ligne" aria-expanded={ouverte === c}>{ouverte === c ? "▾ " : "▸ "}{lib(c)}</button> : c === "TOTAL" ? "Total" : lib(c)}</td>
        {geos.map((g) => <td key={g} className={g === "FR" ? "fort" : undefined}>{pt(v[g]?.[c])}</td>)}
        <td>{Number.isFinite(e) ? `${e > 0 ? "+" : e < 0 ? "−" : ""}${pt(Math.abs(e))}` : "—"}</td>
        <td>{Number.isFinite(e) ? signe((e * eu.pib_france) / 100) : "—"}</td>
      </tr>
    );
  };
  const grandes = Array.from({ length: 10 }, (_, i) => `GF${String(i + 1).padStart(2, "0")}`);
  return (
    <section>
      <h2>La France et ses voisins ({an})</h2>
      <p className="muted petit">
        Dépense publique par fonction, en % du PIB de chaque pays, même nomenclature que la grille ci-dessus (Eurostat, ensemble des
        administrations). L'écart à la zone euro est converti en Md€ avec le PIB français de {an} ({nf1(eu.pib_france)} Md€) : c'est ce que la
        France dépenserait de plus ou de moins si elle consacrait à la fonction la même part du PIB que la moyenne de la zone euro. Eurostat
        arrondit au dixième de point : à ±1,5 Md€ près. Un clic sur une fonction montre ses sous-fonctions.
      </p>
      <div className="grille-population-cadre">
        <table className="tableau-compact tableau-europe">
          <thead>
            <tr><ThTri t={te} col="lib">Fonction</ThTri>{geos.map((g) => <ThTri key={g} t={te} col={g} aide={eu.pays[g]}>{g === "EU27_2020" ? "UE" : g === "EA20" ? "Zone euro" : eu.pays[g]}</ThTri>)}<ThTri t={te} col="ecart">Écart France − zone euro (pt)</ThTri><ThTri t={te} col="ecart-md">en Md€</ThTri></tr>
          </thead>
          <tbody>
            {te.appliquer(grandes, (col, c) => (col === "lib" ? lib(c) : col === "ecart" || col === "ecart-md" ? ecart(c) : v[col]?.[c])).flatMap((c) => [ligne(c), ...(ouverte === c ? Object.keys(v.FR ?? {}).filter((k) => k.length === 6 && k.startsWith(c)).map((k) => ligne(k, true)) : [])])}
            {ligne("TOTAL")}
          </tbody>
        </table>
      </div>
      <p className="muted petit">Source : <a href={eu.source.url}>{eu.source.titre}</a>.</p>
    </section>
  );
}
