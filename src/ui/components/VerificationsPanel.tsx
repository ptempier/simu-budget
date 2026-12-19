import { useEffect, useMemo, useState } from "react";
import { ThTri, useTri } from "./Triable";
import { Renvoi } from "../renvoi";
import {
  CLASSES, CLASSE_INFO, VERIFICATEURS, apresSeules, compter, fichierVerificationSchema, independant, libelleOrigine, lignesVerdict,
  pageDe, prioritaires, type Classe, type Comparaison, type FichierVerification, type LigneVerdict, type NomVerificateur,
} from "../verifications";

/**
 * Onglet « Vérifications » (coulisses) : nos chiffres face aux chiffres publiés, tels que les vérificateurs
 * (scripts/verifier_*.py) les écrivent dans public/verifications. Chaque fichier n'est chargé qu'à l'ouverture de son
 * vérificateur. Rien n'est coloré selon le sens : chaque classe a un repère (icône) et son nom.
 */

const cache = new Map<NomVerificateur, Promise<FichierVerification>>();

function charger(nom: NomVerificateur): Promise<FichierVerification> {
  let p = cache.get(nom);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}verifications/${nom}.json`, { cache: "no-cache" })
      .then((r) => {
        if (!r.ok) throw new Error(`${nom}.json : HTTP ${r.status}`);
        return r.json();
      })
      .then((j) => fichierVerificationSchema.parse(j));
    p.catch(() => cache.delete(nom)); // réessayer à la prochaine ouverture
    cache.set(nom, p);
  }
  return p;
}

export function VerificationsPanel() {
  const [nom, setNom] = useState<NomVerificateur>("population");
  const [f, setF] = useState<{ nom: NomVerificateur; d: FichierVerification } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    setErreur(null);
    charger(nom).then((d) => actif && setF({ nom, d })).catch((e) => actif && setErreur(e instanceof Error ? e.message : String(e)));
    return () => { actif = false; };
  }, [nom]);

  return (
    <>
      <section>
        <h2>Vérifications : nos chiffres face aux chiffres publiés</h2>
        <p className="muted petit">
          Chaque vérificateur recalcule, à partir des données du site, des chiffres que d'autres ont publiés (Insee, DGFiP, DREES, Eurostat…)
          et classe l'écart relatif entre les deux. Le but est de faire tendre ces écarts vers zéro ; rien n'est masqué ni corrigé ici.
          Un <strong>contrôle indépendant</strong> compare le modèle à un chiffre sur lequel il n'a été ni calé, ni nourri, ni ajusté :
          seuls ces contrôles comptent dans le résumé. Les autres lignes (calées, imputées, reprises d'une publication…) vérifient
          seulement que la chaîne de calcul est intacte.
        </p>
        <ul className="classes-verif petit">
          {CLASSES.map((c) => <li key={c}><RepereClasse c={c} /> : {CLASSE_INFO[c].phrase}</li>)}
        </ul>
        <div className="population-outils choix-verif" role="group" aria-label="Vérificateur">
          {VERIFICATEURS.map((v) => (
            <button key={v.id} type="button" className={v.id === nom ? "on" : ""} aria-pressed={v.id === nom} title={v.aide} onClick={() => setNom(v.id)}>
              {v.label}
            </button>
          ))}
        </div>
      </section>
      {erreur && <section><p className="avertissement">Chargement impossible : {erreur}</p></section>}
      {!erreur && (!f || f.nom !== nom) && <section><p className="muted">Chargement des vérifications…</p></section>}
      {!erreur && f && f.nom === nom && <VueVerification key={nom} nom={nom} f={f.d} />}
    </>
  );
}

export function RepereClasse({ c }: { c: Classe }) {
  return <span className="classe-verif"><span aria-hidden="true">{CLASSE_INFO[c].repere}</span> {c}</span>;
}

const nf = (d: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: d });
/** Valeur lisible : entiers au-delà de 1 000, deux décimales en dessous de 100. */
export function valeur(x: number | null): string {
  if (x === null) return "—";
  const a = Math.abs(x);
  return nf(a >= 1000 ? 0 : a < 100 ? 2 : 1).format(x);
}
/** Écart relatif en %, signé. */
export function ecartPct(e: number | null): string {
  if (e === null) return "—";
  const p = 100 * e;
  const a = nf(Math.abs(p) < 10 ? 1 : 0).format(Math.abs(p));
  return `${a === "0" ? "" : p > 0 ? "+" : "−"}${a} %`; // pas de signe devant un écart arrondi à zéro
}

/** Poids de la case dans le total de la référence, en %. */
export const partRef = (x: number | null): string => (x === null ? "—" : `${nf(1).format(100 * x)} %`);

function notes(l: Comparaison): string {
  const n: string[] = [];
  if (l.attendu) n.push(`écart attendu${l.sens_attendu === null ? "" : l.sens_attendu ? ", dans le sens attendu" : ", CONTRAIRE au sens attendu"} : ${l.attendu}`);
  if (l.reserve) n.push(`réserve : ${l.reserve}`);
  return n.join(" ; ");
}

type Col = "famille" | "indicateur" | "case" | "base" | "reference" | "ecart" | "classe" | "part" | "origine" | "source" | "apres";

export function VueVerification({ nom, f }: { nom: NomVerificateur; f: FichierVerification }) {
  const pop = nom === "population";
  const lignes = useMemo(() => lignesVerdict(f.comparaisons), [f]);
  const verdict = useMemo(() => lignes.map((x) => x.l), [lignes]);
  const ind = useMemo(() => compter(verdict.filter(independant)), [verdict]);
  const prio = useMemo(() => prioritaires(verdict), [verdict]);
  const seules = useMemo(() => apresSeules(f.comparaisons), [f]);
  const familles = useMemo(() => [...new Set(verdict.map((l) => l.famille))], [verdict]);
  const [famille, setFamille] = useState("");
  const [classe, setClasse] = useState<Classe | "">("");
  const [seulsInd, setSeulsInd] = useState(false);
  const t = useTri<Col>();
  const filtrees = lignes.filter(({ l }) => (!famille || l.famille === famille) && (!classe || l.statut === classe) && (!seulsInd || independant(l)));
  const rang = (c: Classe) => CLASSES.indexOf(c);
  const triees = t.appliquer(filtrees, (col, { l, apres }: LigneVerdict) => {
    switch (col) {
      case "famille": return l.famille;
      case "indicateur": return l.indicateur;
      case "case": return l.case;
      case "base": return l.base;
      case "reference": return l.reference;
      case "ecart": return l.ecart === null ? null : Math.abs(l.ecart);
      case "classe": return rang(l.statut);
      case "part": return l.part_reference;
      case "origine": return libelleOrigine(l.origine);
      case "source": return l.source;
      case "apres": return apres?.ecart === null || !apres ? null : Math.abs(apres.ecart);
    }
  });
  const nInd = verdict.filter(independant).length;
  const page = (l: Comparaison) => {
    const p = pageDe(nom, l.famille);
    return p ? <Renvoi vers={p.onglet} ancre={p.ancre ?? null} className="discret" titre={`Voir la page ${p.label}`}>{p.label}</Renvoi> : null;
  };

  return (
    <>
      <section>
        <h3>{VERIFICATEURS.find((v) => v.id === nom)!.label}</h3>
        <p className="muted petit">
          {VERIFICATEURS.find((v) => v.id === nom)!.aide}. Sources : {f.source}. Données : {f.donnees}. Fichier produit le {f.genere}.
          {pop && <> Verdict sans calage : les ménages sont pondérés par les poids de sondage du recensement ; un calage peut ramener
            n'importe quel échantillon sur ses marges, il ne prouve donc rien. Les écarts après calage sont montrés à côté, pour information,
            et ne comptent jamais dans le verdict.</>}
          {nom === "entreprises" && <> Seuls les agrégats (secteur × catégorie d'entreprise, dixièmes, tranches, totaux) sont publiés,
            jamais une société en particulier.</>}
        </p>
        <h4>Résumé : {nInd} contrôles indépendants{pop ? " (verdict sans calage)" : ""}</h4>
        <div className="table-wrap"><table className="tableau-compact resume-verif">
          <thead><tr><th scope="col">Classe</th><th scope="col">Contrôles indépendants</th><th scope="col">Toutes les lignes{pop ? " du verdict" : ""}</th></tr></thead>
          <tbody>
            {CLASSES.map((c) => (
              <tr key={c}>
                <td><button type="button" className="renvoi discret" title={`N'afficher que la classe « ${c} » dans le tableau complet`}
                  onClick={() => { setClasse(c); setSeulsInd(true); }}><RepereClasse c={c} /></button></td>
                <td>{ind[c]}</td>
                <td>{compter(verdict)[c]}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>

      <section>
        <h4>À examiner en priorité ({prio.length})</h4>
        <p className="muted petit">
          Erreur ou improbable, contrôle indépendant, pesant au moins 1 % de sa référence (ou de poids inconnu), et non expliqué par un écart
          attendu allant dans le bon sens. Les plus lourdes d'abord.
        </p>
        {prio.length === 0 ? <p className="muted">Aucune ligne.</p> : (
          <div className="table-wrap"><table className="tableau-compact tableau-verif">
            <thead><tr><th scope="col">Indicateur</th><th scope="col">Famille</th><th scope="col">Case</th><th scope="col">Modèle</th><th scope="col">Référence</th>
              <th scope="col">Écart</th><th scope="col">Classe</th><th scope="col">Part de la réf.</th><th scope="col">Page</th></tr></thead>
            <tbody>
              {prio.map((l, i) => (
                <tr key={i}>
                  <td title={notes(l) || undefined}>{l.indicateur}</td><td>{l.famille}</td><td>{l.case}</td>
                  <td>{valeur(l.base)}</td><td>{valeur(l.reference)} {l.unite}</td><td>{ecartPct(l.ecart)}</td>
                  <td><RepereClasse c={l.statut} /></td><td>{partRef(l.part_reference)}</td>
                  <td>{page(l)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </section>

      <section id={`verifications-${nom}-tableau`}>
        <h4>Toutes les comparaisons ({lignes.length})</h4>
        <div className="population-outils" role="group" aria-label="Filtres des comparaisons">
          <label>Famille{" "}
            <select value={famille} onChange={(e) => setFamille(e.target.value)}>
              <option value="">toutes</option>
              {familles.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          <label>Classe{" "}
            <select value={classe} onChange={(e) => setClasse(e.target.value as Classe | "")}>
              <option value="">toutes</option>
              {CLASSES.map((c) => <option key={c} value={c}>{CLASSE_INFO[c].repere} {c}</option>)}
            </select>
          </label>
          <label><input type="checkbox" checked={seulsInd} onChange={(e) => setSeulsInd(e.target.checked)} /> contrôles indépendants seulement</label>
          {(famille || classe || seulsInd) && <button type="button" className="lien" onClick={() => { setFamille(""); setClasse(""); setSeulsInd(false); }}>Retirer les filtres</button>}
          <span className="muted petit" aria-live="polite">{filtrees.length} ligne{filtrees.length > 1 ? "s" : ""}</span>
        </div>
        <div className="table-wrap"><table className="tableau-compact tableau-verif">
          <thead><tr>
            <ThTri t={t} col="indicateur">Indicateur</ThTri>
            <ThTri t={t} col="famille">Famille</ThTri>
            <ThTri t={t} col="case">Case</ThTri>
            <ThTri t={t} col="base" aide="Valeur du modèle">Modèle</ThTri>
            <ThTri t={t} col="reference" aide="Chiffre publié">Référence</ThTri>
            <ThTri t={t} col="ecart" aide="Modèle / référence − 1 (trié en valeur absolue)">Écart</ThTri>
            <ThTri t={t} col="classe">Classe</ThTri>
            {pop && <ThTri t={t} col="apres" aide="Même comparaison avec les poids calés : information, hors verdict">Après calage (info)</ThTri>}
            <ThTri t={t} col="part" aide="Poids de la case dans le total de la référence">Part de la réf.</ThTri>
            <ThTri t={t} col="origine" aide="Contrôle indépendant, ou chiffre sur lequel le modèle a été calé, nourri ou ajusté">Origine</ThTri>
            <ThTri t={t} col="source">Source</ThTri>
            <th scope="col">Notes</th>
            {nom !== "entreprises" && <th scope="col">Page</th>}
          </tr></thead>
          <tbody>
            {triees.map(({ l, apres }, i) => (
              <tr key={i}>
                <td>{l.indicateur}</td><td>{l.famille}</td><td>{l.case}</td>
                <td>{valeur(l.base)}</td><td>{valeur(l.reference)} {l.unite}</td>
                <td>{ecartPct(l.ecart)}</td><td><RepereClasse c={l.statut} /></td>
                {pop && <td>{apres ? <>{ecartPct(apres.ecart)} <span className="muted">({apres.statut})</span></> : "—"}</td>}
                <td>{partRef(l.part_reference)}</td>
                <td>{libelleOrigine(l.origine)}</td>
                <td>{l.source ?? "—"}</td>
                <td className="notes-verif">{notes(l) && <details><summary>{l.attendu ? (l.sens_attendu === false ? "attendu, sens contraire" : "écart attendu") : "réserve"}</summary>{notes(l)}</details>}</td>
                {nom !== "entreprises" && <td>{page(l)}</td>}
              </tr>
            ))}
          </tbody>
        </table></div>
        {seules.length > 0 && (
          <p className="muted petit">
            Contrôle{seules.length > 1 ? "s" : ""} fait{seules.length > 1 ? "s" : ""} seulement avec les poids calés (information, hors verdict) :{" "}
            {seules.map((l, i) => <span key={i}>{i > 0 ? " ; " : ""}{l.famille}, {l.indicateur} ({l.case}) : {valeur(l.base)} / {valeur(l.reference)} {l.unite}, {ecartPct(l.ecart)}, {l.statut}</span>)}.
          </p>
        )}
      </section>
    </>
  );
}
