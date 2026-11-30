"""The named shock library (roadmap 3.4, plan D2, D3): 4 kinds x 3 profiles, minus a permanent
cost-push (3.3 D3: it would leave x* = -s / kappa forever), so 11 presets. Pure data."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from simforge.core.errors import ModelDomainError
from simforge.economy.shocks import ShockProfile

KINDS = ("demand", "fiscal", "monetary", "cost_push")
PROFILES = ("one_off", "persistent", "permanent")
DEFAULT_PERSISTENCE = 0.5
MAX_PERSISTENCE = 0.95  # keeps "persistent" visibly distinct from "permanent" (rho = 1)
MAX_COST_PUSH_PERSISTENCE = 0.9  # 3.3 D3 cap

_KIND_TEXT = {
    "demand": ("Demand", "a rise in private spending (consumption or investment)"),
    "fiscal": (
        "Fiscal",
        "a rise in government spending; it enters through demand, the same channel as a "
        "demand shock in this model",
    ),
    "monetary": ("Monetary", "the central bank sets the real rate above what its rule says"),
    "cost_push": ("Cost-push", "a jump in costs (for example energy) that raises inflation"),
}
_PROFILE_TEXT = {
    "one_off": ("one-off", "for one period only"),
    "persistent": ("persistent", "fading by the share rho each period"),
    "permanent": ("permanent", "lasting for ever"),
}


@dataclass(frozen=True)
class Preset:
    id: str
    kind: str
    profile: str
    name: str
    description: str


def _make(kind: str, profile: str) -> Preset:
    kname, ktext = _KIND_TEXT[kind]
    pname, ptext = _PROFILE_TEXT[profile]
    return Preset(
        id=f"{kind}.{profile}",
        kind=kind,
        profile=profile,
        name=f"{kname} shock, {pname}",
        description=f"One unit of {ktext}, {ptext}.",
    )


_PRESETS: tuple[Preset, ...] = tuple(
    _make(k, p) for k in KINDS for p in PROFILES if (k, p) != ("cost_push", "permanent")
)
PRESET_IDS: tuple[str, ...] = tuple(p.id for p in _PRESETS)
_BY_ID = {p.id: p for p in _PRESETS}


def presets() -> Sequence[Preset]:
    return _PRESETS


def get(preset: str) -> Preset:
    try:
        return _BY_ID[preset]
    except KeyError:
        raise ModelDomainError(
            f"unknown preset {preset!r}; choose one of {', '.join(PRESET_IDS)}"
        ) from None


def persistence_of(preset: str, persistence: float | None) -> float:
    """rho of the preset: 0 (one-off), the user value or 0.5 (persistent), 1 (permanent)."""
    pr = get(preset)
    if pr.profile != "persistent":
        if persistence is not None:
            raise ModelDomainError(
                f"persistence applies only to persistent presets; {preset} is {pr.profile}, "
                "so leave persistence empty"
            )
        return 0.0 if pr.profile == "one_off" else 1.0
    if persistence is None:
        return DEFAULT_PERSISTENCE
    cap = MAX_COST_PUSH_PERSISTENCE if pr.kind == "cost_push" else MAX_PERSISTENCE
    if not 0.0 <= persistence <= cap:
        raise ModelDomainError(
            f"persistence of {preset} must lie in [0, {cap}], got {persistence!r}"
        )
    return persistence


def unit_shock(preset: str, persistence: float | None = None) -> tuple[str, ShockProfile]:
    """The engine shock: size +1 at period 1 from the steady state (D3)."""
    rho = persistence_of(preset, persistence)
    return get(preset).kind, ShockProfile(size=1.0, start_period=1, persistence=rho)
