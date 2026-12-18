import { PRECALC } from "../../data";
import type { DetailPlafondAides } from "../../data/precalc";
import { ThTri, useTri } from "./Triable";

const nombre = (x: number) => (Math.abs(x) >= 1000 ? Math.round(x).toLocaleString("fr-FR") : x.toLocaleString("fr-FR", { maximumFractionDigits: 2 }));

/** Provenance des résultats OpenFisca précalculés : population, calage, recours, sources. */
export function PrecalcMethode() {
  const idx = PRECALC.index;
  if (PRECALC.erreur) return <p className="alerte">Données précalculées indisponibles ({PRECALC.erreur}) : les mesures qui en dépendent valent 0.</p>;
  if (!idx) return <p>Aucune donnée précalculée chargée.</p>;
  const pa = PRECALC.details["plafond-aides"] as DetailPlafondAides | undefined;
  return (
    <>
      <p>
        OpenFisca-France {idx.openfisca}, législation {idx.annee}. Ménages tirés du recensement (Insee, RP 2021, fichier détail) : {idx.population.menages.toLocaleString("fr-FR")} ménages
        ({idx.population.personnes.toLocaleString("fr-FR")} personnes{idx.population.foyers ? `, ${idx.population.foyers.toLocaleString("fr-FR")} foyers fiscaux` : ""}, version {idx.population.version}), générée le {idx.genere}. Les poids sont calés
        (méthode logit bornée, rapport aux poids initiaux entre {idx.calage.bornes[0]} et {idx.calage.bornes[1]}) sur les marges ci-dessous.
        Les fichiers sont téléchargés seulement quand une mesure en a besoin.
      </p>
      {pa?.recours && (
        <p>
          Non-recours : parmi les foyers éligibles, ceux qui demandent la prestation sont tirés au sort aux taux publiés par la DREES
          (RSA {Math.round(pa.recours.rsa * 100)} % ; prime d'activité {Math.round(pa.recours.ppa * 100)} % en moyenne, selon la
          configuration familiale du foyer, portés au nombre d'allocataires).
          {pa.eligiblesModele && <> Foyers éligibles dans le modèle avant calage : RSA {nombre(pa.eligiblesModele.rsa)} M, prime d'activité {nombre(pa.eligiblesModele.ppa)} M (DREES, fin 2021, métropole : 1,5 à 1,7 M et 6,6 à 7,1 M).</>}
        </p>
      )}
      {pa?.realisme && (
        <p>
          Réalisme de la population : avant calage, les marges s'écartent en moyenne de {Math.round(pa.realisme.ecartMoyenAvantCalage * 100)} % de leur cible ;
          après calage, {(pa.realisme.partAuxBornes * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} % des ménages ont un poids à la borne,
          et 80 % des poids finaux restent entre {nombre(pa.realisme.rapportPoids[0])} et {nombre(pa.realisme.rapportPoids[2])} fois leur poids initial.
          Le recensement donne la composition des ménages, l'âge, l'activité, le statut d'emploi, le temps partiel, le secteur, la catégorie sociale et le logement, mais aucun revenu : salaires (selon la profession détaillée du recensement : salaire et durée de travail d'un salarié de même profession, contrat, temps partiel, sexe et âge tiré dans la base tous salariés 2023 de l'Insee ; au-delà de 50 000 € par an, loi de Pareto ajustée sur les centiles publiés), revenus des indépendants (selon la profession et le secteur fin du recensement : moyennes, quantiles, part de micro-entrepreneurs et de revenus nuls par secteur et effet de l'ancienneté publiés par l'Insee pour 2022), pensions, chômage, handicap ouvrant droit à l'AAH (tiré selon la situation au recensement, effectifs et dépense calés sur la DREES), loyers, zone APL et revenus du patrimoine (moyenne par ménage selon l'âge de la personne de référence, enquête Revenus fiscaux et sociaux 2024 de l'Insee ; répartition selon le revenu, avec une loi de Pareto pour les plus gros montants, ajustée sur la concentration publiée par l'Insee pour 2021 (Filosofi) ; avantage aux propriétaires, sur hypothèse) sont imputés, en partie sur hypothèses.
          Le loyer part du logement recensé (surface, pièces, maison ou appartement, HLM ou non, département) : surface × loyer au m² du département
          (RPLS 2025 pour le parc social ; carte des loyers 2025 pour le privé, dont le niveau est ramené au loyer moyen des locataires
          d'après le compte du logement 2024), avec une dispersion faiblement liée au revenu du ménage.
        </p>
      )}
      {pa?.intervalles && (
        <>
          <p>
            Précision de l'échantillon (diagnostic) : intervalle à 90 % obtenu en retirant 200 fois les ménages avec remise, sans recaler les poids.
            Un résultat qui repose sur peu de ménages a un intervalle large.
          </p>
          <div className="table-wrap"><table className="tableau-compact">
            <thead><tr><th>Résultat</th><th>Valeur</th><th>Intervalle à 90 %</th><th>Ménages concernés</th></tr></thead>
            <tbody>
              {Object.entries(pa.intervalles).map(([nom, v]) => (
                <tr key={nom}><td>{nom}</td><td>{nombre(v.valeur)}</td><td>{nombre(v.bas)} à {nombre(v.haut)}</td><td>{v.menagesConcernes.toLocaleString("fr-FR")}</td></tr>
              ))}
            </tbody>
          </table></div>
        </>
      )}
      {pa && <TableMarges calage={pa.calage} />}
      <ul>
        {idx.sources.map((s) => <li key={s.titre}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.titre}</a> : s.titre}</li>)}
      </ul>
    </>
  );
}

/** Marges de calage : avant, après, cible (triable). */
function TableMarges({ calage }: { calage: DetailPlafondAides["calage"] }) {
  const t = useTri<"marge" | "avant" | "apres" | "cible">();
  const lignes = t.appliquer(calage, (col, m) => (col === "marge" ? m.marge : col === "avant" ? m.avantCalage : col === "apres" ? m.apresCalage : m.cible));
  return (
    <div className="table-wrap"><table className="tableau-compact">
      <thead><tr><ThTri t={t} col="marge">Marge de calage</ThTri><ThTri t={t} col="avant">Avant calage</ThTri><ThTri t={t} col="apres">Après</ThTri><ThTri t={t} col="cible">Cible</ThTri></tr></thead>
      <tbody>
        {lignes.map((m) => (
          <tr key={m.marge}><td>{m.marge}{m.horsCalage ? " (contrôle, hors calage)" : ""}</td><td>{nombre(m.avantCalage)}</td><td>{nombre(m.apresCalage)}</td><td>{nombre(m.cible)}</td></tr>
        ))}
      </tbody>
    </table></div>
  );
}
