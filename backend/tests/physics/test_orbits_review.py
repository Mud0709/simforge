"""Regressions from the 4.3 slice and whole-step reviews (2026-12-05)."""

from __future__ import annotations

import pytest

from simforge.core.errors import ModelDomainError
from simforge.physics.orbits import model
from simforge.physics.orbits.kepler import reduce_mean_anomaly, solve_kepler
from simforge.physics.orbits.schemas import PRESETS, TwoBodyRequest


@pytest.mark.parametrize("duration", [5e-324, 1e-320, 1e-12])
def test_a_tiny_duration_is_refused_not_a_crash(duration: float) -> None:
    # Review: duration / period underflowed to 0 and the few-samples test divided by it (a 500).
    req = TwoBodyRequest(**{**PRESETS["leo_satellite"], "duration": duration})
    with pytest.raises(ModelDomainError, match="lengthen the duration"):
        model.run(req)


def test_a_subnormal_mean_anomaly_is_flushed_to_zero() -> None:
    # Review: a subnormal M took up to 29 Newton iterations; it is now 0 exactly, which the
    # solver takes in at most 16 (R1).
    assert reduce_mean_anomaly(5e-324) == 0.0
    assert reduce_mean_anomaly(-5e-324) == 0.0
    for e in (0.1, 0.5, 0.99):
        assert solve_kepler(reduce_mean_anomaly(5e-324), e)[1] <= 16


def test_the_per_run_checks_can_fail(monkeypatch: pytest.MonkeyPatch) -> None:
    # Review: no test made a KP check fail. With the allowance shrunk a million times the
    # energy, angular-momentum and eccentricity-vector checks must fail on Halley's comet
    # (their measured ratios are about 0.003-0.05 of the real allowance, far above 1e-6).
    monkeypatch.setattr(model, "CHECK_FACTOR", 16.0e-6)
    checks = {c.id: c for c in model.run(TwoBodyRequest(**PRESETS["halley"])).checks}
    assert all(c.threshold == 1.0 for c in checks.values())
    assert not checks["KP-C1"].passed
    assert not checks["KP-C2"].passed
    assert not checks["KP-C3"].passed
    assert checks["KP-C4"].passed  # its allowance is separate (KEPLER_FACTOR)


def test_the_eccentricity_refusal_prints_enough_digits() -> None:
    # Review: ".6g" printed "eccentricity 0.99, above the limit 0.99" just over the limit.
    import math

    from simforge.physics.orbits.two_body import G, elements

    mu = G * 2e24
    a, e = 1e8, 0.990001
    v = math.sqrt(mu * (1 + e) / (a * (1 - e)))
    with pytest.raises(ModelDomainError, match=r"eccentricity 0\.990001"):
        elements(1e24, 1e24, (a * (1 - e), 0.0), (0.0, v))
