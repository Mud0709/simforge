"""IB Foundations Physics over HTTP, the modules on the shared kit: P2 slopes, P4 energy, P6
travelling and standing waves, interference and the Doppler effect, P7 heating and gas laws, P8
circuits."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.routes.foundations_kit import exact, kit_entry, rounding
from simforge.api.runs import execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo
from simforge.foundations.physics.circuits import model as circuits
from simforge.foundations.physics.circuits.schemas import (
    CircuitsInputs,
    CircuitsRequest,
    CircuitsResponse,
)
from simforge.foundations.physics.doppler import model as doppler
from simforge.foundations.physics.doppler.schemas import (
    DopplerInputs,
    DopplerRequest,
    DopplerResponse,
)
from simforge.foundations.physics.energy import model as energy
from simforge.foundations.physics.energy.schemas import EnergyInputs, EnergyRequest, EnergyResponse
from simforge.foundations.physics.gas_laws import model as gas_laws
from simforge.foundations.physics.gas_laws.schemas import (
    GasLawsInputs,
    GasLawsRequest,
    GasLawsResponse,
)
from simforge.foundations.physics.heating import model as heating
from simforge.foundations.physics.heating.schemas import (
    HeatingInputs,
    HeatingRequest,
    HeatingResponse,
)
from simforge.foundations.physics.interference import model as interference
from simforge.foundations.physics.interference.schemas import (
    InterferenceInputs,
    InterferenceRequest,
    InterferenceResponse,
)
from simforge.foundations.physics.slope import model as slope
from simforge.foundations.physics.slope.schemas import SlopeInputs, SlopeRequest, SlopeResponse
from simforge.foundations.physics.standing_waves import model as standing_waves
from simforge.foundations.physics.standing_waves.schemas import (
    StandingWavesInputs,
    StandingWavesRequest,
    StandingWavesResponse,
)
from simforge.foundations.physics.waves import model as waves
from simforge.foundations.physics.waves.schemas import WavesInputs, WavesRequest, WavesResponse

router = APIRouter(prefix="/foundations/physics", tags=["foundations"])


def _slope_headline(s: dict[str, Any]) -> str:
    if s["state"] == "rests":
        return f"Stays at rest, held by {fmt.words(abs(s['friction']))} N of friction"
    way = "down" if s["state"] == "slides_down" else "up"
    return f"Slides {way} the slope at {fmt.words(abs(s['acceleration']))} m/s²"


def _energy_headline(s: dict[str, Any]) -> str:
    if s["situation"] == "motor":
        return f"Motor lifts the load with {fmt.words(100 * s['efficiency'])}% efficiency"
    if s["outcome"] == "never_starts":
        return "The ride never starts: resistance holds it at the top"
    if s["outcome"] == "stops":
        return f"Stops on the track after losing {fmt.words(s['wasted_energy'])} J"
    return f"Reaches the bottom at {fmt.words(s['end_speed'])} m/s"


def _standing_waves_headline(s: dict[str, Any]) -> str:
    return f"Harmonic {s['harmonic']} at {fmt.words(s['frequency'])} Hz"


def _waves_headline(s: dict[str, Any]) -> str:
    return (
        f"Waves {fmt.words(s['wavelength'])} m long; the point is "
        f"{fmt.words(s['phase_difference'])}° out of step with the source"
    )


def _interference_headline(s: dict[str, Any]) -> str:
    doing = {"in_step": "add up", "opposite": "cancel", "between": "partly cancel"}[s["meeting"]]
    return f"The waves {doing}: {fmt.words(s['waves_difference'])} wavelengths of path difference"


def _doppler_headline(s: dict[str, Any]) -> str:
    if s["case"] == "light":
        shift = 100 * s["wavelength_change"]
        words = fmt.ends(shift, "% longer", "% shorter", "unchanged").replace(" %", "%")
        return f"Light received {words}"
    return f"Heard at {fmt.words(s['received_frequency'])} Hz"


def _heating_headline(s: dict[str, Any]) -> str:
    doing = {"solid": "still solid", "gas": "all gas"}.get(s["phase"], s["phase"])
    return f"{fmt.words(s['temperature'])} °C, {doing}"


def _gas_laws_headline(s: dict[str, Any]) -> str:
    if s["keep"] == "pressure":
        return f"Temperature {fmt.moved(s['temperature_before'], s['temperature_after'])} K"
    return f"Pressure {fmt.moved(s['pressure_before'], s['pressure_after'])} kPa"


def _circuits_headline(s: dict[str, Any]) -> str:
    current, volts = fmt.words(s["current"]), fmt.words(s["terminal_voltage"])
    return f"{current} A from the cell, {volts} V across its terminals"


SLOPE = kit_entry(
    slope,
    SlopeRequest,
    SlopeInputs,
    SlopeResponse,
    _slope_headline,
    rounding(lambda i: i["mass"] * i["gravity"] + i["push"]),
)
ENERGY = kit_entry(
    energy,
    EnergyRequest,
    EnergyInputs,
    EnergyResponse,
    _energy_headline,
    rounding(
        lambda i: (
            i["mass"] * (i["gravity"] * i["height"] + i["start_speed"] ** 2)
            + i["resistance"] * (i["length"] + i["height"])
        )
    ),
)
STANDING_WAVES = kit_entry(
    standing_waves,
    StandingWavesRequest,
    StandingWavesInputs,
    StandingWavesResponse,
    _standing_waves_headline,
    exact,
)
WAVES = kit_entry(
    waves,
    WavesRequest,
    WavesInputs,
    WavesResponse,
    _waves_headline,
    # The phase difference is what is left of up to 20 waves of 360 degrees.
    rounding(lambda i: 360 * i["place"] * i["frequency"] / i["wave_speed"]),
)
INTERFERENCE = kit_entry(
    interference,
    InterferenceRequest,
    InterferenceInputs,
    InterferenceResponse,
    _interference_headline,
    # The intensity is at most 1 and can come out near 0 where the waves cancel.
    rounding(lambda i: 1.0),
)
DOPPLER = kit_entry(
    doppler,
    DopplerRequest,
    DopplerInputs,
    DopplerResponse,
    _doppler_headline,
    rounding(),
)
HEATING = kit_entry(
    heating,
    HeatingRequest,
    HeatingInputs,
    HeatingResponse,
    _heating_headline,
    exact,
)
GAS_LAWS = kit_entry(
    gas_laws,
    GasLawsRequest,
    GasLawsInputs,
    GasLawsResponse,
    _gas_laws_headline,
    exact,
)
CIRCUITS = kit_entry(
    circuits,
    CircuitsRequest,
    CircuitsInputs,
    CircuitsResponse,
    _circuits_headline,
    exact,
)


@router.get("/slope/info")
def slope_info() -> ModelInfo:
    return slope.MODEL_INFO


@router.post("/slope/simulate")
async def simulate_slope(request: SlopeRequest, repo: Repository) -> SlopeResponse:
    return await execute(SLOPE, request, repo, save=request.save_experiment)


@router.get("/energy/info")
def energy_info() -> ModelInfo:
    return energy.MODEL_INFO


@router.post("/energy/simulate")
async def simulate_energy(request: EnergyRequest, repo: Repository) -> EnergyResponse:
    return await execute(ENERGY, request, repo, save=request.save_experiment)


@router.get("/standing-waves/info")
def standing_waves_info() -> ModelInfo:
    return standing_waves.MODEL_INFO


@router.post("/standing-waves/simulate")
async def simulate_standing_waves(
    request: StandingWavesRequest, repo: Repository
) -> StandingWavesResponse:
    return await execute(STANDING_WAVES, request, repo, save=request.save_experiment)


@router.get("/doppler/info")
def doppler_info() -> ModelInfo:
    return doppler.MODEL_INFO


@router.post("/doppler/simulate")
async def simulate_doppler(request: DopplerRequest, repo: Repository) -> DopplerResponse:
    return await execute(DOPPLER, request, repo, save=request.save_experiment)


@router.get("/heating/info")
def heating_info() -> ModelInfo:
    return heating.MODEL_INFO


@router.post("/heating/simulate")
async def simulate_heating(request: HeatingRequest, repo: Repository) -> HeatingResponse:
    return await execute(HEATING, request, repo, save=request.save_experiment)


@router.get("/gas-laws/info")
def gas_laws_info() -> ModelInfo:
    return gas_laws.MODEL_INFO


@router.post("/gas-laws/simulate")
async def simulate_gas_laws(request: GasLawsRequest, repo: Repository) -> GasLawsResponse:
    return await execute(GAS_LAWS, request, repo, save=request.save_experiment)


@router.get("/circuits/info")
def circuits_info() -> ModelInfo:
    return circuits.MODEL_INFO


@router.post("/circuits/simulate")
async def simulate_circuits(request: CircuitsRequest, repo: Repository) -> CircuitsResponse:
    return await execute(CIRCUITS, request, repo, save=request.save_experiment)


@router.get("/waves/info")
def waves_info() -> ModelInfo:
    return waves.MODEL_INFO


@router.post("/waves/simulate")
async def simulate_waves(request: WavesRequest, repo: Repository) -> WavesResponse:
    return await execute(WAVES, request, repo, save=request.save_experiment)


@router.get("/interference/info")
def interference_info() -> ModelInfo:
    return interference.MODEL_INFO


@router.post("/interference/simulate")
async def simulate_interference(
    request: InterferenceRequest, repo: Repository
) -> InterferenceResponse:
    return await execute(INTERFERENCE, request, repo, save=request.save_experiment)
