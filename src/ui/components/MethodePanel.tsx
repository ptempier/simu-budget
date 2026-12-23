import { BASELINE } from "../../data";
import { LABELS_DEPENSES, LABELS_RECETTES, MEASURES, POSTES_DEPENSES, POSTES_RECETTES } from "../../engine";
import { md1 } from "../format";
import { MicrosimMethode } from "./MicrosimMethode";
import { PrecalcMethode } from "./PrecalcMethode";
import { HistoriqueMethode } from "./HistoriqueMethode";
import { FichiersSources } from "./FichiersSources";
import { ThTri, useTri } from "./Triable";
import { Renvoi, useRenvoi } from "../renvoi";
import { idAncre } from "../navigation";

type Entree = [id: string, titre: string, sous?: [string, string][]];

/** Sommaire de la page : identifiants des titres ci-dessous (et de MicrosimMethode pour « methode-ir »). */
const SOMMAIRE: Entree[] = [
  ["methode-principes", "Méthode", [["methode-limites", "Limites"]]],
  ["methode-reference", "Données de référence", [["methode-sources", "Sources des données"], ["methode-fichiers", "Fichiers de données téléchargés"]]],
  ["methode-historique", "Contrôle du moteur sur l'historique"],
  ["methode-ir", "Micro-simulation de l'impôt sur le revenu"],
  ["methode-precalc", "Prestations précalculées (OpenFisca)"],
  ["methode-modeles", "Catalogue des modèles de mesures"],
  ["methode-audience", "Mesure d'audience"],
];

export function MethodePanel() {
  const { ancre } = useRenvoi(); // modèle visé par un renvoi (carte de mesure) : ouvert d'emblée
  return (
    <main className="methode">
      <nav className="sommaire" aria-label="Sommaire de la page">
        <strong>Sommaire</strong>
        <ol>
          {SOMMAIRE.map(([id, titre, sous]) => (
            <li key={id}>
              <Renvoi vers="methode" ancre={id}>{titre}</Renvoi>
              {sous && <ul>{sous.map(([i, t]) => <li key={i}><Renvoi vers="methode" ancre={i}>{t}</Renvoi></li>)}</ul>}
            </li>
          ))}
        </ol>
      </nav>
      <h2 id="methode-principes">Méthode</h2>
      <ol>
        <li><strong>Situation de départ :</strong> comptes des administrations publiques en {BASELINE.annee} (INSEE), ventilés par grands postes.</li>
        <li><strong>Référence à politique inchangée, calée sur les projections officielles :</strong> 2026 reprend la prévision du budget de fin de gestion (déficit de 5,44 % du PIB, charge d'intérêts de 2,7 %, avis du HCFP du 2 novembre 2026). Ensuite, le PIB suit la croissance potentielle de la Commission européenne (Debt Sustainability Monitor 2025 jusqu'en 2036, puis Ageing Report 2024), et l'écart de production (−0,5 % en 2026) se referme en 2030 : les recettes suivent le PIB effectif, les dépenses le PIB potentiel, le chômage suit la loi d'Okun. Les retraites suivent la trajectoire du COR en % du PIB ; la santé, la dépendance et l'éducation suivent l'Ageing Report 2024 (+0,5 point de santé et +0,5 point de dépendance d'ici 2050, −0,5 point d'éducation). Aucune mesure de redressement n'est supposée après 2026. Contrôle : nourri du point de départ de la Commission, le moteur retrouve sa trajectoire de dette (141,5 % en 2036 pour 144 %).</li>
        <li><strong>Mesures :</strong> chaque mesure est un module indépendant qui calcule son effet direct en Md€ sur un poste de recettes ou de dépenses. Les montants en euros de {BASELINE.annee} sont indexés sur le PIB nominal.</li>
        <li><strong>Rétroactions (désactivables) :</strong> chaque mesure est classée par type d'instrument : demande (dépenses courantes, impôts des ménages), offre (impôts et cotisations des entreprises) ou investissement public. Chaque nouvelle impulsion agit sur le PIB les années suivantes avec le multiplicateur dynamique de son instrument, tiré de l'OFCE (Revue n° 155, 2018, annexe) selon l'écart de production de l'année où la mesure prend effet (celui de la référence, qui se referme en 2030, plus une sous-activité supplémentaire réglable) : l'effet de demande s'éteint quand l'économie est à son potentiel, l'effet d'offre est faible au début mais durable, l'investissement public pèse le plus. Le chômage suit la loi d'Okun et les dépenses d'indemnisation suivent le chômage ; toutes les recettes suivent le PIB.</li>
        <li><strong>Dette :</strong> dette(t) = dette(t−1) − solde + ajustement stock-flux (trésorerie, prêts, primes d'émission : nul en projection, observé pour 2026 et les années passées). Le taux apparent converge vers le taux de marché au rythme du renouvellement des titres échus et des nouveaux emprunts. Le taux de marché part du taux à 10 ans actuel et rejoint linéairement un taux de long terme en 2055 (4 % dans le jeu central : 2 % réels et 2 % d'inflation, convention de la Commission), avec une prime de risque : chaque point de dette au-delà de celle de 2025 relève le taux des nouveaux emprunts de 0,03 point (0,02 à 0,04 selon le jeu d'hypothèses), d'après l'effet estimé en zone euro par Pamies et al. (Commission européenne, 2021). La Commission fait monter les taux plus tôt (taux à terme) : sa charge d'intérêts atteint 5,3 % du PIB en 2036, contre 4,7 % ici à point de départ identique.</li>
        <li><strong>Impôts calculés sur une assiette :</strong> le patrimoine (taxe Zucman, ISF, IFF), les impôts de production, les successions, les niches et la CSG sont chiffrés à partir de leurs assiettes publiques (ISF 2017, foyers au-delà de 100 M€, produits 2025 de la CVAE, de la CFE et de la C3S, flux hérité par fractile selon le CAE, 88,3 Md€ de niches, produit d'un point de CSG). Les comportements (évitement, rendement d'une suppression) sont des hypothèses réglables. Quand un candidat ne publie qu'un montant, les paramètres sont reconstitués à partir de ce montant : l'onglet <Renvoi vers="annonces">« Annoncé / simulé »</Renvoi> le signale.</li>
        <li><strong>Modules par levier :</strong> les mesures que plusieurs candidats proposent passent par un même module. Allègements de cotisations : 75 Md€ en 2025, répartis par tranche de salaire, avec un effet sur l'emploi tiré des élasticités du rapport Bozio-Wasmer (supprimer tous les allègements détruirait ≈ 950 000 emplois, contre 980 000 ETP dans le rapport). Assurance chômage : chiffrages du CAE (note n° 90) par levier (durée, montant, plafond, affiliation), effets de comportement compris. Emploi public : effectifs et salaires par versant de la DGAFP. Arrêts maladie : 12,1 Md€ d'indemnités journalières (DREES) et chiffrage des jours de carence des agents publics par les inspections générales. Aides aux entreprises : catégories de la commission d'enquête du Sénat (subventions, dépenses fiscales, dépenses déclassées et TVA). Collectivités : 221 Md€ de dépenses de fonctionnement et 27 Md€ de DGF (OFGL), dont une baisse n'améliore le solde que pour la part non compensée par les collectivités. Un programme devient alors une liste de réglages de ces modules, comparables d'un candidat à l'autre.</li>
        <li><strong>Retraites par génération :</strong> le modèle suit, génération par génération, l'âge de départ de chaque type d'assuré (départs anticipés, puis âge auquel la durée requise est atteinte) sous la législation en vigueur (réforme de 2023 suspendue par la LFSS 2026 : 62 ans et 9 mois et 170 trimestres pour la génération 1964, 64 ans à partir de la génération 1969, tableau 1.4 du rapport du COR de juin 2026) et sous la réforme proposée. Les âges de départ viennent des taux de retraités par âge de la DREES (21 % avant 62 ans, 55,8 % à 62 ans, 95,2 % à 67 ans), les volumes des 781 000 départs annuels et de la pension moyenne de 1 666 € (DREES). Il retrouve le chiffrage de la réforme de 2023 (≈ 18 Md€ en 2030 pour 17,7 annoncés). 11 % des assurés partent à l'âge légal avec une décote (DREES, génération 1953) : la décote, la proratisation et un éventuel plancher de trimestres pour partir à l'âge légal sont calculés pour eux. Les personnes qui partent plus tard paient des cotisations si elles sont en emploi, ou touchent d'autres prestations sinon (hypothèses réglables).</li>
        <li><strong>Prestations calculées par OpenFisca :</strong> le plafond des aides sociales par adulte est calculé hors ligne par OpenFisca-France sur des ménages tirés du recensement (Insee, RP 2021), revenus imputés, calés sur l'Insee et la DREES (détail plus bas). Pour chaque taux de plafond, on écrête le total des prestations de chaque ménage, puis le navigateur interpole entre les points. L'effet est statique : ni retour à l'emploi, ni report vers d'autres aides. Les ménages sont calés sur 32 marges : types de ménages, emploi, chômage, retraités, salariés du public, salariés au SMIC, statut d'occupation (Insee, DREES) et prestations (DREES) ; le non-recours suit les taux publiés par la DREES.</li>
        <li><strong>Lecture équitable :</strong> l'onglet <Renvoi vers="simulation">Atelier</Renvoi> affiche la part de l'effet des mesures qui vient de montants non calculés (repris de l'annonce), et le solde primaire qui stabiliserait la dette (effet « boule de neige » : quand le taux d'intérêt dépasse la croissance, la dette monte même à solde primaire nul). L'onglet <Renvoi vers="comparer">Comparer</Renvoi> permet de retirer les montants non calculés, d'ajouter les enveloppes non ventilées des candidats, ou d'afficher l'écart à la référence.</li>
        <li><strong>Vraisemblance :</strong> dans l'onglet <Renvoi vers="annonces">« Annoncé / simulé »</Renvoi>, chaque économie annoncée est rapportée à l'assiette qu'elle touche (indemnités journalières, allocations chômage, aides aux entreprises, collectivités, ou le poste de dépense visé), mesure par mesure et en cumul par programme. Au-delà de 15 % de l'assiette, l'économie est signalée « à vérifier » ; au-delà de 35 %, « peu plausible ». Ce sont des repères de lecture, pas des limites.</li>
        <li><strong>Crédibilité des chiffrages :</strong> les recettes nouvelles et les économies annoncées sont multipliées par un taux de réalisation, le même pour tous les candidats. Les baisses d'impôts et les dépenses nouvelles sont supposées certaines.</li>
      </ol>
      <h3 id="methode-limites">Limites</h3>
      <ul>
        <li>Pas d'effets d'offre de long terme : âge de départ, compétitivité, investissement.</li>
        <li>Effets par décile seulement pour l'impôt sur le revenu (micro-simulation ci-dessous) ; pas encore pour la CSG, la TVA ni les prestations.</li>
        <li>La ventilation de certaines recettes et dépenses est estimée : elle est signalée « hypothèse » dans les sources ci-dessous.</li>
        <li>Les programmes 2027 sont encore incomplets. Les sources de suivi sont hétérogènes et indiquées mesure par mesure.</li>
      </ul>

      <h2 id="methode-reference">Données de référence {BASELINE.annee}</h2>
      <div className="deux-col">
        <TablePostes titre="Recettes" postes={POSTES_RECETTES.map((p) => [LABELS_RECETTES[p], BASELINE.recettes[p]])} />
        <TablePostes titre="Dépenses (hors intérêts)" postes={POSTES_DEPENSES.map((p) => [LABELS_DEPENSES[p], BASELINE.depenses[p]])} />
      </div>
      <p>PIB {md1(BASELINE.pib)} · dette {md1(BASELINE.dette)} · intérêts {md1(BASELINE.interets)} · chômage {BASELINE.chomage} %</p>

      <h3 id="methode-sources">Sources des données</h3>
      <ul>
        {Object.entries(BASELINE.sources).map(([k, s]) => (
          <li key={k}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.titre}</a> : s.titre}</li>
        ))}
      </ul>

      <h3 id="methode-fichiers">Fichiers de données téléchargés</h3>
      <FichiersSources />

      <h2 id="methode-historique">Contrôle du moteur sur l'historique (2000-{BASELINE.annee})</h2>
      <HistoriqueMethode />

      <MicrosimMethode />
      <h2 id="methode-precalc">Prestations précalculées (OpenFisca)</h2>
      <PrecalcMethode />

      <h2 id="methode-modeles">Catalogue des modèles de mesures</h2>
      {MEASURES.map((m) => (
        <details key={m.id} id={idAncre("modele", m.id)} open={ancre === idAncre("modele", m.id) || undefined}>
          <summary><strong>{m.label}</strong> <small>({m.id}, incertitude {m.incertitude})</small></summary>
          <p>{m.description}</p>
          <ul>{m.sources.map((s, i) => <li key={i}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.titre}</a> : s.titre}</li>)}</ul>
        </details>
      ))}

      <h2 id="methode-audience">Mesure d'audience</h2>
      <p>
        Le site publié compte les visites avec GoatCounter, sans cookie et sans conserver d'adresse IP. Seul le nom de l'onglet
        consulté est envoyé, jamais le scénario ni les hypothèses choisis (la partie de l'adresse après « &amp;d= »).
      </p>
    </main>
  );
}

/** Postes de recettes ou de dépenses de l'année de base (triable). */
function TablePostes({ titre, postes }: { titre: string; postes: [string, number][] }) {
  const t = useTri<"poste" | "md">();
  return (
    <div className="table-wrap"><table>
      <thead><tr><ThTri t={t} col="poste">{titre}</ThTri><ThTri t={t} col="md">Md€</ThTri></tr></thead>
      <tbody>{t.appliquer(postes, (col, [l, v]) => (col === "poste" ? l : v)).map(([l, v]) => <tr key={l}><td>{l}</td><td>{md1(v)}</td></tr>)}</tbody>
    </table></div>
  );
}
