"""Export JSON découpé : index.json (petit, jamais mis en cache) + un fichier par levier dont le nom
porte l'empreinte du contenu (mis en cache indéfiniment, chargé seulement quand une mesure en a besoin)."""
from __future__ import annotations
import hashlib, json, pathlib


def ecrire(dossier: pathlib.Path, meta: dict, leviers: list[dict]) -> dict:
    dossier.mkdir(parents=True, exist_ok=True)
    index = {**meta, "leviers": {}}
    gardes = {"index.json"}
    for lev in leviers:
        texte = json.dumps(lev, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        empreinte = hashlib.sha256(texte.encode()).hexdigest()[:10]
        nom = f"{lev['id']}.{empreinte}.json"
        (dossier / nom).write_text(texte, encoding="utf-8")
        gardes.add(nom)
        index["leviers"][lev["id"]] = {"fichier": nom, "titre": lev["titre"], "octets": len(texte.encode())}
    for f in dossier.glob("*.json"):          # anciennes versions
        if f.name not in gardes: f.unlink()
    (dossier / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return index
