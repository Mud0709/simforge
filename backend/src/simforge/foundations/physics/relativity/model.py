"""One run of IB module P25: one journey, timed and measured by two observers."""
# ruff: noqa: RUF001, RUF003 (maths symbols are the notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.relativity.schemas import (
    HALF_LIFE,
    LIGHT_KM,
    RelativityInputs,
    RelativityResult,
    RelativitySummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.relativity",
    version="1.0.0",
    name="Special relativity (IB Foundations)",
    description="A journey close to the speed of light, seen from outside and by the traveller: "
    "time dilation, length contraction, simultaneity and adding velocities.",
)
UNITS = {"distance": "ly (ship) or km (muon)", "time": "years (ship) or µs (muon)", "speed": "c"}
ASSUMPTIONS = [
    Assumption(
        id="inertial",
        statement="Both observers move at constant velocity. The ship is already at full speed "
        "when it passes Earth, and it doesn't stop at the star.",
    ),
    Assumption(id="no_gravity", statement="Gravity is left out: that takes general relativity."),
    Assumption(
        id="rest",
        statement="Earth and the star, or the ground and the air, don't move against each other.",
    ),
    Assumption(
        id="muon",
        statement=f"Half of all muons at rest decay in {HALF_LIFE} µs. A muon in flight loses no "
        "speed in the air. A real one loses some 2 GeV on the way, so it has to start faster.",
    ),
]
EQUATIONS = [
    Equation(
        id="gamma",
        text="γ = 1 ÷ √(1 − v²/c²)",
        meaning="How strongly two observers disagree. It is 1 at everyday speeds.",
    ),
    Equation(
        id="dilation",
        text="Δt = γΔt₀",
        meaning="Δt₀ is the proper time, on a clock that is at both events.",
    ),
    Equation(
        id="contraction",
        text="L = L₀ ÷ γ",
        meaning="L₀ is the proper length, measured at rest.",
    ),
    Equation(
        id="lorentz",
        text="x′ = γ(x − vt), t′ = γ(t − vx/c²)",
        meaning="Place and time of an event for the traveller. Galileo had x′ = x − vt, t′ = t.",
    ),
    Equation(
        id="velocity",
        text="u = (u′ + v) ÷ (1 + u′v/c²)",
        meaning="Adding velocities. The sum never passes c.",
    ),
    Equation(
        id="interval",
        text="(Δs)² = (cΔt)² − Δx²",
        meaning="The space–time interval: the same for every observer.",
    ),
]
METHOD_NOTE = (
    "Exact formulas. 1 − v² is worked out as (1 − v)(1 + v), which keeps its digits close to the "
    "speed of light."
)
POINTS = 200


def _gamma(v: float) -> float:
    return 1 / math.sqrt((1 - v) * (1 + v))


def run(r: RelativityInputs) -> KitRun[RelativityResult, RelativitySummary]:
    start = clock()
    ship = r.journey == "ship"
    v, way = r.speed, r.distance if ship else r.height
    c = 1.0 if ship else LIGHT_KM
    gamma = _gamma(v)
    outside = way / (v * c)
    inside = outside / gamma

    def alive(t: float) -> float:
        return math.exp(-math.log(2) * t / HALF_LIFE)

    result = RelativityResult(
        gamma=gamma,
        distance_outside=way,
        distance_inside=way / gamma,
        time_outside=outside,
        time_inside=inside,
        interval=(c * inside) ** 2,
        line_angle=math.degrees(math.atan(v)),
        clocks_apart=v * way / c,
        probe_simple=v + r.probe if ship else None,
        probe_outside=(v + r.probe) / (1 + v * r.probe) if ship else None,
        survive=None if ship else alive(inside),
        survive_simple=None if ship else alive(outside),
    )
    ct = c * outside
    checks = [
        check(
            "interval",
            "The interval is the same for both observers",
            (ct - way) * (ct + way),
            result.interval,
            ct * ct,
            "(cΔt)² − Δx² outside; the traveller has Δx = 0.",
        ),
        check(
            "arrival",
            "The traveller stays at the origin of their own frame",
            gamma * way,
            gamma * v * ct,
            gamma * way,
            "x′ = γ(x − vt) of the arrival.",
        ),
        check(
            "far_clock",
            "The two observers agree on what the far clock shows on arrival",
            result.clocks_apart + inside / gamma,
            outside,
            outside,
            "For the traveller it starts ahead and then runs slow.",
        ),
    ]
    if ship:
        # The probe's own γ also follows from the product rule γ = γ₁γ₂(1 + uv).
        assert result.probe_outside is not None
        checks.append(
            check(
                "probe",
                "The probe's clock agrees with both ways to find its speed",
                (1 - v * v) * (1 - r.probe**2) / (1 + v * r.probe) ** 2,
                1 - result.probe_outside**2,
                1.0,
                "1 − u² from the two velocities and from their sum.",
            )
        )
    # x to the right and ct upwards, as in a space–time diagram.
    top = 1.15 * ct
    lines = [
        Line(id="start", label="Earth" if ship else "Where it forms", x=[0.0, 0.0], y=[0.0, top]),
        Line(id="end", label="Star" if ship else "Ground", x=[way, way], y=[0.0, top]),
        Line(id="light", label="Light", x=[0.0, top], y=[0.0, top]),
        Line(id="traveller", label="Ship" if ship else "Muon", x=[0.0, way], y=[0.0, ct]),
        Line(
            id="now",
            label="Same time for the ship" if ship else "Same time for the muon",
            x=[0.0, way],
            y=[(ct - v * way), ct],
        ),
    ]
    # Even steps of atanh v, which crowd together where γ climbs, and this run's own speed.
    top_speed = math.atanh(max(0.999, v))
    speeds = sorted({v, *(math.tanh(top_speed * i / POINTS) for i in range(POINTS + 1))})
    lines += [
        Line(id="gammas", label="Lorentz factor", x=speeds, y=[_gamma(u) for u in speeds]),
        Line(id="here", label="This run", x=[v], y=[gamma]),
    ]
    if not ship:
        ways = [way * i / POINTS for i in range(POINTS + 1)]
        lines += [
            Line(
                id="with",
                label="With relativity",
                x=ways,
                y=[100 * alive(w / (v * c) / gamma) for w in ways],
            ),
            Line(
                id="without",
                label="Without it",
                x=ways,
                y=[100 * alive(w / (v * c)) for w in ways],
            ),
        ]
    summary = RelativitySummary(
        journey=r.journey, gamma=gamma, time_outside=outside, time_inside=inside
    )
    return KitRun(result, summary, lines, checks, clock() - start)
