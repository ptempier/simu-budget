import manifeste from "../../../sources/manifeste.json";

/** Entrée du manifeste des téléchargements (scripts/sources_commun.py). */
interface Fichier { url: string; date: string; octets: number; sha256: string; note?: string }

/** Producteur affiché selon le site d'où vient le fichier ; un site absent de la liste est affiché tel quel. */
const PRODUCTEURS: [string, string][] = [
  ["insee.fr", "Insee"],
  ["ofgl.fr", "OFGL (finances locales)"],
  ["ec.europa.eu", "Eurostat"],
  ["impots.gouv.fr", "DGFiP"],
  ["data.economie.gouv.fr", "Ministère de l'Économie (data.economie.gouv.fr)"],
  ["data.gouv.fr", "data.gouv.fr"],
  ["drees.solidarites-sante.gouv.fr", "DREES"],
  ["senat.fr", "Sénat"],
  ["assemblee-nationale.fr", "Assemblée nationale"],
  ["gleif.org", "GLEIF"],
  ["urssaf.fr", "Urssaf"],
  ["statistiques.developpement-durable.gouv.fr", "SDES (ministère de la Transition écologique)"],
  ["cae-eco.fr", "Conseil d'analyse économique"],
  ["caf.fr", "CNAF"],
  ["inpi.fr", "INPI"],
  ["unedic.org", "Unédic"],
];

function hote(url: string): string {
  const m = /^https?:\/\/([^/?#\s]+)/.exec(url) ?? /^([a-z0-9.-]+\.[a-z]+)/i.exec(url);
  return m ? m[1].replace(/^www\./, "") : url;
}

export function producteur(url: string): string {
  const h = hote(url);
  return PRODUCTEURS.find(([site]) => h === site || h.endsWith("." + site))?.[1] ?? h;
}

function taille(o: number): string {
  if (o >= 1e9) return `${(o / 1e9).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Go`;
  if (o >= 1e6) return `${(o / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
  if (o >= 1e3) return `${Math.round(o / 1e3).toLocaleString("fr-FR")} Ko`;
  return `${o} o`;
}

/** Fichiers et réponses d'API lus par les scripts d'import, regroupés par producteur. */
export function FichiersSources() {
  const fichiers = Object.entries(manifeste as Record<string, Fichier>);
  const groupes = new Map<string, [string, Fichier][]>();
  for (const e of fichiers) {
    const p = producteur(e[1].url);
    groupes.set(p, [...(groupes.get(p) ?? []), e]);
  }
  const ordre = [...groupes.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "fr"));
  return (
    <>
      <p>
        Chaque fichier téléchargé ou appel d'API fait par les scripts d'import est inscrit dans le manifeste du dépôt
        (<code>sources/manifeste.json</code>) : adresse, date de lecture, taille et empreinte SHA-256. L'empreinte permet de
        savoir si un producteur a modifié son fichier depuis. {fichiers.length} fichiers, {groupes.size} producteurs. Les données
        des comptes annuels de l'INPI ne sont pas publiées ici, seuls des agrégats en sont tirés.
      </p>
      {ordre.map(([p, liste]) => (
        <details key={p}>
          <summary><strong>{p}</strong> <small>({liste.length} fichier{liste.length > 1 ? "s" : ""})</small></summary>
          <div className="table-wrap"><table>
            <thead><tr><th>Fichier</th><th>Lu le</th><th>Taille</th><th>Empreinte SHA-256</th></tr></thead>
            <tbody>
              {liste.sort((a, b) => a[0].localeCompare(b[0])).map(([cle, f]) => (
                <tr key={cle}>
                  <td>
                    {/^https?:\/\/\S+$/.test(f.url) ? <a href={f.url} target="_blank" rel="noreferrer">{cle}</a> : <>{cle} <small>({f.url})</small></>}
                    {f.note && <><br /><small>{f.note}</small></>}
                  </td>
                  <td>{f.date}</td>
                  <td>{taille(f.octets)}</td>
                  <td><code title={f.sha256}>{f.sha256.slice(0, 12)}…</code></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </details>
      ))}
    </>
  );
}
