"""Request and response of IB module P28, quantum physics (Physics E.2, HL)."""
# ruff: noqa: RUF001 (maths symbols are the notation)

from __future__ import annotations

from typing import Literal

from pydantic import Field

from simforge.core.schemas import StrictModel
from simforge.foundations.kit import KitInputs, KitResponse, Num

PLANCK = 6.62607015e-34  # J s, exact
LIGHT = 2.99792458e8  # m/s, exact
CHARGE = 1.602176634e-19  # C, exact
MASS = 9.1093837e-31  # of an electron, kg
Experiment = Literal["photoelectric", "compton", "electrons"]


class QuantumInputs(KitInputs):
    experiment: Experiment = Field(
        default="photoelectric",
        description="Light on a metal, X-rays on electrons, or electrons on a crystal.",
    )
    wavelength: Num = Field(default=400.0, ge=100, le=2000, description="Of the light, in nm.")
    work_function: Num = Field(default=2.3, ge=0.5, le=10, description="Of the metal, in eV.")
    power: Num = Field(default=1.0, ge=0, le=1000, description="Of the light, in mW.")
    xray: Num = Field(default=20.0, ge=0.1, le=1000, description="Wavelength of X-rays, in pm.")
    scattering: Num = Field(
        default=90.0, ge=0, le=180, description="Angle the photon is turned by, in degrees."
    )
    voltage: Num = Field(
        default=54.0, ge=1, le=1000, description="That speeds up the electrons, in V."
    )
    spacing: Num = Field(default=0.215, ge=0.02, le=10, description="Between rows of atoms, in nm.")


class QuantumRequest(QuantumInputs):
    save_experiment: bool = True


class Photoelectric(StrictModel):
    photon_energy: float = Field(description="In eV.")
    frequency: float = Field(description="Of the light, in 10¹⁴ Hz.")
    threshold_frequency: float = Field(description="In 10¹⁴ Hz.")
    threshold_wavelength: float = Field(description="In nm.")
    emitted: bool
    max_energy: float | None = Field(description="Of the fastest electrons, in eV.")
    stopping_voltage: float | None = Field(description="That turns the fastest back, in V.")
    max_speed: float | None = Field(description="In 10⁶ m/s.")
    photons: float = Field(description="Arriving each second, in 10¹⁵.")


class Compton(StrictModel):
    shift: float = Field(description="λ′ − λ, in pm.")
    new_wavelength: float = Field(description="In pm.")
    energy_before: float = Field(description="Of the photon, in keV.")
    energy_after: float = Field(description="Of the photon, in keV.")
    electron_energy: float = Field(description="Kinetic, in keV.")
    electron_angle: float | None = Field(
        description="Of the electron, to the other side, in degrees; null when it stays at rest."
    )


class Electrons(StrictModel):
    speed: float = Field(description="In 10⁶ m/s.")
    momentum: float = Field(description="In 10⁻²⁴ kg m/s.")
    wavelength: float = Field(description="h ÷ p, in nm.")
    angle: float | None = Field(
        description="Of the first maximum, in degrees; null when the wavelength is too long."
    )


class QuantumResult(StrictModel):
    photoelectric: Photoelectric | None
    compton: Compton | None
    electrons: Electrons | None


class QuantumSummary(StrictModel):
    experiment: Experiment
    emitted: bool | None
    max_energy: float | None
    shift: float | None
    wavelength: float | None


class QuantumResponse(KitResponse):
    parameters: QuantumInputs
    result: QuantumResult
    summary: QuantumSummary
