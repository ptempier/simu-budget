# Diagnostic des écarts avant calage : PPA, aides au logement, AAH, ASF (18/12/2026)

Cinq agents de diagnostic, lecture et calcul seulement : rien n'est appliqué. Les rapports complets, scripts et sorties sont dans le scratchpad de la session (non durable) : `commun.md`, `ppa.md`, `al.md`, `aah.md`, `asf.md`. Ce fichier en garde l'essentiel.

Écarts de départ, avant calage et avec les poids de sondage : PPA −44 % en foyers et −36 % en montants ; AL −27 % en montants ; AAH +26 % ; ASF +60 % en foyers.

## Causes communes

- **Année.** Les cibles datent de 2023, la législation de 2025.
  - En législation 2023 : AAH −16 %, PPA −4 %, AL −8 %, ASF −7 %, RSA −6 %.
  - Il faut des cibles de la même année que la législation : voir l'audit de l'année des données dans le TODO.
- **Jeunes salariés de 18 à 24 ans** gardés dans la famille de leurs parents (`population.py` l.609).
  - Effet PPA : +0,466 M foyers éligibles et +1,02 Md€.
  - C'est aussi l'hypothèse de la DREES (ER 1379, fiche 30 note 4).
- **Pas de salaire pour l'année** quand la personne est sans emploi le jour du recensement : 24,8 M de salariés contre 29,7 M de foyers déclarant des salaires.
  - Le correctif testé (salaire partiel pour les chômeurs) est arbitraire.
  - Il ajoute +0,27 M à la PPA mais retire 1,5 Md€ au RSA : déconseillé tel quel.

## PPA

- **Bug de comptage** : `main.py` compte des ménages, pas des foyers, et le recours est tiré par ménage. Effet : −0,08 M.
- **Recours.**
  - Le recours apparent est de 0,63 à 0,67, à même champ et même date ; les 0,71 du diagnostic commun étaient faux.
  - Méthode proposée : prendre le profil relatif publié (ER 1379, tableaux 1 et 2, par montant par UC ou par configuration), le multiplier par k = 1,39 (rapport allocataires CAF / recourants ERFS-DRM), puis tirer par foyer.
  - Ce facteur k n'est pas encore expliqué par la DREES.
- **Structure** : trop de couples éligibles (1,90 M contre 1,08 M payés), trop peu de mères isolées (0,51 M contre 0,88 M), montant moyen trop haut (lissage annuel des salaires).
- **Résultat** : jeunes + comptage par foyer + recours par configuration donnent 3,81 M foyers (−19 %) et 9,1 Md€ (−14 %).

## Aides au logement

- **Champ de la cible.** Il faut retirer les foyers-logements (406 k, 1,1 Md€) et l'accession (138 k, 0,3 Md€).
  - Sources : brochure DHUP 2024, DREES fiche 34.
  - Cible comparable : 5,17 à 5,35 M foyers et 14,2 à 14,6 Md€.
- **Colocataires et sous-locataires** (`openfisca_run.py` l.207-209).
  - Correctif : leur aide est calculée sur leur part du loyer, avec `coloc`.
  - Effet : +0,185 M foyers et +0,135 Md€, net de la baisse de l'aide du noyau.
- **HLM** : effet négligeable (+0,03 M). L'estimation du diagnostic commun ne tient pas.
- **Reste.**
  - −4 à −7 % sur les foyers, mais −25 % sur les montants.
  - Montant moyen 186 €/mois contre 222 € : inexpliqué.
  - Pistes : ressources des chômeurs (abattement, neutralisation) ; ALF des familles du privé (271 contre 322 €) ; DOM au barème de la métropole.

## AAH

- **Cible 2025** : 14,5 Md€ (Sénat, rapport n° 736 sur l'exécution 2025), soit environ 14,2 Md€ hors compléments (estimation de l'agent).
  - Effectifs : environ 1,44 M en moyenne 2025.
  - Le modèle a le bon nombre d'allocataires, mais un montant trop élevé : +13 %, 909 €/mois contre environ 822.
- **Structure** (DREES MS2025, fiche 26) :

  | | Modèle | DREES |
  |---|---|---|
  | En couple | 55 % | 23 % |
  | Taux plein | 76 % | 60 % |
  | Salariés en ESAT | 0 | 59 % des salariés |

- **Corrections** ; A+B+C donne 14,37 Md€ :
  - **A.** Handicap ×0,245 pour les personnes en couple, avec des taux relevés pour les personnes seules. Fiabilité bonne.
  - **B.** 35 % des actifs tirés en ESAT. Fiabilité moyenne.
  - **C.** Pension d'invalidité pour environ 25 % des inactifs tirés. Aucune donnée publiée : c'est une hypothèse.
- **Piège** : dès qu'une pension d'invalidité est ajoutée, OpenFisca verse l'ASI à 61 % des pensionnés, alors qu'il n'y a que 66 100 bénéficiaires en France. Il faut la neutraliser.

## ASF

- **Pension alimentaire** : elle est donnée à 72 % des parents isolés, au montant fixe de 190 €/enfant. Les sources donnent 20 à 31 %.
  - Sources : AN n° 2620 (570 000 foyers fiscaux), Insee BFC (« une sur cinq »).
- **Structure** : 0,79 M d'ASF complémentaires à 40 €, contre 0,11 M à 155 € (Cnaf, Analyses statistiques n° 4-2025).
- **Correction recommandée.**
  - Pension pour 26 % des parents isolés, en loi log-normale : moyennes 208, 186 et 147 € selon le nombre d'enfants (DREES ER 1179), sigma 0,7.
  - Plus un taux de perception de l'ASF d'environ 44 %, calé : c'est une hypothèse.
  - Résultat : 0,89 M foyers et 3,05 Md€ en législation 2023 ; l'écart sur les foyers passe de +60 % à −1 %.
- **Effets induits** : pensions versées 5,7 → 2,0 Md€ ; RSA +0,35 Md€, AL +0,27, PPA +0,20.
