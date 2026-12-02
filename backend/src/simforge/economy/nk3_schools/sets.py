"""The three named parameter sets (roadmap 3.5, plan D3, D4). Pure data.

Every set uses the same inflation-only rule (phi_pi = 0.5, phi_x = 0) and Okun beta = 2, so
the sets differ only in a and kappa: what each assumes about the economy. The values are
stylised to display those assumptions, not estimated; the characterisations follow standard
textbook accounts (e.g. Snowdon and Vane, Modern Macroeconomics, 2005), from memory, not
verified. Changing any value here needs a version bump of economy.nk3.schools (plan D2).
"""

from __future__ import annotations

from dataclasses import dataclass

from simforge.core.errors import ModelDomainError
from simforge.economy.nk3.schemas import Nk3Parameters

COMMON_PHI_PI = 0.5
COMMON_PHI_X = 0.0
COMMON_BETA = 2.0


@dataclass(frozen=True)
class SchoolSet:
    id: str
    name: str
    assumes: tuple[str, ...]
    policy_views: str
    parameters: Nk3Parameters


def _params(a: float, kappa: float) -> Nk3Parameters:
    return Nk3Parameters(
        a=a, kappa=kappa, phi_pi=COMMON_PHI_PI, phi_x=COMMON_PHI_X, beta=COMMON_BETA
    )


SETS: tuple[SchoolSet, ...] = (
    SchoolSet(
        id="keynesian",
        name="Keynesian",
        assumes=(
            "Prices and wages are sticky: the short-run Phillips curve is flat (small κ = 0.2).",
            "Spending is not very sensitive to the real rate (small a = 0.5).",
        ),
        policy_views="Keynesians favour active stabilisation, above all fiscal policy and "
        "discretion. Not modelled here: every set uses the same rule, and fiscal policy enters "
        "only as a demand shift.",
        parameters=_params(0.5, 0.2),
    ),
    SchoolSet(
        id="monetarist",
        name="Monetarist",
        assumes=(
            "Spending is sensitive to the real rate (large a = 1.5).",
            "Prices adjust at a moderate speed (κ = 0.5).",
        ),
        policy_views="Monetarists favour a fixed rule for steady money-supply growth and no "
        "fine-tuning of output. Not modelled here: this model has no money-growth rule, and "
        "every set uses the same interest-rate rule.",
        parameters=_params(1.5, 0.5),
    ),
    SchoolSet(
        id="new_classical",
        name="New Classical (flexible prices, backward-looking expectations)",
        assumes=(
            "Prices are flexible and markets clear fast: short-run supply is steep "
            "(large κ = 1.5).",
            "Spending responds to the real rate at the middle value a = 1.",
            "Expectations here are still backward-looking. New Classical economics assumes "
            "rational expectations, which this model does not have, so policy ineffectiveness "
            "and costless credible disinflation are neither shown nor refuted here. The small "
            "sacrifice ratio (1/κ) comes from the large κ alone, not from credibility.",
        ),
        policy_views="New Classical economists favour clear, credible rules and doubt that "
        "systematic policy can move output. Not modelled here: every set uses the same rule.",
        parameters=_params(1.0, 1.5),
    ),
)
SET_IDS: tuple[str, ...] = tuple(s.id for s in SETS)
_BY_ID = {s.id: s for s in SETS}


def get(set_id: str) -> SchoolSet:
    try:
        return _BY_ID[set_id]
    except KeyError:
        raise ModelDomainError(
            f"unknown school set {set_id!r}; choose one of {', '.join(SET_IDS)}"
        ) from None
