"""Groupes de sociétés d'après la base GLEIF (identifiants LEI) : SIREN → tête de groupe.

Entrées (donnees-brutes/entreprises/gleif, Golden Copy GLEIF, licence CC0) :
  - lei2.csv.zip : entités (5 Go décompressés, lus en flux) ;
  - rr.csv.zip : relations « consolidé directement / en dernier ressort par ».
Sortie : gleif/siren_groupe.parquet (siren, lei, lei_tete : LEI de la tête de groupe en dernier ressort, ou à défaut
la mère directe, ou l'entité elle-même ; pays_tete).

Usage : docker compose --profile tools run --rm gleif-groupes
"""
import re
import zipfile
import pandas as pd

G = "/d/gleif"


def entites():
    cols = ["LEI", "Entity.LegalAddress.Country", "Entity.RegistrationAuthority.RegistrationAuthorityEntityID",
            "Entity.EntityStatus", "Registration.RegistrationStatus"]
    morceaux = []
    with zipfile.ZipFile(f"{G}/lei2.csv.zip") as z, z.open(z.namelist()[0]) as f:
        for ch in pd.read_csv(f, usecols=cols, dtype=str, chunksize=500_000):
            morceaux.append(ch)
    e = pd.concat(morceaux)
    e.columns = ["lei", "pays", "id_registre", "statut", "statut_enreg"]
    return e


def main():
    e = entites()
    print(f"Entités LEI : {len(e):,}")
    fr = e[(e.pays == "FR") & (e.statut == "ACTIVE")].copy()
    fr["siren"] = fr.id_registre.fillna("").map(lambda s: re.sub(r"\D", "", s)[:9])
    fr = fr[fr.siren.str.len() == 9]
    print(f"Entités françaises actives avec SIREN : {len(fr):,}")
    with zipfile.ZipFile(f"{G}/rr.csv.zip") as z, z.open(z.namelist()[0]) as f:
        rr = pd.read_csv(f, usecols=["Relationship.StartNode.NodeID", "Relationship.EndNode.NodeID",
                                     "Relationship.RelationshipType", "Relationship.RelationshipStatus"], dtype=str)
    rr.columns = ["fille", "mere", "type", "statut"]
    rr = rr[rr.statut == "ACTIVE"]
    ult = rr[rr.type == "IS_ULTIMATELY_CONSOLIDATED_BY"].drop_duplicates("fille").set_index("fille").mere
    dire = rr[rr.type == "IS_DIRECTLY_CONSOLIDATED_BY"].drop_duplicates("fille").set_index("fille").mere
    fr["lei_tete"] = fr.lei.map(ult).fillna(fr.lei.map(dire)).fillna(fr.lei)
    pays = e.set_index("lei").pays
    fr["pays_tete"] = fr.lei_tete.map(pays)
    fr = fr.drop_duplicates("siren")[["siren", "lei", "lei_tete", "pays_tete"]]
    n_grp = fr.groupby("lei_tete").size()
    print(f"Sociétés rattachées à une tête autre qu'elles-mêmes : {(fr.lei_tete != fr.lei).sum():,} ; "
          f"têtes de groupe avec ≥ 2 sociétés françaises : {(n_grp >= 2).sum():,}")
    fr.to_parquet(f"{G}/siren_groupe.parquet")


if __name__ == "__main__":
    main()
