import { useMemo } from "react";
import { CALAGE_A_JOUR, CALAGE_IR, CIBLES_IR, IRCOM, LEGISLATION_IR, VARIANTES_BAREME } from "../../data/microsim";
import { controlesIR, type Controle } from "../../engine";
import { num } from "../format";
import { ThTri, useTri } from "./Triable";

const ecartPct = (c: Controle) => (c.publie !== 0 ? (c.simule / c.publie - 1) * 100 : 0);

function TableControles({ titre, lignes }: { titre: string; lignes: Controle[] }) {
  const t = useTri<"lib" | "publie" | "simule" | "ecart">();
  return (
    <div className="table-wrap"><table className="controles">
      <thead><tr><ThTri t={t} col="lib">{titre}</ThTri><ThTri t={t} col="publie">Publié</ThTri><ThTri t={t} col="simule">Simulé</ThTri><ThTri t={t} col="ecart">Écart</ThTri><th>Source</th></tr></thead>
      <tbody>
        {t.appliquer(lignes, (col, c) => (col === "lib" ? c.libelle : col === "publie" ? c.publie : col === "simule" ? c.simule : ecartPct(c))).map((c) => {
          const e = ecartPct(c);
          return (
            <tr key={c.libelle}>
              <td>{c.libelle}</td>
              <td>{num(c.publie, 2)} {c.unite}</td>
              <td>{num(c.simule, 2)} {c.unite}</td>
              <td>{Math.abs(e) < 0.5 ? "0" : `${e > 0 ? "+" : "−"}${num(Math.abs(e), 0)}`} %</td>
              <td><small>{c.source}</small></td>
            </tr>
          );
        })}
      </tbody>
    </table></div>
  );
}

/** Section « Micro-simulation de l'impôt sur le revenu » de l'onglet Méthode : principe, calage, contrôles, limites. */
export function MicrosimMethode() {
  const ctrl = useMemo(() => controlesIR(CALAGE_IR.population, LEGISLATION_IR, CIBLES_IR, IRCOM), []);
  const pop = CALAGE_IR.population;
  return (
    <section>
      <h2 id="methode-ir">Micro-simulation de l'impôt sur le revenu</h2>
      <p>
        La mesure « Impôt sur le revenu : barème détaillé » n'applique pas un pourcentage au produit de l'impôt. Elle recalcule
        l'impôt de {num(pop.n, 0)} types de foyers, qui représentent ensemble {num(CIBLES_IR.foyers / 1e6, 1)} millions de foyers fiscaux,
        puis applique l'écart relatif obtenu au produit de l'IR de chaque année de la projection.
      </p>
      <ol>
        <li>
          <strong>Législation</strong> (revenus {LEGISLATION_IR.annee_revenus}) exportée d'OpenFisca-France : barème, plafond du quotient
          familial, décote, abattements de 10 %, abattement des 65 ans et plus, contribution sur les hauts revenus, PFU.
          Les formules sont vérifiées par des tests sur des cas types calculés par OpenFisca.
        </li>
        <li>
          <strong>Population</strong> : 12 tranches de revenu par part (déciles D1 à D9, puis les 10 % les plus aisés en trois),
          × 40 niveaux de revenu par tranche, × 6 situations familiales, × 2 profils (revenus du travail ou du patrimoine), × 2 âges
          (moins de 65 ans, 65 ans et plus). Chaque foyer type a des salaires, des pensions, d'autres revenus au barème, des revenus
          du capital au PFU et des revenus hors barème.
        </li>
        <li>
          <strong>Calage</strong> sur les statistiques publiques : impôt par décile (DGFiP), salaires, pensions et foyers de retraités
          par tranche de revenu (IRCOM). Une seule inconnue par tranche de revenu, la part hors barème, est ajustée pour retrouver
          l'impôt publié. Le résultat est enregistré pour que la page s'ouvre vite.{" "}
          <small>({CALAGE_A_JOUR ? "Calage enregistré à jour." : "Calage enregistré périmé : recalculé au chargement."})</small>
        </li>
        <li>
          <strong>Réactions des contribuables</strong> : une part du gain d'une hausse est perdue (20 % par défaut, 50 % pour les
          revenus du capital). Ces hypothèses sont réglables dans « Détails et hypothèses » de la mesure.
        </li>
      </ol>

      <h3>Contrôles : simulé contre publié</h3>
      <div className="deux-col">
        <TableControles titre="Agrégats" lignes={ctrl.globaux} />
        <TableControles titre="Taux marginal" lignes={ctrl.tmi} />
      </div>
      <TableControles titre="Impôt net par tranche de revenu fiscal du foyer" lignes={ctrl.ircom} />
      <div className="table-wrap"><table className="controles">
        <thead><tr><th>Impôt au barème par part, calage</th>{CALAGE_IR.ecarts.map((e) => <th key={e.bande}>{e.bande}</th>)}</tr></thead>
        <tbody>
          <tr><td>Publié (€)</td>{CALAGE_IR.ecarts.map((e) => <td key={e.bande}>{num(e.cible, 0)}</td>)}</tr>
          <tr><td>Simulé (€)</td>{CALAGE_IR.ecarts.map((e) => <td key={e.bande}>{num(e.simule, 0)}</td>)}</tr>
        </tbody>
      </table></div>

      <h3>Barèmes alternatifs publiés</h3>
      <ul>
        {VARIANTES_BAREME.map((v) => (
          <li key={v.id}>
            <strong>{v.label}</strong> : {v.bareme.map((t) => `${num(t.taux * 100, 1)} %`).join(" · ")}.{" "}
            {v.source.url ? <a href={v.source.url} target="_blank" rel="noreferrer">{v.source.titre}</a> : v.source.titre}
            {v.note && <div><small>{v.note}</small></div>}
          </li>
        ))}
      </ul>

      <h3>Limites de la micro-simulation</h3>
      <ul>
        <li>Trop peu de foyers à la tranche à 41 % (voir le tableau) : une hausse de cette tranche est probablement sous-estimée.</li>
        <li>Les foyers de 30 000 à 50 000 € de revenu fiscal paient trop peu d'impôt dans le modèle, et d'autres tranches un peu trop.</li>
        <li>« 65 ans et plus » est assimilé aux foyers qui déclarent des pensions : l'abattement « âge » est surestimé.</li>
        <li>Pas de statut de veuvage, pas d'âge des enfants, pas de jeunes de moins de 30 ans : les mesures qui en dépendent restent « non simulables ».</li>
        <li>Réductions et crédits d'impôt tenus fixes ; revenus du capital au barème sans l'abattement de 40 % sur les dividendes.</li>
        <li>Deux réformes de l'IR dans un même scénario sont chiffrées chacune par rapport à la loi actuelle : leur interaction n'est pas comptée.</li>
        <li>Population figée en 2024 : seul l'écart relatif est projeté, pas de déformation des revenus dans le temps.</li>
      </ul>
    </section>
  );
}
