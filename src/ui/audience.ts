/**
 * Mesure d'audience (GoatCounter : sans cookie, sans adresse IP conservée).
 * Active seulement sur le site publié (*.github.io), pas en local.
 * N'envoie que le nom de l'onglet : le reste de l'adresse (#…&d=…) contient le scénario de l'utilisateur.
 */
const COMPTEUR = "https://simu-budget.goatcounter.com/count";

type GoatCounter = { count?: (v: { path: string; title?: string }) => void };
const enAttente: string[] = [];
let chargement = false;

function envoyer(path: string) {
  (window as unknown as { goatcounter?: GoatCounter }).goatcounter?.count?.({ path, title: path.slice(1) });
}

function charger() {
  if (chargement) return;
  chargement = true;
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://gc.zgo.at/count.js";
  s.dataset.goatcounter = COMPTEUR;
  s.dataset.goatcounterSettings = JSON.stringify({ no_onload: true });
  s.onload = () => enAttente.splice(0).forEach(envoyer);
  document.head.appendChild(s);
}

export function compterOnglet(onglet: string) {
  if (!window.location.hostname.endsWith("github.io")) return;
  const path = `/${onglet}`;
  if ((window as unknown as { goatcounter?: GoatCounter }).goatcounter?.count) envoyer(path);
  else { enAttente.push(path); charger(); }
}
