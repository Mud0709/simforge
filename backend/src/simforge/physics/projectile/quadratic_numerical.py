"""Numerical integration of projectile motion with quadratic drag (roadmap 2.1, plan D3).

Model: F = -c|v|v (c in kg/m), so with kappa = c/m::

    dvx/dt = -kappa |v| vx
    dvy/dt = -g - kappa |v| vy

The 2-D motion has no closed form, so this module is the only source of the trajectory;
:mod:`.quadratic_reference` holds what *is* exact (the vertical flight, the terminal speed,
the hodograph invariant, the bounds) and is used here only for the terminal speed.

The state vector is ``[x, y, vx, vy, W]``, where ``W`` is the work done *against* drag,
``dW/dt = c |v|^3``. ``W`` is coded from that formula directly, never as ``-F . v`` from the
force function: a wrong force law would then also give a "consistent" ``W``, and the energy
balance ``KE + PE + W = E0`` (R5) would catch nothing.

The landing and apex events are shared with the linear solver in :mod:`.landing`
(roadmap 2.4, plan D12).
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from simforge.physics.projectile import landing
from simforge.physics.projectile import quadratic_reference as qr
from simforge.physics.projectile.numerical import FloatArray, NumericalSolution, SolverMethod


@dataclass(frozen=True, slots=True)
class QuadraticSetup:
    """Physical parameters in SI units. Validation happens in the API schema layer;
    this class assumes finite, physically meaningful values (as ``ProjectileSetup``)."""

    initial_speed: float  # m/s
    launch_angle_rad: float  # rad, measured from the horizontal
    launch_height: float  # m
    mass: float  # kg
    drag_constant: float  # kg/m (c in F = -c|v|v); 0 means vacuum
    gravity: float  # m/s^2
    wind_speed: float = 0.0  # m/s along +x; negative blows back towards the launcher

    # The flight as seen by someone drifting with the wind ("the air frame"): the air is still
    # there and gravity is the same, so every exact reference for still air holds for it, with
    # the launch velocity (vx0 - wind, vy0). In still air these are the launch values themselves.
    @property
    def air_vx0(self) -> float:
        """|vx0 - wind|, taken as exactly 0 when only rounding is left (1e-12 of the terms)."""
        if self.wind_speed == 0:
            return self.vx0
        ax = abs(self.vx0 - self.wind_speed)
        return 0.0 if ax <= 1e-12 * abs(self.wind_speed) else ax

    @property
    def air_speed0(self) -> float:
        if self.wind_speed == 0:
            return self.initial_speed
        return math.hypot(self.air_vx0, self.vy0)

    @property
    def air_angle_rad(self) -> float:
        if self.wind_speed == 0:
            return self.launch_angle_rad
        return math.atan2(self.vy0, self.air_vx0)

    @property
    def is_vertical_in_air(self) -> bool:
        return self.is_vertical if self.wind_speed == 0 else self.air_vx0 == 0

    @property
    def is_vertical(self) -> bool:
        """Exactly 90 degrees: math.radians(90.0) == math.pi / 2 holds exactly in float64."""
        return self.launch_angle_rad == math.pi / 2

    @property
    def vx0(self) -> float:
        # cos(math.radians(90)) is 6.1e-17, not 0: a vertical launch would get a fake range
        # and a defined-looking hodograph invariant. Exactly vertical means exactly vx0 = 0.
        if self.is_vertical:
            return 0.0
        return self.initial_speed * math.cos(self.launch_angle_rad)

    @property
    def vy0(self) -> float:
        return self.initial_speed * math.sin(self.launch_angle_rad)

    @property
    def kappa(self) -> float:
        """c/m in 1/m. Zero means vacuum."""
        return self.drag_constant / self.mass

    @property
    def terminal_speed(self) -> float:
        """sqrt(m g / c) in m/s (R4); ``math.inf`` in vacuum."""
        return qr.terminal_speed(self.mass, self.drag_constant, self.gravity)


def drag_acceleration(vx: float, vy: float, kappa: float) -> tuple[float, float]:
    """Drag acceleration -kappa |v| v in m/s^2 (gravity is added separately)."""
    speed = math.hypot(vx, vy)
    return -kappa * speed * vx, -kappa * speed * vy


def integrate(
    setup: QuadraticSetup,
    *,
    method: SolverMethod,
    rtol: float,
    atol: float,
    t_max: float,
) -> NumericalSolution:
    """Integrate until the projectile returns to y = 0 or ``t_max`` is reached."""
    g, c, kappa = setup.gravity, setup.drag_constant, setup.kappa

    def rhs(_t: float, s: FloatArray) -> FloatArray:
        vx, vy = float(s[2]), float(s[3])
        # Looked up at call time, so a test can substitute a wrong force law (mutation test).
        ax, ay = drag_acceleration(vx, vy, kappa)
        # dW/dt = c |v|^3, computed here from the velocity, independently of the force.
        power = c * (vx * vx + vy * vy) ** 1.5
        return np.array([vx, vy, ax, ay - g, power])

    wind = setup.wind_speed

    def rhs_in_wind(_t: float, s: FloatArray) -> FloatArray:
        vx, vy = float(s[2]), float(s[3])
        # Drag acts on the velocity through the air, a = v - wind; W is the work done against
        # it over the ground, c |a| a . v, and is negative while the wind pushes the ball along.
        a = vx - wind
        ax, ay = drag_acceleration(a, vy, kappa)
        power = c * math.sqrt(a * a + vy * vy) * (a * vx + vy * vy)
        return np.array([vx, vy, ax, ay - g, power])

    y0 = np.array([0.0, setup.launch_height, setup.vx0, setup.vy0, 0.0])
    # Looked up at call time, so a test can spy on the shared landing logic.
    return landing.solve_to_landing(
        rhs if wind == 0 else rhs_in_wind, y0, method=method, rtol=rtol, atol=atol, t_max=t_max
    )
