"""Gas in a box: the model, its statistics and checks G1-G6 (roadmap 4.5, Slice 2; plan D4-D6).

References are independent of the code under test: k_B (exact), hand formulas for η′, A′,
perimeter′, Z_v and Z_H (plan D5, R2), the finite-N speed law written out here from its
derivation (``test_gas_speed_law.py``, R3/R3′), Maxwell-Boltzmann's closed form, SciPy's
Kolmogorov-Smirnov test, and NumPy's mean and standard deviation for the block statistics.

Statistical tests use the fixed seeds in the requests below (the presets' own seeds where a
preset is used). Plan, Tolerances: a test that fails at its seed is a finding and is never
re-seeded to pass. α = 0.001 for KS (a 1 in 1,000 false alarm rate if the law holds);
3 standard errors with 19 degrees of freedom for pressure and equipartition (0.74 % two-sided).

Cost: each run is about 1.5e-6 s per unit of work (events × N, measured on the slice 1 engine);
presets run once each (cached), the extra runs are sized to stay under about 20 s each.
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import functools
import math
import re
import time
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError
from scipy import stats

from simforge.core.errors import ModelDomainError
from simforge.physics.kinetic.gas_model import (
    ASSUMPTIONS,
    MODEL_INFO,
    UNITS,
    WORK_LIMIT_GAS,
    mass_ratio_factor,
    run,
    work_cost,
)
from simforge.physics.kinetic.gas_schemas import M_ARGON, PRESETS, GasRequest, _preset
from tests.approx import rel_approx

EPS = 2.0**-52
K_B = 1.380649e-23  # J/K, exact (SI 2019): written here, not imported, so it is checked too
U = 1.66053906660e-27  # kg, atomic mass constant (CODATA 2018)
M_AR = 39.948 * U
M_HE = 4.002602 * U
R0 = 1e-10  # m
B = 20  # blocks (plan D5)
ALPHA = 1e-3  # KS level (plan D6)


# --- independent references ---------------------------------------------------------------------


def side_for(n: int, radius: float, eta: float) -> float:
    """Square box side with packing fraction η′ (reachable-area convention, plan D5)."""
    return 2.0 * radius + radius * math.sqrt(n * math.pi / eta)


def eta_of(n: int, radius: float, lx: float, ly: float) -> float:
    return n * math.pi * radius**2 / ((lx - 2 * radius) * (ly - 2 * radius))


def z_virial(eta: float) -> float:
    return 1.0 + 2.0 * eta + 3.128 * eta**2  # B₂ exact, B₃ cited (plan R2)


def z_henderson(eta: float) -> float:
    return (1.0 + eta**2 / 8.0) / (1.0 - eta) ** 2  # Henderson 1975 (plan R2)


def r3_cdf(v: np.ndarray, mass: float, energy: float, n: int) -> np.ndarray:
    """F(v) = 1 − (1 − m v²/2E)^(N−1) on [0, √(2E/m)] (R3, R3′; derived in test_gas_speed_law)."""
    x = np.clip(mass * np.asarray(v, dtype=float) ** 2 / (2.0 * energy), 0.0, 1.0)
    return 1.0 - (1.0 - x) ** (n - 1)


def mb_cdf(v: np.ndarray, mass: float, kt: float) -> np.ndarray:
    return -np.expm1(-mass * np.asarray(v, dtype=float) ** 2 / (2.0 * kt))


def total(r: GasRequest) -> int:
    return sum(s.count for s in r.species)


def check(comp: Any, cid: str) -> Any:
    found = [c for c in comp.checks if c.id == cid]
    assert len(found) == 1, f"expected exactly one check {cid}"
    return found[0]


def request(**kw: Any) -> GasRequest:
    side = side_for(4, R0, 0.02)
    base = {
        "species": [{"count": 4, "mass": M_AR}],
        "radius": R0,
        "box_width": side,
        "box_height": side,
        "temperature": 300.0,
        "start": "equal_speeds",
        "seed": 11,
        "max_events": 10_000,
        "save_experiment": False,
    }
    return GasRequest.model_validate({**base, **kw})


@functools.cache
def preset_run(pid: str) -> Any:
    return run(GasRequest.model_validate(PRESETS[pid]))


PRESET_IDS = ["argon_dilute", "dense_fluid", "he_ar_mixture", "same_speed"]


# --- metadata and cost --------------------------------------------------------------------------


def test_metadata() -> None:
    assert MODEL_INFO.id == "physics.kinetic.gas"
    assert isinstance(UNITS, dict)
    assert UNITS
    assert len(ASSUMPTIONS) > 0
    assert isinstance(WORK_LIMIT_GAS, int)
    assert WORK_LIMIT_GAS > 0


def per_event(n: int, side: float, radius: float = R0) -> float:
    """The work model written out (gas_model's comment): 20 + N (1 + q̂), q̂ = r/(1 + r),
    r = 1.3 √(N η′), η′ = N π R² / (L − 2R)² for a square box of side L."""
    eta = n * math.pi * radius**2 / (side - 2 * radius) ** 2
    r = 1.3 * math.sqrt(n * eta)
    return 20 + n * (1 + r / (1 + r))


def test_work_cost_follows_the_measured_work_model() -> None:
    r = request(species=[{"count": 3, "mass": M_HE}, {"count": 2, "mass": M_AR}], max_events=12_345)
    assert work_cost(r) == math.ceil(12_345 * per_event(5, side_for(4, R0, 0.02)))
    # Denser packing costs more per event at the same N and event count (more pair events).
    dilute, dense = (
        request(species=[{"count": 50, "mass": M_AR}], box_width=s, box_height=s)
        for s in (side_for(50, R0, 0.01), side_for(50, R0, 0.3))
    )
    assert work_cost(dilute) < work_cost(dense) < 10_000 * (20 + 2 * 50)


def test_no_preset_is_over_the_limit_and_the_costliest_sets_it() -> None:
    costs = [work_cost(GasRequest.model_validate(p)) for p in PRESETS.values()]
    assert max(costs) <= WORK_LIMIT_GAS < 1.01 * max(costs)


def test_work_above_the_limit_is_refused_before_any_work() -> None:
    n = 200
    side = side_for(n, R0, 0.01)
    events = math.floor(WORK_LIMIT_GAS / per_event(n, side)) + 1
    assert events <= 500_000, "WORK_LIMIT_GAS is above the worst valid request: the cap never bites"
    events = max(events, 10_000)
    r = request(
        species=[{"count": n, "mass": M_AR}], box_width=side, box_height=side, max_events=events
    )
    assert work_cost(r) > WORK_LIMIT_GAS
    t0 = time.perf_counter()
    with pytest.raises(ModelDomainError) as caught:
        run(r)
    # an over-limit run would take tens of seconds; 1 s means it was refused before the solve
    assert time.perf_counter() - t0 < 1.0
    assert re.search(r"(?i)max_events|events|disc", str(caught.value)), str(caught.value)


# --- 1. the starting state (plan D4) ------------------------------------------------------------

START_CASES = [
    # (species, start, temperature, box (L_x/R, L_y/R)): η′ between 0.01 and 0.05, lattice loose
    ([{"count": 4, "mass": M_AR}], "equal_speeds", 300.0, None),
    ([{"count": 4, "mass": M_AR}], "maxwell_boltzmann", 1.0, None),
    (
        [{"count": 3, "mass": M_HE}, {"count": 2, "mass": M_AR}],
        "maxwell_boltzmann",
        1e5,
        (30.0, 24.0),
    ),
    ([{"count": 3, "mass": M_HE}, {"count": 2, "mass": M_AR}], "equal_speeds", 77.0, (24.0, 30.0)),
]


@pytest.mark.parametrize(("species", "start", "temp", "box"), START_CASES)
def test_starting_energy_and_geometry(
    species: list[dict[str, Any]], start: str, temp: float, box: Any
) -> None:
    extra: dict[str, Any] = {}
    if box is not None:
        extra = {"box_width": box[0] * R0, "box_height": box[1] * R0}
    r = request(species=species, start=start, temperature=temp, **extra)
    comp = run(r)
    n = total(r)
    assert comp.n == n
    # D4: velocities rescaled so KE₀ = N k_B T₀. Rescaling (a square root and a product per
    # component) and re-summing ≤ 200 squares cost a few tens of ε even with naive summation;
    # 1e-12 is the brief's bound and leaves margin.
    assert comp.ke0 == rel_approx(n * K_B * temp, 1e-12)
    assert comp.temperature == rel_approx(temp, 1e-12)
    # T = KE₀/(N k_B) (D5, 2-D): one product and one quotient, 4ε
    assert comp.temperature == rel_approx(comp.ke0 / (n * K_B), 4 * EPS)
    # D5 hand values: A′, perimeter′, η′ (a few operations each, 16ε)
    lx, ly, rad = r.box_width, r.box_height, r.radius
    assert comp.area == rel_approx((lx - 2 * rad) * (ly - 2 * rad), 16 * EPS)
    assert comp.perimeter == rel_approx(2 * (lx - 2 * rad) + 2 * (ly - 2 * rad), 16 * EPS)
    assert comp.eta == rel_approx(eta_of(n, rad, lx, ly), 16 * EPS)
    assert comp.z_virial == rel_approx(z_virial(comp.eta), 16 * EPS)
    assert comp.z_henderson == rel_approx(z_henderson(comp.eta), 16 * EPS)
    # elastic: KE constant to the G1 bound (plan D6), checked here directly
    assert abs(comp.ke_end - comp.ke0) <= 8 * EPS * (comp.events + 1) * comp.ke0
    assert comp.pair_events <= comp.events <= r.max_events


def test_replay_is_identical() -> None:
    # D7: same request, same result (seeded PCG64, deterministic engine)
    r = request(start="maxwell_boltzmann", seed=2024)
    a, b = run(r), run(r)
    assert a.ke0 == b.ke0
    assert a.events == b.events
    assert a.z == b.z or (math.isnan(a.z) and math.isnan(b.z))
    assert a.block_z == b.block_z
    assert [s.speed_samples for s in a.species] == [s.speed_samples for s in b.species]


# --- 2. per-run checks on every preset ----------------------------------------------------------


@pytest.mark.parametrize("pid", PRESET_IDS)
def test_numerical_checks_pass_on_every_preset(pid: str) -> None:
    comp = preset_run(pid)
    r = GasRequest.model_validate(PRESETS[pid])
    ids = [c.id for c in comp.checks]
    expected = ["G1", "G2", "G3", "G4", "G5"] + (["G6"] if len(r.species) == 2 else [])
    assert sorted(ids) == expected
    for cid in ("G1", "G2", "G3"):
        c = check(comp, cid)
        assert c.kind == "numerical_diagnostic"
        assert c.passed is True, f"{pid}: {cid} {c.label} value={c.value} threshold={c.threshold}"
    g4 = check(comp, "G4")
    assert g4.kind == "informational"
    assert g4.passed is None
    assert check(comp, "G5").kind == "statistical_test"
    if len(r.species) == 2:
        assert check(comp, "G6").kind == "statistical_test"
    # G1 bound restated independently (plan D6)
    assert abs(comp.ke_end - comp.ke0) <= 8 * EPS * (comp.events + 1) * comp.ke0


@pytest.mark.parametrize("pid", PRESET_IDS)
def test_block_statistics_are_consistent(pid: str) -> None:
    comp = preset_run(pid)
    r = GasRequest.model_validate(PRESETS[pid])
    assert comp.equilibrated is True, f"{pid} did not equilibrate at its own settings"
    assert len(comp.block_z) == B
    assert len(comp.block_temperature) == len(r.species)
    assert all(len(bt) == B for bt in comp.block_temperature)
    zb = np.asarray(comp.block_z)
    # B equal time blocks (D5): Z is their mean, s.e. = s/√B. Rounding over ≤ 500,000 summed
    # impulses is ≤ 1e-10 relative; 1e-9 allows a different summation order.
    assert comp.z == rel_approx(float(np.mean(zb)), 1e-9)
    assert comp.z_se == rel_approx(float(np.std(zb, ddof=1)) / math.sqrt(B), 1e-9)
    # Σ nₛTₛ = N T: total KE is constant (G1 bound ≤ 8ε·5e5 ≈ 1e-9), so every block's and the
    # whole window's species temperatures add up to it; 1e-8 covers that plus summation.
    n = total(r)
    counts = [s.count for s in r.species]
    for b in range(B):
        mix = math.fsum(c * comp.block_temperature[s][b] for s, c in enumerate(counts))
        assert mix == rel_approx(n * comp.temperature, 1e-8)
    mix = math.fsum(sp.count * sp.temperature for sp in comp.species)
    assert mix == rel_approx(n * comp.temperature, 1e-8)
    for s, sp in enumerate(comp.species):
        assert sp.count == counts[s]
        assert sp.mass == r.species[s].mass
        # time average over the window = mean of the equal-time blocks (rounding, as above)
        assert sp.temperature == rel_approx(float(np.mean(comp.block_temperature[s])), 1e-9)
        assert len(sp.speed_samples) <= 2_000  # K ≤ 2,000 (D5)


# --- 3. pressure: dilute agreement and the finite-box trend --------------------------------------


def wall_layer_allowance(eta: float, radius: float, area: float, perimeter: float) -> float:
    """Size of the wall-layer bias in Z for a dilute gas, doubled for safety.

    Contact theorem: the wall pressure is k_B T times the centre density at contact, so
    Z = ρ_contact/ρ̄′. Near a wall a disc's exclusion circle (radius σ) is partly cut off, so to
    second order in density the centres gather at the wall: adsorption per unit length
    Γ = ρ² ∫₀^σ (segment area) dz = (2/3) ρ² σ³ > 0. The bulk density is then below N/A′ by
    Γ·perimeter′/A′, which lowers Z by about (2/3) ρ σ³ perimeter′/A′ = (8/3π) η′ σ perimeter′/A′.
    Doubled to cover higher orders in η′ and the corners (O(σ²/A′)).
    """
    sigma = 2.0 * radius
    return 2.0 * (8.0 / (3.0 * math.pi)) * eta * sigma * perimeter / area


def test_dilute_pressure_agrees_with_the_virial_form() -> None:
    comp = preset_run("argon_dilute")
    r = GasRequest.model_validate(PRESETS["argon_dilute"])
    n = total(r)
    eta = eta_of(n, r.radius, r.box_width, r.box_height)
    area = (r.box_width - 2 * r.radius) * (r.box_height - 2 * r.radius)
    perimeter = 2 * (r.box_width - 2 * r.radius) + 2 * (r.box_height - 2 * r.radius)
    assert comp.equilibrated is True
    assert math.isfinite(comp.z)
    assert comp.z_se > 0
    # 3 s.e. (0.74 % false alarm with 19 d.o.f.) + the wall-layer bias + the next virial term
    # (B₄: 4.258 η³ in 2-D, ≈ 4e-6 at η = 0.01; 5 η³ bounds it).
    allowance = (
        3.0 * comp.z_se + wall_layer_allowance(eta, r.radius, area, perimeter) + 5.0 * eta**3
    )
    assert abs(comp.z - z_virial(eta)) <= allowance, (comp.z, comp.z_se, z_virial(eta), allowance)
    g4 = check(comp, "G4")
    assert g4.passed is None  # observed, never pass/fail (D6)


def dense_run(n: int, events: int) -> tuple[float, float, float, float]:
    """The dense preset's disc, radius, temperature, start and seed at N discs in a square box
    with the preset's η′; returns (L/σ, Z − Z_H, s.e., η′)."""
    base = GasRequest.model_validate(PRESETS["dense_fluid"])
    eta = eta_of(total(base), base.radius, base.box_width, base.box_height)
    side = side_for(n, base.radius, eta)
    body = base.model_dump()
    body.update(
        species=[{"count": n, "mass": base.species[0].mass}],
        box_width=side,
        box_height=side,
        max_events=max(
            10_000, min(events, math.floor(WORK_LIMIT_GAS / per_event(n, side, base.radius)))
        ),
        save_experiment=False,
    )
    comp = run(GasRequest.model_validate(body))
    assert comp.equilibrated is True
    return side / (2 * base.radius), comp.z - z_henderson(comp.eta), comp.z_se, comp.eta


def test_dense_pressure_offset_shrinks_as_the_box_grows() -> None:
    """G4's finite-box trend (plan D6, Slice 2 Acceptance 2).

    Direction, with the reason: the measured Z is the wall pressure over N k_B T/A′, and the
    centres gather in a layer at the walls (see ``wall_layer_allowance``), so the bulk density is
    below N/A′ by an amount ∝ perimeter′/A′ ∝ 1/L. The offset Z − Z_H therefore shrinks in size
    like σ/L, towards Henderson's own small error (≈ 1 %, the same at every L, so it does not
    change the comparison much). Its sign at η′ ≈ 0.3 is not proved here (the adsorption argument
    is second order in density), so only the size is compared: the smallest box against the
    largest, with 3 combined standard errors of margin. The middle box is recorded, finite.

    Box sizes: N ≤ 200 at η′ ≈ 0.3 allows L/σ up to about 24, not the plan's 40 (a finding);
    the smallest box allowed (L ≥ 20 R) is L/σ ≈ 10. So L/σ ≈ 10, 15, 24.
    """
    base = GasRequest.model_validate(PRESETS["dense_fluid"])
    eta = eta_of(total(base), base.radius, base.box_width, base.box_height)
    n_small = math.ceil(324.0 * eta / math.pi)  # (L − 2R)/R ≥ 18
    while side_for(n_small, base.radius, eta) < 20.0 * base.radius:
        n_small += 1
    n_mid = round(784.0 * eta / math.pi)  # (L − 2R)/R ≈ 28: L/σ ≈ 15
    n_large = 200
    assert n_small < n_mid < n_large
    small = dense_run(n_small, 60_000)
    mid = dense_run(n_mid, 30_000)
    large = dense_run(n_large, 20_000)
    for case in (small, mid, large):
        assert all(math.isfinite(v) for v in case)
        assert case[3] == rel_approx(eta, 1e-12)  # same η′ at every size (hand formula)
    assert small[0] < mid[0] < large[0]
    margin = 3.0 * math.hypot(small[2], large[2])
    assert abs(small[1]) - abs(large[1]) > margin, (small, mid, large)


# --- 4. the speed law (G5) ---------------------------------------------------------------------


@pytest.mark.parametrize("pid", ["argon_dilute", "same_speed"])
def test_speed_samples_follow_the_finite_n_law(pid: str) -> None:
    comp = preset_run(pid)
    r = GasRequest.model_validate(PRESETS[pid])
    assert len(r.species) == 1
    sp = comp.species[0]
    assert len(sp.speed_samples) >= 200, "fewer than K_min = 200 samples at the preset's settings"
    g5 = check(comp, "G5")
    assert g5.passed is True, f"{pid}: G5 p = {sp.ks_pvalue}"
    v = np.asarray(sp.speed_samples)
    mine = stats.kstest(v, lambda x: r3_cdf(x, sp.mass, comp.ke0, comp.n))
    assert mine.pvalue >= ALPHA
    # same samples, same law, independent code: D agrees up to the CDF's sensitivity to using
    # KE₀ or KE_end (|ΔE/E| ≤ G1 bound ≈ 1e-10, times dF/dx ≤ N − 1 ≤ 199): 1e-7 absolute
    assert sp.ks_statistic is not None
    assert abs(sp.ks_statistic - mine.statistic) <= 1e-7
    assert sp.ks_pvalue is not None
    assert sp.ks_pvalue >= ALPHA


def test_a_planted_wrong_law_is_rejected() -> None:
    """Maxwell-Boltzmann is the wrong law at N = 2 (CDF gap 1/2 − ln2/2 ≈ 0.153, against the
    critical 1.95/√2000 ≈ 0.044 at α = 0.001), so the model's samples must reject it, while the
    exact N = 2 law (F = m v²/2E) must not be rejected on the same samples.

    Request: two argon discs in a 20 R square (η′ ≈ 0.019). The engine prototype gave about one
    pair collision per 10 events there, so 2,000 samples spaced by ≥ 5 pair collisions per disc
    need about 10⁵ events; 2.5 × 10⁵ leaves a factor 2.5 (work 5 × 10⁵, a few seconds).
    """
    side = 20.0 * R0
    events = min(250_000, math.floor(WORK_LIMIT_GAS / per_event(2, side)))
    r = request(
        species=[{"count": 2, "mass": M_AR}],
        box_width=side,
        box_height=side,
        max_events=events,
        seed=4505,
    )
    comp = run(r)
    assert comp.equilibrated is True
    sp = comp.species[0]
    v = np.asarray(sp.speed_samples)
    assert len(v) >= 2_000, f"only {len(v)} samples: the plan's planted-law test needs K = 2,000"
    wrong = stats.kstest(v, lambda x: mb_cdf(x, M_AR, comp.ke0 / 2.0))  # kT = E/N
    assert wrong.statistic > 0.1  # near the 0.153 gap, not near the noise level 0.03
    assert wrong.pvalue < ALPHA
    right = stats.kstest(v, lambda x: r3_cdf(x, M_AR, comp.ke0, 2))
    assert right.pvalue >= ALPHA
    assert check(comp, "G5").passed is True


# --- 5. two species (G6, R3′, R4) ---------------------------------------------------------------


def test_two_species_share_the_temperature() -> None:
    """Equipartition (R4) on the he_ar_mixture preset.

    The plan's "T₁, T₂ start apart in the all-the-same-speed start" is not tested: D4's equal
    speeds are √(2k_BT₀/m) per disc of mass m, so every disc starts with KE = k_BT₀ and both
    species start at exactly T₀ (and the model reports no pre-equilibration species temperature).
    That is a plan inconsistency, reported, not a property to assert.
    """
    comp = preset_run("he_ar_mixture")
    r = GasRequest.model_validate(PRESETS["he_ar_mixture"])
    assert comp.equilibrated is True
    g6 = check(comp, "G6")
    assert g6.kind == "statistical_test"
    assert g6.passed is True, f"G6 value={g6.value} threshold={g6.threshold}"
    # independent recomputation (D6): the per-block difference and its standard error
    d = np.asarray(comp.block_temperature[0]) - np.asarray(comp.block_temperature[1])
    se = float(np.std(d, ddof=1)) / math.sqrt(B)
    assert abs(float(np.mean(d))) <= 3.0 * se
    # each species against its own marginal R3′ (same exponent N − 2, its own mass)
    for sp in comp.species:
        assert len(sp.speed_samples) >= 200, "fewer than K_min = 200 samples for a species"
        law = functools.partial(r3_cdf, mass=sp.mass, energy=comp.ke0, n=comp.n)
        p = stats.kstest(np.asarray(sp.speed_samples), law).pvalue
        assert p >= ALPHA
    assert check(comp, "G5").passed is True
    assert sorted(s.mass for s in comp.species) == sorted(s.mass for s in r.species)


# --- 6. too few pair collisions ------------------------------------------------------------------


def test_too_few_pair_collisions_is_not_equilibrated_not_a_failure() -> None:
    """η′ ≈ 1.05e-3 in a 60 R strip, 200 discs (two species), the minimum 10,000 events.

    Estimate: at η′ = 10⁻³ the mean free path is A′/(N·2σ·√2) ≈ 555 R whatever N; the strip's
    walls are 58 R apart, so a disc meets a wall about 6 times per pair collision, and in 10⁴
    events a disc has about 7 pair collisions on average. Every one of 200 discs reaching 10
    (D5) is then essentially impossible (even at twice the estimate, the least-hit of 200 discs
    sits far below 10). The 60 R height fits a 15 × 15 square lattice with 2 R gaps, so any
    lattice rule fits.
    """
    n = 200
    ly = 60.0 * R0
    lx = 2 * R0 + n * math.pi * R0**2 / (1.05e-3 * (ly - 2 * R0))
    events = 10_000
    r = request(
        species=[{"count": 100, "mass": M_AR}, {"count": 100, "mass": M_HE}],
        box_width=lx,
        box_height=ly,
        max_events=events,
        seed=4506,
    )
    assert work_cost(r) <= WORK_LIMIT_GAS, "the minimum run at N = 200 is over the work limit"
    comp = run(r)
    assert comp.equilibrated is False
    for cid in ("G4", "G5", "G6"):
        c = check(comp, cid)
        assert c.passed is None, f"{cid} should report 'not equilibrated', not pass or fail"
    for cid in ("G1", "G2", "G3"):  # the numerical checks still apply
        assert check(comp, cid).passed is True
    for sp in comp.species:
        assert len(sp.speed_samples) < 200
        assert sp.ks_pvalue is None
    assert not any(c.passed is False for c in comp.checks)


# --- the lattice-fit refusal, as a property -------------------------------------------------------


STRIPS = [
    # (N, L_x/R, L_y/R): flat and tall strips at the 20 R minimum, η′ up to 0.39. A lattice rule
    # that ignores the aspect ratio cannot place these; one that follows it can.
    (200, 2 + 200 * math.pi / (0.39 * 18), 20.0),
    (60, 20.0, 2 + 60 * math.pi / (0.30 * 18)),
]


@pytest.mark.parametrize(("n", "lx", "ly"), STRIPS)
def test_an_accepted_request_always_starts_cleanly(n: int, lx: float, ly: float) -> None:
    """Plan D4: the schema refuses a lattice that leaves under 10⁻³ R between neighbours or to a
    wall. Which boxes that refuses depends on the lattice rule, so the test is the property:
    either the request is refused with a message about the lattice or box, or it runs (the
    engine itself refuses touching discs) with G2 passing."""
    body = {
        "species": [{"count": n, "mass": M_AR}],
        "radius": R0,
        "box_width": lx * R0,
        "box_height": ly * R0,
        "temperature": 300.0,
        "start": "equal_speeds",
        "seed": 3,
        "max_events": 10_000,
        "save_experiment": False,
    }
    assert 1e-3 <= eta_of(n, R0, lx * R0, ly * R0) <= 0.4
    try:
        r = GasRequest.model_validate(body)
    except ValidationError as err:
        messages = " | ".join(str(e["msg"]) for e in err.errors())
        assert re.search(r"(?i)lattice|fit|box|gap", messages), messages
        return
    comp = run(r)
    assert comp.n == n
    assert check(comp, "G2").passed is True


def test_a_failed_speed_test_reports_fail_with_a_finite_value(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Review finding: a p-value of exactly 0 (SciPy returns it for a grossly wrong sample) made
    G5's value inf, which the response schema refuses: the run crashed instead of showing Fail.
    Forced here by replacing the KS test; the check must fail with a finite value."""
    import simforge.physics.kinetic.gas_model as gm

    monkeypatch.setattr(gm, "_ks", lambda *args, **kwargs: (1.0, 0.0))
    body = {**PRESETS["argon_dilute"], "max_events": 60_000}
    comp = run(GasRequest.model_validate(body))
    g5 = check(comp, "G5")
    assert g5.passed is False
    assert math.isfinite(g5.value)
    assert g5.value > 1.0


# --- 7. sample spacing for unequal masses (follow-up to 4.5, decided 2026-12-10) ----------------


def test_mass_ratio_factor_by_hand() -> None:
    # (m1 + m2)^2 / (4 m1 m2): 1 for equal masses; ratio 10 gives 121/40; order does not matter.
    assert mass_ratio_factor([2.0, 2.0]) == 1.0
    assert mass_ratio_factor([1.0]) == 1.0
    assert mass_ratio_factor([1.0, 10.0]) == 121 / 40
    assert mass_ratio_factor([10.0, 1.0]) == 121 / 40


def test_a_small_unequal_mixture_passes_the_speed_test_with_scaled_spacing() -> None:
    """3 + 3 discs at mass ratio 50 failed G5 with the fixed 5-collision spacing (p = 3.5e-5,
    measured 2026-12-10, same request); spacing scaled by the mass-ratio factor passes. This is
    evidence for the heuristic on one seed, not a proof (2 + 2 at ratio 30 still fails)."""
    body = _preset(
        [{"count": 3, "mass": M_ARGON / 50}, {"count": 3, "mass": M_ARGON * 0.999}],
        0.045,
        453_000,
        "maxwell_boltzmann",
        1,
    )
    comp = run(GasRequest.model_validate(body))
    assert all(len(sp.speed_samples) >= 200 for sp in comp.species)
    assert check(comp, "G5").passed is True
