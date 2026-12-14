import type { MeasureDef } from "../types";
import { num, str } from "./_util";
import { SOUTIEN_ENR as S } from "./_assiettes";

/** Années de croissance du parc soutenu prises en compte pour les nouveaux projets (horizon de la PPE 2026-2035). */
const HORIZON_NOUVEAUX = 10;

/** Soutien aux énergies renouvelables intermittentes (éolien, photovoltaïque) : contrats existants ou nouveaux projets. */
export const soutienEnr: MeasureDef = {
  id: "soutien-enr",
  label: "Soutien aux énergies renouvelables (éolien, solaire)",
  categorie: "etat",
  description: `Charges de soutien à l'éolien et au photovoltaïque compensées par l'État : ${S.intermittentes.toFixed(2)} Md€ en 2025 (CRE), en hausse d'environ ${S.hausseAnnuelle.toFixed(1)} Md€ par an avec les volumes soutenus, hausse que la référence ne contient pas. « Nouveaux projets » : l'économie est la croissance évitée, qui s'accumule année après année (sur ${HORIZON_NOUVEAUX} ans au plus). « Tous les contrats » : supprimer le soutien aux installations existantes suppose de revenir sur des contrats signés.`,
  sources: [...S.sources],
  params: [
    { id: "part", label: "Part du soutien supprimée", unite: "%", min: 0, max: 100, pas: 1, defaut: 0, nature: "politique" },
    {
      id: "perimetre", label: "Installations visées", defaut: "nouveaux", nature: "politique",
      options: [{ valeur: "nouveaux", label: "Nouveaux projets" }, { valeur: "tous", label: "Tous les contrats" }],
    },
  ],
  instrument: "demande",
  incertitude: "forte",
  effetsNonChiffres: ["Le coût du soutien dépend des prix de marché : il baisse quand les prix montent", "Moins de production renouvelable : prix, émissions, objectifs de la PPE"],
  apply(p, ctx) {
    const part = num(p, "part") / 100;
    const eco = str(p, "perimetre") === "tous" ? S.intermittentes : S.hausseAnnuelle * Math.min(ctx.k + 1, HORIZON_NOUVEAUX);
    return { depenses: { autres: -part * eco * ctx.scale } };
  },
};
