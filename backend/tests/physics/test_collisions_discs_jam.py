"""The resting-contact rule for jammed discs (docs/plans/DISCS_RESTING_CONTACT_PLAN.md, R1-R4).

The references are independent of the rule's code: SciPy's ``nnls`` on the least-squares form of
the same problem, the pairwise cascade that the rule replaces (a different calculation: up to
20,000 collisions one at a time), the line engine of 4.1, and closed forms worked by hand.
"""

from __future__ import annotations

import math
import random
from typing import Any

import numpy as np
import pytest
from scipy.optimize import nnls

from simforge.physics.collisions import discs_model, engine, engine_discs, resting_contact
from simforge.physics.collisions.discs_schemas import PRESETS, DiscsRequest
from simforge.physics.collisions.resting_contact import Contact, bring_to_rest

EPS = 2.0**-52
Vec = tuple[float, float]


def ke(m: Any, v: Any) -> float:
    return math.fsum(0.5 * a * (x * x + y * y) for a, (x, y) in zip(m, v, strict=True))


# --- R4: closed forms -------------------------------------------------------------------------


def test_one_disc_in_a_corner_stops() -> None:
    walls = [Contact(0, None, (-1.0, 0.0)), Contact(0, None, (0.0, -1.0))]
    out = bring_to_rest([2.0], [(-3.0, -4.0)], walls, 1e-14)
    assert out.v == ((0.0, 0.0),)
    assert out.push == (6.0, 8.0)  # m v into each wall
    assert out.dke == -25.0  # all of 1/2 * 2 * 5^2


def test_only_the_velocity_into_the_wall_goes() -> None:
    out = bring_to_rest([2.0], [(-3.0, 4.0)], [Contact(0, None, (-1.0, 0.0))], 1e-14)
    assert out.v == ((0.0, 4.0),)
    assert out.dke == -9.0


def test_two_equal_discs_driven_into_a_wall_both_stop() -> None:
    contacts = [Contact(0, 1, (1.0, 0.0)), Contact(0, None, (-1.0, 0.0))]
    out = bring_to_rest([1.0, 1.0], [(0.0, 0.0), (-1.0, 0.0)], contacts, 1e-14)
    assert out.v == ((0.0, 0.0), (0.0, 0.0))
    assert out.push == (1.0, 1.0)  # the wall ends up taking disc 2's whole momentum
    assert out.dke == -0.5


def test_a_contact_that_opens_by_itself_gets_no_push() -> None:
    # Nothing pulls: disc 2 leaves disc 1, which stops at the wall.
    contacts = [Contact(0, 1, (1.0, 0.0)), Contact(0, None, (-1.0, 0.0))]
    out = bring_to_rest([1.0, 1.0], [(-1.0, 0.0), (5.0, 0.0)], contacts, 1e-14)
    assert out.v == ((0.0, 0.0), (5.0, 0.0))
    assert out.push == (0.0, 1.0)


def test_a_push_at_an_angle_worked_by_hand() -> None:
    # Disc 1 (at rest, against the left wall) is hit by an equal disc from the direction
    # n = (0.6, 0.8), moving at 1 m/s along -n. Pushes: a from the pair, b from the wall.
    # v1 = (-0.6a + b, -0.8a), v2 = (-0.6 + 0.6a, -0.8 + 0.8a). The wall keeps v1x = 0, so
    # b = 0.6a. The pair stays closed: (v2 - v1).n = -1 + 2a - 0.6b = -1 + 1.64a = 0.
    contacts = [Contact(0, 1, (0.6, 0.8)), Contact(0, None, (-1.0, 0.0))]
    out = bring_to_rest([1.0, 1.0], [(0.0, 0.0), (-0.6, -0.8)], contacts, 1e-14)
    a = 1.0 / 1.64
    want = [(0.0, -0.8 * a), (-0.6 + 0.6 * a, -0.8 + 0.8 * a)]
    for got, exact in zip(out.v, want, strict=True):
        assert got == pytest.approx(exact, abs=4 * EPS)  # a handful of roundings of numbers <= 1
    assert out.push == pytest.approx((a, 0.6 * a), abs=4 * EPS)


# --- R1: against SciPy, and the conditions that make the answer the least-energy one ----------


def packed(n: int) -> tuple[list[Vec], list[Contact]]:
    """Up to nine equal discs in a triangular pack in the bottom left corner, all touching."""
    r = 0.5
    centres = [
        (r + 2 * r * col + (r if row % 2 else 0.0), r + row * math.sqrt(3) * r)
        for row in range(3)
        for col in range(3)
    ][:n]
    contacts = []
    for i, a in enumerate(centres):
        for j in range(i + 1, n):
            b = centres[j]
            d = math.dist(a, b)
            if d < 2 * r + 1e-9:
                contacts.append(Contact(i, j, ((b[0] - a[0]) / d, (b[1] - a[1]) / d)))
    contacts += [Contact(i, None, (-1.0, 0.0)) for i, a in enumerate(centres) if a[0] < r + 1e-9]
    contacts += [Contact(i, None, (0.0, -1.0)) for i, a in enumerate(centres) if a[1] < r + 1e-9]
    return centres, contacts


def jacobian(n: int, contacts: list[Contact]) -> Any:
    j = np.zeros((len(contacts), 2 * n))
    for k, c in enumerate(contacts):
        j[k, 2 * c.i : 2 * c.i + 2] = [-c.normal[0], -c.normal[1]]
        if c.j is not None:
            j[k, 2 * c.j : 2 * c.j + 2] = c.normal
    return j


@pytest.mark.parametrize("decades", [0.0, 1.0, 4.0])
def test_the_velocities_are_those_of_scipys_nnls(decades: float) -> None:
    # min |M^(1/2) v + M^(-1/2) J^T x|^2 over x >= 0, in double precision, up to a mass ratio of
    # 10^(2 decades). Its velocity error is a few eps times the condition number of the columns in
    # use (at most about 10^decades here, as rows scale by m^(-1/2)) times the number of columns
    # (18), and dividing by sqrt(m) costs another 10^decades: 1e3 * eps * 10^(2 decades).
    rng = random.Random(7)
    for _ in range(40):
        n = rng.randint(2, 8)
        _, contacts = packed(n)
        m = [10 ** rng.uniform(-decades, decades) for _ in range(n)]
        v = [(rng.uniform(-1, 1), rng.uniform(-1, 1)) for _ in range(n)]
        out = bring_to_rest(m, v, contacts, 8 * EPS * len(contacts))
        root = np.repeat(np.sqrt(m), 2)
        a = jacobian(n, contacts).T / root[:, None]
        b = root * np.array(v).ravel()
        x, _ = nnls(a, -b)
        want = (b + a @ x) / root
        assert np.abs(np.array(out.v).ravel() - want).max() < 1e3 * EPS * 10 ** (2 * decades)


def test_the_least_energy_conditions_hold_at_the_largest_mass_ratio() -> None:
    # The masses the schema allows, 0.01 to 1e6 kg, at random: no contact approaches by more than
    # the floor, a pushing one stays closed, no push pulls, and energy falls by what is reported.
    rng = random.Random(11)
    for _ in range(40):
        n = rng.randint(2, 8)
        _, contacts = packed(n)
        m = [rng.choice([1e-2, 1.0, 1e6]) for _ in range(n)]
        v = [(rng.uniform(-1, 1), rng.uniform(-1, 1)) for _ in range(n)]
        floor = 8 * EPS * len(contacts) * math.sqrt(2)
        out = bring_to_rest(m, v, contacts, floor)
        opening = jacobian(n, contacts) @ np.array(out.v).ravel()
        for push, gap in zip(out.push, opening, strict=True):
            assert push >= 0
            assert gap >= -floor
            if push > 0:
                assert abs(gap) <= floor
        # KE_before - KE_after, each rounded: a few eps of the start's energy.
        assert ke(m, v) + out.dke == pytest.approx(ke(m, out.v), abs=64 * EPS * ke(m, v))


def test_a_redundant_contact_changes_nothing() -> None:
    # Three discs in a triangle on the floor, squeezed from both sides: more contacts than the
    # answer needs. Listing one of them twice makes the pushes ambiguous, not the velocities.
    _, contacts = packed(5)
    m = [1.0, 2.0, 1.0, 3.0, 1.0]
    v = [(0.3, -0.2), (-1.0, -0.5), (0.1, 0.4), (0.2, -1.0), (-0.7, -0.1)]
    once = bring_to_rest(m, v, contacts, 1e-13)
    twice = bring_to_rest(m, v, [*contacts, contacts[0], contacts[-1]], 1e-13)
    for a, b in zip(once.v, twice.v, strict=True):
        assert a == pytest.approx(b, abs=1e-12)  # the two may stop anywhere within the floor


# --- R2: against the cascade the rule replaces ------------------------------------------------


def pressed(angle: float, e: float, m2: float = 1.0) -> dict[str, Any]:
    """Disc 1 a hair from the left wall; disc 2 comes in at ``angle`` degrees to its normal."""
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    return {
        "masses": [1.0, m2],
        "radii": [1.0, 1.0],
        "positions": [(1.0 + 1e-3, 10.0), (1.0 + 1e-3 + 2.01 * c, 10.0 + 2.01 * s)],
        "velocities": [(0.0, 0.0), (-c, -s)],
        "box": (20.0, 20.0),
        "e": e,
        "e_wall": 0.0,
        "duration": 0.1,
        "max_events": 20_000,
    }


@pytest.mark.parametrize("angle", [0.0, 2.0, 5.0, 10.0, 25.0])
@pytest.mark.parametrize("e", [0.01, 0.1, 0.3])
@pytest.mark.parametrize("m2", [0.5, 1.0, 3.0])
def test_the_rule_gives_the_limit_of_the_pairwise_cascade(
    angle: float, e: float, m2: float
) -> None:
    # The cascade is a separate calculation: the 4.2 engine, one collision at a time.
    case = pressed(angle, e, m2)
    off = engine_discs.simulate(**case, jam_rule="none")
    on = engine_discs.simulate(**case, jam_rule="resting_contact")
    assert len(on.jams) == 1
    assert len(on.events) < len(off.events)
    # Each of the cascade's collisions rounds the velocities (speeds at most 1) by a few eps.
    bound = 16 * EPS * len(off.events)
    for a, b in zip(on.events[-1].v_after, off.events[-1].v_after, strict=True):
        assert a == pytest.approx(b, abs=bound)


# --- R3: on one line, the line engine's stuck group ------------------------------------------


def test_discs_on_a_line_rest_against_the_wall_as_the_line_engines_blocks_do() -> None:
    blocks = engine.simulate(
        [1.0, 1.0],
        [2.0, 2.0],
        [0.001, 2.1],
        [0.0, -1.0],
        left_wall=0.0,
        right_wall=20.0,
        e=0.0,
        e_wall=0.0,
        duration=10.0,
        max_events=1000,
    )
    discs = engine_discs.simulate(
        **{**pressed(0.0, 0.01), "duration": 10.0}, jam_rule="resting_contact"
    )
    assert list(blocks.events[-1].v_after) == [0.0, 0.0]
    assert discs.events[-1].v_after == ((0.0, 0.0), (0.0, 0.0))


# --- when the rule applies --------------------------------------------------------------------


@pytest.mark.parametrize("name", [n for n in PRESETS if n != "wall_jam"])
def test_a_run_without_a_jam_is_the_same_bit_for_bit(name: str) -> None:
    on = discs_model.run(DiscsRequest(**PRESETS[name]))
    off = discs_model.run(DiscsRequest(**{**PRESETS[name], "jam_rule": "none"}))
    assert on.jams == []
    assert on.events == off.events
    assert (on.samples_x, on.samples_vy) == (off.samples_x, off.samples_vy)


@pytest.mark.parametrize("e", [0.5, 0.99])
def test_a_newtons_cradle_is_not_a_jam(e: float) -> None:
    # Eight discs a hair apart in the middle of the box: a long run of collisions at almost one
    # instant that ends by itself and presses against nothing.
    res = engine_discs.simulate(
        [1.0] * 8,
        [0.5] * 8,
        [(5.0 + k * (1.0 + 1e-15), 10.0) for k in range(8)],
        [(1.0, 0.0)] + [(0.0, 0.0)] * 7,
        box=(40.0, 20.0),
        e=e,
        e_wall=0.0,
        duration=1.0,
        max_events=20_000,
        jam_rule="resting_contact",
    )
    assert res.jams == []


def row_at_the_wall(e: float, e_wall: float, n: int = 5) -> dict[str, Any]:
    """Discs in a row, a hair from the left wall and from each other, struck from the right."""
    x = [0.5 + 1e-15 + k * (1.0 + 2e-15) for k in range(n)] + [n + 1.0]
    return {
        "masses": [1.0] * (n + 1),
        "radii": [0.5] * (n + 1),
        "positions": [(a, 5.0) for a in x],
        "velocities": [(0.0, 0.0)] * n + [(-2.0, 0.0)],
        "box": (12.0, 10.0),
        "e": e,
        "e_wall": e_wall,
        "duration": 1.0,
        "max_events": 20_000,
    }


@pytest.mark.parametrize("n", [3, 5, 7])
def test_perfectly_elastic_discs_at_a_wall_never_jam(n: int) -> None:
    # Their collisions at one instant go on for long, but no energy may be lost.
    on = engine_discs.simulate(**row_at_the_wall(1.0, 1.0, n), jam_rule="resting_contact")
    off = engine_discs.simulate(**row_at_the_wall(1.0, 1.0, n), jam_rule="none")
    assert on.jams == []
    assert on.events == off.events
    # KE0 = 2 J; each collision rounds the speeds it touches by a few eps.
    end = ke([1.0] * (n + 1), on.events[-1].v_after)
    assert end == pytest.approx(2.0, abs=32 * EPS * len(on.events))


@pytest.mark.parametrize("e", [0.8, 0.9, 0.95, 0.99])
@pytest.mark.parametrize("e_wall", [0.5, 0.9, 1.0])
def test_bouncy_discs_at_a_wall_are_left_to_end_by_themselves(e: float, e_wall: float) -> None:
    off = engine_discs.simulate(**row_at_the_wall(e, e_wall), jam_rule="none")
    assert off.stopped_reason != "event_cap"  # the pairwise collisions do end
    assert off.simultaneous_events >= engine_discs.COLLAPSE_SAME_INSTANT  # and are many
    on = engine_discs.simulate(**row_at_the_wall(e, e_wall), jam_rule="resting_contact")
    assert on.jams == []
    assert on.events == off.events


def test_a_disc_near_a_jam_in_a_huge_box_is_not_part_of_it() -> None:
    # A heavy, fast disc far away must not widen what counts as touching: disc 3 is 1 mm wide and
    # stands 3 mm clear of the jam that happens after a flight of 1e5 s across a box of 1e6 m.
    drop = 2e-3 * math.sin(0.1)
    res = engine_discs.simulate(
        [0.01, 0.01, 0.01, 1e6],
        [1e-3, 1e-3, 1e-3, 1.0],
        [(2e-3, 0.5), (5e5, 0.5 - drop), (2e-3, 0.505), (5e5, 5e5)],
        [(0.0, 0.0), (-5.0, 0.0), (0.0, 0.0), (0.0, 1e4)],
        box=(1e6, 1e6),
        e=0.01,
        e_wall=0.0,
        duration=1e5 + 10,
        max_events=3000,
        jam_rule="resting_contact",
    )
    first = res.jams[0]
    assert {(c.kind, c.i, c.j) for c in first.contacts} == {("pair", 0, 1), ("left", 0, None)}
    assert res.events[first.event].v_after[2] == (0.0, 0.0)  # it is hit only later


def test_a_jams_allowance_follows_the_largest_speed_on_either_side() -> None:
    # A heavy disc moving at 1 m/s squeezes a light one out along the wall at about 10 m/s, whose
    # rounding is ten times that of anything that moved before.
    res = engine_discs.simulate(
        [1e-2, 1e6],
        [1.0, 1.0],
        [(5.0, 1.0 + 1e-15), (5.0 + 0.2, 1.0 + 1e-15 + 2.01)],
        [(0.0, 0.0), (0.0, -1.0)],
        box=(1000.0, 10.0),
        e=0.01,
        e_wall=0.0,
        duration=0.5,
        max_events=20_000,
        jam_rule="resting_contact",
    )
    assert res.jams
    for jam in res.jams:
        after = max(math.hypot(*v) for v in res.events[jam.event].v_after)
        assert after > 5.0
        assert jam.floor >= 8 * EPS * len(jam.contacts) * after


def corner() -> dict[str, Any]:
    s = math.sqrt(2.0)
    return {
        "masses": [1.0, 1.0],
        "radii": [1.0, 1.0],
        "positions": [(1.001, 1.001), (1.001 + s + 0.01, 1.001 + s + 0.01)],
        "velocities": [(0.0, 0.0), (-1.0, -1.0)],
        "box": (10.0, 10.0),
        "e": 0.01,
        "e_wall": 0.01,
        "duration": 10.0,
        "max_events": 20_000,
    }


def test_the_corner_jam_that_used_up_the_cap_now_comes_to_rest() -> None:
    off = engine_discs.simulate(**corner(), jam_rule="none")
    assert off.stopped_reason == "event_cap"
    on = engine_discs.simulate(**corner(), jam_rule="resting_contact")
    assert on.stopped_reason == "no_more_events"
    assert len(on.events) < 200
    assert off.collapse_flag
    assert not on.collapse_flag  # nothing is left unresolved to warn about
    assert on.events[-1].v_after == ((0.0, 0.0), (0.0, 0.0))


def test_a_run_stops_at_its_limit_of_jams(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(engine_discs, "JAM_CAP", 0)
    res = engine_discs.simulate(**corner(), jam_rule="resting_contact")
    assert res.stopped_reason == "jam_cap"
    assert res.t_end == res.events[-1].t < 10.0


# --- crowded boxes: the books and the conditions, on many jams --------------------------------


def crowded(rng: random.Random) -> DiscsRequest:
    n = rng.randint(3, 8)
    discs: list[dict[str, float]] = []
    while len(discs) < n:
        r = rng.uniform(0.2, 0.55)
        x, y = rng.uniform(r + 0.01, 3.9 - r), rng.uniform(r + 0.01, 3.9 - r)
        if all(math.dist((x, y), (d["x0"], d["y0"])) > r + d["radius"] + 1e-3 for d in discs):
            speed = {"vx0": rng.uniform(-3, 3), "vy0": rng.uniform(-3, 3)}
            discs.append({"mass": rng.uniform(0.5, 5), "radius": r, "x0": x, "y0": y, **speed})
        elif rng.random() < 0.002:
            discs = []
    return DiscsRequest(
        discs=discs,
        box_width=3.9,
        box_height=3.9,
        restitution=rng.choice([0.01, 0.1, 0.3]),
        wall_restitution=rng.choice([0.0, 0.05]),
        duration=20.0,
        max_events=4000,
        n_samples=2,
    )


def test_crowded_soft_discs_keep_every_check() -> None:
    rng = random.Random(5)
    jams = capped = 0
    for _ in range(40):
        out = discs_model.run(crowded(rng))
        jams += len(out.jams)
        capped += out.stopped_reason == "event_cap"
        assert [c.id for c in out.checks] == ["CD-C1", "CD-C2", "CD-C3", "CD-C4", "CD-C5"]
        assert all(c.passed for c in out.checks), [(c.id, c.value) for c in out.checks]
        assert out.ke_end <= out.ke0
    assert jams > 50  # the runs really are full of jams
    assert capped <= 2  # without the rule about one in five uses up the cap; a few still do


def test_the_checks_notice_a_jam_that_was_settled_wrongly(monkeypatch: pytest.MonkeyPatch) -> None:
    # A rule that forgets to push would leave the discs approaching: CD-C5 must fail.
    def no_push(m: Any, v: Any, contacts: Any, floor: float) -> resting_contact.Resting:
        return resting_contact.Resting((0.0,) * len(contacts), tuple(v), 0.0, 0)

    monkeypatch.setattr(engine_discs, "bring_to_rest", no_push)
    out = discs_model.run(DiscsRequest(**PRESETS["wall_jam"]))
    assert not next(c for c in out.checks if c.id == "CD-C5").passed
