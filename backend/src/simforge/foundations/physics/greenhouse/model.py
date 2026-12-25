"""One run of IB module P19: sunlight comes in, infrared goes out, and the ground warms up."""
# ruff: noqa: RUF001, RUF002, RUF003 (maths symbols are the notation)

from __future__ import annotations

import math

from scipy.optimize import brentq

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.greenhouse.schemas import (
    STEFAN_BOLTZMANN,
    GreenhouseInputs,
    GreenhouseResult,
    GreenhouseSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.greenhouse",
    version="1.0.0",
    name="Greenhouse effect (IB Foundations)",
    description="The energy balance of a planet with one layer of atmosphere: how warm the ground "
    "gets, with and without greenhouse gases, and how long it takes.",
)
UNITS = {"temperature": "K", "intensity": "W/m²", "time": "years"}
ASSUMPTIONS = [
    Assumption(
        id="one_layer",
        statement="The atmosphere is one layer of one temperature. It lets all sunlight through "
        "and absorbs a chosen share of the infrared. The real one has many layers, clouds and "
        "wind, so this model shows why the ground is warmer, not a forecast.",
    ),
    Assumption(
        id="kirchhoff",
        statement="A layer that absorbs a share of the infrared also emits that share of what a "
        "black body would. It sends half of it up and half down. The ground is a black body.",
    ),
    Assumption(
        id="average",
        statement="One temperature stands for the whole planet, day and night, summer and winter.",
    ),
    Assumption(
        id="feedbacks",
        statement="The albedo and the share absorbed stay as they are set. In reality a warmer "
        "Earth has less ice and more water vapour, which warms it further.",
    ),
    Assumption(
        id="water",
        statement="Only a layer of sea water has to warm up; the air follows at once.",
    ),
]
EQUATIONS = [
    Equation(
        id="sun",
        text="sunlight absorbed = (1 − albedo) × S ÷ 4",
        meaning="Earth catches light with a disc, πr², and spreads it over a sphere, 4πr².",
    ),
    Equation(
        id="stefan",
        text="I = eσT⁴",
        meaning="What a warm surface radiates; its emissivity e is 1 for a black body.",
    ),
    Equation(
        id="balance",
        text="(1 − a)S ÷ 4 = σT⁴ − ½eσT⁴",
        meaning="In equilibrium the sunlight taken in equals the infrared sent out. a is the "
        "albedo and e the share of infrared that the gases absorb; half of it comes back.",
    ),
    Equation(
        id="warming",
        text="C × ΔT ÷ Δt = power in − power out",
        meaning="Until then, what is left over warms the water.",
    ),
]
METHOD_NOTE = (
    "The final temperatures are exact formulas. The curve over time comes from an exact formula "
    "for the time, turned round by a search to about 12 figures."
)
WATER = 1025.0 * 3990.0  # J/(m³ K): density times specific heat capacity of sea water
YEAR = 365.25 * 86400
POINTS = 240
SPAN = 6.0  # how many e-folds of the approach are drawn


def _elapsed(left: float, u0: float) -> float:
    """∫ du/(1 − u⁴) from u0 to where the distance to 1 is ``left`` times what it was at u0."""

    def whole(u: float, gap: float) -> float:
        return 0.5 * math.log((1 + u) / abs(gap)) + math.atan(u)

    gap0 = 1 - u0
    gap = gap0 * left
    return (whole(1 - gap, gap) - whole(u0, gap0)) / 2


def run(r: GreenhouseInputs) -> KitRun[GreenhouseResult, GreenhouseSummary]:
    start = clock()
    average = r.solar_constant / 4
    reflected = r.albedo * average
    taken = average - reflected
    a = r.absorbed / 100
    ground = taken / (1 - a / 2)  # σT⁴ in equilibrium
    hot: float = (ground / STEFAN_BOLTZMANN) ** 0.25
    bare = (taken / STEFAN_BOLTZMANN) ** 0.25
    layer = hot / 2**0.25 if a > 0 else None
    back = a * ground / 2

    capacity = WATER * r.water_depth
    # C dT/dt = k(Tₑ⁴ − T⁴) with k = σ(1 − a/2), so time is measured in C/(k Tₑ³).
    unit = capacity / (STEFAN_BOLTZMANN * (1 - a / 2) * hot**3) / YEAR
    u0 = r.start_temperature / hot
    settled = abs(1 - u0) < 1e-12

    def after(t: float) -> float:
        """Temperature after t years."""
        if settled:
            return hot
        if t == 0:
            return r.start_temperature
        gone: float = brentq(lambda g: _elapsed(math.exp(-g), u0) - t / unit, 0.0, 60.0, xtol=1e-13)
        return hot * (1 - (1 - u0) * math.exp(-gone))

    ninety = 0.0 if settled else unit * _elapsed(0.1, u0)
    last = unit * _elapsed(math.exp(-SPAN), u0) if not settled else 2 * unit
    years = [last * i / POINTS for i in range(POINTS + 1)]
    temperatures = [after(t) for t in years]

    result = GreenhouseResult(
        average_sunlight=average,
        reflected=reflected,
        sunlight_absorbed=taken,
        surface_temperature=hot,
        without_gases=bare,
        warming=hot - bare,
        atmosphere_temperature=layer,
        ground_emits=ground,
        straight_out=(1 - a) * ground,
        gases_absorb=a * ground,
        sent_back=back,
        albedo_of_all=reflected / average,
        planet_emissivity=taken / ground,
        settling_time=ninety,
    )
    checks = [
        check(
            "to_space",
            "As much leaves to space as arrives",
            result.straight_out + back + reflected,
            average,
            average,
            "Infrared from the ground and the atmosphere, plus the reflected light.",
        ),
        check(
            "ground",
            "The ground takes in what it gives off",
            taken + back,
            STEFAN_BOLTZMANN * hot**4,
            ground,
            "Sunlight and the infrared sent back, against σT⁴.",
        ),
    ]
    if layer is not None:
        checks.append(
            check(
                "layer",
                "So does the atmosphere",
                result.gases_absorb,
                2 * a * STEFAN_BOLTZMANN * layer**4,
                ground,
                "What it absorbs against what it sends up and down.",
            )
        )
    if not settled:
        # A middle point of the curve against the average power left over around it.
        i = POINTS // 8
        gained = capacity * (temperatures[i + 1] - temperatures[i - 1])
        weights = (1, 4, 1)
        power = (
            sum(
                w * (taken - (1 - a / 2) * STEFAN_BOLTZMANN * v**4)
                for w, v in zip(weights, temperatures[i - 1 : i + 2], strict=True)
            )
            / 6
        )
        checks.append(
            check(
                "stored",
                "The heat stored is the power left over times the time",
                gained,
                power * (years[i + 1] - years[i - 1]) * YEAR,
                abs(gained),
                "Added up over a short piece of the curve by Simpson's rule.",
                allowance=1e-4,
                kind="numerical_diagnostic",
            )
        )

    shares = [float(s) for s in range(101)]
    lines = [
        Line(id="time", label="Temperature of the ground", x=years, y=temperatures),
        Line(id="end", label="Where it settles", x=[0.0, last], y=[hot, hot]),
        Line(id="bare", label="Without greenhouse gases", x=[0.0, last], y=[bare, bare]),
        Line(
            id="by_share",
            label="Final temperature",
            x=shares,
            y=[bare * (1 - s / 200) ** -0.25 for s in shares],
        ),
        Line(id="here", label="This run", x=[r.absorbed], y=[hot]),
    ]
    summary = GreenhouseSummary(surface_temperature=hot, without_gases=bare, warming=hot - bare)
    return KitRun(result, summary, lines, checks, clock() - start)
