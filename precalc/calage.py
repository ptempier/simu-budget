"""Calage des poids sur marges (méthode logit bornée de Deville et Särndal).

Les poids finaux restent entre BORNES[0] et BORNES[1] fois les poids initiaux : aucun ménage ne
pèse à lui seul une part démesurée du résultat.
"""
from __future__ import annotations
import numpy as np

BORNES = (0.2, 6.0)


def caler(X: np.ndarray, cibles: np.ndarray, d: np.ndarray, bornes=BORNES, iterations=200, tol=1e-9):
    """X : n×k (variables de calage), cibles : k, d : poids initiaux. Renvoie (poids, convergé)."""
    L, U = bornes
    A = (U - L) / ((1 - L) * (U - 1))
    lam = np.zeros(X.shape[1])

    def F(u):
        e = np.exp(np.clip(A * u, -50, 50))
        return (L * (U - 1) + U * (1 - L) * e) / ((U - 1) + (1 - L) * e)

    # Colonnes mises à l'échelle de leur cible : toutes les contraintes pèsent pareil dans la résolution.
    echelle = np.maximum(np.abs(cibles), 1e-9)
    Xs, cs = X / echelle, cibles / echelle

    def erreur(l):
        return Xs.T @ (d * F(Xs @ l)) - cs

    e = erreur(lam)
    for _ in range(iterations):
        if np.max(np.abs(e)) < tol:
            return d * F(Xs @ lam), True
        u = Xs @ lam
        h = 1e-6
        dg = (F(u + h) - F(u - h)) / (2 * h)
        J = Xs.T @ (Xs * (d * dg)[:, None])
        pas = np.linalg.lstsq(J, e, rcond=None)[0]
        t = 1.0                                   # Newton amorti : on divise le pas tant que l'erreur ne baisse pas
        while t > 1e-4:
            e_n = erreur(lam - t * pas)
            if np.linalg.norm(e_n) < np.linalg.norm(e): break
            t /= 2
        lam, e = lam - t * pas, e_n
    return d * F(Xs @ lam), bool(np.max(np.abs(e)) < tol)
