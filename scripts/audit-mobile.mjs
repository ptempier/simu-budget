// Audit mobile : captures et mesures (débordements, cibles tactiles, textes < 12 px) de chaque onglet,
// en profil Pixel 7 (Chromium) et iPhone 14 (WebKit). Site servi sur http://127.0.0.1:8199/ (dossier dist).
// Lancement : image mcr.microsoft.com/playwright:v1.66.0-noble, --network host --ipc=host, dossier de travail monté sur /s
// (npm i playwright@1.66.0 en root dans ce dossier) ; écrit /s/mobile/*.png et le rapport JSON sur la sortie standard.
import { chromium, webkit, devices } from "playwright";
const ONGLETS = ["synthese","simulation","comparer","annonces","menages","population","depenses","chiffrages","hypotheses","methode","verifications"];
const PROFILS = [["android", chromium, devices["Pixel 7"]], ["iphone", webkit, devices["iPhone 14"]]];
const rapport = {};
for (const [nom, moteur, dev] of PROFILS) {
  const b = await moteur.launch(); const ctx = await b.newContext({ ...dev });
  const p = await ctx.newPage();
  const erreurs = []; p.on("pageerror", (e) => erreurs.push(String(e).slice(0, 200)));
  await p.goto("http://127.0.0.1:8199/", { waitUntil: "networkidle" });
  await p.locator("select").first().selectOption("lfi-2027"); await p.waitForTimeout(800);
  for (const o of ONGLETS) {
    await p.evaluate((o) => { const h = location.hash.replace(/o=[a-z]+/, "o=" + o); location.hash = h.includes("o=") ? h : "#o=" + o; }, o);
    await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(1500);
    const m = await p.evaluate(() => {
      const W = window.innerWidth; const sel = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/).slice(0,2).join(".") : "");
      const scrollable = (e) => { for (let x = e.parentElement; x; x = x.parentElement) { const s = getComputedStyle(x); if (/(auto|scroll|hidden)/.test(s.overflowX) && x.scrollWidth > x.clientWidth + 1) return true; } return false; };
      const deborde = []; const petits = []; let minuscules = 0;
      for (const e of document.querySelectorAll("body *")) {
        const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
        if (r.right > W + 1 && !scrollable(e) && deborde.length < 400) deborde.push(sel(e) + " →" + Math.round(r.right));
        if (/^(BUTTON|A|SELECT|INPUT)$/.test(e.tagName) && (r.height < 32) ) petits.push(sel(e) + " " + Math.round(r.width) + "x" + Math.round(r.height));
        if (e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) minuscules++;
      }
      const tables = [...document.querySelectorAll("table")].filter((t) => t.getBoundingClientRect().width > W).length;
      return { largeurPage: document.documentElement.scrollWidth, ecran: W, hauteur: document.documentElement.scrollHeight,
        debordements: [...new Set(deborde)].slice(0, 12), nbDebordements: deborde.length, ciblesPetites: petits.length, exemplesPetits: [...new Set(petits)].slice(0, 6), textesSous12px: minuscules, tablesPlusLargesQueEcran: tables };
    });
    rapport[`${nom}/${o}`] = m;
    await p.screenshot({ path: `/s/mobile/${nom}-${o}-ecran.png` });
    await p.screenshot({ path: `/s/mobile/${nom}-${o}-page.png`, fullPage: true, clip: { x: 0, y: 0, width: dev.viewport.width, height: Math.min(m.hauteur, 5000) } });
  }
  rapport[`${nom}/erreursJS`] = erreurs;
  await b.close();
}
console.log(JSON.stringify(rapport, null, 1));
