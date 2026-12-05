"""Two-body orbits: elements, exact state, model and checks (roadmap 4.3, slice 1).

Plan ``docs/plans/ROADMAP_4_3_PLAN.md`` (decisions O1-O10, references R2-R8). Interface fixed
before the build: ``simforge.physics.orbits.two_body`` (``G``, ``E_MAX``, ``MIN_SEPARATION``,
``MAX_PERIODS``, ``Elements``, ``elements``, ``anomaly_at``, ``state_at``, ``barycentric``),
``schemas.TwoBodyRequest``, ``schemas.PRESETS`` and ``model.run``.

Independent references (never the code's own output):

* ``Ref``: the orbit of the float input computed at 50 digits (``decimal``) from the textbook
  definitions: mu = G (m1 + m2), energy = v^2/2 - mu/r, h = x vy - y vx, the eccentricity
  vector (vy h, -vx h)/mu - r/|r|, a = -mu / (2 energy), n = sqrt(mu / a^3), T = 2 pi / n. Since
  ``Decimal(x)`` is exact, this is the orbit the code is given, with no rounding of ours.
* closed forms at the apsides (R2), vis-viva (R3), ``scipy.integrate.solve_ivp`` DOP853 on
  r'' = -mu r / |r|^3 (R4, R5: no code shared with the model), the swept-triangle area (R6),
  symmetries and limits (R7) and restarts (R8).

Test starts are built from chosen (a, e, E0, omega, s) by the closed form of the orbit; the
references then come from ``Ref`` of the resulting floats, never from the chosen numbers,
so the rounding of the construction is not counted against the code.

Tolerances (plan "Tolerances"; eps = 2^-52; first-order engineering bounds, not proofs):

* kappa = (1 + e)/(1 - e) is the energy's cancellation factor at periapsis (1/2 v^2 = kappa
  |energy|, mu/r = (kappa + 1)|energy|). Scalars and invariants (energy, h, a, e, the LRL
  vector, r and speed at the apsides, vis-viva): 16 eps kappa relative (absolute for e and the
  LRL vector, which are dimensionless and <= 1). A first-order count gives about 5 kappa + 3
  roundings for a from the input state; the prototype measured 2.3 eps kappa for the state's
  energy (plan O5). n and T scale as a^(-3/2) and a^(3/2), so they get 1.5 x 16 = 24 eps kappa.
* Vectors (R2, R7(b)-(e), R8): positions against a within 4 eps phi / (1 - e), velocities
  against sqrt(mu/a) within 4 eps phi / (1 - e)^2, with phi = 2 pi (k + 1)(1 + 1.5 kappa)
  after k periods (plan O5, O6): the phase error from rounding n t and from the error in n is
  amplified at periapsis by dE/dM = 1/(1 - e cos E) <= 1/(1 - e). The prototype measured a
  constant c <= 0.67 where we allow 4, so a difference of two computed runs (<= 2c) also fits.
* R4/R5: **Observed** bounds from the integration's own convergence (see those tests).
"""

# ruff: noqa: N802, N803, N806 (E, M, E0, T, R, L, D are the physics notation)

from __future__ import annotations

import math
import random
import re
from dataclasses import dataclass
from decimal import Decimal, localcontext
from typing import Any

import numpy as np
import pytest
from scipy.integrate import solve_ivp

from simforge.core.errors import ModelDomainError
from simforge.physics.orbits import model, two_body
from simforge.physics.orbits.schemas import PRESETS, TwoBodyRequest
from simforge.physics.orbits.two_body import (
    anomaly_at,
    barycentric,
    elements,
    state_at,
)
from tests.approx import rel_approx

EPS = 2.0**-52  # float64 machine epsilon
G_CODATA = 6.67430e-11  # CODATA 2018, m^3 kg^-1 s^-2
GM_SUN = 1.3271244e20  # IAU 2015 nominal, m^3 s^-2
AU = 149597870700.0  # m, exact (IAU 2012)
M_SUN = GM_SUN / G_CODATA
M_EARTH = 5.9722e24
E_HIGH = 0.99 - 1e-9  # e = 0.99 itself can round above E_MAX and be refused; kappa is the same
TWO_PI = 2.0 * math.pi
PREC = 50

Vec = tuple[float, float]


# --- 50-digit reference -------------------------------------------------------------------


def _atan_inv(k: int) -> Decimal:
    x = Decimal(1) / k
    x2 = x * x
    term = x
    total = x
    n = 1
    tiny = Decimal(10) ** -(PREC + 10)
    while True:
        term *= -x2
        n += 2
        t = term / n
        if abs(t) < tiny:  # alternating series: error below the first omitted term
            return total
        total += t


with localcontext() as _ctx:
    _ctx.prec = PREC + 10
    TWO_PI_D = 2 * (16 * _atan_inv(5) - 4 * _atan_inv(239))  # Machin's formula


def D(x: float) -> Decimal:
    return Decimal(x)  # exact: every float is a finite binary fraction


@dataclass(frozen=True)
class Ref:
    mu: float
    a: float
    e: float
    ex: float
    ey: float
    h: float
    energy: float
    n: float
    period: float
    a_d: Decimal
    mu_d: Decimal


def ref_of(m1: float, m2: float, r0: Vec, v0: Vec) -> Ref:
    with localcontext() as ctx:
        ctx.prec = PREC
        mu = D(G_CODATA) * (D(m1) + D(m2))
        x, y = D(r0[0]), D(r0[1])
        vx, vy = D(v0[0]), D(v0[1])
        r = (x * x + y * y).sqrt()
        energy = (vx * vx + vy * vy) / 2 - mu / r
        h = x * vy - y * vx
        ex = vy * h / mu - x / r
        ey = -vx * h / mu - y / r
        e = (ex * ex + ey * ey).sqrt()
        a = -mu / (2 * energy)
        n = (mu / (a * a * a)).sqrt()
        period = TWO_PI_D / n
        return Ref(
            float(mu), float(a), float(e), float(ex), float(ey), float(h), float(energy),
            float(n), float(period), a, mu,
        )  # fmt: skip


# --- tolerances ---------------------------------------------------------------------------


def kappa(e: float) -> float:
    return (1.0 + e) / (1.0 - e)


def phi(k: float, e: float) -> float:
    return TWO_PI * (k + 1.0) * (1.0 + 1.5 * kappa(e))


def pos_tol(a: float, e: float, k: float) -> float:
    return 4 * EPS * phi(k, e) * a / (1.0 - e)


def vel_tol(mu: float, a: float, e: float, k: float) -> float:
    return 4 * EPS * phi(k, e) * math.sqrt(mu / a) / (1.0 - e) ** 2


def dist(p: Vec, q: Vec) -> float:
    return math.hypot(p[0] - q[0], p[1] - q[1])


def rot(p: Vec, ang: float) -> Vec:
    c, s = math.cos(ang), math.sin(ang)
    return (p[0] * c - p[1] * s, p[0] * s + p[1] * c)


# --- building starts from chosen elements (inputs only; references use Ref) ---------------


def start(mu: float, a: float, e: float, E0: float, omega: float, s: float) -> tuple[Vec, Vec]:
    """The relative state at eccentric anomaly E0 of the orbit (a, e, omega, sense s)."""
    ome = 1.0 - e
    sh = math.sin(0.5 * E0) ** 2
    root = math.sqrt(ome * (1.0 + e))
    xp = a * (ome - 2.0 * sh)
    yp = s * a * root * math.sin(E0)
    r = a * (ome + 2.0 * e * sh)
    k = math.sqrt(mu * a) / r
    vp = (-k * math.sin(E0), s * k * root * math.cos(E0))
    return rot((xp, yp), omega), rot(vp, omega)


def periapsis_on_x(mu: float, a: float, e: float, s: float) -> tuple[Vec, Vec]:
    """Periapsis on +x moving in s*y: the exact float input then has r.v = 0 exactly and its
    eccentricity vector exactly on the x axis, so its periapsis is exactly at t = 0."""
    rp = a * (1.0 - e)
    vp = math.sqrt(mu * (1.0 + e) / (a * (1.0 - e)))
    return (rp, 0.0), (0.0, s * vp)


MU_ES = G_CODATA * (M_SUN + M_EARTH)


def request(r0: Vec, v0: Vec, duration: float, n: int = 401, m1: float = M_SUN,
            m2: float = M_EARTH) -> TwoBodyRequest:  # fmt: skip
    return TwoBodyRequest(
        m1=m1, m2=m2, x0=r0[0], y0=r0[1], vx0=v0[0], vy0=v0[1], duration=duration, n_samples=n
    )


def test_constants() -> None:
    assert two_body.G == 6.67430e-11
    assert two_body.E_MAX == 0.99
    assert two_body.MIN_SEPARATION == 1.0
    assert two_body.MAX_PERIODS == 1000
    assert model.MODEL_INFO.id == "physics.orbits.two_body"
    assert model.MODEL_INFO.version == "1.0.0"
    assert model.UNITS
    assert model.ASSUMPTIONS


# --- elements against the 50-digit reference (O2) -----------------------------------------

CASES = [(e, s) for e in (0.0, 0.0167, 0.5, 0.967, E_HIGH) for s in (1.0, -1.0)]


@pytest.mark.parametrize(("e", "s"), CASES)
@pytest.mark.parametrize("E0", [0.0, 2.0, 4.0])
def test_elements_match_the_exact_reference(e: float, s: float, E0: float) -> None:
    r0, v0 = start(MU_ES, AU, e, E0, 0.7, s)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    el = elements(M_SUN, M_EARTH, r0, v0)
    k16 = 16 * EPS * kappa(e)
    assert el.mu == rel_approx(ref.mu, 4 * EPS)  # G (m1 + m2): two roundings
    assert el.a == rel_approx(ref.a, k16)
    assert el.energy == rel_approx(ref.energy, k16)
    assert el.h == rel_approx(ref.h, k16)
    assert abs(el.e - ref.e) <= k16
    assert abs(el.one_minus_e - (1.0 - ref.e)) <= k16
    assert dist(el.e_vec, (ref.ex, ref.ey)) <= k16
    assert el.n == rel_approx(ref.n, 1.5 * k16)
    assert el.period == rel_approx(ref.period, 1.5 * k16)
    assert el.s == s
    if e >= 0.1:
        # omega is the angle of e_vec: an error k16 in e_vec turns it by at most k16 / e.
        d = abs(el.omega - math.atan2(ref.ey, ref.ex)) % TWO_PI
        assert min(d, TWO_PI - d) <= k16 / e


# --- the start is reproduced (Acceptance 5: E0 from atan2 with omega, s = sign(h)) ---------


@pytest.mark.parametrize("s", [1.0, -1.0])
@pytest.mark.parametrize("theta", [0.0, 1.0, 2.5, -2.0, 4.0])
def test_circular_start_at_theta_stays_on_its_circle(theta: float, s: float) -> None:
    # A mutant taking E0 from (r.v, 1 - r/a) apart from omega puts this start at angle 0
    # (an error up to 2R); here the start must be reproduced at theta.
    R = AU
    vc = math.sqrt(MU_ES / R)
    r0 = (R * math.cos(theta), R * math.sin(theta))
    v0 = (-s * vc * math.sin(theta), s * vc * math.cos(theta))
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    el = elements(M_SUN, M_EARTH, r0, v0)
    r, v = state_at(el, 0.0)
    assert dist(r, r0) <= pos_tol(R, 0.0, 0.0)
    assert dist(v, v0) <= vel_tol(MU_ES, R, 0.0, 0.0)
    # Along the circle: angle theta + s n t. The float input is circular only to rounding
    # (e_ref of a few eps, a_ref within a few eps of R), which moves the exact orbit by a few
    # eps R per period, inside the k = 1 vector bound (about 126 eps R).
    for j in range(17):
        t = ref.period * j / 16
        ang = theta + s * ref.n * t
        r, v = state_at(el, t)
        assert dist(r, (R * math.cos(ang), R * math.sin(ang))) <= pos_tol(R, 0.0, 1.0)
        assert dist(v, (-s * vc * math.sin(ang), s * vc * math.cos(ang))) <= vel_tol(
            MU_ES, R, 0.0, 1.0
        )
        # R7(a): constant r and speed sqrt(mu/r) to rounding (16 eps kappa, kappa = 1).
        assert math.hypot(*r) == rel_approx(R, 16 * EPS)
        assert math.hypot(*v) == rel_approx(vc, 16 * EPS)


@pytest.mark.parametrize(("e", "s"), [c for c in CASES if c[0] > 0.0])
@pytest.mark.parametrize("E0", [1.0, 2.5, 4.0, 5.5])
def test_state_at_zero_reproduces_any_start(e: float, s: float, E0: float) -> None:
    # E0 = 4.0 and 5.5 lie after apoapsis: an acos mutant loses the sign of sin E0 there.
    # s = -1 is retrograde: dropping s = sign(h) reflects the orbit.
    r0, v0 = start(MU_ES, AU, e, E0, 0.7, s)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    el = elements(M_SUN, M_EARTH, r0, v0)
    r, v = state_at(el, 0.0)
    assert dist(r, r0) <= pos_tol(ref.a, e, 0.0)
    assert dist(v, v0) <= vel_tol(ref.mu, ref.a, e, 0.0)


def test_anomaly_at_start_and_kepler_residual() -> None:
    # Built at E0 = 1 with e = 0.5: the input's rounding (about 10 eps relative, amplified by
    # kappa = 3 in a and e) moves the recovered E0 by far less than 1e-12 rad.
    e, E0 = 0.5, 1.0
    r0, v0 = start(MU_ES, AU, e, E0, 0.7, 1.0)
    el = elements(M_SUN, M_EARTH, r0, v0)
    M, E, it = anomaly_at(el, 0.0)
    assert abs(E - E0) <= 1e-12
    assert abs(M - (E0 - e * math.sin(E0))) <= 1e-12
    for t in (0.0, 0.3 * el.period, 7.77 * el.period):
        M, E, it = anomaly_at(el, t)
        assert 0.0 <= M < TWO_PI
        assert it <= 16
        # Kepler residual, KP-C4's bound 8 eps 2 pi (see test_orbits_kepler.py).
        with localcontext() as ctx:
            ctx.prec = PREC
            res = D(E) - D(el.e) * D(math.sin(E)) - D(M)
        # math.sin adds at most 1 ulp of |sin E| <= 1 (2 eps) to our own evaluation.
        assert abs(float(res)) <= 8 * EPS * TWO_PI + 2 * EPS


# --- R2: apsides and timing ---------------------------------------------------------------


@pytest.mark.parametrize(("e", "s"), [c for c in CASES if c[0] > 0.0])
def test_r2_periapsis_apoapsis_and_timing(e: float, s: float) -> None:
    r0, v0 = periapsis_on_x(MU_ES, AU, e, s)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    el = elements(M_SUN, M_EARTH, r0, v0)
    k16 = 16 * EPS * kappa(e)
    ra = ref.a * (1.0 + ref.e)
    rp = math.hypot(*r0)
    va = abs(ref.h) / ra  # h = r v at an apsis
    vp = math.sqrt(ref.mu * (1.0 + ref.e) / (ref.a * (1.0 - ref.e)))  # vis-viva at periapsis
    va_visviva = math.sqrt(ref.mu * (1.0 - ref.e) / (ref.a * (1.0 + ref.e)))
    assert va == rel_approx(va_visviva, 8 * EPS)  # two closed forms of one number
    checks = [
        (0.0, r0, v0, rp, vp, 0.0),
        (ref.period / 2, (-ra, 0.0), (0.0, -s * va), ra, va, 0.5),
        (ref.period, r0, v0, rp, vp, 1.0),
    ]
    for t, r_exp, v_exp, r_mag, v_mag, k in checks:
        r, v = state_at(el, t)
        ptol = pos_tol(ref.a, e, k)
        vtol = vel_tol(ref.mu, ref.a, e, k)
        assert dist(r, r_exp) <= ptol, (t, r, r_exp)
        assert dist(v, v_exp) <= vtol, (t, v, v_exp)
        # r and the speed are stationary at the apsides, so the phase error does not move
        # them to first order: scalar bound.
        assert math.hypot(*r) == rel_approx(r_mag, k16)
        assert math.hypot(*v) == rel_approx(v_mag, k16)
        # r.v = 0 at both apsides, to first order in the vector errors above.
        assert abs(r[0] * v[0] + r[1] * v[1]) <= r_mag * vtol + v_mag * ptol


# --- R3: vis-viva at every sample ---------------------------------------------------------


def _vis_viva_misfit(mu: float, a: float, r: Vec, v: Vec) -> float:
    """|v^2 / (mu (2/r - 1/a)) - 1| at 50 digits from the floats given (no rounding of ours)."""
    with localcontext() as ctx:
        ctx.prec = PREC
        x, y, vx, vy = D(r[0]), D(r[1]), D(v[0]), D(v[1])
        rr = (x * x + y * y).sqrt()
        rhs = D(mu) * (2 / rr - 1 / D(a))
        return float(abs((vx * vx + vy * vy) / rhs - 1))


# Evaluated with the run's own mu and a, so it checks the state's consistency with them (a
# b = a(1 - e^2) mutant breaks it by a factor of order e^2). Our side adds no rounding; the
# state's rounding is amplified at apoapsis by (2/r) / (2/r - 1/a) = 2/(1 - e) <= 2 kappa.


@pytest.mark.parametrize("name", sorted(PRESETS))
def test_r3_vis_viva_on_every_preset(name: str) -> None:
    comp = model.run(TwoBodyRequest(**PRESETS[name]))
    el = comp.elements
    bound = 16 * EPS * kappa(el.e)
    for k in range(len(comp.samples_t)):
        r = (comp.x[k], comp.y[k])
        v = (comp.vx[k], comp.vy[k])
        assert _vis_viva_misfit(el.mu, el.a, r, v) <= bound, (name, k)


def test_r3_vis_viva_on_random_bound_states() -> None:
    rng = random.Random(20261205)
    done = 0
    while done < 20:
        r = AU * rng.uniform(0.2, 5.0)
        ang = rng.uniform(-math.pi, math.pi)
        vesc = math.sqrt(2 * MU_ES / r)
        speed = vesc * rng.uniform(0.2, 0.97)
        dirv = rng.uniform(-math.pi, math.pi)
        r0 = (r * math.cos(ang), r * math.sin(ang))
        v0 = (speed * math.cos(dirv), speed * math.sin(dirv))
        ref = ref_of(M_SUN, M_EARTH, r0, v0)
        if ref.e > 0.95:
            continue
        done += 1
        el = elements(M_SUN, M_EARTH, r0, v0)
        bound = 16 * EPS * kappa(ref.e)
        for j in range(64):
            rr, vv = state_at(el, 3.0 * ref.period * j / 63)
            assert _vis_viva_misfit(el.mu, el.a, rr, vv) <= bound, (r0, v0, j)


# --- R4 and R5: an independent integration (Observed bounds) ------------------------------


def integrate(r0: Vec, v0: Vec, mu: float, ts: list[float], rtol: float) -> np.ndarray:
    """DOP853 on r'' = -mu r/|r|^3 in units of L = |r0| and tau = sqrt(L^3/mu); returns the
    positions (2, len(ts)) in metres. atol = 1e-3 rtol on components of order 1."""
    L = math.hypot(*r0)
    tau = math.sqrt(L**3 / mu)
    y0 = [r0[0] / L, r0[1] / L, v0[0] * tau / L, v0[1] * tau / L]

    def rhs(_t: float, y: np.ndarray) -> list[float]:
        r3 = (y[0] * y[0] + y[1] * y[1]) ** 1.5
        return [y[2], y[3], -y[0] / r3, -y[1] / r3]

    t_eval = np.array(ts) / tau
    sol = solve_ivp(rhs, (0.0, t_eval[-1]), y0, method="DOP853", rtol=rtol, atol=rtol * 1e-3,
                    t_eval=t_eval)  # fmt: skip
    assert sol.success
    return np.asarray(sol.y[:2]) * L


R4_CASES = [
    (a, e, s)
    for (a, e) in ((AU, 0.0), (AU, 0.0167), (17.83 * AU, 0.967), (AU, E_HIGH))
    for s in (1.0, -1.0)
]


@pytest.mark.parametrize(("a", "e", "s"), R4_CASES)
def test_r4_exact_positions_match_an_independent_integration(a: float, e: float, s: float) -> None:
    # Observed bound, not a guaranteed error bound. DOP853's error is proportional to rtol
    # (the prototype: halving rtol halves it), so the error of the rtol run is about twice
    # the difference between the rtol and rtol/2 runs ("self"). We allow 4 x self (a factor
    # 2 over the observed ratio, which was at most 2.1), and require the model-integration
    # difference to shrink when rtol is halved (observed ratio 0.51-0.53; we allow 0.75):
    # the difference is then the integrator's, not the model's (whose own error, about
    # eps phi / (1 - e) of a, is far below).
    r0, v0 = start(MU_ES, a, e, 0.4, 0.7, s)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    el = elements(M_SUN, M_EARTH, r0, v0)
    ts = [ref.period * k / 200 for k in range(201)]
    exact = np.array([state_at(el, t)[0] for t in ts]).T
    coarse = integrate(r0, v0, ref.mu, ts, 1e-12)
    fine = integrate(r0, v0, ref.mu, ts, 5e-13)

    def dmax(p: np.ndarray, q: np.ndarray) -> float:
        return float(np.max(np.hypot(p[0] - q[0], p[1] - q[1]))) / ref.a

    self_conv = dmax(coarse, fine)
    d_coarse = dmax(exact, coarse)
    d_fine = dmax(exact, fine)
    assert d_coarse <= 4 * self_conv, (d_coarse, self_conv)
    assert d_fine <= 0.75 * d_coarse, (d_fine, d_coarse)


@pytest.mark.parametrize("a_au", [0.1, 1.0, 10.0])
def test_r5_the_integrated_orbit_closes_at_the_keplerian_period(a_au: float) -> None:
    # Kepler's third law, independently: T = 2 pi sqrt(a^3/mu) (from Ref) is the time the
    # integrator takes to return to the start. Closure within 4 x the rtol self-convergence
    # (Observed, as in R4); a period off by 1e-6 misses by about 2 pi 1e-6 (v / n a) a,
    # >= 4.6e-6 a at e = 0.3, so the closure pins T far more tightly than 1e-6.
    e = 0.3
    r0, v0 = start(MU_ES, a_au * AU, e, 0.4, 0.7, 1.0)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    T = ref.period
    ends = {}
    for rtol in (1e-12, 5e-13):
        p = integrate(r0, v0, ref.mu, [0.5 * T, T], rtol)
        ends[rtol] = (float(p[0][-1]), float(p[1][-1]))
    self_conv = dist(ends[1e-12], ends[5e-13]) / ref.a
    closure = dist(ends[1e-12], r0) / ref.a
    assert closure <= 4 * self_conv + 64 * EPS, (closure, self_conv)
    off = integrate(r0, v0, ref.mu, [0.5 * T, T * (1 + 1e-6)], 1e-12)
    assert dist((float(off[0][-1]), float(off[1][-1])), r0) / ref.a >= 1e-6
    el = elements(M_SUN, M_EARTH, r0, v0)
    assert el.period == rel_approx(T, 24 * EPS * kappa(e))


# --- R6: equal areas ----------------------------------------------------------------------


def _triangle_misfit(comp: Any, h: float) -> float:
    n = len(comp.samples_t)
    dt = comp.samples_t[-1] / (n - 1)
    worst = 0.0
    for k in range(n - 1):
        cross = comp.x[k] * comp.y[k + 1] - comp.y[k] * comp.x[k + 1]
        worst = max(worst, abs(0.5 * abs(cross) / (0.5 * abs(h) * dt) - 1.0))
    return worst


@pytest.mark.parametrize("e", [0.0, 0.5])
@pytest.mark.parametrize("s", [1.0, -1.0])
def test_r6_swept_triangles_converge_to_equal_areas_at_second_order(e: float, s: float) -> None:
    # The sector swept in dt has area |h| dt / 2 exactly (Kepler's second law); the thin
    # triangle misses it by the segment between chord and arc, relative error c dt^2. Halving
    # dt must divide the worst misfit by 4: the next term is O(dt^4), relative (2 pi / 1000)^2
    # times a factor of order kappa, so the ratio is 4 within 1 % (prototype: 3.9997); we
    # allow [3.9, 4.1]. Our cross products add about eps / (n dt) ~ 1e-13, negligible.
    r0, v0 = start(MU_ES, AU, e, 0.0, 0.7, s)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    m1 = _triangle_misfit(model.run(request(r0, v0, ref.period, 1001)), ref.h)
    m2 = _triangle_misfit(model.run(request(r0, v0, ref.period, 2001)), ref.h)
    assert 3.9 <= m1 / m2 <= 4.1, (m1, m2)


@pytest.mark.parametrize("e", [0.0, 0.5, 0.967])
def test_r6_areal_velocity_is_half_h_at_every_sample(e: float) -> None:
    # The dt -> 0 limit of the triangles: |x vy - y vx| / 2 = |h| / 2, to 16 eps kappa.
    r0, v0 = start(MU_ES, AU, e, 1.0, 0.7, 1.0)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    comp = model.run(request(r0, v0, 2 * ref.period, 401))
    for av in comp.areal_velocity:
        assert av == rel_approx(0.5 * abs(ref.h), 16 * EPS * kappa(e))


# --- R7: limits and symmetries ------------------------------------------------------------


def test_r7a_nearly_circular_orbit_is_continuous_with_the_circle() -> None:
    # e = 1e-12 and e = 0 with the same a, periapsis at theta = 1: the exact orbits differ by
    # at most about 2 e a = 2e-12 a over a period (x' = a(cos E - e), |E - M| <= e), plus
    # rounding of order 100 eps a; the plan's 1e-11 a leaves a factor 5. omega may jump.
    theta = 1.0
    runs = []
    for e in (0.0, 1e-12):
        rp, vp = periapsis_on_x(MU_ES, AU, e, 1.0)
        r0, v0 = rot(rp, theta), rot(vp, theta)
        runs.append(elements(M_SUN, M_EARTH, r0, v0))
    T = runs[0].period
    for j in range(33):
        t = T * j / 32
        assert dist(state_at(runs[0], t)[0], state_at(runs[1], t)[0]) <= 1e-11 * AU


SYM_CASES = [(e, s) for e in (0.5, 0.967) for s in (1.0, -1.0)]


@pytest.mark.parametrize(("e", "s"), SYM_CASES)
def test_r7b_mirror_start_gives_mirror_orbit(e: float, s: float) -> None:
    r0, v0 = start(MU_ES, AU, e, 2.0, 0.7, s)
    el = elements(M_SUN, M_EARTH, r0, v0)
    elm = elements(M_SUN, M_EARTH, (r0[0], -r0[1]), (v0[0], -v0[1]))
    assert elm.h == rel_approx(-el.h, 16 * EPS * kappa(e))
    assert elm.s == -el.s
    for j in range(25):
        t = 2.0 * el.period * j / 24
        r, v = state_at(el, t)
        rm, vm = state_at(elm, t)
        assert dist(rm, (r[0], -r[1])) <= pos_tol(el.a, e, 2.0)
        assert dist(vm, (v[0], -v[1])) <= vel_tol(el.mu, el.a, e, 2.0)


@pytest.mark.parametrize(("e", "s"), SYM_CASES)
@pytest.mark.parametrize("alpha", [1.0, -2.5])
def test_r7c_rotated_start_gives_rotated_orbit(e: float, s: float, alpha: float) -> None:
    # The rotated input carries a few eps of rounding, which changes n by a few eps kappa:
    # the phi term 1.5 kappa covers it.
    r0, v0 = start(MU_ES, AU, e, 2.0, 0.7, s)
    el = elements(M_SUN, M_EARTH, r0, v0)
    elr = elements(M_SUN, M_EARTH, rot(r0, alpha), rot(v0, alpha))
    for j in range(25):
        t = 2.0 * el.period * j / 24
        r, v = state_at(el, t)
        rr, vr = state_at(elr, t)
        assert dist(rr, rot(r, alpha)) <= pos_tol(el.a, e, 2.0)
        assert dist(vr, rot(v, alpha)) <= vel_tol(el.mu, el.a, e, 2.0)


@pytest.mark.parametrize("name", sorted(PRESETS))
def test_r7d_barycentre_stays_at_the_origin(name: str) -> None:
    # x1 = -(m2/M) x and x2 = (m1/M) x: each is a few roundings (<= 3 eps relative) from
    # exact, so m1 x1 + m2 x2 = 0 up to 4 eps (m1|x1| + m2|x2|), and x2 - x1 = x up to
    # 8 eps |x| (|x1| + |x2| = |x|). Since m1 r1 + m2 r2 = 0 at every sample, its time
    # derivative, the total momentum, is zero too; checked directly on velocities below.
    req = TwoBodyRequest(**PRESETS[name])
    comp = model.run(req)
    m1, m2 = req.m1, req.m2
    for k in range(len(comp.samples_t)):
        for b1, b2, rel in (
            (comp.x1[k], comp.x2[k], comp.x[k]),
            (comp.y1[k], comp.y2[k], comp.y[k]),
        ):
            assert abs(m1 * b1 + m2 * b2) <= 4 * EPS * (m1 * abs(b1) + m2 * abs(b2))
            assert abs((b2 - b1) - rel) <= 8 * EPS * abs(rel)
        v1, v2 = barycentric(m1, m2, (comp.vx[k], comp.vy[k]))
        for i in range(2):
            assert abs(m1 * v1[i] + m2 * v2[i]) <= 4 * EPS * (m1 * abs(v1[i]) + m2 * abs(v2[i]))


def test_r7e_test_mass_leaves_the_primary_still() -> None:
    # |r1| = (m2/M)|r| and r2 = (m1/M) r, each to a few roundings (4 eps).
    m1, m2 = 5.9722e24, 1.0
    r = (6.771e6, -1.234e6)
    r1, r2 = barycentric(m1, m2, r)
    big = m1 + m2
    assert math.hypot(*r1) == rel_approx(m2 / big * math.hypot(*r), 4 * EPS)
    assert math.hypot(*r1) < 1e-24 * math.hypot(*r)
    for i in range(2):
        assert r2[i] == rel_approx(m1 / big * r[i], 4 * EPS)
        assert r1[i] == rel_approx(-m2 / big * r[i], 4 * EPS)


# --- R8: round trip and restart -----------------------------------------------------------


@pytest.mark.parametrize(("e", "s"), CASES)
def test_r8_round_trip_and_restart(e: float, s: float) -> None:
    r0, v0 = start(MU_ES, AU, e, 0.4, 0.7, s)
    el = elements(M_SUN, M_EARTH, r0, v0)
    T = el.period
    for tk_periods in (0.3, 2.7, 5.1):
        tk = tk_periods * T
        rk, vk = state_at(el, tk)
        el2 = elements(M_SUN, M_EARTH, rk, vk)
        r, v = state_at(el2, 0.0)
        assert dist(r, rk) <= pos_tol(el.a, e, 0.0)
        assert dist(v, vk) <= vel_tol(el.mu, el.a, e, 0.0)
        for later in (0.37, 1.9, 10.0 - tk_periods):
            tj = tk + later * T
            k = tj / T  # periods elapsed in the original run (the larger of the two)
            r_orig, v_orig = state_at(el, tj)
            r_new, v_new = state_at(el2, tj - tk)
            assert dist(r_new, r_orig) <= pos_tol(el.a, e, k), (tk_periods, later)
            assert dist(v_new, v_orig) <= vel_tol(el.mu, el.a, e, k), (tk_periods, later)


# --- the per-run checks KP-C1..C4 on every preset (O7) and an independent recount ---------


def _invariant_misfits(comp: Any, ref: Ref) -> tuple[float, float, float]:
    """Max relative energy error, relative h error and absolute LRL error, at 50 digits from
    the run's float samples against the reference orbit of its input."""
    worst = [0.0, 0.0, 0.0]
    with localcontext() as ctx:
        ctx.prec = PREC
        mu = ref.mu_d
        for k in range(len(comp.samples_t)):
            x, y, vx, vy = D(comp.x[k]), D(comp.y[k]), D(comp.vx[k]), D(comp.vy[k])
            r = (x * x + y * y).sqrt()
            en = (vx * vx + vy * vy) / 2 - mu / r
            h = x * vy - y * vx
            ex = vy * h / mu - x / r
            ey = -vx * h / mu - y / r
            worst[0] = max(worst[0], float(abs(en / D(ref.energy) - 1)))
            worst[1] = max(worst[1], float(abs(h / D(ref.h) - 1)))
            worst[2] = max(worst[2], math.hypot(float(ex) - ref.ex, float(ey) - ref.ey))
    return worst[0], worst[1], worst[2]


def _assert_checks(comp: Any) -> None:
    el = comp.elements
    k16 = 16 * EPS * kappa(el.e)
    checks = {c.id: c for c in comp.checks}
    assert set(checks) == {"KP-C1", "KP-C2", "KP-C3", "KP-C4"}
    # Plan O7 states the checks "as ratios": the threshold is either the bound itself or 1
    # with the value given as a fraction of the bound. Either form is accepted here; the
    # bounds themselves are enforced independently by the recount in the callers.
    bounds = {"KP-C1": k16, "KP-C2": k16, "KP-C3": k16, "KP-C4": 8 * EPS * TWO_PI}
    for cid, bound in bounds.items():
        thr = checks[cid].threshold
        assert thr == 1.0 or thr == rel_approx(bound, 1e-12), (cid, thr)
    for c in checks.values():
        assert c.passed is True, (c.id, c.value, c.threshold)
        assert c.value <= c.threshold
    assert comp.kepler_max_iterations <= 16


@pytest.mark.parametrize("name", sorted(PRESETS))
def test_kp_checks_pass_on_every_preset_and_agree_with_an_independent_recount(name: str) -> None:
    req = TwoBodyRequest(**PRESETS[name])
    comp = model.run(req)
    _assert_checks(comp)
    ref = ref_of(req.m1, req.m2, (req.x0, req.y0), (req.vx0, req.vy0))
    k16 = 16 * EPS * kappa(ref.e)
    en, h, lrl = _invariant_misfits(comp, ref)
    assert en <= k16
    assert h <= k16
    assert lrl <= k16


@pytest.mark.parametrize("s", [1.0, -1.0])
def test_kp_c1_holds_through_periapsis_at_e_099(s: float) -> None:
    # Dense samples through periapsis at e = 0.99, where cos E - e and 1 - e cos E are both
    # about 1 - e: the textbook forms give about 50-120 eps kappa here (prototype), the
    # cancellation-free forms about 3 eps kappa; the bound is 16 eps kappa (Acceptance 5).
    e = E_HIGH
    E0 = -0.5
    r0, v0 = start(MU_ES, AU, e, E0, 0.7, s)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    M0 = E0 - e * math.sin(E0)  # < 0: the run goes from E0 to -E0 through periapsis
    comp = model.run(request(r0, v0, 2 * abs(M0) / ref.n, 2001))
    _assert_checks(comp)
    en, h, lrl = _invariant_misfits(comp, ref)
    k16 = 16 * EPS * kappa(e)
    assert en <= k16
    assert h <= k16
    assert lrl <= k16


# --- the model's samples and bookkeeping (O9) ---------------------------------------------


def test_model_samples_energy_split_and_lengths() -> None:
    e = 0.5
    r0, v0 = start(MU_ES, AU, e, 1.0, 0.7, -1.0)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    duration = 1.3 * ref.period
    n = 257
    comp = model.run(request(r0, v0, duration, n))
    assert comp.samples_t[0] == 0.0
    for k, t in enumerate(comp.samples_t):
        if k:
            # t_k = duration k / (n - 1): two roundings
            assert t == rel_approx(duration * k / (n - 1), 2 * EPS)
    for name in ("x1", "y1", "x2", "y2", "x", "y", "vx", "vy", "r", "kinetic", "potential",
                 "total", "areal_velocity"):  # fmt: skip
        assert len(getattr(comp, name)) == n, name
    mred = M_SUN * M_EARTH / (M_SUN + M_EARTH)
    k16 = 16 * EPS * kappa(e)
    for k in range(n):
        x, y, vx, vy = comp.x[k], comp.y[k], comp.vx[k], comp.vy[k]
        # r from the orbit's own form vs |(x, y)|: each within a few eps of the exact distance
        assert comp.r[k] == rel_approx(math.hypot(x, y), k16)
        # 1/2 mu_red |v|^2 and -G m1 m2 / r: at most about 6 roundings each from these floats
        assert comp.kinetic[k] == rel_approx(0.5 * mred * (vx * vx + vy * vy), 8 * EPS)
        assert comp.potential[k] == rel_approx(-G_CODATA * M_SUN * M_EARTH / comp.r[k], 8 * EPS)
        # the total is mu_red times the specific energy of the input (an invariant)
        assert comp.total[k] == rel_approx(mred * ref.energy, k16)
    assert isinstance(comp.summary, dict)
    assert isinstance(comp.notes, list)
    assert comp.elapsed_ms >= 0.0


@pytest.mark.parametrize(
    ("E0", "s", "periods", "peri", "apo"),
    [
        # e = 0.5, M0 = E0 - e sin E0. E0 = 1: M0 = 0.579, periapsis at 0.908 T, apoapsis at
        # 0.408 T and 1.408 T; E0 = 4: M0 = 4.378, periapsis at 0.303 T and 1.303 T,
        # apoapsis at 0.803 T. No passage lies near 0 or the end.
        (1.0, 1.0, 1.5, 1, 2),
        (1.0, -1.0, 1.5, 1, 2),
        (4.0, 1.0, 1.6, 2, 1),
    ],
)
def test_passage_counts(E0: float, s: float, periods: float, peri: int, apo: int) -> None:
    r0, v0 = start(MU_ES, AU, 0.5, E0, 0.7, s)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    comp = model.run(request(r0, v0, periods * ref.period, 401))
    assert comp.periapsis_passages == peri
    assert comp.apoapsis_passages == apo


def test_few_samples_per_period_flag() -> None:
    r0, v0 = periapsis_on_x(MU_ES, AU, 0.3, 1.0)
    ref = ref_of(M_SUN, M_EARTH, r0, v0)
    # 400 intervals over 1 period: 400 per period; over 10 periods: 40 per period (< 50).
    assert model.run(request(r0, v0, ref.period, 401)).few_samples_per_period is False
    assert model.run(request(r0, v0, 10 * ref.period, 401)).few_samples_per_period is True


# --- refusals (O3) ------------------------------------------------------------------------

_NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?(?:[eE][-+]?\d+)?")


def _numbers(msg: str) -> list[float]:
    return [float(m.replace(",", "")) for m in _NUMBER.findall(msg)]


@pytest.mark.parametrize("factor", [1.5, 3.0])
def test_unbound_state_is_refused_naming_the_escape_speed(factor: float) -> None:
    r0 = (AU, 0.0)
    vesc = math.sqrt(2 * MU_ES / AU)
    with pytest.raises(ModelDomainError) as info:
        elements(M_SUN, M_EARTH, r0, (0.0, factor * vesc))
    msg = str(info.value)
    assert "escape" in msg.lower()
    assert "m/s" in msg
    # The escape speed, printed to at least 3 significant figures (1 % covers the rounding
    # and is far from the given speed, 1.5 or 3 times larger).
    assert any(abs(x / vesc - 1) <= 1e-2 for x in _numbers(msg)), msg


def test_unbound_request_is_refused_by_the_model() -> None:
    vesc = math.sqrt(2 * MU_ES / AU)
    with pytest.raises(ModelDomainError, match=r"(?i)escape"):
        model.run(request((AU, 0.0), (0.0, 1.2 * vesc), 1e7))


@pytest.mark.parametrize("v0", [(1.0e4, 0.0), (0.0, 0.0), (-2.0e4, 0.0)])
def test_head_on_start_is_refused(v0: Vec) -> None:
    # h = 0: a radial orbit, e = 1
    with pytest.raises(ModelDomainError, match=r"0\.99"):
        elements(M_SUN, M_EARTH, (AU, 0.0), v0)


def test_eccentricity_above_e_max_is_refused_and_below_accepted() -> None:
    r0, v0 = periapsis_on_x(MU_ES, AU, 0.991, 1.0)
    with pytest.raises(ModelDomainError, match=r"0\.99"):
        elements(M_SUN, M_EARTH, r0, v0)
    r0, v0 = periapsis_on_x(MU_ES, AU, 0.989, 1.0)
    assert abs(elements(M_SUN, M_EARTH, r0, v0).e - 0.989) <= 1e-12


@pytest.mark.parametrize("r0", [(0.6, 0.6), (0.0, 0.0), (0.0, math.nextafter(1.0, 0.0))])
def test_separation_below_one_metre_is_refused(r0: Vec) -> None:
    with pytest.raises(ModelDomainError) as info:
        elements(M_SUN, M_EARTH, r0, (0.0, 1.0e-3))
    assert str(info.value)


def test_separation_of_one_metre_is_accepted() -> None:
    r0 = (1.0, 0.0)
    v0 = (0.0, math.sqrt(MU_ES / 1.0))
    el = elements(M_SUN, M_EARTH, r0, v0)
    assert el.a == rel_approx(1.0, 16 * EPS)


def test_more_than_1000_periods_is_refused() -> None:
    req = TwoBodyRequest(**PRESETS["leo_satellite"])
    ref = ref_of(req.m1, req.m2, (req.x0, req.y0), (req.vx0, req.vy0))
    base = {**PRESETS["leo_satellite"]}
    with pytest.raises(ModelDomainError, match=r"(?i)period"):
        model.run(TwoBodyRequest(**{**base, "duration": 1001.0 * ref.period}))
    comp = model.run(TwoBodyRequest(**{**base, "duration": 999.0 * ref.period, "n_samples": 401}))
    assert comp.few_samples_per_period is True
