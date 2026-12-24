"""Orchestrates one schools-of-thought study (roadmap 3.5, plan D1-D6): 3.4's impulse-response
study run once per named set, with the same shock. Pure computation: no HTTP, no database."""

from __future__ import annotations

import time
from dataclasses import dataclass

from simforge.core.schemas import Assumption, ModelInfo
from simforge.economy.nk3_irf import model as irf
from simforge.economy.nk3_irf.schemas import ImpulseRequest
from simforge.economy.nk3_schools import sets
from simforge.economy.nk3_schools.schemas import SchoolsRequest

MODEL_INFO = ModelInfo(
    id="economy.nk3.schools",
    version="1.0.0",
    name="Schools of thought (New Keynesian model)",
    description="One named shock traced under three stylised parameter sets, labelled "
    "Keynesian, Monetarist and New Classical, side by side: what follows if you assume each.",
)

FRAMING_NOTE = (
    "Schools of thought here are assumption sets: what follows if you assume this. Each is one "
    "stylised parameter set inside a New Keynesian model, with the same policy rule; they say "
    "nothing about which school is right."
)

UNITS = irf.UNITS

ASSUMPTIONS: list[Assumption] = [
    *irf.ASSUMPTIONS,
    Assumption(
        id="common_rule",
        statement="Every set uses the same inflation-only rule (φ_π = 0.5, φ_x = 0) and Okun "
        "coefficient β = 2, so every difference between the sets comes from a and κ alone. "
        "Each school's policy views are stated in words, not modelled.",
    ),
    Assumption(
        id="shared_phillips_curve",
        statement="All three sets share the accelerationist Phillips curve π̃_t = π̃_{t-1} + "
        "κx_t: a natural rate, a vertical long-run Phillips curve and full inflation inertia. "
        "The Keynesian set is therefore a post-1970 Keynesian, not the 1960s stable trade-off.",
    ),
    Assumption(
        id="stylised_sets",
        statement="The set values are stylised to display each assumption, not estimated. The "
        "characterisations follow standard textbook accounts (e.g. Snowdon and Vane, Modern "
        "Macroeconomics, 2005), from memory, not verified.",
    ),
]

EQUATIONS = irf.EQUATIONS

METHOD_NOTE = (
    "Each set's responses are the Impulse responses page's study of the same unit shock with that "
    "set's parameters (itself one economy.nk3 run), with its metrics and per-run checks. "
    "Comparisons between sets are measured in these runs. An ordering is proved only for the "
    "sacrifice ratio where it equals 1/κ (no cost-push acting after the inflation peak; "
    "otherwise it is observed) and for the output response one lag after a monetary shock (-a)."
)


@dataclass(frozen=True, slots=True)
class SchoolRun:
    school: sets.SchoolSet
    computation: irf.ImpulseComputation


@dataclass(frozen=True, slots=True)
class SchoolsComputation:
    results: list[SchoolRun]
    elapsed_ms: float


def impulse_request(request: SchoolsRequest, school: sets.SchoolSet) -> ImpulseRequest:
    return ImpulseRequest(
        parameters=school.parameters,
        preset=request.preset,
        persistence=request.persistence,
        horizon=request.horizon,
        save_experiment=False,
    )


def run(request: SchoolsRequest) -> SchoolsComputation:
    start = time.perf_counter()
    results = [SchoolRun(s, irf.run(impulse_request(request, s))) for s in sets.SETS]
    return SchoolsComputation(results, (time.perf_counter() - start) * 1e3)
