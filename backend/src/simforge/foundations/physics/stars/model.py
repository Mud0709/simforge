"""One run of IB module P23: what a star's light and its yearly shift say about it."""
# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

import math
from itertools import pairwise

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.stars.schemas import (
    Region,
    StarsInputs,
    StarsResult,
    StarsSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.stars",
    version="1.0.0",
    name="Fusion and stars (IB Foundations)",
    description="A star's radius, distance and place on the Hertzsprung-Russell diagram, and the "
    "fusion that makes its light.",
)
UNITS = {"temperature": "K", "radius": "R☉", "luminosity": "L☉", "distance": "pc"}
ASSUMPTIONS = [
    Assumption(
        id="black_body",
        statement="The star shines like a black body: a sphere of one temperature.",
    ),
    Assumption(
        id="regions",
        statement="The regions of the diagram have no sharp edges in nature. Those drawn here are "
        "rough outlines through measured stars.",
    ),
    Assumption(
        id="mass",
        statement="The mass and lifetime are estimates for main sequence stars: L grows with "
        "M^3.5, and the Sun lasts 10 billion years. They can be off by a factor of two, and by "
        "more for the smallest and largest stars.",
    ),
    Assumption(
        id="clear",
        statement="No dust dims the star on the way.",
    ),
]
EQUATIONS = [
    Equation(
        id="stefan",
        text="L = 4πR²σT⁴",
        meaning="A hotter star gives more light from each square metre, a larger one has more "
        "square metres.",
    ),
    Equation(
        id="parallax",
        text="d (parsec) = 1 ÷ p (arcsecond)",
        meaning="The nearer the star, the more it seems to shift while Earth goes round the Sun.",
    ),
    Equation(id="brightness", text="b = L ÷ (4πd²)", meaning="Light thins out with distance."),
    Equation(
        id="wien",
        text="λmax × T = 2.9 × 10⁻³ m K",
        meaning="Hot stars are blue and cool ones red (B.1).",
    ),
    Equation(
        id="fusion",
        text="4 hydrogen → helium + 26.7 MeV",
        meaning="Helium is 0.7% lighter than the hydrogen it is made of.",
    ),
]
METHOD_NOTE = (
    "Radius, distance and brightness are exact formulas. The regions, mass and lifetime are rough "
    "estimates."
)
SIGMA = 5.670374419e-8
WIEN = 2.897771955e-3  # m K
LIGHT = 299_792_458.0
SUN_POWER = 3.828e26  # W, IAU nominal value
SUN_RADIUS = 6.957e8  # m, IAU nominal value
SUN_TEMPERATURE = 5772.0
AU = 149_597_870_700.0  # m, exact
PARSEC = AU * 648_000 / math.pi
LIGHT_YEAR = LIGHT * 365.25 * 86400
HYDROGEN, HELIUM = 1.00782503190, 4.00260325413  # masses of the atoms in u, AME2020
YIELD = 1 - HELIUM / (4 * HYDROGEN)  # share of the hydrogen's mass that becomes energy
SUN_LIFE = 10.0  # 10⁹ years

#: The main sequence, log₁₀ of T and of L/L☉: averages of measured dwarfs, M8 to O5, read from
#: published tables and rounded.
SEQUENCE = (
    (2500, -3.3),
    (3000, -2.5),
    (3800, -1.15),
    (4400, -0.75),
    (5270, -0.35),
    (5770, 0.0),
    (6500, 0.6),
    (7300, 0.9),
    (9700, 1.6),
    (15700, 2.7),
    (31400, 4.65),
    (41000, 5.5),
)
WIDTH = 0.7  # half the width of the band, in log₁₀ L
GIANT = 10  # fainter stars above the band are too small for giants, in Suns


def _sequence(t: float) -> float:
    """log₁₀ L/L☉ of the middle of the main sequence at this temperature."""
    points = [(math.log10(a), b) for a, b in SEQUENCE]
    x = math.log10(t)
    pairs = list(pairwise(points))
    (x0, y0), (x1, y1) = next((p for p in pairs if x <= p[1][0]), pairs[-1])
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0)


def _region(t: float, lum: float, radius: float) -> Region:
    above = math.log10(lum) - _sequence(t)
    if radius < 0.05 and above < -WIDTH and t >= 4000:
        return "white_dwarf"
    if abs(above) <= WIDTH:
        return "main_sequence"
    if above > 0 and lum >= GIANT:
        return "supergiant" if lum >= 1e4 else "giant"
    return "none"


def run(r: StarsInputs) -> KitRun[StarsResult, StarsSummary]:
    start = clock()
    t, lum = r.temperature, r.luminosity
    power = lum * SUN_POWER
    metres = math.sqrt(power / (4 * math.pi * SIGMA)) / t**2
    radius = metres / SUN_RADIUS
    region = _region(t, lum, radius)
    parsecs = 1 / r.parallax
    distance = parsecs * PARSEC
    mass = lum ** (1 / 3.5) if region == "main_sequence" else None
    lost = power / LIGHT**2
    result = StarsResult(
        radius=radius,
        radius_km=metres / 1e3,
        region=region,
        in_strip=lum >= 10 and _strip(lum)[0] <= t <= _strip(lum)[1],
        distance=parsecs,
        distance_ly=distance / LIGHT_YEAR,
        distance_au=distance / AU,
        brightness=power / (4 * math.pi * distance**2),
        peak_wavelength=WIEN / t * 1e9,
        power=power,
        mass_lost=lost / 1e9,
        hydrogen_fused=lost / YIELD / 1e9 if mass is not None else None,
        mass=mass,
        lifetime=SUN_LIFE * mass / lum if mass is not None else None,
        fate=None if mass is None else "white dwarf" if mass < 8 else "neutron star or black hole",
    )
    checks = [
        check(
            "ratio",
            "The radius also follows from the Sun's",
            math.sqrt(lum) * (SUN_TEMPERATURE / t) ** 2,
            radius,
            radius,
            "√L × (T☉ ÷ T)², with the Sun's rounded standard values.",
            allowance=1e-4,
            kind="numerical_diagnostic",
        ),
        check(
            "light",
            "The light on a sphere around the star adds up to its power",
            result.brightness * 4 * math.pi * (result.distance_au * AU) ** 2,
            power,
            power,
            "Brightness on Earth times the area of a sphere through Earth.",
        ),
    ]
    lines = _diagram()
    lines += [
        Line(id="sun", label="The Sun", x=[SUN_TEMPERATURE], y=[1.0]),
        Line(id="star", label="This star", x=[t], y=[lum]),
    ]
    summary = StarsSummary(radius=radius, region=region, distance=parsecs)
    return KitRun(result, summary, lines, checks, clock() - start)


def _strip(lum: float) -> tuple[float, float]:
    """Cool and hot edge of the instability strip, in K: it leans towards cool, bright stars."""
    shift = 10 ** (-0.06 * (math.log10(lum) - 1))
    return 6900 * shift, 8300 * shift


def _diagram() -> list[Line]:
    """The Hertzsprung-Russell diagram behind the star: regions and lines of equal radius."""
    ts = [2500 * 16.4 ** (i / 40) for i in range(41)]
    middle = [_sequence(t) for t in ts]
    band = [10 ** (m + WIDTH) for m in middle], [10 ** (m - WIDTH) for m in middle]

    def oval(t: float, wide: float, power: float, tall: float) -> tuple[list[float], list[float]]:
        turns = [2 * math.pi * i / 48 for i in range(48)]
        return (
            [t * 10 ** (wide * math.cos(a)) for a in turns],
            [10 ** (power + tall * math.sin(a)) for a in turns],
        )

    giants, dwarfs = oval(4300, 0.11, 2.2, 0.95), oval(12000, 0.3, -2.6, 0.95)
    supers = oval(8500, 0.44, 5.0, 0.7)
    lums = [10 ** (1 + 0.25 * i) for i in range(17)]
    edges = [_strip(v) for v in lums]
    lines = [
        Line(id="main", label="Main sequence", x=ts + ts[::-1], y=band[0] + band[1][::-1]),
        Line(id="giants", label="Red giants", x=giants[0], y=giants[1]),
        Line(id="supers", label="Supergiants", x=supers[0], y=supers[1]),
        Line(id="dwarfs", label="White dwarfs", x=dwarfs[0], y=dwarfs[1]),
        Line(
            id="strip",
            label="Instability strip",
            x=[e[0] for e in edges] + [e[1] for e in edges][::-1],
            y=lums + lums[::-1],
        ),
    ]
    ends = (50000.0, 2000.0)
    for size in (0.01, 1.0, 100.0):
        lines.append(
            Line(
                id=f"radius_{size:g}",
                label=f"{size:g} × the Sun's radius",
                x=list(ends),
                y=[size**2 * (t / SUN_TEMPERATURE) ** 4 for t in ends],
            )
        )
    return lines
