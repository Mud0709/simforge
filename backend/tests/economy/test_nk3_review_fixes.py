"""Three-equation NK model: tests added for the slice 1-3 review fixes (roadmap 3.3).

* ``alternating_mode`` is decided in exact rational arithmetic of the inputs (plan D7, D10:
  replayed exactly), so a case whose exact q = 1 - kappa a phi_pi is tiny and negative while
  the float q rounds to 0 still reports an alternating mode.
* The rate, C2/C3 and the replay's final rate tolerance hold with the schema's maximum of 4
  monetary shocks (and 4 cost-push shocks), cancelling in pairs: summing k paths adds k - 1
  roundings whose partial sums are bounded only by the components' magnitudes K, not by the
  (cancelled) sum. The rate bound here is rebuilt from the plan with that count:
  E^r_t = phi_pi E^pi_t + phi_x E^x_t + gamma_3 (phi_pi |pi_t| + phi_x |x_t|) + gamma_(n+k) K^m_t
  + 4 v mu (n path roundings, k - 1 for the sum, 1 for the final addition), tested at twice.
"""

from __future__ import annotations

from fractions import Fraction

import numpy as np

from simforge.api.routes.economy import _nk3_tolerances
from simforge.economy.nk3 import model
from simforge.economy.nk3 import simulation as sim
from tests.economy.test_nk3 import (
    DEFAULT,
    MU,
    C,
    M,
    Params,
    Shocks,
    earliest_start,
    economy,
    err,
    exact_path,
    exact_shocks,
    exact_solution,
    gamma,
    path_bounds,
    v_max,
)
from tests.economy.test_nk3_checks import by_id, make_request

# Exact kappa a phi_pi = 1 + ~6.9e-17 (q < 0), but fl(fl(kappa a) phi_pi) = 1, so float q = 0.
TINY_NEGATIVE_Q: Params = (1.0, 0.9, 1.1111111111111112, 0.0)
# Four monetary shocks, the schema's maximum, cancelling in pairs (sum ~1e-5 of each).
S_FOUR_M: Shocks = (
    (M, 100.0, 2, 0.5),
    (M, -100.0, 2, 0.5000001),
    (M, 100.0, 3, 0.9),
    (M, -100.0, 3, 0.9000001),
)
S_FOUR_C: Shocks = (
    (C, 100.0, 2, 0.5),
    (C, -100.0, 2, 0.5000001),
    (C, 100.0, 3, 0.8),
    (C, -100.0, 3, 0.8000001),
)


def test_alternating_mode_uses_the_exact_q() -> None:
    a, kappa, phi_pi, _ = (Fraction(v) for v in TINY_NEGATIVE_Q)
    assert 1 - kappa * a * phi_pi < 0  # precondition: the exact q is negative
    _, _, q_float = sim.coefficients(economy(TINY_NEGATIVE_Q))
    assert q_float >= 0.0  # precondition: the float q is not
    assert sim.is_alternating_exact(economy(TINY_NEGATIVE_Q)) is True
    run = model.run(make_request(TINY_NEGATIVE_Q, ((M, 1.0, 2, 0.5),), 40))
    assert run.summary.alternating_mode is True


def _rate_bound_k(p: Params, shocks: Shocks, horizon: int) -> np.ndarray:
    _, _, phi_pi, phi_x = p
    e_x, e_pi = path_bounds(p, shocks, horizon)
    x, pi, _, _ = exact_solution(p, shocks, horizon)
    rows = [exact_path(s, horizon) for s in exact_shocks(shocks) if s[0] == M]
    s_min, vm, k = earliest_start(shocks), v_max(p), len(rows)
    out = np.zeros(horizon + 1)
    for t in range(s_min, horizon + 1):
        k_m = float(sum((abs(r[t]) for r in rows), Fraction()))
        mag = phi_pi * abs(float(pi[t])) + phi_x * abs(float(x[t]))
        out[t] = (
            phi_pi * e_pi[t]
            + phi_x * e_x[t]
            + gamma(3) * mag
            + gamma(t - s_min + k) * k_m
            + 4 * vm * MU
        )
    return out


def test_four_monetary_shocks_rate_within_the_plan_bound_and_checks_pass() -> None:
    horizon = 40
    run = model.run(make_request(DEFAULT, S_FOUR_M, horizon))
    _, _, r_ref, _ = exact_solution(DEFAULT, S_FOUR_M, horizon)
    bound = _rate_bound_k(DEFAULT, S_FOUR_M, horizon)
    for t in range(horizon + 1):
        assert err(run.rate_gap[t], r_ref[t]) <= 2 * bound[t], t
    checks = by_id(run.checks)
    for check_id in ("identical_before_first_effect", "is_residual", "pc_residual"):
        assert checks[check_id].passed is True, checks[check_id]
    # The replay's final rate tolerance (gamma_(n+k-1) K^m plus gamma_3 |m| for the final add,
    # a different split of the same roundings) must cover the exact error at H.
    request = make_request(DEFAULT, S_FOUR_M, horizon)
    tol = _nk3_tolerances(request.model_dump(mode="json"), {})["final_rate_gap"]
    assert 0 < err(run.rate_gap[horizon], r_ref[horizon]) <= tol.absolute


def test_four_cost_push_shocks_pass_the_checks() -> None:
    run = model.run(make_request(DEFAULT, S_FOUR_C, 40))
    checks = by_id(run.checks)
    for check_id in ("identical_before_first_effect", "is_residual", "pc_residual"):
        assert checks[check_id].passed is True, checks[check_id]
