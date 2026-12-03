# 4.1 interface (the seam the tests and the build share)

Package `simforge.physics.collisions`.

## `schemas.py`
- `Block(StrictModel)`: `mass: float` [1e-2, 1e6] kg; `width: float` [1e-3, 1e3] m;
  `x0: float` |x0| ≤ 1e6 m (left edge); `v0: float` |v0| ≤ 1e4 m/s. All finite (`allow_inf_nan=False`).
- `LineRequest(StrictModel)`: `blocks: list[Block]` (1-4, left to right);
  `left_wall: float | None = None`, `right_wall: float | None = None` (|·| ≤ 1e6);
  `restitution: float = 1.0` [0, 1]; `wall_restitution: float = 1.0` [0, 1];
  `duration: float = 10.0` (0, 1e6]; `max_events: int = 1000` [1, 50_000];
  `n_samples: int = 401` [2, 2001]; `save_experiment: bool = True`.
  The validator refuses (ValueError naming the problem): a gap ≤ 0 between neighbours
  (x0[i+1] − (x0[i] + width[i]) ≤ 0); a left wall with left_wall ≥ x0[0]; a right wall with
  right_wall ≤ x0[-1] + width[-1]; left_wall ≥ right_wall.
- `PRESETS`: a dict of id → `LineRequest` keyword dict. The ids are `equal_masses`,
  `newtons_cradle`, `pi_billiard_1`, `pi_billiard_100`, `pi_billiard_10000`,
  `pi_billiard_1000000`, `inelastic_pair` and `three_body_collapse`.

## `engine.py` (pure, floats)
- `simulate(masses, widths, x0, v0, *, left_wall, right_wall, e, e_wall, duration, max_events)
  -> EngineResult`. The sequences have length N; the walls are `float | None`.
- `Event` (frozen dataclass) has these fields:
  - `t: float`;
  - `kind: Literal["pair", "left_wall", "right_wall"]`;
  - `i: int`: the left block of a pair, or the block at the wall;
  - `impulse: float`: signed, the impulse on block i (pair: negative when i is pushed left; left
    wall: positive; right wall: negative);
  - `dke: float`: the change in kinetic energy, ≤ 0;
  - `v_after: tuple[float, ...]`: all velocities after the event;
  - `momentum: float`: the total momentum after the event;
  - `simultaneous: bool`: within τ of the previous event.
- `EngineResult` (frozen dataclass) has these fields:
  - `events: list[Event]`: all of them;
  - `stopped_reason: Literal["duration", "event_cap", "no_more_events"]`;
  - `t_end: float`: equal to `duration`, except after `event_cap` (then the last event's time).
    After `no_more_events` the motion continues uniformly to `duration`;
  - `anchors: list[tuple[float, float, float]]`: the final (x_k, t_k, v) of each block;
  - `simultaneous_events: int`;
  - `collapse_flag: bool`;
  - `max_overlap: float`: the most negative gap seen, ≥ 0 if none (it is the overlap depth);
  - `positions(t: float) -> list[float]`: the exact left edges at any t in [0, t_end], read
    from the event history; `velocities(t)` gives the velocities just after any event at t.
- `contact_snap` is on by default. A module constant `SNAP = True` exists so that a mutant test can
  turn it off with monkeypatch.

## `model.py`
- `MODEL_INFO.id == "physics.collisions.line"`, version "1.0.0"; `UNITS`; `ASSUMPTIONS`.
- `WORK_LIMIT = 200_000`; `work_cost(request) = request.max_events * len(request.blocks)`;
  `run(request)` raises `simforge.core.errors.ModelDomainError` (wrapping `WorkBudgetExceededError`)
  **before** any work when the cost is above `WORK_LIMIT`; the API answers 422. Monkeypatch `model.WORK_LIMIT` to test this.
- `EVENT_ROWS = 2000`, `FRAME_EVENTS = 2000`.
- `run(request) -> LineComputation` (a dataclass) with these fields:
  - `events`: the first `EVENT_ROWS` events, as `Event`s;
  - `events_total`, `wall_events`, `simultaneous_events` and `stopped_reason`;
  - `t_end` and `collapse_flag`;
  - `samples_t: list[float]`: the even grid on [0, t_end] with `n_samples` points, joined with
    every event time when `events_total ≤ FRAME_EVENTS`, sorted with duplicates removed;
  - `samples_x: list[list[float]]` (one list per block); `samples_v` (velocities, taken just
    after any event at that time);
  - `frames_skip_collisions: bool`;
  - `p0`, `p_end`, `ke0`, `ke_end`, `wall_impulse_total` and `dke_total`;
  - `checks: list[ValidationCheck]`: the ids are `CL-C1`, `CL-C2`, `CL-C3` and `CL-C4`;
  - `summary: dict[str, Any]`: plan D8's fields `events_total`, `wall_events`,
    `simultaneous_events`, `stopped_reason`, `t_end`, `v_end` (a list), `p_end`, `ke_end`,
    `wall_impulse_total`, `dke_total` and `collapse_flag`;
  - `notes: list[str]` and `elapsed_ms: float`.

## API
- `POST /api/v1/physics/collisions/line/simulate`
- `GET /api/v1/physics/collisions/line/info` (with the presets)
