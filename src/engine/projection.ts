import type {
  Baseline,
  Points,
  Effects,
  Hypotheses,
  Montants,
  Plafonnement,
  PosteDepense,
  PosteRecette,
  Projection,
  Scenario,
  Services,
  YearContext,
  YearResult,
} from "./types";
import { POSTES_DEPENSES, POSTES_RECETTES } from "./types";
import { getMeasure, resolveParams } from "./registry";
import { INSTRUMENTS, multiplicateur, type Instrument } from "./multiplicateurs";
import { effetMenages } from "./menages";
import { INFLATION_TAUX } from "./hypotheses";

export const HORIZON_MAX = 30;

function interpoler(points: { annee: number; valeur: number }[], annee: number): number {
  const pts = [...points].sort((a, b) => a.annee - b.annee);
  if (annee <= pts[0].annee) return pts[0].valeur;
  for (let i = 1; i < pts.length; i++) {
    if (annee <= pts[i].annee) {
      const a = pts[i - 1];
      const b = pts[i];
      return a.valeur + ((b.valeur - a.valeur) * (annee - a.annee)) / (b.annee - a.annee);
    }
  }
  return pts[pts.length - 1].valeur;
}

function zeros<K extends string>(keys: readonly K[]): Montants<K> {
  return Object.fromEntries(keys.map((k) => [k, 0])) as Montants<K>;
}

const somme = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

/** Effet net d'une mesure sur le solde (Md€) : >0 améliore le solde. */
export function effetNet(e: Effects): number {
  return somme(e.recettes ?? {}) - somme(e.depenses ?? {});
}

/** Postes de dépense sans montant propre dans la référence : leurs effets portent en réalité sur « autres ». */
const GROUPE_DEPENSE: Partial<Record<PosteDepense, PosteDepense>> = { social: "autres", fonctionPublique: "autres" };

/**
 * Plafonne les baisses cumulées de chaque poste à son montant (référence de l'année plus les hausses décidées) :
 * un poste ne passe jamais sous zéro. Les baisses d'un poste en dépassement sont toutes réduites au même prorata,
 * et les mesures concernées sont signalées.
 */
export function plafonner(
  items: { uid: string; e: Effects }[],
  baseRecettes: Montants<PosteRecette>,
  baseDepenses: Montants<PosteDepense>,
): { effets: Effects[]; plafonnements: Plafonnement[] } {
  type Cle = string; // "recette:tva", "depense:autres"…
  const cle = (nature: "recette" | "depense", p: string) =>
    `${nature}:${nature === "depense" ? (GROUPE_DEPENSE[p as PosteDepense] ?? p) : p}`;
  const groupes = new Map<Cle, { base: number; hausses: number; baisses: number; uids: Set<string> }>();
  const groupe = (c: Cle) => {
    let g = groupes.get(c);
    if (!g) {
      const [nature, poste] = c.split(":");
      const base = nature === "recette" ? baseRecettes[poste as PosteRecette] : baseDepenses[poste as PosteDepense];
      groupes.set(c, (g = { base: base ?? 0, hausses: 0, baisses: 0, uids: new Set() }));
    }
    return g;
  };
  for (const { uid, e } of items) {
    for (const [nature, montants] of [["recette", e.recettes], ["depense", e.depenses]] as const) {
      for (const [p, v] of Object.entries(montants ?? {})) {
        const g = groupe(cle(nature, p));
        if (v > 0) g.hausses += v;
        else if (v < 0) { g.baisses -= v; g.uids.add(uid); }
      }
    }
  }
  const facteur = new Map<Cle, number>();
  const plafonnements: Plafonnement[] = [];
  for (const [c, g] of groupes) {
    const disponible = g.base + g.hausses;
    if (g.baisses > disponible + 1e-9) {
      facteur.set(c, Math.max(0, disponible) / g.baisses);
      const [nature, poste] = c.split(":");
      plafonnements.push({ nature: nature as "recette" | "depense", poste, montant: disponible, baisseDemandee: g.baisses, uids: [...g.uids] });
    }
  }
  if (!facteur.size) return { effets: items.map((x) => x.e), plafonnements };
  const reduire = (nature: "recette" | "depense", m?: Partial<Record<string, number>>) =>
    m && Object.fromEntries(Object.entries(m).map(([p, v]) => [p, v !== undefined && v < 0 ? v * (facteur.get(cle(nature, p)) ?? 1) : v]));
  const effets = items.map(({ e }) => ({ ...e, recettes: reduire("recette", e.recettes), depenses: reduire("depense", e.depenses) }) as Effects);
  return { effets, plafonnements };
}

/**
 * Échelle nominale de l'année `annee` : PIB potentiel nominal rapporté à celui de l'année de base (croissance potentielle,
 * ajustement des hypothèses et inflation). C'est l'indexation des montants exprimés en euros de l'année de base (`ctx.scale`).
 * Avant l'année de base : 1 (les montants en euros antérieurs ne sont pas convertis).
 */
export function echelleNominale(baseline: Baseline, hyp: Hypotheses, annee: number): number {
  const traj = baseline.trajectoire;
  let e = 1;
  for (let a = baseline.annee + 1; a <= annee; a++) {
    const gPot = interpoler(traj.croissancePotentielle, a) / 100 + hyp.ajustementCroissance / 100;
    const piAn = traj.inflation ? interpoler(traj.inflation, a) / 100 : hyp.inflation / 100;
    e *= (1 + gPot) * (1 + piAn);
  }
  return e;
}

/**
 * Projection annuelle. Fonction PURE : mêmes entrées ⇒ mêmes sorties.
 * L'année de base (baseline.annee) est restituée telle quelle, puis on projette sur `horizon` années.
 */
export function project(baseline: Baseline, scenario: Scenario, horizon = HORIZON_MAX, services: Services = {}): Projection {
  const hyp: Hypotheses = scenario.hyp;
  const pi = hyp.inflation / 100;
  const traj = baseline.trajectoire;
  const echelles = new Map<number, number>();
  const echelleDe = (a: number) => {
    if (!echelles.has(a)) echelles.set(a, echelleNominale(baseline, hyp, a));
    return echelles.get(a)!;
  };
  /** Années connues : budget voté (prevision) et, pour le rejeu de l'historique, soldes observés (previsions). */
  const previsions = [...(traj.previsions ?? []), ...(traj.prevision ? [traj.prevision] : [])];
  const previsionDe = (annee: number) => previsions.find((p) => p.annee === annee);
  /** Variation d'un poste lié à l'âge (% du PIB) depuis l'année de base. */
  const varAge = (pts: Points, annee: number) => (interpoler(pts, annee) - interpoler(pts, baseline.annee)) / 100;
  const actives = scenario.mesures
    .filter((m) => m.enabled)
    .map((m) => {
      const def = getMeasure(m.template);
      const params = resolveParams(m);
      const choisi = params.instrument as Instrument | undefined;
      const instrument: Instrument = choisi && INSTRUMENTS.includes(choisi) ? choisi : (def.instrument ?? "demande");
      return { inst: m, def, params, instrument };
    });
  /** Impulsion de chaque instrument (part du PIB tendanciel, >0 = expansion), année par année depuis la base. */
  const impulsions: Record<Instrument, number[]> = { demande: [0], offre: [0], investissement: [0], structurel: [0] };

  const recettesBase = somme(baseline.recettes);
  const depensesBase = somme(baseline.depenses);
  const solde0 = recettesBase - depensesBase - baseline.interets;
  /** Dette de l'année de base (% du PIB) : point de départ de la prime de risque. */
  const dettePctBase = (baseline.dette / baseline.pib) * 100;
  const annees: YearResult[] = [
    {
      annee: baseline.annee,
      pib: baseline.pib,
      pibTendanciel: baseline.pib,
      echelle: 1,
      ecartPib: 0,
      recettes: recettesBase,
      depensesPrimaires: depensesBase,
      interets: baseline.interets,
      solde: solde0,
      dette: baseline.dette,
      stockFlux: 0,
      tauxApparent: baseline.interets / baseline.dettePrecedente,
      tauxPorteur: baseline.interets / baseline.dettePrecedente,
      chomage: baseline.chomage,
      deficitPct: (-solde0 / baseline.pib) * 100,
      dettePct: (baseline.dette / baseline.pib) * 100,
      recettesPct: (recettesBase / baseline.pib) * 100,
      depensesPct: ((depensesBase + baseline.interets) / baseline.pib) * 100,
      detailRecettes: { ...baseline.recettes },
      detailDepenses: { ...baseline.depenses },
      effetMesures: {},
      plafonnements: [],
      menages: { revenuDirect: 0, taxesConso: 0, nonAttribue: 0, indicePrix: 1, parMesure: {} },
    },
  ];

  // PIB potentiel : la base est le PIB observé corrigé de l'écart de production de l'année de base.
  const og0 = interpoler(traj.ecartProduction, baseline.annee) / 100;
  const pibPot0 = baseline.pib / (1 + og0);
  let pibPot = pibPot0;
  /** Calage sur l'année prévue (budget voté), en part du PIB, appliqué ensuite chaque année. */
  let calage = 0;
  for (let i = 1; i <= horizon; i++) {
    const prev = annees[i - 1];
    const annee = baseline.annee + i;
    const gPot = interpoler(traj.croissancePotentielle, annee) / 100 + hyp.ajustementCroissance / 100;
    const piAn = traj.inflation ? interpoler(traj.inflation, annee) / 100 : pi;
    pibPot = pibPot * (1 + gPot) * (1 + piAn);
    const prevision = previsionDe(annee);
    const ogRef = interpoler(traj.ecartProduction, annee) / 100;
    /** PIB de référence (avant effets des mesures) : potentiel × (1 + écart de production qui se referme). */
    const pibTend = pibPot * (1 + ogRef);
    // Les dépenses suivent le PIB potentiel, les recettes le PIB effectif (stabilisateurs automatiques).
    const scale = pibPot / pibPot0;
    const scaleRecettes = pibTend / baseline.pib;

    // Référence de l'année (politique inchangée)
    const baseRecettes = zeros(POSTES_RECETTES);
    for (const p of POSTES_RECETTES) baseRecettes[p] = baseline.recettes[p] * scaleRecettes;
    baseRecettes.autresImpots += calage * pibTend;
    const baseDepenses = zeros(POSTES_DEPENSES);
    for (const p of POSTES_DEPENSES) baseDepenses[p] = baseline.depenses[p] * scale;
    const pibPotBase = pibPot / (1 + og0); // PIB potentiel ramené à la convention « % du PIB de l'année de base »
    baseDepenses.retraites = (pibPotBase * interpoler(baseline.retraitesPctPib, annee)) / 100;
    // Vieillissement hors retraites (Ageing Report 2024) : santé, dépendance et éducation.
    baseDepenses.sante += pibPotBase * varAge(traj.santePctPib, annee);
    baseDepenses.autres += pibPotBase * (varAge(traj.dependancePctPib, annee) + varAge(traj.educationPctPib, annee));
    // Chômage de référence : suit la fermeture de l'écart de production (loi d'Okun).
    const chomageRef = baseline.chomage - hyp.okun * (ogRef - og0) * 100;
    baseDepenses.chomage += (chomageRef - baseline.chomage) * hyp.coutPointChomage * scale;
    if (prevision) {
      const primaire = somme(baseRecettes) - somme(baseDepenses);
      const ecart = (prevision.soldePrimairePct / 100) * pibTend - primaire;
      calage += ecart / pibTend; // le calage des années connues précédentes est déjà dans « primaire »
      baseRecettes.autresImpots += ecart;
    }

    // Effets directs des mesures
    const k = annee - hyp.anneeDebut;
    const dRec = zeros<PosteRecette>(POSTES_RECETTES);
    const dDep = zeros<PosteDepense>(POSTES_DEPENSES);
    let dChomage = 0;
    let detteAnnulee = 0;
    let detteSansInteret = 0;
    let primeMesures = 0;
    let detteConsolidee = 0;
    const niveau: Record<Instrument, number> = { demande: 0, offre: 0, investissement: 0, structurel: 0 };
    const effetMesures: Record<string, number> = {};
    let plafonnements: Plafonnement[] = [];
    const menages: YearResult["menages"] = { revenuDirect: 0, taxesConso: 0, nonAttribue: 0, indicePrix: prev.menages.indicePrix * (1 + piAn), parMesure: {} };
    if (k >= 0) {
      const ctx: YearContext = { annee, k, scale, inflation: piAn, hyp, baseRecettes, baseDepenses, services, echelleDe, dettePrecedente: prev.dette, tauxApparentPrecedent: prev.tauxPorteur };
      const effets = actives.map((a) => ({ ...a, e: a.def.apply(a.params, ctx) }));
      // Aucun poste ne peut passer sous zéro : les baisses cumulées sont réduites au prorata, et signalées.
      const r = plafonner(effets.map((x) => ({ uid: x.inst.uid, e: x.e })), baseRecettes, baseDepenses);
      plafonnements = r.plafonnements;
      for (const [j, { inst, instrument }] of effets.entries()) {
        const e = r.effets[j];
        niveau[instrument] += (somme(e.depenses ?? {}) - somme(e.recettes ?? {})) / pibTend;
        for (const [p, v] of Object.entries(e.recettes ?? {})) dRec[p as PosteRecette] += v;
        for (const [p, v] of Object.entries(e.depenses ?? {})) dDep[p as PosteDepense] += v;
        dChomage += e.chomagePts ?? 0;
        detteAnnulee += e.dette?.annulee ?? 0;
        detteSansInteret += e.dette?.sansInteret ?? 0;
        primeMesures += e.dette?.primeRisque ?? 0;
        detteConsolidee += e.dette?.consolidee ?? 0;
        effetMesures[inst.uid] = effetNet(e);
        const em = effetMenages(inst.template, effets[j].params, e, baseline.menages);
        menages.revenuDirect += em.revenu;
        menages.taxesConso += em.taxesConso;
        menages.nonAttribue += em.nonAttribue;
        if (em.revenu || em.taxesConso || em.nonAttribue) menages.parMesure[inst.uid] = em;
      }
    }

    // Rétroactions macro (OFCE) : chaque nouvelle impulsion (variation du niveau des mesures) agit sur le PIB
    // pendant les années suivantes avec le multiplicateur dynamique de son instrument.
    for (const ins of INSTRUMENTS) impulsions[ins].push(niveau[ins]);
    let ecartPib = 0;
    if (hyp.macroActif) {
      for (const ins of INSTRUMENTS) {
        const L = impulsions[ins];
        for (let s = 1; s <= i; s++) {
          const delta = L[s] - L[s - 1];
          if (delta === 0) continue;
          // Le multiplicateur d'une impulsion dépend du cycle l'année où elle a lieu : écart de production de la référence
          // (qui se referme en 2030), plus la sous-activité supplémentaire choisie dans les hypothèses.
          const og = interpoler(traj.ecartProduction, baseline.annee + s) + hyp.ecartProduction;
          ecartPib += multiplicateur(ins, og, i - s) * delta;
        }
      }
      ecartPib *= hyp.multiplicateurEchelle;
    }
    const pib = pibTend * (1 + ecartPib);

    const chomage = Math.max(2, chomageRef - hyp.okun * ecartPib * 100 + dChomage);
    const dIndemnisation = (chomage - chomageRef) * hyp.coutPointChomage * scale;

    const detailRecettes = zeros(POSTES_RECETTES);
    for (const p of POSTES_RECETTES) detailRecettes[p] = (baseRecettes[p] + dRec[p]) * (1 + ecartPib);
    const detailDepenses = zeros(POSTES_DEPENSES);
    for (const p of POSTES_DEPENSES) detailDepenses[p] = baseDepenses[p] + dDep[p];
    detailDepenses.chomage += dIndemnisation;

    // Charge d'intérêts : le taux apparent converge vers le taux de marché au rythme du renouvellement de la dette et des nouveaux emprunts
    /** Part de la dette émise au taux de marché : renouvellement des titres échus et dette nouvelle de l'an passé. */
    const partRefinancee = (j: number) => {
      const nouvelle = j >= 2 ? Math.max(0, annees[j - 1].dette - annees[j - 2].dette) / annees[j - 1].dette : 0;
      return Math.min(1, 1 / hyp.maturiteMoyenne + nouvelle);
    };
    // Taux des nouvelles émissions : converge linéairement vers le taux de long terme (convention de la Commission).
    const avancement = Math.min(1, Math.max(0, (annee - baseline.annee - 1) / (traj.anneeTauxLongTerme - baseline.annee - 1)));
    // Effet de Fisher : les taux saisis supposent une inflation de INFLATION_TAUX % ; un écart d'inflation passe
    // entièrement aux nouvelles émissions, puis au taux apparent au rythme du refinancement.
    const tauxMarche = traj.tauxMarche
      ? interpoler(traj.tauxMarche, annee)
      : hyp.tauxMarginal + (hyp.tauxLongTerme - hyp.tauxMarginal) * avancement + (piAn * 100 - INFLATION_TAUX);
    // Prime de risque : au-delà de la dette de l'année de base (déjà rémunérée par les taux de marché saisis) plus l'écart choisi.
    // Une dette annulée à la Banque de France reste une perte du secteur public : elle compte toujours pour cette prime.
    const prime = hyp.sensibiliteTauxDette * Math.max(0, prev.dettePct + (detteConsolidee / prev.pib) * 100 - (dettePctBase + hyp.ecartSeuilDette));
    const tauxMarginal = (tauxMarche + prime + primeMesures) / 100;
    const tauxPorteur =
      prevision?.interetsPct !== undefined
        ? (prevision.interetsPct / 100) * pibTend / prev.dette
        : prev.tauxPorteur + (tauxMarginal - prev.tauxPorteur) * partRefinancee(i);
    // Dette annulée en début d'année et dette sans intérêt (conversion à taux nul) : les intérêts ne portent que sur le reste.
    const detteDebut = Math.max(0, prev.dette - detteAnnulee);
    const interets = tauxPorteur * Math.max(0, detteDebut - detteSansInteret);
    const tauxApparent = prev.dette > 0 ? interets / prev.dette : tauxPorteur;

    const recettes = somme(detailRecettes);
    const depensesPrimaires = somme(detailDepenses);
    const solde = recettes - depensesPrimaires - interets;
    // Une annulation de dette passe par l'ajustement stock-flux : elle réduit la dette sans être un excédent.
    const stockFlux = (prevision ? (prevision.ajustementStockFluxPct / 100) * pib : 0) - (prev.dette - detteDebut);
    const dette = prev.dette - solde + stockFlux;

    annees.push({
      annee,
      pib,
      pibTendanciel: pibTend,
      echelle: scale,
      ecartPib,
      recettes,
      depensesPrimaires,
      interets,
      solde,
      dette,
      stockFlux,
      tauxApparent,
      tauxPorteur,
      chomage,
      deficitPct: (-solde / pib) * 100,
      dettePct: (dette / pib) * 100,
      recettesPct: (recettes / pib) * 100,
      depensesPct: ((depensesPrimaires + interets) / pib) * 100,
      detailRecettes,
      detailDepenses,
      effetMesures,
      plafonnements,
      menages,
    });
  }
  return { annees };
}

/** Effet marginal d'une mesure sur la dette (pt de PIB) à une année donnée : scénario − scénario sans la mesure. */
export function effetMarginalDette(baseline: Baseline, scenario: Scenario, uid: string, annee: number, services: Services = {}): number {
  const avec = project(baseline, scenario, HORIZON_MAX, services);
  const sans = project(baseline, {
    ...scenario,
    mesures: scenario.mesures.map((m) => (m.uid === uid ? { ...m, enabled: false } : m)),
  }, HORIZON_MAX, services);
  const a = avec.annees.find((y) => y.annee === annee);
  const s = sans.annees.find((y) => y.annee === annee);
  if (!a || !s) return 0;
  return a.dettePct - s.dettePct;
}
