"""One run of IB module P28: light that acts like particles, and electrons that act like waves."""
# ruff: noqa: RUF001, RUF003 (maths symbols are the notation)

from __future__ import annotations

import math

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.equations import Equation
from simforge.foundations.kit import KitRun, Line, check, clock
from simforge.foundations.physics.quantum.schemas import (
    CHARGE,
    LIGHT,
    MASS,
    PLANCK,
    Compton,
    Electrons,
    Photoelectric,
    QuantumInputs,
    QuantumResult,
    QuantumSummary,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.quantum",
    version="1.0.0",
    name="Quantum physics (IB Foundations)",
    description="Three experiments on waves and particles: the photoelectric effect, Compton "
    "scattering and the diffraction of electrons.",
)
UNITS = {"energy": "eV or keV", "wavelength": "nm or pm", "angle": "degrees"}
ASSUMPTIONS = [
    Assumption(
        id="one_photon",
        statement="Each electron takes in one photon, or none. The page gives the fastest "
        "electrons; the others lose some energy inside the metal.",
    ),
    Assumption(
        id="free_electron",
        statement="In Compton scattering the electron is free and at rest at first. Electrons in "
        "a real atom are bound, which matters little for X-rays.",
    ),
    Assumption(
        id="slow_electrons",
        statement="Up to 1000 V an electron is slow enough for Eₖ = ½mv²: its wavelength is right "
        "to 0.05%.",
    ),
    Assumption(
        id="surface",
        statement="The electrons scatter from rows of atoms on the surface of the crystal and "
        "arrive head-on.",
    ),
]
EQUATIONS = [
    Equation(id="photon", text="E = hf = hc ÷ λ", meaning="Energy of one photon."),
    Equation(
        id="einstein",
        text="E_max = hf − Φ",
        meaning="What is left for the electron once it has paid the work function Φ.",
    ),
    Equation(
        id="compton",
        text="λ′ − λ = h ÷ (mc) × (1 − cos θ)",
        meaning="A photon has momentum. A collision takes some of it, so the wavelength grows.",
    ),
    Equation(
        id="de_broglie",
        text="λ = h ÷ p",
        meaning="De Broglie: everything that moves has a wavelength.",
    ),
    Equation(
        id="grating",
        text="d sin θ = λ",
        meaning="Where waves from neighbouring rows of atoms arrive in step for the first time.",
    ),
]
METHOD_NOTE = "Exact formulas. Compton scattering uses relativistic energy and momentum."
POINTS = 180


def _photoelectric(r: QuantumInputs) -> tuple[Photoelectric, list[Line], list[ValidationCheck]]:
    f = LIGHT / (r.wavelength * 1e-9)
    photon = PLANCK * f / CHARGE
    needed = r.work_function * CHARGE / PLANCK
    left = photon - r.work_function
    out = left > 0
    result = Photoelectric(
        photon_energy=photon,
        frequency=f / 1e14,
        threshold_frequency=needed / 1e14,
        threshold_wavelength=LIGHT / needed * 1e9,
        emitted=out,
        max_energy=left if out else None,
        stopping_voltage=left if out else None,
        max_speed=math.sqrt(2 * left * CHARGE / MASS) / 1e6 if out else None,
        photons=r.power * 1e-3 / (photon * CHARGE) / 1e15,
    )
    last = 1.25 * max(f, needed) / 1e14
    slope = PLANCK * 1e14 / CHARGE
    start = needed / 1e14
    lines = [
        Line(
            id="fastest",
            label="Fastest electrons",
            x=[start, last],
            y=[0.0, slope * last - r.work_function],
        ),
        Line(id="back", label="Line continued", x=[0.0, start], y=[-r.work_function, 0.0]),
        Line(id="here", label="This light", x=[f / 1e14], y=[max(left, 0.0)]),
    ]
    checks = [
        check(
            "threshold",
            "At the threshold wavelength a photon has just enough energy",
            PLANCK * LIGHT / (result.threshold_wavelength * 1e-9 * CHARGE),
            r.work_function,
            r.work_function,
            "hc ÷ λ₀ against the work function.",
        ),
        check(
            "power",
            "The photons carry the power of the light",
            result.photons * 1e15 * photon * CHARGE,
            r.power * 1e-3,
            r.power * 1e-3,
            "Photons a second times the energy of one.",
        ),
    ]
    return result, lines, checks


def _compton(r: QuantumInputs) -> tuple[Compton, list[Line], list[ValidationCheck]]:
    unit = PLANCK / (MASS * LIGHT) * 1e12  # 2.43 pm
    turn = math.radians(r.scattering)
    shift = 2 * unit * math.sin(turn / 2) ** 2
    after = r.xray + shift

    def kev(pm: float) -> float:
        return PLANCK * LIGHT / (pm * 1e-12 * CHARGE) / 1e3

    before_e, after_e = kev(r.xray), kev(after)
    given = before_e * shift / after
    # Momentum × c, in keV: along the beam and across it.
    along, across = before_e - after_e * math.cos(turn), after_e * math.sin(turn)
    result = Compton(
        shift=shift,
        new_wavelength=after,
        energy_before=before_e,
        energy_after=after_e,
        electron_energy=given,
        electron_angle=None
        if r.scattering == 0
        else 0.0
        if r.scattering == 180
        else math.degrees(math.atan2(across, along)),
    )
    rest = MASS * LIGHT**2 / CHARGE / 1e3
    angles = [180.0 * i / POINTS for i in range(POINTS + 1)]
    lines = [
        Line(
            id="by_angle",
            label="New wavelength",
            x=angles,
            y=[r.xray + 2 * unit * math.sin(math.radians(a) / 2) ** 2 for a in angles],
        ),
        Line(id="old", label="Before", x=[0.0, 180.0], y=[r.xray, r.xray]),
        Line(id="here", label="This run", x=[r.scattering], y=[after]),
    ]
    checks = [
        check(
            "momentum",
            "The electron has the energy that its momentum asks for",
            along**2 + across**2,
            given**2 + 2 * given * rest,
            before_e**2,
            "Momentum from the photon's change, against E² = (pc)² + (mc²)².",
        ),
        check(
            "energy",
            "No energy is lost",
            after_e + given,
            before_e,
            before_e,
            "Photon and electron after, against the photon before.",
        ),
    ]
    return result, lines, checks


def _electrons(r: QuantumInputs) -> tuple[Electrons, list[Line], list[ValidationCheck]]:
    def wave(volts: float) -> float:
        """h ÷ √(2meV), in nm."""
        return PLANCK / math.sqrt(2 * MASS * CHARGE * volts) * 1e9

    def turned(volts: float) -> float | None:
        s = wave(volts) / r.spacing
        return math.degrees(math.asin(s)) if s <= 1 else None

    momentum = math.sqrt(2 * MASS * CHARGE * r.voltage)
    speed = momentum / MASS
    result = Electrons(
        speed=speed / 1e6,
        momentum=momentum * 1e24,
        wavelength=wave(r.voltage),
        angle=turned(r.voltage),
    )
    lowest = max(1.0, r.voltage / 10)
    volts = [lowest + (2 * r.voltage - lowest) * i / POINTS for i in range(POINTS + 1)]
    seen = [(v, a) for v in volts if (a := turned(v)) is not None]
    lines = [
        Line(id="by_voltage", label="Wavelength", x=volts, y=[wave(v) for v in volts]),
        Line(id="here", label="This run", x=[r.voltage], y=[result.wavelength]),
        Line(id="angles", label="First maximum", x=[v for v, _ in seen], y=[a for _, a in seen]),
    ]
    if result.angle is not None:
        lines.append(Line(id="here_angle", label="This run", x=[r.voltage], y=[result.angle]))
    checks = [
        check(
            "energy",
            "The voltage gives the kinetic energy",
            0.5 * MASS * speed**2,
            CHARGE * r.voltage,
            CHARGE * r.voltage,
            "½mv² against qV.",
        ),
        check(
            "wave",
            "The wavelength belongs to the momentum",
            result.wavelength * 1e-9 * momentum,
            PLANCK,
            PLANCK,
            "λp against h.",
        ),
    ]
    return result, lines, checks


def run(r: QuantumInputs) -> KitRun[QuantumResult, QuantumSummary]:
    start = clock()
    light = xray = beam = None
    if r.experiment == "photoelectric":
        light, lines, checks = _photoelectric(r)
    elif r.experiment == "compton":
        xray, lines, checks = _compton(r)
    else:
        beam, lines, checks = _electrons(r)
    result = QuantumResult(photoelectric=light, compton=xray, electrons=beam)
    summary = QuantumSummary(
        experiment=r.experiment,
        emitted=light.emitted if light else None,
        max_energy=light.max_energy if light else None,
        shift=xray.shift if xray else None,
        wavelength=beam.wavelength if beam else None,
    )
    return KitRun(result, summary, lines, checks, clock() - start)
