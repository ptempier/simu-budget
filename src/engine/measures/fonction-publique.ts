import type { MeasureDef } from "../types";
import { num, rampe, str } from "./_util";
import { EMPLOI_PUBLIC } from "./_assiettes";

const V = EMPLOI_PUBLIC.versants;
type Versant = keyof typeof V;

export const fonctionPublique: MeasureDef = {
  id: "fonction-publique",
  label: "Effectifs de la fonction publique",
  categorie: "etat",
  description:
    "Variation du nombre de postes (en milliers), multipliée par un coût moyen employeur. Le coût retenu exclut la contribution de l'État à ses propres pensions (CAS Pensions) : c'est un flux interne, les pensions déjà dues restent payées. On suppose qu'un poste non pourvu ne prive pas les administrations des impôts de la personne, qui travaille ailleurs ; à court terme, les rétroactions macro (moins d'activité, plus de chômage) en reprennent une partie.",
  sources: [
    { titre: "Acteurs publics — un fonctionnaire coûte en moyenne 75 000 € par an (commission des finances de l'Assemblée, 2026), contribution au CAS Pensions comprise", url: "https://acteurspublics.fr/articles/un-fonctionnaire-coute-en-moyenne-75-000-euros-par-an/" },
    ...EMPLOI_PUBLIC.sources,
    { titre: "IPP — le CAS Pensions (taux employeur de 78,28 % du traitement en 2025)", url: "https://www.ipp.eu/wp-content/uploads/2025/06/chapitre_3_CAS_PENSION-_web.pdf" },
  ],
  params: [
    { id: "postes", label: "Variation de postes", unite: "milliers", min: -500, max: 300, pas: 5, defaut: 0, nature: "politique" },
    {
      id: "versant", label: "Versant", defaut: "ensemble", nature: "politique",
      options: (Object.keys(V) as Versant[]).map((k) => ({ valeur: k, label: `${V[k].label} : ${(V[k].agents / 1e6).toFixed(2).replace(".", ",")} M d'agents` })),
      aide: "Le coût d'un poste suit le salaire net moyen du versant (DGAFP 2024) : État +10 %, territoriale −15 %, hospitalière +6 % par rapport à la moyenne",
    },
    { id: "rampe", label: "Étalée sur", unite: "ans", min: 1, max: 10, pas: 1, defaut: 5, nature: "politique" },
    {
      id: "coutMoyen", label: "Coût moyen d'un poste, hors contribution aux pensions de l'État", unite: "k€/an", min: 30, max: 90, pas: 1, defaut: 48, nature: "hypothese",
      aide: "70 à 75 k€ avec la contribution au CAS Pensions (78 % du traitement) ; sans elle, ≈45 à 50 k€ (estimation à partir de l'IFRAP : 70 k€ de coût total pour 34 k€ nets)",
    },
  ],
  incertitude: "moyenne",
  effetsNonChiffres: ["Qualité du service public", "Gains de productivité (numérique, IA) supposés"],
  apply(p, ctx) {
    const v = V[(str(p, "versant") || "ensemble") as Versant] ?? V.ensemble;
    const cout = num(p, "coutMoyen") * (v.salaireNet / V.ensemble.salaireNet);
    const md = (num(p, "postes") * cout) / 1000; // milliers × k€ = M€ ×1000 → Md€
    return { depenses: { fonctionPublique: md * rampe(ctx.k, num(p, "rampe")) * ctx.scale } };
  },
};
