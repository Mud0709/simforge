"""The finite-N speed law (R3, R3′) and 2-D Maxwell-Boltzmann (roadmap 4.5, plan R3).

Derivation (the plan's R3, written out here so the test does not rest on the code). In
mass-weighted coordinates uᵢ = √mᵢ vᵢ (each a 2-vector), the energy shell Σ mᵢ vᵢ²/2 = E is the
sphere |u|² = 2E in d = 2N dimensions. Walls destroy momentum conservation, energy is the only
invariant, and assuming ergodicity the state is uniform on that sphere (microcanonical, cited).
For a point uniform on the unit sphere S^(d−1), the marginal density of k of its coordinates w is
∝ (1 − |w|²)^((d − k)/2 − 1) on |w| < 1. With d = 2N, k = 2 the exponent is N − 2, and |w|² is
m v²/2E for a disc of mass m, whatever the other masses are (R3′: same exponent). In polar form
the speed density is f(v) ∝ v (1 − m v²/2E)^(N−2) on 0 ≤ v ≤ √(2E/m). With x = m v²/2E,
dx = (m v/E) dv, so ∫ v (1 − x)^(N−2) dv = (E/m) ∫₀¹ (1 − x)^(N−2) dx = (E/m)/(N − 1): the
normalising constant is (N − 1) m/E = 2(N − 1) m/(2E), and F(v) = 1 − (1 − x)^(N−1).
Under f, x has the Beta(1, N − 1) law, so E[x] = 1/N and E[v²] = 2E/(m N) (R4: mean KE E/N).

References used below: scipy.integrate.quad (independent numerical integration), closed forms
written in this file, the large-N asymptotics derived in the comments, and a Monte-Carlo sample
uniform on the 2N-sphere (normalised Gaussian vectors, an independent route to R3 and R3′).
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math

import numpy as np
import pytest
from scipy import integrate, stats
from simforge.physics.kinetic.speed_law import finite_n_cdf, finite_n_pdf, mb_cdf, mb_pdf

from tests.approx import rel_approx

K_B = 1.380649e-23  # J/K, exact (SI 2019)
U = 1.66053906660e-27  # kg, atomic mass constant (CODATA 2018)
M_AR = 39.948 * U  # argon
M_HE = 4.002602 * U  # helium

# quad is asked for relative 1e-13 with no absolute floor; the integrands are smooth polynomials
# (times v) on a finite interval, so Gauss-Kronrod converges to near rounding. The closed-form
# CDF 1 − (1 − x)^(N−1) loses at most a few N·ε ≈ 1e-14 to cancellation. 1e-12 (the plan's
# figure) leaves two orders of margin over both.
QUAD_TOL = 1e-12

MASSES = [1e-27, M_HE, M_AR, 1e-20]  # kg: the schema's range ends and two real gases
NS = [2, 3, 5, 50]
TEMPS = [1.0, 300.0, 1e5]  # K: the schema's range ends and room temperature


def v_max(mass: float, energy: float) -> float:
    return math.sqrt(2.0 * energy / mass)


def quad(f, a: float, b: float) -> float:  # type: ignore[no-untyped-def]
    value, _ = integrate.quad(f, a, b, epsabs=0.0, epsrel=1e-13, limit=500)
    return float(value)


def cases() -> list[tuple[float, float, int]]:
    """(mass, energy, n) with E = n k_B T, so the speeds are physical (m/s)."""
    return [(m, n * K_B * t, n) for m in MASSES for n in NS for t in TEMPS[::2]] + [
        (M_AR, n * K_B * 300.0, n) for n in NS
    ]


@pytest.mark.parametrize(("mass", "energy", "n"), cases())
def test_finite_n_pdf_is_normalised(mass: float, energy: float, n: int) -> None:
    total = quad(lambda v: float(finite_n_pdf(v, mass, energy, n)), 0.0, v_max(mass, energy))
    assert total == rel_approx(1.0, QUAD_TOL)


@pytest.mark.parametrize(("mass", "energy", "n"), cases())
def test_finite_n_cdf_is_the_integral_of_the_pdf(mass: float, energy: float, n: int) -> None:
    vm = v_max(mass, energy)
    for q in (0.05, 0.2, 0.5, 0.8, 0.95, 1.0):
        area = quad(lambda v: float(finite_n_pdf(v, mass, energy, n)), 0.0, q * vm)
        # absolute: a CDF is a probability in [0, 1]; see QUAD_TOL
        assert abs(float(finite_n_cdf(q * vm, mass, energy, n)) - area) <= QUAD_TOL


@pytest.mark.parametrize("n", NS)
def test_finite_n_mean_square_speed_is_2e_over_mn(n: int) -> None:
    # R4: E[v²] = 2E/(m N), i.e. a mean kinetic energy E/N per disc
    energy = n * K_B * 300.0
    vm = v_max(M_AR, energy)
    mean_v2 = quad(lambda v: v * v * float(finite_n_pdf(v, M_AR, energy, n)), 0.0, vm)
    assert mean_v2 == rel_approx(2.0 * energy / (M_AR * n), QUAD_TOL)


def test_finite_n_support_and_ends() -> None:
    n, energy = 5, 5 * K_B * 300.0
    vm = v_max(M_AR, energy)
    assert float(finite_n_cdf(0.0, M_AR, energy, n)) == 0.0
    # at v_max, (1 − x) = 0 up to the rounding of √ then squaring: F is 1 to within a few ε
    assert abs(float(finite_n_cdf(vm, M_AR, energy, n)) - 1.0) <= 4 * 2.0**-52
    for v in (-1.0, 1.5 * vm, 10.0 * vm):  # outside [0, v_max]: density 0, CDF clipped
        assert float(finite_n_pdf(v, M_AR, energy, n)) == 0.0
    assert float(finite_n_cdf(-1.0, M_AR, energy, n)) == 0.0
    assert float(finite_n_cdf(1.5 * vm, M_AR, energy, n)) == 1.0
    assert float(finite_n_cdf(10.0 * vm, M_AR, energy, n)) == 1.0


def test_finite_n_hand_values() -> None:
    # N = 2: f(v) = (m/E) v (the exponent N − 2 is 0), F(v) = m v²/(2E)
    energy = 2 * K_B * 300.0
    v = 0.3 * v_max(M_AR, energy)
    # a handful of roundings each side: 8ε relative
    assert float(finite_n_pdf(v, M_AR, energy, 2)) == rel_approx(M_AR / energy * v, 8 * 2.0**-52)
    assert float(finite_n_cdf(v, M_AR, energy, 2)) == rel_approx(
        M_AR * v * v / (2 * energy), 8 * 2.0**-52
    )
    # N = 3 at x = 1/2: f = 2·2·(m/2E)·v·(1/2), F = 1 − 1/4
    energy = 3 * K_B * 300.0
    v = math.sqrt(energy / M_AR)  # x = m v²/2E = 1/2
    assert float(finite_n_pdf(v, M_AR, energy, 3)) == rel_approx(
        2 * M_AR / energy * v * 0.5, 16 * 2.0**-52
    )
    assert float(finite_n_cdf(v, M_AR, energy, 3)) == rel_approx(0.75, 16 * 2.0**-52)


def test_arrays_are_accepted_elementwise() -> None:
    n, energy = 5, 5 * K_B * 300.0
    vs = np.linspace(-10.0, 1.2 * v_max(M_AR, energy), 37)
    pdf = np.asarray(finite_n_pdf(vs, M_AR, energy, n))
    cdf = np.asarray(finite_n_cdf(vs, M_AR, energy, n))
    assert pdf.shape == vs.shape
    assert cdf.shape == vs.shape
    for k, v in enumerate(vs):
        # same formula, scalar against vector path: equal to the last bits (4ε)
        assert pdf[k] == rel_approx(float(finite_n_pdf(float(v), M_AR, energy, n)), 4 * 2.0**-52)
        assert cdf[k] == rel_approx(float(finite_n_cdf(float(v), M_AR, energy, n)), 4 * 2.0**-52)
    kt = K_B * 300.0
    mb = np.asarray(mb_cdf(np.abs(vs), M_AR, kt))
    assert mb.shape == vs.shape


# --- Maxwell-Boltzmann (2-D) -------------------------------------------------------------------


@pytest.mark.parametrize("mass", MASSES)
@pytest.mark.parametrize("temp", TEMPS)
def test_mb_is_normalised_and_cdf_is_its_integral(mass: float, temp: float) -> None:
    kt = K_B * temp
    scale = math.sqrt(kt / mass)
    # the tail beyond 40 scale is exp(−800): far below 1e-300, so truncation is not an error
    pieces = [
        quad(lambda v: float(mb_pdf(v, mass, kt)), a * scale, b * scale)
        for a, b in ((0, 1), (1, 3), (3, 8), (8, 40))
    ]
    assert math.fsum(pieces) == rel_approx(1.0, QUAD_TOL)
    for q in (0.3, 1.0, 2.0, 4.0):
        area = quad(lambda v: float(mb_pdf(v, mass, kt)), 0.0, q * scale)
        assert abs(float(mb_cdf(q * scale, mass, kt)) - area) <= QUAD_TOL
    # hand value: at v = √(2kT/m), F = 1 − e^(−1); a few roundings (8ε)
    v1 = math.sqrt(2.0 * kt / mass)
    assert float(mb_cdf(v1, mass, kt)) == rel_approx(1.0 - math.exp(-1.0), 8 * 2.0**-52)
    # mean square speed 2kT/m (2-D equipartition); split for quad's adaptivity
    m2 = math.fsum(
        quad(lambda v: v * v * float(mb_pdf(v, mass, kt)), a * scale, b * scale)
        for a, b in ((0, 1), (1, 3), (3, 8), (8, 40))
    )
    assert m2 == rel_approx(2.0 * kt / mass, QUAD_TOL)


# --- the N → ∞ limit ---------------------------------------------------------------------------


def sup_gap(n: int, mass: float = M_AR, temp: float = 300.0) -> float:
    """sup_v |F_N(v) − F_MB(v)| with E = N k_B T, on a grid fine enough (see below)."""
    kt = K_B * temp
    energy = n * kt
    vs = np.linspace(0.0, min(v_max(mass, energy), 12.0 * math.sqrt(kt / mass)), 400_001)
    exact_mb = 1.0 - np.exp(-mass * vs * vs / (2.0 * kt))  # independent closed form
    return float(np.max(np.abs(np.asarray(finite_n_cdf(vs, mass, energy, n)) - exact_mb)))


# Large-N asymptotics with y = m v²/2kT, E = N kT: (N − 1) ln(1 − y/N) = −y + (y − y²/2)/N + O(N⁻²),
# so F_N − F_MB = −e^(−y)(y − y²/2)/N + O(N⁻²). Its largest size is at y = 2 − √2, giving
# N·gap → c = (√2 − 1) e^(−(2 − √2)) ≈ 0.2306 (the plan's "≤ 0.005 for N ≥ 50": 0.0047).
C_GAP = (math.sqrt(2.0) - 1.0) * math.exp(-(2.0 - math.sqrt(2.0)))


def test_finite_n_law_tends_to_maxwell_boltzmann() -> None:
    gaps = {n: sup_gap(n) for n in (50, 200, 1000)}
    assert gaps[50] > gaps[200] > gaps[1000]
    assert gaps[50] <= 0.005  # the plan's statement for N ≥ 50 (D6, G5)
    assert gaps[1000] < 2e-3
    # N·gap → c with an O(1/N) relative correction (next term of the expansion above); 2/N
    # allows a coefficient of 2 on it. The grid (step ≤ 3e-5 in y units near the peak) costs
    # at most ~1e-10 in the sup, negligible here.
    for n, g in gaps.items():
        assert abs(n * g / C_GAP - 1.0) <= 2.0 / n


def test_planted_gap_at_n2_is_half_minus_half_ln2() -> None:
    # N = 2, E = 2kT: F₂ = x, F_MB = 1 − e^(−2x) with x = m v²/2E; (1 − x) − e^(−2x) peaks at
    # x = ln2/2 with value 1/2 − ln2/2 ≈ 0.1534 (the plan's 0.153). Grid step 1e-5 in x near a
    # smooth maximum costs ~1e-10: tolerance 1e-8.
    gap = sup_gap(2)
    assert abs(gap - (0.5 - math.log(2.0) / 2.0)) <= 1e-8


# --- independent route: uniform points on the 2N-sphere ------------------------------------------


def sphere_speeds(masses: list[float], energy: float, size: int, seed: int) -> np.ndarray:
    """Speeds of every disc for `size` states uniform on Σ mᵢ vᵢ²/2 = E (Gaussian, normalised)."""
    rng = np.random.default_rng(seed)
    g = rng.standard_normal((size, 2 * len(masses)))
    u = g / np.linalg.norm(g, axis=1, keepdims=True) * math.sqrt(2.0 * energy)
    m = np.repeat(np.asarray(masses), 2)
    v = u / np.sqrt(m)
    return np.hypot(v[:, 0::2], v[:, 1::2])


def test_sphere_sample_follows_r3_and_r3prime() -> None:
    # Fixed seeds (recorded; never re-seeded). α = 0.001 as G5. 20,000 states per case.
    n, energy = 5, 5 * K_B * 300.0
    one = sphere_speeds([M_AR] * n, energy, 20_000, seed=4501)[:, 0]
    p1 = stats.kstest(one, lambda v: np.asarray(finite_n_cdf(v, M_AR, energy, n))).pvalue
    assert p1 >= 1e-3
    # R3′: three helium and two argon discs; each species keeps the exponent N − 2
    masses = [M_HE] * 3 + [M_AR] * 2
    sp = sphere_speeds(masses, energy, 20_000, seed=4502)
    p_he = stats.kstest(sp[:, 0], lambda v: np.asarray(finite_n_cdf(v, M_HE, energy, n))).pvalue
    p_ar = stats.kstest(sp[:, 4], lambda v: np.asarray(finite_n_cdf(v, M_AR, energy, n))).pvalue
    assert p_he >= 1e-3
    assert p_ar >= 1e-3
    # power: at N = 5 the MB gap is ≈ c/5 ≈ 0.046, far above the 1.95/√20000 ≈ 0.014 critical
    # value, so Maxwell-Boltzmann (kT = E/N) must be rejected on the same sample
    p_mb = stats.kstest(one, lambda v: np.asarray(mb_cdf(v, M_AR, energy / n))).pvalue
    assert p_mb < 1e-3
