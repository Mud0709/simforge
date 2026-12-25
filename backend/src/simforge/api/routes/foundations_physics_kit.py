"""IB Foundations Physics over HTTP, the modules on the shared kit: P2 slopes, P4 energy, P6
travelling and standing waves, interference and the Doppler effect, P7 heating and gas laws, P8
circuits, P12 springs, P13 fluids, P14 resistance and sensors, P15 background and
decay chains, P16 two charges, P17 a charge between two plates."""

from __future__ import annotations

import math
from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.routes.foundations_kit import LABEL, exact, kit_entry, rounding
from simforge.api.runs import Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo
from simforge.foundations.physics.background import model as background
from simforge.foundations.physics.background.schemas import (
    BackgroundInputs,
    BackgroundRequest,
    BackgroundResponse,
)
from simforge.foundations.physics.charges import model as charges
from simforge.foundations.physics.charges.schemas import (
    ChargesInputs,
    ChargesRequest,
    ChargesResponse,
)
from simforge.foundations.physics.circuits import model as circuits
from simforge.foundations.physics.circuits.schemas import (
    CircuitsInputs,
    CircuitsRequest,
    CircuitsResponse,
)
from simforge.foundations.physics.deflection import model as deflection
from simforge.foundations.physics.deflection.schemas import (
    DeflectionInputs,
    DeflectionRequest,
    DeflectionResponse,
)
from simforge.foundations.physics.doppler import model as doppler
from simforge.foundations.physics.doppler.schemas import (
    DopplerInputs,
    DopplerRequest,
    DopplerResponse,
)
from simforge.foundations.physics.energy import model as energy
from simforge.foundations.physics.energy.schemas import EnergyInputs, EnergyRequest, EnergyResponse
from simforge.foundations.physics.fission import model as fission
from simforge.foundations.physics.fission.schemas import (
    FissionInputs,
    FissionRequest,
    FissionResponse,
)
from simforge.foundations.physics.fluid import model as fluid
from simforge.foundations.physics.fluid.schemas import FluidInputs, FluidRequest, FluidResponse
from simforge.foundations.physics.gas_laws import model as gas_laws
from simforge.foundations.physics.gas_laws.schemas import (
    GasLawsInputs,
    GasLawsRequest,
    GasLawsResponse,
)
from simforge.foundations.physics.gold_foil import model as gold_foil
from simforge.foundations.physics.gold_foil.schemas import (
    GoldFoilInputs,
    GoldFoilRequest,
    GoldFoilResponse,
)
from simforge.foundations.physics.greenhouse import model as greenhouse
from simforge.foundations.physics.greenhouse.schemas import (
    GreenhouseInputs,
    GreenhouseRequest,
    GreenhouseResponse,
)
from simforge.foundations.physics.heating import model as heating
from simforge.foundations.physics.heating.schemas import (
    HeatingInputs,
    HeatingRequest,
    HeatingResponse,
)
from simforge.foundations.physics.induction import model as induction
from simforge.foundations.physics.induction.schemas import (
    InductionInputs,
    InductionRequest,
    InductionResponse,
)
from simforge.foundations.physics.interference import model as interference
from simforge.foundations.physics.interference.schemas import (
    InterferenceInputs,
    InterferenceRequest,
    InterferenceResponse,
)
from simforge.foundations.physics.levels import model as levels
from simforge.foundations.physics.levels.schemas import LevelsInputs, LevelsRequest, LevelsResponse
from simforge.foundations.physics.quantum import model as quantum
from simforge.foundations.physics.quantum.schemas import (
    QuantumInputs,
    QuantumRequest,
    QuantumResponse,
)
from simforge.foundations.physics.refraction import model as refraction
from simforge.foundations.physics.refraction.schemas import (
    RefractionInputs,
    RefractionRequest,
    RefractionResponse,
)
from simforge.foundations.physics.relativity import model as relativity
from simforge.foundations.physics.relativity.schemas import (
    RelativityInputs,
    RelativityRequest,
    RelativityResponse,
)
from simforge.foundations.physics.resistance import model as resistance
from simforge.foundations.physics.resistance.schemas import (
    ResistanceInputs,
    ResistanceRequest,
    ResistanceResponse,
)
from simforge.foundations.physics.rotation import model as rotation
from simforge.foundations.physics.rotation.schemas import (
    RotationInputs,
    RotationRequest,
    RotationResponse,
)
from simforge.foundations.physics.slope import model as slope
from simforge.foundations.physics.slope.schemas import SlopeInputs, SlopeRequest, SlopeResponse
from simforge.foundations.physics.springs import model as springs
from simforge.foundations.physics.springs.schemas import (
    SpringsInputs,
    SpringsRequest,
    SpringsResponse,
)
from simforge.foundations.physics.standing_waves import model as standing_waves
from simforge.foundations.physics.standing_waves.schemas import (
    StandingWavesInputs,
    StandingWavesRequest,
    StandingWavesResponse,
)
from simforge.foundations.physics.stars import model as stars
from simforge.foundations.physics.stars.schemas import StarsInputs, StarsRequest, StarsResponse
from simforge.foundations.physics.thermodynamics import model as thermodynamics
from simforge.foundations.physics.thermodynamics.schemas import (
    ThermodynamicsInputs,
    ThermodynamicsRequest,
    ThermodynamicsResponse,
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


def _springs_headline(s: dict[str, Any]) -> str:
    if s["situation"] == "launch":
        return f"Trolley leaves the spring at {fmt.words(s['launch_speed'])} m/s"
    return f"Spring stretches by {fmt.words(100 * s['extension'])} cm"


def _charges_headline(s: dict[str, Any]) -> str:
    verb = "attract" if s["attract"] else "repel"
    if s["zero_at"] is None:
        return f"The charges {verb} each other; the field is zero nowhere"
    side = "outside" if s["attract"] else "between"
    where = f"{side} them, {fmt.words(abs(s['zero_at']))} cm from charge 1"
    return f"The charges {verb} each other; the field is zero {where}"


def _deflection_headline(s: dict[str, Any]) -> str:
    if s["outcome"] == "through":
        if abs(s["deflection"]) < 1e-6:
            return "It gets through in a straight line"
        return f"It gets through, {fmt.words(abs(s['deflection']))} cm off its line"
    if s["outcome"] == "back":
        return "It turns round and comes back out"
    return f"It hits the {s['outcome']} plate"


def _charges_size(inputs: dict[str, Any]) -> float:
    """The larger potential at the point in volts, which two charges can cancel to nearly 0."""
    x, y, d = (float(inputs[k]) for k in ("point_x", "point_y", "distance"))
    one = abs(float(inputs["charge_1"])) / math.hypot(x, y)
    two = abs(float(inputs["charge_2"])) / math.hypot(x - d, y)
    return 900 * max(one, two)


def _deflection_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    reason = (
        "Sines and a search for the end of the path can differ in the last digits between CPUs."
    )
    close = Tolerance(relative=1e-10, absolute=0.0, reason=reason)
    return {
        "outcome": LABEL,
        # It can end where it began, so its scale is the gap between the plates.
        "deflection": Tolerance(relative=1e-10, absolute=1e-10 * inputs["gap"], reason=reason),
        "time": close,
        "speed_out": close,
        "straight_field": close,
    }


def _fluid_headline(s: dict[str, Any]) -> str:
    if s["direction"] == "floats":
        return "The ball stays where it is: it is as dense as the fluid"
    doing = {"sinks": "Sinks", "rises": "Rises"}[s["direction"]]
    return f"{doing} at {fmt.words(s['terminal_speed'])} m/s in the end"


def _resistance_headline(s: dict[str, Any]) -> str:
    ohms = f"{fmt.words(s['resistance'])} Ω"
    if s["kind"] == "wire":
        return f"Wire of {ohms} carries {fmt.words(s['current'])} A"
    return f"Sensor at {ohms}; the voltmeter reads {fmt.words(s['output_voltage'])} V"


def _background_headline(s: dict[str, Any]) -> str:
    if s["kind"] == "background":
        return (
            f"{fmt.words(s['measured'])} counts a minute, {fmt.words(s['source'])} of them "
            "from the source"
        )
    return f"Most daughter nuclei after {fmt.words(s['daughter_peak_time'])} min"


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

SPRINGS = kit_entry(
    springs,
    SpringsRequest,
    SpringsInputs,
    SpringsResponse,
    _springs_headline,
    rounding(),
)
FLUID = kit_entry(
    fluid,
    FluidRequest,
    FluidInputs,
    FluidResponse,
    _fluid_headline,
    rounding(),
)
RESISTANCE = kit_entry(
    resistance,
    ResistanceRequest,
    ResistanceInputs,
    ResistanceResponse,
    _resistance_headline,
    rounding(),
)
BACKGROUND = kit_entry(
    background,
    BackgroundRequest,
    BackgroundInputs,
    BackgroundResponse,
    _background_headline,
    rounding(lambda i: i["source_rate"] + i["background_rate"] + i["nuclei"]),
)

CHARGES = kit_entry(
    charges,
    ChargesRequest,
    ChargesInputs,
    ChargesResponse,
    _charges_headline,
    rounding(_charges_size),
)
DEFLECTION = kit_entry(
    deflection,
    DeflectionRequest,
    DeflectionInputs,
    DeflectionResponse,
    _deflection_headline,
    _deflection_tolerances,
)


def _refraction_headline(s: dict[str, Any]) -> str:
    if s["total_reflection"]:
        return f"Totally reflected: the critical angle is {fmt.words(s['critical_angle'])}°"
    return f"The ray goes on at {fmt.words(s['refracted_angle'])}° to the normal"


REFRACTION = kit_entry(
    refraction,
    RefractionRequest,
    RefractionInputs,
    RefractionResponse,
    _refraction_headline,
    rounding(),
)


def _greenhouse_headline(s: dict[str, Any]) -> str:
    warm, bare = fmt.words(s["surface_temperature"]), fmt.words(s["without_gases"])
    return f"The ground settles at {warm} K; without greenhouse gases {bare} K"


GREENHOUSE = kit_entry(
    greenhouse,
    GreenhouseRequest,
    GreenhouseInputs,
    GreenhouseResponse,
    _greenhouse_headline,
    rounding(),
)


def _levels_headline(s: dict[str, Any]) -> str:
    does = {"emission": "Gives off", "absorption": "Takes in"}[s["kind"]]
    return f"{does} a photon of {fmt.words(s['wavelength'])} nm ({s['region']})"


LEVELS = kit_entry(
    levels, LevelsRequest, LevelsInputs, LevelsResponse, _levels_headline, rounding()
)


def _gold_foil_headline(s: dict[str, Any]) -> str:
    if s["touches"]:
        return "The alpha particle reaches the nucleus"
    return f"Turned by {fmt.words(s['angle'])}°, {fmt.words(s['closest'])} fm away at its closest"


GOLD_FOIL = kit_entry(
    gold_foil, GoldFoilRequest, GoldFoilInputs, GoldFoilResponse, _gold_foil_headline, rounding()
)


def _fission_headline(s: dict[str, Any]) -> str:
    does = {"dies out": "dies out", "steady": "stays steady", "grows": "grows"}[s["behaviour"]]
    return f"The chain reaction {does}: {fmt.words(s['multiplication'])} neutrons go on"


FISSION = kit_entry(
    fission, FissionRequest, FissionInputs, FissionResponse, _fission_headline, rounding()
)


def _stars_headline(s: dict[str, Any]) -> str:
    kind = {
        "main_sequence": "Main sequence star",
        "giant": "Giant star",
        "supergiant": "Supergiant",
        "white_dwarf": "White dwarf",
        "none": "Star",
    }[s["region"]]
    return f"{kind}, {fmt.words(s['radius'])} times the Sun's radius"


STARS = kit_entry(stars, StarsRequest, StarsInputs, StarsResponse, _stars_headline, rounding())


def _rotation_headline(s: dict[str, Any]) -> str:
    spin = fmt.words(s["angular_speed"])
    if s["motion"] == "axle":
        return f"It ends up turning at {spin} rad/s"
    return f"{'Rolls' if s['rolls'] else 'Slips'} down and arrives at {fmt.words(s['speed'])} m/s"


ROTATION = kit_entry(
    rotation, RotationRequest, RotationInputs, RotationResponse, _rotation_headline, rounding()
)


def _relativity_headline(s: dict[str, Any]) -> str:
    unit = "years" if s["journey"] == "ship" else "µs"
    out, own = fmt.words(s["time_outside"]), fmt.words(s["time_inside"])
    return f"{out} {unit} outside, {own} for the {s['journey']}"


RELATIVITY = kit_entry(
    relativity,
    RelativityRequest,
    RelativityInputs,
    RelativityResponse,
    _relativity_headline,
    rounding(),
)


def _thermodynamics_headline(s: dict[str, Any]) -> str:
    does = f"Takes in {fmt.words(s['heat'])} J of heat and does {fmt.words(s['work'])} J of work"
    if s["process"] == "carnot":
        return f"Turns {fmt.words(100 * s['efficiency'])}% of the heat into work"
    return does


THERMODYNAMICS = kit_entry(
    thermodynamics,
    ThermodynamicsRequest,
    ThermodynamicsInputs,
    ThermodynamicsResponse,
    _thermodynamics_headline,
    rounding(),
)


def _induction_headline(s: dict[str, Any]) -> str:
    peak = "up to " if s["setup"] == "coil" else ""
    return f"Induces {peak}{fmt.words(abs(s['emf']))} V, {fmt.words(abs(s['current']))} A"


INDUCTION = kit_entry(
    induction, InductionRequest, InductionInputs, InductionResponse, _induction_headline, rounding()
)


def _quantum_headline(s: dict[str, Any]) -> str:
    if s["experiment"] == "compton":
        return f"The photon's wavelength grows by {fmt.words(s['shift'])} pm"
    if s["experiment"] == "electrons":
        return f"The electrons have a wavelength of {fmt.words(s['wavelength'])} nm"
    if not s["emitted"]:
        return "No electrons leave the metal"
    return f"Electrons leave with up to {fmt.words(s['max_energy'])} eV"


QUANTUM = kit_entry(
    quantum, QuantumRequest, QuantumInputs, QuantumResponse, _quantum_headline, rounding()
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


@router.get("/springs/info")
def springs_info() -> ModelInfo:
    return springs.MODEL_INFO


@router.post("/springs/simulate")
async def simulate_springs(request: SpringsRequest, repo: Repository) -> SpringsResponse:
    return await execute(SPRINGS, request, repo, save=request.save_experiment)


@router.get("/fluid/info")
def fluid_info() -> ModelInfo:
    return fluid.MODEL_INFO


@router.post("/fluid/simulate")
async def simulate_fluid(request: FluidRequest, repo: Repository) -> FluidResponse:
    return await execute(FLUID, request, repo, save=request.save_experiment)


@router.get("/resistance/info")
def resistance_info() -> ModelInfo:
    return resistance.MODEL_INFO


@router.post("/resistance/simulate")
async def simulate_resistance(request: ResistanceRequest, repo: Repository) -> ResistanceResponse:
    return await execute(RESISTANCE, request, repo, save=request.save_experiment)


@router.get("/background/info")
def background_info() -> ModelInfo:
    return background.MODEL_INFO


@router.post("/background/simulate")
async def simulate_background(request: BackgroundRequest, repo: Repository) -> BackgroundResponse:
    return await execute(BACKGROUND, request, repo, save=request.save_experiment)


@router.get("/charges/info")
def charges_info() -> ModelInfo:
    return charges.MODEL_INFO


@router.post("/charges/simulate")
async def simulate_charges(request: ChargesRequest, repo: Repository) -> ChargesResponse:
    return await execute(CHARGES, request, repo, save=request.save_experiment)


@router.get("/deflection/info")
def deflection_info() -> ModelInfo:
    return deflection.MODEL_INFO


@router.post("/deflection/simulate")
async def simulate_deflection(request: DeflectionRequest, repo: Repository) -> DeflectionResponse:
    return await execute(DEFLECTION, request, repo, save=request.save_experiment)


@router.get("/refraction/info")
def refraction_info() -> ModelInfo:
    return refraction.MODEL_INFO


@router.post("/refraction/simulate")
async def simulate_refraction(request: RefractionRequest, repo: Repository) -> RefractionResponse:
    return await execute(REFRACTION, request, repo, save=request.save_experiment)


@router.get("/greenhouse/info")
def greenhouse_info() -> ModelInfo:
    return greenhouse.MODEL_INFO


@router.post("/greenhouse/simulate")
async def simulate_greenhouse(request: GreenhouseRequest, repo: Repository) -> GreenhouseResponse:
    return await execute(GREENHOUSE, request, repo, save=request.save_experiment)


@router.get("/energy-levels/info")
def levels_info() -> ModelInfo:
    return levels.MODEL_INFO


@router.post("/energy-levels/simulate")
async def simulate_levels(request: LevelsRequest, repo: Repository) -> LevelsResponse:
    return await execute(LEVELS, request, repo, save=request.save_experiment)


@router.get("/gold-foil/info")
def gold_foil_info() -> ModelInfo:
    return gold_foil.MODEL_INFO


@router.post("/gold-foil/simulate")
async def simulate_gold_foil(request: GoldFoilRequest, repo: Repository) -> GoldFoilResponse:
    return await execute(GOLD_FOIL, request, repo, save=request.save_experiment)


@router.get("/fission/info")
def fission_info() -> ModelInfo:
    return fission.MODEL_INFO


@router.post("/fission/simulate")
async def simulate_fission(request: FissionRequest, repo: Repository) -> FissionResponse:
    return await execute(FISSION, request, repo, save=request.save_experiment)


@router.get("/stars/info")
def stars_info() -> ModelInfo:
    return stars.MODEL_INFO


@router.post("/stars/simulate")
async def simulate_stars(request: StarsRequest, repo: Repository) -> StarsResponse:
    return await execute(STARS, request, repo, save=request.save_experiment)


@router.get("/rotation/info")
def rotation_info() -> ModelInfo:
    return rotation.MODEL_INFO


@router.post("/rotation/simulate")
async def simulate_rotation(request: RotationRequest, repo: Repository) -> RotationResponse:
    return await execute(ROTATION, request, repo, save=request.save_experiment)


@router.get("/relativity/info")
def relativity_info() -> ModelInfo:
    return relativity.MODEL_INFO


@router.post("/relativity/simulate")
async def simulate_relativity(request: RelativityRequest, repo: Repository) -> RelativityResponse:
    return await execute(RELATIVITY, request, repo, save=request.save_experiment)


@router.get("/thermodynamics/info")
def thermodynamics_info() -> ModelInfo:
    return thermodynamics.MODEL_INFO


@router.post("/thermodynamics/simulate")
async def simulate_thermodynamics(
    request: ThermodynamicsRequest, repo: Repository
) -> ThermodynamicsResponse:
    return await execute(THERMODYNAMICS, request, repo, save=request.save_experiment)


@router.get("/induction/info")
def induction_info() -> ModelInfo:
    return induction.MODEL_INFO


@router.post("/induction/simulate")
async def simulate_induction(request: InductionRequest, repo: Repository) -> InductionResponse:
    return await execute(INDUCTION, request, repo, save=request.save_experiment)


@router.get("/quantum/info")
def quantum_info() -> ModelInfo:
    return quantum.MODEL_INFO


@router.post("/quantum/simulate")
async def simulate_quantum(request: QuantumRequest, repo: Repository) -> QuantumResponse:
    return await execute(QUANTUM, request, repo, save=request.save_experiment)
