"""Base d'entreprises (unités légales soumises à l'IS), exercice 2023 : bilans publics INPI + Sirene, calés sur la DGFiP.

Étude séparée : rien ici n'est encore utilisé par le moteur.

Sources (donnees-brutes/entreprises, non versionnées ; téléchargement : telecharger.py entreprises, manifeste sources/manifeste.json) :
  - inpi_ratios_2021plus.parquet : « Ratios financiers BCE/INPI » (data.economie.gouv.fr, jeu ratios_inpi_bce),
    comptes annuels déposés au greffe, par SIREN et date de clôture ;
  - sirene_ul.parquet : stock Sirene des unités légales (Insee, data.gouv.fr) : activité, tranche d'effectif, catégorie ;
  - is_dixiemes.xls, n25480.xls : DGFiP, IS par dixième de chiffre d'affaires et par secteur (onglet 2023) ;
  - DD_esane23m23ep_caracteristiques_taille.xlsx : Insee, Ésane 2023 par secteur et catégorie d'entreprise ;
  - gleif/siren_groupe.parquet : groupes de sociétés (gleif_groupes.py).
  - inpi/comptes_saisis.parquet : impôt sur les bénéfices déclaré, comptes annuels saisis INPI (inpi_comptes.py ; facultatif).

Méthode :
  1. échantillon = bilans complets ou simplifiés (types C et S) dont le CA est publié : exercice 2023, sinon 2024,
     sinon 2022 ; univers = sociétés commerciales actives de Sirene (catégories juridiques 5xxx) ;
  2. poids de départ par case secteur × tranche d'effectif : les sociétés ayant déposé des comptes (même
     confidentiels) sont réparties sur tous les bilans publiés de la case, les autres seulement sur ceux de moins de
     100 k€ de CA ; au-delà de 19 M€ de CA, couverture de la seule tranche d'effectif ;
  3. calage (logit borné, precalc/calage.py) sur : nombres DGFiP par dixième et par secteur, CA DGFiP des dixièmes
     2 à 9, effectifs Sirene des sociétés de 50 salariés et plus et des unités de groupes GE et ETI, EBE Ésane des
     GE+ETI et des PME. Poids fixé à 1 au-delà de 1 Md€ de CA, borné entre 0,67 et 1,5 fois le poids de départ
     au-delà de 19 M€. Le CA par secteur et celui du dernier dixième ne sont pas calés : la DGFiP y compte des
     redevables hors de notre univers (banques, établissements publics, succursales étrangères) ;
  4. contrôles indépendants (jamais utilisés pour caler) : CA par secteur et du dernier dixième, C3S (total, par
     tranche, industrie), IS théorique par dixième et par secteur, groupes au regard de la surtaxe, catégories.

Usage : docker compose --profile tools run --rm base-entreprises
"""
from __future__ import annotations
import json, os, sys
import numpy as np
import pandas as pd

sys.path.insert(0, "/precalc")
from calage import caler  # noqa: E402

D = "/d"
AN = 2023

# Secteurs de la DGFiP (regroupements de la NAF rév. 2, par division).
SECTEURS = [("AZ", 1, 3), ("BE", 5, 39), ("FZ", 41, 43), ("GI", 45, 56), ("JZ", 58, 63), ("KZ", 64, 66),
            ("LZ", 68, 68), ("MN", 69, 82), ("OQ", 84, 88), ("RU", 90, 99)]


def secteur(naf: pd.Series) -> pd.Series:
    div = pd.to_numeric(naf.str.slice(0, 2), errors="coerce")
    out = pd.Series("RU", index=naf.index)
    for code, a, b in SECTEURS:
        out[(div >= a) & (div <= b)] = code
    return out


def _tableau(fichier: str) -> pd.DataFrame:
    """Lignes de données d'un onglet DGFiP, colonnes repérées par leur intitulé (la mise en page change selon l'année)."""
    t = pd.read_excel(f"{D}/{fichier}", sheet_name=str(AN), header=None)
    h = next(i for i in range(len(t)) if str(t.iloc[i, 2]).startswith(("Borne", "Chiffre")))
    entetes = [str(x) for x in t.iloc[h]]
    def col(debut):
        return next(j for j, x in enumerate(entetes) if x.startswith(debut))
    idx = {"lib": 0, "ca": col("Chiffre"), "resultat": col("Résultat fiscal"), "is_brut": col("IS brut"), "is_net": col("IS net")}
    if fichier == "is_dixiemes.xls":
        idx.update(inf=col("Borne inf"), sup=col("Borne sup"))
    else:
        idx.update(n=col("Nombre"))
    fin = next(i for i in range(h + 1, len(t)) if str(t.iloc[i, 0]).strip() == "Total")
    lignes = [i for i in range(h + 1, fin) if not pd.isna(t.iloc[i, 0])]
    out = pd.DataFrame({k: t.iloc[lignes, j].values for k, j in idx.items()})
    for k in out.columns:
        if k != "lib":
            out[k] = pd.to_numeric(out[k], errors="coerce")
    nb = next((t.iloc[i, 1] for i in range(fin, len(t)) if str(t.iloc[i, 0]).startswith("Nombre")), None)
    return out, nb


def lire_dgfip():
    dix, nb = _tableau("is_dixiemes.xls")
    assert len(dix) == 10, dix
    n_total = float(nb) * 1e3
    dix["n"] = n_total / 10
    sx, _ = _tableau("n25480.xls")
    sx["code"] = sx.lib.str.slice(0, 2)
    sx["n"] = sx.n / sx.n.sum() * n_total   # nombres publiés en milliers arrondis : on garde les parts
    return dix, sx.set_index("code"), n_total


def lire_esane():
    """EBE 2023 (M€) par catégorie d'entreprise, Ésane, hors agriculture et finance, secteurs A10 non masqués."""
    t = pd.read_excel(f"{D}/DD_esane23m23ep_caracteristiques_taille.xlsx", header=None)
    h = next(i for i in range(len(t)) if str(t.iloc[i, 0]).startswith("NIVEAU"))
    t = t.iloc[h + 1:]
    t = t[(t[0] == "a10") & ~t[1].isin(["AZ", "KZ", "BEy"])]
    ebe = pd.to_numeric(t[12], errors="coerce")
    out = {}
    for cle, debut in [("ETI_GE", "Entreprises de taille"), ("PME", "Petites et moyennes")]:
        m = t[3].astype(str).str.startswith(debut)
        if ebe[m].notna().all():
            out[cle] = float(ebe[m].sum())
        else:   # un secteur masqué : on l'ignore plutôt que de caler sur un total incomplet
            out[cle] = float(ebe[m].sum())
            print(f"Ésane {cle} : secteurs masqués {list(t[1][m & ebe.isna()])}, total partiel")
    print(f"Ésane 2023, EBE hors agriculture et finance : ETI+GE {out['ETI_GE'] / 1e3:.0f} Md€, PME hors micro {out['PME'] / 1e3:.0f} Md€")
    return out


def charger():
    d = pd.read_parquet(f"{D}/inpi_ratios_2021plus.parquet")
    d["annee_source"] = pd.to_datetime(d.date_cloture_exercice).dt.year
    d = d[d.annee_source.isin([AN - 1, AN, AN + 1]) & d.type_bilan.isin(["C", "S"])]
    deposants = set(d.siren)   # tout dépôt, public ou confidentiel : la société a une activité déclarée
    d = d[d.confidentiality.isin(["Public", "Publication simplifiee"]) & d.chiffre_d_affaires.notna()]
    d = d[d.chiffre_d_affaires.abs() < 2e11]   # erreurs d'unité manifestes (montants ×1 000)
    # Bilan de l'année si publié, sinon celui de l'année suivante, sinon de la précédente (sans revalorisation).
    d["priorite"] = d.annee_source.map({AN: 0, AN + 1: 1, AN - 1: 2})
    d = d.sort_values(["siren", "priorite", "date_cloture_exercice"], ascending=[True, True, False]).drop_duplicates("siren")
    print("Année du bilan retenu :", d.annee_source.value_counts().sort_index().to_dict())
    s = pd.read_parquet(f"{D}/sirene_ul.parquet", columns=[
        "siren", "etatAdministratifUniteLegale", "categorieEntreprise", "trancheEffectifsUniteLegale",
        "activitePrincipaleUniteLegale", "categorieJuridiqueUniteLegale"])
    s = s[(s.etatAdministratifUniteLegale == "A") & (s.categorieJuridiqueUniteLegale // 1000 == 5)]
    s = s.drop(columns="etatAdministratifUniteLegale")
    s["secteur"] = secteur(s.activitePrincipaleUniteLegale.fillna(""))
    s["tranche"] = s.trancheEffectifsUniteLegale.fillna("NN")
    s["deposant"] = s.siren.isin(deposants)
    e = d.merge(s, on="siren", how="inner")
    # Impôt sur les bénéfices déclaré (comptes saisis INPI, inpi_comptes.py) : même société, même exercice, même liasse.
    p = f"{D}/inpi/comptes_saisis.parquet"
    if os.path.exists(p):
        k = pd.read_parquet(p, columns=["siren", "type_bilan", "date_cloture", "impot", "participation", "ca"])
        k = k[k.type_bilan.isin(["C", "S"])].rename(columns={"impot": "is_declare", "ca": "ca_saisi"})
        k["date_cloture"] = pd.to_datetime(k.date_cloture, errors="coerce")
        e["date_cloture"] = pd.to_datetime(e.date_cloture_exercice, errors="coerce")
        e = e.merge(k.drop_duplicates(["siren", "date_cloture", "type_bilan"]), on=["siren", "date_cloture", "type_bilan"], how="left")
        e["saisi"] = e.ca_saisi.notna() | e.is_declare.notna() | e.participation.notna()
        e.loc[e.saisi & e.is_declare.isna(), "is_declare"] = 0   # liasse saisie sans ligne d'impôt : pas d'impôt
        print(f"Comptes saisis INPI appariés : {e.saisi.sum():,} bilans sur {len(e):,} ({100 * e.saisi.mean():.0f} %)")
    else:
        e["saisi"], e["is_declare"] = False, np.nan
    return e, s


def main():
    dix, sec, n_total = lire_dgfip()
    e, s = charger()
    print(f"Bilans {AN} exploitables : {len(e):,} ; sociétés Sirene actives : {len(s):,} ; redevables IS DGFiP : {n_total:,.0f}")

    # Poids de départ, par case secteur × tranche d'effectif :
    #  - les sociétés qui ont déposé des comptes (publics ou confidentiels) sont représentées par tous les bilans
    #    publiés de la case ;
    #  - celles qui n'ont rien déposé (souvent en sommeil) ne sont représentées que par les bilans de moins de
    #    100 k€ de CA de la case : sinon une société immobilière de 5 M€ représentait dix coquilles vides.
    case = ["secteur", "tranche"]
    dep = s[s.deposant].groupby(case).size().rename("D")
    nondep = s[~s.deposant].groupby(case).size().rename("Z")
    ne = e.groupby(case).size().rename("n")
    petits = e.chiffre_d_affaires < 1e5
    np_ = e[petits].groupby(case).size().rename("np")
    k = pd.concat([dep, nondep, ne, np_], axis=1).fillna(0)
    e = e.join(k, on=case)
    e["w0"] = (e.D / e.n.clip(lower=1)).clip(lower=1.0)
    ajout = np.where(e.np > 0, e.Z / e.np.clip(lower=1), 0.0)
    e["w0"] = e.w0 + np.where(petits, ajout, 0.0)
    # cases sans petit bilan : les non-déposants sont répartis sur tous les bilans de la case
    e["w0"] = e.w0 + np.where(e.np == 0, e.Z / e.n.clip(lower=1), 0.0)
    # Sociétés de plus de 19 M€ de CA : moyennes et grandes, tenues de publier leur compte de résultat. Les cases
    # secteur × tranche sont trop petites pour elles (une société seule dans sa case recevait un poids de 7) : poids de
    # départ = couverture de la seule tranche d'effectif, et bornes de calage resserrées plus bas.
    grandes = e.chiffre_d_affaires.values >= 19e6
    cov = (s.groupby("tranche").size() / e.groupby("tranche").size()).clip(lower=1.0)
    w0_tr = e.tranche.map(cov).fillna(1.0).values
    e.loc[grandes, "w0"] = np.where(e.tranche.values[grandes] == "NN", 1.0, w0_tr[grandes])

    ca_k = e.chiffre_d_affaires / 1e3   # k€, comme les bornes DGFiP
    bornes = dix.sup.values[:-1]          # 1er dixième : CA ≤ 0
    e["dixieme"] = np.searchsorted(bornes, ca_k.values, side="left")   # 0..9
    ca_m = e.chiffre_d_affaires.values / 1e6   # M€, comme les montants DGFiP

    cols, cibles, noms = [], [], []
    for k in range(10):
        ind = (e.dixieme.values == k).astype(float)
        cols.append(ind); cibles.append(dix.n[k]); noms.append(f"n dixième {k + 1}")
        if 1 <= k <= 8:
            cols.append(ind * ca_m); cibles.append(dix.ca[k]); noms.append(f"CA dixième {k + 1}")
    for code in sec.index:
        ind = (e.secteur.values == code).astype(float)
        if code != "RU":   # le nombre total est déjà fixé par les dixièmes
            cols.append(ind); cibles.append(sec.n[code]); noms.append(f"n {code}")
        # Pas de calage sur le CA total du secteur : la DGFiP y compte des redevables hors de notre univers
        # (établissements publics, succursales étrangères, sociétés au compte de résultat confidentiel) et le calage
        # reportait cet écart sur les grandes sociétés présentes. Le CA sectoriel devient un contrôle.
    # Grandes unités : Sirene les recense toutes (effectif ≥ 50 salariés, unités des groupes GE et ETI). Sans ces
    # contraintes, le calage gonfle les filiales de groupes pour remplir les dixièmes et surestime la C3S.
    for nom, m_e, m_s in [
        ("50-249 salariés", e.tranche.isin(["21", "22"]), s.tranche.isin(["21", "22"])),
        ("250-999 salariés", e.tranche.isin(["31", "32"]), s.tranche.isin(["31", "32"])),
        ("≥ 1 000 salariés", e.tranche.isin(["41", "42", "51", "52", "53"]), s.tranche.isin(["41", "42", "51", "52", "53"])),
        ("unités de groupes GE", e.categorieEntreprise == "GE", s.categorieEntreprise == "GE"),
        ("unités de groupes ETI", e.categorieEntreprise == "ETI", s.categorieEntreprise == "ETI"),
    ]:
        cols.append(m_e.values.astype(float)); cibles.append(float(m_s.sum())); noms.append(f"n {nom}")
    # Ésane 2023 : EBE des unités de groupes ETI ou GE, et des PME hors micro, hors finance et agriculture.
    # L'EBE s'additionne d'une filiale à l'autre (les ventes internes au groupe s'annulent), pas le CA.
    esane = lire_esane()
    ebe_m = e.ebe.fillna(0).values / 1e6
    hors = ~e.secteur.isin(["KZ", "AZ"]).values
    for cat_s, cat_e in [(["ETI", "GE"], "ETI_GE"), (["PME"], "PME")]:
        if cat_e in esane:
            m = (e.categorieEntreprise.isin(cat_s).values & hors).astype(float)
            if cat_e == "PME":   # Sirene « PME » inclut les micro : on garde les unités d'au moins 10 salariés
                m = m * e.tranche.isin(["11", "12", "21", "22", "31", "32", "41", "42", "51", "52", "53"]).values
            cols.append(m * ebe_m); cibles.append(esane[cat_e]); noms.append(f"EBE {cat_e} (Ésane)")
    X = np.column_stack(cols)
    c = np.array(cibles, dtype=float)
    # Géants (CA ≥ 1 Md€) : tenus de publier leurs comptes, presque tous présents ; poids fixé à 1, hors calage.
    fixe = e.chiffre_d_affaires.values >= 1e9
    c_var = c - X[fixe].sum(axis=0)
    w = np.ones(len(e))
    bas = np.where(grandes, 1 / 1.5, 0.05)[~fixe]
    haut = np.where(grandes, 1.5, 20.0)[~fixe]
    w_var, ok = caler(X[~fixe], c_var, e.w0.values[~fixe], bornes=(bas, haut), iterations=400, tol=1e-7)
    w[~fixe] = w_var
    e["w"] = w
    print(f"Géants à poids 1 : {fixe.sum()} ; calage {'convergé' if ok else 'NON convergé'} ; poids : médiane {np.median(w):.1f}, max {w.max():.0f}")
    ecarts = X.T @ w / c - 1
    pire = np.argsort(-np.abs(ecarts))[:5]
    print("  plus grands écarts résiduels :", ", ".join(f"{noms[i]} {100 * ecarts[i]:+.2f} %" for i in pire))

    rapport = controles(e, dix, sec)
    e[["siren", "secteur", "tranche", "categorieEntreprise", "activitePrincipaleUniteLegale", "chiffre_d_affaires",
       "ebe", "ebit", "resultat_net", "resultat_courant_avant_impots_sur_ca", "is_declare", "is_estime", "saisi",
       "dixieme", "w0", "w"]].to_parquet(f"{D}/base_{AN}.parquet")
    with open(f"{D}/controles_{AN}.json", "w") as f:
        json.dump(rapport, f, ensure_ascii=False, indent=1, default=float)


def controles(e, dix, sec):
    r = {}
    w, ca = e.w.values, e.chiffre_d_affaires.values
    nf = e.secteur.values != "KZ"
    # 1. CA du dernier dixième hors finance (non calé directement).
    dern = e.dixieme.values == 9
    dgfip_dern_nf = dix.ca[9] - sec.ca["KZ"]
    base = (w * ca)[dern & nf].sum() / 1e6
    r["ca_dernier_dixieme_hors_finance"] = {"base": base, "dgfip_approx": dgfip_dern_nf}
    print(f"\nCA du dernier dixième hors finance : base {base / 1e3:,.0f} Md€ ; DGFiP (dernier dixième − finance) ≈ {dgfip_dern_nf / 1e3:,.0f} Md€")

    print("CA par secteur (non calé) : base vs DGFiP")
    r["ca_secteur"] = {}
    for code in sec.index:
        v = (w * ca)[e.secteur.values == code].sum() / 1e9
        r["ca_secteur"][code] = {"base": v, "dgfip": sec.ca[code] / 1e3}
        print(f"  {code} : {v:6,.0f} Md€ vs {sec.ca[code] / 1e3:6,.0f}  ({100 * (v / (sec.ca[code] / 1e3) - 1):+.0f} %)")

    # 2. C3S : 0,16 % du CA au-delà de 19 M€, par société (assiette 2023 → recette 2024 : 5 228 M€, CCSS).
    c3s = 0.0016 * np.clip(ca - 19e6, 0, None)
    tot = (w * c3s).sum() / 1e9
    brut = c3s.sum() / 1e9
    tot_nf = (w * c3s)[nf].sum() / 1e9
    ind = (w * c3s)[e.secteur.values == "BE"].sum() / 1e9
    n19 = w[ca > 19e6].sum()
    print("  par tranche de CA : bilans, unités pondérées, poids moyen, C3S pondérée")
    for a, b in [(19e6, 50e6), (50e6, 200e6), (200e6, 1e9), (1e9, 5e9), (5e9, 1e12)]:
        m = (ca > a) & (ca <= b)
        print(f"    {a / 1e6:>6,.0f}-{b / 1e6:<9,.0f} M€ : {m.sum():6,d} {w[m].sum():9,.0f} {w[m].mean():5.2f} {(w * c3s)[m].sum() / 1e9:5.2f} Md€")
    r["c3s"] = {"pondere": tot, "non_pondere": brut, "hors_finance": tot_nf, "industrie": ind, "redevables": n19, "reel_2024": 5.228}
    print(f"C3S : {tot:.2f} Md€ pondérée ({brut:.2f} sans poids, {tot_nf:.2f} hors finance) ; réel 2024 : 5,23 Md€")
    print(f"  redevables (CA > 19 M€) : {n19:,.0f} ; industrie B-E : {ind:.2f} Md€ = {100 * ind / tot:.0f} % (CPO, 2023 : 1,43 Md€, 29,6 %)")

    # 3. IS théorique sur le résultat d'exploitation (hors dividendes, exonérés ; sans déficits reportables ni
    #    intégration fiscale) : une borne haute grossière.
    pos = np.clip(e.ebit.fillna(0).values.astype(float), 0, None)
    is_th = 0.15 * np.minimum(pos, 42_500) + 0.25 * np.clip(pos - 42_500, 0, None)
    print("IS théorique (taux 2023 appliqués au résultat courant positif) par dixième, comparé à l'IS brut DGFiP :")
    lignes = []
    for k in range(10):
        m = e.dixieme.values == k
        v = (w * is_th)[m].sum() / 1e9
        lignes.append({"dixieme": k + 1, "base": v, "dgfip": dix.is_brut[k] / 1e3})
        print(f"  dixième {k + 1:2d} : {v:6.1f} Md€  vs {dix.is_brut[k] / 1e3:5.1f}")
    r["is_par_dixieme"] = lignes
    # 3 bis. IS déclaré (ligne HK ou 306 des comptes saisis INPI), net des crédits d'impôt comptabilisés en impôt (CIR) :
    #       comparé à l'IS net DGFiP. Bilans sans saisie : IS théorique × rapport déclaré / théorique du même dixième.
    sa = e.saisi.values.astype(bool)
    decl = e.is_declare.fillna(0).values.astype(float)
    is_est = np.where(sa, decl, 0.0)
    for k in range(10):
        m = e.dixieme.values == k
        th = (w * is_th)[m & sa].sum()
        f = (w * decl)[m & sa].sum() / th if th > 0 else 1.0
        is_est[m & ~sa] = f * is_th[m & ~sa]
    print("IS déclaré (comptes saisis INPI) par dixième : base vs IS net DGFiP")
    r["is_declare_par_dixieme"] = []
    for k in range(10):
        m = e.dixieme.values == k
        v = (w * is_est)[m].sum() / 1e9
        cap = np.clip(ca, 0, None)
        cov = (w * cap)[m & sa].sum() / max((w * cap)[m].sum(), 1)
        r["is_declare_par_dixieme"].append({"dixieme": k + 1, "base": v, "part_ca_saisie": cov,
                                            "dgfip_brut": dix.is_brut[k] / 1e3, "dgfip_net": dix.is_net[k] / 1e3})
        print(f"  dixième {k + 1:2d} : {v:6.1f} Md€  vs net {dix.is_net[k] / 1e3:5.1f}  ({100 * (v / (dix.is_net[k] / 1e3) - 1):+4.0f} % ; CA saisi {100 * cov:3.0f} %)")
    e["is_estime"] = is_est
    tot = (w * is_est).sum() / 1e9
    print("Par secteur : IS déclaré vs IS net DGFiP")
    r["is_par_secteur"] = []
    for code in sec.index:
        m = e.secteur.values == code
        v = (w * is_th)[m].sum() / 1e9
        vd = (w * is_est)[m].sum() / 1e9
        net = sec.is_net[code] / 1e3
        r["is_par_secteur"].append({"secteur": code, "theorique": v, "declare": vd,
                                    "dgfip_brut": sec.is_brut[code] / 1e3, "dgfip_net": net})
        print(f"  {code} : {vd:6.1f} Md€  vs {net:5.1f}  ({100 * (vd / net - 1):+4.0f} %)")
    # Banques et assurances (liasses B et A résumées, sans impôt) : le reste de la finance est pris à la DGFiP,
    # sans modèle par société.
    kz = next(x for x in r["is_par_secteur"] if x["secteur"] == "KZ")
    complement = max(kz["dgfip_net"] - kz["declare"], 0.0)
    r["is_declare_total"] = {"base": tot, "complement_banques_dgfip": complement, "base_avec_complement": tot + complement,
                             "dgfip_brut": dix.is_brut.sum() / 1e3, "dgfip_net": dix.is_net.sum() / 1e3}
    print(f"  total : {tot:.1f} Md€ ; + banques et reste de la finance (DGFiP, non modélisé) {complement:.1f} = "
          f"{tot + complement:.1f}  vs net {dix.is_net.sum() / 1e3:.1f}")

    # 4. Groupes (GLEIF) : CA cumulé des sociétés françaises d'un même groupe, comme l'assiette de la surtaxe
    #    (rapport AN n° 3189, exercice 2025 : 135 redevables ≥ 3 Md€, 239 entre 1 et 3 Md€, 19 sous 1 Md€).
    if os.path.exists(f"{D}/gleif/siren_groupe.parquet"):
        g = pd.read_parquet(f"{D}/gleif/siren_groupe.parquet")
        x = pd.DataFrame({"siren": e.siren, "ca": w * ca}).merge(g[["siren", "lei_tete"]], on="siren", how="left")
        x["grp"] = x.lei_tete.fillna("S" + x.siren)
        gc = x.groupby("grp").ca.sum()
        n3, n1 = (gc >= 3e9).sum(), ((gc >= 1e9) & (gc < 3e9)).sum()
        nu1, nu3 = (ca >= 1e9).sum(), (ca >= 3e9).sum()
        r["groupes"] = {"ge_3md": int(n3), "1_3md": int(n1), "an_3189": {"ge_3md": 135, "1_3md": 239}}
        print(f"Groupes (GLEIF) ≥ 3 Md€ : {n3} ; 1-3 Md€ : {n1}  (surtaxe 2025 : 135 et 239 ; sans regroupement : {nu3} et {nu1 - nu3})")

    # 5. Catégories Sirene (au niveau du groupe) : CA sommé des unités légales vs Ésane (groupes, flux internes éliminés).
    print("CA par catégorie Sirene (somme des unités légales) :")
    g = pd.DataFrame({"cat": e.categorieEntreprise.fillna("?"), "ca": w * ca, "n": w}).groupby("cat").sum()
    for cat, row in g.iterrows():
        print(f"  {cat:4s} : {row.n:10,.0f} unités, {row.ca / 1e9:7,.0f} Md€")
    r["categories"] = {k: {"n": v.n, "ca": v.ca / 1e9} for k, v in g.iterrows()}
    return r


if __name__ == "__main__":
    main()
