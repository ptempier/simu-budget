import time, sys, numpy as np
t0 = time.perf_counter()
from openfisca_core.simulation_builder import SimulationBuilder
from openfisca_core.reforms import Reform
from openfisca_france import CountryTaxBenefitSystem
tbs = CountryTaxBenefitSystem()
t_load = time.perf_counter() - t0
print(f"Chargement du système socio-fiscal : {t_load:.1f} s  ({len(tbs.variables)} variables)")

# Réforme : tous les taux du barème IR × 1,10
def trouver_bareme(node, path=""):
    for k, child in getattr(node, "children", {}).items():
        p = f"{path}.{k}" if path else k
        if child.__class__.__name__ == "ParameterScale" and "impot_revenu" in p and "bareme" in p.lower():
            return p, child
        r = trouver_bareme(child, p)
        if r: return r
    return None
chemin = "impot_revenu.bareme_ir_depuis_1945.bareme"
print("Barème réformé :", chemin)
class ReformeIR(Reform):
    def apply(self):
        def modif(params):
            node = params
            for k in chemin.split("."): node = node.children[k]
            for b in node.brackets:
                v = b.rate("2025-01-01")
                if v is not None:
                    b.rate.update(start="2025-01-01", value=float(v) * 1.10)
            return params
        self.modify_parameters(modifier_function=modif)
t1 = time.perf_counter(); tbs_ref = ReformeIR(tbs); print(f"Construction de la réforme : {time.perf_counter()-t1:.2f} s")

CIBLES = [("impot_revenu_restant_a_payer", "an"), ("csg", "an"), ("rsa", "mois×12"), ("ppa", "mois×12"),
          ("aide_logement", "mois×12"), ("af", "mois×12")]
CIBLES = [(v, p) for v, p in CIBLES if v in tbs.variables]

def simulation(systeme, n, rng):
    sim = SimulationBuilder().build_default_simulation(systeme, count=n)
    statut = rng.choice(["emploi", "chomage", "retraite", "inactif"], size=n, p=[0.55, 0.08, 0.27, 0.10])
    age = np.where(statut == "retraite", rng.integers(62, 90, n), rng.integers(20, 62, n))
    naissance = np.array([f"{2025 - a}-06-15" for a in age], dtype="datetime64[D]")
    sim.set_input("date_naissance", "2025-01", naissance)
    sim.set_input("salaire_de_base", "2025", np.where(statut == "emploi", rng.lognormal(10.3, 0.5, n), 0.0))
    sim.set_input("chomage_brut", "2025", np.where(statut == "chomage", rng.uniform(6000, 25000, n), 0.0))
    sim.set_input("retraite_brute", "2025", np.where(statut == "retraite", rng.lognormal(9.9, 0.45, n), 0.0))
    if "loyer" in systeme.variables:
        sim.set_input("loyer", "2025-01", rng.uniform(300, 900, n))
    return sim

DETAIL = {}
def calculer(sim):
    out = {}
    for v, p in CIBLES:
        t = time.perf_counter()
        out[v] = (sim.calculate(v, "2025") if p == "an" else sim.calculate_add(v, "2025")).sum()
        DETAIL[v] = time.perf_counter() - t
    return out

for n in [int(x) for x in sys.argv[1:]] or [1000, 3000, 10000, 30000]:
    rng = np.random.default_rng(42)
    t = time.perf_counter(); sim = simulation(tbs, n, rng); t_build = time.perf_counter() - t
    t = time.perf_counter(); base = calculer(sim); t_base = time.perf_counter() - t
    rng = np.random.default_rng(42)
    sim2 = simulation(tbs_ref, n, rng)
    t = time.perf_counter(); ref = calculer(sim2); t_ref = time.perf_counter() - t
    d_ir = ref["impot_revenu_restant_a_payer"] - base["impot_revenu_restant_a_payer"]
    print(f"N={n:>6}  construction {t_build:6.2f} s | calcul référence {t_base:6.2f} s | calcul réforme {t_ref:6.2f} s | "
          f"Δ IR réforme {d_ir/ n:+.0f} €/pers")
    print("        détail réforme :", "  ".join(f"{k} {v:.2f}s" for k, v in DETAIL.items()))
    # IR seul, sur une simulation neuve (cas « on ne change que le barème IR »)
    rng = np.random.default_rng(42); sim3 = simulation(tbs_ref, n, rng)
    t = time.perf_counter(); sim3.calculate("impot_revenu_restant_a_payer", "2025"); print(f"        IR seul (simulation neuve) : {time.perf_counter()-t:.2f} s")
