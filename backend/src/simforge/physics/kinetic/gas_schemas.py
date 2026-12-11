"""Request and response schemas of the kinetic-theory gas (roadmap 4.5, plan D3-D7).

Units: SI (kg, m, s, K). All discs share one radius (plan D3), so the one-component virial and
Henderson references apply to a two-species mixture too. Bounds are limits on work and on the
statistics, not claims about real atoms: the radius is a model choice.
"""

# ruff: noqa: RUF001, RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
from typing import Any, Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck

K_B = 1.380649e-23  # J/K, exact by definition (SI 2019)
MAX_DISCS = 200
ETA_MIN = 1e-3
ETA_MAX = 0.4
MAX_MASS_RATIO = 100.0
MIN_BOX_RADII = 20.0  # every side at least 10 diameters (plan D3)
LATTICE_GAP = 1e-3  # least gap between neighbours, or to a wall, at the start, in radii (D4)
U = 1.66053906660e-27  # kg, atomic mass constant (CODATA 2018)
M_ARGON = 39.948 * U  # kg (standard atomic weight)
M_HELIUM = 4.002602 * U  # kg
R_MODEL = 1.88e-10  # m, a model radius of the order of argon's van der Waals radius


class GasSpecies(StrictModel):
    count: int = Field(ge=1, le=MAX_DISCS, strict=True, description="Number of discs n_s.")
    mass: float = Field(ge=1e-27, le=1e-20, description="Mass of one disc m, in kg.")


def _default_species() -> list[GasSpecies]:
    return [GasSpecies(count=40, mass=M_ARGON)]


def reachable(radius: float, lx: float, ly: float) -> tuple[float, float]:
    """(A′, perimeter′): the region the centres can reach and its boundary (plan D5)."""
    ax, ay = lx - 2.0 * radius, ly - 2.0 * radius
    return ax * ay, 2.0 * ax + 2.0 * ay


def packing_fraction(n: int, radius: float, lx: float, ly: float) -> float:
    """η′ = N π R² / A′ (plan D5's reachable-area convention)."""
    return n * math.pi * radius * radius / reachable(radius, lx, ly)[0]


def lattice(n: int, radius: float, lx: float, ly: float) -> tuple[int, int, float, float]:
    """(columns, rows, spacing in x, spacing in y) of the starting lattice (plan D4).

    Centres sit at R + (a + ½) h_x, R + (b + ½) h_y with h = (L − 2R)/count: neighbours are h
    apart (a gap of h − 2R) and the outer discs a gap of h/2 from the wall. The number of
    columns is chosen to make the smaller spacing as large as possible."""
    ax, ay = lx - 2.0 * radius, ly - 2.0 * radius
    best = (1, n, ax, ay / n)
    for cols in range(1, n + 1):
        rows = -(-n // cols)
        hx, hy = ax / cols, ay / rows
        if min(hx, hy) > min(best[2], best[3]):
            best = (cols, rows, hx, hy)
    return best


class GasRequest(StrictModel):
    species: list[GasSpecies] = Field(
        default_factory=_default_species,
        min_length=1,
        max_length=2,
        description="One or two species; 2-200 discs in all.",
    )
    radius: float = Field(
        default=R_MODEL, ge=1e-11, le=1e-8, description="Radius R of every disc, in m."
    )
    box_width: float = Field(default=114.0 * R_MODEL, ge=1e-10, le=1e-5, description="L_x in m.")
    box_height: float = Field(default=114.0 * R_MODEL, ge=1e-10, le=1e-5, description="L_y in m.")
    temperature: float = Field(
        default=300.0, ge=1.0, le=1e5, description="Starting temperature T₀ in K: KE₀ = N k_B T₀."
    )
    start: Literal["equal_speeds", "maxwell_boltzmann"] = "maxwell_boltzmann"
    seed: int = Field(default=1, ge=0, le=2**32 - 1, strict=True, description="Random seed.")
    max_events: int = Field(
        default=150_000, ge=10_000, le=500_000, strict=True, description="Events in the run."
    )
    save_experiment: bool = True

    @property
    def n(self) -> int:
        return sum(s.count for s in self.species)

    @model_validator(mode="after")
    def _consistent(self) -> Self:
        n, rad, lx, ly = self.n, self.radius, self.box_width, self.box_height
        if not 2 <= n <= MAX_DISCS:
            raise ValueError(
                f"the gas has {n} discs in all: use between 2 and {MAX_DISCS} (change the counts)"
            )
        masses = [s.mass for s in self.species]
        if max(masses) > MAX_MASS_RATIO * min(masses):
            raise ValueError(
                f"the heavier mass is {max(masses) / min(masses):.4g} times the lighter: keep the "
                f"mass ratio at most {MAX_MASS_RATIO:g} (equipartition relaxes too slowly beyond)"
            )
        for name, side in (("width", lx), ("height", ly)):
            if side < MIN_BOX_RADII * rad:
                raise ValueError(
                    f"the box {name} {side!r} m is under 10 disc diameters ({MIN_BOX_RADII * rad!r}"
                    " m): make the box larger or the radius smaller"
                )
        eta = packing_fraction(n, rad, lx, ly)
        if not ETA_MIN <= eta <= ETA_MAX:
            raise ValueError(
                f"the packing fraction η′ = N π R²/A′ is {eta:.4g}: keep it between {ETA_MIN:g} "
                f"and {ETA_MAX:g} by changing the box, the radius or the disc count"
            )
        _, _, hx, hy = lattice(n, rad, lx, ly)
        if min(hx, hy) - 2.0 * rad < LATTICE_GAP * rad:
            raise ValueError(
                "the starting lattice does not fit: neighbouring discs would be less than "
                f"{LATTICE_GAP:g} R apart; make the box less elongated or larger"
            )
        return self


def _box(n: int, eta: float, radius: float = R_MODEL) -> float:
    """Square side giving packing fraction η′ for n discs (reachable-area convention)."""
    return 2.0 * radius + radius * math.sqrt(n * math.pi / eta)


def _preset(
    species: list[dict[str, Any]], eta: float, events: int, start: str, seed: int
) -> dict[str, Any]:
    side = _box(sum(s["count"] for s in species), eta)
    return {
        "species": species,
        "radius": R_MODEL,
        "box_width": side,
        "box_height": side,
        "temperature": 300.0,
        "start": start,
        "seed": seed,
        "max_events": events,
    }


PRESETS: dict[str, dict[str, Any]] = {
    "argon_dilute": _preset(
        [{"count": 40, "mass": M_ARGON}], 0.01, 150_000, "maxwell_boltzmann", 1
    ),
    "dense_fluid": _preset([{"count": 80, "mass": M_ARGON}], 0.3, 75_000, "maxwell_boltzmann", 2),
    "he_ar_mixture": _preset(
        [{"count": 10, "mass": M_HELIUM}, {"count": 10, "mass": M_ARGON}],
        0.05,
        200_000,
        "maxwell_boltzmann",
        3,
    ),
    "same_speed": _preset([{"count": 40, "mass": M_ARGON}], 0.05, 150_000, "equal_speeds", 4),
}

PRESET_NOTES: dict[str, str] = {
    "argon_dilute": "40 argon-like discs at 300 K, packing fraction 0.01: nearly an ideal gas, "
    "so P A = N k T almost holds; the small excess is the discs' own size (B₂).",
    "dense_fluid": "80 discs at packing fraction 0.3: the pressure is about twice the ideal "
    "gas value, compared with Henderson's approximate equation of state.",
    "he_ar_mixture": "10 helium-like and 10 argon-like discs (mass ratio 10, same radius): the "
    "light discs move faster, but both species end with the same mean kinetic energy.",
    "same_speed": "Every disc starts with the same speed in a random direction: collisions "
    "spread the speeds into the equilibrium law.",
}


class SpeciesOut(StrictModel):
    mass: float = Field(description="kg")
    count: int
    temperature: float | None = Field(
        description="K; time-averaged KE_s/(n_s k_B); null if not equilibrated"
    )
    speed_samples: int = Field(description="Spaced single-disc samples in the test")
    ks_statistic: float | None
    ks_pvalue: float | None = Field(description="Null with fewer than K_MIN samples")


class GasBlocks(StrictModel):
    t_start: list[float] = Field(description="s")
    t_end: list[float] = Field(description="s")
    z: list[float]
    temperature: list[list[float]] = Field(description="K, one list per species")


class SpeedHistogram(StrictModel):
    """Per species: 40 bins of all N speeds at each snapshot, with both laws on the bin
    centres scaled to counts."""

    edges: list[float] = Field(description="m/s")
    counts: list[int]
    finite_n: list[float]
    maxwell_boltzmann: list[float]


class GasFrames(StrictModel):
    t: list[float] = Field(description="s")
    x: list[list[float]] = Field(description="m, one list per frame")
    y: list[list[float]] = Field(description="m, one list per frame")
    species: list[int] = Field(description="Species index of each disc")


class GasResponse(StrictModel):
    model: ModelInfo
    species: list[GasSpecies]
    radius: float
    box_width: float
    box_height: float
    temperature: float
    start: Literal["equal_speeds", "maxwell_boltzmann"]
    seed: int
    max_events: int
    units: dict[str, str]
    assumptions: list[Assumption]
    n: int
    eta: float = Field(description="η′ = N π R²/A′")
    area: float = Field(description="A′ in m²")
    perimeter: float = Field(description="perimeter′ in m")
    ke0: float = Field(description="J")
    ke_end: float = Field(description="J")
    temperature_measured: float = Field(description="T = KE₀/(N k_B), K")
    events: int
    pair_events: int
    simultaneous_events: int
    t_end: float = Field(description="s")
    equilibrated: bool
    t_equilibrated: float | None = Field(description="s; null if never")
    pair_collisions_per_disc: float
    z: float | None
    z_se: float | None
    z_virial: float
    z_henderson: float
    blocks: GasBlocks
    species_results: list[SpeciesOut]
    histograms: list[SpeedHistogram]
    frames: GasFrames
    frames_skip_collisions: bool = True
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
