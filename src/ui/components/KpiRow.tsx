import { bouleDeNeige, type Projection, type RepartitionChiffres } from "../../engine";
import { num, pct, signe, ton } from "../format";
import { Renvoi } from "../renvoi";

interface Props { proj: Projection; ref: Projection; annee: number; repartition?: RepartitionChiffres }

export function KpiRow({ proj, ref, annee, repartition }: Props) {
  const a = proj.annees.find((y) => y.annee === annee)!;
  const r = ref.annees.find((y) => y.annee === annee)!;
  const tuiles = [
    { label: `Déficit public ${annee}`, v: pct(a.deficitPct), d: a.deficitPct - r.deficitPct, unite: "pt", bonSiBaisse: true },
    { label: `Dette publique ${annee}`, v: pct(a.dettePct), d: a.dettePct - r.dettePct, unite: "pt", bonSiBaisse: true },
    { label: `Chômage ${annee}`, v: pct(a.chomage), d: a.chomage - r.chomage, unite: "pt", bonSiBaisse: true },
    { label: `Prélèvements et recettes ${annee}`, v: pct(a.recettesPct), d: a.recettesPct - r.recettesPct, unite: "pt", bonSiBaisse: false, neutre: true },
    { label: `Dépenses publiques ${annee}`, v: pct(a.depensesPct), d: a.depensesPct - r.depensesPct, unite: "pt", bonSiBaisse: true, neutre: true },
    { label: `Charge d'intérêts ${annee}`, v: pct((a.interets / a.pib) * 100), d: ((a.interets / a.pib) - (r.interets / r.pib)) * 100, unite: "pt", bonSiBaisse: true },
  ];
  const bn = bouleDeNeige(proj, annee);
  const rp = repartition && repartition.total > 0.05 ? repartition : null;
  return (
    <>
    <div className="kpis">
      {tuiles.map((t) => (
        <div key={t.label} className="kpi">
          <div className="kpi-label">{t.label} <small>{t.label.startsWith("Chômage") ? "% des actifs" : "% du PIB"}</small></div>
          <div className="kpi-val">{t.v}</div>
          <div className={`kpi-delta ${"neutre" in t ? "" : ton(t.d, !t.bonSiBaisse)}`}>
            {signe(t.d, (x) => num(x, 1))} {t.unite} vs référence
          </div>
        </div>
      ))}
      {bn && (
        <div className="kpi" title={`Taux apparent de la dette ${num(bn.tauxApparent, 2)} %, croissance nominale ${num(bn.croissanceNominale, 2)} %. Quand le taux dépasse la croissance, la dette (en % du PIB) monte à solde primaire nul : c'est l'effet « boule de neige ».`}>
          <div className="kpi-label">Solde primaire {annee} <small>% du PIB</small></div>
          <div className="kpi-val">{signe(bn.soldePrimaire, (x) => num(x, 1))} %</div>
          <div className={`kpi-delta ${bn.soldePrimaire >= bn.soldeStabilisant ? "pos" : "neg"}`}>
            stabilisant la dette : {signe(bn.soldeStabilisant, (x) => num(x, 1))} %
          </div>
        </div>
      )}
    </div>
    {rp && (
      <p className={`repartition ${rp.partNonCalculee > 0.5 ? "alerte" : ""}`}>
        Effet direct des mesures actives en fin de quinquennat : <strong>{Math.round(rp.partCalculee * 100)} % calculé</strong> par le modèle,{" "}
        {Math.round((rp.parType.reconstitue / rp.total) * 100)} % reconstitué à partir d'un montant,{" "}
        <strong>{Math.round(rp.partNonCalculee * 100)} % non calculé</strong> (repris de l'annonce
        {rp.parType["non-calcule"] > 0 && (
          <>
            {" : "}
            {([["a-calculer", "à calculer"], ["montant-fixe", "montant fixé"], ["non-calculable", "non calculable"], ["inconnu", "non classé"]] as const)
              .filter(([k]) => rp.parFamille[k] > 0)
              .map(([k, lib]) => `${Math.round((rp.parFamille[k] / rp.total) * 100)} % ${lib}`)
              .join(", ")}
          </>
        )})
        {rp.partNonCalculee > 0.5 && <> : le résultat reflète surtout les chiffres du candidat (onglet <Renvoi vers="annonces">« Annoncé / simulé »</Renvoi>, ou périmètre réduit dans <Renvoi vers="comparer">« Comparer »</Renvoi>)</>}.
        {rp.partNonCalculee <= 0.5 && <> <Renvoi vers="annonces" titre="Chaque mesure : chiffre annoncé, chiffre simulé et nature du chiffre">Détail par mesure</Renvoi>.</>}
      </p>
    )}
    </>
  );
}
