// État de l'interface : réducteur pur, sérialisable dans l'URL.
import type { Hypotheses, MeasureInstance, ParamValue, Params } from "../engine";
import { PRESETS, getMeasure, type PresetId } from "../engine";
import { PROGRAMMES } from "../data";

export const HORIZONS = [5, 10, 15, 20, 25, 30] as const;

export interface UiState {
  programmeId: string;
  mesures: MeasureInstance[];
  origin: Record<string, Params>; // paramètres d'origine (programme ou création), pour « revenir au programme »
  presetId: PresetId | "perso";
  hyp: Hypotheses;
  horizon: number;
}

export type Action =
  | { type: "programme"; id: string }
  | { type: "toggle"; uid: string }
  | { type: "param"; uid: string; id: string; value: ParamValue }
  | { type: "reset"; uid: string }
  | { type: "remove"; uid: string }
  | { type: "add"; mesure: MeasureInstance }
  | { type: "preset"; id: PresetId }
  | { type: "hyp"; key: keyof Hypotheses; value: number | boolean }
  | { type: "horizon"; value: number }
  | { type: "load"; state: UiState };

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function depuisProgramme(id: string): Pick<UiState, "programmeId" | "mesures" | "origin"> {
  const p = PROGRAMMES.find((x) => x.id === id) ?? PROGRAMMES[0];
  const mesures = clone(p.mesures);
  return { programmeId: p.id, mesures, origin: Object.fromEntries(mesures.map((m) => [m.uid, { ...m.params }])) };
}

export function initialState(): UiState {
  return { ...depuisProgramme("reference"), presetId: "central", hyp: { ...PRESETS.central }, horizon: 10 };
}

const maj = (s: UiState, uid: string, f: (m: MeasureInstance) => MeasureInstance): UiState => ({
  ...s,
  mesures: s.mesures.map((m) => (m.uid === uid ? f(m) : m)),
});

export function reducer(s: UiState, a: Action): UiState {
  switch (a.type) {
    case "programme":
      return { ...s, ...depuisProgramme(a.id) };
    case "toggle":
      return maj(s, a.uid, (m) => ({ ...m, enabled: !m.enabled }));
    case "param":
      return maj(s, a.uid, (m) => ({ ...m, params: { ...m.params, [a.id]: a.value } }));
    case "reset":
      return maj(s, a.uid, (m) => ({ ...m, params: { ...(s.origin[a.uid] ?? {}) } }));
    case "remove": {
      const { [a.uid]: _, ...origin } = s.origin;
      return { ...s, mesures: s.mesures.filter((m) => m.uid !== a.uid), origin };
    }
    case "add":
      return { ...s, mesures: [...s.mesures, a.mesure], origin: { ...s.origin, [a.mesure.uid]: { ...a.mesure.params } } };
    case "preset":
      return { ...s, presetId: a.id, hyp: { ...PRESETS[a.id] } };
    case "hyp":
      return { ...s, presetId: "perso", hyp: { ...s.hyp, [a.key]: a.value } };
    case "horizon":
      return { ...s, horizon: a.value };
    case "load":
      return a.state;
  }
}

/** Mesure utilisable : modèle connu du registre (un lien ancien peut citer un modèle renommé ou retiré). */
function modeleConnu(m: MeasureInstance): boolean {
  try {
    getMeasure(m.template);
    return true;
  } catch {
    return false;
  }
}

function base64url(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function depuisBase64url(code: string): string {
  const b64 = code.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Format compact (#d=…) : programme + écarts seulement. */
interface Partage {
  p: string; // programme
  h: number; // horizon
  ps: UiState["presetId"];
  hy?: Partial<Hypotheses>; // hypothèses différentes du préréglage (ou du central si « perso »)
  m?: Record<string, { e?: boolean; p?: Params }>; // mesures du programme modifiées : activation, paramètres changés
  x?: string[]; // mesures du programme retirées
  a?: { m: MeasureInstance; o: Params }[]; // mesures ajoutées, avec leurs paramètres d'origine
}

const egal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function encodeState(s: UiState): string {
  const base = depuisProgramme(s.programmeId);
  const parUid = new Map(base.mesures.map((m) => [m.uid, m]));
  const ref = PRESETS[s.presetId === "perso" ? "central" : s.presetId];
  const d: Partage = { p: s.programmeId, h: s.horizon, ps: s.presetId };
  const hy = Object.fromEntries(Object.entries(s.hyp).filter(([k, v]) => !egal(v, ref[k as keyof Hypotheses])));
  if (Object.keys(hy).length) d.hy = hy as Partial<Hypotheses>;
  for (const m of s.mesures) {
    const b = parUid.get(m.uid);
    if (!b) {
      (d.a ??= []).push({ m, o: s.origin[m.uid] ?? {} });
      continue;
    }
    const diff: { e?: boolean; p?: Params } = {};
    if (m.enabled !== b.enabled) diff.e = m.enabled;
    const p = Object.fromEntries(Object.entries(m.params).filter(([k, v]) => !egal(v, b.params[k])));
    if (Object.keys(p).length) diff.p = p;
    if (diff.e !== undefined || diff.p) (d.m ??= {})[m.uid] = diff;
  }
  const presents = new Set(s.mesures.map((m) => m.uid));
  const retirees = base.mesures.filter((m) => !presents.has(m.uid)).map((m) => m.uid);
  if (retirees.length) d.x = retirees;
  return base64url(JSON.stringify(d));
}

export function decodeState(code: string): UiState | null {
  try {
    const d = JSON.parse(depuisBase64url(code)) as Partage;
    if (typeof d.p !== "string") return null;
    const base = depuisProgramme(d.p);
    const ps = d.ps && (d.ps === "perso" || d.ps in PRESETS) ? d.ps : "central";
    const defaut = PRESETS[ps === "perso" ? "central" : ps];
    // Les hypothèses qui n'existent plus (anciens liens) sont ignorées.
    const hy = Object.fromEntries(Object.entries(d.hy ?? {}).filter(([k]) => k in defaut));
    const hyp = { ...defaut, ...hy };
    const retirees = new Set(d.x ?? []);
    const mesures = base.mesures
      .filter((m) => !retirees.has(m.uid))
      .map((m) => {
        const diff = d.m?.[m.uid];
        return diff ? { ...m, enabled: diff.e ?? m.enabled, params: { ...m.params, ...(diff.p ?? {}) } } : m;
      });
    const origin = Object.fromEntries(Object.entries(base.origin).filter(([uid]) => !retirees.has(uid)));
    for (const { m, o } of d.a ?? []) {
      if (!modeleConnu(m) || mesures.some((x) => x.uid === m.uid)) continue;
      mesures.push(m);
      origin[m.uid] = o;
    }
    return { programmeId: base.programmeId, mesures, origin, presetId: ps, hyp, horizon: HORIZONS.includes(d.h as never) ? d.h : 10 };
  } catch {
    return null;
  }
}

/** Ancien format (#s=…) : tout l'état en base64. Encore lu pour les liens déjà partagés. */
export function decodeStateV1(code: string): UiState | null {
  try {
    const bin = atob(code);
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const s = JSON.parse(json) as UiState;
    if (!Array.isArray(s.mesures) || typeof s.hyp !== "object") return null;
    return { ...initialState(), ...s, mesures: s.mesures.filter(modeleConnu), hyp: { ...PRESETS.central, ...Object.fromEntries(Object.entries(s.hyp).filter(([k]) => k in PRESETS.central)) } };
  } catch {
    return null;
  }
}

/** Écarts entre les mesures en cours et le programme d'origine (pour signaler un programme modifié). */
export interface EcartsProgramme { modifiees: number; activation: number; ajoutees: number; retirees: number; total: number }

export function ecartsAuProgramme(s: UiState): EcartsProgramme {
  const base = depuisProgramme(s.programmeId);
  const parUid = new Map(base.mesures.map((m) => [m.uid, m]));
  let modifiees = 0, activation = 0, ajoutees = 0;
  for (const m of s.mesures) {
    const b = parUid.get(m.uid);
    if (!b) { ajoutees++; continue; }
    if (m.enabled !== b.enabled) activation++;
    else if (Object.entries(m.params).some(([k, v]) => !egal(v, b.params[k]))) modifiees++;
  }
  const presents = new Set(s.mesures.map((m) => m.uid));
  const retirees = base.mesures.filter((m) => !presents.has(m.uid)).length;
  return { modifiees, activation, ajoutees, retirees, total: modifiees + activation + ajoutees + retirees };
}

/** État lu dans l'adresse : #d=… (format compact), #s=… (ancien format), #p=<id> (ouvre un programme), sinon la référence. */
export function etatDepuisAdresse(h: string): UiState {
  const d = h.match(/[#&]d=([^&]+)/);
  if (d) {
    const etat = decodeState(d[1]);
    if (etat) return etat;
  }
  const s = h.match(/[#&]s=([^&]+)/); // ancien format
  if (s) {
    const etat = decodeStateV1(decodeURIComponent(s[1]));
    if (etat) return etat;
  }
  const p = h.match(/[#&]p=([^&]+)/);
  if (p) return reducer(initialState(), { type: "programme", id: decodeURIComponent(p[1]) });
  return initialState();
}
