"""The resting-contact rule for a jam: one perfectly inelastic push on every touching contact.

Discs squeezed against a wall hit each other again and again at one instant, each round only
shrinking their speeds. This replaces the endless rounds by their limit: of all velocities that
pushes along the contacts (and no pulls) can reach, take the ones with the least kinetic energy
(Moreau's perfectly inelastic impact). Nothing approaches afterwards.

With one row of J per contact, (J v)_k is the speed at which contact k separates, and the push
λ_k ≥ 0 changes the velocities by M⁻¹Jᵀλ. The least energy is reached when (plan J1)

    (J v')_k ≥ 0,   λ_k ≥ 0   and   λ_k (J v')_k = 0   for every contact.

Lawson and Hanson's active-set method finds it. The set of pushing contacts is small (at most
two per disc), so each linear system is solved in **exact rational arithmetic**: no rounding,
whatever the mass ratio, and every machine gets the same bits. One tolerance is left: a contact
starts to push only if it approaches faster than ``floor``, because the directions of contacts
are themselves rounded, and a redundant one would otherwise be given a huge meaningless push.

Pure: no I/O.
"""

# ruff: noqa: RUF002, RUF003 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from fractions import Fraction

Vec = tuple[float, float]
ZERO = Fraction(0)


@dataclass(frozen=True)
class Contact:
    """Disc i against disc j, or against a wall (j is None). ``normal`` points from i to j or
    from the disc into the wall, so the push on i is −λ·normal and on j +λ·normal."""

    i: int
    j: int | None
    normal: Vec


@dataclass(frozen=True)
class Resting:
    push: tuple[float, ...]  # λ_k ≥ 0, N s, one per contact
    v: tuple[Vec, ...]  # velocities after, every disc
    dke: float  # change in kinetic energy, −½ Σ |Jᵀλ|²/m (≤ 0)
    solves: int  # linear systems solved


def _solve(a: list[list[Fraction]], b: list[Fraction]) -> list[Fraction]:
    """a x = b for a symmetric positive definite a, exactly (Gaussian elimination)."""
    n = len(b)
    rows = [[*row, rhs] for row, rhs in zip(a, b, strict=True)]
    for k in range(n):
        for i in range(k + 1, n):
            if rows[i][k]:
                f = rows[i][k] / rows[k][k]
                for c in range(k + 1, n + 1):
                    rows[i][c] -= f * rows[k][c]
    x = [ZERO] * n
    for k in range(n - 1, -1, -1):
        x[k] = (rows[k][n] - sum((rows[k][c] * x[c] for c in range(k + 1, n)), ZERO)) / rows[k][k]
    return x


def bring_to_rest(
    masses: Sequence[float], velocities: Sequence[Vec], contacts: Sequence[Contact], floor: float
) -> Resting:
    """The least-energy velocities reachable by pushing along ``contacts`` (plan J1)."""
    m = [Fraction(a) for a in masses]
    v0 = [(Fraction(x), Fraction(y)) for x, y in velocities]
    normals = [(Fraction(c.normal[0]), Fraction(c.normal[1])) for c in contacts]
    limit = -Fraction(floor)
    n = len(contacts)

    def separating(v: Sequence[tuple[Fraction, Fraction]], k: int) -> Fraction:
        """(J v)_k: how fast contact k opens."""
        c, (nx, ny) = contacts[k], normals[k]
        vx, vy = v[c.i]
        out = -(vx * nx + vy * ny)
        return out if c.j is None else out + v[c.j][0] * nx + v[c.j][1] * ny

    def coupling(k: int, q: int) -> Fraction:
        """(J M⁻¹ Jᵀ)_kq: how fast contact k opens for a unit push at contact q."""
        a, b = contacts[k], contacts[q]
        dot = normals[k][0] * normals[q][0] + normals[k][1] * normals[q][1]
        out = ZERO
        for da, sa in ((a.i, -1), (a.j, 1)):
            for db, sb in ((b.i, -1), (b.j, 1)):
                if da is not None and da == db:
                    out += sa * sb * dot / m[da]
        return out

    def after(push: Sequence[Fraction]) -> list[tuple[Fraction, Fraction]]:
        """M⁻¹Jᵀλ, the change in the velocities."""
        dv = [(ZERO, ZERO)] * len(m)
        for c, (nx, ny), lam in zip(contacts, normals, push, strict=True):
            if lam:
                dv[c.i] = (dv[c.i][0] - lam * nx / m[c.i], dv[c.i][1] - lam * ny / m[c.i])
                if c.j is not None:
                    dv[c.j] = (dv[c.j][0] + lam * nx / m[c.j], dv[c.j][1] + lam * ny / m[c.j])
        return dv

    start = [separating(v0, k) for k in range(n)]
    w = [[coupling(k, q) for q in range(n)] for k in range(n)]
    push = [ZERO] * n
    pushing: list[int] = []
    solves = 0
    while True:
        gap = [start[k] + sum((w[k][q] * push[q] for q in pushing), ZERO) for k in range(n)]
        entering = min((k for k in range(n) if k not in pushing), key=lambda k: gap[k], default=-1)
        if entering < 0 or gap[entering] >= limit:
            break
        pushing.append(entering)
        while True:
            solves += 1
            trial = _solve(
                [[w[k][q] for q in pushing] for k in pushing], [-start[k] for k in pushing]
            )
            if all(x > 0 for x in trial):
                for k, x in zip(pushing, trial, strict=True):
                    push[k] = x
                break
            # Go towards the trial until the first push would turn into a pull; drop that contact.
            step = min(
                push[k] / (push[k] - x) for k, x in zip(pushing, trial, strict=True) if x <= 0
            )
            for k, x in zip(pushing, trial, strict=True):
                push[k] += step * (x - push[k])
            pushing = [k for k in pushing if push[k] > 0]

    dv = after(push)
    energy = sum((mi * (x * x + y * y) for mi, (x, y) in zip(m, dv, strict=True)), ZERO)
    v = tuple((float(a + x), float(b + y)) for (a, b), (x, y) in zip(v0, dv, strict=True))
    return Resting(tuple(float(x) for x in push), v, -float(energy) / 2.0, solves)
