import { createContext, useContext, type ReactNode } from "react";
import type { Onglet } from "./navigation";

/**
 * Renvois (« drill down ») : un chiffre, une mesure, un candidat ou une fonction mène à son détail,
 * dans un autre onglet ou plus loin sur la même page. Inventaire : docs/analyses/2026-12-19-renvois.md.
 */
export interface Cible {
  onglet: Onglet;
  /** Identifiant de l'élément à mettre en vue (voir idAncre dans navigation.ts). */
  ancre?: string | null;
}

interface Contexte {
  aller: (c: Cible) => void;
  /** Ouvre la synthèse (ou un autre onglet) d'un programme ; demande confirmation si des réglages en cours seraient perdus. */
  voirProgramme: (id: string, onglet?: Onglet, ancre?: string | null) => void;
  /** Ancre du dernier renvoi, lue par les éléments qui s'ouvrent d'eux-mêmes quand ils sont visés (carte de mesure, modèle). */
  ancre: string | null;
}

const Ctx = createContext<Contexte>({ aller: () => {}, voirProgramme: () => {}, ancre: null });
export const FournisseurRenvoi = Ctx.Provider;
export const useRenvoi = () => useContext(Ctx);

/** Lien interne : un bouton qui a l'air d'un lien (joignable au clavier). */
export function Renvoi({ vers, ancre, titre, children, className }: { vers: Onglet; ancre?: string | null; titre?: string; children: ReactNode; className?: string }) {
  const { aller } = useRenvoi();
  return (
    <button type="button" className={`renvoi${className ? ` ${className}` : ""}`} title={titre} onClick={() => aller({ onglet: vers, ancre })}>
      {children}
    </button>
  );
}

/** Lien vers un programme (sa synthèse, ou un autre onglet) : le choisir en haut de page, avec confirmation si des réglages seraient perdus. */
export function RenvoiProgramme({ id, vers, ancre, titre, children, className }: { id: string; vers?: Onglet; ancre?: string | null; titre?: string; children: ReactNode; className?: string }) {
  const { voirProgramme } = useRenvoi();
  return (
    <button type="button" className={`renvoi${className ? ` ${className}` : ""}`} title={titre} onClick={() => voirProgramme(id, vers, ancre)}>
      {children}
    </button>
  );
}

/** Écart (px) entre la barre collante et un élément trop haut pour être centré. */
const ECART_RENVOI = 8;

/** Hauteur de la barre collante du haut (en-tête sur ordinateur, navigation sur téléphone). */
function hauteurCollante(): number {
  return Math.max(0, ...[...document.querySelectorAll("header.top, .navigation")]
    .map((e) => (getComputedStyle(e).position === "sticky" ? e.getBoundingClientRect().height : 0)));
}

/**
 * Met en vue un élément visé par un renvoi : centré s'il tient dans la fenêtre, sinon (ou avec enHaut) son haut juste
 * sous la barre collante du haut.
 */
export function mettreEnVue(el: HTMLElement, enHaut = false) {
  const haut = hauteurCollante();
  const r = el.getBoundingClientRect();
  const libre = window.innerHeight - haut;
  const marge = !enHaut && r.height < libre ? (libre - r.height) / 2 : ECART_RENVOI;
  window.scrollTo({ top: Math.max(0, window.scrollY + r.top - haut - marge), behavior: "smooth" });
}

