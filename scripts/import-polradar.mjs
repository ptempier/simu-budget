// Importe les chiffrages annoncés des programmes depuis l'API publique de Polradar (ODbL 1.0).
// Usage : docker compose --profile tools run --rm import-polradar
// Produit un instantané daté : src/data/polradar/budgets.json (relu ensuite par les tests zod).
import { writeFileSync } from "node:fs";

const API = "https://polradar.fr/api/v1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path) {
  for (let essai = 1; essai <= 3; essai++) {
    const r = await fetch(API + path, { headers: { "User-Agent": "simu-budget-import/0.1" } });
    if (r.ok) return (await r.json()).donnees;
    console.warn(`${path} → HTTP ${r.status}, essai ${essai}`);
    await sleep(2000 * essai);
  }
  throw new Error(`Échec ${path}`);
}

const candidats = (await get("/candidats")).candidatures.map((c) => ({
  id: c.id, nom: c.nom, organisation: c.organisation, statut: c.statut, url: c.url,
}));

const ids = [];
for (let offset = 0; ; offset += 15) {
  const page = await get(`/donnees/budgets?offset=${offset}`);
  ids.push(...page.publications.map((p) => p.id));
  if (page.suivant == null || ids.length >= page.total) break;
  await sleep(300);
}

const budgets = [];
for (const id of ids) {
  const d = await get(`/donnees/budgets/${encodeURIComponent(id)}`);
  const p = d.publication;
  budgets.push({
    id: p.id,
    candidat: p.dossier,
    label: p.label,
    nature: p.kind,
    euros: p.euros,
    periode: p.period,
    horizon: p.horizon ?? null,
    perimetre: p.publicScope ?? null,
    hypotheses: p.assumptions ?? null,
    statut: p.status,
    origine: p.origin,
    estimateur: p.estimator ?? null,
    approximatif: !!p.approximate,
    citation: p.locator ?? null,
    revuLe: p.reviewedOn ?? null,
    source: d.source ? { titre: d.source.title, url: d.source.url ?? undefined, publie: d.source.published ?? null } : null,
  });
  await sleep(250);
}

const out = {
  importeLe: new Date().toISOString().slice(0, 10),
  licence: "ODbL 1.0 — base Polradar (https://polradar.fr/donnees/). Les documents cités gardent les conditions de leur producteur.",
  source: "https://polradar.fr/budget-programmes/",
  candidats,
  budgets,
};
writeFileSync("src/data/polradar/budgets.json", JSON.stringify(out, null, 1) + "\n");
console.log(`${budgets.length} chiffrages, ${candidats.length} candidatures → src/data/polradar/budgets.json`);
