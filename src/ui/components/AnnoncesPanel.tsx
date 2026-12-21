import { Fragment, useMemo, useState } from "react";
import { BASELINE, PROGRAMMES, SERVICES } from "../../data";
import { comparerAnnonces, controlerVraisemblance, SEUILS, type Niveau } from "../../engine";
import type { LigneComparaison, TypeChiffre } from "../../engine/annonces";
import type { FamilleNonCalcule } from "../../engine/types";
import type { UiState } from "../state";
import { md1, signe, ton } from "../format";
import { ThTri, useTri } from "./Triable";
import { Renvoi } from "../renvoi";
import { idAncre } from "../navigation";


const TYPES: Record<TypeChiffre, { label: string; aide: string }> = {
  calcule: { label: "calculé", aide: "Paramètres publiés appliqués à une assiette publique" },
  reconstitue: { label: "reconstitué", aide: "Le candidat donne un montant mais pas le réglage (taux, seuil, part visée). On choisit le réglage du module qui redonne ce montant : le chiffre ne vérifie pas l'annonce, il montre ce qu'il faudrait faire pour l'obtenir, et ce que les comportements en retirent. Si le candidat publie le réglage, la ligne est « calculé »" },
  "non-calcule": { label: "non calculé", aide: "Aucun module ne permet de le calculer : montant annoncé repris tel quel, modulé par le taux de réalisation : ce n'est pas une vérification" },
  "non-simule": { label: "non simulé", aide: "Hors du champ du modèle" },
};

/** Un montant non calculé s'affiche avec sa famille : à calculer, montant fixé ou non calculable. */
const FAMILLES: Record<FamilleNonCalcule, { label: string; aide: string }> = {
  "a-calculer": { label: "à calculer", aide: "Non calculé, mais calculable : un module pourrait le chiffrer à partir d'une assiette publique ; pas encore fait. Montant annoncé repris tel quel en attendant" },
  "montant-fixe": { label: "montant fixé", aide: "Enveloppe de dépense décidée, ou crédit budgétaire supprimé ou baissé d'un montant donné : le montant est la mesure elle-même, il n'y a rien à calculer (seul le taux de réalisation peut le moduler)" },
  "non-calculable": { label: "non calculable", aide: "Pas d'assiette publique ou mécanisme trop vague (fraude, « gestion », objectif non ventilé…) : montant annoncé repris tel quel, aucune vérification possible" },
};
function badge(l: LigneComparaison): { cls: string; label: string; aide: string; ordre: number } {
  if (l.type === "non-calcule" && l.famille) {
    return { cls: `type-non-calcule type-${l.famille}`, ...FAMILLES[l.famille], ordre: 2 + ["a-calculer", "montant-fixe", "non-calculable"].indexOf(l.famille) };
  }
  if (l.type === "non-calcule" && l.simule === 0) {
    return { cls: "type-non-simule", label: "sans effet", aide: "Ramené à 0 : transfert entre administrations publiques, double compte ou effet déjà calculé par le moteur (voir la note de la mesure)", ordre: 6 };
  }
  return { cls: `type-${l.type}`, ...TYPES[l.type], ordre: ORDRE_TYPES[l.type] };
}

const ORDRE_NIVEAUX: Niveau[] = ["ok", "a-verifier", "peu-plausible", "impossible"];
type Colonne = "mesure" | "type" | "annonce" | "simule" | "ecart" | "source" | "raison";
const ORDRE_TYPES: Record<TypeChiffre, number> = { calcule: 0, reconstitue: 1, "non-calcule": 5, "non-simule": 6 };
const ecartDe = (l: LigneComparaison) => (l.annonce && l.simule !== null ? l.simule - l.annonce.montant : null);
const CLES: Record<Colonne, (l: LigneComparaison) => number | string | null> = {
  mesure: (l) => l.label,
  type: (l) => badge(l).ordre,
  annonce: (l) => l.annonce?.montant ?? null,
  simule: (l) => l.simule,
  ecart: ecartDe,
  source: (l) => l.annonce?.source?.titre ?? l.sourceMesure?.titre ?? null,
  raison: (l) => l.raison || null,
};
/** Pour chaque programme : chiffre publié par le candidat (ou une source tierce) et effet simulé, mesure par mesure. */
export function AnnoncesPanel({ state }: { state: UiState }) {
  const [avecReglages, setAvecReglages] = useState(false);
  const t = useTri<Colonne>();
  const tv = useTri<"assiette" | "montant" | "annonce" | "part" | "niveau">();
  const programme = PROGRAMMES.find((p) => p.id === state.programmeId);
  const reference = state.programmeId === "reference";
  const mesures = avecReglages ? state.mesures : (programme?.mesures ?? []);
  const c = useMemo(() => comparerAnnonces(BASELINE, mesures, state.hyp, SERVICES), [mesures, state.hyp]);
  const brutes = c.lignes.filter((l) => l.annonce || l.simule !== null);
  const lignes = t.appliquer(brutes, (col, l) => CLES[col](l));
  const th = (col: Colonne, label: string) => <ThTri t={t} col={col}>{label}</ThTri>;
  const sansChiffre = c.lignes.filter((l) => !l.annonce && l.simule === null);
  const nonCalcules = c.lignes.filter((l) => l.enabled && l.type === "non-calcule");
  const f = (x: number) => signe(x, md1);
  const v = useMemo(() => controlerVraisemblance(BASELINE, mesures), [mesures]);
  const pc = (x: number) => `${Math.round(x * 100)} %`;
  const NIVEAUX: Record<Niveau, string> = { ok: "plausible", "a-verifier": "à vérifier", "peu-plausible": "peu plausible", impossible: "impossible" };

  return (
    <main className="annonces">
      <div className="annonces-tete">
        <div>
          <p><strong>{programme && programme.id !== "reference" ? <Renvoi vers="synthese" ancre="synthese-programme" titre="Synthèse de ce programme">{programme.label}</Renvoi> : programme?.label}</strong> <span className="muted">(programme choisi en haut de page)</span></p>
          <label title="Sans cette case : le programme tel que publié. Avec : les mesures et réglages en cours dans l'onglet Atelier (paramètres modifiés, mesures ajoutées ou retirées).">
            <input type="checkbox" checked={avecReglages} onChange={() => setAvecReglages(!avecReglages)} /> Avec mes réglages en cours
          </label>
        </div>
        {programme?.chiffrageAnnonce && !avecReglages && <p className="chiffrage"><strong>Chiffrage global annoncé :</strong> {programme.chiffrageAnnonce}</p>}
      </div>
      {reference && !avecReglages && <p className="alerte">La trajectoire de référence n'a pas de mesures : choisissez un programme en haut de page.</p>}
      <p className="muted petit">
        Effet direct sur le solde public, avant rétroactions macroéconomiques, en Md€ de {c.anneeEuros} par an.
        Année retenue : {c.anneeComparaison} (fin du quinquennat), ou la dernière année d'effet pour une mesure temporaire.
        « + » améliore le solde (recette ou économie), « − » le dégrade. Hypothèses : celles choisies en haut de page.
      </p>
      <p className="muted petit">
        <strong>Chiffre simulé :</strong> <span className="type-chiffre type-calcule">calculé</span> paramètres publiés appliqués à une assiette publique ·{" "}
        <span className="type-chiffre type-reconstitue">reconstitué</span> seul un montant est publié, l'écart ne mesure que les comportements ·{" "}
        montant de l'annonce repris tel quel, sans vérification (non calculé), en trois familles :{" "}
        <span className="type-chiffre type-non-calcule type-a-calculer">à calculer</span> un module pourrait le chiffrer, pas encore fait ·{" "}
        <span className="type-chiffre type-non-calcule type-montant-fixe">montant fixé</span> enveloppe de dépense décidée, rien à calculer ·{" "}
        <span className="type-chiffre type-non-calcule type-non-calculable">non calculable</span> pas d'assiette publique ou mécanisme trop vague.
      </p>
      <div className="table-wrap">
        <table className="annonces-table">
          <thead>
            <tr>{th("mesure", "Mesure")}{th("type", "Chiffre simulé")}{th("annonce", "Annoncé")}{th("simule", "Simulé")}{th("ecart", "Écart")}{th("source", "Source du chiffre annoncé")}{th("raison", "D'où vient l'écart")}</tr>
          </thead>
          <tbody>
            {lignes.map((l) => {
              const ecart = ecartDe(l);
              return (
                <tr key={l.uid} id={idAncre("annonce", l.uid)} className={l.enabled ? "" : "off"}>
                  <td className="wrap">
                    <Renvoi vers="simulation" ancre={idAncre("mesure", l.uid)} className="discret" titre="Régler cette mesure dans l'Atelier">{l.label}</Renvoi>
                    {!l.enabled && <small> (désactivée par défaut : objectif non ventilé ou double compte)</small>}
                  </td>
                  <td>{(() => { const b = badge(l); return <span className={`type-chiffre ${b.cls}`} title={b.aide}>{b.label}</span>; })()}</td>
                  <td>
                    {l.annonce ? (
                      <>
                        <span className={ton(l.annonce.montant, true)}>{f(l.annonce.montant)}</span>
                        {l.annonce.montantPublie !== undefined && (
                          <small title="Chiffre publié en euros de son année, ramené en euros de l'année de base au rythme du PIB nominal"> ({f(l.annonce.montantPublie)} en € de {l.annonce.anneeEuros})</small>
                        )}
                      </>
                    ) : "—"}
                    {v.parMesure[l.uid] && v.parMesure[l.uid].niveau !== "ok" && (
                      <span className={`vraisemblance v-${v.parMesure[l.uid].niveau}`} title={`${pc(v.parMesure[l.uid].part)} de l'assiette : ${v.parMesure[l.uid].label} (${md1(v.parMesure[l.uid].montantAssiette)})`}>
                        {" "}⚠ {pc(v.parMesure[l.uid].part)}
                      </span>
                    )}
                  </td>
                  <td>
                    {l.simule !== null ? <><span className={ton(l.simule, true)}>{f(l.simule)}</span> <small>{l.annee}</small></> : <small>non simulable</small>}
                    {l.plafonnee && (
                      <div className="plafonnee" title="Les baisses cumulées sur ce poste dépassaient son montant : le moteur les a réduites pour qu'il reste positif. Le chiffre annoncé est impossible tel quel.">
                        ⚠ dépasse le poste : économie plafonnée
                      </div>
                    )}
                  </td>
                  <td>{ecart !== null ? <span className={Math.abs(ecart) > 0.25 * Math.max(1, Math.abs(l.annonce!.montant)) ? "ecart-fort" : ""}>{f(ecart)}</span> : "—"}</td>
                  <td className="wrap">
                    {l.annonce?.source ? (
                      l.annonce.source.url ? <a href={l.annonce.source.url} target="_blank" rel="noreferrer">{l.annonce.source.titre}</a> : l.annonce.source.titre
                    ) : l.sourceMesure ? (
                      <>
                        <small className="muted">Pas de chiffrage annoncé. Mesure : </small>
                        {l.sourceMesure.url ? <a href={l.sourceMesure.url} target="_blank" rel="noreferrer">{l.sourceMesure.titre}</a> : <small>{l.sourceMesure.titre}</small>}
                      </>
                    ) : "—"}
                    {l.annonce?.note && <div><small>{l.annonce.note}</small></div>}
                  </td>
                  <td className="wrap"><small>{l.raison}</small></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>Mesures calculées seulement</td>
              <td><span className="type-chiffre type-calcule">calculé</span></td>
              <td>{f(c.totalAnnonceCalcule)}</td>
              <td>{f(c.totalSimuleCalcule)}</td>
              <td>{f(c.totalSimuleCalcule - c.totalAnnonceCalcule)}</td>
              <td colSpan={2} className="wrap"><small>Le seul total qui vérifie vraiment les annonces : paramètres publiés appliqués à une assiette publique.</small></td>
            </tr>
            <tr>
              <td>Total des mesures actives chiffrées des deux côtés</td>
              <td>tous</td>
              <td>{f(c.totalAnnonce)}</td>
              <td>{f(c.totalSimule)}</td>
              <td>{f(c.totalSimule - c.totalAnnonce)}</td>
              <td colSpan={2} className="wrap"><small>Mesures ponctuelles et permanentes additionnées telles quelles : ce total n'est pas un solde annuel.</small></td>
            </tr>
            {nonCalcules.length > 0 && (
              <tr>
                <td>Dont montants non calculés (mesures actives)</td>
                <td>non calculé</td>
                <td colSpan={5} className="wrap">
                  {(["a-calculer", "montant-fixe", "non-calculable"] as const).map((fam) => {
                    const ls = nonCalcules.filter((l) => l.famille === fam);
                    return ls.length ? (
                      <span key={fam} className="famille-total">
                        <span className={`type-chiffre type-non-calcule type-${fam}`} title={FAMILLES[fam].aide}>{FAMILLES[fam].label}</span>{" "}
                        {ls.length} ligne{ls.length > 1 ? "s" : ""}, {md1(ls.reduce((s, l) => s + Math.abs(l.simule ?? 0), 0))} en valeur absolue
                      </span>
                    ) : null;
                  })}
                </td>
              </tr>
            )}
          </tfoot>
        </table>
      </div>
      {v.parAssiette.length > 0 && (
        <figure className="graphe large">
          <figcaption>Vraisemblance : économies annoncées rapportées à l'assiette qu'elles touchent (mesures actives et enveloppes)</figcaption>
          <p className="muted petit">
            Repères de lecture, pas des limites : au-delà de {pc(SEUILS.aVerifier)} d'une assiette, l'économie suppose une réforme profonde ;
            au-delà de {pc(SEUILS.peuPlausible)}, la suppression d'une large part du dispositif ; au-delà de {pc(SEUILS.impossible)}, l'économie dépasse l'assiette entière : impossible sur cette assiette. Les mesures sont rattachées à une assiette par leur intitulé ou par le poste visé.
          </p>
          <div className="table-wrap">
            <table>
              <thead><tr><ThTri t={tv} col="assiette">Assiette</ThTri><ThTri t={tv} col="montant">Montant de l'assiette</ThTri><ThTri t={tv} col="annonce">Économies annoncées</ThTri><ThTri t={tv} col="part">Part</ThTri><ThTri t={tv} col="niveau">Lecture</ThTri><th>Mesures</th></tr></thead>
              <tbody>
                {tv.appliquer(v.parAssiette, (col, a) => col === "assiette" ? a.label : col === "montant" ? a.montantAssiette : col === "annonce" ? a.annonce : col === "part" ? a.part : ORDRE_NIVEAUX.indexOf(a.niveau)).map((a) => (
                  <tr key={a.assiette}>
                    <td className="wrap">{a.source?.url ? <a href={a.source.url} target="_blank" rel="noreferrer">{a.label}</a> : a.label}</td>
                    <td>{md1(a.montantAssiette)}</td>
                    <td>{f(a.annonce)}</td>
                    <td>{pc(a.part)}</td>
                    <td><span className={`vraisemblance v-${a.niveau}`}>{NIVEAUX[a.niveau]}</span></td>
                    <td className="wrap"><small>{a.uids.map((u, i) => <Fragment key={u}>{i > 0 && " · "}<Renvoi vers="annonces" ancre={idAncre("annonce", u)} className="discret" titre="Ligne de cette mesure dans le tableau ci-dessus">{mesures.find((m) => m.uid === u)?.label ?? u}</Renvoi></Fragment>)}</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </figure>
      )}
      {sansChiffre.length > 0 && (
        <p className="muted petit"><strong>Sans chiffrage annoncé ni simulation :</strong> {sansChiffre.map((l, i) => <Fragment key={l.uid}>{i > 0 && " · "}<Renvoi vers="simulation" ancre={idAncre("mesure", l.uid)} className="discret" titre="Régler cette mesure dans l'Atelier">{l.label}</Renvoi></Fragment>)}</p>
      )}
    </main>
  );
}
