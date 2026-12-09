"""IB module P3 core: hand-worked examples and exact identities (plan TRACK_A_A2, S0-S3, S6).

References are independent of the code: hand-worked examples from the plan ("Before deciding"
4, checked there by a separate Fraction scratch run), and identities that must hold for any
correct formula (momentum, Newton's restitution law, the loss formula, frame independence,
rotation). Identities run on ``fractions.Fraction``, so they hold exactly, with no tolerance.
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import itertools
from fractions import Fraction

import pytest

from simforge.foundations.physics.collisions import core
from tests.approx import rel_approx

F = Fraction

EXACT = "use / 2, not 0.5: a float constant turns the exact Fraction into a float"

MASSES = [F(1), F(3), F(1, 2), F(7, 3), F(1000)]
VELOCITIES = [F(-5), F(-1, 3), F(0), F(2), F(9, 4)]
ES = [F(0), F(1, 4), F(1, 2), F(1)]


def _grid() -> list[tuple[F, F, F, F, F]]:
    out = []
    for m1, m2 in itertools.product(MASSES, repeat=2):
        for u1, u2 in itertools.product(VELOCITIES, repeat=2):
            if u1 > u2:
                for e in ES:
                    out.append((m1, m2, u1, u2, e))
    return out


GRID = _grid()


# --- hand-worked examples ---------------------------------------------------------------


def test_momentum_and_energy_by_hand() -> None:
    assert core.momentum(2.0, -3.0) == -6.0
    assert core.kinetic_energy(2.0, -3.0) == 9.0  # ½·2·9, sign of v irrelevant
    assert core.total_momentum(1.0, 4.0, 3.0, 0.0) == 4.0
    assert core.total_kinetic_energy(1.0, 4.0, 3.0, 2.0) == 14.0  # 8 + 6
    assert core.centre_of_mass_velocity(1.0, 4.0, 3.0, 0.0) == 1.0


@pytest.mark.parametrize(
    ("m1", "m2", "u1", "u2", "e", "v1", "v2"),
    [
        (1, 1, 2, 0, 1, 0, 2),  # equal masses, elastic: velocities swap
        (1, 3, 4, 0, 1, -2, 2),  # light on heavy, elastic: the light one bounces back
        (2, 3, 5, 0, 0, 2, 2),  # perfectly inelastic: common velocity 10/5
    ],
    ids=["equal-elastic", "light-on-heavy", "stick"],
)
def test_collide_1d_by_hand(m1: int, m2: int, u1: int, u2: int, e: int, v1: int, v2: int) -> None:
    got = core.collide_1d(F(m1), F(m2), F(u1), F(u2), F(e))
    assert all(isinstance(x, F) for x in got), EXACT
    assert got == (F(v1), F(v2))


def test_signed_impulses_by_hand() -> None:
    # m = (1, 3), e = 1, (4, 0) → (−2, 2): body 1 is pushed left, body 2 right.
    assert core.impulse(1, 4, -2) == -6
    assert core.impulse(3, 0, 2) == 6
    assert core.average_force(F(-6), F(1, 10)) == -60


def test_explosion_by_hand() -> None:
    # m = (1, 3) from rest, v1 = −3: v2 = 1 and ½·1·9 + ½·3·1 = 6 J released.
    v2 = core.explosion_velocity(F(1), F(3), F(0), F(-3))
    assert v2 == 1
    assert core.energy_released(F(1), F(3), F(0), F(-3), v2) == 6


def test_2d_right_angle_by_hand() -> None:
    # Equal masses, u1 = (4, 0), u2 = 0, v1 = (2, 2) → v2 = (2, −2): 8 J before and after, 90°.
    v2 = core.other_velocity_2d(F(1), F(1), (F(4), F(0)), (F(0), F(0)), (F(2), F(2)))
    assert v2 == (F(2), F(-2))
    ke_before = core.kinetic_energy_2d(F(1), (F(4), F(0)))
    ke_after = core.kinetic_energy_2d(F(1), (F(2), F(2))) + core.kinetic_energy_2d(F(1), v2)
    assert isinstance(ke_after, F), EXACT
    assert ke_before == ke_after == 8
    assert 2 * 2 + 2 * (-2) == 0  # the two final velocities are perpendicular


# --- exact identities on a grid ---------------------------------------------------------


@pytest.mark.parametrize("case", GRID[::7])
def test_collision_identities_exact(case: tuple[F, F, F, F, F]) -> None:
    m1, m2, u1, u2, e = case
    v1, v2 = core.collide_1d(m1, m2, u1, u2, e)
    assert isinstance(v1, F), EXACT
    assert isinstance(v2, F), EXACT
    # Momentum is conserved in every collision.
    assert m1 * v1 + m2 * v2 == m1 * u1 + m2 * u2
    # Newton's restitution law: the separation speed is e times the approach speed.
    assert v2 - v1 == e * (u1 - u2)
    # The kinetic energy lost equals ½μ(1 − e²)(u1 − u2)², worked out here independently.
    lost = (m1 * u1**2 + m2 * u2**2 - m1 * v1**2 - m2 * v2**2) / 2
    mu = m1 * m2 / (m1 + m2)
    assert lost == mu * (1 - e**2) * (u1 - u2) ** 2 / 2
    assert core.kinetic_energy_lost(m1, m2, u1, u2, e) == lost
    assert lost >= 0
    # Impulses are equal and opposite (Newton's third law).
    assert core.impulse(m1, u1, v1) == -core.impulse(m2, u2, v2)


@pytest.mark.parametrize("case", GRID[::11])
@pytest.mark.parametrize("w", [F(-7, 2), F(3)])
def test_collision_frame_independence(case: tuple[F, F, F, F, F], w: F) -> None:
    """A Galilean boost: adding w to every velocity adds w to the outcome, and the loss is
    the same in every frame."""
    m1, m2, u1, u2, e = case
    v1, v2 = core.collide_1d(m1, m2, u1, u2, e)
    b1, b2 = core.collide_1d(m1, m2, u1 + w, u2 + w, e)
    assert (b1, b2) == (v1 + w, v2 + w)
    assert core.kinetic_energy_lost(m1, m2, u1 + w, u2 + w, e) == core.kinetic_energy_lost(
        m1, m2, u1, u2, e
    )


def test_textbook_form_agrees() -> None:
    """The plan's textbook form v1 = [(m1 − e·m2)u1 + (1 + e)m2u2]/(m1 + m2), written out."""
    for m1, m2, u1, u2, e in GRID[::5]:
        v1, v2 = core.collide_1d(m1, m2, u1, u2, e)
        assert v1 == ((m1 - e * m2) * u1 + (1 + e) * m2 * u2) / (m1 + m2)
        assert v2 == ((m2 - e * m1) * u2 + (1 + e) * m1 * u1) / (m1 + m2)


@pytest.mark.parametrize(("m1", "m2"), list(itertools.product(MASSES, repeat=2))[::3])
@pytest.mark.parametrize("u", [F(0), F(-2), F(5, 2)])
def test_explosion_identities_exact(m1: F, m2: F, u: F) -> None:
    for v1 in (u, u - 1, u - F(13, 4)):
        v2 = core.explosion_velocity(m1, m2, u, v1)
        assert m1 * v1 + m2 * v2 == (m1 + m2) * u
        released = core.energy_released(m1, m2, u, v1, v2)
        assert isinstance(released, F), EXACT
        # Equal to the kinetic-energy difference, exactly.
        assert released == (m1 * v1**2 + m2 * v2**2 - (m1 + m2) * u**2) / 2
        # And to ½μ(v1 − v2)², a second closed form (plan D8).
        assert released == m1 * m2 / (m1 + m2) * (v1 - v2) ** 2 / 2
        if v1 == u:
            assert released == 0
            assert v2 == u
    if u == 0:
        v2 = core.explosion_velocity(m1, m2, u, F(-1))
        assert m1 * F(-1) + m2 * v2 == 0  # from rest: zero total momentum, exactly


def test_2d_rotation_and_components_exact() -> None:
    m1, m2 = F(2), F(5, 3)
    u1, u2, v1 = (F(3), F(-1)), (F(-2, 3), F(4)), (F(1, 2), F(7, 5))
    v2 = core.other_velocity_2d(m1, m2, u1, u2, v1)
    for k in (0, 1):
        assert m1 * u1[k] + m2 * u2[k] == m1 * v1[k] + m2 * v2[k]

    def rot(a: tuple[F, F]) -> tuple[F, F]:
        return (-a[1], a[0])

    assert core.other_velocity_2d(m1, m2, rot(u1), rot(u2), rot(v1)) == rot(v2)


def test_2d_reduces_to_1d_explosion() -> None:
    m1, m2, u, v1 = F(1), F(3), F(2), F(-1)
    v2x = core.explosion_velocity(m1, m2, u, v1)
    assert core.other_velocity_2d(m1, m2, (u, F(0)), (u, F(0)), (v1, F(0))) == (v2x, F(0))


def test_floats_close_to_exact() -> None:
    # Float runs agree with the exact Fraction answer to a few ulps: a handful of roundings
    # of order-1 values, so 1e-14 relative is a generous allowance (about 45 ε).
    m1, m2, u1, u2, e = 0.3, 1.7, 2.9, -1.1, 0.6
    exact = core.collide_1d(F(m1), F(m2), F(u1), F(u2), F(e))
    got = core.collide_1d(m1, m2, u1, u2, e)
    assert got[0] == rel_approx(float(exact[0]), 1e-14)
    assert got[1] == rel_approx(float(exact[1]), 1e-14)


# --- guards -----------------------------------------------------------------------------


def test_guards() -> None:
    with pytest.raises(ValueError, match="masses must be positive"):
        core.collide_1d(0.0, 1.0, 1.0, 0.0, 1.0)
    with pytest.raises(ValueError, match="restitution e"):
        core.collide_1d(1.0, 1.0, 1.0, 0.0, 1.5)
    with pytest.raises(ValueError, match="u1 must be greater than u2"):
        core.collide_1d(1.0, 1.0, 0.0, 0.0, 1.0)
    with pytest.raises(ValueError, match="contact time"):
        core.average_force(1.0, 0.0)
    with pytest.raises(ValueError, match="v1 must not exceed u"):
        core.explosion_velocity(1.0, 1.0, 0.0, 0.5)
    with pytest.raises(ValueError, match="masses must be positive"):
        core.other_velocity_2d(1.0, -1.0, (0.0, 0.0), (0.0, 0.0), (0.0, 0.0))
