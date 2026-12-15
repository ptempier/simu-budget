# ======================================================================
#  Images des outils Python (lancées avec l'utilisateur de l'hôte, sans root)
#  Les bibliothèques sont installées une fois au build, plus à chaque lancement.
# ======================================================================

# ── OpenFisca : export de la législation IR, banc d'essai, précalcul ──
# Python 3.13 : dernière version déclarée par openfisca-france.
FROM python:3.13-slim AS openfisca
# Versions épinglées : une reconstruction de l'image ne doit pas changer les résultats du précalcul.
RUN pip install --no-cache-dir openfisca-france==177.1.7 openfisca-core==46.1.1 numpy==2.3.5
ENV HOME=/tmp PYTHONUNBUFFERED=1

# ── Imports de données (IRCOM : fichiers Excel de la DGFiP) ───────────
FROM python:3.15-slim AS donnees
# Versions épinglées (celles de l image en service) ; pyarrow lit le recensement, Sirene et l'INPI (Parquet) ; openpyxl lit Ésane ; pypdf lit la liste Insee des ODAC.
RUN pip install --no-cache-dir pandas==3.1.2 numpy==2.5.5 xlrd==2.0.2 pyarrow==26.0.1 openpyxl==3.1.5 pypdf==7.4.0
ENV HOME=/tmp PYTHONUNBUFFERED=1
