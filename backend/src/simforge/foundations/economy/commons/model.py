"""One run of IB module E11: fish that belong to nobody, and boats that anyone may send.

The places where things settle are closed forms. The road there is solved step by step.
"""

# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

import numpy as np
from scipy.integrate import solve_ivp

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.economy.commons.schemas import (
    CommonsInputs,
    CommonsResult,
    CommonsSummary,
    Outcome,
)
from simforge.foundations.kit import KitRun, Line, check, clock

MODEL_INFO = ModelInfo(
    id="economy.foundations.commons",
    version="1.0.0",
    name="Common pool resources (IB Foundations)",
    description="A fishing ground that nobody owns: how many boats come, how many fish are left, "
    "and what a limit or a tax changes.",
)
UNITS = {"fish": "tonnes", "catch": "tonnes/year", "money": "$ a year", "time": "years"}
ASSUMPTIONS = [
    Assumption(
        id="made_up",
        statement="The numbers are made up. The fish follow the simplest growth curve biologists "
        "use: fast when there is room, none when the ground is full.",
    ),
    Assumption(
        id="join",
        statement="Fishing starts with 2 boats in a full sea. Boats join while boats make a profit "
        "and leave when they make a loss, at most 30% of them a year. The last licences are taken "
        "more slowly. That sets how fast things settle, not where.",
    ),
    Assumption(id="same", statement="All boats are alike, and the price does not depend on them."),
    Assumption(
        id="obeyed",
        statement="A limit or a tax is obeyed, and checking it costs nothing.",
    ),
]
EQUATIONS = [
    Equation(
        id="catch",
        text="catch = q × boats × fish",
        meaning="Each boat takes the same share q of whatever fish are left.",
    ),
    Equation(
        id="steady",
        text="g × fish × (1 − fish ÷ K) = catch",
        meaning="The stock settles where the fish born each year replace the ones caught.",
    ),
    Equation(
        id="free",
        text="price × q × fish = cost of a boat",
        meaning="With free entry boats keep coming until one more earns nothing.",
    ),
    Equation(
        id="best",
        text="best number of boats = half the number that come freely",
        meaning="True for this growth curve: there an extra boat adds to the total catch exactly "
        "what it costs.",
    ),
]
METHOD_NOTE = (
    "Exact formulas for where it settles. The road there is a numerical solution (LSODA) of two "
    "differential equations."
)
YEARS, POINTS, JOIN, START = 60, 240, 0.3, 2.0


def run(r: CommonsInputs) -> KitRun[CommonsResult, CommonsSummary]:
    start = clock()
    g, q, k = r.growth / 100, r.catch_share / 100, r.fish_at_first
    earns = r.price * q  # what a boat earns in a year for each tonne in the sea

    def outcome(boats: float) -> Outcome:
        fish = k * (1 - q * boats / g)
        return Outcome(
            boats=boats,
            fish=fish,
            catch=q * boats * fish,
            surplus=boats * (earns * fish - r.boat_cost),
        )

    def comers(cost: float) -> float:
        """Boats that come freely when each costs this much."""
        return max(0.0, g / q * (1 - cost / (earns * k)))

    free = comers(r.boat_cost)
    if r.policy == "limit":
        boats, cost, cap = min(free, float(r.licences)), r.boat_cost, float(r.licences)
    else:
        cost, cap = r.boat_cost + (r.tax if r.policy == "tax" else 0.0), np.inf
        boats = comers(cost)
    result = CommonsResult(
        free=outcome(free),
        best=outcome(free / 2),
        settled=outcome(boats),
        best_tax=max(0.0, (earns * k - r.boat_cost) / 2),
        policy_bites=boats < free,
    )

    # Solved in logarithms: neither the fish nor the boats can then fall below zero.
    def change(_: float, y: np.ndarray) -> list[float]:
        left, fleet = float(np.exp(y[0])), float(np.exp(y[1]))  # left: share of a full stock
        margin = max(-1.0, 1 - cost / (earns * k) * float(np.exp(min(-y[0], 700.0))))
        # The last tenth of the licences fills ever more slowly: a sudden stop jolts the solver.
        room = min(1.0, max(0.0, 10 * (1 - fleet / cap))) if margin > 0 else 1.0
        joining = JOIN * margin * room
        return [g * (1 - left) - q * fleet, joining]

    times = [YEARS * i / POINTS for i in range(POINTS + 1)]
    at_first = min(START, cap)

    def road(tolerance: float) -> tuple[np.ndarray, np.ndarray]:
        if at_first == 0:  # no licences, so nobody ever fishes
            return np.full(len(times), k), np.zeros(len(times))
        path = solve_ivp(
            change,
            (0, YEARS),
            [0.0, np.log(at_first)],
            method="LSODA",
            t_eval=times,
            rtol=tolerance,
            atol=tolerance,
        )
        return k * np.exp(path.y[0]), np.minimum(np.exp(path.y[1]), cap)

    fish, fleet = road(1e-9)
    rough = road(1e-6)

    s = result.settled
    checks = [
        check(
            "replaced",
            "Where it settles, the fish born replace the fish caught",
            g * s.fish * (1 - s.fish / k),
            s.catch,
            g * k,
            "Growth against catch.",
        ),
        check(
            "no_better",
            "No other number of boats gives a larger surplus",
            max(outcome(free * i / 100).surplus for i in range(101)),
            result.best.surplus,
            max(earns * k, r.boat_cost) * max(free, 1.0),
            "The best number against 101 numbers, from none to all that come freely.",
        ),
        check(
            "road",
            "A rougher solution of the road gives the same fish",
            float(np.max(np.abs(fish - rough[0]))),
            0.0,
            k,
            "Relative tolerance 1e-9 against 1e-6.",
            allowance=1e-3,
            kind="numerical_diagnostic",
        ),
    ]
    far = 1.25 * max(free, boats, 1.0)
    grid = [min(far, g / q) * i / POINTS for i in range(POINTS + 1)]
    here = boats * earns * s.fish
    lines = [
        Line(id="fish", label="Fish", x=times, y=fish.tolist()),
        Line(id="boats", label="Boats", x=times, y=fleet.tolist()),
        Line(
            id="fish_best",
            label="Fish with the best number",
            x=[0, YEARS],
            y=[result.best.fish] * 2,
        ),
        Line(
            id="revenue",
            label="Revenue of all boats",
            x=grid,
            y=[b * earns * outcome(b).fish for b in grid],
        ),
        Line(
            id="cost", label="Cost of all boats", x=[0.0, grid[-1]], y=[0.0, grid[-1] * r.boat_cost]
        ),
        Line(id="free", label="Anyone may fish", x=[free], y=[free * r.boat_cost]),
        Line(id="best", label="Best number", x=[free / 2], y=[free / 2 * earns * result.best.fish]),
        Line(id="here", label="With your rule", x=[boats], y=[here]),
    ]
    summary = CommonsSummary(
        policy=r.policy, boats=boats, fish=s.fish, surplus=s.surplus, best_boats=free / 2
    )
    return KitRun(result, summary, lines, checks, clock() - start)
