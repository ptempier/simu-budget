"""Téléchargements tracés : chaque fichier ou réponse d'API lu par un script d'import est inscrit dans le manifeste
versionné sources/manifeste.json (URL, date, taille, empreinte SHA-256).

Le manifeste ne fige pas les données : les producteurs (Insee, DGFiP, Eurostat, INPI…) révisent leurs fichiers. Il
permet de savoir, quand une régénération donne un résultat différent, si l'entrée a changé (empreinte différente)
ou si c'est le traitement.
"""
from __future__ import annotations
import datetime as dt
import hashlib
import json
import os
import urllib.request

MANIFESTE = os.environ.get("MANIFESTE", "/sources/manifeste.json")
UA = {"User-Agent": "Mozilla/5.0 (simu-budget)"}


def _charger() -> dict:
    return json.load(open(MANIFESTE, encoding="utf-8")) if os.path.exists(MANIFESTE) else {}


def inscrire(cle: str, url: str, octets: int, sha256: str, note: str | None = None, date: str | None = None) -> None:
    m = _charger()
    if m.get(cle, {}).get("sha256") == sha256 and m[cle].get("url") == url:
        return   # même contenu : on garde la date de première lecture, le manifeste ne change que si la source change
    m[cle] = {"url": url, "date": date or dt.date.today().isoformat(), "octets": octets, "sha256": sha256}
    if note:
        m[cle]["note"] = note
    os.makedirs(os.path.dirname(MANIFESTE), exist_ok=True)
    with open(MANIFESTE, "w", encoding="utf-8") as f:
        json.dump(dict(sorted(m.items())), f, ensure_ascii=False, indent=1)
        f.write("\n")


def lire_url(cle: str, url: str, timeout: int = 120) -> bytes:
    """Lit une URL en mémoire (petits fichiers, API) et l'inscrit au manifeste."""
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        data = r.read()
    inscrire(cle, url, len(data), hashlib.sha256(data).hexdigest())
    return data


def sha_fichier(chemin: str) -> str:
    h = hashlib.sha256()
    with open(chemin, "rb") as f:
        while bloc := f.read(1 << 20):
            h.update(bloc)
    return h.hexdigest()


def telecharger(cle: str, url: str, chemin: str, force: bool = False) -> None:
    """Télécharge vers un fichier (gros fichiers, lus par blocs) ; un fichier déjà présent est gardé et, s'il manque
    au manifeste, inscrit avec la date du fichier."""
    if os.path.exists(chemin) and not force:
        print(f"déjà présent : {cle}")
        if cle not in _charger():
            date = dt.date.fromtimestamp(os.path.getmtime(chemin)).isoformat()
            inscrire(cle, url, os.path.getsize(chemin), sha_fichier(chemin), date=date,
                     note="inscrit après coup : fichier déjà présent, URL de la date d'inscription")
        return
    print(f"téléchargement : {cle}", flush=True)
    os.makedirs(os.path.dirname(chemin) or ".", exist_ok=True)
    tmp = chemin + ".part"
    h = hashlib.sha256()
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=600) as r, open(tmp, "wb") as f:
        while bloc := r.read(1 << 20):
            f.write(bloc)
            h.update(bloc)
    os.replace(tmp, chemin)
    inscrire(cle, url, os.path.getsize(chemin), h.hexdigest())
