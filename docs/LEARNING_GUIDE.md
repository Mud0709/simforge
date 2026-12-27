# SimForge learning guide

**Who this is for:** an IBDP1 student who is building SimForge and wants to *understand* the
code well enough to explain it and change it, not just run it.

**What it covers:** Parts 1-10 cover the foundation and the integrator study. Part 11
covers the angle sweep (added in `cf3a870`). Part 12 points to the **Economy Lab guide**,
[ECONOMY_LEARNING_GUIDE.md](ECONOMY_LEARNING_GUIDE.md), which covers the Solow growth model.
This guide stays the home of the Physics Lab and of the engineering shared by every lab:
Parts 13-17 cover the working tools, the review lessons, replay, the experiment log, and
comparison and export. Part 18 covers quadratic drag, the first Physics Lab model with no
exact 2-D answer, and how it is checked anyway. Part 19 covers the angle sweep for quadratic
drag: finding a best angle when every point is a full simulation. Part 20 covers the
oscillators (simple, damped and driven), whose exact solution checks the numerical one. Part 21 covers the
methods workbench: symplectic steppers, the shadow energy and event location. Part 22 covers the
simulated resonance curve: the lock-in, the settle time, the power balance and the shared sweep
driver. Part 23 covers the animation: why it shows computed samples rather than motion,
sample-and-hold, the anchored clock, aliasing and the stroboscope, equal aspect and reduced
motion. Part 24 covers collisions on a line: an event-driven engine, restitution and impulse,
the momentum and energy bookkeeping, Galperin's π and inelastic collapse. Part 25 covers
discs in a box: the contact quadratic and its stable root, the 90° rule and chaos. Part 26 covers
two-body orbits: the reduction to one body, ellipses, Kepler's equation and Newton's method with a
bracket, and losing digits on long ellipses. Part 27 covers long-run integrators on an orbit: Euler, RK4 and the two symplectic methods against the exact orbit, and what a fixed step cannot do. Part 30 covers
a steady wind on a thrown ball and three equal stars on one figure-eight path. Every line number points at the code as it is
on the branch that contains this version of the guide, and a script checks every quoted
code excerpt against the real files. Every number in the worked examples was computed by
running the code or a short script; none is from memory.

---

## How to use this guide

### Difficulty labels
Each section is tagged with the level of maths it needs. The tags reflect my understanding
of the current IB syllabus, so check them against your own course.

| Tag | Meaning |
|---|---|
| **[IB core]** | Ideas from IB Physics and Maths SL that you have met or will meet soon |
| **[IB HL]** | In IB Maths AA HL or AI HL (e.g. Euler's method, Maclaurin series), not SL |
| **[Beyond IB]** | University numerical analysis. I build the intuition first, then the formal idea |

### Suggested reading order
Don't read straight through in one sitting. Each stage depends on the one before.

1. **Foundations (one or two sessions):** Part 1 (prerequisites) and Part 2 (the
   physical model). Do the "Check yourself" questions as you go.
2. **The exact answer:** Part 3. Skip 3.6 (Taylor series) and 3.8 (landing time) on a
   first pass.
3. **Approximating the answer:** Part 4, with pen and paper. Redo the Euler and RK4
   examples by hand. This is the most important part of the guide.
4. **The real code:** Part 5, with the files open beside you.
5. **Judging the approximation:** Part 6 (convergence, stability, the invariant).
6. **Evidence and plumbing:** Part 7 (tests), then Part 8 (API and frontend).
7. **Consolidate:** Part 9 (what is proven and what is not), then the exercises in Part 10.
8. **The angle sweep:** Part 11. It needs only Part 3 and section 1.7, so you can read it
   any time after stage 2.
9. **The Economy Lab:** Part 12, then the Economy Lab guide. It is independent of Parts 2-6
   and 11, but uses 1.7 (floating point) and Part 7 (tests as evidence).
10. **The shared studio:** Parts 15-17 (replay, the experiment log, comparison and export), in
   order. Part 17 builds on 15.1 (the output digest) and 1.7 (floating point).
11. **Quadratic drag:** Part 18. It needs Parts 2-3 (the linear model), 6.7 (an invariant as a
   check) and 15.1 (input hashes, for 18.12). The derivations in 18.4-18.5 use IB HL
   integration; 18.8 and 18.10 are Beyond IB and can be skimmed on a first pass.
12. **The quadratic angle sweep:** Part 19. It needs Part 11 (grids, Brent, flat peaks) and
   Part 18; 19.9 also uses 15.4 (declared tolerances). The derivation outline in 19.3 is
   Beyond IB, but its last step (setting the slope to zero) is IB HL.
13. **Oscillators:** Part 20. It needs Part 3 (an exact answer to compare with), 1.7 (floating
   point, for the three traps in 20.5) and 6.7 (an invariant as a check). 20.1 is IB level;
   20.5-20.8 are Beyond IB and can be skimmed on a first pass.
14. **The methods workbench:** Part 21. It needs Parts 4-5 (orders, the `Stepper`) and 20 (the
    oscillator). 21.1 is IB-friendly; 21.2-21.8 are Beyond IB. The exercises include writing
    position Verlet yourself.
15. **The resonance sweep:** Part 22. It needs Part 20 (resonance, `A(ω)`, `δ`), Part 19 (grids, Brent,
    the estimate `u`) and 1.7 (floating point). 22.1, 22.2 and 22.5 are IB-friendly; 22.3 and
    22.6-22.9 are Beyond IB.
16. **The animation:** Part 23. It needs Part 2 (the projectile), Part 20 (the period of an
    oscillator) and 1.7 (floating point). Nothing in it is Beyond IB; 23.5 (aliasing) is the
    idea to take your time over.
17. **Collisions:** Part 24. It needs Part 1, 1.7 (floating point), Part 20 (energy) and Part 23
    (samples). 24.1-24.6 are IB Physics A.2; 24.7 is Beyond IB.
18. **Discs in a box:** Part 25. It needs Part 24 and the dot product. 25.1-25.5 are IB Physics
    A.2 (2-D collisions are HL); 25.6 (chaos) is Beyond IB, as an idea.
19. **Two-body orbits:** Part 26. It needs Part 1, 1.7, Part 20 and Part 23. 26.1-26.3 are IB
    Physics D.1 and A.2; 26.4 is Newton's method as an idea; 26.5 is Beyond IB.
20. **Long-run integrators on an orbit:** Part 27. It needs Part 21 and Part 26. 27.1-27.2 are
    IB-level ideas; 27.3-27.6 are Beyond IB, as ideas.
21. **Wind and three stars:** Part 30. 30.1-30.3 need Parts 3 and 18; 30.4-30.7 need Part 26 and are
    Beyond IB, as ideas.
- **IB Foundations (any time):** Part F1, momentum and collisions, needs only Part 1. It is a
  gentler way into Parts 24 and 25. Part F2, gravitational fields and circular orbits, needs
  Part 1 and circular motion; it is a gentler way into Part 26. Part F3, simple harmonic
  motion, needs Part 1; it is a gentler way into the oscillator parts. Part F4, kinematics and
  motion graphs, needs nothing; it is the gentlest start of all, before Part 1. Part F6,
  uncertainties and graphs with error bars, needs nothing either, and serves every practical.
  Parts F7 to F14 are short and need only school physics; read them in any order.

If something feels hard, that's a signal to go back one stage, not to push forward.

### Contents
- [Part 0 — What SimForge currently does](#part-0--what-simforge-currently-does)
- [Part 1 — Prerequisite ideas](#part-1--prerequisite-ideas)
- [Part 2 — The physical model](#part-2--the-physical-model)
- [Part 3 — The exact (analytical) solution](#part-3--the-exact-analytical-solution)
- [Part 4 — Numerical integration from first principles](#part-4--numerical-integration-from-first-principles)
- [Part 5 — Line-by-line walkthroughs of the engine](#part-5--line-by-line-walkthroughs-of-the-engine)
- [Part 6 — Convergence, error, stability and the invariant](#part-6--convergence-error-stability-and-the-invariant)
- [Part 7 — Tests as scientific evidence](#part-7--tests-as-scientific-evidence)
- [Part 8 — Tracing one request through the whole application](#part-8--tracing-one-request-through-the-whole-application)
- [Part 9 — What we have demonstrated and what is still uncertain](#part-9--what-we-have-demonstrated-and-what-is-still-uncertain)
- [Part 10 — Exercises and learning plan](#part-10--exercises-and-learning-plan)
- [Part 11 — The angle sweep: which launch angle throws furthest?](#part-11--the-angle-sweep-which-launch-angle-throws-furthest)
- [Part 12 — The Economy Lab: the Solow growth model](#part-12--the-economy-lab-the-solow-growth-model)
- [Part 13 — Working tools: Claude Code skills and the session hook](#part-13--working-tools-claude-code-skills-and-the-session-hook)
- [Part 14 — What reviewing the merged work taught us](#part-14--what-reviewing-the-merged-work-taught-us)
- [Part 15 — Replay: asking the same question twice](#part-15--replay-asking-the-same-question-twice)
- [Part 16 — The experiment log: find, reopen, replay, label](#part-16--the-experiment-log-find-reopen-replay-label)
- [Part 17 — Comparison and export: a reference run, CSV and JSON](#part-17--comparison-and-export-a-reference-run-csv-and-json)
- [Part 18 — Quadratic drag: checking a model with no exact answer](#part-18--quadratic-drag-checking-a-model-with-no-exact-answer)
- [Part 19 — Angle sweeps for both drag laws: finding a maximum you cannot write down](#part-19--angle-sweeps-for-both-drag-laws-finding-a-maximum-you-cannot-write-down)
- [Part 20 — Oscillators: springs, damping and resonance](#part-20--oscillators-springs-damping-and-resonance)
- [Part 21 — The methods workbench: symplectic steppers, shadow energy and event location](#part-21--the-methods-workbench-symplectic-steppers-shadow-energy-and-event-location)
- [Part 22 — Measuring a resonance curve: lock-in, settle time, power balance and the sweep driver](#part-22--measuring-a-resonance-curve-lock-in-settle-time-power-balance-and-the-sweep-driver)
- [Part 23 — Animation: showing samples, not motion](#part-23--animation-showing-samples-not-motion)
- [Part 24 — Collisions on a line: events, not time steps](#part-24--collisions-on-a-line-events-not-time-steps)
- [Part 25 — Discs in a box: collisions in two dimensions](#part-25--discs-in-a-box-collisions-in-two-dimensions)
- [Part 26 — Two-body orbits: Kepler's equation instead of time steps](#part-26--two-body-orbits-keplers-equation-instead-of-time-steps)
- [Part 27 — Long-run integrators on an orbit: what a fixed step cannot do](#part-27--long-run-integrators-on-an-orbit-what-a-fixed-step-cannot-do)
- [Part 28 — A gas of hard discs: pressure, temperature and the spread of speeds](#part-28--a-gas-of-hard-discs-pressure-temperature-and-the-spread-of-speeds)
- [Part 29 — Four moving pictures: a pendulum, a circle, π, and two kinds of air](#part-29--four-moving-pictures-a-pendulum-a-circle-π-and-two-kinds-of-air)
- [Part 30 — A wind on the ball, and three stars on one path](#part-30--a-wind-on-the-ball-and-three-stars-on-one-path)
- [Part F1 — IB Foundations: momentum, impulse and collisions](#part-f1--ib-foundations-momentum-impulse-and-collisions)
- [Part F2 — IB Foundations: gravitational fields and circular orbits](#part-f2--ib-foundations-gravitational-fields-and-circular-orbits)
- [Part F3 — IB Foundations: simple harmonic motion](#part-f3--ib-foundations-simple-harmonic-motion)
- [Part F4 — IB Foundations: kinematics and motion graphs](#part-f4--ib-foundations-kinematics-and-motion-graphs)
- [Part F6 — IB Foundations: uncertainties and graphs with error bars](#part-f6--ib-foundations-uncertainties-and-graphs-with-error-bars)
- [Part F7 — IB Foundations: forces on a slope](#part-f7--ib-foundations-forces-on-a-slope)
- [Part F8 — IB Foundations: work, energy and power](#part-f8--ib-foundations-work-energy-and-power)
- [Part F9 — IB Foundations: standing waves](#part-f9--ib-foundations-standing-waves)
- [Part F10 — IB Foundations: the Doppler effect](#part-f10--ib-foundations-the-doppler-effect)
- [Part F11 — IB Foundations: heating and changes of phase](#part-f11--ib-foundations-heating-and-changes-of-phase)
- [Part F12 — IB Foundations: the gas laws](#part-f12--ib-foundations-the-gas-laws)
- [Part F13 — IB Foundations: resistors in circuits](#part-f13--ib-foundations-resistors-in-circuits)
- [Part F14 — IB Foundations: three new pictures on the first pages](#part-f14--ib-foundations-three-new-pictures-on-the-first-pages)
- [Part F15 — IB Foundations: travelling waves](#part-f15--ib-foundations-travelling-waves)
- [Part F16 — IB Foundations: two-source interference](#part-f16--ib-foundations-two-source-interference)
- [Part F17 — IB Foundations: springs](#part-f17--ib-foundations-springs)
- [Part F18 — IB Foundations: falling through a fluid](#part-f18--ib-foundations-falling-through-a-fluid)
- [Part F19 — IB Foundations: resistance of wires and sensors](#part-f19--ib-foundations-resistance-of-wires-and-sensors)
- [Part F20 — IB Foundations: background count and decay chains](#part-f20--ib-foundations-background-count-and-decay-chains)
- [Part F21 — IB Foundations: the electric field of two charges](#part-f21--ib-foundations-the-electric-field-of-two-charges)
- [Part F22 — IB Foundations: a charge between two plates](#part-f22--ib-foundations-a-charge-between-two-plates)
- [Part F23 — IB Foundations: refraction](#part-f23--ib-foundations-refraction)
- [Part F24 — IB Foundations: the greenhouse effect](#part-f24--ib-foundations-the-greenhouse-effect)
- [Part F25 — IB Foundations: energy levels](#part-f25--ib-foundations-energy-levels)
- [Part F26 — IB Foundations: the gold foil experiment](#part-f26--ib-foundations-the-gold-foil-experiment)
- [Part F27 — IB Foundations: fission](#part-f27--ib-foundations-fission)
- [Part F28 — IB Foundations: fusion and stars](#part-f28--ib-foundations-fusion-and-stars)
- [Part F29 — IB Foundations: rotation](#part-f29--ib-foundations-rotation)
- [Part F30 — IB Foundations: relativity](#part-f30--ib-foundations-relativity)
- [Part F31 — IB Foundations: thermodynamics](#part-f31--ib-foundations-thermodynamics)
- [Part F32 — IB Foundations: induction](#part-f32--ib-foundations-induction)
- [Part F33 — IB Foundations: quantum physics](#part-f33--ib-foundations-quantum-physics)
- [Part F34 — Targets, links and simulated readings](#part-f34--targets-links-and-simulated-readings)
- [Appendix — Symbol table](#appendix--symbol-table)

### ⚠️ Four name clashes to know before reading code
The code reuses some letters with different meanings in different files. This trips up
everyone.

| Letter | Meaning A | Meaning B |
|---|---|---|
| `h` | **time step** (s), in `numerics/fixed_step.py` and `integrator_study.py` | **launch height** (m), in `analytical.py:150` and in the tests' `setup(h=...)` |
| `y` | **height** (m), the vertical coordinate | **the whole state vector**, in `fixed_step.py`, the standard letter for "the unknown" in ODE textbooks |
| `k` | **drag rate** `b/m` (1/s) | **RK4 stage slopes** `k1…k4`, in `rk4_step` |
| drag numbers | `b` (kg/s, linear drag `F = −bv`, field `drag_coefficient`) and `k = b/m` (1/s) | `c` (kg/m, quadratic drag `F = −c\|v\|v`, field `drag_constant`) and `κ = c/m` (1/m); and `C_d`, the dimensionless "drag coefficient" in `c = ½ρC_dA` (Part 18.1) |

In this guide's prose, `h` always means the time step and `h₀` the launch height. In code
excerpts, I flag the meaning wherever it matters.

---

## Part 0 — What SimForge currently does

SimForge simulates a ball thrown through air that resists its motion. It does this in two
completely different ways and compares them:

1. **Exactly**, using a formula derived by hand (`analytical.py`).
2. **Approximately**, by chopping time into small steps and updating the ball's state one
   step at a time (`fixed_step.py`, `integrator_study.py`).

Because we know the exact answer, we can measure *precisely* how wrong each approximation
is, and how that error shrinks when the steps get smaller. That is the **integrator study**
on the page `/physics/projectile/integrators`. Its headline results, for the default
settings (`v₀ = 20 m/s`, `45°`, `m = 1 kg`, `b = 1 kg/s`):

| Method | Theory says error shrinks like | Measured |
|---|---|---|
| Forward Euler | `h¹` | `h^1.009` |
| Classical RK4 | `h⁴` | `h^4.027` |
| Velocity Verlet with implicit drag | `h²` | `h^2.000` |

By the end of this guide you should be able to explain every word in that table, and why
the measured numbers aren't exactly 1, 4 and 2.

(SimForge also has an older page, `/physics/projectile`, that compares the exact solution
with SciPy's adaptive solvers. Parts 1-10 focus on the integrator study, because that is
the code written from scratch. That page also has a **"Range against launch angle"** panel,
which finds the angle that throws furthest; Part 11 explains it.)

A third projectile page, `/physics/projectile/quadratic-drag`, uses air resistance that grows
with the **square** of the speed, which is closer to what a real ball feels. That case has no
exact 2-D formula, so the comparison trick above is not available; Part 18 explains how its
numbers are checked instead (an exact throw straight up, limits, an energy balance, a
conserved quantity and proved bounds). That page has its own "Range against launch angle"
panel too, where every point of the curve is a full simulation; Part 19 explains how its best
angle is found and how accurately it is known.

A fourth page, `/physics/oscillator`, simulates a mass on a spring with optional damping and a
sinusoidal drive. Unlike the projectile models it has an exact answer in every case, so each
run is checked against it; Part 20 explains the physics (damping, resonance, Q) and how the
exact answer is kept accurate in floating point.

---

## Part 1 — Prerequisite ideas

Each idea follows the same pattern: intuition, then meaning, then a worked example, then
notation, then where it appears in SimForge, then a question for you.

### 1.1 Position, velocity and acceleration **[IB core]**

**Intuition.** *Position* is where something is. *Velocity* is how fast the position is
changing, and in which direction. *Acceleration* is how fast the velocity is changing.

**Worked example.** A cart's position is `x(t) = 5t²` metres.

| t (s) | x (m) |
|---|---|
| 2.0 | 20.00 |
| 2.1 | 22.05 |

Average velocity between 2.0 s and 2.1 s:
`(22.05 − 20.00) / 0.1 = 20.5 m/s`.

**Notation.** `x` is position (m), `v` is velocity (m/s), `a` is acceleration (m/s²).
`t` is time (s).

**In SimForge.** The ball's state at any instant is four numbers: `x`, `y` (horizontal
and vertical position) and `vx`, `vy` (horizontal and vertical velocity).

**Check yourself.** Using the same cart, compute the average velocity between `t = 3.0 s`
and `t = 3.1 s`, then between `t = 3.0 s` and `t = 3.01 s`. What number are they
approaching?

### 1.2 Vectors, components and unit vectors **[IB core]**

**Intuition.** Velocity has a size *and* a direction. A *vector* stores both. It is easier
to handle as two independent pieces, one horizontal and one vertical, called
*components*.

**Worked example.** A ball is launched at `v₀ = 20 m/s`, `θ = 45°` above the horizontal:

```
vx0 = v₀ cos θ = 20 × cos 45° = 20 × 0.70711 = 14.142 m/s
vy0 = v₀ sin θ = 20 × sin 45° = 14.142 m/s
```

(At 45°, sine and cosine are equal, so the two components are equal.)

**Notation.** Bold or arrowed letters (`v`, `r`) are vectors. `r = (x, y)` is the position
vector, and `v = (vx, vy)` is the velocity vector. A **unit vector** has length 1 and only
points in a direction. **`ŷ`** ("y-hat") is the unit vector pointing straight up,
`ŷ = (0, 1)`. So `−g ŷ = (0, −g)` means "an acceleration of size `g`, pointing down".

**The length of a vector** is found by Pythagoras: `|v| = √(vx² + vy²)`. In NumPy this is
`np.hypot(vx, vy)`. SimForge uses it to measure *how far apart* two positions are. For
example, the numerical position and the exact position, giving an error in metres.

**In SimForge.** `ProjectileSetup.vx0` and `.vy0` (`analytical.py:78-84`) compute exactly
the two lines above. The error measurement uses `np.hypot` (`numerics/workbench.py:81`).

**Check yourself.** A ball is launched at 20 m/s and 30°. What are `vx0` and `vy0`?

### 1.3 Derivatives: the notation `dx/dt` **[IB core]**

**Intuition.** Go back to the cart from 1.1, `x = 5t²`. Its average velocity starting at
`t = 2 s` is `20.5 m/s` over 0.1 s, `20.05 m/s` over 0.01 s and `20.005 m/s` over 0.001 s.
As the interval shrinks, these numbers close in on **20 m/s**. That limit is the *instantaneous* velocity at `t = 2 s`, and it is called the
**derivative**.

**Notation.**
```
dx/dt  =  "the instantaneous rate of change of x with respect to t"
       =  limit of (x(t + Δt) − x(t)) / Δt  as Δt → 0
```
`dx/dt` is one symbol, not a fraction you can always cancel. Read it as "how fast `x`
changes per unit of time, right now". Some texts write `x'` or `ẋ`. The code's docstrings
write `x'`.

So: `v = dx/dt` and `a = dv/dt`. For `x = 5t²`, the rule `d(t²)/dt = 2t` gives
`v = 10t = 20 m/s` at `t = 2 s`, which matches the limit we approached numerically.

**In SimForge.** Every equation of motion in the code is a statement about derivatives,
e.g. `dvx/dt = −k vx` (`integrator_study.py:10`).

**Check yourself.** If `x(t) = 3t + 2`, what is `dx/dt`? What does that mean physically?

### 1.4 Differential equations **[IB HL for solving them; the idea is core]**

**Intuition.** Usually you know *where* something is and want its speed. A **differential
equation** is the reverse puzzle. It tells you the *rule for how something changes*, and
you must work out the thing itself.

"The population grows by 3% of its current size each year" is a rule about change. Newton's
second law is too: it tells you the acceleration (the change in velocity) from the forces.

**Worked example.** The simplest interesting one is
```
dy/dt = −y,   starting from y(0) = 1
```
It says: "y decreases at a rate equal to its current value". When `y = 1` it falls at
1 per second. When `y = 0.5` it falls at only 0.5 per second. So the fall slows down as
`y` gets smaller. The solution is the exponential `y(t) = e^(−t)` (next section). Check
it: the derivative of `e^(−t)` is `−e^(−t)`, which is `−y`. ✓

**Notation.** A *first-order* ODE (Ordinary Differential Equation) has the form
`dy/dt = f(t, y)`. The function `f` is called the **right-hand side (RHS)**. It takes the
current time and state and returns the rate of change. A starting value such as
`y(0) = 1` is the **initial condition**.

**In SimForge.** The projectile is a *system* of four first-order ODEs, one for each of
`x, y, vx, vy`. The function `rhs` (`integrator_study.py:150-156`) is literally `f`.
The type alias `RHS = Callable[[float, FloatArray], FloatArray]` (`fixed_step.py:36`) means
"a function that takes a time and a state array and returns an array of rates".

**Check yourself.** Write down a differential equation for "a cup of tea cools at a rate
proportional to how much hotter it is than the room". Use `T` for the tea's temperature
and `T_room` for the room's.

### 1.5 Exponentials and `e` **[IB core]**

**Intuition.** `e^(−kt)` describes *proportional decay*: in each equal slice of time, the
quantity loses the same *fraction* of itself. `e ≈ 2.71828` is the special base
that makes this tidy: the rate of change of `e^(−kt)` is exactly `−k` times its current
value.

**Worked example.** With `k = 1 s⁻¹` and a starting value of 14.142:

| t (s) | 14.142 × e^(−t) |
|---|---|
| 0 | 14.142 |
| 0.5 | 8.578 |
| 1.0 | 5.203 |

Each half-second multiplies the value by `e^(−0.5) = 0.6065`. Those are exactly the
horizontal velocities SimForge computes for the default launch (`state()` at
`t = 0, 0.5, 1`).

**Notation.** `exp(x)` means `e^x`. Its derivative is `d(e^(−kt))/dt = −k e^(−kt)`. This
single fact is what makes linear drag exactly solvable.

**In SimForge.** `np.exp(-u)` (`analytical.py:128`) and the special function
`np.expm1(x) = e^x − 1` (1.7 explains why that exists).

**Check yourself.** If `k = 2 s⁻¹`, by what factor does `e^(−kt)` shrink in 0.5 s?

### 1.6 Analytical versus numerical solutions **[IB core idea]**

**Intuition.**
- An **analytical (exact) solution** is a formula. You plug in any `t` and get the answer,
  e.g. `y(t) = e^(−t)`.
- A **numerical solution** is a list of approximate values at chosen times, built step by
  step from the rule `dy/dt = f`. It is never exactly right. The question is *how wrong*,
  and whether you can control it.

**Why bother with numerical methods if formulas exist?** Most real problems have no
formula. Quadratic air drag in 2-D is one example; planetary orbits with three bodies is
another. SimForge deliberately starts with a problem that *does* have a formula, so that
it can **measure** the numerical error exactly. That makes it a trustworthy laboratory
for the methods you'll later use where no formula exists.

**Check yourself.** In your own words: why is a problem *with* a known exact solution the
right place to test a numerical method?

### 1.7 Floating-point numbers and round-off **[Beyond IB]**

**Intuition.** A computer stores a real number like a calculator with a fixed number of
digits: about **16 significant figures** (the "float64" format). Anything beyond that is
rounded off.

**Worked examples** (run in Python):
```
0.1 + 0.2          →  0.30000000000000004     (0.1 has no exact binary form)
1 + 1e-17 == 1     →  True                   (1e-17 is below the 16th digit, so it vanishes)
```

**Machine epsilon** `ε = 2.22 × 10⁻¹⁶` is the gap between 1 and the next representable
number. Every arithmetic operation can introduce a relative error of about `ε`.

**Catastrophic cancellation.** Subtracting two *nearly equal* numbers destroys significant
figures:
```
(1 + 1e-15) − 1   →  1.1102230246251565e-15     but the true answer is 1e-15
```
That is an **11% error** from a single subtraction. Both inputs were stored to 16 digits,
but the "1" parts cancelled, and only the last, *already rounded* digits survived.

**Notation.** `ε` (or `EPS` in the code) is machine epsilon. **Round-off error** is the
error caused by finite precision. **Truncation error** is the error caused by the method
itself, e.g. by taking finite steps instead of infinitely small ones. Don't confuse them:
truncation error *shrinks* as the step `h` gets smaller, while round-off error tends to
*grow* as you take more steps.

**In SimForge.** Cancellation is why `analytical.py` uses `psi` and `phi` instead of the
textbook formula (Part 3.5), and round-off is why the convergence fit ignores very small
errors (Part 6.4). `EPS` is defined at `integrator_study.py:94`.

**Check yourself.** Why can't you get an accurate answer to `1.000000001 − 1.000000000` on
a calculator that only shows 8 significant figures?

### 1.8 Logarithms and log-log plots **[IB core]**

**Intuition.** A logarithm asks "what power?". `log₁₀(1000) = 3` because `10³ = 1000`.
Logs turn *multiplication into addition* and *powers into multiplication*:
```
log(a × b) = log a + log b
log(aᵖ)    = p · log a
```

**Why log-log plots matter here.** Suppose an error behaves like a *power law*,
`e = C · hᵖ`. Take logs of both sides:
```
log e = log C + p · log h
```
That is the equation of a **straight line**, `Y = c + pX`, with `Y = log e` and
`X = log h`. Its **slope is the power `p`**. So if you plot `log(error)` against
`log(step size)` and get a straight line, its slope tells you the power. In SimForge, that
power is the **convergence order**.

**Worked example.** If `e = 3h²`:

| h | e = 3h² | log₁₀ h | log₁₀ e |
|---|---|---|---|
| 0.1 | 0.03 | −1 | −1.523 |
| 0.01 | 0.0003 | −2 | −3.523 |

Slope = `(−3.523 − (−1.523)) / (−2 − (−1)) = (−2) / (−1) = 2`. ✓

**In SimForge.** `numerics/convergence.py` computes exactly these slopes (Part 6.2), and
the UI's convergence plots use logarithmic axes.

**Check yourself.** On a log-log plot, error falls by a factor of 1000 while `h` falls by
a factor of 10. What is the slope?

---

## Part 2 — The physical model

### 2.1 The forces **[IB core]**

**Intuition.** Two forces act on the ball while it flies:
1. **Gravity**, `m g`, straight down.
2. **Drag**, which pushes *against* the motion. In SimForge's model its size is
   *proportional to the speed*: twice as fast means twice the drag. This is **linear
   drag**.

```
F_drag = −b v        (a vector: opposite to the velocity, size b·|v|)
```

`b` is the **drag coefficient**, in kg/s. (Check the units: `b · v` must be newtons,
`kg·m/s²`. So `b` must be `kg/s`.)

**Where linear drag is physically true.** For a small sphere moving slowly through a
viscous fluid (low Reynolds number), **Stokes' law** gives `F = 6πηr·v`, so `b = 6πηr`.
Here `η` is the fluid's viscosity and `r` the sphere's radius. Take a 1 mm-radius sphere
in air (`η ≈ 1.8 × 10⁻⁵ Pa·s`):
`b = 6π × 1.8×10⁻⁵ × 1×10⁻³ ≈ 3.4 × 10⁻⁷ kg/s`. (As far as I know, Stokes' law is in the
current IB Physics syllabus, so check your course.)

**Where it is NOT true.** A thrown ball, at everyday speeds, experiences drag closer to
`F ∝ v²` (**quadratic drag**). So SimForge's linear model is **not** a quantitatively
accurate model of a football or a cricket ball. The default `b = 1 kg/s` with `m = 1 kg`
is chosen to make drag *clearly visible* in the integrator study, not to describe a real
object. The model's assumptions are returned with every result
(`backend/src/simforge/physics/projectile/model.py`, `ASSUMPTIONS`):

| Assumption | What it rules out |
|---|---|
| Point mass | spin, lift (Magnus effect), tumbling |
| Uniform gravity | changes of `g` with height; valid when heights ≪ Earth's radius |
| Linear drag with constant `b` | quadratic drag; changes in air density |
| Still air, no buoyancy (a steady wind is an option: Part 30) | gusts; the upward push of displaced air |
| Flat ground at `y = 0` | hills, landing on a slope |

**Check yourself.** Why does a larger sphere have a larger `b` in Stokes' law, but still
reach a higher terminal speed? Hint: what happens to the mass when `r` doubles?

### 2.2 From Newton's second law to differential equations **[IB core → IB HL]**

Newton's second law, `m a = F_net`, as a vector equation:
```
m a = −m g ŷ − b v
```
Divide by `m`, and define the **drag rate** `k = b/m` (units: `(kg/s)/kg = 1/s`):
```
a = −g ŷ − k v
```
Now split into components. Remember that `ŷ = (0, 1)`, and that `a = dv/dt`:

```
horizontal:  dvx/dt = −k vx           (no gravity sideways)
vertical:    dvy/dt = −g − k vy
and, because velocity is the rate of change of position:
             dx/dt = vx
             dy/dt = vy
```

These four equations *are* the model. Notice two things:

- **Decoupled.** The horizontal equations never mention `y` or `vy`, and vice versa. That
  is special to *linear* drag. Quadratic drag has size `c·|v|·v`, and `|v|` mixes both
  components, so the horizontal motion would depend on the vertical speed. For 2-D
  quadratic drag there is no general closed-form solution. (Purely vertical motion with
  quadratic drag does have one, using `tanh`.)
- **Linear.** Every unknown appears to the first power: no `vx²`, no `vx·vy`. Linear
  differential equations can usually be solved exactly, which is why this model has a
  formula (Part 3).

**Two important numbers** come straight out of the equations:

| Name | Formula | Meaning | Default (`k = 1 s⁻¹`) |
|---|---|---|---|
| **Relaxation time** `τ` | `1/k` | time for the velocity's "memory" of its starting value to fall to `e⁻¹ ≈ 37%` | 1 s |
| **Terminal speed** `v_t` | `g/k` | falling speed at which drag exactly cancels gravity: set `dvy/dt = 0`, so `−g − k vy = 0`, so `vy = −g/k` | 9.80665 m/s |

**How much does drag matter here?** With the defaults (`v₀ = 20 m/s` at 45°):

| | Vacuum (`b = 0`) | Linear drag (`b = 1 kg/s`) |
|---|---|---|
| Flight time | 2.884 s | 2.161 s |
| Range | 40.79 m | 12.51 m |

(Computed with `analytical.flight_time` and `analytical.state`.)

### 2.3 The state vector and the right-hand side **[IB HL → Beyond IB]**

Numerical methods want *one* equation, not four. So we bundle the four unknowns into a
**state vector**:
```
s = (x, y, vx, vy)              4 numbers that completely describe the ball now
ds/dt = f(t, s) = (vx, vy, −k vx, −g − k vy)
```
`f` takes the current state and returns how fast each of the four numbers is changing.
Know `s` now and you know `ds/dt` now, which is all a step-by-step method needs.

Here it is in the code:

<!-- src: backend/src/simforge/physics/projectile/integrator_study.py:150-156 -->
```python
def rhs(setup: ProjectileSetup) -> RHS:
    k, g = setup.k, setup.gravity

    def f(_t: float, s: FloatArray) -> FloatArray:
        return np.array([s[2], s[3], -k * s[2], -g - k * s[3]])

    return f
```

| Line | What it does | Why |
|---|---|---|
| 150 | Defines `rhs`, which takes the physical setup and **returns a function** (its return type is `RHS`). | This is a *function factory*. The integrators need a function with the fixed shape `f(t, s)`, but `f` also needs `k` and `g`. Building `f` inside `rhs` lets it "remember" them. |
| 151 | Reads `k = b/m` and `g` from the setup once. | Avoids recomputing `b/m` in every one of the thousands of calls to `f`. |
| 153 | Defines the inner function `f(_t, s)`. The underscore in `_t` signals "this argument is deliberately unused". | The rates don't depend on the clock time itself, only on the state. Such a system is called **autonomous**. The argument still exists because the generic integrators always pass `t`. |
| 154 | Returns the four rates. Index meanings: `s[0] = x`, `s[1] = y`, `s[2] = vx`, `s[3] = vy`. So the array is `(vx, vy, −k vx, −g − k vy)`, exactly the equations in 2.2. | This line **is the physics**. Change it and you change the model. Delete `-k * s[2]`, for example, and horizontal drag disappears. |
| 156 | Returns `f` itself (not a number). | `f` is a **closure**: a function bundled with the variables (`k`, `g`) it captured from line 151. |

**Check yourself.** If the state is `s = (0, 0, 14.142, 14.142)` and `k = 1`,
`g = 9.80665`, what does `f(0, s)` return? Write out all four numbers.

---

## Part 3 — The exact (analytical) solution

### 3.1 Horizontal velocity **[IB core / IB HL]**

The equation `dvx/dt = −k vx` says "`vx` decreases at a rate proportional to itself". That
is proportional decay (1.5), so:
```
vx(t) = vx0 · e^(−kt)
```
**Check by differentiating:** `d/dt [vx0 e^(−kt)] = vx0 · (−k) e^(−kt) = −k · vx(t)`. ✓
And at `t = 0`: `vx0 · e⁰ = vx0`. ✓ Both the equation and the starting value are
satisfied, so this is *the* solution.

### 3.2 Vertical velocity: a neat substitution **[IB HL]**

`dvy/dt = −g − k vy` has an extra constant `−g`, so it isn't pure decay. The trick is to
measure velocity relative to terminal velocity. Define a new variable
```
w = vy + v_t,    where v_t = g/k
```
Then, because `v_t` is a constant, `dw/dt = dvy/dt`:
```
dw/dt = −g − k vy                 (the original equation)
      = −k (vy + g/k)              (factor out −k: −k·vy − k·(g/k) = −k vy − g ✓)
      = −k w
```
So `w` decays exponentially: `w(t) = w(0) e^(−kt) = (vy0 + v_t) e^(−kt)`. Converting back:
```
vy(t) = (vy0 + v_t) e^(−kt) − v_t
```
**Physical reading:** the vertical velocity relaxes exponentially from `vy0` towards
`−v_t`. After many relaxation times, the ball falls at terminal speed.

### 3.3 Position: integrate the velocity **[IB core (integration)]**

Position is the accumulated velocity: `x(t) = ∫₀ᵗ vx dt'`. Using `∫ e^(−kt) dt = −e^(−kt)/k`:
```
x(t) = vx0 (1 − e^(−kt)) / k
y(t) = h₀ + (vy0 + v_t)(1 − e^(−kt)) / k − v_t · t
```
These are the **textbook formulas**. They are correct, but they have a numerical
weakness (3.5).

### 3.4 Rewriting with `ψ` and `φ`

Let `u = k t` (time measured in relaxation times, a pure number). Define two helper
functions:
```
ψ(u) = (1 − e^(−u)) / u                ("psi")
φ(u) = (e^(−u) − 1 + u) / u²           ("phi")
```
**Showing the rewrite is identical.** I'll do `x` first. Since `1/k = t/u`:
```
x = vx0 (1 − e^(−u)) / k = vx0 · t · (1 − e^(−u))/u = vx0 · t · ψ(u)        ✓
```
Now `y`. Split `(vy0 + v_t)(1 − e^(−u))/k` into two parts:
```
vy0 (1 − e^(−u))/k            = vy0 · t · ψ(u)                    (same as x)
v_t (1 − e^(−u))/k − v_t · t  = v_t · [ (1 − e^(−u)) − u ] / k      (since t = u/k)
                              = (g/k²) · (1 − e^(−u) − u)          (v_t = g/k)
                              = −g · t² · (e^(−u) − 1 + u)/u²      (since 1/k² = t²/u²)
                              = −g · t² · φ(u)
```
So
```
x(t)  = vx0 · t · ψ(u)
y(t)  = h₀ + vy0 · t · ψ(u) − g · t² · φ(u)
vx(t) = vx0 · e^(−u)
vy(t) = vy0 · e^(−u) − g · t · ψ(u)      (exercise: show this equals the 3.2 result)
```
These match the formulas in the module docstring at `analytical.py:15-18`. The docstring
writes a general launch point `(x0, y0)`. The code launches from `x = 0` at height `h₀`.

### 3.5 Why rewrite? Catastrophic cancellation, with real numbers **[Beyond IB]**

Take **weak** drag: `b = 1×10⁻⁹ kg/s`, `m = 1 kg`, default launch, at `t = 1 s`. Then
`τ = 1/k = 10⁹ s` and `v_t = g/k ≈ 9.8 × 10⁹ m/s` (absurdly large, because drag barely
acts). The textbook `y` formula subtracts two enormous numbers:
```
term 1 = τ (vy0 + v_t)(1 − e^(−t/τ))  = 9806650009.238808
term 2 = v_t · t                       = 9806649999.999998
term 1 − term 2                        = 9.238809585571289     ← textbook result
50-digit reference value               = 9.238810618294323
```
Their difference (about 9.24) is only about `10⁻⁹` of their size (about `9.8 × 10⁹`), so
roughly 9 of the ~16 significant digits cancel. Each term carried a rounding error of
about `ε × 10¹⁰ ≈ 10⁻⁶`, and that error survives the subtraction while the large parts
vanish. The result is wrong in the 7th significant figure, a relative error of
**1.1 × 10⁻⁷**.
The `ψ`/`φ` form returns `9.238810618294323`, matching the 50-digit reference exactly.
(The same scenario, `b = 10⁻⁹`, `t = 1 s`, is checked by
`test_stable_form_avoids_catastrophic_cancellation` in
`backend/tests/physics/test_projectile_analytical.py`. It requires the `ψ`/`φ` form to be
within `10⁻¹⁴` of the 50-digit value, and the textbook form to be off by more than
`10⁻⁹`.)

A relative error of 1e-7 sounds tiny, but this solution is the **ruler** that judges the
numerical methods. RK4's errors go below 1e-12 m. A ruler accurate to 1e-7 can't measure
1e-12.

### 3.6 The drag → 0 limit and Taylor series **[IB HL]**

**Problem:** when `b = 0`, `u = 0`, and `ψ(0) = (1 − 1)/0 = 0/0`. The formula is undefined.

**The idea of a Taylor (Maclaurin) series.** For small `u`, `e^(−u)` can be written as a
polynomial:
```
e^(−u) = 1 − u + u²/2 − u³/6 + u⁴/24 − …
```
Substitute it into `ψ` and `φ`:
```
1 − e^(−u)       = u − u²/2 + u³/6 − …         → ψ(u) = 1 − u/2 + u²/6 − u³/24 + …
e^(−u) − 1 + u   = u²/2 − u³/6 + u⁴/24 − …     → φ(u) = 1/2 − u/6 + u²/24 − …
```
At `u = 0` these give **`ψ(0) = 1` and `φ(0) = ½`**. Put those into 3.4:
```
x = vx0 · t        y = h₀ + vy0 · t − ½ g t²        (the vacuum formulas you know)
```
So one formula covers both vacuum and drag, with no special case.

**Values from the code** (`psi` and `phi` evaluated at sample `u`):

| u | ψ(u) | φ(u) |
|---|---|---|
| 0 | 1.00000000 | 0.50000000 |
| 0.001 | 0.99950017 | 0.49983337 |
| 0.1 | 0.95162582 | 0.48374180 |
| 1 | 0.63212056 | 0.36787944 |
| 5 | 0.19865241 | 0.16026952 |

**A second example of cancellation, inside `ψ` itself.** Computing `ψ` naively as
`(1 − exp(−u))/u` at `u = 10⁻¹²`:
```
exp(−1e-12)            = 0.999999999999
1 − exp(−1e-12)        = 9.999778782798785e-13      (true value ≈ 9.999999999995e-13)
naive ψ                = 0.9999778782798785          (wrong in the 5th digit!)
-expm1(-u)/u           = 0.9999999999995             (correct)
```
`np.expm1(x)` computes `e^x − 1` *without* ever forming the nearly-1 number `e^x`, so it
never cancels. For `u < 0.1` the code goes further and uses the Taylor series directly.

### 3.7 The code, line by line

#### `ProjectileSetup`: the inputs, in SI units

<!-- src: backend/src/simforge/physics/projectile/analytical.py:79-111 -->
```python
@dataclass(frozen=True, slots=True)
class ProjectileSetup:
    """Physical parameters in SI units. Validation happens in the API schema layer;
    this class assumes finite, physically meaningful values."""

    initial_speed: float  # m/s
    launch_angle_rad: float  # rad, measured from the horizontal
    launch_height: float  # m
    mass: float  # kg
    drag_coefficient: float  # kg/s  (b in F = -b v)
    gravity: float  # m/s^2
    wind_speed: float = 0.0  # m/s along +x; negative blows back towards the launcher

    @property
    def vx0(self) -> float:
        # cos(math.radians(90)) is 6.1e-17, not 0: a vertical launch would get a fake range.
        if self.launch_angle_rad == math.pi / 2:
            return 0.0
        return self.initial_speed * math.cos(self.launch_angle_rad)

    @property
    def vy0(self) -> float:
        return self.initial_speed * math.sin(self.launch_angle_rad)

    @property
    def k(self) -> float:
        """Drag rate b/m in 1/s. Zero means vacuum."""
        return self.drag_coefficient / self.mass

    @property
    def terminal_speed(self) -> float:
        """Terminal fall speed g/k in m/s (infinite in vacuum)."""
        return math.inf if self.k == 0 else self.gravity / self.k
```

| Line(s) | Meaning |
|---|---|
| 79 | `@dataclass` is a **decorator**: it rewrites the class to auto-generate a constructor from the listed fields. `frozen=True` makes instances **immutable** (you can't change `mass` after creation), so a setup can't be modified halfway through a calculation. `slots=True` is a memory and speed optimisation. |
| 81-82 | The docstring states a **division of responsibility**: this class *trusts* its inputs, because validation (no NaN, positive mass, …) already happened in the API layer (Part 8). The physics stays simple, and validation happens once, at the boundary. |
| 84-90 | Seven fields, with SI units in comments. Note `launch_angle_rad`: the API accepts **degrees** (friendlier), and `model.to_setup` converts with `math.radians`. Python's `cos`/`sin` require radians, so mixing up units here would be a silent bug. |
| 92-101 | `@property` makes a method behave like a stored value: you write `setup.vx0`, not `setup.vx0()`. These are the components from 1.2. Lines 94-96 special-case 90°: `math.radians(90)` is the double closest to π/2, and `cos` of it is 6.1 × 10⁻¹⁷, not 0, which would give a vertical launch a small fake range. |
| 103-106 | `k = b/m`, the drag rate. |
| 108-111 | `v_t = g/k`, with a guard: in vacuum `k = 0`, so return infinity instead of crashing with a division by zero. |

#### `_series`: evaluating a polynomial with Horner's rule

<!-- src: backend/src/simforge/physics/projectile/analytical.py:114-119 -->
```python
def _series(u: FloatArray, coefficients: FloatArray) -> FloatArray:
    # Horner's rule, highest power first.
    result = np.zeros_like(u)
    for c in coefficients[::-1]:
        result = result * u + c
    return result
```

**Horner's rule** evaluates `c₀ + c₁u + c₂u² + c₃u³` as `((c₃u + c₂)u + c₁)u + c₀`. That
is fewer multiplications, and better rounding behaviour.

**Worked example** with the first three `ψ` coefficients (`1, −½, ⅙`) at `u = 0.1`:
```
start:        result = 0
c = 1/6:      result = 0 × 0.1 + 0.166667      = 0.166667
c = −1/2:     result = 0.166667 × 0.1 − 0.5    = −0.483333
c = 1:        result = −0.483333 × 0.1 + 1     = 0.951667
```
The true `ψ(0.1) = 0.951626`. Three terms are close but not exact. The code uses
**12 terms** (`analytical.py:62-63`), which at `u = 0.1` leaves a truncation error below
`10⁻²³`, far smaller than round-off.

| Line | Meaning |
|---|---|
| 99 | `np.zeros_like(u)` creates an array of zeros with the same shape as `u`, because `u` can be a whole array of times at once. |
| 100 | `coefficients[::-1]` reverses the list, so the loop starts at the highest power (Horner's order). |
| 101 | The Horner update: multiply by `u`, add the next coefficient. |

#### `psi` and `phi`: choosing the safe formula for each `u`

<!-- src: backend/src/simforge/physics/projectile/analytical.py:122-135 -->
```python
def psi(u: FloatArray) -> FloatArray:
    """(1 - exp(-u)) / u, accurate for all u >= 0 (including u = 0)."""
    u = np.asarray(u, dtype=np.float64)
    small = u < _SERIES_THRESHOLD
    safe_u = np.where(small, 1.0, u)  # avoids 0/0 in the branch np.where discards
    return np.where(small, _series(u, _PSI_SERIES), -np.expm1(-safe_u) / safe_u)


def phi(u: FloatArray) -> FloatArray:
    """(exp(-u) - 1 + u) / u**2, accurate for all u >= 0 (including u = 0)."""
    u = np.asarray(u, dtype=np.float64)
    small = u < _SERIES_THRESHOLD
    safe_u = np.where(small, 1.0, u)
    return np.where(small, _series(u, _PHI_SERIES), (np.expm1(-safe_u) + safe_u) / safe_u**2)
```

| Line | Meaning |
|---|---|
| 107 | Converts the input to a float64 NumPy array, so the function works on one number or on thousands of times at once. |
| 122 | `small` is an array of `True`/`False`: which entries are below the threshold `0.1` (`analytical.py:72`). |
| 123 | `np.where(cond, A, B)` picks `A` where `cond` is true and `B` elsewhere. **But NumPy computes both `A` and `B` for every entry first.** So the "direct formula" branch would still divide by `u = 0` at the entries that will be thrown away, producing warnings (and in this project, warnings fail the tests). `safe_u` swaps those entries for a harmless `1.0`. They are discarded anyway. |
| 124 | Series for small `u`, `expm1` formula for the rest. `-np.expm1(-safe_u)` is `1 − e^(−u)` computed without cancellation. |
| 132 | Same pattern for `φ`. Its direct formula `(expm1(−u) + u)/u²` still subtracts nearly equal numbers when `u` is small, which is exactly why the series takes over below `0.1`. |

**A note on the source comment at `analytical.py:57-58`.** It calls `0.1` a conservative
switch-over and says the direct formula's relative error grows roughly like `eps/u`. Measured
against a 50-digit reference, the direct `φ` formula's error is about `9 × 10⁻¹⁶` at
`u = 0.1`, `1.9 × 10⁻¹⁵` at `u = 0.05` and `9.3 × 10⁻¹⁵` at `u = 0.01`. So the formula
would still be fine well below `0.1`. The series simply takes over early, with margin to
spare. (An earlier version of the comment claimed "more than ~1e-14" loss below `0.1`,
which overstated it by about a factor of ten.)

#### `state`: the exact solution at any times

<!-- src: backend/src/simforge/physics/projectile/analytical.py:138-154 -->
```python
def state(
    setup: ProjectileSetup, t: FloatArray
) -> tuple[FloatArray, FloatArray, FloatArray, FloatArray]:
    """Exact position (x, y) and velocity (vx, vy) at times ``t``. Launch is at x = 0."""
    t = np.asarray(t, dtype=np.float64)
    u = setup.k * t
    ps = psi(u)
    decay = np.exp(-u)
    ph = phi(u)
    x = setup.vx0 * t * ps
    y = setup.launch_height + setup.vy0 * t * ps - setup.gravity * t**2 * ph
    vx = setup.vx0 * decay
    vy = setup.vy0 * decay - setup.gravity * t * ps
    if setup.wind_speed != 0:
        x = x + setup.wind_speed * setup.k * t**2 * ph
        vx = vx + setup.wind_speed * setup.k * t * ps
    return x, y, vx, vy
```

| Line | Meaning | Maths it implements |
|---|---|---|
| 138-141 | Takes the setup and an **array of times**. Returns four arrays: `x`, `y`, `vx`, `vy` at each time. | — |
| 142 | Turns `t` into a float array. If you pass 1,001 times, every following line computes all 1,001 values at once ("vectorised"). | — |
| 143 | `u = k t` | dimensionless time |
| 144 | Computes `ψ(u)` once and reuses it in three places. | `ψ(u)` |
| 145 | `e^(−u)` | decay factor |
| 147 | `x = vx0 · t · ψ(u)` (launch at `x = 0`) | 3.4 |
| 148 | `y = h₀ + vy0 · t · ψ(u) − g t² φ(u)`. Here `launch_height` is `h₀`, not the time step. | 3.4 |
| 149 | `vx = vx0 · e^(−u)` | 3.1 |
| 150 | `vy = vy0 · e^(−u) − g t ψ(u)` | 3.4 |
| 151-153 | The wind terms, added only when there is a wind (Part 30.2), so a throw in still air gives the same numbers as before to the last bit. | 30.2 |

**Worked numbers** (default: `vx0 = vy0 = 14.142 m/s`, `k = 1 s⁻¹`):

| t (s) | x (m) | y (m) | vx (m/s) | vy (m/s) |
|---|---|---|---|---|
| 0 | 0 | 0 | 14.142 | 14.142 |
| 0.5 | 5.564 | 4.520 | 8.578 | 4.719 |
| 1.0 | 8.940 | 5.332 | 5.203 | −0.996 |
| 2.161 (landing) | 12.512 | 0.000 | 1.630 | −7.047 |

Notice that at `t = 1 s` the ball is already falling (`vy < 0`), and that at landing
`vy = −7.05 m/s`, still short of the terminal speed of `−9.81 m/s`. The flight is too
short to reach it.

### 3.8 Apex and landing time **[IB core → Beyond IB]**

**Apex** (highest point): there `vy = 0`. Using 3.2:
```
(vy0 + v_t) e^(−kt) = v_t   →   e^(−kt) = v_t / (vy0 + v_t)   →   t = ln(1 + vy0/v_t) / k
```
Default: `ln(1 + 14.142/9.80665) = ln(2.4421) = 0.8929 s`. The code (`analytical.py:140-145`)
uses `math.log1p(x) = ln(1 + x)`, which is the `expm1` idea applied to logarithms: it
stays accurate when `x` is tiny.

**Landing** needs `y(T) = 0`, and you can't rearrange the `y` formula for `t` using
ordinary algebra (`t` appears both inside and outside an exponential). Two options exist:

- **A closed form using the Lambert W function [Beyond IB]** (`flight_time_lambert_w`,
  `analytical.py:155-172`). Lambert W is a special function that solves equations of the
  form `w·e^w = z`. It loses accuracy when drag is weak, so it is used only as a
  cross-check in the tests.
- **Root-finding** (`flight_time`, `analytical.py:175-189`), which is what the results use:

<!-- src: backend/src/simforge/physics/projectile/analytical.py:212-220 -->
```python
    t_lo = apex_time(setup)
    if _y(setup, t_lo) <= 0.0:  # launched horizontally from ground level: no flight
        return t_lo
    # The vacuum landing time is a good first guess for the upper bracket; widen until y < 0.
    t_hi = max(flight_time_vacuum(setup), 2.0 * t_lo, 1e-12)
    while _y(setup, t_hi) > 0.0:
        t_hi *= 2.0
    root = brentq(lambda t: _y(setup, t), t_lo, t_hi, xtol=1e-300, rtol=4 * np.finfo(float).eps)
    return float(root)
```

| Line | Meaning |
|---|---|
| 181 | The search starts at the apex. After the apex `vy < 0` forever, so `y` only decreases and there is **exactly one** landing time later on. |
| 182-183 | Edge case: launched horizontally from the ground, there is no flight at all. |
| 213 | An initial **upper bracket** `t_hi`: a time we hope is after landing. |
| 214-215 | Keep doubling `t_hi` until `y(t_hi) < 0`. Then the ball is above ground at `t_lo` and below ground at `t_hi`, so the landing lies between them. Don't assume drag shortens the flight: with `b = 5 kg/s` and `h₀ = 3 m`, the flight is *longer* than in vacuum (3.17 s against 3.08 s). |
| 216 | **Brent's method** [Beyond IB] shrinks the bracket until it pins the root. Picture bisection: test the midpoint, keep whichever half still contains the sign change, and repeat. Brent's method does this, plus faster interpolation steps. `rtol = 4ε` asks for accuracy close to the full 16 digits. |

So the honest label for `T` is "**an exact equation, solved numerically to ~1e-15**", not
"a closed-form formula".

**Check yourself.**
1. Why does line 181 start the search at the apex rather than at `t = 0`? (Hint: what is
   `y` at `t = 0` for a launch from the ground?)
2. From 3.4, show that `vy(t) = vy0 e^(−u) − g t ψ(u)` equals `(vy0 + v_t)e^(−kt) − v_t`.

---

## Part 4 — Numerical integration from first principles

**Do this part with pen and paper.** Redo every worked example yourself before reading
the next one.

### 4.1 The core idea: take small steps along the current slope **[IB HL: Euler's method]**

**Intuition.** You're walking in thick fog towards a destination. You can't see the path,
but at any moment a compass tells you the direction to walk *from where you are standing
now*. So you take a short step in that direction, check the compass again, and take
another. Short steps keep you close to the true path. Long steps let you drift off it.

For an ODE `dy/dt = f(t, y)`, the "compass" is `f`: it gives the slope *at your current
point*. Chop time into steps of size `h` and repeat:
```
new value = old value + (step size) × (slope at the old point)
y_{n+1}   = y_n       + h · f(t_n, y_n)
```
This is **Forward Euler**. `y_n` means "our approximation of `y` at time `t_n = n·h`".

### 4.2 Euler on the simplest ODE first

**Example.** `dy/dt = −y`, `y(0) = 1`. The exact answer at `t = 1` is `e⁻¹ = 0.367879`.

With `h = 0.5`, two steps reach `t = 1`:
```
step 1:  slope at y = 1      is −1     →  y₁ = 1   + 0.5 × (−1)   = 0.5
step 2:  slope at y = 0.5    is −0.5   →  y₂ = 0.5 + 0.5 × (−0.5) = 0.25
```
The answer is `0.25`, but the truth is `0.3679`. The error is `0.1179`.

**Why so low?** At the start of step 1 the slope is `−1`. During the step, `y` drops, so
the true slope becomes *gentler* (less negative). Euler keeps using the steep starting
slope for the whole step, so it overshoots downwards. Every step makes the same kind of
mistake.

**Halve the step, and halve the error.** Results at `t = 1` (computed):

| h | steps | Euler result | error | error ratio vs previous row |
|---|---|---|---|---|
| 0.5 | 2 | 0.250000 | 0.117879 | — |
| 0.25 | 4 | 0.316406 | 0.051473 | 2.29 |
| 0.125 | 8 | 0.343609 | 0.024271 | 2.12 |
| 0.0625 | 16 | 0.356074 | 0.011805 | 2.06 |

The ratio approaches **2**: halve `h`, halve the error. Error ∝ `h¹`, so Euler is a
**first-order** method. The ratio is not *exactly* 2 at large `h`. That's an early hint
of why measured orders like 1.009 aren't exactly 1 (Part 6.3).

### 4.3 Local error and global error **[IB HL: Taylor series]**

Two different errors matter:

- **Local error:** the mistake made in *one* step, starting from the true value.
- **Global error:** the total mistake after many steps, at a fixed final time. This is
  what we measure, and what "order" refers to.

**Why Euler's global error is ∝ h.** The Taylor series says what the *true* solution does
over one step:
```
y(t + h) = y(t) + h·y'(t) + (h²/2)·y''(t) + (h³/6)·y'''(t) + …
```
Euler keeps the first two terms (`y + h·f`) and drops the rest. So the local error is
about `(h²/2)·y''`, which is **proportional to h²**. To reach a fixed time `T` you take
`N = T/h` steps. Roughly `N` local errors add up:
```
global error ≈ N × (local error) ≈ (T/h) × C·h² = C·T·h      ∝ h¹
```
**General rule:** if the local error is ∝ `h^(p+1)`, the global error is ∝ `hᵖ`, and `p`
is the **order**. (This is a heuristic: errors can grow or shrink between steps.
Stability, in Part 6.5, is about exactly that.)

### 4.4 Euler on the projectile: one step by hand

The state at launch is `s = (x, y, vx, vy) = (0, 0, 14.142, 14.142)`, with `k = 1 s⁻¹`,
`g = 9.80665 m/s²` and `h = 0.1 s`.

1. Slope from `f` (2.3):
   `f(0, s) = (vx, vy, −k·vx, −g − k·vy) = (14.142, 14.142, −14.142, −23.949)`.
2. Update each component: new value = old value + 0.1 × slope.

| Component | Euler after 0.1 s | Exact at 0.1 s | Error |
|---|---|---|---|
| x (m) | 1.41421 | 1.34580 | +0.06841 |
| y (m) | 1.41421 | 1.29836 | +0.11585 |
| vx (m/s) | 12.72792 | 12.79633 | −0.06841 |
| vy (m/s) | 11.74726 | 11.86311 | −0.11585 |

Notice that the position errors are exactly the velocity errors with the sign flipped
(here `k = 1`). That isn't luck. It's the **linear invariant**, explained in Part 6.7.

### 4.5 RK4: sample the slope four times **[Beyond IB]**

**Intuition.** Euler's problem is using only the slope at the *start* of the step. A
better idea: estimate the slope at several points *inside* the step, then use a weighted
average as "the" slope for the whole step. Classical **Runge–Kutta 4 (RK4)** does this
with four samples:
```
k1 = f(t,       y)                slope at the start
k2 = f(t + h/2, y + (h/2)·k1)     slope at the midpoint, reached using k1
k3 = f(t + h/2, y + (h/2)·k2)     slope at the midpoint again, reached using the better k2
k4 = f(t + h,   y + h·k3)         slope at the end, reached using k3
y_next = y + (h/6)·(k1 + 2·k2 + 2·k3 + k4)
```
**Reminder:** these `k1…k4` are *slopes*. They are not the drag rate `k`.

**Worked example.** `dy/dt = −y`, `y(0) = 1`, **one** step with `h = 0.5`:

| Stage | Where we sample | y at that point | slope = −y |
|---|---|---|---|
| k1 | t = 0 | 1 | −1 |
| k2 | t = 0.25 | 1 + 0.25 × (−1) = 0.75 | −0.75 |
| k3 | t = 0.25 | 1 + 0.25 × (−0.75) = 0.8125 | −0.8125 |
| k4 | t = 0.5 | 1 + 0.5 × (−0.8125) = 0.59375 | −0.59375 |

```
weighted sum   = k1 + 2·k2 + 2·k3 + k4 = −1 − 1.5 − 1.625 − 0.59375 = −4.71875
average slope  = −4.71875 / 6 = −0.786458
y₁ = 1 + 0.5 × (−0.786458) = 0.606771
```
The exact value is `e^(−0.5) = 0.606531`, so the error is **2.4 × 10⁻⁴**. One Euler step
of the same size gives `0.5`, an error of `0.107`. That's about 440 times worse.

**Halving test, to `t = 1`** (computed):

| h | RK4 error at t = 1 | ratio |
|---|---|---|
| 0.5 | 2.914 × 10⁻⁴ | — |
| 0.25 | 1.476 × 10⁻⁵ | 19.7 |
| 0.125 | 8.308 × 10⁻⁷ | 17.8 |

The ratio approaches **16 = 2⁴**, so RK4 is **fourth order**.

### 4.6 Why the weights are 1-2-2-1 **[Beyond IB]**

Two complementary explanations:

1. **Matching the Taylor series.** For `dy/dt = λy`, one RK4 step multiplies `y` by
   ```
   R(z) = 1 + z + z²/2 + z³/6 + z⁴/24,     z = λh
   ```
   The true solution multiplies it by `e^z = 1 + z + z²/2 + z³/6 + z⁴/24 + z⁵/120 + …`.
   These match up to `z⁴`. The first mismatch is `z⁵/120`, so the local error is ∝ `h⁵`
   and the global error ∝ `h⁴`. Check it with our example: `0.5⁵/120 = 2.6 × 10⁻⁴`,
   close to the measured one-step error of `2.4 × 10⁻⁴`. The weights 1, 2, 2, 1 (and the
   ½ positions) are the values that make this matching happen.
2. **Simpson's rule** (a numerical integration rule) appears when `f` depends only on
   `t`: then `k2 = k3`, and the weights become `(1, 4, 1)/6`, Simpson's weights. This link
   only holds in that special case. It's a memory aid, not the general reason.

**What goes wrong with other weights:** Part 7.4 shows a "plausible" RK4 with equal weights
`(k1+k2+k3+k4)/4`. It is only *second* order, and a weak test can't tell.

### 4.7 The specialised velocity update ("velocity Verlet, implicit drag") **[IB core idea + Beyond IB]**

**Idea for velocity: average the acceleration at the start and the end of the step.** It's
like the trapezoidal rule from IB Maths: average the two ends instead of trusting one.
```
v_{n+1} = v_n + (h/2)·(a_n + a_{n+1})
```
**Problem:** `a = −g ŷ − k v`, so `a_{n+1}` needs `v_{n+1}`, which is what we're trying to
find. When the unknown appears on both sides of an equation like this, the method is
called **implicit**.

**Solve it, because drag is linear.** The horizontal part:
```
vx_{n+1} = vx_n + (h/2)·(−k·vx_n − k·vx_{n+1})
vx_{n+1} + (kh/2)·vx_{n+1} = vx_n − (kh/2)·vx_n          (collect vx_{n+1} on the left)
vx_{n+1}·(1 + kh/2)       = vx_n·(1 − kh/2)
vx_{n+1}                  = vx_n·(1 − kh/2)/(1 + kh/2)
```
The vertical part, with the extra `−g` in both accelerations:
```
vy_{n+1} = vy_n + (h/2)·(−g − k·vy_n − g − k·vy_{n+1})
         = vy_n − g·h − (kh/2)·(vy_n + vy_{n+1})
vy_{n+1}·(1 + kh/2) = vy_n·(1 − kh/2) − g·h
vy_{n+1}            = [vy_n·(1 − kh/2) − g·h] / (1 + kh/2)
```
If drag were *quadratic*, this rearrangement would leave a nonlinear equation in
`v_{n+1}`. You'd need an iterative solver at every step. **That's why this method is
specific to linear drag.**

**Position: "suvat" over one step.** `s = ut + ½at²` with the start-of-step `u` and `a`:
```
x_{n+1} = x_n + h·vx_n + ½h²·ax_n          (and the same for y)
```
This is a Taylor series kept to the `h²` term, so it is second order.

**Worked example,** one step with `h = 0.1`, `k = 1` and `kh/2 = 0.05`, from launch:
```
vx₁ = 14.142 × (1 − 0.05)/(1 + 0.05) = 14.142 × 0.904762 = 12.79527     (exact 12.79633)
x₁  = 0 + 0.1 × 14.142 + ½ × 0.01 × (−14.142) = 1.41421 − 0.07071 = 1.34350   (exact 1.34580)
```

**One-step accuracy compared** (error in `vx` after 0.1 s, from the code):

| Method | vx after 0.1 s | error |
|---|---|---|
| Euler | 12.727922 | −6.8 × 10⁻² |
| Verlet (implicit drag) | 12.795266 | −1.1 × 10⁻³ |
| RK4 | 12.796335 | +1.2 × 10⁻⁶ |
| exact | 12.796333 | — |

**What this method is *not*.** The standard velocity Verlet is famous because, for
*conservative* systems (no friction, e.g. planets and springs), its energy error stays
bounded instead of drifting over long runs. That property is called being *symplectic*.
**None of that applies here.** Drag removes energy, so there's no conserved energy to
protect. This version is simply a sound **second-order, dissipative** method with
excellent stability (Part 6.5). Don't describe it as symplectic or energy-preserving.

**Check yourself.**
1. Do one Euler step of `dy/dt = −2y` from `y = 1` with `h = 0.1`. Then do one RK4 step.
   Compare both with `e^(−0.2) = 0.818731`.
2. In 4.7, why does `g·h` appear only once in the final `vy` formula, even though `−g`
   appeared in both accelerations?

---

## Part 5 — Line-by-line walkthroughs of the engine

Open `backend/src/simforge/numerics/fixed_step.py` beside this section.

### 5.1 Types and constants: `fixed_step.py:26-43`

<!-- src: backend/src/simforge/numerics/fixed_step.py:26-43 -->
```python
from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
from numpy.typing import NDArray

FloatArray = NDArray[np.float64]
RHS = Callable[[float, FloatArray], FloatArray]
Stepper = Callable[[RHS, float, FloatArray, float], FloatArray]

# Once any state component exceeds this magnitude the run is declared divergent and
# stopped. It is far beyond any physical value in SimForge, and far enough below the
# float64 overflow limit (~1.8e308) that one more step of growth cannot overflow for the
# amplification factors these methods can reach under the API's input bounds.
DIVERGENCE_THRESHOLD = 1e100
```

| Line | Meaning |
|---|---|
| 26 | Lets type hints refer to types defined later in the file, and keeps them cheap at runtime. Boilerplate you'll see in every file. |
| 28-33 | Imports (`math` for the closed forms further down). `Callable` describes "a function with this shape"; `NDArray` describes NumPy arrays. |
| 35 | `FloatArray` is a nickname for "a NumPy array of 64-bit floats". |
| 36 | `RHS`: a function taking `(t: float, state: array)` and returning an array of rates. That's `f` from Part 1.4. |
| 37 | `Stepper`: a function taking `(f, t, state, h)` and returning the **next state**. `euler_step` and `rk4_step` both have exactly this shape, which is what makes them interchangeable. |
| 43 | If any number in the state exceeds `10¹⁰⁰`, the run counts as *diverged* (blown up). Even the most extreme inputs the API allows give positions of only around `10⁷ m` (a `10⁴ m/s` launch with very weak drag). Stopping at `10¹⁰⁰` leaves a huge margin below the float64 maximum, about `1.8 × 10³⁰⁸`, where numbers become `inf`. |

Type hints like `-> FloatArray` **don't change what Python does**. They're checked by
`mypy --strict` in CI and help catch mistakes, such as passing a single number where an
array is expected.

### 5.2 `euler_step`: `fixed_step.py:46-47`

<!-- src: backend/src/simforge/numerics/fixed_step.py:46-47 -->
```python
def euler_step(f: RHS, t: float, y: FloatArray, h: float) -> FloatArray:
    return y + h * f(t, y)
```

| Part | Meaning |
|---|---|
| `f` | the right-hand side (for the projectile, the `f` built by `rhs`) |
| `t` | current time `t_n` |
| `y` | the **whole current state** `(x, y, vx, vy)`. This is the "state vector" meaning of `y` from the name-clash table. |
| `h` | time step |
| `y + h * f(t, y)` | Exactly `y_{n+1} = y_n + h·f(t_n, y_n)`. Because `y` and `f(...)` are NumPy arrays, `+` and `*` act **on every component at once**. This one line updates all four of `x, y, vx, vy`. |

**What if you wrote `y + f(t, y)` (forgetting `h`)?** Every step would behave like a step
of one whole second, whatever `h` is. Smaller `h` means more steps, so the run would
simulate *more* time instead of the same time more accurately, and the error would stop
shrinking as `h` shrinks. That's exactly the behaviour the convergence tests check for.

### 5.3 `rk4_step`: `fixed_step.py:50-55`

<!-- src: backend/src/simforge/numerics/fixed_step.py:50-55 -->
```python
def rk4_step(f: RHS, t: float, y: FloatArray, h: float) -> FloatArray:
    k1 = f(t, y)
    k2 = f(t + 0.5 * h, y + 0.5 * h * k1)
    k3 = f(t + 0.5 * h, y + 0.5 * h * k2)
    k4 = f(t + h, y + h * k3)
    return y + (h / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4)
```

| Line | What it computes | Why it's needed |
|---|---|---|
| 51 | `k1`: slope at the start | Same information Euler uses |
| 52 | `k2`: slope at the midpoint `t + h/2`, at the trial state `y + (h/2)·k1` | Corrects for the slope changing during the step |
| 53 | `k3`: slope at the midpoint again, now using the better slope `k2` to get there | Refines the midpoint estimate |
| 54 | `k4`: slope at the end `t + h`, reached using `k3` | Information about the end of the step |
| 55 | Weighted average `(k1 + 2k2 + 2k3 + k4)/6`, times `h`, added to `y` | The weights make the step match the Taylor series to 4th order (4.6) |

**What if line 53 used `k1` instead of `k2`?** That typo gives a method that still
converges, but at **second** order instead of fourth. Measured in Part 7.4.

**Cost:** four calls to `f` per step, against Euler's one. RK4 is still far cheaper for a
given accuracy. In the default case, RK4 with 87 steps (348 evaluations of `f`) has a
maximum position error of `3.3 × 10⁻⁸ m`. Euler with 1,383 steps (1,383 evaluations) is
still off by `8.0 × 10⁻³ m`, which is 8 mm.

### 5.4 `FixedStepSolution` and `integrate_fixed`: `fixed_step.py:58-89`

<!-- src: backend/src/simforge/numerics/fixed_step.py:58-89 -->
```python
@dataclass(frozen=True, slots=True)
class FixedStepSolution:
    t: FloatArray  # node times, shape (n_completed + 1,)
    y: FloatArray  # states, shape (n_completed + 1, dim)
    diverged: bool  # True if stopped early because the state blew up


def integrate_fixed(
    step: Stepper, f: RHS, y0: FloatArray, t0: float, h: float, n_steps: int
) -> FixedStepSolution:
    """Take ``n_steps`` steps of size ``h`` from (t0, y0) with the given one-step method.

    Node times are computed as t0 + n h (not by repeated addition, which accumulates
    rounding error in t). Stops early, flagging ``diverged``, if the state becomes
    non-finite or exceeds :data:`DIVERGENCE_THRESHOLD`.
    """
    if not h > 0 or n_steps < 1:
        raise ValueError("h must be positive and n_steps >= 1")
    y = np.empty((n_steps + 1, y0.size))
    y[0] = y0
    n_done = 0
    diverged = False
    with np.errstate(over="ignore", invalid="ignore"):
        for n in range(n_steps):
            y_next = step(f, t0 + n * h, y[n], h)
            if not np.all(np.isfinite(y_next)) or np.max(np.abs(y_next)) > DIVERGENCE_THRESHOLD:
                diverged = True
                break
            y[n + 1] = y_next
            n_done = n + 1
    t: FloatArray = t0 + h * np.arange(n_done + 1, dtype=np.float64)
    return FixedStepSolution(t=t, y=y[: n_done + 1], diverged=diverged)
```

This is the **driver**. It doesn't know any numerical method itself; you pass one in as
`step`. That's why the same loop runs Euler, RK4 and Verlet.

| Line | Meaning | Why |
|---|---|---|
| 58-62 | A small immutable record of the result: node times, states (one row per node) and a `diverged` flag. | Bundles the output so callers can't confuse which array is which. |
| 66 | Inputs: `step` (the method), `f` (the physics), `y0` (initial state), `t0` (start time), `h` (step), `n_steps` (how many). | Passing the method in as an argument is the **strategy pattern**: one loop, many interchangeable methods. |
| 74-75 | Rejects `h ≤ 0` or zero steps. `not h > 0` (rather than `h <= 0`) also rejects `NaN`, because every comparison with `NaN` is false. | Fail loudly on nonsense input. |
| 76 | Pre-allocates a table with `n_steps + 1` rows (the start plus one row per step) and one column per state component (4 here). | Faster than growing a list, and the shape is known in advance. |
| 77 | Row 0 is the initial state. | |
| 80 | `np.errstate(...)` temporarily silences NumPy's overflow warnings, inside the `with` block only. | An unstable run *will* overflow. Line 83 handles that explicitly, rather than emitting warnings (which this project's test settings turn into failures). |
| 81-82 | The loop. Each pass computes the next state from the current row. Note `t0 + n * h`. | **Why not `t += h`?** Adding `0.1` ten times in float64 gives `0.9999999999999999`, while `10 * 0.1` gives exactly `1.0`. Multiplying avoids accumulating rounding error in the clock. |
| 83-85 | If any value is `inf`/`NaN` or bigger than `10¹⁰⁰`, mark the run as diverged and **stop**. | Unstable methods grow geometrically. Stopping early keeps every stored number finite, which the API needs because JSON can't represent `inf`. |
| 86-87 | Store the new row and count it. | `n_done` records how far we got, even if we stopped early. |
| 88 | Builds the node times `t0, t0+h, t0+2h, …` in one go. | Same multiply-don't-add reason. |
| 89 | Returns only the rows actually computed (`y[: n_done + 1]` means "rows 0 to n_done"). | A diverged run returns a shorter table. |

### 5.5 Stability functions: `fixed_step.py:98-104`

<!-- src: backend/src/simforge/numerics/fixed_step.py:98-104 -->
```python
def euler_stability(z: float) -> float:
    return 1.0 + z


def rk4_stability(z: float) -> float:
    # RK4 reproduces the Taylor series of e^z up to z^4.
    return 1.0 + z + z**2 / 2.0 + z**3 / 6.0 + z**4 / 24.0
```
These are the factors `R(z)` by which one step multiplies `y` for the test equation
`dy/dt = λy`, with `z = λh`. They're explained properly in Part 6.5. For now, check one:
with `λ = −1` and `h = 0.5`, `rk4_stability(-0.5)` returns `0.606771`, which is exactly
the `y₁` we computed by hand in 4.5.

### 5.6 The Verlet stepper: `integrator_study.py:159-176`

<!-- src: backend/src/simforge/physics/projectile/integrator_study.py:159-176 -->
```python
def verlet_step_factory(setup: ProjectileSetup) -> Stepper:
    """Velocity Verlet with the drag term solved implicitly (exact for linear drag)."""
    k, g = setup.k, setup.gravity

    def step(_f: RHS, _t: float, s: FloatArray, h: float) -> FloatArray:
        x, y, vx, vy = s
        ax, ay = -k * vx, -g - k * vy
        denom = 1.0 + 0.5 * k * h
        return np.array(
            [
                x + h * vx + 0.5 * h * h * ax,
                y + h * vy + 0.5 * h * h * ay,
                (1.0 - 0.5 * k * h) * vx / denom,
                ((1.0 - 0.5 * k * h) * vy - g * h) / denom,
            ]
        )

    return step
```

| Line | Meaning | Link to 4.7 |
|---|---|---|
| 159 | A factory that returns a `Stepper`, so Verlet plugs into the same `integrate_fixed` loop as Euler and RK4. | |
| 161 | Captures `k` and `g`. | |
| 163 | Same signature as `euler_step`, but `_f` and `_t` are **ignored**: this stepper has the physics built in, because its formula came from solving the linear-drag equations by hand. | Specific to linear drag |
| 164 | Unpacks the state into named variables, for readability. Here `y` is the **height**. | |
| 165 | Start-of-step accelerations `a_n = (−k·vx, −g − k·vy)`. | `a_n` |
| 166 | `1 + kh/2`, the denominator from solving the implicit equation. | the rearranged equation |
| 169-170 | `x + h·vx + ½h²·ax`: the "suvat" position step. | position update |
| 171 | `vx·(1 − kh/2)/(1 + kh/2)` | horizontal velocity formula |
| 172 | `[vy·(1 − kh/2) − g·h]/(1 + kh/2)` | vertical velocity formula |

### 5.7 Choosing the method and the number of steps: `integrator_study.py:179-208`

<!-- src: backend/src/simforge/physics/projectile/integrator_study.py:179-208 -->
```python
def initial_state(setup: ProjectileSetup) -> FloatArray:
    return np.array([0.0, setup.launch_height, setup.vx0, setup.vy0])


def _stepper(setup: ProjectileSetup, method: MethodName) -> Stepper:
    # Looked up in this module's namespace at call time, so a test can plant a mutant.
    if method == "euler":
        return euler_step
    if method == "rk4":
        return rk4_step
    return verlet_step_factory(setup)


def integrate(
    setup: ProjectileSetup, method: MethodName, h: float, n_steps: int
) -> FixedStepSolution:
    return integrate_fixed(
        _stepper(setup, method), rhs(setup), initial_state(setup), 0.0, h, n_steps
    )


# --- The study ---------------------------------------------------------------------------


def steps_for(horizon: float, dt: float) -> int:
    """Number of steps so that N h = horizon exactly with h <= dt * (1 + 1e-12).

    The small tolerance stops T/dt = 29.000000000001 (rounding noise) becoming 30 steps.
    """
    return max(1, math.ceil(horizon / dt * (1.0 - 1e-12)))
```

| Line | Meaning |
|---|---|
| 179-180 | The starting state `(0, h₀, vx0, vy0)`: launched from `x = 0` at height `h₀`. |
| 183-189 | **`_stepper`** picks the stepper by name. Euler and RK4 are the shared functions from 5.4; anything else is Verlet, built by `verlet_step_factory`. The names `euler_step` and `rk4_step` are looked up when the function runs, so a test can swap in a deliberately wrong stepper (a "planted mutant") and check that the study notices. |
| 192-197 | Runs the generic driver from 5.4 with the projectile's `f` and initial state, starting at `t = 0`. |
| 203-208 | **`steps_for`.** The user asks for a step `dt`, but `T/dt` is rarely a whole number. So the code takes `N = ⌈T/dt⌉` steps (round **up**) and uses the slightly smaller `h = T/N`. Every run then ends *exactly* at `T`. |

**Worked example of `steps_for`.** For the default case, `T = 2.160642 s` and you request
`dt = 0.025 s`:
```
T/dt = 86.43   →   N = ⌈86.43⌉ = 87   →   h = 2.160642/87 = 0.024835 s   (≤ 0.025 ✓)
```
That's why the study's step sizes aren't exact halves of each other: 0.09821, 0.04911,
0.02483 and so on. The convergence fit uses the **effective** `h`, not the requested `dt`.

**Why the `(1 − 1e-12)` tolerance?** Rounding can push a whole number *just above* itself.
For example, `0.27 / 0.03` gives `9.000000000000002` in float64. A plain `ceil` would take
**10** steps instead of 9. Shaving off a part in `10¹²` absorbs that noise.

### 5.8 One run, measured: the shared driver `numerics/workbench.py`

Since roadmap 2.4 the projectile study no longer measures runs itself. It describes its
problem to the shared **workbench** driver (`_problem`, `integrator_study.py:295-315`): the
right-hand side, the start state, the horizon `T`, the exact solution, two error groups
(position = components x, y; velocity = vx, vy, each with its scale) and its own exclusion
rule. The oscillator study (Part 9) uses the same driver. The key lines of one run:

<!-- src: backend/src/simforge/numerics/workbench.py:68-87 -->
```python
    n = max(1, math.ceil(problem.horizon / dt * (1.0 - 1e-12)))
    h = problem.horizon / n
    sol = integrate_fixed(step, problem.rhs, problem.y0, problem.t0, h, n)
    names = [g.name for g in problem.groups]
    floors = {g.name: roundoff_safety * n * EPS * g.scale for g in problem.groups}
    max_err: dict[str, float | None] = dict.fromkeys(names)
    final_err: dict[str, float | None] = dict.fromkeys(names)
    if not sol.diverged:
        diff = sol.y - problem.exact(sol.t)
        for g in problem.groups:
            d = diff[:, list(g.components)]
            d = d if g.weights is None else d * np.asarray(g.weights)
            # hypot for two components: no overflow/underflow in the squares
            err = np.hypot(d[:, 0], d[:, 1]) if d.shape[1] == 2 else np.linalg.norm(d, axis=1)
            max_err[g.name], final_err[g.name] = float(err.max()), float(err[-1])

    reason = "diverged" if sol.diverged else problem.exclusion(method, h, n)
    above = {k: (e := max_err[k]) is not None and e > floors[k] for k in names}
    if reason is None and not any(above.values()):
        reason = "error below round-off floor"
```

| Line(s) | Meaning |
|---|---|
| 68-70 | Number of steps, effective step size, and the run itself (the same `steps_for` rule as 5.7). |
| 72 | The **round-off floor** per group: errors below `100 × N × ε × scale` can't be trusted as truncation error (6.4). The scales are the largest `\|position\|` and `\|velocity\|` of the exact solution. |
| 73-74 | Placeholders: a diverged run has no errors to report. JSON can't send `inf`, so these stay `None`. |
| 76 | The **exact solution at the very same times** as the numerical nodes, subtracted node by node. This is the ruler. |
| 77-82 | For each group, the error at every node is the length of the difference vector (`np.hypot` for two components, which never overflows when squaring), then the **maximum** over all nodes and the error at the **final** node are kept. |
| 84 | Asks the model's rule (for the projectile, `_exclusion_reason`, lines 281-292) whether the run is diverged, unstable or not in the asymptotic regime. `None` means "no objection". |
| 85-87 | A run enters a group's fit only if there's no objection **and** that group's error is above the round-off floor; if neither error is, that becomes the reason. |

The rule in `_exclusion_reason`, in plain words. A run is rejected if it:
1. **diverged**; or
2. is **not linearly stable**; or
3. has **`kh > 0.2`** (step too large relative to the drag time); or
4. has **`h/T > 1/20`** (fewer than 20 steps across the flight).

Rules 3 and 4 keep only runs in the **asymptotic regime**, where the leading error term
`C·hᵖ` dominates the smaller terms. They were fixed *before* looking at results
(the constants `MAX_KH_FOR_FIT` and `MAX_H_OVER_T_FOR_FIT` near the top of the file).

### 5.9 The whole study: `run_study`, `integrator_study.py:470` onwards (key lines)

<!-- src: backend/src/simforge/physics/projectile/integrator_study.py:481-503 -->
```python
    if setup.k <= 0:
        raise ValueError("The integrator study requires nonzero drag (k > 0)")
    if horizon is None:
        horizon = analytical.flight_time(setup)
    t_ref = np.linspace(0.0, horizon, 1001)
    x_ref, y_ref, vx_ref, vy_ref = analytical.state(setup, t_ref)
    pos_scale = float(np.max(np.hypot(x_ref, y_ref)))
    vel_scale = float(np.max(np.hypot(vx_ref, vy_ref)))

    problem = _problem(setup, horizon, pos_scale, vel_scale)
    identity_scale = vel_scale + setup.k * pos_scale + setup.gravity * horizon  # V
    steppers: dict[str, Stepper] = {m: _stepper(setup, m) for m in methods}
    studies: list[MethodStudy] = []
    for method, conv in zip(methods, run_convergence(problem, steppers, dt_values), strict=True):
        runs = [_run_result(method, setup.k, r) for r in conv.runs]
        events = [_event_run(setup, method, r.n_steps, horizon) for r in runs]
        trajectory = None
        for r in runs:  # coarsest first
            if r.stability == "stable" and not r.diverged:
                sol = integrate(setup, method, r.h, r.n_steps)
                idx = _downsample(len(sol.t), max_plot_points)
                trajectory = (sol.y[idx, 0], sol.y[idx, 1], r.h)
                break
```

| Line(s) | Meaning |
|---|---|
| 481-482 | Refuses vacuum (`k = 0`). With no drag, the exact solution is a parabola, which RK4 and Verlet reproduce *exactly*, so there's no error to measure (Part 7.5). |
| 483-484 | **Horizon `T`**: every order run integrates over `[0, T]`, the exact flight time (computed here unless the caller, which already needed it for the step limits, passes it in). |
| 485-488 | Samples the exact solution at 1,001 times to find the largest position (`12.51 m`) and speed (`20 m/s`) in the default case. These scales feed the round-off floor. |
| 490-492 | Builds the problem for the driver, the scale `V` for the velocity-position identity check, and one stepper per method. |
| 494 | `run_convergence` runs every requested `dt` for each method, **coarsest first**, and fits the orders using only runs that passed the rule (`fit_order` returns `None` if fewer than 3 qualify). |
| 495 | Turns each generic run back into the projectile's `RunResult` (adding `kh` and the stability class). |
| 496 | One **event run** per order run, which locates the landing between steps (slice 4 of roadmap 2.4; `SCIENTIFIC_VALIDATION.md` has the results). |
| 497-503 | Re-runs the coarsest stable run to plot its trajectory. |

### 5.10 Estimating the order: `numerics/convergence.py`

<!-- src: backend/src/simforge/numerics/convergence.py:33-68 -->
```python
def local_orders(h: Sequence[float], e: Sequence[float]) -> list[float | None]:
    """Orders between consecutive (h, e) pairs; None where undefined (zero error or equal h)."""
    out: list[float | None] = []
    for (h1, e1), (h2, e2) in zip(
        zip(h, e, strict=True), zip(h[1:], e[1:], strict=True), strict=False
    ):
        if e1 > 0 and e2 > 0 and h1 != h2:
            out.append(float(np.log(e1 / e2) / np.log(h1 / h2)))
        else:
            out.append(None)
    return out


def fit_order(h: Sequence[float], e: Sequence[float]) -> OrderFit | None:
    """Least-squares fit of log10 e = log10 C + p log10 h.

    Returns None if fewer than :data:`MIN_FIT_POINTS` distinct, positive points are given;
    choosing *which* points belong in the fit is the caller's responsibility.
    """
    pts = sorted({(float(hi), float(ei)) for hi, ei in zip(h, e, strict=True) if hi > 0 and ei > 0})
    if len({hi for hi, _ in pts}) < MIN_FIT_POINTS:
        return None
    x = np.log10([hi for hi, _ in pts])
    y = np.log10([ei for _, ei in pts])
    slope, intercept = np.polyfit(x, y, 1)
    residual = y - (slope * x + intercept)
    ss_tot = float(np.sum((y - y.mean()) ** 2))
    r_squared = 1.0 - float(np.sum(residual**2)) / ss_tot if ss_tot > 0 else 1.0
    return OrderFit(
        order=float(slope),
        log10_constant=float(intercept),
        r_squared=r_squared,
        n_points=len(pts),
        h_min=pts[0][0],
        h_max=pts[-1][0],
    )
```

| Line(s) | Meaning |
|---|---|
| 36-38 | Pairs each `(h, e)` with the *next* one: `zip(h, e)` makes (step, error) pairs, and zipping that with the same list shifted by one gives neighbouring pairs. |
| 39-40 | The **local order** between neighbours: `log(e₁/e₂)/log(h₁/h₂)`. That's the two-point slope on a log-log plot (6.2). It uses natural log, but any base gives the same ratio. |
| 41-42 | Undefined when an error is zero (`log 0` is `−∞`) or two steps are equal (division by `log 1 = 0`). Returns `None` rather than a fake number. |
| 52 | Cleans the input: drops non-positive values, removes duplicate points (`{...}` is a *set*) and sorts by `h`. |
| 53-54 | **The "never from one pair" rule:** fewer than 3 distinct step sizes means no order is claimed (`MIN_FIT_POINTS = 3`, line 20). |
| 55-56 | Takes base-10 logs of `h` and `e`. |
| 57 | `np.polyfit(x, y, 1)` fits the **best straight line** (degree 1) through the points by *least squares*. It chooses the line that minimises the sum of squared vertical distances. Its slope is the order `p`. |
| 58-60 | **R²**, a measure of how straight the points are: 1 means perfectly on the line. R² = 1 − (squared residuals)/(total squared spread). |
| 61-68 | Packages the order, the intercept (`log₁₀ C`), R², the number of points and the step range used. |

---

## Part 6 — Convergence, error, stability and the invariant

### 6.1 Convergence order, precisely **[Beyond IB, built on IB logs]**

**Definition.** A method has **order `p`** if, for small enough `h`, its global error at a
fixed time behaves like
```
e(h) ≈ C · hᵖ          (C is a constant that depends on the problem, not on h)
```
**What halving `h` does.** `e(h/2) ≈ C (h/2)ᵖ = e(h) / 2ᵖ`. Start from an error of
`10⁻²` and halve `h` three times:

| Order p | Halving divides the error by | Error after 3 halvings |
|---|---|---|
| 1 (Euler) | 2 | 1.25 × 10⁻³ |
| 2 (Verlet) | 4 | 1.56 × 10⁻⁴ |
| 4 (RK4) | 16 | 2.44 × 10⁻⁶ |

Higher order means *much* faster improvement for the same extra work.

**Convergence** itself just means `e(h) → 0` as `h → 0`. The order tells you *how fast*.

### 6.2 Reading the order off a log-log plot, by hand

#### Two points: the local order
Take Euler's rows `N = 22` and `N = 44` from the default study (real output):

| N | h (s) | max position error (m) |
|---|---|---|
| 22 | 0.09821 | 0.52422 |
| 44 | 0.04911 | 0.25650 |

```
slope = log₁₀(e₁/e₂) / log₁₀(h₁/h₂)
      = log₁₀(0.52422/0.25650) / log₁₀(0.09821/0.04911)
      = log₁₀(2.0437) / log₁₀(1.9998)
      = 0.31042 / 0.30103
      = 1.031
```
That's the "local order" the code reports for this pair (`local_orders`, 5.10).

#### Three points: least squares (the same regression your GDC does)
Three Verlet rows (`N = 22, 44, 87`):

| h (s) | e (m) | X = log₁₀ h | Y = log₁₀ e |
|---|---|---|---|
| 0.098211 | 5.3780 × 10⁻² | −1.00784 | −1.26938 |
| 0.049106 | 1.3443 × 10⁻² | −1.30887 | −1.87150 |
| 0.024835 | 3.4384 × 10⁻³ | −1.60494 | −2.46364 |

The least-squares slope is
```
slope = Σ (X − X̄)(Y − Ȳ) / Σ (X − X̄)²
```
With `X̄ = −1.30722` and `Ȳ = −1.86818`:
```
numerator   = 0.356554
denominator = 0.178266
slope       = 0.356554 / 0.178266 = 2.0001
```
`fit_order` gives `2.0001196…` for these three points, the same answer. In the app, the
dotted reference lines on the convergence plot have the *theoretical* slope, so you can
compare by eye.

### 6.3 SimForge's reported orders, and why they're not exactly 1, 4 and 2

Default case: `v₀ = 20 m/s`, `45°`, `m = 1 kg`, `b = 1 kg/s`, so `k = 1 s⁻¹` and
`T = 2.1606 s`. The requested steps are 0.2 s halved seven times.

| Method | Theory | Fitted order | Points in fit | Local orders, coarse → fine (the first uses the excluded coarsest run) |
|---|---|---|---|---|
| Euler | 1 | **1.009** | 7 | 1.066, 1.031, 1.015, 1.008, 1.004, 1.002, 1.001 |
| RK4 | 4 | **4.027** | 5 | 4.119, 4.059, 4.030, 4.015, 4.008 (then 4.003, 4.007 outside the fit) |
| Verlet (implicit drag) | 2 | **2.000** | 7 | 2.001, then 2.000 throughout |

**What the numbers mean.** Euler's error falls in proportion to `h^1.009`, which is
practically first order. Its *size* matters too: at `h = 0.098 s`, Euler is wrong by
**52 cm** on a 12.5 m flight, while RK4 is wrong by **8.6 µm** at the same step.

**Why measured ≠ theoretical. Three possible reasons:**

1. **Higher-order terms haven't died away yet** (the main effect here, as the local orders
   show). The error is really `C₁hᵖ + C₂hᵖ⁺¹ + …`. In this problem the extra terms have the
   same sign as the leading one, so at larger `h` they add to the error and make the
   apparent slope slightly too steep. With the opposite sign, the slope would come out too
   shallow instead. As `h` shrinks they fade, and the local orders
   march towards the theory (Euler: 1.066 → 1.001). The fit averages over the whole
   range, so it lands a little above the theoretical value. The local orders are the
   better evidence that the asymptotic regime has been reached.
2. **Round-off at the smallest steps** would bend the line *flat* and drag the fitted
   order *down*. The round-off floor (6.4) excludes those points, so this effect is
   kept out.
3. **The error measure is a maximum over nodes**, and the time at which the maximum
   occurs can shift slightly as `h` changes. This could nudge the slope a little. It
   hasn't been measured separately, so treat it as a possibility, not a finding.

So "4.027" is **evidence consistent with fourth order**, measured on this problem. It isn't
a proof, and a different problem would give a slightly different number.

**Why theory applies at all.** The order statements assume the exact solution is smooth
(it is: exponentials and polynomials can be differentiated forever) and that the method
is stable at the chosen `h` (6.5).

### 6.4 The round-off floor

When `N` steps each add a rounding error of about `ε × (size of the numbers)`, the
accumulated round-off is *at most* roughly `N · ε · scale`. The code multiplies by a
safety factor of 100 (`integrator_study.py:93`, applied in `numerics/workbench.py:72`):
```
floor = 100 × N × ε × scale
```
**Worked example.** RK4 with `N = 692` and position scale `12.512 m`:
```
floor = 100 × 692 × 2.22×10⁻¹⁶ × 12.512 = 1.92 × 10⁻¹⁰ m
```
RK4's measured error at that step is `8.13 × 10⁻¹²` m, *below* the floor, so the run is
excluded from the fit. **But notice:** its local order (4.003) is still clean. The floor
is **deliberately conservative**: it throws away some trustworthy points, in exchange for
never trusting an untrustworthy one. Real round-off usually grows more like `√N`
(random-walk) than `N`, but that is a typical behaviour, not a guarantee. The worst-case
`N` was chosen so the rule can be justified *before* seeing the data.

### 6.5 Stability and the amplification factor **[Beyond IB]**

**Intuition.** Every step makes a small error. Stability asks what the method does to an
error *at later steps*: shrink it, keep it, or blow it up?

**Derivation with Euler.** Take the horizontal velocity equation `dvx/dt = −k·vx`. One
Euler step:
```
vx_{n+1} = vx_n + h·(−k·vx_n) = (1 − kh) · vx_n
```
Every step *multiplies* the velocity by the same number, `R = 1 − kh`. After `n` steps:
```
vx_n = vx_0 · Rⁿ
```
`R` is the **amplification factor**. The exact solution multiplies by `e^(−kh)` per step,
which is always between 0 and 1. The method keeps errors from growing only if
`|R| ≤ 1`. Otherwise `Rⁿ` grows without limit. For Euler:
```
|1 − kh| ≤ 1   ⇔   −1 ≤ 1 − kh ≤ 1   ⇔   0 ≤ kh ≤ 2
```
So **Euler is stable only for `kh ≤ 2`**, i.e. `h ≤ 2/k`. In general, `R(z)` with
`z = −kh` is the method's **stability function** (`fixed_step.py:98-104`,
`integrator_study.py:115-116`).

**Amplification factors from the code** (`amplification_factor(method, kh)`):

| kh | Euler `1 − kh` | RK4 | Verlet `(1 − kh/2)/(1 + kh/2)` | exact `e^(−kh)` |
|---|---|---|---|---|
| 0.1 | 0.9000 | 0.9048 | 0.9048 | 0.9048 |
| 0.5 | 0.5000 | 0.6068 | 0.6000 | 0.6065 |
| 1.0 | 0.0000 | 0.3750 | 0.3333 | 0.3679 |
| 1.5 | −0.5000 | 0.2734 | 0.1429 | 0.2231 |
| 1.9 | −0.9000 | 0.3048 | 0.0256 | 0.1496 |
| 2.0 | **−1.0000** (boundary) | 0.3333 | 0.0000 | 0.1353 |
| 2.5 | **−1.5000** (unstable) | 0.6484 | −0.1111 | 0.0821 |
| 2.9 | −1.9000 | **1.1872** (unstable) | −0.1837 | 0.0550 |
| 10 | −9.0000 | 291.0 | −0.6667 | 0.0000454 |

**Reading the three methods:**
- **Euler** fails by `R` going below `−1`, so an unstable Euler run *flips sign every
  step* while growing.
- **RK4** is different. On the negative real axis its `R` dips to a minimum of about
  `0.2704` (near `kh ≈ 1.596`) and then climbs back up through **`+1`** at
  `kh ≈ 2.7853`. Beyond that, errors grow **without** flipping sign. The code finds this
  boundary by solving `R(z) − 1 = 0` numerically (`integrator_study.py:104-112`) instead of
  typing it in. An early draft assumed the boundary was at `R = −1`, as for Euler. The
  root-finder found no root there and crashed, which exposed the wrong assumption.
- **Verlet (implicit drag)**: the top of the fraction, `|1 − kh/2|`, is always smaller
  than the bottom, `1 + kh/2`, so `|R| < 1` for **every** `kh > 0`. It never blows up.

**And position?** The position equation `dx/dt = vx` has no term that pulls `x` back
towards anything (there's no "`−k·x`"). In stability language, its rate is 0, and
`R(0) = 1`: an error in position is carried forward unchanged. It is neither damped nor
amplified. (Formally, 0 and `−k` are the *eigenvalues* of this linear system, which is the
word you'll see in the code's docstring at `integrator_study.py:14`.)

**When does stability matter for the projectile?** Only with strong drag. Default
`k = 1 s⁻¹`: Euler needs `h ≤ 2 s`, which is far above the steps used. With
`b = 50 kg/s` and `m = 1 kg`, `k = 50 s⁻¹`, and Euler needs `h ≤ 0.04 s`.

**In the code** (`integrator_study.py:135-144`):

<!-- src: backend/src/simforge/physics/projectile/integrator_study.py:135-144 -->
```python
def amplification_factor(method: MethodName, kh: float) -> float:
    """R(-kh): factor by which one step multiplies a velocity perturbation."""
    return _STABILITY_FUNCTIONS[method](-kh)


def classify_stability(method: MethodName, kh: float) -> StabilityClass:
    r = abs(amplification_factor(method, kh))
    if math.isclose(r, 1.0, rel_tol=1e-12, abs_tol=0.0):
        return "marginal"
    return "stable" if r < 1.0 else "unstable"
```

| Line | Meaning |
|---|---|
| 135-137 | Looks up the method's stability function in a dictionary (line 132) and evaluates it at `z = −kh`. |
| 141 | Takes `\|R\|`. Only the size decides growth. |
| 142-143 | Exactly `\|R\| = 1` is **marginal**: the error neither grows nor shrinks. `math.isclose` is used because floating-point arithmetic rarely hits exactly 1. |
| 144 | Below 1 is stable, above 1 is unstable. |

### 6.6 Stable is not the same as accurate

Stability only promises that errors *won't explode*. It says nothing about whether the
answer is *right*. Three examples, all from the table above:

1. **Euler at `kh = 1`:** `R = 0`. After one step the velocity is **exactly zero**. The
   true factor is `0.368`. It's stable, and completely wrong.
2. **Euler at `kh = 1.5`,** on `dy/dt = −y` with `h = 1.5`:
   `1, −0.5, 0.25, −0.125, 0.0625, …`. It decays (stable), but **flips sign every step**.
   For the projectile, the ball would move backwards and forwards horizontally. The true
   velocity never changes sign.
3. **Verlet at `kh = 10`:** `R = −0.667`, while the truth is `0.0000454`. It's stable at
   *any* step, yet here it is wildly inaccurate and oscillating.

**Rule of thumb:** stability is *necessary* for a useful answer, but not *sufficient*.
Accuracy needs `kh` small *and* `h` small compared with the flight. That's exactly what
the fit rule's `kh ≤ 0.2` and `h ≤ T/20` require.

### 6.7 The linear invariant: `v + k·r + g·t·ŷ = constant` **[IB core calculus + Beyond IB]**

**Notation.** `v = (vx, vy)` is velocity, `r = (x, y)` is position, `k = b/m`, `g` is
gravity, `t` is time, and `ŷ = (0, 1)` is the upward unit vector.

**Where it comes from.** Differentiate `v + k·r` using the model's equations
(`dv/dt = −gŷ − kv` and `dr/dt = v`):
```
d/dt (v + k·r) = dv/dt + k·dr/dt
               = (−g ŷ − k v) + k v
               = −g ŷ                        (the drag terms cancel exactly)
```
So `v + k·r` changes at the **constant** rate `−gŷ`, which means adding `g·t·ŷ` gives
something that never changes:
```
I = v + k·r + g·t·ŷ = constant = v₀ + k·r₀       (its value at t = 0)
```
In components, for the default launch (`r₀ = (0, 0)`):
```
I_x = vx + k·x           = vx0 = 14.142
I_y = vy + k·y + g·t     = vy0 = 14.142
```
**Check with the exact solution at `t = 1 s`** (numbers from 3.7):
```
I_x = 5.20260 + 1 × 8.93953                  = 14.14214  ✓
I_y = −0.99638 + 1 × 5.33187 + 9.80665 × 1   = 14.14214  ✓
```
**Physical reading.** Drag changes the velocity at the rate `−k·v`. Since
`k·v = k·dr/dt`, the total velocity change caused by drag up to any time is `−k ×` the
**displacement** so far. Adding `k·r` back "refunds" exactly what drag took. What's left is
gravity's steady `−g·t·ŷ`.

**Why Euler and RK4 preserve it exactly.** Write `L(s) = v + k·r` for any state `s`.
The calculation above shows that `L(f(t, s)) = −gŷ` for **every** state. This is just
a linear combination of the components of `f`. Now:
- **Euler:** `L(s_{n+1}) = L(s_n + h·f) = L(s_n) + h·L(f) = L(s_n) − g·h·ŷ`. That's
  exactly the change the true solution has over a time `h`.
- **RK4:** each stage `k_i` is a value of `f`, so each has `L(k_i) = −gŷ`. Then
  `L(s_{n+1}) = L(s_n) + (h/6)(1 + 2 + 2 + 1)·(−gŷ) = L(s_n) − g·h·ŷ`, because the weights
  sum to 6/6 = 1.

The same argument works for **every** Runge–Kutta method, since their weights always sum
to 1. (This is the "linearity" of `L` at work: `L(a + b) = L(a) + L(b)`.)

**Consequence for the errors.** Both the numerical and exact solutions have the same `I`.
Subtract them:
```
(v_num − v_exact) + k·(r_num − r_exact) = 0     ⇒     δv = −k·δr     ⇒     |δv| = k·|δr|
```
The velocity error is *exactly* `k` times the position error, at every node. You saw it in
4.4: Euler's `vx` error was `−0.06841` and its `x` error `+0.06841`, with `k = 1`.

**Measured** (`b = 0.7 kg/s`, `h = 0.05 s`, 40 steps):

| Method | `I` at t = 0 | `I` at t = 2 s | final `\|δr\|` (m) | final `\|δv\|` (m/s) | `\|δv\|/(k\|δr\|)` |
|---|---|---|---|---|---|
| Euler | (14.14214, 14.14214) | (14.14214, 14.14214) | 0.27496 | 0.19247 | 1.0000000000000013 |
| RK4 | (14.14214, 14.14214) | (14.14214, 14.14214) | 2.0 × 10⁻⁷ | 1.4 × 10⁻⁷ | 1.00000002 (round-off) |
| Verlet | (14.14214, 14.14214) | (14.13887, 14.13564) | 0.0088 | 0.0011 | 0.18 |

**Why this matters.** For Euler and RK4, the velocity error carries **no new
information**. It is fully determined by the position error. So their "velocity
convergence order" is just the position order again. Counting it as a second, independent
confirmation would be double-counting evidence. Verlet's position update doesn't preserve
`I` (its `I` drifts), so *its* velocity order really is independent evidence. This
explains why `test_runge_kutta_methods_preserve_linear_invariant` and
`test_verlet_does_not_preserve_linear_invariant` both exist.

**Check yourself.**
1. Using one Euler step from 4.4, compute `I_x = vx + k·x` before and after the step.
2. Why must the RK4 weights sum to 1 for the argument above to work? What would happen
   to `I` if they summed to 1.1?

---

## Part 7 — Tests as scientific evidence

### 7.1 Four kinds of test, and what each can catch

| Kind | Question it asks | SimForge example (file → test) |
|---|---|---|
| **Expected value** | Does the code reproduce a number known from somewhere else? | `tests/physics/test_projectile_analytical.py` → `test_vacuum_range_and_height_match_textbook` (range = `v²sin2θ/g`) |
| **Invariant / property** | Does a relationship that *must* hold, hold? | `tests/physics/test_projectile_integrators.py` → `test_runge_kutta_methods_preserve_linear_invariant` |
| **Convergence / order** | Does the error shrink at the *rate* theory predicts? | `test_fitted_order_matches_theory` (same file) |
| **Exact discrete behaviour** | Does each step do *exactly* what the algorithm's formula says? | `test_horizontal_velocity_follows_exact_discrete_solution` (same file) |

**Expected value versus invariant.** An expected-value test checks one answer for one
input. An invariant holds for *every* input and *every* time, so one test checks a whole
family of behaviours. It can also be checked on approximate results: Euler's answer is
wrong, yet it still conserves `I` exactly. "Is `I` constant?" is therefore a meaningful
test of Euler. "Is the answer equal to the exact one?" is not.

### 7.2 The strongest integrator test: the exact discrete solution

<!-- src: backend/tests/physics/test_projectile_integrators.py:56-67 -->
```python
@pytest.mark.parametrize("method", ["euler", "rk4", "verlet"])
@pytest.mark.parametrize("kh", [0.05, 0.5, 1.9, 2.5, 3.0, 10.0])
def test_horizontal_velocity_follows_exact_discrete_solution(
    method: study.MethodName, kh: float
) -> None:
    """vx' = -k vx is linear and homogeneous, so every scheme gives vx_n = vx0 R(-kh)^n
    exactly. This tests the implementations inside *and* beyond their stability limits."""
    s = setup(b=2.0)
    n = 30
    sol = study.integrate(s, method, kh / s.k, n)
    expected = s.vx0 * study.amplification_factor(method, kh) ** np.arange(n + 1)
    np.testing.assert_allclose(sol.y[:, 2], expected, rtol=1e-12, atol=1e-300)
```

| Line | Meaning |
|---|---|
| 56-57 | `@pytest.mark.parametrize` runs the test once for **every combination** of method and `kh`: 3 × 6 = 18 tests from one function. Notice that `kh` includes *unstable* values (2.5, 3.0, 10). |
| 63 | A setup with `b = 2 kg/s` and `m = 1 kg`, so `k = 2 s⁻¹`. This `setup()` helper's `h` argument would be *launch height*, but it's not used here. |
| 65 | Integrates 30 steps with `h = kh/k`, which makes `k × h` exactly the requested `kh`. |
| 66 | The prediction from 6.5: `vx_n = vx0 · Rⁿ`. `np.arange(n + 1)` is `[0, 1, …, 30]`, so this builds all 31 expected values at once. |
| 67 | Checks every node agrees to a relative tolerance of `10⁻¹²`, about 12 significant figures. |

**Why it's so strong.** It doesn't say "the error is small". It says "the code does
*precisely* what this algorithm does, to 12 digits", including at step sizes where the
answer is physically garbage. Any wrong coefficient or sign in the velocity update breaks
it. Its weakness: it only checks the *velocity* update. Position is covered by the
convergence and invariant tests.

### 7.3 The convergence test

<!-- src: backend/tests/physics/test_projectile_integrators.py:101-120 -->
```python
@pytest.mark.parametrize("case", CASES)
@pytest.mark.parametrize(("method", "order"), [("euler", 1), ("rk4", 4), ("verlet", 2)])
def test_fitted_order_matches_theory(case: str, method: study.MethodName, order: int) -> None:
    m = study.run_study(setup(**CASES[case]), HALVING, [method]).methods[0]
    fit = m.position_fit
    assert fit is not None, "fit rule left too few points"
    # Never claim an order from fewer points than the documented rule allows. (With weak
    # drag, RK4's errors reach the round-off floor early, so some cases have only 3.)
    assert fit.n_points >= MIN_FIT_POINTS
    assert fit.order == pytest.approx(order, abs=0.1)
    assert fit.r_squared > 0.999
    # Every local order inside the fit range must already be close to the theory: this
    # guards against a good overall slope hiding a pre-asymptotic trend.
    fitted_pairs = [
        p
        for p, coarse, fine in zip(m.position_local_orders, m.runs, m.runs[1:], strict=False)
        if coarse.in_position_fit and fine.in_position_fit
    ]
    assert len(fitted_pairs) >= MIN_FIT_POINTS - 1
    assert all(p is not None and abs(p - order) < 0.15 for p in fitted_pairs)
```

| Line | Meaning |
|---|---|
| 101-102 | 3 parameter sets (`CASES`, lines 94-98) × 3 methods = 9 tests. Three different physical situations reduce the chance that one lucky case hides a bug. |
| 104 | Runs a full study with step sizes 0.2 s halved seven times (`HALVING`, line 20). |
| 106 | A fit must exist. If the fit rule rejected everything, that's a failure, not a pass. |
| 109 | At least 3 points: the "never from one pair" rule. |
| 110 | The fitted order is within ±0.1 of theory. |
| 111 | The points really lie on a line (R² > 0.999), so this isn't a slope through scattered points. |
| 114-120 | Every local order between neighbouring *fitted* points is within ±0.15 of theory. A good overall slope can hide a curving trend. This catches that. |

### 7.4 How a bug can pass a weak test and fail a strong one

Imagine two plausible-looking mistakes in `rk4_step`. I wrote them in a **standalone
script** (not in the repository) and ran them on the default projectile.

- **Bug A, "equal weights":** `y + h*(k1 + k2 + k3 + k4)/4` instead of the 1-2-2-1/6
  average.
- **Bug B, "typo in k3":** line 49 uses `k1` instead of `k2`.

| Implementation | max position error at h = 0.098 s | Fitted order | Deviation from RK4's exact discrete solution (kh = 0.5) |
|---|---|---|---|
| Correct RK4 | 8.6 × 10⁻⁶ m | 4.03 | < 10⁻¹² (test passes) |
| Bug A | 2.0 × 10⁻³ m | **2.00** | **6.2 %** |
| Bug B | 8.6 × 10⁻³ m | **2.02** | **47 %** |

Now consider two **weak tests** someone might write:
- *"The error at `h ≈ 0.1 s` is below 1 cm."* Both bugs pass (2 mm and 9 mm).
- *"The error gets smaller when `h` gets smaller."* Both bugs pass: they still converge,
  just at second order instead of fourth.

The **strong tests** catch both: the order test (expects 4 ± 0.1, gets 2.0) and the exact
discrete-solution test (expects agreement to 10⁻¹², gets 6% and 47%).

**The lesson.** "Small error" and "converges" are much weaker claims than "converges at
the *right rate*" and "does *exactly* what the algorithm specifies". A buggy fourth-order
method is often a perfectly good second-order method, which is why superficial checks
don't notice.

### 7.5 Traps the test design avoids

- **A reference that's too easy.** In a vacuum, the exact trajectory is a parabola, and
  any method of order 2 or higher reproduces it *exactly* (apart from round-off). I
  measured this with the standalone script from 7.4 (`h = 0.1 s`, 28 steps, vacuum):
  correct RK4, Bug A and Bug B **all** had maximum position errors of about `1 × 10⁻¹⁴ m`.
  Euler, being first order, was off by `1.37 m`. So a vacuum test can't tell a correct
  RK4 from a broken one. That's why the study refuses `b = 0` (`integrator_study.py:481-482`,
  and with a clear message at `integrator_schemas.py:40-46`).
- **Double-counted evidence.** Because of the invariant (6.7), Euler's and RK4's velocity
  orders repeat their position orders. Only Verlet's velocity order is independent
  (`test_verlet_velocity_converges_at_second_order_independently`).
- **Trusting the ruler blindly.** The exact solution is tested first against *independent*
  sources: textbook vacuum formulas, a 50-digit evaluation, the Lambert-W closed form, the
  terminal-velocity limit, and a finite-difference check that it satisfies the ODEs
  (`test_closed_form_satisfies_equations_of_motion`).

### 7.6 What the tests prove, and what they don't

**They demonstrate:**
- The code implements Euler, RK4 and the implicit-drag Verlet update exactly as specified
  (to ~12 digits) for the velocity equation.
- On three tested parameter sets, all three methods converge at their theoretical orders
  (±0.1), with local orders settled.
- The stability boundaries behave as theory predicts at the tested `kh` values.
- The exact solution matches independent references.

**They do not prove:**
- That the methods converge at these orders for *every* allowed input. The tests sample
  a few cases. They are evidence, not a mathematical proof.
- That the *physics* is right for a real ball. The tests check that the code solves the
  *linear-drag model* correctly. Whether the model describes reality is a separate
  question, and for everyday balls the answer is "not well" (2.1).
- Anything about nonlinear problems such as quadratic drag, which may behave differently.
- That there are no bugs in code paths no test exercises.

---

## Part 8 — Tracing one request through the whole application

Here's what happens when you press **Run study** on `/physics/projectile/integrators`
with the default settings.

```
[1] IntegratorLab.tsx       form values → validated → request object
[2] client.ts               object → JSON → HTTP POST /api/v1/physics/projectile/integrators
[3] next.config.ts          Next.js forwards /api/* to FastAPI on port 8000
[4] api/routes/physics.py   FastAPI parses the JSON into IntegratorStudyRequest (validation)
[5] integrator_schemas.py   StrictModel rules + model_validator reject bad input with 422
[6] integrator_model.run    step-count limits → engine → convert results to schemas
[7] integrator_study.py     the science (Parts 4-6)
[8] recording.py record_run input hash + SQLite experiment log
[9] physics.py              response object → JSON
[10] IntegratorResults.tsx  JSON → tables and charts, placed in the workspace sections
```

### The layers, and the rule that keeps them separate

| Layer | File(s) | Job | May import |
|---|---|---|---|
| Schema | `physics/projectile/integrator_schemas.py` | the *contract*: field types, bounds, units, validation | Pydantic |
| Engine | `physics/projectile/integrator_study.py`, `numerics/*`, `analytical.py` | the science | NumPy and SciPy only |
| Orchestration | `physics/projectile/integrator_model.py` | converts between API objects and the engine; refuses runs that are too expensive | schema + engine |
| HTTP | `api/routes/physics.py`, `api/runs.py` | the model's registry entry; threading, error codes, run metadata, persistence | everything above |
| Frontend | `frontend/src/components/Integrator*.tsx`, `lib/api/client.ts` | form, request, plots, tables | generated types |

The engine never imports FastAPI or Pydantic. You could run `run_study` from a notebook
with no web server at all. The whole backend test suite runs in a few seconds. That separation is why the
science can be checked independently of the web app.

**One source of truth for the contract.** `backend/scripts/export_openapi.py` writes the
backend's schemas to `frontend/src/lib/api/openapi.json`. Then `npm run gen:api` turns
that into TypeScript types (`schema.d.ts`). Both the frontend's *types* and its *form
limits* come from that file. CI's `api-contract` job regenerates both and fails if they
differ from what's committed, so the two sides can't silently drift apart. (Run
`make api-types` after changing a backend schema.)

**Tests mirror the layers:** `backend/tests/numerics/` (generic maths),
`backend/tests/physics/` (science), `backend/tests/api/` (contract and HTTP),
`frontend/src/**/*.test.ts(x)` (UI logic, with the network faked), and `frontend/e2e/`
(the whole stack in a real browser).

### [1] The form submit handler: `frontend/src/components/IntegratorLab.tsx:110-134`

<!-- src: frontend/src/components/IntegratorLab.tsx:110-134 -->
```tsx
  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors || !steps.ok) return;
    const key = currentKey;
    setRunning(true);
    setApiError(null);
    try {
      // Keep the canonical method order regardless of click order.
      const ordered = METHODS.filter((m) => methods.includes(m));
      setResult(
        await runIntegratorStudy({
          parameters: toProjectileParameters(values),
          dt_values: steps.values,
          methods: ordered,
          ...lesson.unsaved,
        }),
      );
      setResultKey(key);
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setRunning(false);
    }
  }
```

| Line | Meaning |
|---|---|
| 110 | `async` means the function can `await` a slow operation (the network) without freezing the page. |
| 111 | Stops the browser's default form behaviour, which would reload the page. |
| 112 | Marks the form as "touched", so validation messages appear. |
| 113 | **Client-side validation gate.** `hasErrors` (lines 81-90) checks every field, including *drag must be > 0 for this study*. `steps` is the parsed time-step list. If anything is invalid, stop *without* contacting the server. |
| 114 | Remembers exactly which inputs this run is for (`currentKey`, all the form's values as one string). While the form still matches it, the results are current; once you edit anything, every input-dependent section says the results are out of date. |
| 115-116 | Shows "Running…" and clears any old error message. A message belongs to the settings that were refused, so it also goes as soon as you change one (`useRefusal`). `setX(...)` functions update React *state*, which makes the page re-render. |
| 119 | Keeps the methods in a fixed order (Euler, RK4, Verlet), whatever order you ticked them in. Identical choices then produce identical requests, and identical input hashes ([8]). |
| 120-127 | Sends the request (step [2]) and stores the response in state, which makes the results appear. `toProjectileParameters` turns the text boxes (strings) into numbers, field by field, so TypeScript checks every name against the API contract. `lesson.unsaved` keeps a lesson's runs out of the experiment log. |
| 128 | Only after a successful reply: the shown results now belong to the remembered inputs. |
| 129-130 | If the server refused the request, show its explanation (the old results stay, marked out of date if the inputs changed). |
| 131-133 | `finally` runs whether it succeeded or failed: turn off "Running…". |

The time-step text is parsed by `parseSteps` (`frontend/src/lib/integrators/steps.ts:20-38`).
It splits on commas and spaces, then rejects non-numbers, non-positive values, values over
100 s and duplicates. Its limits are **read from the backend's API description**
(`steps.ts:7-13` reads `openapi.json`), so the frontend and backend can't disagree about
what's allowed.

### [2] Sending it: `frontend/src/lib/api/client.ts:343-406`

<!-- src: frontend/src/lib/api/client.ts:343-369 -->
```ts
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (init?.method !== "POST") return send(path, init);
  const { signal, resent, done } = startRun();
  const run = () => send<T>(path, { ...init, signal });
  try {
    const start = serverStarting(signal);
    if (start) await start;
    signal.throwIfAborted();
    return await run().catch(async (err: unknown) => {
      // Only a lost connection, once: a refusal would be the same again. And only where the server
      // stores nothing, because one with its own log may already have saved this run.
      if (!(err instanceof ConnectionLost) || !RUNS_IN_BROWSER || signal.aborted) throw err;
      resent();
      await new Promise((resolve) => {
        setTimeout(resolve, RESEND_AFTER);
        signal.addEventListener("abort", resolve); // cancelled: no need to wait
      });
      if (signal.aborted) throw err;
      return run();
    });
  } catch (err) {
    if (signal.aborted) throw new ApiError(0, "Run cancelled.");
    throw err;
  } finally {
    done();
  }
}
```

A `POST` asks the server to compute, so it can be cancelled (12.4). `startRun` hands out a *signal*, a
flag the browser watches: raise it and the request is dropped. `finally` runs either way and marks the run
as over. On the public site a run whose connection drops is sent once more; one that the server refused is
not, because it would only be refused again. `request<T>` has a *type parameter*: `T` is "whatever type the
caller expects back". The sending itself is the next function:

<!-- src: frontend/src/lib/api/client.ts:384-406 -->
```ts
async function send<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ConnectionLost();
  }
  if (res.ok) noteAnswer();
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { detail?: FastApiDetail };
    throw new ApiError(res.status, describeError(body.detail, res.status));
  }
  if (res.status === 204) return undefined as T; // nothing to read
  const body: unknown = await res.json().catch((err: unknown) => {
    // A SyntaxError is a whole answer that isn't JSON. Anything else was cut off part-way, and
    // browsers name that differently (Firefox can call it an AbortError).
    throw err instanceof SyntaxError ? err : new ConnectionLost();
  });
  return keepSavedRun(body as T);
}
```

- `fetch` sends an HTTP request to `/api/v1` + `path`; the header says the body is JSON.
- `catch`: the network itself failed (server not running), so say that in plain words.
- `noteAnswer` remembers that the server is awake (12.4).
- `!res.ok`: status 400 or above means the server refused. `describeError` turns its JSON `detail`
  into a readable message.
- Status 204 means "done, and there is nothing to send back": the answer to deleting a run.
- The last line parses the reply.

`runIntegratorStudy` calls `request` with `method: "POST"` and
`body: JSON.stringify(body)`, which turns the request object into JSON text. The request
and response *types* come from `schema.d.ts`, which is **generated** from the backend's
schemas. Change a backend field without regenerating it, and CI's `api-contract` job fails.

### [3] The proxy: `frontend/next.config.ts:6-21`

<!-- src: frontend/next.config.ts:6-24 -->
```ts
const backendUrl = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // On the public site the server stores no saved runs (backend/hosted.py), so each visitor's
  // browser keeps its own. VERCEL is set by that host's build.
  env: { NEXT_PUBLIC_RUN_STORAGE: process.env.VERCEL ? "browser" : "server" },
  experimental: {
    // Next.js would otherwise add upgrade instructions for coding agents to AGENTS.md on every
    // `next dev`. Upgrades here are the author's decision; `npm audit` reports advisories.
    agentUpgrade: false,
    // Milliseconds to wait for the API. Next's own 30 s is what every run is planned to fit on an
    // ordinary computer; on a slow or busy one the page waits, with Cancel beside it.
    proxyTimeout: 120_000,
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },
};
```
The browser only ever talks to the Next.js server (port 3000). Any request starting with
`/api/` is forwarded to FastAPI (port 8000). The browser therefore never needs the
backend's address, and there are no cross-origin (CORS) problems. Under
`experimental`, `proxyTimeout` is how long the proxy waits for an answer; the other line only stops
Next.js from editing a notes file.

### [4] The endpoint: `backend/src/simforge/api/routes/physics.py:248-252`

<!-- src: backend/src/simforge/api/routes/physics.py:278-282 -->
```python
@router.post("/projectile/integrators")
async def integrator_study(
    request: IntegratorStudyRequest, repo: Repository
) -> IntegratorStudyResponse:
    return await execute(INTEGRATOR_STUDY, request, repo, save=request.save_experiment)
```

| Line | Meaning |
|---|---|
| 245 | A **decorator** that registers this function for `POST` requests to `/projectile/integrators`. The router adds `/physics` (line 37), and `api/app.py` adds `/api/v1`. |
| 247 | **This type hint does real work.** Because `request` is declared as `IntegratorStudyRequest`, FastAPI parses the JSON body *into* that class and validates it (step [5]) before this function runs. Invalid input never reaches the science. `repo: Repository` is a *dependency*: FastAPI supplies the experiment-log database object (`api/dependencies.py`). |
| 278 | The return type tells FastAPI how to turn the result back into JSON, and documents the API. |
| 279 | Hands the request to the shared run path with this model's **registry entry** (`INTEGRATOR_STUDY`, defined just above in the same file): which function computes it, which inputs are hashed, what is stored, how the response is built. Every model endpoint is this one line. |

The endpoint's `execute` hands over to the shared path, `execute_run`
(`backend/src/simforge/api/runs.py:111-146`). It is the same for all six models, and replay
(roadmap 1.4, Part 15) uses it too:

<!-- src: backend/src/simforge/api/runs.py:123-161 -->
```python
async def execute_run[Req: StrictModel, Res: StrictModel, Result](
    entry: ModelEntry[Req, Res, Result],
    request: Req,
    repo: ExperimentRepository,
    *,
    save: bool,
    replay_of: str | None = None,
    expected_input_hash: str | None = None,
) -> Outcome[Res]:
    """Compute, fingerprint the outputs, record, respond. CPU work and SQLite I/O run in
    worker threads, so the event loop stays responsive. With ``expected_input_hash`` (a
    replay), a computation that no longer hashes to the original is refused before anything
    is recorded."""
    result = await run_in_threadpool(compute_or_explain, entry, request)
    inputs, summary = entry.inputs(request, result), entry.summary(result)
    if expected_input_hash is not None and input_hash(inputs) != expected_input_hash:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "The stored inputs no longer describe the same computation (their hash changed).",
        )
    # The response is built once without real metadata, to fingerprint everything else in it.
    draft = entry.respond(request, result, _DRAFT_METADATA)
    exclude: dict[str, Any] = {"metadata": True, **(entry.digest_exclude or {})}
    digest = output_digest(draft.model_dump(mode="json", exclude=exclude))
    metadata, record = await run_in_threadpool(
        record_run,
        repo,
        entry.info,
        inputs,
        summary,
        output_digest=digest,
        save=save,
        elapsed_ms=entry.elapsed_ms(result),
        replay_of=replay_of,
    )
    if save and not repo.keeps_runs:
        kept = canonical_json(logged_run(entry, record).model_dump(mode="json"))
        metadata = metadata.model_copy(update={"saved_run": kept})
    return Outcome(draft.model_copy(update={"metadata": metadata}), inputs, summary)
```

| Line | Meaning |
|---|---|
| 124 | Runs the CPU-heavy computation in a **worker thread**, so the server can keep answering other requests meanwhile. `compute_or_explain` (lines 70-80) turns a `ModelDomainError` (valid inputs, unreasonable job, such as too many steps) into an HTTP **422** with the explanation. |
| 125 | The inputs that are hashed and the summary that is stored, both from the model's entry. |
| 126-130 | Only for a replay: if the rebuilt request no longer hashes like the original, stop before anything is saved (Part 15). |
| 132-134 | Builds the response once with placeholder metadata, to take the **output digest**: a SHA-256 fingerprint of everything in the response except the run's own metadata (Part 15). |
| 135-145 | Builds the run metadata (input hash, output digest, versions, git commit) and, if asked, stores the run in the experiment log, also in a worker thread, because SQLite reads and writes the disk. |
| 146 | Returns the response with its real metadata. |

### [5] Validation: `integrator_schemas.py:25-51` and `core/schemas.py`

Every schema inherits from `StrictModel` (`backend/src/simforge/core/schemas.py:18-19`):
```python
class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, frozen=True)
```
- `extra="forbid"`: an unknown field (e.g. a typo, `"masss"`) is an error, not ignored.
- `allow_inf_nan=False`: rejects `NaN` and `Infinity`. Python's JSON reader would
  otherwise accept them, and they would poison every calculation.
- `frozen=True`: once validated, the request can't be changed.

Then the study's own rules (`integrator_schemas.py:25-51`):
- Each field has bounds. A time step must be `> 0` and `≤ 100 s` (line 14). There must be
  2 to 12 time steps (lines 29-30) and 1 to 3 methods.
- `@model_validator(mode="after")` (lines 39-51) runs *after* the individual fields are
  checked, for rules involving several fields. It rejects `b = 0`, duplicate steps and
  duplicate methods.

**Real error response** for `{"parameters": {"drag_coefficient": 0}}` (HTTP 422, abridged: the `input` and `ctx` fields and the end of `msg` are cut):
```json
{"detail": [{"type": "value_error", "loc": ["body"],
  "msg": "Value error, the integrator study requires drag_coefficient > 0: in vacuum the exact solution is a parabola, ..."}]}
```

### [6] Orchestration: `integrator_model.run`, `integrator_model.py:257-323`

<!-- src: backend/src/simforge/physics/projectile/integrator_model.py:257-275 -->
```python
def run(request: IntegratorStudyRequest) -> StudyComputation:
    start = time.perf_counter()
    setup = to_setup(request.parameters)
    horizon = analytical.flight_time(setup)

    steps = [study.steps_for(horizon, dt) for dt in request.dt_values]
    if max(steps) > MAX_STEPS_PER_RUN:
        raise ModelDomainError(
            f"dt = {min(request.dt_values):.3g} s needs {max(steps)} steps over T = "
            f"{horizon:.4g} s; the limit is {MAX_STEPS_PER_RUN} per run. Use larger steps."
        )
    total = sum(steps) * len(request.methods)
    if total > MAX_TOTAL_STEPS:
        raise ModelDomainError(
            f"This study needs {total} steps in total; the limit is {MAX_TOTAL_STEPS}. "
            "Use fewer or larger time steps, or fewer methods."
        )

    result = study.run_study(setup, request.dt_values, request.methods, horizon=horizon)
```

| Line(s) | Meaning |
|---|---|
| 258 | Starts a stopwatch (reported as `elapsed_ms`). |
| 259 | `to_setup` converts the validated API object into the engine's plain `ProjectileSetup`, including **degrees → radians**. The engine never sees Pydantic or HTTP. |
| 260-267 | Computes how many steps each requested `dt` needs. If any run needs more than 50,000 steps (`MAX_STEPS_PER_RUN`, line 89), refuse with an explanation. Python loops take about 17 µs per RK4 step, so this prevents a request that would run for minutes. |
| 268-273 | The same idea for the total across all runs and methods (limit 150,000). |
| 275 | Calls the engine (Parts 5.8-5.9), passing the flight time it already computed so the engine does not find the same root again. |

**Real refusal** for `dt_values = [0.1, 1e-6]`: HTTP 422,
`"dt = 1e-06 s needs 2160643 steps over T = 2.161 s; the limit is 50000 per run. Use larger steps."`

Lines 163-192 then convert each engine result (plain Python dataclasses) into API schema
objects. `IntegratorRun.model_validate(r, from_attributes=True)` copies the matching
fields of a `RunResult` into the schema class, validating them on the way.

### [7] The science
This is everything in Parts 4-6: `run_study` → `_run` → `integrate` → `integrate_fixed`
→ `euler_step` / `rk4_step` / the Verlet stepper, then the comparison with
`analytical.state` and the fit with `fit_order`.

### [8] Recording the run: `record_run`, `api/recording.py:14-52`

Every lab records its runs through this one function. It used to live in `physics.py` as
`_record_run`; it moved to `api/recording.py` when the Economy Lab became the second lab to
need it (task 1.1). Nothing in it changed.

| Line(s) | Meaning |
|---|---|
| 28 | Records the software versions (Python, NumPy, SciPy, SimForge). A result can depend on library versions. |
| 29 | A unique random ID for this run (UUID). |
| 31 | The **input hash**: a SHA-256 fingerprint of exactly the inputs that affect the numbers (`physics.py` line 80: `parameters`, `dt_values`, `methods`). Identical inputs give an identical hash, so repeated runs can be recognised. |
| 32-44 | If `save_experiment` is true, store inputs, summary and environment in SQLite. **Not** the full time series: the computation is deterministic, so the inputs plus the versions are enough to reproduce it. |

### [9]-[10] The response, and how it's drawn

A real excerpt of the response for RK4 (`results[1]`). It shows the method's `position_fit`, and the second entry of its `runs` list (the `dt = 0.1` run), labelled `"runs[1]"` here for readability; some fields are omitted:
```json
"position_fit": {"order": 4.0266819080684515, "theoretical_order": 4, "r_squared": 0.999993502533316,
                 "n_points": 5, "h_min": 0.0062446307641827025, "h_max": 0.09821101110941886},
"runs[1]": {"dt_requested": 0.1, "h": 0.09821101110941886, "n_steps": 22, "kh": 0.09821101110941886,
            "amplification_factor": 0.9064576858581973, "stability": "stable",
            "max_position_error": 8.608401418317687e-06, "max_velocity_error": 8.60840142003846e-06,
            "position_roundoff_floor": 6.112205485814151e-12, "in_position_fit": true,
            "exclusion_reason": null}
```
(Look at the two max errors: they agree to about 9 significant figures. That's the invariant with `k = 1`, where `|δv| = k·|δr| = |δr|`.)

The frontend's `convergenceTraces` (`frontend/src/components/IntegratorResults.tsx:23-66`)
turns this into chart data:

| Line(s) | Meaning |
|---|---|
| 27 | Drops diverged runs (their error is `null`). |
| 28-29 | Splits the runs into "in fit" and "excluded". |
| 30-38 | In-fit runs become filled markers joined by a line: `x = h`, `y = error`. |
| 39-51 | Excluded runs become open circles, with the exclusion reason shown on hover. |
| 52-62 | The dotted **reference line** with the *theoretical* slope, shifted down by ×0.2 (`REFERENCE_OFFSET`, line 21) so it doesn't sit exactly on the data. On log axes a vertical shift doesn't change the slope. |

Both axes are logarithmic, so these lines are the straight lines of 1.8 and 6.2.

---

## Part 9 — What we have demonstrated and what is still uncertain

### Verified (by running code, or reading git and CI)
- **History:** `b629afd` is the foundation (root) commit. `acf6251` adds the integrator
  study. `945c8e0` adds this guide. The production code is identical in `acf6251` and
  `945c8e0`.
- **Tests:** locally at `acf6251`, 167 backend tests, 46 frontend unit tests and 4
  end-to-end tests passed. On GitHub, all four CI jobs (backend, frontend, API contract,
  end-to-end) passed on `b629afd`, `acf6251` and `945c8e0`.
- **Orders (default case):** 1.009 (Euler, 7 points), 4.027 (RK4, 5 points) and 2.000
  (Verlet, 7 points). The finest local orders are within 0.011 of theory in all three test
  cases (see `SCIENTIFIC_VALIDATION.md` for the other two parameter sets).
- **Stability:** RK4's real stability limit is `kh = 2.785293563…`. Its `R` has a minimum
  of about 0.2704 near `kh ≈ 1.596`. Euler's limit is `kh = 2`. Verlet's `|R| < 1` for
  every `kh` tested.
- **Invariant:** Euler and RK4 keep `v + k·r + g·t·ŷ` constant to round-off. Verlet
  doesn't.
- **Exercise 2's answer:** checked numerically before the exercise was written. (It
  isn't printed here, so you can derive it.)
- **The buggy-RK4 demonstrations in 7.4:** measured with a standalone script, not by
  editing the repository.

### Assumptions and judgement calls (reasonable, but not proven)
- The fit thresholds (`kh ≤ 0.2`, `h ≤ T/20`, ×100 round-off margin) are **conventions**
  fixed in advance, not derived limits. Different reasonable thresholds would include
  different points.
- The round-off floor `N·ε·scale` is a heuristic **upper** bound. Typical accumulation is
  closer to `√N·ε·scale`.
- The convergence behaviour seen on this *linear* problem is **assumed**, not shown, to
  carry over to nonlinear problems such as quadratic drag.
- Linear drag describes small, slow objects (Stokes regime). For everyday balls it is a
  known **inaccuracy** of the model, not a detail.
- The difficulty labels ([IB core] etc.) reflect my understanding of the IB syllabus. Check
  them against your own course.

### Open questions this milestone does not answer
- How large are the *landing-time* and *range* errors of the fixed-step methods? The study
  measures errors over a fixed time window, not at the numerically detected landing.
- How do the methods compare on a **conservative** system (no drag), where Verlet's
  long-term energy behaviour genuinely matters? (That's planned for Phase 2 of the roadmap.)

---

## Part 10 — Exercises and learning plan

**How to work these:** try each one on paper first. Open the hint only after a real
attempt. Then send me your working, and I'll give targeted feedback rather than a model
answer. No solutions are printed here, on purpose.

### Exercise 1: Euler's stable-but-strange zone
- **Objective:** connect the amplification factor `R` to what you actually see.
- **Task:** (a) Using `vx_{n+1} = (1 − kh)·vx_n`, find the ranges of `kh` for which
  `vx_n` (i) decays smoothly, (ii) decays while **flipping sign every step**, and
  (iii) grows. (b) In the app, set `b = 10 kg/s`, `m = 1 kg`, launch height `10 m`, only
  Euler, and time steps `0.25, 0.15, 0.05, 0.01`. These give `kh ≈ 2.50, 1.49, 0.50, 0.10`.
  Find each regime in the "All runs" table's `R(−kh)` and stability columns.
- **You need:** `vx_n = vx_0 · Rⁿ`, with `R = 1 − kh` (6.5).
- **Stretch:** the `kh ≈ 2.50` run is *unstable* but didn't diverge. Using `|R| ≈ 1.5`
  and the run's 47 steps, estimate how much the error has grown, and explain why it hasn't
  reached the `10¹⁰⁰` threshold.

<details><summary>Hint</summary>

Look at the **sign** and the **size** of `1 − kh` separately. Something changes at
`kh = 1` that the stability limit (`kh = 2`) doesn't mention. Ask whether "stable" means
"physically sensible".
</details>

### Exercise 2: derive Euler's exact error in a vacuum
- **Objective:** see *why* Euler is first order, with no approximations at all.
- **Task:** with `b = 0`, Euler gives `vy_n = vy0 − g·n·h` and `y_{n+1} = y_n + h·vy_n`.
  Find a closed form for the error `y_n − y_exact(t_n)` in terms of `g`, `h` and `t_n`.
  Is the numerical ball too high or too low? Then confirm it numerically:
  `uv run python`, then `study.integrate(setup_with_b0, "euler", h, n)`. (`run_study`
  rejects `b = 0`, but `integrate` does not.)
- **You need:** `y_exact(t) = vy0·t − ½gt²` (launch from the ground), and
  `0 + 1 + 2 + … + (n−1) = n(n−1)/2`.
- **Stretch:** what is the *horizontal* error in a vacuum, and why?

<details><summary>Hint</summary>

Write `y_n = h·(vy_0 + vy_1 + … + vy_{n−1})` and substitute `vy_j = vy0 − g·j·h`. Then
replace `n·h` by `t_n` wherever you can. The answer is proportional to `h`.
</details>

### Exercise 3: predict, then check, the halving ratios
- **Objective:** turn "order `p`" into a concrete, testable prediction.
- **Task:** (a) Before looking, predict the factor by which each method's error shrinks
  when `h` is halved. (b) Check against the local-order table in 6.3 (or the "All runs"
  tables in the app). (c) RK4's two finest rows are excluded from the fit, yet their local
  orders (4.003 and 4.007) are clean. Explain *which* part of the fit rule excludes them,
  and why that is a deliberate trade-off rather than a sign that something went wrong.
- **You need:** `e(h/2) = e(h)/2ᵖ` (6.1), and the round-off floor (6.4).
- **Stretch:** suggest a different floor that would keep those two points, and argue
  whether it could be justified *before* seeing the data.

<details><summary>Hint</summary>

For (c), compare each row's error with its `position_roundoff_floor`, and reread why the
floor uses `N` rather than `√N`.
</details>

### Exercise 4: derive the specialised velocity update yourself
- **Objective:** be able to rebuild `integrator_study.py:171-172` from first principles.
- **Task:** close the guide. Starting only from `v_{n+1} = v_n + (h/2)(a_n + a_{n+1})`
  and `a = −g ŷ − k v`, derive the code's formulas for `vx_{n+1}` and `vy_{n+1}`. Then explain
  in two sentences why the same approach fails for quadratic drag, `a = −g ŷ − c|v|v`.
- **You need:** 4.7. Collect the unknown `v_{n+1}` on one side.
- **Stretch:** show that the horizontal factor `(1 − kh/2)/(1 + kh/2)` differs from
  `e^(−kh)` by a term proportional to `(kh)³`. (Expand both as series in `kh`.)

<details><summary>Hint</summary>

Do the horizontal component first: it has no `g`. For the vertical component, notice that
`−g` appears in *both* accelerations, so it contributes `(h/2)(−g − g)`.
</details>

### Exercise 5: test the invariant by hand
- **Objective:** see the linear invariant work, and fail, with real numbers.
- **Task:** using the one-step results from 4.4 (Euler) and 4.7 (Verlet), compute
  `I_x = vx + k·x` before and after the step (`k = 1`). Which method keeps it? Then compute
  `I_y = vy + k·y + g·t` after the Euler step.
- **You need:** 6.7. Before the step, `I_x = I_y = 14.14214`.
- **Stretch:** using the argument in 6.7, show that *any* method of the form
  `s_{n+1} = s_n + h·(w₁f₁ + w₂f₂ + …)` with weights summing to 1 preserves `I`.

<details><summary>Hint</summary>

For Euler, `x₁ = 1.41421` and `vx₁ = 12.72792`. For Verlet, `x₁ = 1.34350` and
`vx₁ = 12.79527`. Keep five decimal places.
</details>

### Exercise 6: measure an order from data
- **Objective:** compute a convergence order yourself, rather than trusting the app.
- **Task:** from RK4's rows `N = 44` (`h = 0.049106 s`, error `5.1642 × 10⁻⁷ m`) and
  `N = 87` (`h = 0.024835 s`, error `3.3113 × 10⁻⁸ m`), compute the local order. Is it
  consistent with fourth order? Only *after* you have a number, check it against the
  local-order column in 6.3, which works as an answer key for this part.
- **You need:** `p = log(e₁/e₂) / log(h₁/h₂)` (6.2).
- **Stretch:** add the `N = 22` row (`h = 0.098211 s`, error `8.6084 × 10⁻⁶ m`) and
  compute the least-squares slope through all three points by hand, as in 6.2.

<details><summary>Hint</summary>

Any log base works, as long as you use the same base on top and bottom. Notice that the
two `h` values are not in an exact 2:1 ratio. Why not? (5.7)
</details>

### Exercise 7 (stretch): RK4 is not exact for `t⁴`
- **Objective:** discover the edge of RK4's exactness, and write your first scientific
  test.
- **Task:** `tests/numerics/test_fixed_step.py:37` shows RK4 is exact for a cubic
  right-hand side. Predict the error of **one** RK4 step of `dy/dt = t⁴`, starting from
  `t = 0`, `y = 0`, with step `h`. Then write a test asserting that error. Run it with
  `uv run pytest tests/numerics -q`.
- **You need:** when `f` depends only on `t`, RK4 becomes Simpson's rule:
  `(h/6)·(f(0) + 4f(h/2) + f(h))`. The exact answer is `∫₀ʰ t⁴ dt = h⁵/5`.
- **Stretch:** what power of `h` appears in your error, and how does that relate to
  "local error ∝ `h⁵`" (4.3)?

<details><summary>Hint</summary>

Evaluate Simpson's formula with `f(t) = t⁴`. You'll get `h⁵` times a fraction. Compare it
with `h⁵/5`.
</details>

### Exercise 8 (coding): break it on purpose
- **Objective:** learn which tests guard which part of the code, and how to change the
  engine safely.
- **Task:** in your local copy, change the last line of `rk4_step`
  (`numerics/fixed_step.py:55`) to the "equal weights" bug from 7.4. *Predict* which tests
  will fail before running
  `cd backend && uv run pytest tests/numerics tests/physics/test_projectile_integrators.py -q`.
  Compare your prediction with the result. Then, from the repository root, **restore the file**
  with `git checkout -- backend/src/simforge/numerics/fixed_step.py`, and confirm with
  `git status` that nothing changed. **Don't commit this.**
- **You need:** 7.1 to 7.4.
- **Stretch:** find a bug that would pass *every* current test. Hint: think about what the
  tests never exercise. Write a test that would catch it.

<details><summary>Hint</summary>

The bug changes the velocity update *and* the order. Which tests check the exact velocity
values, which check the order, and which only check things like input validation?
</details>

### A suggested four-week learning plan

| Week | Read | Do | You're ready to move on when you can… |
|---|---|---|---|
| 1 | Parts 0-2 | Every "Check yourself" in Part 1; Exercise 1(a) | explain `dx/dt`, `e^(−kt)` and what `rhs` returns, without notes |
| 2 | Parts 3-4 | Redo 4.2, 4.5 and 4.7 by hand; Exercises 2 and 4 | do one Euler and one RK4 step of any simple ODE on paper |
| 3 | Part 5 | Read each excerpt with the file open. Add a temporary `print` inside `integrate_fixed` to watch a few steps, then remove it. Exercises 5 and 6 | explain every line of `rk4_step`, `integrate_fixed` and `_run` |
| 4 | Parts 6-9 | Exercises 1(b), 3 and 8; Exercise 7 if you want more | explain the reported orders, the stability limits and the invariant to someone else |
| 5 (short) | Part 11 | Exercises 9 and 10, then 11 and 12 | explain why the best angle drops below 45°, and why the angle is known less precisely than the range |

**After that**, the harmonic oscillator now exists (roadmap 2.3, Part 20), with an exact
solution and SciPy's adaptive solve. What is still open is roadmap 2.4, the methods workbench
for any time-stepping model: symplectic Euler and velocity Verlet on the oscillator, and
energy drift. That is a good feature to write *yourself*, with me reviewing. It reuses
`numerics/fixed_step.py` directly, and it's where Verlet's energy behaviour genuinely matters.

## Part 11 — The angle sweep: which launch angle throws furthest?

**Code:** `backend/src/simforge/physics/projectile/angle_sweep.py` (added in `cf3a870`),
plus one endpoint and one panel. **Read after:** Part 3, because every range here comes from
the exact solution. Part 6.4 (round-off) helps with 11.4.

On the projectile page, the panel **"Range against launch angle"** computes the range at
every angle from 0° to 90° (default: 91 angles, 1° apart), draws the curve, and reports the
best angle to about `10⁻⁶°`.

### 11.1 The vacuum answer, and why 45° is a special case **[IB core]**

With no air and a launch from the ground, the range is `R = v₀² sin(2θ)/g`.
- `sin(2θ)` is largest when `2θ = 90°`, so the best angle is **45°**, and `R* = v₀²/g`.
  For `v₀ = 20 m/s` the code gives `40.78864851911713 m`, which equals `400/9.80665`.
- `sin(2θ) = sin(180° − 2θ)`, so angles that add up to 90° give the **same range**. The
  code gives `31.24591754040281 m` at 25° and `31.245917540402807 m` at 65°: equal except
  in the last digit, a difference of one unit in the last place (1 ulp, 1.7).

Launching from a height `h₀` changes the answer:

`tan θ* = v₀/√(v₀² + 2gh₀)` and `R* = (v₀/g)·√(v₀² + 2gh₀)`

For `v₀ = 20 m/s` and `h₀ = 10 m`, this gives `θ* = 39.3223°` and `R* = 49.7944 m`. The
ball is already high up, so it has plenty of flight time anyway. A flatter throw spends
more of the speed on going forwards. (Exercise 9 asks you to derive the formula.)

So **45° needs two conditions: no drag *and* a launch from ground level.**

<!-- src: backend/src/simforge/physics/projectile/angle_sweep.py:92-96 -->
```python
def vacuum_optimum(setup: ProjectileSetup) -> tuple[float, float]:
    """Closed-form best angle (degrees) and maximum range (m) with no drag."""
    v, g, h = setup.initial_speed, setup.gravity, setup.launch_height
    root = math.sqrt(v * v + 2.0 * g * h)
    return math.degrees(math.atan2(v, root)), v * root / g
```
Name-clash warning: here `h` is the **launch height**, not a time step. `atan2(v, root)` is
`atan(v/root)`, written in a form that never divides by zero.

### 11.2 With drag there is no formula, so we search **[IB core idea]**

With linear drag, each *range* is still exact. `flight_time` finds the landing time with a
root-finder, and `state` evaluates the exact position (Part 3). But nobody has a closed form
for the *best angle*, so we have to search for it.

Best angles for `v₀ = 20 m/s`, `m = 1 kg`, `h₀ = 0` (computed by the code):

| `b` (kg/s) | Best angle | Maximum range (m) |
|---|---|---|
| 0 (vacuum) | 45.0000° | 40.7886 |
| 0.01 | 44.7272° | 40.0192 |
| 0.1 | 42.4827° | 34.2096 |
| 0.5 | 35.4578° | 20.7674 |
| 1 | 30.0774° | 13.8929 |
| 3 | 20.0731° | 5.9291 |

The stronger the drag, the lower the best angle. A high lob spends a long time in the air,
and drag keeps eating its horizontal speed the whole time. So air time is worth less, and a
flatter, faster flight wins.

### 11.3 The method: a coarse grid, then refine **[Beyond IB]**

<!-- src: backend/src/simforge/physics/projectile/angle_sweep.py:109-117 -->
```python
def sweep(setup: ProjectileSetup, angles_deg: Sequence[float]) -> AngleSweep:
    """Range at each angle, plus the refined best angle over [0, 90] degrees."""
    if len(angles_deg) < 3:
        raise ValueError("need at least 3 angles to bracket a maximum")
    points = [evaluate(setup, a) for a in angles_deg]
    # Brent on the best grid point's neighbour interval; the grid point wins if it is higher.
    best_angle, best_range, _ = refine_maximum(
        lambda a: evaluate(setup, a).range, angles_deg, [p.range for p in points], ANGLE_XATOL
    )
```

| Line(s) | Meaning |
|---|---|
| 111-112 | You need at least three points to trap a maximum between two neighbours. |
| 113 | Analytical range, flight time and peak height at every grid angle. |
| 115-117 | Hand the curve (a function giving `R` at any angle), the grid and its ranges to the shared sweep driver, below. |

The refinement lives in `numerics/sweep.py` (roadmap 2.5), so every sweep in SimForge uses the
same code: this one, the quadratic-drag sweep (Part 19) and later ones. It knows nothing about
projectiles: it only sees numbers.

<!-- src: backend/src/simforge/numerics/sweep.py:28-38 -->
```python
    n = len(grid)
    i = max(range(n), key=lambda j: values[j])
    result = minimize_scalar(
        lambda x: -objective(float(x)),
        bounds=(grid[max(i - 1, 0)], grid[min(i + 1, n - 1)]),
        method="bounded",
        options={"xatol": xatol} if maxiter is None else {"xatol": xatol, "maxiter": maxiter},
    )
    if values[i] > -float(result.fun):  # the optimum sits on a grid point (to rounding)
        return grid[i], values[i], i
    return float(result.x), -float(result.fun), i
```

| Line(s) | Meaning |
|---|---|
| 25 | `i` is the index of the best grid point. |
| 28 | Its two neighbours form the **bracket**, the interval the search is restricted to. At the edges of the grid, the bracket stops at the edge. |
| 26-31 | `minimize_scalar` finds a *minimum*, so we minimise `−R`. `method="bounded"` is **Brent's method** on an interval. It mixes golden-section steps (safe, slow) with fitting a parabola through three points and jumping to its top (fast, and very good near a smooth peak). `xatol` is the tolerance on the angle. |
| 32-33 | Safety net: if the search ends up worse than the grid point (for example when the best point is at an edge of the grid), keep the grid point. |
| 34 | Otherwise the refined angle and range (undoing the minus sign), and `i`, which the quadratic sweep needs for its accuracy estimate (19.6). |

**What the refinement adds** (`b = 1 kg/s`, 1° grid): the best grid point is 30°, with
`13.892899 m`. The refined optimum is `30.0774°`, with `13.892945 m`. The grid alone is
wrong by about 0.08°. A grid of only `[0°, 30°, 60°, 90°]` gives `30.07736738°`, against
`30.07736732°` from the fine grid. They agree to about `5 × 10⁻⁸°`, within `xatol`.

**The assumption that makes this safe:** the curve has a **single peak**. If it had two
peaks, the best grid point could sit next to the wrong one. The tests check for exactly one
peak on a 0.25° grid at five drag strengths. That is evidence, not a proof for every input
the API accepts (see 11.6).

### 11.4 Why the range is precise but the angle isn't: flat peaks **[IB core calculus + Beyond IB]**

At a maximum the slope is zero. So near the top, Taylor's theorem gives

`R(θ* + δ) ≈ R* − ½·|R″|·δ²`

The drop is proportional to **δ²**, not δ. Here are measured values for `b = 1 kg/s`, from a
short script calling the engine:

| δ (degrees) | `R* − R(θ* + δ)` (m) |
|---|---|
| 1 | 7.5 × 10⁻³ |
| 0.1 | 7.6 × 10⁻⁵ |
| 0.01 | 7.6 × 10⁻⁷ |
| 0.001 | 7.6 × 10⁻⁹ |
| 10⁻⁴ | 7.6 × 10⁻¹¹ |
| 10⁻⁵ | 7.7 × 10⁻¹³ |
| 10⁻⁶ | 1.1 × 10⁻¹⁴ |
| 10⁻⁷ | −1.8 × 10⁻¹⁵ (wrong sign: rounding noise) |
| 10⁻⁸ | 0 |

Each 10× smaller δ gives a 100× smaller drop, until the drop falls below the rounding of
`R` itself: about `ε·R ≈ 2.2 × 10⁻¹⁶ × 13.9 ≈ 3 × 10⁻¹⁵ m` (1.7). After that point the
computer **cannot tell which angle is better**. In the table that happens between `δ = 10⁻⁶°`
(drop 1.1 × 10⁻¹⁴ m, still above 3 × 10⁻¹⁵) and `δ = 10⁻⁷°` (noise). `ANGLE_XATOL = 1e-7` asks
for that limit, but SciPy's bounded Brent also stops once it is within `√ε·|θ|`
(≈ 6.6 × 10⁻⁷° near 45°), so in practice the angle is found to about `7 × 10⁻⁷°`.

**Rule of thumb:** at a smooth maximum, the *value* is known to about ε, but its
*location* only to about `√ε`. The tests reflect this: the range is checked to a relative
`10⁻¹²`, the angle only to `10⁻⁵°`.

(The δ = 1 row shows different drops on the two sides: `7.51 × 10⁻³` and `7.75 × 10⁻³`.
That's the next Taylor term, and it's why the curve is lopsided. Exercise 10 asks you to
explain the physics.)

### 11.5 From request to response

`run_angle_sweep` (`model.py:258-262`) builds the grid with
`np.linspace(0.0, 90.0, n_angles)` and calls `sweep`. The request schema
(`backend/src/simforge/physics/projectile/schemas.py:171-181`) allows `n_angles` from 10 to 361.

<!-- src: backend/src/simforge/api/routes/physics.py:328-337 -->
```python
ANGLE_SWEEP = ModelEntry(
    info=projectile.ANGLE_SWEEP_INFO,
    request_type=AngleSweepRequest,
    compute=projectile.run_angle_sweep,
    # The launch angle does not affect a sweep, so it is left out of the hashed inputs (and a
    # rebuilt request uses the default angle).
    inputs=lambda req, _: {
        "parameters": req.parameters.model_dump(exclude={"launch_angle_deg"}),
        "n_angles": req.n_angles,
    },
```

The launch angle in the request is **ignored**, because the sweep tries every angle. So it
is removed before hashing (line 301). Otherwise, two identical computations that differ
only in an unused field would get different input hashes, and the experiment log would
treat them as different experiments.

### 11.6 What the tests show, and what they don't

| Test (`tests/physics/test_angle_sweep.py`) | Reference | Why it matters |
|---|---|---|
| Vacuum from the ground | 45°, `v₀²/g` | Textbook result. The test uses a 10° grid, which does not contain 45°, so the optimiser (not a lucky grid point) must find it, to `10⁻⁶°` |
| Vacuum from 5, 10, 50 and 200 m | Closed form in 11.1 | Range to relative `10⁻¹²`, angle to `10⁻⁵°` (11.4) |
| Complementary angles | `sin 2θ` symmetry | Checks the exact solution itself |
| Drag lowers the best angle, monotonically | Physics (11.2) | Checked at five drag strengths |
| Weak drag (`b = 10⁻⁶`) gives 45° | The limit `b → 0` | Drag model joins smoothly onto the vacuum model |
| One peak on a 0.25° grid | The method's assumption | Without it, the bracket could be wrong |
| A dense scan (steps of `10⁻⁶°`, ±`10⁻⁴°`) finds no longer range than the reported one | A different search method | Catches a refinement that stopped `10⁻⁵°` from the peak (checked by deliberately shifting the reported angle) |
| Vacuum flight time and maximum height at three angles | Textbook formulas | Checks the sweep's numbers against an independent source, not against its own code |
| The 90° point | Range exactly 0 | A vertical launch has no horizontal motion (1.2) |
| Coarse grid gives the same answer | Robustness | The bracket works even at 30° spacing |

**Not shown:**
- **Single peak for every allowed input.** It's checked for `v₀ = 20 m/s`, from ground
  level, at five drag strengths. It's very plausible physically, but not proven.
- **Anything about quadratic drag.** Every number here uses linear drag (see Part 9). The
  quadratic-drag sweep, where no range has a formula, is Part 19.

### 11.7 Exercises (no solutions printed)

**Exercise 9: the vacuum best angle from a height.** Derive `tan θ* = v₀/√(v₀² + 2gh₀)`.
*Hint:* write the landing condition as a quadratic in `tan θ` for a fixed range `R`. The
largest reachable `R` is the one where this quadratic has exactly **one** solution, so its
discriminant is zero.

**Exercise 10: the lopsided curve.** For `b = 1 kg/s`, the code gives
`R(θ* − 20°) = 9.36 m` but `R(θ* + 20°) = 11.56 m`. In vacuum, the curve is symmetric
around 45° (11.1). Using what drag does to fast and slow parts of a flight, explain why the
drag curve falls more slowly on the high-angle side. Then predict whether `h₀ = 20 m`, with
no drag, moves the peak left or right of 45°, and check it in the app.

**Exercise 11: find the precision limit yourself.** Repeat the 11.4 table for
`b = 0.1 kg/s`, using `angle_sweep.sweep` and `angle_sweep.evaluate` in a Python shell.
Predict, before running anything, roughly at which δ the sign should start flipping.
Explain your prediction using `ε` and the size of `R*`.

**Exercise 12 (thinking about tests):** imagine a bug that sets the bracket to
`[angles[i], angles[i + 1]]`, forgetting the left neighbour. Which tests in 11.6 would
catch it, and for which drag values? Reason it through first, then check with a temporary
local edit (don't commit it).

---

## Part 12 — The Economy Lab: the Solow growth model

The Economy Lab has its own guide, [ECONOMY_LEARNING_GUIDE.md](ECONOMY_LEARNING_GUIDE.md),
because its ideas (saving, capital, growth, living standards) are different from the
physics here. Its full Solow chapter lives there, with worked derivations, checkpoints and
Exercises E1-E7. This part only maps the connections, so you can see the studio as one piece.

### 12.1 What carries over from the Physics Lab
| Physics Lab idea | Where it reappears in the Solow model |
|---|---|
| Floating-point rounding (1.7), catastrophic cancellation (3.5) | `λ = n + g + ng + δ` is computed as a sum, not as `(1+n)(1+g) − (1−δ)`, which cancels (Economy guide 7.2) |
| Convergence order (6.1) | The discrete model approaches continuous time at **first order** in ε (Economy guide 7.5) |
| Amplification factor `R` (6.5) | The convergence factor `ρ`: each year the gap to the steady state is multiplied by about ρ |
| Flat peaks (11.4) | The golden-rule savings rate is found numerically only to about `√ε`, like the best launch angle |
| Tests as evidence (Part 7) | Proofs, tests and empirical bounds are kept separate and labelled (Economy guide Part 9) |
| The request path (Part 8) | Identical: form → `client.ts` → proxy → FastAPI route → pure engine → `record_run` → response |

### 12.2 What is new, and shared by every lab from now on
- **The workspace** (`components/Workspace.tsx`): every model page is laid out the same way
  (12.3).
- **Schema-driven fields for every lab** (`lib/fields.ts`): bounds, defaults and whether a
  field must be a whole number come from the backend's API description.
- **Per-run checks**: a model can report checks of each run, labelled as an exact identity, a
  numerical diagnostic or information.

### 12.3 One layout for every page
Think of a bench in a physics lab. The knobs are on one side, the thing that moves is in front of
you, and the notebook with every measurement is in the drawer. A SimForge page copies that:

| Where | What is there | Projectile page | Integrator page |
|---|---|---|---|
| Left | the settings and the run button | speed, angle, height, mass, drag | the same, plus step sizes and methods |
| Right, top | the thing itself, moving | the cannon | (no scene: the graph is on top) |
| Right, below | one graph at a time, then the key numbers | path, height, energy | error against step size, trajectories |
| Folded | full results, checks, assumptions | comparison with the exact solution | the fit rule, every run with its reason |

**What the last change did.** After two runs the page writes one sentence, such as "You
changed launch angle from 45° to 60°. Range went down from 34.1 m to 28.5 m." The code compares the
two results field by field. If you changed *two* settings, it names
both and gives no reason, and with more it says it cannot tell which one mattered. That is the control-variables rule from any IA: change one thing,
or you cannot say what did it. A preset button moves several settings in one click, so there the
page names the preset ("You loaded “Equal shares”, a different experiment from the last one.") and
compares nothing. The number it reports is
the one your setting is about: longer contact time is about the force, not the energy.

**Two comparisons, kept apart.** A market has a before and an after inside *one* run: the price before the
shift and the price after it. The sentence above compares two *runs*. Put side by side they can seem to
disagree ("the price went down from 10 to 7.33", "from $8 to $7.33") although both are right. So on these
pages the first ends in "since your last run" and the second starts with "In this run". Whenever you write
that something rose or fell, say from what.

**A page is never blank.** A new visitor used to see a form and an empty space. Now every page opens
on a run of its own default settings, worked out beforehand and stored in `public/starting/`. It is a
real answer from the server, not a drawing: a script opens each page, presses Run and keeps the reply,
and a backend test runs the same request again and compares. It also counts as the run before yours,
so your very first change already gets a "what changed" sentence.

**Drawing a slider.** Browsers each draw a slider their own way, so the page draws its own. The
stylesheet has to colour the track up to the thumb, but CSS can't ask a slider for its value. So the page tells it:
`sliderAt` works out how far along the value is, (value − min) ÷ (max − min), a number from 0 to 1, and passes it as
the CSS variable `--at`. For a launch angle of 45° on a slider from 0° to 90° that is 0.5, so half the track is blue.

**Guess first.** Change a setting and the page asks whether its main number will go up, go down or stay the
same. You can ignore it and press Run. If you do guess, the result says whether you were right.
A wrong guess is the useful kind: it shows you which part of your picture needs fixing, and you only
notice it if you committed to an answer first (`lib/workspace/guess.ts`). The page only asks when the next
run will have the same number to compare: after you switch to another data file it stays quiet.

**The question and its answer.** Under each page's name is the one question it can answer, such as
"Which angle throws furthest?". After a run the page answers it in the question's own words: "About
42.5° throws furthest here, reaching 34.2 m." Each answer is a small function that reads the
result and picks a sentence (`lib/workspace/answers/`). If the numbers don't support any of its
sentences, it returns nothing. A page that says nothing is better than one that is wrong.

**The answer points at the graph.** A sentence such as "pull ahead in year 42" is only useful if you
can find year 42 on the curve. So the answer carries small letters (A, B, C) and the graph has a dot
with the same letter. `lib/workspace/points.ts` holds the rules: which phrase, which line, and which point of
it (the highest, the last, or the one at the year in the sentence). The dot's position is read from
the line on screen, so a dot can't sit somewhere the curve doesn't go.

Axes follow the same rule as a lab report: say the quantity, then the unit. "Consumption per effective
worker" can be read by anyone; "c" only by someone who already knows the model. A symbol stays beside
the word when a formula on the page uses it, as in "Amplitude A (m)".

**And why.** On the projectile page a second line gives the reason: "A steeper throw stays up longer,
but covers less ground each second. The extra time doesn't make up for it." Every reason rests on one idea:
range = (average forward speed) × (time in the air). A steeper throw wins on time and loses on
speed, so which side wins has to be read from the two runs, not guessed. The danger is a
sentence that sounds right and is false, so the test flies more than 30,000 pairs of throws with its own
step-by-step calculation and checks each phrase ("stays up longer") against them. If no simple
reason fits, the page says only what happened (`lib/workspace/whyProjectile.ts`).

**Folded is not hidden.** The first version of this layout folded the checks away and stopped
there. A run whose check had *failed* then looked exactly like a good one until you opened the
drawer. So `lib/workspace/warnings.ts` lists anything that limits the numbers (a failed check, a
run that stopped early) beside them. The rule: you may fold evidence away, never a warning.

**The scene and the graph share one clock.** The scene owns the time. It writes the current moment
into a tiny store (`playback.tsx`), and the graph's dot reads it. If the time were ordinary React
state in the page, every frame would redraw the whole page, sixty times a second.

**Why the layout changed.** Before 2026-12-22 the five sections were stacked down the page, with
all charts open. Nothing was wrong with the numbers, but you had to scroll past seven charts to
see what one slider did. No backend file, equation or number changed.

**The pages around the simulators.** The home page lists questions, because someone new knows
what they want to find out before they know what a "Solow model" is. Its small cannon has no air, so
the browser can use the exact range v² sin 2θ / g without asking the server
(`lib/home/launch.ts`). The guide (`/guide`) lists every page with its question. The menus, the
home page, the guide and the experiment log all read one list (`lib/nav/menus.ts` and
`lib/nav/foundations.ts`), and a test opens each page's file to check that the question listed is
the one the page asks.

**Text over a moving picture.** The home page's heading sits in the sky of the cannon scene, and a
steep throw could fly straight through it. The page measures how tall the heading is on this screen
and gives that height to the picture. The picture then picks its scale, in pixels per metre, so the
highest point stays below the text. Both axes still share that one scale, so 45° still looks like
45°. The small drawings in the menus use real formulas too (the dying swing is a cosine inside
e^(−γt)), but with settings picked to look clear, so they are pictures and not results.

**Light and dark.** Every colour on the site has a name, such as `--bg` for the background, and a
dark theme only gives those names new values. One label on the page says which theme is on, so the
button in the top bar has just that label to change (`lib/theme.ts`). A small script sets it before
anything is drawn, or a dark page would flash white each time it opened.

### 12.4 A run you can stop, and a page everyone can use
**Stopping a run.** Think of ordering food and then leaving. If nobody tells the kitchen, it keeps
cooking. SimForge used to be that kitchen: leave the page and the server kept computing for up to
half a minute. Now leaving, or pressing Cancel, closes the connection, and the server takes that
as "nobody is waiting".

The catch is that Python can't stop a calculation from outside. The calculation has to ask, now and
then, "does anyone still want this?" So the long loops do. Asking is cheap (one flag is read) and
it can't change a number, because the flag never enters the physics. A run that stops this way is
not saved: half a run is not a result.

**Hearing a graph.** A screen reader reads a page aloud, and all it could say about a graph was its
title. Now it adds "Across: Time t (s). Up: Displacement x (m)", then where each line starts and
ends and its highest and lowest points. That is what you would say to someone on the phone. It is
built from the drawn numbers, so it can't disagree with the picture (`lib/charts/describe.ts`).

**No mouse.** Try it: press Tab and use a page. When the focus is lost you are sent back to the top,
like losing your place in a book. Two things used to do that: deleting a row, because the button you
were on is gone, and running, because a disabled button can't hold the focus. The focus now goes to the
row that took its place, and back to the run button.

**Too fast for the page.** A web page arrives in two parts: first the text and boxes, then the code
that makes them work. On a slow connection you can type in between. The box then showed your 23 m/s
while the code, arriving late, still believed 20, and ran that. Now a tiny script comes with the first
part. It notes what you did and repeats it when the code is there (`lib/early.ts`).

**A server that falls asleep.** The public site's server is a shop that shuts when nobody has come in for
a few minutes. The next customer waits while it opens. On 2026-12-25 that took 6.6 s on the live site
(**observed**), against 0.2 s for the run itself. The host's log showed why: at every opening the shop had
all its stock delivered again (the Python libraries, 2.5 s), and then unpacked every shelf in all three labs to sell one thing.
So now:

- the stock stays in the shop: the libraries are small enough to be packed in with the server, and two big
  ones that few runs need stay in a box until someone asks (`packed_libraries.py`);
- only the shelf you came for is unpacked (`OnDemand` in `api/app.py`);
- the page knocks before you have finished reading its first line (`lib/api/waking.ts`), and a run pressed
  meanwhile waits at the same door. Going to a second door would mean opening a second shop.

And if you do have to wait, the page says how long it has been and why. *Check yourself:* why does the second
run after a break feel so much faster than the first, when the physics is the same?

**A letter lost in the post.** Sometimes the connection breaks and no answer comes. If the letter was only
"work this out for me", posting it again is safe: the same question has the same answer. If it was "work
this out *and write it in your book*", a second letter could put it in the book twice. So the public site,
whose server keeps no book, sends a run again by itself, once. On your own computer, where the server keeps
the log, it doesn't.

**Smooth orbits.** Halley's comet is stored at equal steps of *time*, and it moves about 60 times faster
near the Sun than far away. So the points were furthest apart where the path bends most, and the
curve had corners. The page now adds points between the samples, on the exact ellipse, for drawing
only. The results, the table and the export still hold the computed samples (`lib/orbits/path.ts`).

### 12.4a Pages that check their own explanations
An explanation can be wrong even when the model is right. Suppose a page prints `2.05 × 3 = 6.17`. The
model may have used 2.0567, but a reader with a calculator gets 6.15. So `lib/worked/` works out the
line **as it is printed**, and adds digits until the printed sum gives the printed answer. If that never
happens the line is left out.

The practice questions follow the same idea. Each one is stored with its numbers, and a test runs the
real model on them. If someone changes a question and forgets the answer, the test fails.

**Drawing the formula.** On paper you write a fraction with one part over the other, and the root's bar covers
everything under it. A computer stores `√(2E ÷ m)`, one character after another. To draw it, the page first has to
work out its *structure*: a root, which contains a fraction, which has a top (`2E`) and a bottom (`m`). This step is
called **parsing**, and the result is a tree (`lib/maths/parse.ts`). Drawing is then easy: each branch draws itself.

The trap is that a drawing can change the meaning. `a ÷ b × c` means (a ÷ b) × c, so only `b` may go under the line.
A test works out each sum twice, from the typed line and from the tree, and the two must match. *Check yourself:*
where does `c` go when you draw `a ÷ (b × c)`?

Units need the opposite care. The Sun's mass reads better as 1 than as 1.98841e30, but the form keeps the
SI number, because saved runs are compared by their exact inputs. Only the box on screen is converted.

**Checkpoint.** Why would rounding the stored number to match the box break the replay of an old run?

### 12.4b Moving between pages without a wait
Click a question in a list and its row grows into the simulator, while the question glides to its place
under the next page's title. Go back to the list and the simulator shrinks into that row. In a film, an
object that stays on screen across a cut tells you that you are still following the same thing. The
same trick works here: you can see that the page you opened is about the question you chose.

The browser does it with two pictures. It takes a picture of the old page, the new page is put in,
and then it turns the picture into the real thing. If a piece in the old page and a piece in the
new one carry the same name, the browser treats them as **one** object and works out every size and
position in between. So the code only says "this row and this simulator are the same thing"
(`lib/motion/journey.ts`). The new page is already loading under the animation, and its results
don't wait for it. If you click during it, the animation ends and your click counts.

One trap was hidden there. React runs a page's start-up jobs, such as fetching its first result,
after the page has been drawn, and by default it put them off until the animation was over. Nothing
looked broken, but the result came about 0.35 s later. Only timing it before and after showed that. A small
update at the start of the animation makes React do the jobs at once.

The second trap was the opposite: the animation stopped almost as soon as it began. When the first result
arrived, the page threw away its empty simulator card and drew a new one, and the browser gives up
the whole animation when a moving piece disappears. There was no error, and the tests passed, because they
only checked that the animation **started**. Now the card stays the same element, and the tests check
that the move lasts to its end. A test proves only what it actually looks at.

Some people feel ill when things slide on a screen, and their computer can tell a website so
(`prefers-reduced-motion`). For them the page simply changes.

### 12.4c A lesson inside the simulator
A page can be correct and still say nothing to someone who has never met "initial velocity". Every simulator
page now offers a lesson of a few steps. Each step sets the sliders,
runs the model, says one idea and asks for one change. The reply comes only if you changed that setting and no other. This is the
control-variables rule again: if two things moved, the page can't say which one mattered.

The best step is the turning point. With u = 4 m/s and a = −2 m/s², the velocity is 0 at 2 s, but the
acceleration is still −2 m/s². "Not moving" and "not accelerating" are different statements, and mixing
them up is one of the most common mistakes in A.1.

Colour does part of the teaching. Displacement is orange, velocity blue and acceleration green, in the
settings, on the arrows and on the graphs, so your eye can connect them before you know the words.

**How the code stays small.** A lesson is a list of steps, not a component per page: data in
`lib/lessons/`, and one hook, `useLesson`, that fills in the form and presses Run. Because each step is an
ordinary run, a browser test can play every lesson and notice when a model change breaks a reply.

**Checkpoint.** A ball is thrown straight up. What are v and a at the very top?

### 12.5 Checkpoint
The physics integrators had a *discretisation* error that shrank with the step size. Why does
the Solow model have none, even though it is also computed one step at a time? (Hint:
Economy guide 1.4.)

Try it on the projectile page: raise the mass from 1 kg to 3 kg and guess first. Then set the drag to
0 and do it again. Why does the answer change?

And for the layout: a run's energy check fails. Where on the page must that be said, and why is
"it is in the checks table" not good enough?

And for cancelling: why must a cancelled run be left out of the experiment log, even if it was 99 %
done?

---

## Part 13 — Working tools: Claude Code skills and the session hook

This part is about *how* SimForge is built, not about the science.

**Skills.** A skill is a file of instructions (`SKILL.md`) that Claude loads only when it is
relevant, instead of keeping it in mind all the time. The project's skills live in
`.claude/skills/`; where each came from, and what was changed, is in `SOURCES.md` there.
They encode habits this project already values: find the root cause before fixing
(`systematic-debugging`), write a failing test against an independent reference first
(`tdd`), show the command output before claiming success
(`verification-before-completion`), stress-test a plan (`grilling`) and report status from
the repository rather than from memory (`simforge-status`). `CLAUDE.md` maps situations to
skills.

**Why not more skills?** Each one is more text to keep consistent, and anything always
loaded (like `CLAUDE.md`) costs tokens every session. A skill earns its place only if its
instructions are good *and* fit this project; that is why two skills were copied from a
larger framework instead of installing all of it.

**The session hook.** A cloud session starts in a fresh container without the project's
dependencies. `.claude/hooks/session-start.sh` runs at startup (cloud only) and installs them
the same way CI does: `uv sync --locked` and `npm ci`, which install exactly what the
lockfiles say and never change them. Because `npm ci` reinstalls everything, the hook
remembers the lockfile's SHA-256 and the Node version, and skips the install when neither has
changed (a hash used
as an identity check again, as in the Quant Lab). It also checks that the browser the
end-to-end tests need is present, and warns if it is not.

**Memory.** Claude remembers nothing between sessions except what is in the repository.
`CLAUDE.md` holds the working rules, the docs hold the decisions, and `docs/LEARNING_LOG.md`
holds one short entry per merged milestone.

### 13.1 Checkpoint
Why does the hook use `npm ci` rather than `npm install`, and what would go wrong if a
session's dependencies differed from CI's?

---

## Part 14 — What reviewing the merged work taught us

Every merged PR was reviewed again against the current code. Six lessons stand out.

**1. A boundary value can fool event detection.** Launched from the ground, the height is
exactly 0 at `t = 0`. With a shallow angle the solver's first step can already overshoot the
landing, and SciPy then sees "0, then negative", treats it as a crossing, and reports landing
at `t = 0`. The page showed a flight time of 0 with "perfect" accuracy, because comparing
nothing with nothing gives zero error. The fix (`numerical.py`, `hits_ground`) treats the
launch instant as above ground, so only the real landing counts.

**2. Validate combinations, not just fields.** `mass > 0` allows `1e-305 kg`, and
`b = 10⁶ kg/s` divided by that overflows to infinity. The physics depends on the *ratio*
`k = b/m`, so the schema now limits it (`k ≤ 10⁴ s⁻¹`) as well as setting floors on mass and
speed. A test runs every corner of the allowed space to show the limits are safe.

**3. A test that cannot fail is not evidence.** Three sweep tests could not fail:
- one used a grid containing 45° exactly, so the optimiser was never tested;
- one compared the code with itself;
- one checked a property guaranteed by construction.

The replacements use a grid without 45°, textbook formulas and an independent dense scan.
To check that they *can* fail, the optimiser was deliberately broken (tolerance 0.5°): 11 tests
failed, including both new optimiser tests. (The new textbook-formula test does not involve
the optimiser, so it rightly kept passing.) That deliberate break is called a **mutation check**.

**4. Labels must match the method.** Flight time comes from solving an exact equation
numerically (Brent's method), so it is labelled "analytical", not "exact". And the numerical
landing point is interpolated, so the error it shows includes interpolation error. Smaller
corrections of the same kind: the best angle is known to about 10⁻⁶°, not 10⁻⁷°, and the
`φ` function is accurate to 2 × 10⁻¹⁵ on a dense grid, not 10⁻¹⁵.

**5. Old results must say they are old.** Run with `b = 0.1`, change `b` to 5, and the page
used to keep showing the `b = 0.1` trajectory and errors as if they belonged to the form.
Now each page remembers the inputs of the run it shows; as soon as the form differs, the
key numbers, Visualisation, Results and Validation sections say the results are out of date. Change the
value back and the note disappears, because the results are current again. The shared
`Workspace` does the marking, so every lab behaves the same (ARCHITECTURE decision 11).

**6. Test the thing that is built.** The end-to-end tests run against the *production build*
(`npm run build`, then `npm run start`). While fixing the sticky Parameters panel, a test
passed even with the fix deliberately removed. First reason: the build was old, so the test
never saw the change. Second reason, after rebuilding: the test scrolled to the very bottom
of the page, where a sticky element scrolls away with its container and looks fine either
way. The test now scrolls part-way down, where the panel is stuck, and fails without the fix
(the panel's bottom edge lands at 937 px in a 768 px window). Not every review finding
survived this kind of check: headings inside a `<summary>` were said to be hidden from
screen readers, but Chromium's own accessibility tree lists them either way. The headings
moved out of `<summary>` anyway, which works in every screen reader, but that finding stays
unconfirmed.

### 14.1 Checkpoint
1. Why did the flight-time-0 bug report a *perfect* accuracy instead of a large error?
2. Give an input where checking `mass` and `drag_coefficient` separately passes but the
   model still breaks.
3. A test passes. Name two different reasons it might pass even though the bug is still
   there, and the experiment that rules each one out.

## Part 15 — Replay: asking the same question twice

Roadmap step 1.4 lets SimForge rerun a saved experiment and say whether the same answer came
back. It is what turns "we logged it" into "we can show it reproduces".

### 15.1 Two hashes, two questions
- The **input hash** proves you asked the **same question**: the same validated inputs.
- The **output digest** proves you got the **same answer**: a SHA-256 of the whole response
  except its run metadata (`run_id`, time, versions).

A matching input hash alone proves nothing about the answer. If someone changed the code, the
same question would get a different answer with the same input hash. That is why a replay
compares the output digest, and why every run now records the git commit too.

Why "bit-identical" is the right word: the response is written as canonical JSON, and JSON
writes each float in its **shortest exact form** (`0.1` is written `0.1`, but a float one unit
in the last place away is written with 17 digits). So two digests are equal only if every
output float is equal in every bit. You can check a digest yourself: take a response, drop
`metadata`, write it with sorted keys and no spaces, and hash it. A test does exactly that.

### 15.2 The model registry
To replay, SimForge must find, from a stored `model_id`, how to rebuild the request, run it
and compare. Each model now describes itself once as a `ModelEntry` next to its route, and
`api/registry.py` lists them. The live endpoint and the replay use the **same** entry and the
same `execute_run`, so they cannot drift apart. Introducing it was a pure refactor: every
endpoint's full response was compared byte for byte before and after.

### 15.3 Migrating the experiment log without losing anything
Old logs (v1) need three new columns. The migration copies the file to `.v1.bak`, then adds
the columns in **one transaction**, so a failure leaves the log exactly as it was. A test
caught a trap here: in its default mode, Python's `sqlite3` quietly **commits before** an
`ALTER TABLE`, so a migration failing halfway would have left a half-migrated file. The fix
opens the connection with `autocommit=False`, which keeps schema changes inside the
transaction. Old rows are never rewritten; they read as v1 records with no digest.

### 15.4 When the answers are not bit-identical: declared tolerances
On another machine or library version, floats can differ in the last bits, because
`(a + b) + c` and `a + (b + c)` round differently. So when digests differ (or a v1 record has
none), the stored summary is compared field by field, with a tolerance each model declares
**in advance** and a reason:

<!-- src: backend/src/simforge/api/replay.py:121-135 -->
```python
def compare_field(field: str, a: Any, b: Any, tolerance: Tolerance) -> FieldComparison:
    if _is_number(a) and _is_number(b):
        diff = abs(float(a) - float(b))
        allowed = tolerance.absolute + tolerance.relative * max(abs(float(a)), abs(float(b)))
        within = diff <= allowed and math.isfinite(diff)
    else:
        diff, within = None, a == b and type(a) is type(b)
    return FieldComparison(
        field=field,
        original=a,
        replay=b,
        absolute_difference=diff,
        tolerance=tolerance,
        within_tolerance=within,
    )
```

Two values agree if `|a − b| ≤ absolute + relative × max(|a|, |b|)`. Counts and labels have
both set to 0, so they must match exactly. One number cannot fit every field: a range of
36 m can be held to 1 part in 10¹², but an error estimate of 2 × 10⁻¹¹ m is itself rounding-
sized, and becoming 3 × 10⁻¹¹ m (a 50% change) would still be correct. So error estimates get
an absolute tolerance, and the Solow tolerances are twice the rounding bounds already
measured for that model. These tolerances are **reasoned, not measured** on other machines:
the only measured fact is that every model replays bit-identically here.

### 15.5 What the first replay found
The angle sweep replayed "within tolerance", not "identical", although every number matched.
The sweep ignores the launch angle, so the angle is not stored, and a rebuilt request uses
the default, 45°. But the response *echoes* the request's angle, so the fingerprint saw a
difference that has no effect on any result. The digest now leaves out echoes of inputs a
model does not use (only this one), declared next to the model's entry.

### 15.6 What CI found: same code, different CPU, different last bits
The first CI run failed: the golden test's pinned digests did not match on GitHub's machines
for the four models that compute with floats (the dataset profile, which only counts,
matched). Same code, same Python, same locked NumPy and SciPy. The cause is the processor.
Libraries such as OpenBLAS pick routines tuned for each CPU, and those routines add numbers
in a different order. Floating-point addition is not associative, so the last bits change.
Forcing other OpenBLAS routines on the development machine reproduced the effect: the
largest change was in the 15th significant figure.

This is exactly why the reproducibility contract has two levels: bit-identical on the same
machine type, and agreement within declared tolerances elsewhere. The golden test now uses
both levels, every run records its CPU model, and each CI run is a real check of the
tolerances on another machine. The first test of a reproducibility tool was a test of
reproducibility itself.

### 15.7 Checkpoint
1. A replay has the same input hash but a different output digest. Give two different
   explanations, and say which extra fact (from the replay's response) would tell them apart.
2. Why is a 409 the right answer when the model version has changed, rather than a rerun
   labelled "not a reproduction"?
3. Show with three numbers that `(a + b) + c` can differ from `a + (b + c)` in floating point.
   (Try `a = 1e16`, `b = -1e16`, `c = 1.0`.)

### 15.8 Exercises
- **E15.1** A Quant profile of an uploaded file is replayed with the right file, but saved
  with Windows line endings instead of Unix ones. Predict the response, then explain why the
  file is refused before it is read.
- **E15.2** Using the projectile's tolerance rule `10·(rtol·|x| + atol)`, work out how far the
  numerical range of a 36.4 m flight may move with the default `rtol = atol = 1e-10`. Is a
  change in the 10th significant figure inside it?
- **E15.3** Find the line in `tests/test_migration.py` that makes the second `ALTER TABLE`
  fail. Why does the test need the *second* one to fail, not the first?

---

## Part 16 — The experiment log: find, reopen, replay, label

Roadmap 1.5 turns the replay API into a page you use: `/experiments`.

### 16.1 The log page knows no model
Before, the log page had a hand-written branch per model to produce its "key result". Now each
model's registry entry writes its own headline, and the API sends it with every run. A new
model needs no change to the log page: the same idea as the registry itself (Part 15.2). The
headline is computed when the log is read, so runs saved before this step get one too; an old
summary shape gets "—" instead of an error.

A headline is one plain sentence with the fewest digits that still say something: "Landed 34.1 m away"
rather than a row of codes and long decimals. The small functions in `core/formatting.py` do the rounding, and the
full numbers stay in the stored record and the JSON export.

### 16.2 Reopening a run
`/economy/solow?run=<id>` asks the API for that run and fills the form with its stored inputs.
It then asks for the result again (`POST /experiments/{id}/outputs`, 17.1), because the log keeps the
recipe and not the meal: the inputs, a fingerprint of the outputs, and no curves. The page compares the new
fingerprint with the old one and says whether the result is identical. An uploaded
dataset was never stored (privacy, Part 6 of the Quant guide), so that page asks for the file. The
Quant pages keep the reopened settings while you fetch it, and fill in the columns if it is the
same file (compared by its SHA-256 fingerprint, not its name).

### 16.3 A reply that arrives too late
Clicking "Physics" and then quickly "Economy" sends two requests. If the Physics reply arrives
second, it must not overwrite the Economy list. Each request remembers whether it is still
wanted:

<!-- src: frontend/src/components/ExperimentLog.tsx:170-182 -->
```tsx
  useEffect(() => {
    let current = true;
    listExperiments({ lab: lab ?? undefined, limit: PAGE_SIZE })
      .then((page) => {
        if (!current) return;
        setRuns(page);
        setMore(page.length === PAGE_SIZE);
      })
      .catch((err: unknown) => current && fail(err));
    return () => {
      current = false;
    };
  }, [lab]);
```

| Line | Meaning |
|---|---|
| 171 | This request's own flag, created when the effect runs. |
| 174 | When its reply arrives, it is used only if the flag is still `true`. |
| 179-181 | React calls this cleanup when `lab` changes (or the page closes), so an outdated request's flag becomes `false` and its reply is dropped. |
| 182 | The effect reruns whenever `lab` changes. |

This kind of bug is called a **race condition**: the result depends on which of two things
finishes first.

### 16.4 Labels are not results
A run can have a name and a note. You can name it as soon as it is saved, under the answer on its
page, or later in the log. They live in two new columns (schema v3, migrated with a
backup in one transaction, Part 15.3). The `PATCH` endpoint accepts only those two fields:
sending `summary` or `model_version` is refused (422), because inputs, results and
fingerprints are the scientific record. The page shows labels as plain text: a note
containing `<b>` is displayed as the characters `<b>`, never as bold, so a note cannot inject
code into the page.

### 16.5 Deleting, and a page to hand in
**Delete** sends the HTTP method `DELETE` to the run's address. The page asks first, because a deleted
run is gone from the database too. A run on the public site lives in your browser, so there the browser
deletes it and the server is never asked.

**One-page report** turns a result into one sheet: the question, the answer, a graph, the key numbers, the
settings and the run's fingerprint. No PDF software was added. The page changes into the sheet, and the
browser's own print window prints it or saves it as a PDF. The graph gives way when the text is long:
its height shrinks until everything fits on A4.

### 16.6 Checkpoint
1. Why does the log page not need changing when a new model is added?
2. In 16.3, what would the page show if line 174 were deleted and the Physics reply arrived
   last?

### 16.7 Exercises
- **E16.1** Reopen a projectile run, change nothing and run it. Compare the new run's input
  hash with the original's in the log. Should they match? Why?
- **E16.2** Replay a run, then tick "Save replays" and replay it again. How do the two show
  up in the log, and why is the original never changed?

---

## Part 17 — Comparison and export: a reference run, CSV and JSON

Roadmap 1.6 answers two everyday questions: "what changed when I changed this input?" and
"can I take these numbers somewhere else?" On any lab page you can **pin** a run as the
**reference run**, change the inputs and run again: the reference's curves are drawn faded
under the new ones, and a table shows which inputs changed and how each summary value moved.
You can download the data behind the charts as CSV, and a saved run's record as JSON. The
decisions, with their alternatives, are in `docs/plans/ROADMAP_1_6_PLAN.md` and
ARCHITECTURE decision 17. (It is called a *reference* run, not a *baseline*, because the
Solow page already uses "baseline" for its no-policy path.)

### 17.1 Why recompute instead of store, and how the digest proves it **[Beyond IB idea]**
**Intuition first.** Imagine a recipe and a photo of the cake. The experiment log keeps the
recipe (the inputs and the model version) and a fingerprint of the cake (the output digest,
Part 15.1), not the cake itself. To see the cake again, you bake it again. Then you
fingerprint the new cake: if the fingerprints match, it is not "a similar cake", it is the
same cake to the last crumb.

That is exactly what `POST /experiments/{id}/outputs` does. The log never stored the series
(ARCHITECTURE decision 5: a projectile run has thousands of numbers, its inputs a dozen), so
the curves of a stored run exist only after computing it again:

<!-- src: backend/src/simforge/api/outputs.py:360-372 -->
```python
async def recompute_outputs(
    record: ExperimentRecord, body: RecomputeRequest, repo: ExperimentRepository
) -> RecomputedOutputs:
    entry, request = prepare_rerun(record, body.dataset, body.recipe)
    outcome = await execute_run(
        entry, request, repo, save=False, expected_input_hash=record.input_hash
    )
    digest = outcome.response.metadata.output_digest
    return RecomputedOutputs(
        original_run_id=record.run_id,
        digest_match=None if record.output_digest is None else record.output_digest == digest,
        response=outcome.response,
    )
```

| Line | Meaning |
|---|---|
| 79 | `prepare_rerun` is the **same** refusal helper replay uses (`api/rerun.py`): unknown model, changed model version (409), inputs that no longer validate, an uploaded file missing or different. One helper means the two routes cannot drift apart; a test sends the same bad requests to both and requires the same answer. |
| 80-82 | The rebuilt request goes through the same `execute_run` as a live run, with `save=False`: nothing is written to the log. `expected_input_hash` refuses a rebuilt request that no longer asks the same question. |
| 83 | The new response's output digest. |
| 86 | Three answers, not two: `True` (bit-identical), `False` (both digests exist and differ), `None` (a v1 record has no digest, so nothing can be proved). |

On the page these become three labels. The `False` label is deliberately careful:
"recomputed, not bit-identical (cause not checked; usually another CPU or library version)".
It names the *usual* cause (Part 15.6) without claiming it, because this route does not
compare environments. A replay does.

**Is it fast enough?** The slowest model is the integrator study. At its largest allowed size
(150,000 steps in total), recomputing it took a median of about 1.47 s over 5 repeats on the
cloud machine used for development (observed once, on one machine, not a guarantee). So the
page shows "Recomputing reference run …" while it waits.

### 17.2 CSV, RFC 4180, and why `0.1 + 0.2` is written `0.30000000000000004` **[IB CS-ish]**
CSV looks too simple to need rules, until a value contains a comma. **RFC 4180** is the short
document most programs follow: fields are separated by commas, lines end with CR LF, and a
field that contains a comma, a quote, CR or LF is wrapped in double quotes, with any quote
inside written twice. So the text `say "hi", then go` becomes `"say ""hi"", then go"`. The
Quant guide's Part 2.2 is the same format read from the other side.

The harder question is how to write a **number**. A double has about 15-17 significant
digits. Write too few and you change the number; write too many and the file is long and
ugly. JavaScript's `String(x)` writes the **shortest** decimal that converts back to exactly
the same double. That is a rule of the language specification, not of SimForge, and the
tests check it on hard cases (`1/3`, `5e-324`, the largest double, `-0`):

| Value | `String(x)` | Why |
|---|---|---|
| `0.1 + 0.2` | `0.30000000000000004` | not the same double as `0.3`; writing `0.3` would change it |
| `1/3` | `0.3333333333333333` | 16 digits are needed to come back to the same double |
| `-0` | `"0"`, so SimForge writes `-0` | `String` drops the sign of minus zero |

Check it yourself in a browser console: `0.1 + 0.2 === 0.3` is `false`. So the CSV holds
exactly the numbers the model computed, and so does the JSON (Python writes floats the same
shortest way, Part 15.1). The page rounds numbers for *display*; the export never does.

### 17.3 CSV formula injection, and why numbers are exempt **[Security]**
A spreadsheet treats a cell starting with `=` as a formula. If a CSV contains the text
`=HYPERLINK("http://evil.example","Click")`, opening it can create a live link, and some
formulas can do worse. Where could such text come from? Not from a model's numbers, but from
**user data**: a Quant column name is whatever the first line of your file says. So text is
guarded:

<!-- src: frontend/src/lib/export/csv.ts:18-33 -->
```ts
const NEEDS_QUOTES = /[",\r\n]/;
// Text starting with one of these can be run as a formula by a spreadsheet.
const FORMULA_START = /^[=+\-@\t\r]/;

/** A number written as the shortest string that parses back to exactly the same double. */
function formatNumber(x: number): string {
  if (!Number.isFinite(x)) throw new Error(`Cannot export a non-finite number (${x})`);
  // String(-0) is "0", which would lose the sign; "-0" parses back to -0.
  return Object.is(x, -0) ? "-0" : String(x);
}

/** Text with a leading `'` if a spreadsheet could read it as a formula, then quoted. */
function formatText(s: string): string {
  const safe = FORMULA_START.test(s) ? `'${s}` : s;
  return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
```

| Line | Meaning |
|---|---|
| 18 | The four characters that force quotes (RFC 4180). |
| 20 | The characters a spreadsheet may read as the start of a formula: `=`, `+`, `-`, `@`, tab, CR. |
| 23-27 | A number is written as the shortest exact string (17.2). A non-finite number stops the export instead of writing `NaN`. |
| 31 | Text that could be a formula gets a leading `'`, which spreadsheets read as "this is text". |
| 32 | Then RFC 4180 quoting, in that order, so a guarded value with a comma is still one field. |

Why are numbers **never** prefixed? Because `-3.2` starts with `-`. Prefixing it would turn a
number into the text `'-3.2`, and every negative value in a Solow growth column or an energy
column would stop being a number. A number is also safe by construction: it is written by
`String(x)` from a double, so it can only contain digits, a sign, a point and an exponent, and
never a formula. The guard goes where the risk is (text that may come from a user) and nowhere
else. For the same reason, run names and notes never appear in a CSV or a filename; the
filename is `<model>_<first 8 characters of the run id>_<table>.csv`.

### 17.4 The reference run lives in the URL, not the database
Where should "I pinned run 3f2a…" be remembered? Four places were considered (the plan's D6):
React state (lost on reload), the URL, the browser's localStorage, or a database flag.

- A **database flag** would be global: there is no login, so pinning a run would pin it for
  everyone using the deployment. A pinned run is one person's working choice, not part of the
  scientific record.
- The **URL** (`?ref=<run_id>`) survives a reload, can be copied to a friend, and mirrors
  `?run=` for reopening a run (Part 16.2). On load, the page recomputes the run (17.1).

But a run id is only useful if the run can be computed again from the log:

<!-- src: frontend/src/components/useReferenceRun.ts:38-45 -->
```ts
/** Why a run cannot be pinned by its id (and so is kept in memory), or null if it can. */
function heldInMemory(response: ModelResponse): Provenance | null {
  // A saved upload profile has a record, but recomputing it needs the file again.
  if (isModelResponse(response, "quant.dataset_profile") && response.dataset.source === "upload")
    return { kind: "memory", why: "upload" };
  if (!response.metadata.experiment_saved) return { kind: "memory", why: "unsaved" };
  return null;
}
```

An **unsaved** run has no record. A saved profile of an **uploaded file** has a record, but
recomputing it needs the file, which the server never keeps (Quant guide, Part 6.4). Both are
held in the tab's memory only, and the page says so: "held in this tab, lost on reload". The
page tells you where the reference's curves came from, every time.

A reference is drawn only over runs of the **same model** (projectile over projectile), with a
warning when the two used different model versions, since different code could explain part
of the difference. The dataset profile has no curves to overlay; it is compared in the table.

### 17.5 Relative change, and why a reference of 0 is undefined **[IB Maths]**
For each summary value, with reference value `a` and new value `b`, the table shows:
- the **change** `b − a`, in the value's own units;
- the **relative change** `(b − a) / |a|`, as a percentage.

<!-- src: frontend/src/lib/reference/compare.ts:1136-1154 -->
```ts
export function summaryDiff(reference: ModelResponse, current: ModelResponse): SummaryRow[] {
  const [a, b] = [summaryFields(reference), summaryFields(current)];
  return fieldNames(a, b).map((field): SummaryRow => {
    const [ref, cur] = [a[field], b[field]];
    if (isNumber(ref) && isNumber(cur)) {
      const absolute = cur - ref;
      return {
        field,
        kind: "number",
        reference: ref,
        current: cur,
        absolute,
        relative: ref === 0 ? null : absolute / Math.abs(ref),
      };
    }
    const equal = field in a && field in b && same(ref, cur);
    return { field, kind: "other", reference: ref, current: cur, equal };
  });
}
```

Why `|a|` and not `a`? Take `a = −4` and `b = −5`: the value went *down* by 1. With `|a|`,
`(−5 − (−4)) / 4 = −25%`, a decrease, as it should read. With `a` you would get `+25%`.

Why is it **undefined** when `a = 0` (line 222)? Relative change asks "how big is the change
compared with where you started?" If you started at 0, any change, however small, is
infinitely many times 0, and `0 → 0` gives `0/0`, which has no value at all. So the code
stores `null` and the table shows "—", never `Infinity`. A finite but enormous ratio (a tiny
reference such as 1e-300) can overflow to `Infinity` too; that is also shown as "—". Values
that are not numbers (text, true/false, a missing value) are only marked "equal" or
"changed": a `null` is never treated as 0.

### 17.6 Why replay tolerances are not significance tests **[IB Physics/Econ: uncertainty]**
Replay (Part 15.4) has tolerances: "the range may move by 1 part in 10¹² between machines".
It would be easy to reuse them here and print "within tolerance" next to each change. The
table deliberately does not, for two reasons:
- **Different question.** A replay tolerance asks: did *the same run*, computed again,
  reproduce itself, allowing for rounding? Two pinned runs are *different scenarios*. Saying
  their difference is "within tolerance" would only mean "as small as rounding noise", and it
  would read as "no real difference", which nobody tested.
- **No randomness to test against.** "Significant" in statistics means "larger than random
  variation would plausibly produce". These models are deterministic: the same inputs always
  give the same numbers, so a difference between two runs is exactly the model's response to
  the changed inputs. Whether a 3% change in steady-state capital *matters* is a judgement
  about your question (an IB Economics evaluation point), not something a table can compute.

When models with random shocks arrive (Phase 3 Monte Carlo runs, the Phase 5-6 statistics),
they will report their own uncertainty, validated in their own way.

Finally, the table rebuilds in the browser the field names the backend stores. A copy can
drift, so a Playwright test (`e2e/stored-fields.spec.ts`) saves one real run of each model and
requires the browser's fields to equal the stored record's exactly.

### 17.7 The JSON export
`GET /experiments/{id}/export` gives `{export_version: 1, exported_at, record}`, where
`record` is exactly what the experiment log shows for that run. The **version number** is
the important part: if a future SimForge reads exports back in (or builds reports from
them), it can check which format it was given, instead of guessing. The export holds the
record, not the series: the series can always be recomputed (17.1).

### 17.8 Checkpoint
1. A reference run loads with "recomputed, not bit-identical". Is that a bug? What two extra
   facts would you look up to decide, and which route gives them?
2. Why can the server not make the CSV of an unsaved run?
3. Explain in one sentence each why `=1+1` in a column name is prefixed, but `-1` in a data
   column is not.
4. A summary value goes from 0 to 0.002. What does the table show in each change column, and
   why?

### 17.9 Exercises
- **E17.1** Write the RFC 4180 CSV line (three fields) for: the text `a,b`, the number
  `-2.5`, and the text `He said "no"`. Then add a fourth field, the text `@SUM(A1)`, and write
  it as SimForge would.
- **E17.2** In a browser console, find a decimal number with at most 3 digits after the point
  that `String` writes with more digits after a single addition (like `0.1 + 0.2`). Explain
  why writing it with 15 significant digits would change the value.
- **E17.3** Pin a Solow run, change only the policy year and run again. Before looking,
  predict which summary values have a change of exactly 0, and explain why using the model
  (Economy guide).
- **E17.4** Open a page with `?ref=` set to a run id that does not exist. Predict what the
  page shows and whether the rest of the page still works, then check.
- **E17.5** (stretch) Suggest a case where a relative change based on `|a|` is misleading
  even though `a ≠ 0`. What would you show instead?

### 17.10 A public site, and runs that stay in your own browser
**Intuition first.** On your own computer, the experiment log is a notebook on your desk. Put
SimForge on a public server and that same notebook lies on a library table: every stranger could
read your runs and rename them. There are no accounts, so the server cannot tell visitors apart.
The public site therefore stores nothing. It works out the answer, hands the saved run back, and
the visitor's own browser keeps it (`lib/runs/browserRuns.ts`, in the browser's *local storage*).

| | On your computer | On the public site |
|---|---|---|
| Setting `SIMFORGE_RUN_STORAGE` | `server` (default) | `browser` (set in `backend/hosted.py`) |
| Who keeps a saved run | the SQLite file | the visitor's browser, the last 200 |
| Replay | the server looks the run up | the browser sends the run with the request |

**The trap.** A run carries the hash of its inputs (Part 15.1), and a hash changes if even one
character of the text changes. Python writes the number one as `1.0`; JavaScript has only one kind
of number, reads `1.0` and writes `1`. The value is the same but the text is not, so the first
version refused every honest replay as "changed". The browser now keeps the server's text exactly
as it arrived and never rewrites it.

**What the server still checks.** Anything a browser sends could have been edited. The server
checks the hash, then rebuilds the request through the same limits as any other run. An edited run
can only mislead the person who edited it.

**Trade-off:** privacy without accounts, in exchange for runs that do not follow you to another
device and disappear if the browser's data is cleared.

*Checkpoint:* a friend opens your link ending in `?ref=<run id>` on the public site and is told the
run is not saved in their browser. Why can the server not help?

---

## Part 18 — Quadratic drag: checking a model with no exact answer

Roadmap 2.1 adds a second projectile page, `/physics/projectile/quadratic-drag`, where air
resistance grows with the **square** of the speed: `F = −c|v|v`. This is much closer to the
drag a thrown ball really feels. It also raises a new problem for SimForge. The linear-drag
model (Parts 2-3) has an exact formula, so every numerical answer could be compared with the
truth. For quadratic drag in 2-D there is **no** exact formula. So how do we know the
computer's answer is right? This Part is mostly about that question.

### 18.1 Why air resistance grows like v² for a fast ball **[IB core idea]**
**Intuition first.** A ball moving through air has to push air out of its way. In one second
it sweeps through a "tube" of air of cross-section `A` and length `v`, so volume `A·v` and
mass `ρAv` (ρ is the air's density, about 1.2 kg/m³). It shoves that air sideways and forwards
at a speed that is roughly proportional to `v`. Force is the rate of change of momentum, so

```
force ≈ (mass of air hit per second) × (speed given to it) ∝ (ρAv) × v = ρAv²
```

Double the speed and you hit twice as much air per second, *and* hit each kilogram twice as
hard: four times the force. The standard way to write it is

```
F = ½ ρ C_d A v²      so      c = ½ ρ C_d A   (kg/m)
```

where `C_d`, the **drag coefficient**, is a pure number (no units) that depends on the shape
(about 0.5 for a smooth ball over a wide range of speeds). The argument above explains the
`v²`; it does not predict `C_d`, which is measured.

**What about IB's Stokes's law?** IB Physics gives `F = 6πηrv`, which is *linear* in `v`. Both
are right, for different regimes: Stokes's law is for small, slow objects in a thick fluid
(a ball bearing sinking in oil, a mist droplet), where the fluid's stickiness (viscosity η)
dominates. For a fast ball in air, pushing the air's mass aside dominates, and the force goes
like `v²`. The physics behind which regime you are in (the Reynolds number) is beyond this
guide; SimForge simply offers both laws as separate models.

**A worked number** (scratch script; the inputs are typical textbook values, **assumed, not
measured**): a tennis ball, `m = 57 g`, diameter 6.7 cm, `C_d = 0.55`, `ρ = 1.2 kg/m³`. Then
`A = 3.53 × 10⁻³ m²` and `c = 1.16 × 10⁻³ kg/m`.

> ⚠️ **Name clash: `b`, `c` and `C_d`.** Three different "drag numbers" appear in SimForge:
>
> | Symbol | Meaning | Units | Model | Field name |
> |---|---|---|---|---|
> | `b` | linear drag coefficient, `F = −b v` | kg/s | linear (`physics.projectile`) | `drag_coefficient` |
> | `c` | quadratic drag constant, `F = −c\|v\|v` | kg/m | quadratic (`physics.projectile.quadratic_drag`) | `drag_constant` |
> | `C_d` | the dimensionless drag coefficient in `c = ½ρC_dA` | none | neither (explained here only) | — |
>
> The new field is called `drag_constant` precisely because "drag coefficient" usually means
> `C_d`, and the linear model already uses `drag_coefficient` for `b`. Likewise `k = b/m`
> (1/s) in the linear model and `κ = c/m` (1/m) here are different quantities with different
> units.

### 18.2 The equations, and why x and y no longer separate **[IB core → IB HL]**
Newton's second law with gravity and the drag force `−c|v|v` (it points against the velocity,
and its size is `c v²`, because `|v|v` has size `v·v`). Dividing by `m` and writing
`κ = c/m` (units 1/m):

```
dvx/dt = −κ |v| vx           dvy/dt = −g − κ |v| vy           |v| = √(vx² + vy²)
```

Compare the linear model: `dvx/dt = −k vx`, `dvy/dt = −g − k vy`. There, the horizontal
equation contains only `vx` and the vertical one only `vy`. They are **independent**, which is
why Part 3 could solve each on its own. Here, the speed `|v|` contains *both* components. How
fast the ball slows horizontally depends on how fast it is moving vertically, and the other
way round. The two equations are **coupled**, and that coupling is exactly what stops a
closed-form 2-D solution: the ODE has to be solved numerically (SciPy's `solve_ivp`, as on the
linear page, Part 2.3), and the state carries one extra number, the work done against drag
`W` (18.7): `[x, y, vx, vy, W]`.

There is one escape: if `vx = 0` (a throw straight up), then `|v| = |vy|` and the vertical
equation stands alone. That special case *does* have an exact solution (18.4-18.5), and it
becomes one of our checks.

### 18.3 Terminal speed as a force balance **[IB core]**
Drop the ball. At first it is slow, so drag is tiny and it accelerates at about `g`. As it
speeds up, drag grows like `v²`, until drag equals weight. Then the net force is zero and the
speed stops changing:

```
m g = c v_t²      ⇒      v_t = √(mg/c) = √(g/κ)      (m/s)
```

For the tennis ball: `v_t = √(0.057 × 9.81 / 0.00116) ≈ 21.9 m/s` (scratch script). A natural
time scale comes with it: `τ = v_t/g ≈ 2.23 s`, roughly "how long it takes to get close to
terminal speed".

In 2-D, the horizontal velocity keeps decaying (`dvx/dt = −κ|v|vx` always opposes `vx`), so a
long flight ends falling almost straight down: the velocity tends to `(0, −v_t)`. SimForge
shows `v_t` as an **exact** derived result (`null` in a vacuum, `c = 0`, because the terminal
speed would be infinite and JSON has no infinity), and a "speed against time" chart with a
`v_t` line.

### 18.4 Straight up: the rise, with `tan` **[IB HL]**
Throw straight up at `v₀` from height `h₀`. While rising (`v > 0`), gravity and drag *both*
point down:

```
dv/dt = −g − κv² = −g (1 + v²/v_t²)          (using κ = g/v_t²)
```

**Separate the variables** (Part 1.4): put every `v` on one side, every `t` on the other.

```
∫ dv / (1 + v²/v_t²) = −g ∫ dt
```

The left side is the standard integral `∫ dx/(a² + x²) = (1/a) arctan(x/a)` from the HL
formula booklet, after multiplying top and bottom by `v_t²`. It gives
`v_t arctan(v/v_t) = v_t φ₀ − g t`, with `φ₀ = arctan(v₀/v_t)`. Solve for `v`:

```
v(t) = v_t tan(φ₀ − t/τ)                     apex when v = 0:   t_a = τ φ₀
```

Integrating once more gives the height (with `s = t/τ`):

```
y(t) = h₀ + (v_t²/g) ln(cos s + (v₀/v_t) sin s)          H = (v_t²/2g) ln(1 + v₀²/v_t²)
```

where `H` is the apex height above the launch point. (Check: at `s = φ₀`,
`cos φ₀ + tan φ₀ sin φ₀ = 1/cos φ₀`, and `1/cos²φ₀ = 1 + tan²φ₀`.)

**A rounding trap you have met before.** When drag is weak, the argument of `ln` is very close
to 1, and `ln(1 + tiny)` computed naively loses digits, exactly like the cancellation in
Part 3.5. `log1p(x)` computes `ln(1 + x)` accurately for tiny `x`, so the code uses it. It goes
one step further, with the same idea as `ψ` and `φ` in Part 3: each formula is written as
**the vacuum answer times a correction factor** that tends to 1 as drag vanishes. With
`r = v₀/v_t`, the apex time `τ arctan(r)` becomes `(v₀/g) · arctan(r)/r`, and
`H = (v_t²/2g) ln(1 + r²)` becomes `(v₀²/2g) · ln(1 + r²)/r²`:

<!-- src: backend/src/simforge/physics/projectile/quadratic_reference.py:134-153 -->
```python
def apex_time(v0: float, v_t: float, g: float) -> float:
    """Time to the top of a vertical throw at v0 (m/s): t_a = tau atan(v0/v_t), in s (R1).

    Computed as (v0/g) * atan(r)/r with r = v0/v_t; the vacuum limit is v0/g.
    """
    _check("v0", v0)
    _check_vt_g(v_t, g)
    r = v0 * _inverse(v_t)
    return v0 / g * (math.atan(r) / r if r > 0 else 1.0)


def apex_height(v0: float, v_t: float, g: float) -> float:
    """Height gained by a vertical throw: H = (v_t^2 / 2g) ln(1 + v0^2/v_t^2), in m (R1).

    Computed as (v0^2 / 2g) * log1p(r^2)/r^2; the vacuum limit is v0^2 / 2g.
    """
    _check("v0", v0)
    _check_vt_g(v_t, g)
    r2 = (v0 * _inverse(v_t)) ** 2
    return v0**2 / (2 * g) * (math.log1p(r2) / r2 if r2 > 0 else 1.0)
```

| Line | Meaning |
|---|---|
| 139-140, 150-151 | Inputs are checked here too (finite, in their domain), because these functions are also used directly by tests and by the model, not only behind the API. |
| 141 | `r = v₀/v_t`. `_inverse(v_t)` is `1/v_t`, and exactly 0 in a vacuum, so `r = 0` there, with no `0 × ∞`. |
| 142 | The vacuum rise time `v₀/g` times `arctan(r)/r`. When `r = 0` the factor is taken as its limit, 1, so a vacuum uses this same line: no special case to get wrong. |
| 152-153 | The same pattern for the height: `r²` first, then `log1p(r²)/r²`, which is never computed as `ln` of a number that has already been rounded to 1. |

A test (`test_naive_apex_height_loses_digits_for_weak_drag`) computes the naive form at
`r = 10⁻⁴` and shows it losing digits against a 50-digit `decimal` reference, while this form
stays within `2 × 10⁻¹⁵`.

### 18.5 Coming down: the fall, with `tanh` **[IB HL → Beyond IB]**
After the apex the ball falls. Now gravity points down and drag points **up**: they oppose.
With `w = −v > 0` the downward speed, starting from rest at the apex:

```
dw/dt = g (1 − w²/v_t²)
```

Separate again. This time the integral needs **partial fractions** [IB HL]:

```
1/(1 − w²/v_t²) = ½ [ 1/(1 − w/v_t) + 1/(1 + w/v_t) ]
⇒  ∫ dw/(1 − w²/v_t²) = (v_t/2) ln((v_t + w)/(v_t − w)) = g s
```

where `s` is the time since the apex. Solving for `w` gives an exponential expression that
has a name, the **hyperbolic tangent**, `tanh x = (eˣ − e⁻ˣ)/(eˣ + e⁻ˣ)` [Beyond IB, but only
a shorthand]:

```
w(s) = v_t tanh(s/τ)            drop  d(s) = (v_t²/g) ln cosh(s/τ)
```

`tanh x` rises from 0 towards 1 and never passes it, which is the terminal speed of 18.3 in a
formula. The ball lands when the drop equals the apex height `Y = h₀ + H`. With
`X = gY/v_t²` (a pure number):

```
fall time     s_L = τ arcosh(eˣ)          impact speed   v_t √(1 − e^(−2X))
```

The plan wrote the fall time as `τ asinh(√expm1(2X))`, which avoids cancellation when `X` is
small (`expm1(x)` computes `eˣ − 1` accurately). Building it showed a second trap: for strong
drag and a long drop, `X` is large, and `e^(2X)` **overflows** (exceeds the largest double,
about 1.8 × 10³⁰⁸) once `2X > 709.8`. The code uses an identity with only positive terms that
cannot overflow, `arcosh(eˣ) = X + log1p(√(1 − e^(−2X)))`, again as "vacuum time × factor":

<!-- src: backend/src/simforge/physics/projectile/quadratic_reference.py:224-238 -->
```python
def fall_time(drop: float, v_t: float, g: float) -> float:
    """Time (s) to fall ``drop`` metres from rest: tau arcosh(e^X) with X = g drop / v_t^2 (R2).

    Uses arcosh(e^X) = X + log1p(sqrt(1 - e^(-2X))) (positive terms only, no overflow),
    written as sqrt(2 drop / g) times arcosh(e^X)/sqrt(2X), which tends to 1 as X -> 0.
    """
    _check("drop", drop)
    _check_vt_g(v_t, g)
    q = _inverse(v_t)
    xi = g * drop * q * q
    if xi < _FALL_FACTOR_ONE_BELOW:  # arcosh(e^X)/sqrt(2X) = 1 + X/6 + ...
        factor = 1.0
    else:
        factor = (xi + math.log1p(math.sqrt(-math.expm1(-2 * xi)))) / math.sqrt(2 * xi)
    return math.sqrt(2 * drop / g) * factor
```

| Line | Meaning |
|---|---|
| 233 | `X = g·drop/v_t²`, written with `q = 1/v_t` so that a vacuum gives `X = 0`. |
| 234-235 | For tiny `X` the factor is 1 + X/6 + …, which is 1 to rounding below 10⁻¹⁶: use 1 and avoid `0/0`. |
| 237 | `e^(−2X)` is at most 1, so nothing here can overflow; `−expm1(−2X)` is `1 − e^(−2X)` without cancellation when `X` is small. |
| 238 | The vacuum fall time `√(2·drop/g)` times the factor. |

A test (`test_plan_form_of_the_fall_time_overflows_for_strong_drag`) shows the plan's form
overflowing, and the formulas are checked against 50-digit `decimal` values from `X ≈ 10⁻¹²`
to `X ≈ 10⁹`.

**The whole vertical flight** (from the ground, `h₀ = 0`) simplifies nicely: `e^(2X) =
1 + v₀²/v_t²`, so the ball hits the ground at `v₀ v_t / √(v₀² + v_t²)`, which is less than
`v₀`: energy was lost to the air.

**Worked example** (scratch script; tennis ball of 18.1, `v₀ = 20 m/s` straight up from the
ground, `g = 9.81 m/s²`):

| Quantity | Quadratic drag (formulas above) | Vacuum |
|---|---|---|
| Rise time `t_a` | 1.65 s | 2.04 s |
| Apex height `H` | 14.8 m | 20.4 m |
| Fall time `s_L` | 1.83 s | 2.04 s |
| Total flight time | 3.48 s | 4.08 s |
| Impact speed | 14.8 m/s | 20.0 m/s |

The scratch script's RK4 integration (step 1e-5 s) agreed with the formulas' rise time, apex
height and flight time to 1e-10 (s or m) or better, an independent check of the derivation.

**Up and down are not mirror images.** In a vacuum the fall takes exactly as long as the rise.
With drag the fall takes *longer* (1.83 s against 1.65 s): going up, gravity and drag both
slow the ball; coming down, drag fights gravity. This gives the tests a checkable property
that needs no numbers at all.

### 18.6 The c → 0 limit **[IB HL]**
As `c → 0`, `v_t → ∞` and the formulas must become the vacuum ones. Use the Maclaurin series
(Part 3.6): `arctan x ≈ x` and `ln(1 + x) ≈ x` for small `x`.

```
t_a = τ arctan(v₀/v_t) ≈ (v_t/g)(v₀/v_t) = v₀/g
H   = (v_t²/2g) ln(1 + v₀²/v_t²) ≈ (v_t²/2g)(v₀²/v_t²) = v₀²/2g
```

which are the IB formulas for a vertical throw. The impact speed `v₀v_t/√(v₀² + v_t²)` tends to
`v₀`. For the full 2-D solver the tests check the limit numerically
(`test_vacuum_run_matches_the_textbook_formulas`): a run with `c = 0` must match the textbook
vacuum range `v₀² sin 2θ / g`, flight time and height. Those vacuum formulas
are **written in the tests**, not imported from the linear model's code, so that a bug shared
by both models could not hide.

### 18.7 The energy balance **[IB core]**
Where does the ball's energy go? Into the air, as work done against drag. The rate at which a
force does work is `F·v` (power, IB core). Drag points against `v` with size `c v²`, so it
removes energy at the rate `c v² × v = c|v|³`:

```
d/dt (½mv² + mgy) = −c|v|³          ⇒          KE + PE + W = E₀,   with dW/dt = c|v|³  (W in J)
```

SimForge integrates `W` alongside the motion, as the fifth state component, and checks that
`KE + PE + W` stays equal to the launch energy `E₀`. The page shows this "energy budget" as on
the linear page.

**A subtle but important rule from the plan:** `W` must be computed from the formula
`c|v|³` **directly**, not as `−F·v` using the code's own force function. Why? If the force
function had a bug, `−F·v` would carry the same bug, `W` would be "consistent" with the wrong
force, and the balance would still close. Computing `W` an independent way is what makes the
check able to fail (Part 14's lesson: a test must be able to fail). 18.11 shows a bug this
catches.

### 18.8 The hodograph invariant **[Beyond IB]**
The energy balance mixes the solver's answer with an integral (`W`) that the solver also
computed. Is there a check that tests genuinely 2-D motion with *no* extra integral? There is:
a combination of `vx` and `vy` that stays exactly constant. (The linear model had its own
invariant, Part 6.7.)

**The idea.** Describe the velocity by its size `v` and its direction, the angle `θ` above
the horizontal. Drag points exactly along `v`, so it can change the speed but **not** the
direction. Only gravity turns the velocity, and only its component perpendicular to `v`,
`g cos θ`, does that:

```
v dθ/dt = −g cos θ                        (circular-motion style: a_perpendicular = v·dθ/dt)
dvx/dt  = −κ v vx
```

Divide the second by the first (chain rule, `dvx/dθ = (dvx/dt)/(dθ/dt)`) and use
`v = vx / cos θ`:

```
dvx/dθ = κ vx³ / (g cos³θ)        ⇒        d(1/vx²)/dθ = −(2κ/g) sec³θ
```

Integrating `sec³θ` (a classic integration by parts, plus `∫ sec θ dθ`, both beyond the IB
booklet) and writing `sec θ = v/vx`, `tan θ = vy/vx` gives the invariant

```
I = 1/vx² + (κ/g) · [ v·vy/vx² + asinh(vy/vx) ]          constant, units s²/m²
```

(`asinh(tan θ)` equals `ln(sec θ + tan θ)` but avoids a cancellation late in a fall, when
`vy ≈ −v`.) Check the vacuum limit: with `κ = 0`, `I = 1/vx²`, and in a vacuum `vx` is
constant. ✓

Two conditions: `vx` must not be zero (a vertical launch has no `I`, so the response gives
`null` there), and `vx` never changes sign, because `dvx/dt` is proportional to `−vx`. So for
any launch with `vx₀ > 0`, `I` exists for the whole flight. The numerical check is how far `I`
drifts from its launch value `I₀`. One complication: late in a long flight `vx` decays towards
0, so the two big terms of `I` (each about `1/vx²`) grow enormous and nearly cancel, while `I`
itself stays at `I₀`. A tiny relative error in the state then moves `I` by about
`rtol/vx²`, and divided by `I₀` that "drift" was measured above 10¹⁷ in an accurate run. So
the residual is divided by the **size of the terms**, the largest `1/vx²` in the flight, which
makes it a relative error of the state. Its weakness: errors early in the flight, where
`1/vx²` is small, count for less.

The name: a **hodograph** is the curve traced by the tip of the velocity vector, and this
derivation works in velocity space, which is why the literature calls it the hodograph method.
The plan notes honestly that **no literature source was checked**: the reference is the
derivation above plus a numerical check.

The invariant itself (the input checks above these lines are omitted):

<!-- src: backend/src/simforge/physics/projectile/quadratic_reference.py:299-301 -->
```python
    q = _inverse(v_t)
    speed = np.hypot(vx_arr, vy_arr)
    return 1 / vx_arr**2 + q * q * (speed * vy_arr / vx_arr**2 + np.arcsinh(vy_arr / vx_arr))
```

and the residual the model reports:

<!-- src: backend/src/simforge/physics/projectile/quadratic_model.py:350-364 -->
```python
    if vx_min <= 0:
        return None, undefined
    v_t = setup.terminal_speed
    # A tiny positive vx can overflow 1/vx^2 or v vy / vx^2 (JSON has no infinity).
    with np.errstate(divide="ignore", over="ignore", invalid="ignore"):
        scale = float(np.max(1.0 / vx**2))
        inv = qr.hodograph_invariant(vx, sol.vy, v_t, setup.gravity)
        i0 = qr.hodograph_invariant(
            np.array([setup.air_vx0]), np.array([setup.vy0]), v_t, setup.gravity
        )[0]
        residual = float(np.max(np.abs(inv - i0)) / scale)
    if not (math.isfinite(scale) and math.isfinite(residual)):
        return None, undefined
    note = "max |I - I0| / max(1/vx^2) over the solver's step nodes."
    return residual, note
```

| Line | Meaning |
|---|---|
| 301 (reference) | `I` term by term: `1/vx²`, then `(1/v_t²)` (which is `κ/g`) times the bracket. `np.hypot` computes `v = √(vx² + vy²)` without overflow. |
| 350-351 | If the solver's `vx` has reached 0 or below, `I` is undefined. The *true* `vx` never does, but late in a very long fall it is far below `atol`, where the solver does not control its sign. The result is `null` with a reason, not a crash. |
| 354-360 | `1/vx²` for a tiny positive `vx` can overflow to infinity; `errstate` silences the warning, and line 361 turns an infinite result into `null` too, because JSON has no infinity. |
| 360 | The normalisation described above: `max |I − I₀|` divided by `max 1/vx²`. |

The per-run check compares this residual with a threshold built from the accuracy the solver
was asked for in the velocities, `rtol + atol/min(vx₀, v_t)`. (A first version used
`atol/v₀`; a review found it failed *correct* nearly vertical runs, where `vx₀` is tiny.)

### 18.9 Two proved bounds, and why the solver needs them **[Beyond IB]**
The linear model stops its integration at `2 × the exact flight time` and refuses "stiff" runs
by looking at `k·T` (`model.py`; SCIENTIFIC_VALIDATION, linear model). Without an exact flight time, what can replace it? A **proved
upper bound**.

1. **The speed never exceeds `max(v₀, v_t)`.** The rate of change of `½v²` is
   `−g vy − κv³ ≤ v(g − κv²)`, which is negative whenever `v > v_t`. So above `v_t` the ball
   can only slow down. In words: you cannot be pushed past terminal speed by gravity alone.
2. **The flight time is at most `vy₀/g + T_fall`.** Going up, drag adds to gravity, so the rise
   takes at most the vacuum time `vy₀/g` and climbs at most `vy₀²/2g`. Coming down, the
   largest the drag rate can be is `κV` with `V = max(v₀, v_t)` (bound 1), so the ball falls at
   least as fast as under **linear** drag with `k = κV`; `T_fall` is that linear-drag fall
   time, which has an exact formula.

The flight-time bound gives the **integration cap**. It is exact in a vacuum, so the cap is
*twice* the bound: a cap equal to the landing time could put the landing at the very end of the
interval, where rounding can hide the moment `y` changes sign.

<!-- src: backend/src/simforge/physics/projectile/quadratic_model.py:590-596 -->
```python
    t_bound = _flight_time_bound(setup)
    # Twice the proved bound: the bound is exact in vacuum, and a cap equal to the landing
    # time could leave the landing event at the very end of the interval, where rounding can
    # hide the sign change. The landing itself is found by the solver's event detection.
    sol = integrate(
        setup, method=solver.method, rtol=solver.rtol, atol=solver.atol, t_max=2.0 * t_bound
    )
```

The bound is also **loose**, far looser than the plan expected: the plan's check found 39.8 s
against a bound of 3989 s (about 100×), but measured across the allowed inputs it is loose by
up to about 7 × 10⁵ times. For a cap that does no harm (the solver stops at the landing
anyway). For the stiffness guard it did, which is the next section. That is the trade-off of
a proved bound: cheap and *guaranteed*, but sometimes very pessimistic.

### 18.10 The stiffness guard, redesigned **[IB core idea → Beyond IB]**
**Why a guard at all?** Part 6 showed that an explicit method (RK45 and DOP853 are explicit
Runge-Kutta methods) becomes unstable if its step is too long compared with how fast the
system "relaxes". Here the velocity relaxes at the **drag rate** `κ|v|` (units 1/s): drag
removes a fraction of about `κ|v|·Δt` of the velocity in a short time `Δt`. When the drag rate
is large, a stable step must be short, so a long flight needs a huge number of steps. The
linear model refuses an explicit run when `k·T` (drag rate × flight time) is above 10⁴.

**The plan's guard, and why it failed.** Quadratic drag has no exact flight time, so the plan
multiplied two proved upper bounds: the largest drag rate `κ·max(v₀, v_t)` and the flight-time
bound `T_bound`, and refused the run if the product exceeded 10⁴. Both factors are safe, but
both can be pessimistic, and **the product of two loose upper bounds is loose twice over**:
if each is 100 times too big, the product is 10⁴ times too big. A ball launched at
1000 m/s really is slowed hard, but only for the first moment; the rest of the flight is slow.
Measured on a grid of 1007 allowed inputs, the plan's rule refused 323 runs for an explicit
method, and **193 of them actually finish quickly** (at most 38 000 right-hand-side
evaluations). Its test case: `v₀ = 1000 m/s` at 60°, `v_t = 30 m/s` gives a product of
6.2 × 10⁵, refused, yet RK45 finishes it in under 1000 steps.

**The right measure of cost.** What sets an explicit method's work is not the *largest* drag
rate times the *longest possible* time, but the drag rate added up over the actual flight:

```
S = ∫ κ|v| dt      (the "drag time", no units)
```

Since `|v| dt` is the distance travelled along the path, `S = κ × path length`: the path
length measured in "drag lengths" `m/c`. Once the step is limited by stability, the number of
steps grows like `S` (measured for DOP853: 2.5 to 16 evaluations per unit of `S` above
`S = 100`). A ball that is fast only briefly has a small `S`, however large its peak drag rate.

**A proved bound on S, with small slack.** `S` is not known before the run, so the guard
needs an upper bound, and this one is built so its slack is **additive and logarithmic**
instead of multiplicative. The idea: `|v| ≤ |vx| + |vy|`, so `S ≤ κ(X + Y)`, where `X` is the
range and `Y` the total vertical distance travelled.

- *Horizontally*, drag slows `vx` at least as fast as `κvx²`, which solves to
  `vx ≤ vx₀/(1 + κvx₀t)`. Integrating gives `κX ≤ ln(1 + κ·vx₀·T_bound)`. The loose
  `T_bound` now sits *inside a logarithm*: 10⁵ times too big costs only about `ln(10⁵) ≈ 11.5`.
- *Vertically*, the climb is at most the exact vertical apex height at speed `vy₀` (18.4), and
  the ball comes down the climb plus `h₀` once: `κY ≤ ln(1 + vy₀²/v_t²) + κh₀`.

```
S ≤ ln(1 + κ·vx₀·T_bound) + ln(1 + vy₀²/v_t²) + κh₀
```

Because `S ≥ κh₀` (the ball must at least fall `h₀`), the bound exceeds the true `S` by at most
the two logarithms: measured, at most 27 on that grid. For a vertical throw every step is an
equality, so the bound is exact (a test checks this).

<!-- src: backend/src/simforge/physics/projectile/quadratic_model.py:238-256 -->
```python
    kappa, q = setup.kappa, _inverse_terminal_speed(setup)
    if kappa == 0:
        return 0.0
    horizontal = math.log1p(kappa * setup.air_vx0 * _flight_time_bound(setup))
    rise = math.log1p((setup.vy0 * q) ** 2)
    return horizontal + rise + kappa * setup.launch_height


def _guard(setup: QuadraticSetup, method: str) -> float:
    bound = drag_time_bound(setup)
    if method != "Radau" and bound > EXPLICIT_STIFFNESS_LIMIT:
        raise ModelDomainError(
            f"The flight travels up to {bound:.3g} drag lengths m/c (its drag time, the "
            f"integral of kappa |v| dt, is at most this), above the "
            f"{EXPLICIT_STIFFNESS_LIMIT:.0e} limit for {method}: an explicit method's step "
            "is limited by the drag rate, so the run would be prohibitively slow. Use "
            "method='Radau' for stiff problems."
        )
    return bound
```

| Line | Meaning |
|---|---|
| 238-240 | `q = 1/v_t`. In a vacuum `κ = 0`, so the drag time is exactly 0: no `0 × ∞` from `v_t = ∞`. |
| 241 | The horizontal term. `log1p` keeps it accurate when `κ·vx₀·T_bound` is small (weak drag). |
| 242 | The vertical climb term, `ln(1 + vy₀²/v_t²)`, again with `log1p`. |
| 243 | Plus `κh₀`, the fall from the launch height. |
| 248 | Only explicit methods are limited. Radau is *implicit* and L-stable: its step is not limited by the drag rate, so it gets no drag-time limit (on the grid, every run the plan's Radau limit would have refused finished in under 0.5 s). |
| 249-255 | The refusal is a `ModelDomainError`, which the API turns into a 422 whose message says what was compared ("up to", because it is a bound), with which limit, and what to do instead (use Radau). |

Result on the same grid: the new rule refused 130 runs, and **none** of them finished within
250 000 evaluations, so it refuses the runs that really are too slow. This was a design change
made while building (slice 2), recorded in the plan's "Amendments after building".

**Input rules found the same way.** Two more rules came from measurements, not from the plan:
`atol ≤ 0.01·min(v₀, v_t)` (far above the smallest velocity scale the solver does not control
the velocity at all, and runs took 10 s or more, mostly with Radau), and a drag-free flight of
at least 1 µs (shorter flights cannot be resolved: the solver locates the landing only to
about 10⁻¹⁵ s, and some crashed). Both are checked at the boundary, so a bad request gets a 422
with a reason instead of a slow or failed run.

### 18.11 A wrong force law that passes three tests **[Beyond IB idea]**
Here is a tempting bug. "Drag opposes motion in each direction," so someone writes

```
dvx/dt = −κ |vx| vx          dvy/dt = −g − κ |vy| vy          (WRONG)
```

It looks reasonable, and the units are right. Which checks catch it?

| Check | Catches the wrong law? | Why |
|---|---|---|
| Vertical throw against the exact `tan`/`tanh` solution | **No** | With `vx = 0`, `\|v\| = \|vy\|`: both laws give the same equation |
| `c → 0` against the vacuum formulas | **No** | Both drag terms vanish |
| Long vertical fall reaches `v_t` | **No** | Same vertical equation once `vx = 0` |
| Energy balance, `W` coded from `c\|v\|³` | **Yes** | The wrong force removes energy at `c(\|vx\|³ + \|vy\|³)`, not `c\|v\|³` |
| Hodograph invariant | **Yes** | Its derivation needs drag along `v`; the wrong force turns the velocity |
| Speed `≤ max(v₀, v_t)` | **Sometimes** | Off the axes the wrong drag is *weaker* than `c v²`, so a falling ball can pass `v_t` |

The three "No" rows test motion in which x and y do not interact, and the bug is precisely in
the interaction. Scratch-script numbers (tennis ball, 20 m/s at 45°, RK4 step 1e-4 s): with
the correct law the energy balance closed to 5e-15 of `E₀` and the invariant drifted
2e-14 relative; with the wrong law they were off by 0.15 of `E₀` and 0.23 relative, and the
range came out 27.7 m instead of 25.7 m (vacuum: 40.8 m). The tests include this wrong
law as a deliberate **mutant** that the suite must catch. They swap it in for the real force
function, then require the one-dimensional checks to *pass* (to prove they are blind to it)
and the energy and invariant checks to *fail*:

<!-- src: backend/tests/physics/test_quadratic_numerical.py:352-360 -->
```python
def wrong_coupling(vx: float, vy: float, kappa: float) -> tuple[float, float]:
    """The classic bug: each component dragged by its own speed, -kappa|vx|vx, -kappa|vy|vy."""
    return -kappa * abs(vx) * vx, -kappa * abs(vy) * vy


@pytest.fixture
def mutant(monkeypatch: pytest.MonkeyPatch) -> Callable[..., tuple[float, float]]:
    monkeypatch.setattr(qn, "drag_acceleration", wrong_coupling)
    return wrong_coupling
```

<!-- src: backend/tests/physics/test_quadratic_numerical.py:393-405 -->
```python
@pytest.mark.usefixtures("mutant")
@pytest.mark.parametrize(("v0", "angle", "h", "v_t"), TWO_D[:3])
def test_wrong_coupling_is_caught_by_energy_and_invariant(
    v0: float, angle: float, h: float, v_t: float
) -> None:
    s = make_setup(v0=v0, angle=angle, h=h, v_t=v_t)
    sol = solve(s)
    # The mutant removes energy at c(|vx|^3 + |vy|^3) instead of c|v|^3, a difference
    # comparable to the drag work itself: measured 0.16 to 0.34 of E0 here, and the invariant
    # residual 0.16 to 0.24. A floor of 1e-3 is safe and lies 1e5 times above the correct
    # law's tolerance (1e-8).
    assert energy_residual(s, sol) > 1e-3
    assert invariant_residual(s, sol) > 1e-3
```

| Line | Meaning |
|---|---|
| 352-354 | The bug, written out on purpose: each component dragged by its own speed. |
| 357-360 | A pytest **fixture**: `monkeypatch.setattr` replaces `drag_acceleration` inside the integrator module for the length of one test, then puts the real one back. This works because the integrator looks the force function up each time it is called (a comment in `quadratic_numerical.py` says so). |
| 390-392 | Applied to three 2-D cases (`TWO_D[:3]`) with the mutant in place. |
| 397-402 | With the bug, the energy residual and the invariant residual must both be *above* 10⁻³. Measured 0.16 to 0.34 and 0.16 to 0.24; the correct law stays below 10⁻⁸, 10⁵ times lower, so this floor cannot be crossed by accident. |

Building the tests found one correction to the plan, which had said "only the energy balance
and the invariant catch it": in some flights the mutant also breaks the proved speed bound
(measured 1.85% above `max(v₀, v_t)` for a horizontal launch below `v_t`), because off the
axes its drag `c(|vx|³ + |vy|³)/|v|` is weaker than `c|v|²`. That is not a reliable detector
(it happens only in some flights), but it is not blind either. The model's own per-run checks
fail too: with the mutant, the app would show the energy and invariant checks as failed
(`test_checks_fail_for_the_wrong_coupling`).

### 18.12 Why 2.1 is a new model, not an option on the old one
The obvious design would be a `drag_law` switch ("linear" or "quadratic") on the existing
projectile form. The plan rejects it (decision D2), and the reason is replay (Part 15).

- Every saved run stores its validated inputs as dumped, and an **input hash** of them
  (15.1). The linear model, the integrator study and the angle sweep all share one parameters
  schema. Add a field to it and every rebuilt request gains that field, so every *old* run of
  all three models would hash differently: replay would refuse each one with 409 ("this is no
  longer the same question").
- Their responses, and so their output digests, would change too, which means three version
  bumps and new golden runs for models whose physics did not change at all.

A new model, `physics.projectile.quadratic_drag` v1.0.0, with its own parameters and endpoint
(`POST /api/v1/physics/projectile/quadratic-drag/simulate`), is purely additive: nothing
stored changes, and the golden test checks that the existing models' digests stay identical.
The cost is about 40 lines of event-handling code copied from the linear solver; the plan
records it as a risk and leaves sharing it to roadmap 2.4. The UI follows the same logic: a
new page, linked both ways from the linear page, because the two forms differ (`b` in kg/s
against `c` in kg/m) and a linear and a quadratic run cannot yet be overlaid.

### 18.13 The code
The rise and fall formulas (18.4-18.5), the invariant (18.8) and the guard (18.10) are quoted
above. Three more pieces complete the picture.

**The input field and the drag-rate rule** (`quadratic_schemas.py`):

<!-- src: backend/src/simforge/physics/projectile/quadratic_schemas.py:66-91 -->
```python
    drag_constant: float = Field(
        default=0.01,
        ge=0,
        le=1e6,
        description="Quadratic drag constant c in kg/m (drag force F = -c|v|v; for a ball "
        "c = rho C_d A / 2). Not the dimensionless drag coefficient C_d, and not the linear "
        "model's b in kg/s. 0 means vacuum.",
    )
    gravity: float = Field(
        default=9.80665,
        ge=0.01,
        le=1000,
        description="Gravitational acceleration in m/s^2 (default: standard gravity).",
    )

    @model_validator(mode="after")
    def _drag_rate_in_range(self) -> Self:
        kappa = self.drag_constant / self.mass  # <= 1e12 1/m within the field bounds
        rate = max(kappa * self.initial_speed, math.sqrt(kappa * self.gravity))
        if rate > MAX_DRAG_RATE:
            raise ValueError(
                f"the largest drag rate in the flight, kappa max(v0, v_t) = {rate:.3g} s^-1 "
                f"(kappa = c/m), is above the {MAX_DRAG_RATE:g} s^-1 limit (drag would act in "
                "under 0.1 ms); lower drag_constant or raise mass"
            )
        return self
```

| Line | Meaning |
|---|---|
| 64-72 | `drag_constant` is `c` in kg/m, from 0 (vacuum) to 10⁶. The description names the two things it is *not* (the name clash of 18.1), because the API documentation and the form show it. |
| 80 | A Pydantic **model validator** runs after every single field has passed its own bounds, so it can check a *combination*. |
| 82-83 | The largest drag rate in the flight is `κ·max(v₀, v_t)` (by the speed bound, 18.9). Since `κ·v_t = √(κg)`, it is computed as `max(κv₀, √(κg))`, which is 0 in a vacuum instead of `0 × ∞`. |
| 84-89 | Above 10⁴ s⁻¹ (drag acting in under 0.1 ms, the linear model's limit) the request is refused with a 422 that says what to change. |

**The right-hand side** (`quadratic_numerical.py`), the five rates for the state
`[x, y, vx, vy, W]`:

<!-- src: backend/src/simforge/physics/projectile/quadratic_numerical.py:118-124 -->
```python
    def rhs(_t: float, s: FloatArray) -> FloatArray:
        vx, vy = float(s[2]), float(s[3])
        # Looked up at call time, so a test can substitute a wrong force law (mutation test).
        ax, ay = drag_acceleration(vx, vy, kappa)
        # dW/dt = c |v|^3, computed here from the velocity, independently of the force.
        power = c * (vx * vx + vy * vy) ** 1.5
        return np.array([vx, vy, ax, ay - g, power])
```

| Line | Meaning |
|---|---|
| 121 | The drag acceleration `−κ|v|v`, from the separate function `drag_acceleration`. It is looked up when called, so a test can swap in the wrong law (18.11). |
| 123 | `dW/dt = c|v|³`, computed from the velocity directly and **not** from line 121's force (18.7): a wrong force would not make `W` agree with it. |
| 124 | `dx/dt = vx`, `dy/dt = vy`, the two accelerations (gravity added to the vertical one) and the power. |

**The landing and apex events**, one copy shared with the linear solver since roadmap 2.4
(`landing.py`; both solvers hand their right-hand side to `landing.solve_to_landing`, which
runs SciPy with these two events and checks that the ground was reached):

<!-- src: backend/src/simforge/physics/projectile/landing.py:54-67 -->
```python
def hits_ground(t: float, s: FloatArray) -> float:
    # Launched from the ground, y = 0 exactly at t = 0. If the first step overshoots the
    # landing, SciPy would read 0 -> negative as a crossing and report landing at t = 0.
    # Treating the launch instant as "above ground" leaves only the real landing.
    return float(s[1]) if t > 0.0 else 1.0


def reaches_apex(_t: float, s: FloatArray) -> float:
    return float(s[3])


hits_ground.terminal = True  # type: ignore[attr-defined]
hits_ground.direction = -1.0  # type: ignore[attr-defined]  # only while descending
reaches_apex.direction = -1.0  # type: ignore[attr-defined]  # vy crosses zero going down
```

| Line | Meaning |
|---|---|
| 54-58 | The landing is where `y` crosses 0. Launched from the ground, `y = 0` exactly at `t = 0`; if the first step overshot the landing, the solver would read "0, then negative" as a landing at `t = 0`. Reporting `1.0` at the launch instant leaves only the real landing (a test launches at 0.1° with v₀ = 1 m/s, a flight shorter than the first step, and checks the landing time). |
| 61-62 | The apex is where `vy` crosses 0. |
| 65-67 | `terminal = True` stops the integration at the landing; `direction = −1` counts only crossings while descending. |

### 18.14 What the evidence does and does not show
The five checks, together: exact vertical flights (18.4-18.5), the vacuum limit (18.6),
terminal speed (18.3), the energy balance (18.7) and the invariant (18.8), plus the bounds
(18.9) holding on every step. None of them is "the exact 2-D answer", because there is none.
Each one checks a *consequence* the true solution must have. Together they make a wrong
answer very hard to hide, but a passing suite still does not prove the 2-D trajectory is
right to the last digit: it shows the solver solves the stated equations, as consistently as
these properties can detect. And, as always (SCIENTIFIC_VALIDATION, principle 5), none of it
shows that `F = −c|v|v` with a constant `C_d` describes a real ball: spin and a `C_d`
that changes with speed are left out (a steady wind is an option, Part 30).

**What was measured** (observed on one machine, 2026-10-27, not a guarantee; details and
versions in the quadratic-drag section of `SCIENTIFIC_VALIDATION.md`): at the default
tolerances (`rtol = atol = 10⁻¹⁰`), on 54 two-dimensional launches the flight time and range
agreed with an independent, tighter integration to `3 × 10⁻¹¹` relative or better, and the
energy and invariant residuals stayed below `6 × 10⁻¹⁰`; on 18 vertical launches the errors
against the exact `tan`/`tanh` flight were at most about `3 × 10⁻⁹`. Every check the app
shows, its threshold, and what the tests actually run are listed there too, with the known
limitations (for example, the invariant can be a number on one computer and `null` on
another in a very long fall, because there `vx` has decayed below what the solver controls).

**A check that cannot fail is not a pass** (v1.0.1, added after a review on 2026-11-10).
Each check compares a residual with a threshold of about `10⁴ × rtol`. At the default
`rtol = 10⁻¹⁰` that is `10⁻⁶`: a run whose energy is off by one part in a million fails. But
the form lets you choose `rtol` up to `10⁻³`, and then the threshold is `10`. The energy
residual is a fraction of `E₀`, so a threshold of 10 means "fail only if the energy is wrong
by more than 1000%": even a run that lost *all* its energy to a bug (a residual of 1) would
be under it. The first version showed a green "Pass" there. That was an overclaim: a test
that cannot come out "fail" tells you nothing by coming out "pass" (the same idea as a
measurement whose uncertainty is bigger than the quantity). Now, whenever the threshold
allows an error above 100%, the row shows the value and the threshold but says "Info" and
"uninformative at these tolerances" instead of a verdict. Nothing about the trajectory
changed; only the claim made about it did. (The oscillator of Part 20 follows the same rule.)

### 18.15 Checkpoint
1. Explain in two sentences, without equations, why doubling a fast ball's speed roughly
   quadruples the air resistance.
2. Why can the linear model solve x and y separately, but the quadratic model cannot? Point to
   the exact symbol responsible.
3. A ball is thrown straight up with quadratic drag. Does it take longer to go up or to come
   down? Give the physical reason, not the formula.
4. Why must the drag work `W` be computed from `c|v|³` and not from the code's force function?
5. A wrong force law passes the vertical, vacuum and terminal-speed tests. What do those three
   tests have in common that makes them blind to it?
6. Why would adding a `drag_law` field to the existing projectile form break replay of runs
   that were saved before the change?
7. The plan's guard multiplied the largest drag rate by the longest possible flight time.
   Both are safe upper bounds. Why did the product still refuse runs that finish quickly,
   and why does putting `T_bound` inside a logarithm fix most of that?
8. Why is the invariant's drift divided by the largest `1/vx²` and not by `I₀`?
9. A run at `rtol = 10⁻³` shows the energy check as "Info", not "Pass", although its
   residual is only `3 × 10⁻⁵`. Explain why the app refuses to call that a pass.

### 18.16 Exercises
- **E18.1** Using the momentum argument in 18.1, show that `ρAv²` has the units of a force.
  Then find the units of `c` and check they are kg/m.
- **E18.2** Estimate the terminal speed of a raindrop of radius 1.5 mm (take `C_d = 0.5` and
  water density 1000 kg/m³). Then compute the Stokes's-law terminal speed for the same drop
  (`η = 1.8 × 10⁻⁵ Pa s` for air) and explain which answer is more believable, and why.
- **E18.3** Starting from `dv/dt = −g(1 + v²/v_t²)`, derive `t_a = τ arctan(v₀/v_t)` yourself.
  Then use `arctan x ≈ x − x³/3` to find the first correction to the vacuum rise time `v₀/g`.
  Is the drag rise time shorter or longer, and does your correction agree?
- **E18.4** Use partial fractions to derive `w(s) = v_t tanh(s/τ)` from `dw/dt =
  g(1 − w²/v_t²)`. Then show that `v_t − w ≈ 2v_t e^(−2s/τ)` for large `s`, and find how many
  multiples of `τ` it takes for the gap to fall below one millionth of `v_t`.
- **E18.5** Show, from the equations of motion, that `d/dt(½mv² + mgy) = −c|v|³`. Then repeat
  the calculation with the wrong law of 18.11 and find the rate at which it removes energy.
  For which directions of motion do the two rates agree?
- **E18.6** Show that `I` in 18.8 reduces to `1/vx²` when `κ = 0`, and explain why that alone
  is a weak test of a solver. What part of `I` carries the real information?
- **E18.7** The flight-time bound in 18.9 compares quadratic drag with linear drag at
  `k = κ·max(v₀, v_t)`. Explain in words why a ball with this linear drag can never fall
  faster than the quadratic one. Then suggest why the bound becomes much looser at high
  launch speeds.
- **E18.8** (stretch) Late in a long flight, `1/vx²` grows like `e^(2gt/v_t)`. Propose two ways
  to measure the invariant's drift that do not blow up, and say what each could hide. Compare
  one of them with the normalisation SimForge chose (18.8).
- **E18.9** Show that `dvx/dt ≤ −κvx²` (use `|v| ≥ vx`) implies `vx(t) ≤ vx₀/(1 + κvx₀t)`, and
  integrate to get the horizontal term of the drag-time bound in 18.10. Then take a flight with
  `κ·vx₀·T_bound = 10⁶` and compare the plan's product rule with the logarithm: by how much does
  each over-estimate if the true value of `κ·vx₀·T` is 10?
- **E18.10** Open `/physics/projectile/quadratic-drag`, choose a launch at exactly 90° and then
  at 89°. Which checks appear or disappear, and why? Predict first, then look.

---

## Part 19 — Angle sweeps for both drag laws: finding a maximum you cannot write down

**Code:** `backend/src/simforge/physics/projectile/quadratic_angle_sweep.py` (roadmap 2.2,
commits `12436a9` to `174306f`), the request and response at the end of
`quadratic_schemas.py`, the route and registry entry at the end of `api/routes/physics.py`,
and the panel `frontend/src/components/QuadraticAngleSweepPanel.tsx`. The weak-drag formula
lives in a test-side helper, `backend/tests/physics/weak_drag_reference.py`. **Read after:**
Part 11 (the linear sweep, grids, Brent, flat peaks) and Part 18 (the quadratic-drag model).

The quadratic-drag page now has the same panel the linear page has: **"Range against launch
angle"**. Keep the speed, height, mass, drag and gravity fixed, try every angle from 0° to 90°,
draw range against angle and find the angle that throws furthest. On the linear page each
range came from an exact formula (Part 11.2). Here there is no formula for even *one* range
(Part 18), so every point on the curve is a full computer simulation. That changes three
things: the sweep is expensive, the best angle's accuracy has to be *estimated* rather than
read off, and we need new ways to know the answer is right.

### 19.1 Why drag lowers the best angle **[IB core idea]**
**Intuition first.** In a vacuum, 45° balances two things: a higher throw stays up longer, a
flatter throw moves forward faster. Drag tips the balance.
- A high lob spends a long time in the air, and drag keeps eating its horizontal speed for the
  whole of that time. So extra flight time is worth less than it was in a vacuum.
- Quadratic drag punishes speed: drag grows like `v²`, so the fast early part of every flight
  loses the most. A high throw climbs slowly and falls slowly, but its horizontal motion is
  still being braked all the way.

So the best angle moves below 45°, and further below as drag grows. The quadratic page shows
`42.98°` at its defaults (`v₀ = 20 m/s`, `c = 0.01 kg/m`, `m = 1 kg`, from the ground), and
the range falls from `40.79 m` (no drag) to `31.40 m`.

Is "below 45°" a theorem? Only partly. 19.3 *proves* it for weak drag, to first order. For
strong drag, and for "it keeps falling as drag grows", SimForge has measurements on grids of
cases, labelled **observed**. That difference matters, and the app keeps it.

### 19.2 One number for "how strong is the drag": ε **[IB core]**
Drag on the ball at its launch speed is `c·v₀²`; its weight is `m·g`. Their ratio is

`ε = c·v₀²/(m·g) = (v₀/v_t)²`     (no units; `ε = 0` in a vacuum)

because `v_t² = mg/c` (18.3). So `ε` says how many times the ball's weight the drag is at the
moment of launch. At the defaults, `ε = 0.01 × 400/(1 × 9.80665) = 0.41`: drag starts at 41%
of the weight.

⚠️ **Name clash.** Everywhere else in this guide `ε` means **machine epsilon** (1.7). In this
Part, `ε` is the **drag strength**, as in the code (`eps`), and machine epsilon is written
`ε_mach`.

### 19.3 How much lower: the weak-drag formula **[IB HL → Beyond IB]**
For small `ε` there is a result derived by hand for the 2.2 plan:

`θ* ≈ 45° − 6.02°·ε`     and     `R*/(v₀²/g) ≈ 1 − 0.784·ε`     (from the ground)

**Where it comes from, in outline.** Treat drag as a small change to the vacuum flight
(a **perturbation**). To first order in `ε` the range is

`R(θ) = (v₀²/g)·[sin 2θ − ε·F(θ)] + (terms of size ε²)`

where `F(θ)` is the fraction of range lost to drag, per unit `ε`. It is found by integrating
the drag along the *vacuum* path (the speed along the parabola, integrated over the flight,
using the path's symmetry about its apex):

`F(θ) = cos θ sin²θ + cos³θ sin θ·A + cos θ(1 + sin²θ)/4 − cos⁵θ·A/(4 sin θ)`, `A = asinh(tan θ)`

(Careful: `cos θ` here, not the drag constant `c`.) You do not need to derive `F` to use the
result; the IB-level step is the next one. The best angle is where the slope is zero:

`dR/dθ = (v₀²/g)·[2 cos 2θ − ε·F′(θ)] = 0`.

Near 45°, `cos 2θ ≈ −2(θ − π/4)` (the slope of `cos` at `π/2` is −1), so
`−4(θ − π/4) ≈ ε·F′(π/4)`, i.e. `θ* − π/4 ≈ −ε·F′(π/4)/4`. With
`F′(π/4) = (3√2 − ln(1 + √2))/8 = 0.420158` (per radian), and 180/π degrees per radian,
that is `−(57.2958 × 0.420158/4)·ε = −6.0183°·ε`. **`F′(π/4) > 0`, so the angle goes down.**

And the range? At a maximum the slope is zero, so moving the angle a little changes the range
only at second order (11.4: the drop goes like `δ²`). That leaves only the direct loss,
`F(π/4) = 7/(8√2) + (3/16) ln(1 + √2) = 0.783976`. The code computes both coefficients from
these closed forms, not from rounded decimals:

<!-- src: backend/tests/physics/weak_drag_reference.py:49-56 -->
```python
_LN_1_PLUS_SQRT2 = math.log1p(math.sqrt(2.0))  # = asinh(1)

# F(pi/4) = 7/(8 sqrt 2) + (3/16) ln(1 + sqrt 2): first-order loss of range at 45 degrees.
RANGE_COEFFICIENT = 7.0 / (8.0 * math.sqrt(2.0)) + 3.0 / 16.0 * _LN_1_PLUS_SQRT2
# F'(pi/4) = (3 sqrt 2 - ln(1 + sqrt 2)) / 8 (per rad). Positive, so drag lowers the angle.
F_PRIME_AT_45 = (3.0 * math.sqrt(2.0) - _LN_1_PLUS_SQRT2) / 8.0
# d theta* / d eps at eps = 0, in degrees: (180/pi) F'(pi/4) / 4 = 6.0183...
ANGLE_COEFFICIENT_DEG = math.degrees(F_PRIME_AT_45) / 4.0
```

| Line | Meaning |
|---|---|
| 49 | `ln(1 + √2)`, which is also `asinh(1)` (the `A` of `F` at 45°, since `tan 45° = 1`). `log1p(x)` computes `ln(1 + x)` without rounding `1 + x` first. |
| 52 | `F(π/4)`, the first-order loss of range at 45°: the `0.783976` above. |
| 54 | `F′(π/4)`, positive: the reason the best angle falls. |
| 56 | The slope `dθ*/dε` at `ε = 0`, in degrees: `6.0183…`. |

**How far does "first order" go?** Computed by the sweep (DOP853, 91 angles, `v₀ = 20 m/s`,
from the ground; a short script, 2026-10-29, one machine):

| ε | Sweep's best angle | 45° − 6.0183°·ε | Gap | Sweep's `R*/(v₀²/g)` | 1 − 0.784·ε |
|---|---|---|---|---|---|
| 0.01 | 44.9401° | 44.9398° | 0.00033° | 0.99224 | 0.99216 |
| 0.04 | 44.7644° | 44.7593° | 0.0051° | 0.96982 | 0.96864 |
| 0.1 | 44.4290° | 44.3982° | 0.031° | 0.92856 | 0.92160 |
| 0.408 (defaults) | 42.9758° | 42.5452° | 0.43° | 0.76982 | 0.68023 |
| 1 | 40.9775° | 38.9817° | 2.0° | 0.59361 | 0.21602 |
| 4.08 | 36.1188° | 20.4453° | 15.7° | 0.30013 | −2.2 |

When `ε` grows 4×, from 0.01 to 0.04, the gap grows about 16× (0.00033° → 0.0051°): the
leftover is of size `ε²`, exactly as "first order" promises. At the defaults the formula is
already 0.43° off, and at `ε = 4` it predicts a *negative* range. So: **the formula is a check
for weak drag, not a way to compute the answer.**

**Status, honestly.** The derivation was done by hand for the plan, and a reviewer re-derived
`F` by a different perturbation route (they agreed to 4 × 10⁻¹⁶). It was **not** checked
against any published source. The leftover `ε²` term is not bounded, so nobody has said how
small "weak" must be. "Below 45°" is therefore **proved to first order in ε**; beyond that it
is **observed**: in scratch measurements over `ε` from 10⁻³ to 10³ at three heights, every
curve had one peak, and from the ground the best angle fell all the way (44.994° → 40.98° →
20.34° at `ε` = 10⁻³ → 1 → 10³).

### 19.4 A sweep is about 100 runs of the 2.1 model **[IB core idea]**
There is no range formula, so each grid angle is **one complete quadratic-drag simulation**,
the same function the single-run page calls (`quadratic_model.run`), with the same guard,
events and checks. That gives a strong, simple test (**RS2**): every point of the sweep must
be *bit-identical* to a single 2.1 run at that angle, and the tests compare them exactly.

Two angles need no solver:
- **0° from the ground** is not a flight at all (a 2.1 request refuses it: the flight time would be zero). The sweep
  does not run it: range, time and height are exactly 0, labelled "no flight".
- **90°** is straight up: the 2.1 model sets `vx₀ = 0` exactly, so the range is exactly 0, and
  that run is also checked against the exact vertical flight (18.4-18.5).

At the defaults a sweep makes 98 runs: 90 grid angles (0° is skipped) plus 8 more for the
refinement (19.5). Each 2.1 check is then reported **over every run**: it passes only if every
run passed, and it shows the run closest to its limit and names its angle, so a single bad
angle cannot hide in an average.

### 19.5 Refining the best angle with Brent **[Beyond IB]**
This is the method of Part 11.3, and literally the same code: both sweeps call the shared
driver's `refine_maximum` (`numerics/sweep.py`, shown in 11.3). Take the best grid point, use
its two neighbours as a bracket, and let SciPy's bounded **Brent** search (golden-section
steps mixed with parabola fits) find the top of the curve inside it; if a grid point beats the
refinement, keep the grid point.

<!-- src: backend/src/simforge/physics/projectile/quadratic_angle_sweep.py:288-293 -->
```python
    def range_at(angle: float) -> float:
        return 0.0 if _no_flight(setup, angle) else solve(angle).numerical.range

    ranges = [p.range for p in points]
    best_angle, best_range, i = refine_maximum(range_at, grid, ranges, ANGLE_XATOL)
    uncertainty, note = _uncertainty(points, i, (best_angle, best_range), solver)
```

| Line | Meaning |
|---|---|
| 288-289 | The curve the driver searches: `range_at` runs one full 2.1 simulation at the angle Brent asks for (0° from the ground is "no flight", range exactly 0, with no solve). |
| 291-292 | The grid's ranges, then the driver: the refined best angle and range, and `i`, the index of the best grid point. |
| 293 | The accuracy estimate `u`, with a note saying what it is (19.6). |

Two things are new compared with the linear sweep. First, each of Brent's guesses is a whole
simulation, so the refinement costs about 6 to 19 extra runs. Second, Brent finds a **local**
maximum: if the curve had two peaks, it would climb whichever one is next to the best grid
point. Every curve measured had one peak, but that is evidence, not proof, so the response
reports the number of interior peaks on the grid, and the check is marked not passed if there
is more than one.

### 19.6 The flat top, and how accurately we know the best angle **[IB HL]**
**Intuition first.** Near a maximum, a curve is nearly flat (11.4). If the computed curve is
a tiny bit wrong, say every range is off by a millimetre, the top of the curve can slide
sideways by a *lot* more than you might expect, because a flat top barely changes height when
you move along it.

Make it precise. Near the top, `R(θ) ≈ R* − ½K(θ − θ*)²`, where `K = |R″(θ*)|` (m per rad²)
says how sharply the curve bends. Suppose every computed range is within `ε_R` metres of the
true one. The computed maximum `θ̂` is at least as high as the computed value at `θ*`, so in
truth `R(θ̂) ≥ R* − 2ε_R` (one `ε_R` from each end). Then `½K(θ̂ − θ*)² ≤ 2ε_R`, so

`|θ̂ − θ*| ≤ 2√(ε_R/K)`.

A **square root**: halving the range error only improves the angle by a factor of √2 ≈ 1.4.
SciPy cannot help: Brent finds the top of the *computed* curve to about 10⁻⁶°, but that is not
the top of the *true* curve.

SimForge turns this into an estimate `u` for every sweep:

<!-- src: backend/src/simforge/physics/projectile/quadratic_angle_sweep.py:223-232 -->
```python
    d2 = points[i + 1].range - 2 * points[i].range + points[i - 1].range
    if not d2 < 0:
        return None, (
            "No estimate: the grid curve is not bent downwards at its best point (second "
            f"difference {d2:.3g} m), so K, and with it u, is undefined."
        )
    step = math.radians(points[1].angle_deg - points[0].angle_deg)
    curvature = -d2 / step**2  # K, m/rad^2
    eps_r = SOLVER_ERROR_FACTOR * (solver.rtol * best_range + solver.atol)
    u = math.degrees(2 * math.sqrt(eps_r / curvature))
```

| Line | Meaning |
|---|---|
| 223 | The **second difference** `d₂ = R(θᵢ₊₁) − 2R(θᵢ) + R(θᵢ₋₁)`: the grid's version of a second derivative times `Δ²`. Negative at a maximum. |
| 224-228 | If the grid curve is not bent down here, there is no `K`, and no estimate: `null`, with the reason. (At an edge of the grid the estimate is also `null`, earlier in the function.) |
| 229-230 | `K ≈ −d₂/Δ²`, with the grid step `Δ` in radians. |
| 231 | `ε_R = 10·(rtol·R + atol)`: the project's usual *scale* for a solver's error (the same factor 10 as the replay rules). It is a convention, **not** a proved bound on the error. |
| 232 | `u = 2√(ε_R/K)`, converted to degrees. |

**A worked number** (the defaults, DOP853, computed by the code). The best grid point is 43°:
`R(42°) = 31.38386 m`, `R(43°) = 31.39986 m`, `R(44°) = 31.38228 m`, so `d₂ = −0.03358 m` and,
with `Δ = 1° = 0.017453 rad`, `K = 0.03358/0.017453² = 110.2 m/rad²`. With
`rtol = atol = 10⁻¹⁰`, `ε_R = 10 × (10⁻¹⁰ × 31.4 + 10⁻¹⁰) = 3.24 × 10⁻⁸ m`. Then
`u = 2√(3.24 × 10⁻⁸/110.2) = 3.43 × 10⁻⁵ rad = 0.00196°`. A range error of 32 nanometres
becomes an angle uncertainty of two thousandths of a degree.

**Why u is labelled an estimate, and why it is pessimistic.** Two honest caveats.
1. `ε_R` is a scale, not a guarantee, and the quadratic picture is only an approximation, so
   `u` is **not a bound**. The app says "42.98° ± 0.002° (estimate)".
2. Measured against an independent, much tighter integration, the sweep's best angle was
   wrong by only 2 × 10⁻⁸° to 8.5 × 10⁻⁷° in the seven cases tested, while `u` was 0.0020° to
   0.0030° there: `u` was at least about 2000 times too big. The reason: the solver's error is *smooth* in the angle. If every range
   is too long by nearly the same amount, the whole curve moves up and its top does not move
   sideways at all. Only the difference of the error between neighbouring angles moves the
   peak, and that is far smaller than `ε_R`. The argument above assumed the worst case, an
   error that is `+ε_R` at one angle and `−ε_R` at the next, which a smooth error never does.

So `u` is safe to quote and the app shows the angle to two decimals, which `u` supports; the
true accuracy is better, but that is an observation, not something the code can promise.

### 19.7 A work budget, counted in evaluations, not seconds **[IB core idea]**
A default sweep with DOP853 used 16 675 evaluations of the right-hand side (the function that
computes the accelerations, 18.13) and took 0.29 s; the same sweep with Radau used 189 011 and
took 5.6 s (2026-10-29, one machine). At tight tolerances and strong drag a single Radau run
can take seconds. Without a limit, one request could keep the server busy for minutes, and the
browser would give up first: requests pass through the Next.js server, whose proxy stops
waiting after **30 s**.

So every sweep has a **budget**: at most 300 000 right-hand-side evaluations in total, checked
after each run.

<!-- src: backend/src/simforge/physics/projectile/quadratic_angle_sweep.py:259-277 -->
```python
    budget = WorkBudget(max_rhs_evaluations)

    def solve(angle_deg: float) -> QuadraticComputation:
        computation = quadratic_model.run(_at(setup, angle_deg), solver, n_samples=N_SAMPLES)
        runs.append(SweepRun(angle_deg, computation))
        try:
            budget.charge(computation.numerical.n_rhs_evaluations)
        except WorkBudgetExceededError as exc:
            if len(points) < n_angles:  # this run is grid point number len(points) + 1
                progress = f"after {len(points) + 1} of {n_angles} angles"
            else:
                n_refine = len(runs) - sum(p.flew for p in points)
                progress = f"after all {n_angles} angles and {n_refine} refinement runs"
            raise ModelDomainError(
                f"The sweep needed more than {max_rhs_evaluations:,} right-hand-side "
                f"evaluations ({exc.total:,} {progress}); use fewer angles, a looser tolerance, "
                "or DOP853 where the drag-time bound allows."
            ) from exc
        return computation
```

| Line | Meaning |
|---|---|
| 259 | The budget, from the shared sweep driver (`numerics/sweep.py`): a running total that raises once it goes over the limit. |
| 262 | One full 2.1 run at this angle (`_at` builds the launch at the new angle, as the 2.1 route does). `N_SAMPLES = 10`: the trajectory is thrown away, so it is resampled as cheaply as allowed. |
| 263-265 | Remember the run (its checks are aggregated later) and charge its evaluations to the budget. |
| 266-271 | Over budget: say how far the sweep got (a grid angle, or the refinement). The driver knows nothing about angles, so the sweep writes its own message. |
| 272-276 | Refuse with a 422 that says what to change. |

**Why evaluations and not seconds?** A time limit depends on how busy the machine is, so the
same request could succeed now and fail in a minute; a replay of a stored run could fail where
the original succeeded. A count of evaluations is the same every time on the same machine.
(Not across machines: 19.9.) The check happens *after* a run, so at most one run in progress
can overshoot.

**Why 300 000?** It was measured, not guessed: 540 sweeps over speeds, drag strengths,
heights, methods and tolerances. Each evaluation costs about 9-15 µs for the explicit methods
and 34-42 µs for Radau, so Radau sets the worst wall time. At 3 × 10⁵ the slowest refusal took
11.4 s, leaving room for a machine twice as slow inside the 30 s; at 5 × 10⁵ it took 19.4 s,
too close. 3 × 10⁵ admits every sweep at the 2.1 defaults with every method, but refuses about
half of the Radau sweeps measured at default tolerances with 91 angles: the message tells you
to use fewer angles (the quadratic page has a "Number of angles" field), a looser tolerance,
or DOP853 where the stiffness guard allows.

Two cheaper checks run **before** any solve: the 2.1 stiffness guard (18.10) at every grid
angle, which refuses an explicit method at once and names the worst angle; and the 2.1 input
rules, checked once at the sweep's **smallest flown angle**:

<!-- src: backend/src/simforge/physics/projectile/quadratic_schemas.py:303-308 -->
```python
    def smallest_flown_angle(self) -> float:
        """0 degrees from a height; from the ground (where 0 degrees is no flight) the first
        grid step, taken from the sweep's own grid so it is the very angle that is run."""
        if self.parameters.launch_height > 0:
            return 0.0
        return float(np.linspace(0.0, 90.0, self.n_angles)[1])
```

The shortest flight is the flattest one (the drag-free flight time grows with the angle), so
if "at least 1 µs" (18.10) holds there, it holds at every grid angle. (One gap was found while
building: from the ground, Brent can try angles *below* the first grid step. The rule still
holds there for a different reason, the drag-rate limit, explained in the comment beside this
function; its last step is observed, not proved.)

### 19.8 Why a new model again
The obvious design would be a `drag_law` option on the existing sweep. It is rejected for the
reason of 18.12, replay: the linear sweep stores its parameters as dumped and hashes them
(15.1). A new field would change every stored linear sweep's input hash, and replay would
refuse every one of them. A quadratic sweep also needs inputs the linear one does not have
(`drag_constant` in kg/m, and the solver settings, because there is no exact range). So it is
a new model, `physics.projectile.quadratic_angle_sweep` v1.0.0, with its own endpoint
(`POST /api/v1/physics/projectile/quadratic-drag/angle-sweep`) and registry entry:

<!-- src: backend/src/simforge/api/routes/physics.py:755-765 -->
```python
QUADRATIC_ANGLE_SWEEP = ModelEntry(
    info=qas.MODEL_INFO,
    request_type=QuadraticAngleSweepRequest,
    compute=_quadratic_sweep_run,
    # The launch angle does not affect a sweep, so it is left out of the hashed inputs (and a
    # rebuilt request uses the default angle), as for the linear sweep.
    inputs=lambda req, _: {
        "parameters": req.parameters.model_dump(exclude={"launch_angle_deg"}),
        "solver": req.solver.model_dump(),
        "n_angles": req.n_angles,
    },
```

| Line | Meaning |
|---|---|
| 756-758 | The model's identity, its request type and the function that computes it. |
| 759-765 | The **hashed inputs**: the parameters without the launch angle (a sweep tries every angle, so the field is unused, as in 11.5), the solver settings, and the number of angles. Change any of these and it is a different question. |

On screen, both pages share one panel. `AngleSweepPanel.tsx` became a generic `SweepPanel`
with a small **adapter** per model: how to run it, how the note under the graph says the curve
was obtained (an exact formula, or step by step with DOP853), whether to draw the exact drag-free curve
dashed beside it, and whether to show an angles field. The linear page behaves exactly as
before. "Both drag laws" therefore means each law's sweep on its own page; drawing linear and
quadratic results on one chart needs a rule for which `b` matches which `c`, which is a
separate decision the roadmap has not made.

### 19.9 Replay: what may move on another computer
Each stored number has its own rule (15.4), and each rule has a reason:
- **Best range:** the 2.1 solver rule, `10·(rtol·R + atol)`.
- **Best angle:** within `max(10⁻⁵°, u)`, the run's own estimate, with the linear sweep's
  floor for Brent's stall.
- **u itself:** it comes from a second difference of three ranges, so if each range may move
  by `dR`, `d₂` may move by up to `4·dR`; `u` goes like `1/√K`, so it moves by half of `K`'s
  relative change, at most `2·dR/|d₂|`. The rule follows from that argument, and was then checked by
  **emulating another CPU**: every drag evaluation multiplied by `1 ± 1` or `2` units in the
  last place, 892 reruns. Every value stayed well inside its rule.
- **The evaluation count** is compared **exactly**: a different number of evaluations is a
  different computation. But in the same emulation it changed in **479 of 892** reruns, because
  a last-bit change can flip one of the solver's step decisions in one of ~100 runs. So a
  replay on another computer will often say "differs" on that count alone, even when every
  physical number agrees. That is a known, documented limitation, not a bug.

### 19.10 What the evidence does and does not show
**Shown** (tests, every push): the vacuum sweep reproduces 45° and `v₀²/g` and the exact
optimum from a height (RS1); every point equals a single 2.1 run (RS2); for weak drag the
sweep's residual from the first-order formula shrinks like `ε²` (RS3), and a wrong force law
fails that test; at stronger drag the best angle agrees with an independent integration
within `u` and within `2 × 10⁻⁵°` (RS4); 0° and 90° are exact (RS5); every 2.1 check passes in
every run of the tested sweeps (RS6); the budget and the guard refuse cleanly; no corner of
the allowed inputs gives a server error.

**Not shown:** that the curve has one peak for every allowed input (observed only); that the
best angle falls as drag grows outside the measured cases; that the weak-drag formula agrees
with the literature (not checked); that `u` is a bound (it is an estimate). Every limitation of
the 2.1 model (Part 18.14) applies at every angle. The full list, with every measurement and
the versions used, is in the quadratic angle-sweep section of `SCIENTIFIC_VALIDATION.md`.

### 19.11 Checkpoint
1. Explain without equations why air resistance lowers the best launch angle.
2. What does `ε = (v₀/v_t)²` compare? Why is it a better measure of "strong drag" than `c`
   alone?
3. The weak-drag formula moves the best angle at first order in `ε`, but the best *range*
   changes only through `F(π/4)` at that order. Why does moving the angle not change `R*` at
   first order?
4. Why does an error of a few times 10⁻⁸ m in each range give an angle uncertainty of about
   0.002°? Where does the square root come from?
5. Why is `u` hundreds of times (or more) larger than the measured error? What property of the
   solver's error is responsible?
6. Why is the sweep's budget counted in right-hand-side evaluations and not in seconds?
7. Why does an exact evaluation count make a poor replay check across different CPUs?
8. "The best angle is below 45°": which part of that statement is proved, and which part is
   only observed?

### 19.12 Exercises
- **E19.1** Using the table in 19.3, estimate the coefficient of the `ε²` term in the best
  angle (assume the gap is `a·ε²` and fit `a` from two rows). Use it to predict the gap at
  `ε = 0.2`, then check your prediction with the app (choose `c` to make `ε = 0.2` at
  `v₀ = 20 m/s`, `m = 1 kg`).
- **E19.2** Show that `cos 2θ ≈ −2(θ − π/4)` near `θ = π/4`, and use it to derive
  `θ* − π/4 ≈ −ε·F′(π/4)/4` from `2 cos 2θ − ε·F′(θ) = 0`. Then convert `F′(π/4) = 0.420158`
  into the `6.02°` per unit `ε`.
- **E19.3** In a vacuum from the ground, `R = (v₀²/g) sin 2θ`. Find `K = |R″(45°)|` and show
  that `u = 2√(ε_R/(4R*))`. For `v₀ = 20 m/s` and `rtol = atol = 10⁻¹⁰`, compute `u` in
  degrees, and compare it with the "± …" the app shows for a sweep with `c = 0`.
- **E19.4** The grid's second difference over a step `Δ` gives `K·sin²Δ/Δ²` for `sin 2θ`, not
  `K`. Show this, and find how big the error in `u` is on a 1° grid. Should SimForge worry
  about it?
- **E19.5** Run a default sweep with Radau, then with DOP853, and compare the "Runs and solver
  evaluations" rows. Predict, before running, roughly how the number of evaluations changes if
  you halve the number of angles, and explain why it does not exactly halve.
- **E19.6** Explain, in your own words, why a sweep that is accepted on one computer could be
  refused by the budget on another, even with the same code and inputs.
- **E19.7** (stretch) Set up a launch from a height of 5 v₀²/g and sweep several drag
  strengths in the app. Does the best angle keep falling? Compare with the "nearly flat"
  observation in 19.3's status paragraph, and explain physically why strong drag makes the
  launch height stop mattering.
- **E19.8** (thinking about tests) Imagine a bug that computes `u` with `Δ` in degrees instead
  of radians. By what factor would `u` be wrong, and which test in
  `backend/tests/physics/test_quadratic_angle_sweep.py` would catch it?

---

## Part 20 — Oscillators: springs, damping and resonance

**Code:** `backend/src/simforge/physics/oscillator/` (roadmap 2.3): `analytical.py` (the exact
solution, pure), `numerical.py` (the scaled SciPy solve), `model.py` (limits, per-run checks),
`schemas.py` (the request and response); the page is `frontend/src/components/OscillatorLab.tsx`
at `/physics/oscillator`. **Read after:** Part 3 (an exact answer to compare with), 6.7 (an
invariant as a check) and 1.7 (floating point). Plan and decisions:
`docs/plans/ROADMAP_2_3_PLAN.md`.

A mass `m` on a spring `k`, with a damper `b` and a push `F₀ cos ωt`:
`m ẍ + b ẋ + k x = F₀ cos ωt`. One equation holds simple, damped and driven motion. Unlike
projectiles, **every case has an exact answer**, so the numerical solve is checked against it on
every run. The interesting engineering is making that exact answer *accurate in floating point*.

**IB labels** (only what `docs/IB_FOUNDATIONS.md` lists): simple harmonic motion is the C.1
topic (P5 there). Damping, driving, resonance and Q are **verify against the IB guide**: C.4
there is "Standing waves and resonance", not these. The exact unified solution is **[Beyond IB]**.

### 20.1 Simple harmonic motion: the spring pulls back, the mass overshoots **[IB core, C.1]**
**Intuition.** Pull the mass right; the spring pulls it left, harder the further you pulled. It
speeds up towards the middle, overshoots, and the spring now pulls it right. It swings forever
(no damping). The force `−kx` points back towards the middle and grows with the distance. That
is the whole definition of SHM.

- **Angular frequency** `ω₀ = √(k/m)` (rad/s). A stiffer spring or a lighter mass is faster.
- **Period** `T = 2π/ω₀`, and it does **not** depend on how far you pulled. A small swing and a
  big swing take the same time (a surprise worth trying on the page: change `x₀`, not `k`).
- **Energy swaps:** `½kx²` (spring) and `½mv²` (motion) trade places while the sum is constant.
  The page's energy chart shows it; with `b = F₀ = 0` the sum is exactly `E₀` for the exact motion; the chart shows the numerical solve, which keeps it to within the measured check threshold.

At the defaults `m = 1 kg`, `k = 25 N/m`, so `ω₀ = 5 rad/s` and `T = 2π/5 ≈ 1.26 s` (worked by
hand here). **Proved** (closed form), and **tested**: SHM with these numbers on the page.

### 20.2 Damping, and three regimes **[verify against the IB guide]**
A damper takes energy out: it pushes against the velocity with `−bv`. Two numbers describe how
strong it is, each a rate or a ratio:
- `γ = b/2m` (1/s): how fast the swings shrink. The peaks fall by a factor `e^{−γT_d}` each
  period `T_d` (an exact identity, **proved** and **tested**).
- `ζ = γ/ω₀` (no units): damping compared with the spring. It decides the regime.

| Regime | Condition | What the motion looks like |
|---|---|---|
| Underdamped | `ζ < 1` | still swings, but each swing is smaller; period `T_d = 2π/ω_d`, `ω_d = √(ω₀² − γ²)` |
| Critically damped | `ζ = 1` | returns to the middle as fast as possible without crossing |
| Overdamped | `ζ > 1` | creeps back, never crossing; no period at all |

The dotted **envelope** `e^{−γt}` on the displacement chart is the shrinking cap on the swings.
The backend sends it only for underdamped runs, so the page draws it only then (not undamped,
critically damped or overdamped).

### 20.3 Driving, resonance and the phase lag **[verify against the IB guide]**
Now push with `F₀ cos ωt`. After a while the start-up wobble (the **transient**) has died away
and the mass follows the push at the *drive's* frequency: the **steady state**
`x = A cos(ωt − δ)`, with

`A = (F₀/m) / √((ω₀² − ω²)² + (2γω)²)`  and  `δ = atan2(2γω, ω₀² − ω²)`  (δ between 0 and π).

**Intuition for the shape.** Push slowly (`ω ≪ ω₀`) and the mass just follows: it moves with the
push, `δ ≈ 0`. Push very fast (`ω ≫ ω₀`) and the mass cannot keep up: `A` is small and it moves
against the push, `δ ≈ 180°`. Push at the natural frequency and every push arrives just as the
mass is moving the right way, so energy builds until damping takes out as much per cycle as the
push puts in. That is **resonance**: a large response, with `δ = 90°` at `ω = ω₀` (the mass lags
the push by a quarter of a cycle). At `ω = ω₀` the formula gives `A = F₀/(bω₀)`; the amplitude
peak itself is at `ω_r` (below), slightly lower, so ω₀ is near the peak, not at it.

On the Driven preset (`b = 0.5`, `F₀ = 1`, `ω = 5`) that is `A = 1/(0.5 × 5) = 0.4 m`.
The exact peak of the amplitude curve is at `ω_r = √(ω₀² − 2γ²)`, and it exists only when
`ζ < 1/√2`; for stronger damping the curve has no peak above `ω = 0`. **Proved** (closed form);
**tested** against the textbook formula on the page (Playwright) and in the backend.

The **resonance chart** plots `A` against `ω`, with this run marked. It appears only when
`F₀ > 0`; with no drive there is no steady state, and the page says so instead of drawing 0.

### 20.4 Quality factor Q: how sharp the peak is **[verify; otherwise Beyond IB]**
`Q = ω₀/(2γ)` (no units). A large `Q` means light damping and a tall, narrow peak. Two readings
of the same number:
- **Width:** the power curve falls to half its peak at `√(ω₀² + γ²) ∓ γ` (for the Driven preset
  `√25.0625 ∓ 0.25`), about `ω₀ ± γ` when `γ ≪ ω₀`. Only the **width** `Δω = 2γ` is exact
  (**proved**), so `Q = ω₀/Δω` exactly; the points themselves are not `ω₀ ± γ` exactly.
- **Energy:** `Q ≈ 2π × (energy stored) / (energy lost per cycle)`. This one is **approximate**
  and this guide labels it so. Never present it as exact.

On the Driven preset, `Q = 5/(2 × 0.25) = 10`. With `b = 0` there is no damping, so `Q` does not
exist: the page shows it as **absent**, not as "infinity" or 0. Likewise an undriven run has no
steady state and an overdamped run has no `ω_d` and no period. The backend sends `null`, and the
page shows nothing for those, because **0 would be a claim** (decision D12).

### 20.5 The exact solution, and three traps **[Beyond IB]**
The complete motion is `x(t) = x_steady(t) + x_transient(t)`, where the transient is the
free motion that makes the start conditions work. For *all three* regimes one formula
`x_h = e^{−γt}[x̃₀·C + (ṽ₀ + γx̃₀)·S]` does the job, where `C` and `S` are cos and
`t·sinc` (under), `1` and `t` (critical), cosh and sinh (over). That is what the code builds.

The textbook formulas are exact but **break in floating point** (1.7). Three traps, each avoided:
1. **0/0 at critical damping.** Textbook underdamped `sin(ω_d t)/ω_d` is 0/0 when `ω_d = 0`.
   The code uses `sinc(y) = sin(y)/y`, defined as 1 at `y = 0`, so one formula runs on both sides.
2. **Overflow when heavily damped.** `e^{−γt}cosh(βt)` multiplies a tiny number by a huge one.
   The code rewrites it as a slow decay `e^{−st}` with `s = ω₀²/(γ + β)`, never `γ − β`
   (two nearly equal numbers subtracted: lost digits, 1.7).
3. **Cancellation at resonance with `b = 0`.** Two huge terms nearly cancel. The exact "beat
   form" avoids the subtraction.

The regime label itself is exact: `q = ω₀² − γ²` is computed from exact fractions of the input
floats, so "critically damped" means exactly `b² = 4mk`, not "close". These are **proved** forms;
their floating-point behaviour is **tested** against a 90-digit reference.

<!-- src: backend/src/simforge/physics/oscillator/analytical.py:534-537 -->
```python
def _sinc(y: FloatArray) -> FloatArray:
    """sin(y)/y with the limit 1 at y = 0 (the 0/0 of pitfall i)."""
    safe = np.where(y == 0, 1.0, y)
    return np.where(y == 0, 1.0, np.sin(safe) / safe)
```
The `safe` array swaps the one bad input (`y = 0`) for 1 *before* dividing, so no division by
zero ever happens; the `where` then replaces the result by the limit.

<!-- src: backend/src/simforge/physics/oscillator/analytical.py:226-231 -->
```python
def _regime(p: OscillatorInputs, q: Fraction) -> Regime:
    if p.damping_coefficient == 0:
        return "undamped"
    if q > 0:
        return "underdamped"
    return "critically_damped" if q == 0 else "overdamped"
```
Here `q` is a `Fraction`, so `q == 0` is a true test of equality, not a float comparison.

### 20.6 The steady state in code **[Beyond IB]**
The amplitude `A` and phase `δ` of 20.3 come from one `hypot`:

<!-- src: backend/src/simforge/physics/oscillator/analytical.py:294-297 -->
```python
    detuning = _detuning(p, w)  # exact, then one rounding
    width = p.damping_coefficient * w / p.mass  # 2 gamma w
    hyp = math.hypot(detuning, width)  # no overflow of the squares
    amplitude = (p.drive_amplitude / p.mass) / hyp
```
`detuning` is `ω₀² − ω²` and `width` is `2γω`. `hypot` is `√(detuning² + width²)` without squaring
first (which could overflow). At resonance `detuning = 0`, so `hyp = width` and
`A = (F₀/m)/(2γω₀) = F₀/(bω₀)`: the 0.4 m of 20.3.

### 20.7 Scaling: why the solver works in dimensionless variables **[Beyond IB]**
SciPy's tolerances (`rtol`, `atol`) are absolute numbers. If `x` is in metres and the oscillator is
the size of a hair, `atol = 10⁻¹⁰` means something very different than for a bridge. So the solve
uses `τ = ω₀t`, `ξ = x/X`, `η = v/(ω₀X)`, where `X` is a **proved upper bound** on `|x|` over
the run, computed from the inputs alone. Then `atol` is a fraction of the motion at *any* unit
scale. The damping work is integrated from `b v²` and the drive work from `F₀ cos(ωt)·v`, never
from the force alone, so the energy balance is a real check. In the scaled equation the damping
term is a single line:

<!-- src: backend/src/simforge/physics/oscillator/numerical.py:58 -->
```python
    return -2.0 * zeta * eta
```
It is the damping force `−bv`, divided by `m ω₀² X`. A test replaces this function with a wrong
law (`−b·v·|v|/V`) and shows the checks catch it (**tested**, a mutation test).

### 20.8 The checks: how the page knows a run is right **[Beyond IB]**
Every run is judged against its own exact solution, with **thresholds measured, not proved**
(`SCIENTIFIC_VALIDATION.md`):
- **Displacement and velocity error** at the solver's step nodes, as fractions of `X` and `ω₀X`.
- **Energy balance** `KE + PE + W_damp − W_drive = E₀`: exact for the true motion, so the residual
  is the solver's error alone.
- **Free decay** (undriven, underdamped): the time between the first two maxima against `T_d`, and
  their ratio against `e^{−γT_d}`, both exact identities.

<!-- src: backend/src/simforge/physics/oscillator/model.py:293-304 -->
```python
def _node_errors(p: OscillatorInputs, sol: OscillatorSolution) -> tuple[float, float, float]:
    """(max |x - x_exact| / X, max |v - v_exact| / (w0 X), max energy residual / k X^2)."""
    x_scale = sol.scale
    w0 = sol.natural_angular_frequency
    m, k = p.mass, p.spring_constant
    x_exact, v_exact = analytical.state(p, sol.t)
    dx = float(np.max(np.abs(sol.x - x_exact))) / x_scale
    dv = float(np.max(np.abs(sol.v - v_exact))) / (w0 * x_scale)
    e0 = 0.5 * m * p.initial_velocity**2 + 0.5 * k * p.initial_displacement**2
    balance = 0.5 * m * sol.v**2 + 0.5 * k * sol.x**2 + sol.damping_work - sol.drive_work - e0
    de = float(np.max(np.abs(balance))) / (k * x_scale**2)
    return dx, dv, de
```
Read it in three parts: the exact answer at the same times (`analytical.state`), the two worst
errors, and the energy balance (`balance`) rewritten as "everything now minus everything we put
in". Dividing by `X`, `ω₀X` and `kX²` is 20.7 again.

**Two honest limits.** A check whose threshold is above 1 *cannot fail* within the scale, so it
has no verdict (`passed = null`), as in the quadratic-drag model (Part 18). And the limits on
inputs come from measurement: `Q ≤ 10⁴` when `b > 0`, at most 500 cycles, a stiffness guard and
a budget of 400 000 right-hand-side calls per run. A run over a limit is refused with the number
to change (422); it is never run badly.

### 20.9 The page and its presets **[SimForge]**
Three buttons fill the form; they send nothing until you press **Run simulation** (tested). With
`m = 1 kg`, `k = 25 N/m`, so `ω₀ = 5 rad/s`:

| Preset | `b` (kg/s) | `F₀` (N) | `ω` (rad/s) | `x₀` (m) | `v₀` (m/s) |
|---|---|---|---|---|---|
| Simple | 0 | 0 | (default 5, unused) | 0.1 | 0 |
| Damped | 0.5 | 0 | (default 5, unused) | 0.1 | 0 |
| Driven | 0.5 | 1 | 5 | 0 | 0 |

Three charts: displacement (numerical solid, exact dashed, envelope dotted), energy, and the
resonance curve for driven runs. Every number in Results is labelled **numerical**, **exact** or
**formula**; the pinned reference run of Part 17 appears on the displacement and energy charts.
The Driven preset is a decision taken for you (drive at `ω₀`), not a physical default: change it
in `frontend/src/lib/oscillator/fields.ts`.

### 20.10 Checkpoint **[answer in your own words]**
1. Why does a heavier mass give a *longer* period, and why does the amplitude not matter?
2. At resonance the steady-state phase lag is 90°. What does that say about the push and the
   velocity at each instant?
3. Why is `Q` absent, rather than 0 or infinity, when `b = 0`?
4. Why is the page's energy balance a better check than comparing positions alone?
5. Which of these are **proved**, which **tested** and which only **observed**: `A = F₀/(bω₀)`,
   a threshold of the form `F(rtol + atol)(1 + cycles) + floor`, "Q ≈ 2π × stored/lost"?

### 20.11 Exercises (no solutions given)
- **E20.1** Using the default `m` and `k`, predict the period, then check it on the Simple preset
  with `x₀ = 0.05` and `x₀ = 0.2`. Does the period change?
- **E20.2** For the Damped preset, find `γ`, `ζ` and `T_d` by hand, then compare with the page.
  Then raise `b` until the run is critically damped and say what `b` must be.
- **E20.3** Using 20.3, find `δ` at `ω = ω₀` from the `atan2` formula, and `A` at `ω = 0`.
  Check both on the Driven preset by changing `ω`.
- **E20.4** Two oscillators have the same `ω₀` but one has twice the damping. Predict how the
  height and width of the resonance peak change, and test it on the page.
- **E20.5** Show from the table in 20.2 why `sinc` is needed at `ζ = 1`: what does the textbook
  `sin(ω_d t)/ω_d` do as `ω_d → 0`?
- **E20.6** (thinking about tests) Imagine a bug that writes the damping force as `+bv`. Which
  of the checks in 20.8 would see it first, and why?
- **E20.7** (stretch) Pick `b` so that `ζ` is just above `1/√2` and read the resonance chart.
  Where is the peak, and what does 20.3 say about it?

---

## Part 21 — The methods workbench: symplectic steppers, shadow energy and event location

**Code:** `backend/src/simforge/numerics/` (roadmap 2.4): `fixed_step.py` (the steppers and the
harmonic closed forms), `events.py` (locating a crossing), `workbench.py` (the model-free driver);
the oscillator study `physics/oscillator/integrator_study.py`; the shared landing helper
`physics/projectile/landing.py`; the page `/physics/oscillator/integrators`. **Read after:** Part 4
(Euler, RK4 and orders), 5 (the `Stepper` shape) and 20 (the oscillator). Plan and formulas
R1-R8: `docs/plans/ROADMAP_2_4_PLAN.md`.

Part 4 asked "how fast does the error shrink as `h` shrinks?" This part asks a second question:
**what does a method do to the energy over thousands of swings?** And a third: when a run must
stop at an event (the landing), how well can we place it between two steps?

**Labels** used throughout: **proved** (a derivation, checked exactly in rational arithmetic),
**tested** (a test against an independent reference) and **observed** (measured here, no proof).
**IB level:** 21.1 and 21.2 are IB-friendly ideas (energy, phase space); the matrix algebra and
21.5-21.8 are **Beyond IB**.

### 21.1 Intuition: why Euler gains energy and a good method does not **[IB-friendly]**
Use the test oscillator `q̈ = −ω²q` and measure time in steps: `θ = ωh` is "the angle the
oscillation turns through in one step" (radians). Scale the velocity, `u = v/ω`, and the energy is
`E ∝ q² + u²`: the exact motion walks round a **circle** in the `(q, u)` plane and never leaves it.

- **Forward Euler** moves along the tangent each step, which always lands a little *outside* the
  circle: `E` is multiplied by exactly `1 + θ²` every step (R1, **proved**). After `N` steps
  `(1 + θ²)ᴺ`: the swing grows without bound, for every `θ > 0`.
- **Symplectic Euler** updates `v` first and then moves `q` with the *new* `v`. It still does not
  stay on the circle, but it stays on a **slightly tilted ellipse** forever (21.3). The energy
  wobbles up and down by a bounded amount and never trends.
- **Velocity Verlet** does the same with a different ellipse and a smaller wobble (`θ²` instead
  of `θ`).
- **RK4** loses a tiny amount each step (`1 − θ⁶/72 + …`, R2, **proved**): no growth, but a slow
  decay, which is a different failure from drift upward.

**Energy drift** is exactly that trend. A method with a bounded wobble and no trend is what you
want for planets over millions of orbits, which is why 2.4 puts these methods beside Euler and RK4.

### 21.2 The two symplectic steppers, line by line **[Beyond IB, SimForge]**
Both are written for a second-order system `q̈ = a(t, q)` with state `y = (q, v)`: for a state of
length `2d`, `q = y[:d]` and `v = y[d:]`. They return a `Stepper`, so Part 5's `integrate_fixed`
loop runs them unchanged. They ignore `f` (the generic right-hand side) and use only the
acceleration. **The acceleration must not depend on velocity**: with a drag force the method is
no longer symplectic (the code states this in both docstrings).

<!-- src: backend/src/simforge/numerics/fixed_step.py:115-126 -->
```python
def symplectic_euler(accel: Accel) -> Stepper:
    """Symplectic Euler, kick then drift: v1 = v + h a(t, q); q1 = q + h v1 (order 1).

    ``accel`` must not depend on velocity: the method is symplectic only for a(t, q).
    """

    def step(_f: RHS, t: float, y: FloatArray, h: float) -> FloatArray:
        d = y.size // 2
        v1 = y[d:] + h * accel(t, y[:d])
        return np.concatenate([y[:d] + h * v1, v1])

    return step
```
Line by line. `symplectic_euler(accel)` is a **factory**: it takes the physics and returns the
`step` function (a closure that remembers `accel`). `d = y.size // 2` is the number of position
components. `v1 = y[d:] + h * accel(t, y[:d])` is the **kick**: change the velocity using the force
at the *old* position `q`. The next line is the **drift**: move the position with the *new* velocity
`v1` (`y[:d] + h * v1`), then glue `[q1, v1]` back into one state. The only difference from forward
Euler is that the drift uses `v1`, not `v`. That one change is what makes it symplectic.

<!-- src: backend/src/simforge/numerics/fixed_step.py:129-143 -->
```python
def velocity_verlet(accel: Accel) -> Stepper:
    """Velocity Verlet (order 2): a0 = a(t, q); q1 = q + h v + h^2/2 a0;
    v1 = v + h/2 (a0 + a(t + h, q1)).

    ``accel`` must not depend on velocity: the method is symplectic only for a(t, q).
    """

    def step(_f: RHS, t: float, y: FloatArray, h: float) -> FloatArray:
        d = y.size // 2
        q, v = y[:d], y[d:]
        a0 = accel(t, q)
        q1 = q + h * v + (h * h / 2) * a0
        return np.concatenate([q1, v + (h / 2) * (a0 + accel(t + h, q1))])

    return step
```
Same shape, three ideas. `a0 = accel(t, q)` is the force at the start. `q1 = q + h v + (h²/2) a0` is
the second-order Taylor step for position (distance = `vt + ½at²`, the IB kinematics formula with
`t = h`). The new velocity uses the **average** of the old and new acceleration, `(a0 + a1)/2`:
evaluating `accel(t + h, q1)` at the *new* position is why a second force evaluation is needed.
Averaging the old and new force is the trapezium rule, and that symmetry is why the order is 2.

**Checkpoint 21.2.** Why can `velocity_verlet` not take a drag force `−bv`? (Hint: what would
`accel(t + h, q1)` need to know that `q1` does not contain?)

### 21.3 The shadow energy and why there is no drift **[Beyond IB]**
On the test oscillator one step is a 2×2 matrix acting on `(q, u)`. Symplectic Euler gives

`q₁ = q + θu₁`, `u₁ = u − θq`, so `M = [[1 − θ², θ], [−θ, 1]]`, determinant `(1 − θ²) + θ² = 1`.

Velocity Verlet gives `M = [[c, θ], [−θβ, c]]` with `c = 1 − θ²/2` and `β = 1 − θ²/4`, again
determinant 1 (`c² + θ²β = 1`). A matrix with determinant 1 preserves *some* quadratic form
`Q`, i.e. `Mᵀ Q M = Q`. Solving for `Q` gives the **modified (shadow) energy**:

| Method | Conserved exactly by the step map (R3, R4) |
|---|---|
| Symplectic Euler (kick, drift) | `H̃ = q² + u² − θ q u` (a tilted ellipse) |
| Velocity Verlet | `H̃ = (1 − θ²/4) q² + u²` (an ellipse with squeezed axes) |

**Proved** (by hand in the plan, and **tested** in exact `fractions` arithmetic over 40 steps at
`θ = 1/5` and `3/2`: `H̃` stays exactly constant). In code:

<!-- src: backend/src/simforge/numerics/fixed_step.py:175-179 -->
```python
    if method == "symplectic_euler":
        return q * q + v * v / omega**2 - h * q * v
    if method == "velocity_verlet":
        theta = omega * h
        return (1.0 - theta * theta / 4.0) * q * q + v * v / omega**2
```
(`h q v` equals `θ q u`, since `u = v/ω` and `θ = ωh`.) The picture: the numerical method does
not follow the true oscillator badly; it follows a *slightly different oscillator exactly*, and the
true energy `E = q² + u²` is that shadow's energy plus a small piece that depends on where you are
on the ellipse. So `E` wobbles, and cannot drift.

**Proved bound (R5, `θ < 2`).** Write `E = H̃ + θ q u` (symplectic Euler) and use `|qu| ≤ E/2`;
this gives `|Eₙ − E₀|/E₀ ≤ θ/(1 − θ/2)` for **every** `n`. For Verlet `Eₙ = H̃ + (θ²/4)qₙ²`, giving
`(θ²/4)/(1 − θ²/4)`. The bound does not contain `n`: there is no secular drift. **Tested in
floats** on 40 random cases (2000 steps) with an added rounding allowance `C·N·ε` (floats are not
exact arithmetic). At `θ ≥ 2` both methods are unstable (the step matrix has trace `2 − θ²`,
R7) and the page gives no verdict. **Observed:** the worst float run came within 0.14% (Verlet)
and 1.25% (symplectic Euler) of R5, so the bound is nearly reached, not loose.

### 21.4 The superconvergence trap: how not to measure an order **[Beyond IB, observed and tested]**
To check "symplectic Euler is first order" you fit the error against `h` (Part 4). The tempting
measurement is the error at the end, `t = T`, after one period. **That gives order 2 for a
first-order method.** Symplectic Euler is Verlet in disguise: they differ by an `O(h)` half-kick of
the velocity, and when the exact flow returns to its start after a full period that `O(h)` part
cancels. The method looks better than it is, at exactly one time.

The fix, in SimForge, is to fit the **maximum error over all step nodes**, the scaled phase-space
error `√(Δq² + (Δv/ω)²)/X` (the study's definition, plan D9). **Tested**
(`test_symplectic_euler_endpoint_error_is_superconvergent`) from the exact discrete map: endpoint
slope `2 ± 0.05`, slope of the max over nodes `1 ± 0.05`. **Observed** fits: symplectic Euler
1.014, Verlet 2.000, Euler 1.013, RK4 4.000 on the default request. A per-component maximum is also
misleading (with `x₀ = 0` the position error alone is `O(h²)`); combining both components is what
exposes the first-order part. Lesson: **a convergence order is a claim about a measurement
definition**, and a measurement that hides the error at some times is not evidence.

### 21.5 Conditioning near `θ = 2`: a threshold must scale with what it measures **[Beyond IB]**
The per-run check `modified_energy_<m>` asks whether `H̃` is constant to within rounding. Rounding
is measured against `|H̃₀|`, but `H̃ ≥ E/κ`, where `κ = 1/(1 − θ/2)` (symplectic Euler) or
`1/(1 − θ²/4)` (Verlet). Near `θ = 2` the ellipse is almost a line, `H̃` is tiny compared with `E`,
and a rounding error of fixed size is *magnified by up to κ* when divided by `H̃₀`. The first
threshold `C·N·ε` ignored this and **failed valid runs** (symplectic Euler at `θ = 1.99999983`:
1.2e-10 to 1.3e-9 against a threshold of 3.9e-12). The fix: threshold `C·N·ε·κ(θ)` with `C = 20`
(**observed** worst 1.014 over 24 182 runs), and *no verdict* once `C·N·ε·κ > 1` (a check that
could not fail says nothing). Lesson: when a check divides by a quantity that can approach
zero, the tolerance must scale with that quantity (Part 15's "declare tolerances" in action).

### 21.6 Event location: placing the landing between two steps **[Beyond IB]**
A fixed-step run knows `g(t)` (for the projectile, the height `y`) only at the nodes. When `g`
changes sign between `tᵢ` and `tᵢ₊₁` the landing is somewhere inside; two ways to place it:

<!-- src: backend/src/simforge/numerics/events.py:53-64 -->
```python
    if kind == "linear":
        return t0 + h * g0 / (g0 - g1)

    def hermite(t: float) -> float:
        s = (t - t0) / h
        r = 1.0 - s
        return (
            (1 + 2 * s) * r * r * g0
            + s * r * r * h * dg0
            + s * s * (3 - 2 * s) * g1
            - s * s * r * h * dg1
        )
```
**Linear** draws the chord (a straight line through the two heights) and solves for zero: one line
of algebra. **Cubic Hermite** also uses the *slopes* `dg0`, `dg1` (for the projectile, the vertical
velocity, which the run already has) and fits a cubic through both; the root is then found by
`brentq` (a bracketing root finder). The four weights are the standard Hermite basis polynomials.
With the crossing at fraction `s` of a step, the errors are (R6, a standard result **tested** here,
not proved in this repository):

`linear: s(1 − s) h² g″/(2|g′|)`, `Hermite: s²(1 − s)² h⁴ g⁗/(24|g′|)`

so the interpolation error is `O(h²)` or `O(h⁴)`. Three consequences, each a lesson learned while
building 2.4:

1. **Place the event mid-step.** If `h = T/N` the landing sits exactly on a node and the
   interpolation error is zero by construction. The study uses `h = T/(N + ½)`, so `s = ½`.
2. **The total error is `O(h^min(p, q))`**, `p` the method's order and `q = 2` or `4`. Euler with
   Hermite is order 1 (the integrator, not the interpolant, limits it); RK4 with linear is
   order 2; RK4 with Hermite should be order 4.
3. **RK4 and Hermite can cancel.** RK4's own landing error and Hermite's are both `O(h⁴)` and can
   have opposite signs (ratios −1.03 and −0.92 at two requests). Then their sum is much smaller than
   either, so what is left is dominated by the `O(h⁵)` remainder. Fits there gave 3.67-4.12
   where the theory says 4 (tolerance ± 0.1): false failures. The study excludes a run when `|e| < 0.5(|e_interp| + |e − e_interp|)`:
   if the total is under half the sum of its parts, the `O(h⁵)` remainder could be dominating it.
   With the rule, the remainder is amplified at most 2× relative to the no-cancellation case.

**Pre-asymptotic runs.** A fit estimates the order as `h → 0`, so every point must already be in
that regime. For strong drag and a long flight (`kT ≈ 15`), Euler's decaying mode is off by about
`e^{−kT·kh/2}` and its landing-error local orders go 0.48 → 0.93: still approaching 1. Fitting
them gave false fails (0.838, 0.779, 0.772). A run is excluded when `|R(−kh)ᴺ e^{kNh} − 1| > 0.1`
(`R` the stability function, Part 4): a closed-form test, a priori, not tuned to the data.
**Observed** on the default request: landing orders linear/Hermite for RK4 2.000 / 4.039,
Verlet 2.000 / 2.000, Euler 0.997 / 0.998 (6 points).

### 21.7 One landing helper for two adaptive solvers **[SimForge, bit-identical refactor]**
The linear and quadratic drag solvers both integrate until `y = 0` while descending and both find
the apex. That logic was written twice; it now lives once:

<!-- src: backend/src/simforge/physics/projectile/landing.py:80-93 -->
```python
    sol = solve_ivp(
        rhs,
        (0.0, t_max),
        y0,
        method=method,
        rtol=rtol,
        atol=atol,
        events=[hits_ground, reaches_apex],
        dense_output=True,
    )
    if sol.status == -1:
        raise SolverError(f"{method} failed: {sol.message}")
    if sol.status != 1 or len(sol.t_events[0]) == 0:
        raise SolverError(f"{method} did not reach the ground before t_max = {t_max:.6g} s")
```
Each solver passes its own `rhs`; the events, the SciPy call and the status handling are shared. The
rule for a refactor like this: **the outputs must not change**. It was **tested** by golden
digests unchanged before the version bump, and by old and new `integrate()` agreeing on 1530
cases. (The fixed-step event location of 21.6 is a different thing: the adaptive solver's event is
found by SciPy; the fixed-step study has no solver doing it for you.)

### 21.8 The workbench driver **[SimForge]**
`workbench.py` knows no physics: a `Problem` supplies the right-hand side, the exact answer at the
node times and the **error groups** (which components, in which norm, with which round-off scale).
`run_convergence` runs every method at every `dt`, takes the maximum error over all nodes, drops
runs by the pre-declared exclusion order (diverged, the model's rule, round-off floor), and fits.
It is used by two models, the oscillator and the projectile, not by every time-stepping model.
A two-component error group uses `np.hypot` (no overflow or underflow in the squares); on the
projectile study that left the golden digest bit-identical, though last-bit differences on other
inputs are possible. **Tested** on a synthetic problem with error `c·T·h^p` by construction: the
fit recovers `p` within 1e-4.

### 21.9 Checkpoint **[answer in your own words]**
1. In one sentence, why does symplectic Euler's energy wobble but not drift?
2. Why would an endpoint-only fit report order 2 for symplectic Euler?
3. Why does Euler's `1 + θ²` mean the swing grows for *every* step size, not only large ones?
4. Why must the event be placed mid-step in a convergence study?
5. Which of these is **proved**, **tested** or **observed**: `H̃` is constant; the R5 bound holds on
   random floats; symplectic Euler's fitted order is 1.014?

### 21.10 Exercises (no solutions given)
- **E21.1** On the page, run `θ = 0.25` (the default energy step) and read the symplectic Euler
  envelope. Predict its height from R5 and compare. Then double `energy_dt` and say what should
  happen to the height before you look.
- **E21.2** By hand, apply symplectic Euler's matrix `M` to `(q, u) = (1, 0)` for one step at
  `θ = 1`. Check that `q² + u² − θqu` is unchanged and `q² + u²` is not.
- **E21.3** Verify that Verlet's `M` has determinant 1 and that `H̃ = (1 − θ²/4)q² + u²` is
  preserved by one step. What happens to `H̃`'s sign at `θ = 2`, and why does that break the check?
- **E21.4** Explain why `h = T/N` would make the Hermite landing error vanish, and what you would
  see in a fit if you used it.
- **E21.5** Write **position Verlet** (drift `h/2`, kick `h`, drift `h/2`) as a stepper with the
  same signature as `velocity_verlet`. Find its conserved quantity on `q̈ = −ω²q` the way 21.3 did
  (write `M`, solve `Mᵀ Q M = Q`), then test it in `fractions` arithmetic. Is it the same `H̃`?
- **E21.6** Pick `b` and `k` so that Euler's landing fit is pre-asymptotic, and find the rule's
  quantity `|R(−kh)ᴺ e^{kNh} − 1|` for the finest run.
- **E21.7** (stretch) Why does the number of steps `N` in the check threshold `C·N·ε` matter for
  a run of 1000 periods but not for one period? What is the physical origin of that growth?

---

## Part 22 — Measuring a resonance curve: lock-in, settle time, power balance and the sweep driver

**Code:** `backend/src/simforge/physics/oscillator/resonance_sweep.py` (roadmap 2.5) on the 2.3
oscillator; the model-free driver `numerics/sweep.py`; the page `/physics/oscillator/resonance`. **Read after:** Part 20 (resonance, `A(ω)`, `δ`, Q) and Part 19 (grids, Brent,
the accuracy estimate `u`). Plan and formulas R1-R5: `docs/plans/ROADMAP_2_5_PLAN.md`.

Part 20 gave the resonance curve as a **formula**. This part asks: *can the simulator reproduce it
the way a lab would, by driving the spring at one frequency at a time and measuring?* The answer
needs three ideas (wait for the transient to die, read amplitude and phase from a window of
samples, check the reading with an energy argument) and one piece of engineering (a driver shared
by three sweeps).

**Labels** used throughout: **proved** (derived on paper; the tests check the code obeys it),
**tested** (a test against an independent reference) and **observed** (measured here, no proof).
**IB level:** 22.1, 22.2 and 22.5 are IB-friendly ideas (steady state, energy per period); 22.3 and
22.6-22.9 are **Beyond IB**.

### 22.1 Intuition: how a resonance curve is measured **[IB-friendly]**
Push a child on a swing at a fixed rhythm. At first the motion is messy (it remembers how you
started it), then it settles into a steady swing at *your* rhythm. The size of that steady swing is
the amplitude `A` at that drive frequency `ω`. Repeat for many rhythms and plot `A` against `ω`:
that is a resonance curve.

SimForge does exactly this, in software. For each `ω` on a grid it starts the spring **from rest**
(`x₀ = v₀ = 0`), waits, then measures. Two questions follow, and each has a precise answer:
1. **How long is "wait"?** (22.2: the settle time.)
2. **How do you read an amplitude and a phase from a wobbling signal?** (22.3: the lock-in.)

The dashed curve on the page is the formula from Part 20; the dots are the solver's measurements.
Because both exist, every dot is checked against the formula (22.6).

### 22.2 Waiting out the transient: the settle time **[IB-friendly idea, Beyond IB maths]**
From rest, the motion is the steady swing plus a **transient** that decays like `e^(−γt)`
(`γ = b/2m`, Part 20). The 2.3 model proves an envelope `R e^(−γt)` for it. After `n` whole drive
periods (`T = 2π/ω`) the transient has shrunk to at most `R e^(−γ n T)`.

The sweep asks for the transient's effect on the measured amplitude to stay below a fraction
`ε_s` of `A` (the field `settle_tolerance`, default `1e-6`). Reading a window starting at `t_s`
moves `A` by at most `2R e^(−γ t_s)` (22.3, R5), so the rule is: **the smallest whole number `n` of
periods with `2R e^(−γnT) ≤ ε_s·A`**. Solving for `n`:

`n* = ln(2R / (ε_s A)) / (γT)`, then round **up**.

<!-- src: backend/src/simforge/physics/oscillator/resonance_sweep.py:177-188 -->
```python
def settle_periods(p: OscillatorInputs, eps_s: float) -> int:
    """The smallest whole n >= 0 with 2 R e^{-gamma n T} <= eps_s A (R5, D7); underdamped,
    driven inputs from rest."""
    steady = analytical.steady_state(p)
    envelope = analytical.transient_envelope(p, 0.0)
    if steady is None or envelope is None:
        raise ValueError("the settle time needs a driven, underdamped oscillator")
    gamma = p.damping_coefficient / (2 * p.mass)
    period = TWO_PI / p.drive_angular_frequency
    radius = float(envelope)
    n_star = math.log(2 * radius / (eps_s * steady.amplitude)) / (gamma * period)
    return max(0, math.ceil(n_star))
```

**Worked example** (default: `m = 1 kg`, `k = 25 N/m`, `b = 1 kg/s`, `F₀ = 1 N`, so `ω₀ = 5 rad/s`,
`γ = 0.5 /s`, `ζ = 0.1`, `Q = 5`; drive at `ω = ω₀`; scratch script). `A = F₀/(bω₀) = 0.2 m`,
`R ≈ 0.201 m`, `T = 2π/5 = 1.2566 s`. Then `n* = ln(2 × 0.201 / (10⁻⁶ × 0.2)) / (0.5 × 1.2566)
= ln(2.01 × 10⁶)/0.6283 = 14.51/0.6283 = 23.1`, so **`n = 24` periods** (`t_s ≈ 30.2 s`). The
code returns 24. At `ε_s = 10⁻²` it returns 9 and at `10⁻¹²` it returns 46: **each extra factor
`10` of tightness costs `ln 10/(γT) ≈ 3.7` more periods**. Waiting is cheap to ask for in the
tolerance and expensive in the run time.

**Why the run time matters.** In seconds the wait is about `ln(…)/γ`, nearly the same at every
`ω`; but a drive period gets shorter as `ω` rises, so the number of *cycles* grows. In the default
sweep the run at `ω = 15 rad/s` needs 72 cycles, the one at `ω = 5` needs 26 (scratch script).
2.3 refuses a run above 500 cycles, so a lightly damped spring (large `Q`) cannot be swept: the
transient decays over about `Q/π` cycles per factor `e`. The sweep checks every grid point's
cycles **before any solve** and says which `ω` is the worst (22.8).

### 22.3 The lock-in: reading amplitude and phase from samples **[Beyond IB]**
A signal `x(t) = A cos(ωt − δ)` hides two numbers, `A` and `δ`. Expand: `x = A cos δ · cos ωt +
A sin δ · sin ωt`. So if we can pull out the two coefficients `c = A cos δ` and `s = A sin δ`,
then `A = √(c² + s²)` and `δ = atan2(s, c)`.

**The trick (a lock-in amplifier, done in software).** Multiply `x` by `cos ωt` and average over
whole periods. `cos²` averages to `½` and `cos·sin` averages to `0`, so
`c = 2 · mean(x · cos ωt)` and `s = 2 · mean(x · sin ωt)`.

<!-- src: backend/src/simforge/physics/oscillator/resonance_sweep.py:163-167 -->
```python
def lock_in(t: FloatArray, x: FloatArray, omega: float) -> tuple[float, float]:
    """(c, s) = (2/NM) sum x_j (cos w t_j, sin w t_j): (A cos delta, A sin delta) exactly for
    x = A cos(w t - delta) sampled over whole periods (R3)."""
    phase = omega * t
    return 2.0 * float(np.mean(x * np.cos(phase))), 2.0 * float(np.mean(x * np.sin(phase)))
```

**R3 (proved).** Use `M = 64` evenly spaced samples per period over `N_W = 2` whole periods
(`window_times`). Then `x cos ωt = (A/2)[cos δ + cos(2ωt − δ)]`: the first term is constant and the
second term's samples add up to zero (they are a full set of equally spaced points of a cosine of
the *double* frequency, and `M` does not divide 2). So `c = A cos δ` **exactly, with no method
error**, for any `M ≥ 3`. The derivation is in the module docstring. **Tested:** on synthetic
sinusoids with `M ∈ {3, 4, 64}` and eight phases, against the known `A` and `δ`.

**Worked example** (scratch script): `x = 0.2 cos(5t − 0.7)` sampled with `window_times(5, 3.0)`
gives `c = 0.152968…`, `s = 0.128843…`, `A = 0.19999999999999998`, `δ = 0.6999999999999992`.
The last digits are floating-point rounding (Part 1.7), not method error.

**R5 (proved): what an error in the signal does.** If every sample is off by at most `e`, then
`(c, s)` moves by at most `2e`, and so does `A`. Two things are off in a real sweep: the solver's
trajectory error `e_x` and the leftover transient. R5 is why they simply *add*.

**Why the samples come from the dense output.** The lock-in needs samples at exact `t_j`, which
the adaptive solver did not step on. SciPy's dense output (`OscillatorSolution.sample`) is an
interpolant through the solver's steps; the choice of 64 samples per period is a design choice (R3 holds for any `M ≥ 3`).

### 22.4 The phase trap: `δ` near `π` and the wrap **[Beyond IB]**
`atan2` returns an angle in `(−π, π]`. The true lag `δ` is in `[0, π]`. For a heavily
over-driven spring `δ` is close to `π` (at `ω = 15 rad/s` the formula gives `3.0667`), and rounding
can push `s` to a tiny negative value: then `atan2` jumps to `−π + …` while the true `δ` is `π − …`.
A naive `|δ_sim − δ|` would then read `≈ 2π` for a perfect answer. Two conventions fix it:

<!-- src: backend/src/simforge/physics/oscillator/resonance_sweep.py:198-201 -->
```python
def wrap_phase(angle: float) -> float:
    """angle wrapped into (-pi, pi] (rad); exact (IEEE remainder)."""
    r = math.remainder(angle, TWO_PI)
    return r + TWO_PI if r <= -math.pi else r
```

1. `phase_lag` shifts the reported angle into `[−π/2, 3π/2)`, continuous through `π`.
2. **Every comparison of two phases uses the difference wrapped into `(−π, π]`**, never the raw
   difference (`phase_error`). **Tested:** a planted `s < 0` near `π` passes wrapped and fails raw;
   it is the kind of test written to catch exactly this bug.

### 22.5 The power balance: an independent check on the phase **[IB-friendly]**
Where does the drive's energy go? In steady state the spring's energy is the same at the start
and end of each period, so **the work the drive does per period equals the heat the damper
removes** (Part 20's energy budget). Writing both averages over a period (R4, proved):

`⟨F₀ cos ωt · ẋ⟩ = ½ F₀ ω A sin δ` and `⟨b ẋ²⟩ = ½ b ω² A²`.

Equal, so **`sin δ = b ω A / F₀`**. This is a statement about the *measured* `A` and `δ` that does
not use the formula for `A(ω)` at all, which is why it is a good check: it catches an error that the
formula comparison could share. Numbers (scratch script, default spring): at `ω = ω₀ = 5`, `A = 0.2 m`
and `δ = π/2`, so `sin δ = 1` and `bωA/F₀ = 1 × 5 × 0.2/1 = 1`. At `ω = 3 rad/s`, `A = 0.06143 m`,
`δ = 0.18535 rad`: `sin δ = 0.18429` and `bωA/F₀ = 3 × 0.06143 = 0.18429`.

On the page this is the `power_balance` check (C4). It compares the lock-in's `sin δ_sim` with
`bωA_sim/F₀`, and the limit has two parts (the phase's own uncertainty and the amplitude's,
22.6).

### 22.6 Bounds that depend on a measurement **[Beyond IB]**
Each point reports `e_x`, the largest `|x_num − x_exact|` over the window (measured against the exact
solution). Define `B1 = 2e_x + ε_s·A + r_A`: twice the trajectory error (R5), the leftover
transient (R5) and a rounding allowance `r_A`. Then:
- **C1** `|A_sim − A| ≤ B1`. **C3** the same extraction on the *exact* `x(t)`: `|A_ext − A| ≤ ε_s·A + r_A`.
- **C2** the phase: `(c, s)` is `(A cos δ, A sin δ)` moved by at most `B1`; a vector of length `A`
  moved by `B1 < A` turns by at most `arcsin(B1/A)`. No verdict when `B1 ≥ A`.
- **C4** the power balance, with limit `arcsin(B1/A) + bωB1/F₀`.

**Proved *given* e_x, not a priori.** `e_x` is measured against the exact solution, so these checks
say "the lock-in and the transient behave as the maths says, given how wrong the solver was". They
are **not** a bound on the solver's error. That honest limit is in `SCIENTIFIC_VALIDATION.md`.

**Where the plan and the build differ.** The plan's rounding allowance was `c·M·N_W·ε·A`. During
the build it became `r_A = 16(max(ω₀, ω)·t_end + Q + 20)·ε·max|x_num|`: the phase `ωt` is rounded
to a relative `ε`, so the error grows with the *length of the run*, which the plan's form missed.
Its size is a **measured margin** (over 432 points the float lock-in of the exact motion
differed from a long-double one by at most `0.0063·r_A`), not a proof.

**Observed** (SV, default sweep, tolerance `10⁻¹⁰`): the worst point used 0.198 of C1's bound and
0.218 of C2's; `|A_sim − A|/A` stayed under `2 × 10⁻⁷`, dominated by the leftover transient (allowed
up to `ε_s = 10⁻⁶`). `A_sim` and `A_ext` agree to a few `10⁻⁹` of `A`, so the solver adds little at
these tolerances.

### 22.7 The peak, and the estimate `u` **[Beyond IB, observed]**
The best grid point and its two neighbours bracket the peak. `refine_maximum` (22.9) runs Brent's
bounded method on that interval, each evaluation one more full run. The result is a refined `ω_peak`
and amplitude.

How wrong is `ω_peak`? Near a maximum the curve is a downward parabola of curvature `K` (estimated
from the grid's second difference, as in Part 19), so an amplitude uncertainty `ε_A` becomes
`u = 2√(ε_A/K)` in `ω`. Here `ε_A` is `B1` at the peak. This is an **estimate, not a bound**: it
assumes a parabola. Part 19 explains the flat top that makes a peak's position far less certain than its height.

For `ζ < 1/√2` the exact answer exists (R2, Part 20): `ω_r = √(ω₀² − 2γ²)` and
`A_max = f/(2γω_d)`. Default spring: `ω_r = 4.9497 rad/s`, `A_max = 0.2010 m` (scratch script). **C5**
compares `|ω_peak − ω_r|` with `max(u, xatol)`; it is labelled *observed* and has no verdict when
`u` or `ω_r` does not exist (`ζ ≥ 1/√2`, or the maximum is at the grid's edge). The page shows
`ω_r` and `A_max` as absent, never `0`, in those cases. **Observed** (SV, value/limit): `9.0 × 10⁻⁴` on the default grid,
`6.3 × 10⁻⁵` at `ζ = 0.1` and `3.7 × 10⁻⁶` at `ζ = 0.01` (tolerance `10⁻⁹`); no verdict on the `ζ = 0.9`
and `ζ = 0.5` grids.

**Grid step against `γ`.** If neighbouring grid frequencies are further apart than the resonance
is wide (about `γ`), the grid can flatten or miss the peak. The response reports `Δω/γ`; the page
shows the number only. Plan D9's "note when `Δω > γ`" was **not built** (a deviation), although the
default sweep has `Δω/γ = 1.45`; C5 was observed at `9.0 × 10⁻⁴` there, but the effect of a coarse
grid on C5 was not tested.

### 22.8 The cost: cycles and the work budget **[SimForge, observed]**
A sweep is ~21 runs plus ~10 Brent runs, each a full solve. Three limits keep it from running for
minutes; each is a 422 that says what to change.
- **Q ≤ 300** (schema, exact in rational arithmetic): above it no sweep fits the 500-cycle limit at
  any allowed `ε_s`. Below it, the pre-solve cycles check refuses the grid points that are too long.
- **DOP853 or RK45 only** (an underdamped run is not stiff, and Radau costs about three times as
  much per call).
- **201 frequencies at most**, because each run costs a few milliseconds besides its solver work.
- **A budget of 1,000,000 right-hand-side evaluations**, charged after each run (so a refusal can
  overshoot by one run). **Observed**, on one machine (SV): the slowest refusal took 12.3 s, under
  half the 30 s proxy limit that was kept as the margin for a machine twice as slow; the default
  sweep with DOP853 used between 92,750 and 717,062 evaluations at the tolerance pairs tried.

A count of evaluations is reproducible on one machine, a timeout is not: that is why the budget is a
count (the same argument as 2.2 and 2.3, Parts 19 and 20).

### 22.9 One driver for three sweeps **[SimForge]**
Before 2.5, the linear and quadratic angle sweeps each carried a copy of "find the best grid point,
refine it, keep the grid point if it wins". The resonance sweep needed it a third time. Roadmap 2.5
moved it into `numerics/sweep.py`, which knows no physics: the model supplies the grid, the
objective, units and messages.

<!-- src: backend/src/simforge/numerics/sweep.py:28-38 -->
```python
    n = len(grid)
    i = max(range(n), key=lambda j: values[j])
    result = minimize_scalar(
        lambda x: -objective(float(x)),
        bounds=(grid[max(i - 1, 0)], grid[min(i + 1, n - 1)]),
        method="bounded",
        options={"xatol": xatol} if maxiter is None else {"xatol": xatol, "maxiter": maxiter},
    )
    if values[i] > -float(result.fun):  # the optimum sits on a grid point (to rounding)
        return grid[i], values[i], i
    return float(result.x), -float(result.fun), i
```

The driver also holds `curvature` (the second-difference `K`), `interior_peaks` (a count of local
maxima) and `WorkBudget`. The two angle sweeps moved onto it **bit-identically**: their golden
digests and every existing test are unchanged (**tested**), so no version bump. The rule from the
repository's standards says: extract a shared abstraction only when real models from at least two
labs need it. Here all three users (the two angle sweeps and the resonance sweep) are Physics
models, and `numerics/` sits outside `core/` (ARCHITECTURE decision 19), so the "two labs" rule is
treated as not applying; this is an open decision, and the author is asked to confirm it
(`docs/HANDOFF.md`). The resonance sweep has its own page: the angle sweeps'
`SweepPanel` was not generalised (a deviation from plan D13).

### 22.10 Checkpoint **[answer in your own words]**
1. In one sentence, why does the sweep start every run from rest instead of from the steady state?
2. Why must the lock-in window be a whole number of periods? (Use the `cos(2ωt − δ)` term.)
3. What does a larger `ε_s` buy, and what does it cost in the measured amplitude?
4. Why does the power-balance check not need the formula for `A(ω)`?
5. Which is **proved**, **tested** or **observed**: `c = A cos δ` for a sinusoid; `|A_sim − A| ≤ B1`
   given `e_x`; `|ω_peak − ω_r| ≤ max(u, xatol)`; the 12.3 s slowest refusal?
6. Why is the wrapped difference, not the raw one, used when two phases are compared?

### 22.11 Exercises (no solutions given)
- **E22.1** By hand, find the settle count `n` for `ω = 3 rad/s` at `ε_s = 10⁻⁶` (use `A = 0.0614 m`,
  `R ≈ 0.0617 m`, `γ = 0.5`). Run the page and compare with the settle time it reports.
- **E22.2** For the default spring and `ε_s = 10⁻⁶`, estimate the cycles of the run at `ω = 15 rad/s`
  from `n*`. Then double `Q` by halving `b` and predict, before running, whether the sweep still
  fits the 500-cycle limit.
- **E22.3** Sample `x = A cos(ωt − δ)` over `1.5` periods and over `1.25` periods with `M = 64`
  and compute `c` and `s`. For which windows is the lock-in still exact, and why? (Think about
  the double frequency.)
- **E22.4** Show that `sin δ = bωA/F₀` follows from Part 20's `tan δ = 2γω/(ω₀² − ω²)` and
  `A(ω)`. Why is it still worth checking numerically when it can be derived from the formula?
- **E22.5** On the page, set `b` so that `ζ = 0.8` and sweep. What does `ω_r` show, and why? What
  does C5 report?
- **E22.6** Choose `n_frequencies = 3`. Predict what `Δω/γ` does to the grid's view of the peak, then
  run it and read the row "Grid step ÷ damping rate γ".
- **E22.7** Write a synthetic objective `f(x) = −(x − 1.234)²` on the grid `0, 0.5, …, 3`
  and call `refine_maximum` with `xatol = 10⁻⁶`. Where does the grid point win and where does
  the refinement?
- **E22.8** (stretch) Plan D10's rounding allowance did not grow with the run length. Describe an
  experiment that would show the difference between it and the built `r_A`.

---

## Part 23 — Animation: showing samples, not motion

**Code:** `frontend/src/lib/animation/timeline.ts` (pure functions), `components/animation/`
(`AnimationPlayer.tsx`, `ProjectileScene.tsx`, `OscillatorScene.tsx`) and the three pages
`/physics/projectile`, `/physics/projectile/quadratic-drag` and `/physics/oscillator` (roadmap 2.6).
**Read after:** Part 2 (the projectile), Part 20 (the oscillator, its period) and 1.7 (floating
point). Plan and decisions D1-D12: `docs/plans/ROADMAP_2_6_PLAN.md`. There is no backend change in
this part: it is all about what the browser may honestly draw.

**Labels** used throughout: **proved** (follows from the construction), **tested** (a test against
a hand-built or independent reference) and **observed** (measured or assumed, no guarantee).
**IB level:** nothing here is Beyond IB. 23.1-23.3 and 23.6-23.8 are IB-friendly ideas; 23.4 and
23.5 use simple arithmetic (23.6 adds a little logarithm), and 23.5 names aliasing, which is taught
properly at university.

### 23.1 Intuition: a film is a list of photographs **[IB-friendly]**
A film is not motion. It is a list of still photographs shown fast enough that your eye joins
them. The simulation gives SimForge the same thing: a **list of positions** at chosen times
(`t[0], t[1], ..., t[N−1]` and `x[0], x[1], ...`), by default `N = 400` of them. Nothing in that
list says where the ball is *between* two entries.

An animation therefore has one honest rule and one honest choice:
- **The rule:** show only positions that were computed.
- **The choice:** what to show at a moment between two entries. SimForge shows the **earlier**
  entry until the next one is due ("sample-and-hold", 23.3). The alternative, drawing a point on a
  straight line between the two, looks smoother but is a position nobody computed.

The words follow a slower clock. A screen draws about 60 frames a second, but nobody can read 60
numbers a second. So while a run plays, the caption stays on one computed sample for a quarter of a
second, then jumps to the newest one. Pause, and it matches the picture exactly.

Why care? Because the whole project labels every number "exact", "numerical" or "formula"
(Standards in `CLAUDE.md`). A smooth, invented in-between frame would be a fourth, unlabelled kind
of number on the very page that is meant to show the physics.

### 23.2 Where the samples come from, and what "time" means here **[IB-friendly]**
The solver (Part 4) takes its own steps, but SimForge asks it for a **dense output**: a formula
it can evaluate between steps. The API evaluates that at `N` evenly spaced times
`t = linspace(0, T, N)` and returns those. So the samples are *computed*, but they are the
solver's answer **at times we chose**, not the solver's own steps.

Two clocks appear in this part and they must not be mixed up:
- **Model time** `τ` (seconds of the *simulated* motion): where we are in the run.
- **Wall time** `now` (seconds on your screen's clock): how long you have been watching.

The **playback rate** `r` converts them: `r` model seconds pass per wall second. `r = 1` is "real
time"; `r = 10` shows ten model seconds every second; `r = 0.005` is slow motion. The page always
says which, and "real time" carries the word *approximate*, because browser frame timing is
**observed**, not guaranteed (a hidden tab, a slow computer).

**Check yourself:** a flight lasts 0.05 s. At `r = 1` it is over in a twentieth of a second.
What rate would you want to watch it for about 10 s? (The default picks 0.005, 23.6.)

### 23.3 Sample-and-hold: which sample is on screen **[IB-friendly idea, simple code]**
Given the model time `τ`, show sample `i`, the **largest `i` with `t[i] ≤ τ`**. At `τ = t[i]` it is
sample `i`; just before `t[i+1]` it is still `i`; before the start it is sample 0; at or after the
end it is the last. Worked example from the tests, `t = [0, 0.1, 0.3, 1]`:

| `τ` | 0 | 0.05 | 0.1 | 0.2 | 0.3 | 0.99 | 1 | 5 |
|---|---|---|---|---|---|---|---|---|
| sample shown | 0 | 0 | 1 | 1 | 2 | 2 | 3 | 3 |

Because the samples are in order, the answer can be found by **binary search**: look at the middle,
keep the half that can still contain the answer, repeat. For `N = 400` that takes at most 9 looks
instead of 400.

<!-- src: frontend/src/lib/animation/timeline.ts:13-23 -->
```ts
export function sampleIndexAt(t: readonly number[], tau: number): number {
  if (t.length === 0) throw new RangeError("sampleIndexAt needs a non-empty time grid");
  let lo = 0;
  let hi = t.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if ((t[mid] as number) <= tau) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
```

Reading it: `lo` and `hi` bracket the answer. `mid` is rounded **up** (`ceil`), so that when the
bracket has two entries the loop still shrinks; if `t[mid] ≤ τ` the answer is `mid` or later
(`lo = mid`), otherwise it is earlier (`hi = mid − 1`). It stops when one candidate is left.
**Tested** against: the table above, 1000 random `τ` (the result never goes backwards and always
satisfies `t[i] ≤ τ < t[i+1]`), and an independent linear scan on a long uneven grid. That the
result is always a sample is **proved by construction**: the function returns an index, and the
scenes read only `x[i]`.

**Frames may skip samples.** The screen draws about 60 frames per second (an assumed *nominal*
rate, 23.5). A real-time (`r = 1`) 2 s flight with 400 samples has samples 5.0 ms apart, but a
frame advances the model by 1/60 s = 16.7 ms, about 3.3 samples. So roughly every third sample is
shown and the others are skipped (**observed**, nominal frame rate). That hides detail; it never
draws a position that was not computed. If you want to see every sample, step with the buttons or
the arrow keys (23.4).

### 23.4 The clock: anchor it, do not add it up **[IB-friendly]**
A naive player keeps a running total: `τ ← τ + Δt` on every frame. It looks fine, but each frame's
`Δt` is measured and rounded, and the small errors **accumulate**: if every frame were read 0.7 ms
short, a 1000-frame (about 17 s) playback would end 0.7 s early, and nothing would say so.

SimForge instead **anchors**: when you press Play it stores *where* it was (`τ₀`) and *when*
(`wall₀`). Every frame it computes, from the anchor alone:

`τ = min(τ₀ + r · (now − wall₀), t_end)`

<!-- src: frontend/src/lib/animation/timeline.ts:37-39 -->
```ts
export function clockAt(anchor: ClockAnchor, now: number): number {
  return Math.min(anchor.tau0 + anchor.rate * (now - anchor.wall0), anchor.tEnd);
}
```

Three things follow, each tested:
1. **No drift.** `τ` depends on one clock reading, not on the history of frames (**proved**: it
   is the formula; **tested**: exact for integer-valued inputs).
2. **The end is hit exactly.** `min(…, t_end)` returns `t_end` itself once the formula passes it,
   so the last frame is the last sample, and the player then stops (no loop). **Tested** with `===`.
3. **Changing the rate or scrubbing does not jump.** The player stores a *new* anchor with the
   current `τ` as `τ₀`. Then the line `τ(now)` just bends at that moment. **Tested**: `τ` is
   continuous across a rate change.

A hidden tab stops drawing frames. When you return, the formula gives the model time that *should*
have passed, so the animation jumps forward: that is true model time, not an error.

**Controls and keyboard (D7, D8).** The slider is a native `<input type="range">` over the master
track's sample index, so the arrow keys move one sample, PageUp/PageDown 10%, Home/End the ends,
and its `aria-valuetext` reads "t = … s, sample i of N" to a screen reader. Play, Pause, Step back
and Step forward are native buttons. The readout announces itself (`aria-live="polite"`) only while
paused, not 60 times a second, and stays quiet while the slider has focus, because the slider
already reads its own `aria-valuetext` (otherwise every step is heard twice). Nothing plays until
you press Play.

### 23.5 Aliasing and the stroboscope: when the samples lie about the motion **[IB-friendly idea]**
Film a spinning wheel with a camera that takes 24 pictures per second. If the wheel turns almost
exactly once per picture, each photograph shows it nearly where it was, and on screen the wheel
seems to turn **slowly, or even backwards**. A stroboscope does the same on purpose. This is
**aliasing**: sampling a fast motion too rarely makes a *false, slower* motion that fits the same
samples.

The oscillator page can do this to itself. The series has `N = 400` samples over the whole run,
and a run can contain up to 500 cycles of the motion. Then there are fewer than one sample per
period. Worked example (a hand calculation, not a run): 500 cycles in 20 s is a 25 Hz oscillation.
The samples are `20/399 = 0.0501 s` apart, a sampling rate of `399/20 = 19.95 Hz`. The samples
therefore look like an oscillation at `|25 − 19.95| = 5.05 Hz`: slow, smooth and wrong. The static
chart on the page has the same weakness; the animation makes it visible, so the page warns.

How the page decides to warn (D9). The number of samples **displayed per period** is

`S = min( (N − 1)/cycles , f_frame · T / r )`  with `T = duration / cycles`.

<!-- src: frontend/src/lib/animation/timeline.ts:154-158 -->
```ts
  const series = (n - 1) / cycles;
  const frame = (fFrame * period) / rate;
  const binding = series <= frame ? "series" : "frame";
  const value = Math.min(series, frame);
  return { value, binding, warn: value < MIN_SAMPLES_PER_PERIOD };
```

The first term is what **the data** holds: samples per period in the series. The second is what
**the screen** can show at rate `r`: `f_frame` frames each second, each advancing the model by `r/f`
seconds, so `f·T/r` frames per period. The smaller one is the limit, and the warning says which:
"use a shorter duration" if the data limits, "use a slower rate" if the screen does.
Worked cases, all **tested** as arithmetic: 20 cycles over 20 s (`T = 1 s`): data term
`399/20 = 19.95`; at `r = 1` the screen term is `60`, so `S = 19.95`, no warning; at `r = 100` it is
`0.6`, so `S = 0.6`, warning (the screen is the limit). 100 cycles in 20 s (`T = 0.2 s`) at
`r = 1`: data term `3.99`, warning (the data is the limit).

**What is a theorem and what is a choice.** Above 2 samples per period you can, in principle,
avoid aliasing (the sampling theorem; **proved** elsewhere, only named here). The threshold the
page uses, **8**, is a *display choice*: with sample-and-hold, 2 or 3 samples per period would be
legal but unreadable. The **60 Hz** frame rate is an *assumption* (many screens run faster or
slower), which is why the warning says "an assumed nominal 60 Hz". Both are **observed/assumed**,
never claimed as facts. For an overdamped run `T` is the `2π/ω₀` time scale, so the warning is
conservative there. A projectile has no period, so it gets no such warning. The page warns; it
does not repair the data (a field for `n_samples` is an open question for the author).

### 23.6 The default rate, and the master timeline **[IB-friendly]**
**A good first rate.** The page offers rates 1, 2, 5, 10, 20, 50, ... from `10⁻⁵` to `10⁵`. A run of
2 to 20 s starts in real time (`r = 1`). Otherwise it picks the listed rate whose logarithm is
closest to that of `duration / 8 s`, aiming at a playback of about 8 s. (Why a logarithm? The list
is evenly spaced on a log scale, factor 2, 2.5 or 2, so "closest" must be measured the same way.)
Worked by hand and tested: 0.05 s gives `0.05/8 = 0.00625`, nearest listed rate `0.005×`, which plays
in 10 s; 100 s gives `10×`; 10⁴ s gives `1000×`; 10⁶ s gives `10⁵×` (plays in 10 s). If even the
end of the list cannot reach 4 to 16 s (an invented 10⁹ s), it uses the end and says "fastest
available rate: plays in … s".

**The next run keeps the speed.** That rule is for a page's first run. If every run used it, changing
the launch speed could change the playback speed too, and you could no longer compare two runs by eye.
So a new run plays at the speed the page already had. There is one exception: a run that would then be
over in less than 1 s, or take more than 30 s, gets its own first rate, just for that run, and a line
under the picture says why. Example: a ball thrown at 6 m/s at 45° is in the air for `2 × 6 × sin 45° / 9.81 = 0.87 s`
(a little less with air resistance), so after a real-time run it plays at `0.1×`. A speed **you** pick
is kept even then, as long as it is in the list for the new run (within about 100 times of its first
rate). The limits 1 s and 30 s are display choices, like the 8 above.

**A reload keeps them too.** What React holds in state lives only while the page is open, and a phone can
reload a page to save memory. So the page writes down the id of its last saved run, and its speed, in
`sessionStorage`: a small notebook the browser keeps for one tab, with a line for each of the last 12 pages. After a
reload, or when you press Back, it opens that run again, with a button for the defaults. A link starts the page afresh. A change you made but never ran is not in the notebook.

**Two bodies on two clocks.** The quadratic-drag page has two tracks, each with its **own** time
grid: the drag run (`t`) and the drag-free run (`vacuum_t`), which lands later. One slider needs
one timeline, so the **master** is the track with the largest `t_end` (a tie takes the first); the
slider counts its samples, `τ` is its sample time, and **every** track is placed by its *own*
`sampleIndexAt`. A track whose run is over **holds its last sample** and is labelled "landed" (or
"ended"). So at the end the drag body sits where it landed while the drag-free body finishes its
flight. Tested on hand-made tracks `t = [0, 1, 2]` and `[0, 0.5, …, 3]` at `τ = 3`.

### 23.7 Equal aspect and the exact ghost **[IB-friendly]**
A flight of 3.14 m across and 0.7 m up, drawn into a wide box with each axis stretched to fill it,
looks like a high, steep throw. The path would be a **lie about the geometry**. SimForge draws the
x-y scene with **one scale on both axes** (the smaller of the two box-to-model ratios), and centres
the bounds in the box:

<!-- src: frontend/src/lib/animation/timeline.ts:190-194 -->
```ts
  let sx = box.width / dx;
  let sy = box.height / dy;
  if (equal) sx = sy = Math.min(sx, sy);
  const padX = (box.width - sx * dx) / 2;
  const padY = (box.height - sy * dy) / 2;
```

Model `y` points up and the screen's `y` points down, so the map flips it. **Tested**: the bounds'
corners land on the box's corners within `10⁻¹²` relative (one multiply-add of rounding); with
`equal` the metres per drawn pixel are equal on both axes (to `10⁻⁹` relative in the scene test).

The **solid** marker is the numerical position; the **hollow** one (the "ghost") is the reference:
on the linear page the exact position at the numerical grid's times, on the quadratic page the
drag-free flight on its own grid, on the oscillator page `x_exact`. A ghost at the last numerical
sample need not be at `y = 0`: the numerical flight time differs a little from the exact one, which
is the point of showing both. The oscillator's spring is drawn **schematically** (the coils are a
picture) while the positions are **to scale**, and the scene says so. Markers carry `data-x`,
`data-y` and `data-sample`, the series values, so a test compares numbers, never pixels.

### 23.8 Reduced motion, and not drawing too much **[IB-friendly]**
Some people are made ill by moving screens, and operating systems let them say so
(`prefers-reduced-motion: reduce`). SimForge reads that setting and its changes. With it on, **Play
is disabled** with a visible note, but the slider and step buttons still reach **every sample** and
the full path is drawn: the content stays, only the automatic motion goes. If the setting turns on
mid-playback, playback stops. Otherwise a run plays once when you press Run; nothing moves when a
page merely opens.

Re-drawing is kept cheap on purpose: React keeps only the sample **index** as state, so a frame that
lands on the same sample draws nothing. The clock and the anchor live outside React's state. The
picture is SVG, so each position is an attribute a test can read and a screen reader gets a
`<title>`; a few hundred points do not need a canvas.

### 23.9 What is proved, tested and observed
| Claim | Label |
|---|---|
| Every drawn position is a sample of its own track; no frame is interpolated | **proved** (by construction), **tested** (exact `data-x`/`data-y`) |
| `sampleIndexAt`, the anchored clock, the master timeline, the transform, the default rate | **tested** (hand-built grids, invariants, an independent scan) |
| End shows the longest track's last time and markers on the last samples, on all three pages | **tested** (Vitest and Playwright, expected values from the response) |
| Play is off under reduced motion; nothing moves before you press Run | **tested** |
| "Real time", 60 Hz, 8 samples per period | **observed / assumed** (display choices, labelled on screen) |
| The warning catches every aliased run | **not claimed**: it is a threshold on a formula, and the data are unchanged |

### 23.10 Checkpoint **[answer in your own words]**
1. What is the difference between a *sample* and *motion*, and which one does the API return?
2. Why does sample-and-hold never show a position the solver did not compute, while a straight line
   between two samples would?
3. Why is `τ = min(τ₀ + r(now − wall₀), t_end)` better than adding up each frame's `Δt`?
4. In `S = min((N − 1)/cycles, f·T/r)`, what does each term describe, and what do you change when
   each one is the smaller?
5. Which is **proved**, **tested** or **observed**: "frames skip no position that was not
   computed"; "the clock ends exactly at `t_end`"; "real-time playback takes the model's duration
   in seconds"; "8 samples per period are readable"?
6. Why does the quadratic-drag page need a *master* timeline, and what does the drag body do after
   it lands?

### 23.11 Exercises (no solutions given)
- **E23.1** For `t = [0, 0.2, 0.5, 0.9, 1.4]` write the sample shown at `τ = 0, 0.19, 0.2, 0.89, 1.4,
  3`. Then give one `τ` for which linear interpolation would show a position that sample-and-hold
  would not.
- **E23.2** Binary search: for `N = 400`, what is the largest number of halvings needed? (Think
  `2^k ≥ 400`.) Trace `sampleIndexAt` by hand on `t = [0, 1, 2, 3, 4]` with `τ = 2.5`.
- **E23.3** A playback is read 0.5 ms short on every frame at 60 fps for 10 s. How early does a
  summing clock end? What does the anchored clock do instead?
- **E23.4** Run the oscillator with `ω₀ = 2π`, `F₀ = 0`, duration 20 s. At `1×` there is no
  warning and at `100×` there is. Work out `S` both times by hand, then check on the page that it
  names the correct limit.
- **E23.5** A 6 Hz oscillation is sampled at 8 Hz. What false frequency does it seem to have?
  (Use `|f − k·f_s|` with the integer `k` giving the smallest value.) Why is the page's number for
  the same idea built from cycles and `T` instead?
- **E23.6** Choose a 1000 s run. What default rate does the rule pick, and in how many wall seconds
  does it play? Check against 23.6.
- **E23.7** Draw by hand the x-y scene for `x` from 0 to 3.14 m and `y` from 0 to 0.7 m in a
  552 × 252 box, once with equal scales and once without. What is the ratio of the two scales in the
  second drawing?
- **E23.8** (stretch) The plan chose not to let the forms set `N`. List one thing that would get
  better and one that would get worse if it did, in the animation and in what is stored.

## Part 24 — Collisions on a line: events, not time steps

**Code:** `backend/src/simforge/physics/collisions/` (`engine.py`, `model.py`, `schemas.py`), the
route `api/routes/collisions.py`, and the page `/physics/collisions` (`CollisionsLab.tsx`,
`CollisionsResults.tsx`, `animation/CollisionScene.tsx`). Roadmap 4.1; plan and decisions D1-D9:
`docs/plans/ROADMAP_4_1_PLAN.md`.
**Read after:** Part 1 (vectors and units), 1.7 (floating point), Part 20 (energy) and Part 23
(samples, not motion).

**Labels** used throughout: **proved** (algebra you can redo), **tested** (a test against an
independent reference), **observed** (measured on one machine) and **cited** (a published result
this project does not re-prove).
**IB level:** 24.1-24.5 are IB Physics A.2 (momentum, impulse, collisions; 1-D is SL). 24.6 is
a famous puzzle you can follow with IB trigonometry. 24.7 (inelastic collapse) uses a 2 × 2
matrix and its eigenvalues, which is Beyond IB (IB AA HL meets matrices only in some courses); the
idea is still worth reading.

### 24.1 Intuition: skip the boring part **[IB-friendly]**
Every earlier Physics model stepped through time: work out the forces, move a little, repeat
(Parts 4 and 21). Blocks on a frictionless line have **no forces between collisions**, so each
block moves at a constant velocity: x(t) = x₀ + vt, a straight line on a position-time graph. Nothing
interesting happens until two blocks touch.

So the engine does not take time steps at all. It asks one question, again and again: **which
collision happens next, and when?** It jumps straight to that instant, applies the collision rule,
and asks again. This is called an **event-driven** simulation. Between events the motion is exact,
so there is no truncation error to fit or shrink, unlike Parts 5 and 21.

### 24.2 When is the next collision? **[IB-friendly]**
On a line only **neighbours** can touch: block 1 cannot reach block 3 without first hitting
block 2. With N ≤ 4 blocks there are at most 5 candidates: the 3 adjacent pairs, and the outer
blocks with their walls.

For a pair (i, i+1), take
- the **gap** g = x_{i+1} − (xᵢ + wᵢ) (left edge of the right block minus right edge of the left one);
- the **closing speed** c = vᵢ − v_{i+1} (how fast the gap shrinks).

If c > 0 they approach and meet after a time g/c; if c ≤ 0 they never meet (on their own).

**Worked example (the page's default run).** Block 1: m = 1 kg, w = 1 m, left edge at 0, v = +1 m/s.
Block 2: m = 3 kg, w = 1 m, left edge at 3 m, v = −1 m/s. Gap g = 3 − (0 + 1) = 2 m; closing speed
c = 1 − (−1) = 2 m/s; so they meet at t = 2/2 = **1 s**.

<!-- src: backend/src/simforge/physics/collisions/engine.py:153-158 -->
```python
        for i in range(n - 1):
            c = v[i] - v[i + 1]
            # approaching by more than rounding in this pair's own speeds (review fix)
            if c > 4.0 * EPS * max(abs(v[i]), abs(v[i + 1])):
                g = pos(i + 1, t) - (pos(i, t) + w[i])
                cands.append((t + max(g, 0.0) / c, i, "pair", i, c))
```

Two details from 1.7 (floating point):
- The test `c > 4ε × max(|vᵢ|, |v_{i+1}|)`: two blocks whose velocities differ only in the last
  bit are not "approaching"; without it, rounding could invent a collision ages away. It uses the
  pair's **own** speeds, so a slow pair is not ignored just because some other block is fast (a
  review found that bug).
- `max(g, 0.0)`: a gap that rounding has made slightly negative is treated as touching now.

After each event **all** candidates are recomputed (at most 5, so it is cheap). Bigger engines keep
a queue of future events and must throw away events that have gone stale; with so few candidates,
SimForge never keeps one, so nothing can go stale (plan D1).

### 24.3 The collision rule: restitution **[IB-friendly]**
IB uses two ideas for a collision of masses m₁, m₂ with velocities u₁, u₂ before and v₁, v₂ after:
1. **Momentum is conserved** (no outside force during the instant of contact):
   m₁u₁ + m₂u₂ = m₁v₁ + m₂v₂.
2. **Newton's experimental law** with the coefficient of restitution e:
   v₂ − v₁ = e(u₁ − u₂). e = 1 is elastic (they separate as fast as they closed), e = 0 means they
   move off together.

Solving the two equations (do it: substitute v₂ from the second into the first) gives the code's
**stable form**. With the reduced mass μ = m₁m₂/(m₁ + m₂) and the closing speed c = u₁ − u₂:

  J = (1 + e)μc,  v₁ = u₁ − J/m₁,  v₂ = u₂ + J/m₂.

J is the **impulse** (N s): the change of momentum each block receives, equal and opposite. The
event also records its ΔKE from the formula below, not by subtracting kinetic energies, so the
bookkeeping check (24.5) compares two different routes.

<!-- src: backend/src/simforge/physics/collisions/engine.py:231-236 -->
```python
                mu = m[i] * m[i + 1] / (m[i] + m[i + 1])
                j_ = (1.0 + e) * mu * c
                dke = -0.5 * mu * (1.0 - e * e) * c * c  # plan R1
                v[i] -= j_ / m[i]
                v[i + 1] += j_ / m[i + 1]
                impulse = -j_
```

The event table stores the impulse **on block i**, signed (+ is to the right), so a pair's impulse
is −J: block i is pushed left.

**Worked example, continued** (e = 1). μ = 1 × 3/4 = 0.75 kg, c = 2 m/s, J = 2 × 0.75 × 2 = 3 N s.
v₁ = 1 − 3/1 = −2 m/s and v₂ = −1 + 3/3 = 0. Check: momentum before 1 − 3 = −2, after −2 + 0 = −2 ✓;
kinetic energy before ½(1)(1)² + ½(3)(1)² = 2 J, after ½(1)(2)² + 0 = 2 J ✓ (elastic).

**Energy lost** (proved, plan R1). Expanding KE after minus KE before gives

  ΔKE = −½μ(1 − e²)c².

It is zero for e = 1 and largest for e = 0. **Example (the `inelastic_pair` preset):** m₁ = 2 kg at
+3 m/s, m₂ = 1 kg at −1 m/s, e = 0.5. μ = 2/3 kg, c = 4 m/s, so ΔKE = −½ × (2/3) × 0.75 × 16 = **−4 J**.
Check by hand: J = 1.5 × (2/3) × 4 = 4 N s, so v₁ = 3 − 2 = 1 m/s, v₂ = −1 + 4 = 3 m/s; KE goes from
9 + 0.5 = 9.5 J to 1 + 4.5 = 5.5 J, a change of −4 J ✓.

**Walls** are infinitely heavy, so a block bouncing off one keeps no momentum bookkeeping of its own:
v′ = −e_w v. The wall gives an impulse (1 + e_w)m|v|, + at the left wall, − at the right. This is
the **only** way the total momentum can change.

**Two modelling rules** (stated on the page as assumptions, not physics):
- **Simultaneous collisions** (two pairs touching at the same instant, as in Newton's cradle) are
  resolved one pair at a time, from left to right. Real three-body contact depends on how the
  blocks deform, which this model does not include; that is why a start with touching blocks is
  refused and the cradle preset has small gaps.
- **e = 0 with touching neighbours:** one sticking collision makes the pair move together, and a
  touching neighbour still closing on them would then collide again at once, without end. The
  engine takes the limit of that cascade: the whole touching cluster takes one common velocity
  (total momentum over total mass) in one event. A stuck group driven into a **wall** is the same
  idea: bounce, re-stick, bounce, ... shrinks its speed each round by r = (M − (1 + e_w)m_wall)/M,
  so when r ≥ 0 the limit is rest, taken in one event. (Try it: 1 kg at the wall, 3 kg stuck to
  it, e_w = 1 gives r = 0.5.)

### 24.4 Floating point: anchors and snapping **[IB-friendly idea]**
Two ways to store positions:
- **Step forward** at every event: x ← x + v·Δt. Each step adds a rounding error, and after 3,000
  events they have added up.
- **Anchor:** keep (x_k, t_k, v) from the block's last event and compute x(t) = x_k + v(t − t_k)
  only when needed. Each position has the rounding of **one** formula, however many events there
  were. SimForge does this (plan D3).

When a pair collides, the engine also **snaps** the right block exactly into contact
(x_{i+1} = xᵢ + wᵢ). Otherwise a gap of −10⁻¹⁶ m, created by rounding, would leave the blocks
very slightly inside each other. Any other gap that rounding has made a tiny bit negative is
clamped to 0, but only within the stated allowance δ_g = 8ε(|x| + w + |v|t); anything deeper is an
engine error and the overlap check CL-C3 fails. (Snapping itself is tested differently: with it
turned off, a test sees that the contact x_{i+1} = xᵢ + wᵢ is no longer exact to the last bit. The
error left is within δ_g, so CL-C3 alone could not see it.)

### 24.5 The bookkeeping: four checks every run **[IB-friendly]**
The model checks itself against conservation laws (plan D9). Each check reports
(measured error) / (allowed error), and passes at or below 1.
| Check | The law | Why it holds |
|---|---|---|
| CL-C1 | P_end − P₀ = Σ wall impulses | collisions between blocks conserve momentum; only walls change it |
| CL-C2 | KE_end − KE₀ = Σ ΔKE of the events | each event's ΔKE comes from its formula (24.3), a second route to the same total |
| CL-C3 | no gap below −δ_g after any event | snapping and anchors (24.4) |
| CL-C4 | total momentum unchanged at each block-block event | the centre of mass keeps its velocity |

The allowance is 8ε × (number of events + 1) × the scale of the quantity: an **engineering**
bound, a generous constant, not a proof. These checks are not the tests: they run on **your**
inputs, every time. The tests compare against independent references (24.8).

### 24.6 Galperin's billiard: π from collisions **[IB-friendly, with trigonometry]**
A light block m₁ rests between a wall and a heavy block m₂ = 100ⁿ m₁ sliding towards it. Every
collision is elastic. Count **all** collisions, wall bounces included:

| m₂ : m₁ | collisions |
|---|---|
| 1 : 1 | 3 |
| 100 : 1 | 31 |
| 10⁴ : 1 | 314 |
| 10⁶ : 1 | 3,141 |

The digits of π appear. Galperin (2003) proved (**cited**) that the count is ⌈π/θ⌉ − 1 with
θ = arctan√(m₁/m₂). For 100 : 1, θ = arctan(0.1) ≈ 0.09967 rad, π/θ ≈ 31.52, so the count is
32 − 1 = 31. The idea behind it: in the scaled velocities (√m₁ v₁, √m₂ v₂) the kinetic energy is a
circle, and each collision is a reflection that turns the state by 2θ around that circle until no
more collisions can happen.

The test (**tested**) computes ⌈π/θ⌉ − 1 in 60-digit decimal arithmetic (π from Machin's formula,
arctan from its series, both independent of the engine) and requires the engine's count to match
**exactly** for 1 : 1 up to 1 : 10⁶. At 1 : 10⁶ there are 3,141 collisions, more than the 2,000
the page draws frame by frame, so the animation shows the even grid only and says so.

### 24.7 Inelastic collapse: when the collisions crowd together **[Beyond IB]**
Three equal blocks, small e, colliding (1,2), (2,3), (1,2), ... Write u = v₁ − v₂ and w = v₂ − v₃ and
k = (1 + e)/2. One collision (1,2) maps (u, w) to (−eu, w + ku); a (2,3) collision maps it to
(u + kw, −ew). One round of both is the matrix

  M = [[k² − e, k], [−ek, −e]],  with det M = e² and tr M = k² − 2e.

Its eigenvalues are real when tr² ≥ 4 det, which simplifies to e² − 14e + 1 ≥ 0, that is
**e ≤ 7 − 4√3 ≈ 0.0718** (**proved**: redo the algebra). McNamara and Young (1992) showed
(**cited**) that below this threshold infinitely many collisions can happen in a **finite** time:
the gaps and speeds shrink geometrically, like Zeno's paradox.

A computer cannot show infinity. The `three_body_collapse` preset (e = 0.05) shows the intervals
shrinking until floating point runs out, and the engine raises a **heuristic** label "looks like
inelastic collapse" when, in a run that loses energy, 10 events in a row fall at one instant or 10
intervals and closing speeds in a row each shrink by more than 10 %. It is a label, not a proof;
a test checks it appears at e = 0.05 and not at e = 0.1, and never on an elastic run.

### 24.8 What is proved, tested and observed
| Claim | Label |
|---|---|
| The pair rule conserves momentum, reverses the closing speed with factor e, ΔKE = −½μ(1 − e²)c² | **proved** (R1), **tested** on asymmetric masses for e ∈ {0, 0.3, 1} |
| Equal masses with e = 1 exchange velocities; the cradle passes the velocity along | **tested** (R2) |
| Galperin's counts for 1 : 1 to 1 : 10⁶ | **cited** formula, **tested** exactly |
| Collapse threshold 7 − 4√3 for the alternating map | **proved** (algebra), collapse itself **cited** |
| Mutants (1 + e²), swapped masses, a dropped or unsigned wall impulse, no snapping each fail a test | **tested** |
| The checks' allowances (8ε × events × scale) | **engineering choice**, stated |
| The collapse label | **heuristic**, labelled on the page |

### 24.9 Checkpoint **[answer in your own words]**
1. Why does this model need no time step, and what does it compute instead?
2. Why can only neighbouring blocks collide on a line, and how many candidates are there for 4
   blocks and two walls?
3. Write Newton's experimental law and say what e = 1 and e = 0 mean.
4. Why does storing an anchor (x_k, t_k, v) keep positions more accurate than adding v·Δt at
   every event?
5. Which check would catch a wall impulse recorded with the wrong sign, and why?
6. Is "the collapse label proves inelastic collapse" proved, tested, observed or none of these?

### 24.10 Exercises (no solutions given)
- **E24.1** Two blocks: m₁ = 2 kg, w₁ = 0.5 m at x = 0 with v = 4 m/s; m₂ = 6 kg at x = 3 m at rest;
  e = 1. When do they collide, and what are the velocities after? Check momentum and KE.
- **E24.2** Repeat E24.1 with e = 0.5 and e = 0. Compute ΔKE from −½μ(1 − e²)c² and by subtracting the
  kinetic energies. Then run both on the page and compare with the event table.
- **E24.3** Derive J = (1 + e)μc from the two IB equations. Why is the code's form "stable" when one
  mass is 10⁶ times the other? (Hint: what happens to (m₁ − em₂)/(m₁ + m₂) when the numbers are far apart?)
- **E24.4** A block at 2 m/s bounces between two walls 5 m apart (its width 1 m) with e_w = 0.8.
  Write the times of the first three bounces and the impulse at each. Does the run ever stop?
- **E24.5** Using ⌈π/θ⌉ − 1, predict the count for a mass ratio of 16 : 1. Run it on the page with
  your own blocks (not a preset) and compare.
- **E24.6** For e = 0.05, compute k, the trace and the determinant of M, and decide whether its
  eigenvalues are real.
- **E24.7** (stretch) Newton's cradle with gaps passes the velocity along. Predict what happens if
  the first block is twice as heavy as the rest, then check on the page. Which assumption from
  24.3 matters if you close the gaps?

## Part 25 — Discs in a box: collisions in two dimensions

**Code:** `backend/src/simforge/physics/collisions/` (`engine_discs.py`, `discs_model.py`,
`discs_schemas.py`), the route `api/routes/collisions.py`, and the "Discs in a box" view of
`/physics/collisions` (`DiscsLab.tsx`, `DiscsResults.tsx`, `animation/DiscScene.tsx`). Roadmap
4.2; plan and decisions D1-D11: `docs/plans/ROADMAP_4_2_PLAN.md`.
**Read after:** Part 24 (events, restitution, the bookkeeping checks), Part 1 (vectors) and 1.7
(floating point).

**Labels** as in Part 24: **proved**, **tested**, **observed**, **cited**.
**IB level:** 25.1-25.3 are IB Physics A.2 (momentum and collisions; 2-D collisions are HL), with
vectors as in IB AA (the dot product). 25.4 uses the quadratic formula (IB AA) and asks a question
IB never asks: which way of computing it loses digits. 25.6 (chaos) is Beyond IB, as an idea.

### 25.1 Intuition: the same engine, one more dimension **[IB-friendly]**
Part 24's engine asked one question again and again: which collision happens next, and when? On a
line only neighbours could touch. In a box **any two discs can touch**, so with N discs there are
N(N − 1)/2 pairs to check, plus each disc against the wall it is heading for in x and in y. For
8 discs that is 28 pairs and at most 16 wall candidates, 44 in all. That is few enough to check
every one after every collision; a gas of thousands of discs (step 4b) will need something
cleverer.

Between collisions each disc still moves in a straight line at constant velocity:
**r**(t) = **r**₀ + **v**t, now with **r** = (x, y) and **v** = (vₓ, v_y). Positions are disc
**centres** (in Part 24 they were left edges).

### 25.2 When do two discs touch? A quadratic **[IB-friendly]**
Two discs of radii Rᵢ and R_j touch when their centres are σ = Rᵢ + R_j apart. Write the
relative position and velocity as Δ**r** = **r**_j − **r**ᵢ and Δ**v** = **v**_j − **v**ᵢ. After a time
t the centres are Δ**r** + Δ**v** t apart, so they touch when

|Δ**r** + Δ**v** t|² = σ²,

and expanding the dot product gives a quadratic in t:

a t² + 2b t + c = 0, with a = |Δ**v**|², b = Δ**r**·Δ**v**, c = |Δ**r**|² − σ².

Read the three numbers physically:
- c > 0 means the discs start apart;
- **b < 0 means they are approaching** (the gap shrinks); if b ≥ 0 they never meet;
- the discriminant d = b² − ac decides **hit or miss**: d < 0 means they pass each other.

The collision is the **earlier** root, t = (−b − √d)/a: the moment they first touch (the later
root is when they would separate if they passed through each other).

**Worked example (the "ninety degrees" preset).** Disc 1 at (1, 2.5) m moving at (2, 0) m/s; disc 2
at rest at (4, 2) m; both R = 0.5 m, so σ = 1 m. Δ**r** = (3, −0.5), Δ**v** = (−2, 0). Then
a = 4, b = −6, c = 9 + 0.25 − 1 = 8.25 and d = 36 − 33 = 3, so t = (6 − √3)/4 ≈ **1.067 s**.

### 25.3 The collision rule: push along the line of centres **[IB-friendly]**
The discs are **smooth** (no friction), so at contact the only force is along the line joining the
centres. Call the unit vector along it n̂ = Δ**r**/|Δ**r**|. The velocity components **across** that
line (tangential) do not change at all. Along it, the collision is exactly Part 24's 1-D collision
with the **normal closing speed** u = −Δ**v**·n̂:

J = (1 + e) μ u, **v**ᵢ′ = **v**ᵢ − (J/mᵢ) n̂, **v**_j′ = **v**_j + (J/m_j) n̂, ΔKE = −½μ(1 − e²)u²,

with μ = mᵢm_j/(mᵢ + m_j) as before. The impulse acts through both centres, so it has **no
torque** about any point: momentum and angular momentum are both kept (**proved**, plan R1).
Walls are simpler: a side wall reverses only vₓ (vₓ′ = −e_w vₓ), the floor and ceiling only v_y.

<!-- src: backend/src/simforge/physics/collisions/engine_discs.py:323-335 -->
```python
        if j is not None:
            dx, dy = x[j] - x[i], y[j] - y[i]
            dist = math.sqrt(dx * dx + dy * dy)
            nx, ny = dx / dist, dy / dist
            u = max(-((vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny), 0.0)  # normal closing speed
            mu = m[i] * m[j] / (m[i] + m[j])
            jn = (1.0 + e) * mu * u  # plan D3
            dke = -0.5 * mu * (1.0 - e * e) * u * u
            vx[i] -= jn / m[i] * nx
            vy[i] -= jn / m[i] * ny
            vx[j] += jn / m[j] * nx
            vy[j] += jn / m[j] * ny
            impulse: Vec = (-jn * nx, -jn * ny)
```

**The 90° rule** (**proved**, plan R2). Equal masses, e = 1, the target at rest. Then J = m u and
u = **v**·n̂, so the target leaves with (**v**·n̂)n̂, the part of **v** along the line of centres, and
the projectile keeps **v** − (**v**·n̂)n̂, the part across it. These two parts are perpendicular, so
the discs leave **at 90°** to each other. In the worked example the impact parameter (the
sideways offset) is β = 0.5 m = σ/2, so sin φ = β/σ = ½: the target leaves at 30° below the
incoming line at 2 cos 30° ≈ 1.73 m/s and the projectile at 60° above it at 2 sin 30° = 1 m/s.
Snooker players use this rule every day.

### 25.4 Computing the root without losing digits **[IB-friendly idea]**
Floating point stores about 16 significant digits (Part 1.7). Subtracting two nearly equal
numbers keeps only the digits where they differ: this is **cancellation**. The textbook formula
t = (−b − √d)/a cancels badly when √d is close to −b. Since d = b² − ac, that happens when c is
small next to b²/a: the discs are already nearly touching compared with how far apart their
centres are, at any speed. Multiply top and bottom by (−b + √d) and use b² − d = ac:

t = (−b − √d)/a = **c / (−b + √d)**.

Now −b > 0 and √d ≥ 0 are **added**, so nothing cancels. The engine also computes the
discriminant in a second form, d = aσ² − (Δ**r** × Δ**v**)², with the 2-D cross product
ΔxΔv_y − ΔyΔvₓ. It equals b² − ac exactly in algebra, but keeps its digits at a **graze** (when
the discs barely touch and d is tiny).

<!-- src: backend/src/simforge/physics/collisions/engine_discs.py:128-149 -->
```python
    b = dx * dvx + dy * dvy
    dist = math.sqrt(dx * dx + dy * dy)
    b_min = 4.0 * EPS * dist * (speed_i + speed_j)  # rounding in Δv comes from the discs' speeds
    if not b < -b_min:
        return None
    c = dx * dx + dy * dy - sigma * sigma
    cross = dx * dvy - dy * dvx
    d = (dvx * dvx + dvy * dvy) * sigma * sigma - cross * cross  # = b² − ac, without cancellation
    floor = b_min / dist
    if c <= 0.0:
        # A hair inside contact (rounding) and approaching: collide now (plan D2).
        closing = max(math.sqrt(max(d, 0.0)) / sigma, -b / dist, floor)
        # A closing speed that underflows to 0 is no approach at all (security review: it
        # divided by zero in the simultaneity window).
        return (0.0, closing) if closing > 0.0 else None
    if d < 0.0:
        return None
    root = math.sqrt(d)
    closing = max(root / sigma, floor)
    if not closing > 0.0:
        return None
    return c / (-b + root), closing  # the stable form of the earlier root
```

One thing no formula can fix: when two discs **nearly touch**, c = |Δ**r**|² − σ² is itself a
difference of nearly equal numbers. Its relative error is about ε(|Δ**r**|² + σ²)/|c|, so the
contact time inherits it. This is **conditioning** (the problem is sensitive), not a bad method,
and the tests use exactly that bound (**tested** against 50-digit `decimal` roots).

The `b_min` line is the "approaching" test with a floor: rounding in Δ**v** is about ε times the
discs' own speeds, so a pair counts as approaching only if b is more negative than that. Without
it a pair could "collide" again at the same instant forever.

### 25.5 No pushing apart, and the four checks **[IB-friendly]**
After a collision, rounding can leave two discs a hair **inside** contact (by about 10⁻¹⁶ of the
box). Part 24 snapped blocks back into contact. In 2-D a push must pick a direction and would move
the centre of mass, so the engine does **not** correct positions. Instead (Rapaport's rule) only an
approaching pair can collide, so a pair left a hair inside is already separating. The deepest
overlap is **measured** after every event and reported. Each run checks (engineering allowances,
8ε × events × scale, as in Part 24):
- **CD-C1:** the momentum vector changes only by the wall impulses (each component);
- **CD-C2:** KE_end − KE₀ equals the sum of each event's ΔKE from its formula;
- **CD-C3:** no overlap deeper than δ_g = 8ε(L + R_max + V t), with V = √(2KE₀/m_min) a speed no
  disc can exceed (kinetic energy never grows);
- **CD-C4:** momentum and angular momentum about the box's centre are unchanged at each disc-disc
  collision.

e = 0 is refused for discs (e ≥ 0.01): two discs that stick move on together, and near a wall that
starts Part 24's endless bounce-and-stick cascade. The line view keeps e = 0, with its own rules.

Even with e ≥ 0.01 a **jam** remains: a disc pressed into a wall (or a corner) by another bounces
off the wall, hits its neighbour, is pushed back, hits the wall again... When the wall's
restitution is small (with e_w = 0 each round multiplies the speed by about (1 − e)/2), each round
only shrinks the speeds and the discs never separate, so the true motion is the limit of infinitely many
collisions at one instant, and the computer keeps going until the speeds underflow (fall below
the smallest float). Real discs simply come to rest in contact.

**The resting-contact rule** (model 1.1.0) skips to the end of that story. Think of a full lift: the
last person steps in, and everyone shuffles until nobody is pressing into anyone. The rule asks
for one push at every touching place, all at once, such that:
1. pushes only push, they never pull;
2. afterwards nothing is still moving into anything else;
3. a contact that opens by itself gets no push.

Exactly one set of velocities fits all three, and it is also the one with the **least kinetic energy**
that pushes can reach. That is what makes it computable: finding a smallest value is a standard
problem ("non-negative least squares"). A two-disc example by hand: equal discs, the first resting
against the left wall, the second arriving straight at it at 1 m/s. The second must stop, so the pair push
is 1 N s. That push would drive the first into the wall, so the wall pushes back with 1 N s. Both
rest, and ½ J is gone.

It waits until a wall is touched and almost nothing is left: the last ten closing speeds must all be
below a thousandth of the largest. Without that patience it would spoil a row of bouncy discs (a
Newton's cradle), where a long run of collisions at one instant ends by itself. With perfectly
elastic discs it never acts, because they lose no energy. **It is a modelling rule, not a law:** nobody has proved that it
always equals the endless collisions. In the 45 jams tested, the two agree to rounding. You can
switch it off and compare.

It doesn't catch everything. A very heavy disc squeezing a very light one loses speed so slowly that
the rule never sees it dying out, and such a run can still reach the event cap. The page says so.
Nor can any check be certain that a run of collisions is endless. Sometimes the rule steps in on one that
was about to end. By then so little speed is left that the result changes very little: in 144 such cases,
by 0.005 m/s at most after a hit at 2 m/s.

One engineering choice is worth knowing. With a 1,000,000 kg disc behind a 0.01 kg one, ordinary
floating-point arithmetic loses about eight digits. So this small calculation uses exact fractions
(`resting_contact.py`) and rounds once, at the end.

### 25.6 Why 2-D collisions are chaotic **[Beyond IB, as an idea]**
Two discs hit at angle φ. A tiny change in where the first disc is when it arrives changes φ, and
after the collision the outgoing direction is off by roughly (2ℓ/σ) times as much, where ℓ is the
distance it flew. Each collision multiplies a small error by such a factor, so after k collisions
an error of 10⁻¹⁶ m can grow like (2ℓ/σ)ᵏ. With ℓ = 2 m and σ = 0.5 m that is 8ᵏ: after about 18
collisions the 16 digits are gone.

So a long run with many discs **cannot be checked against an exact answer**: the computed path is
not the true path after a while. What can still be checked are the conservation laws (25.5), and
short runs against exact references. This is why the tests use short runs, why time reversal
returns to the start only within an estimate built from the run's own collisions, and why the page
warns that a change in the last digit can change a long run completely. (The statistics of a gas
in 4b do not need the exact path, only its averages.)

### 25.7 What is proved, tested and observed
| Claim | Label |
|---|---|
| The pair rule conserves momentum and angular momentum, keeps tangential components, ΔKE = −½μ(1 − e²)u² | **proved** (R1), **tested** on unequal masses and radii |
| Equal elastic discs, target at rest, leave at 90° | **proved** (R2), **tested** on three impact parameters |
| An elastic hit turns the relative velocity by π − 2 arcsin(β/σ), any masses | **cited** (hard-sphere scattering), **tested** |
| A head-on run equals the line model's run | **tested** (a consistency check) |
| The stable root and the cross-product discriminant against 50-digit roots; the textbook root fails a separating case | **tested** |
| The checks' allowances | **engineering choice**, stated |
| The worst valid run (8 discs, 20,000 events) takes about 1.5 s | **observed** on the cloud machine |
| A jam against a wall or in a corner cascades at one instant | **tested**, with the rule off |
| The resting-contact velocities exist, are unique and never add energy | **proved** (jam plan J1-J2) |
| They equal the limit of the cascade they replace | **observed and tested** on 45 two-disc jams, not proved |

### 25.8 Checkpoint **[answer in your own words]**
1. Why must the engine check every pair of discs, when on a line it checked only neighbours?
2. In a t² + 2bt + c = 0, what do the signs of b and of d tell you physically?
3. Why does a smooth collision leave the tangential velocity components unchanged?
4. Explain the 90° rule using the two parts of **v**.
5. Why is c / (−b + √d) safer to compute than (−b − √d)/a? When do the two agree?
6. Why must the resting-contact rule wait before it acts, and what would go wrong with a cradle?
7. Is "a long 8-disc run follows the true motion" proved, tested, observed or none of these?

### 25.9 Exercises (no solutions given)
- **E25.1** Disc 1 (R = 0.5 m) at (0, 0) moving at (3, 1) m/s; disc 2 (R = 0.5 m) at rest at (4, 2) m.
  Do they collide? If so, when, and where is each centre at that moment?
- **E25.2** In E25.1 take equal masses and e = 1. Find n̂, u and the velocities after. Check that
  they are perpendicular and that kinetic energy is kept.
- **E25.3** Repeat E25.2 with m₂ = 3m₁ and e = 0.5. Compute ΔKE from −½μ(1 − e²)u² and by
  subtracting kinetic energies.
- **E25.4** Show that (−b − √d)/a = c/(−b + √d). Then take a = 1, b = −10⁸, c = 1 and compute both
  on a calculator or in Python. Which one is right?
- **E25.5** A disc bounces in a 6 m × 6 m box (R = 0.5 m) from (2, 2) at (√3, 1) m/s with e_w = 1.
  Which wall does it hit first, when, and at what angle does it leave?
- **E25.6** Run the **head on** preset in the discs view, then build the same run in the line view
  (widths 2R, left edges x − R, walls at 0 and L_x). Compare the event tables.
- **E25.7** (stretch) Run **box of eight**, change one starting velocity in its 6th significant
  digit, and run again. After how many collisions do the two event tables differ?

---

## Part 26 — Two-body orbits: Kepler's equation instead of time steps

**Code:** `backend/src/simforge/physics/orbits/` (`kepler.py`, `two_body.py`, `schemas.py`,
`model.py`), the route `api/routes/orbits.py`, and the page `/physics/orbits` (`OrbitsLab.tsx`,
`OrbitsResults.tsx`, `animation/OrbitScene.tsx`). Roadmap 4.3; plan and decisions O1-O11:
`docs/plans/ROADMAP_4_3_PLAN.md`.
**Read after:** Part 1 (vectors), 1.7 (floating point), Part 20 (energy) and Part 23 (samples).

**Labels** as in Part 24: **proved**, **tested**, **observed**, **cited**.
**IB level:** 26.1-26.3 are IB Physics D.1 (gravitational fields: Newton's law of gravitation,
orbital speed, Kepler's third law, orbital and escape energy) and A.2 (centre of mass), taken from
circles to ellipses. 26.4 uses Newton's method, which IB AA HL meets as an idea; 26.5 (losing
digits) is Beyond IB, as an idea.

### 26.1 Intuition: two bodies are really one **[IB-friendly]**
Each body pulls the other with a force of size G m₁ m₂ / r², along the line between them. Newton's
third law makes the two forces equal and opposite, so the total momentum never changes: the
**centre of mass** (here called the **barycentre**) moves at a constant velocity, and we put it at
rest at the origin.

Now look at body 2 *from* body 1. Its position relative to body 1 is **r** = **r₂** − **r₁**, and
subtracting the two equations of motion gives

  **r̈** = −μ **r** / r³,  with μ = G(m₁ + m₂).

That is the motion of **one** body around a fixed centre of "mass" m₁ + m₂. Solve it once, then
place the real bodies on opposite sides of the barycentre:

  **r₁** = −(m₂/M) **r**,  **r₂** = (m₁/M) **r**,  M = m₁ + m₂.

So the Sun and the Earth both move on ellipses about a point that is (for them) inside the Sun;
two equal stars move on matching ellipses, always opposite each other. Try the **equal binary**
preset.

### 26.2 Ellipses and their numbers **[IB-friendly]**
For a bound orbit the path is an **ellipse** with the centre of attraction at one focus (Kepler's
first law; **proved** from the inverse-square law in Newtonian mechanics, **cited**). Two numbers
fix its shape:
- the **semi-major axis** a (half the long diameter), set by the energy: the specific orbital
  energy is ε = ½v² − μ/r = −μ/(2a), so a = −μ/(2ε). A bound orbit has ε < 0;
- the **eccentricity** e: 0 for a circle, close to 1 for a long, thin ellipse.

The closest point (**periapsis**) is at r = a(1 − e) and the farthest (**apoapsis**) at
r = a(1 + e). From ε you also get **vis-viva**, v² = μ(2/r − 1/a), which says how fast the body
moves at any distance. When ε reaches 0 the body escapes: v = √(2μ/r) is the **escape speed**,
which the page shows and which the refusal message quotes if you go faster.

The program finds a and e from the starting position and velocity. e comes from the
**eccentricity vector** (also called the Laplace-Runge-Lenz vector), **e** = (**v** × **h**)/μ − **r̂**,
which points at periapsis and has length e. With angular momentum per unit mass h = x v_y − y v_x
(a signed number in 2-D: positive means anticlockwise), the inverse-square force keeps three things
fixed: ε, h and the vector **e**. Fixed **e** means the ellipse does not turn: that is special to
the inverse-square law.

Worked example (the **leo satellite** preset): r = 6.771 × 10⁶ m, μ = G M_⊕ ≈ 3.986 × 10¹⁴ m³ s⁻².
A circle needs v = √(μ/r) ≈ 7.67 km/s and takes T = 2πr/v ≈ 5,545 s ≈ 92.4 minutes.

### 26.3 Kepler's three laws as checks **[IB-friendly]**
1. **Ellipses** (26.2): the page draws the path through the exact samples; the tests compare it
   with an independent numerical integration (26.6).
2. **Equal areas in equal times:** the line from body 1 to body 2 sweeps area at the rate ½|h|. h
   is fixed, so the rate is fixed: the **areal velocity** chart on the page is flat, and the body
   moves fastest at periapsis. (Halley's comet spends most of its 75 years far out.)
3. **T² = 4π²a³/μ:** the program *computes* the period this way, so on the page this is exact by
   construction, not a measurement, and the page says so. The independent check is in the tests:
   a numerical integration, which knows nothing of Kepler, closes the orbit at time T.

IB's version is T² = 4π²r³/(GM) for a circle with a small mass; here r becomes a and M becomes
m₁ + m₂.

### 26.4 Kepler's equation and Newton's method **[IB-friendly idea]**
To find where the body is at time t, Kepler introduced two angles:
- the **mean anomaly** M = M₀ + n t, which grows evenly in time (n = 2π/T);
- the **eccentric anomaly** E, which fixes the position: x′ = a(cos E − e), y′ = a√(1 − e²) sin E,
  measured with periapsis on the x′ axis.

They are linked by **Kepler's equation**, M = E − e sin E. Given E you get M at once, but given M
there is **no formula** for E: the equation mixes E with sin E. So it is solved numerically with
**Newton's method**: from a guess E, the next guess is

  E − f(E)/f′(E),  with f(E) = E − e sin E − M and f′(E) = 1 − e cos E.

Each step roughly doubles the number of correct digits once you are close. Newton's method can
fly off from a bad guess, so the solver adds two safety features:
- it starts at E = π, from which Newton's method is known to converge for every e < 1 (Charles and
  Tatum, 1998, **cited**);
- it keeps a **bracket** [lo, hi] that must contain the answer (f is increasing, so the sign of f
  says which side we are on); a step that leaves the bracket is replaced by its midpoint
  (bisection, which always works, just slowly).

<!-- src: backend/src/simforge/physics/orbits/kepler.py:41-56 -->
```python
    for k in range(1, MAX_ITER + 1):
        f = big_e - e * math.sin(big_e) - m
        if f > 0.0:
            hi = big_e
        elif f < 0.0:
            lo = big_e
        else:
            return big_e, k
        slope = 1.0 - e * math.cos(big_e)
        step = f / slope
        nxt = big_e - step
        if abs(step) <= 4.0 * EPS * (abs(big_e) + m + 1.0) / slope:
            return min(max(nxt, lo), hi), k  # inside the bracket, so E stays in [0, 2π]
        if not lo <= nxt <= hi:
            nxt = 0.5 * (lo + hi)
        big_e = nxt
```

When does it stop? When the step is smaller than the **rounding noise** in f divided by the slope.
The first version stopped at a fixed 4ε·|E|, ignoring the slope; near periapsis of a long ellipse
the slope 1 − e cos E is small (about 0.1 at e = 0.9), so the noise in the step was ten times
bigger than the stop test, and the solver flipped forever between two neighbouring floats. A scan
over 100,000 values of M found it; the tests hold the fixed rule to at most 16 iterations
(**tested**), and that scan saw at most 14 (**observed**).

### 26.5 Long ellipses lose digits **[Beyond IB, as an idea]**
Near periapsis of an orbit with e = 0.99, cos E ≈ 1 and e ≈ 0.99, so cos E − e is a small
difference of two numbers near 1: the leading digits cancel and the rounding error (1.7) is now a
hundred times larger relative to the answer. The same happens to 1 − e cos E and 1 − e². The cure
is algebra, not more precision: write cos E = 1 − 2 sin²(E/2), so

  cos E − e = (1 − e) − 2 sin²(E/2),  1 − e cos E = (1 − e) + 2e sin²(E/2),

and compute 1 − e once. Nothing large is subtracted any more. A prototype measured the energy
error at periapsis falling from 47 to 2.3 in units of ε·κ (**observed**), where κ = (1 + e)/(1 − e)
is how much ½v² and μ/r cancel in ε at periapsis.

The same idea explains the limit e ≤ 0.99: errors near periapsis grow like 1/(1 − e), so the cap
keeps that factor at 100, and every check's allowance carries the factor κ.

One more trap: for a **circle**, the eccentricity vector is rounding noise, so its direction (ω,
the argument of periapsis) is meaningless. The program measures the starting angle from that same
ω, so the start is reproduced wherever the noise points; an earlier version measured it apart from
ω and put a circular start at the wrong angle (found in review, before any code existed).

### 26.6 The checks, and what they do and do not show
Every run reports four checks (engineering allowances, a generous constant times ε and κ):
- **KP-C1:** the energy ½|v|² − μ/r stays at its starting value;
- **KP-C2:** the angular momentum h stays fixed (Kepler's second law);
- **KP-C3:** the eccentricity vector stays fixed (the ellipse does not turn);
- **KP-C4:** each solved Kepler equation's residual |E − e sin E − M| is tiny.

These check the **arithmetic** of an exact formula, not the physics: a wrong formula could conserve
energy perfectly. The physics is checked in the tests against independent references: Kepler's
equation against a 50-digit bisection; r = a(1 ± e) at periapsis and half a period later; vis-viva
at every sample; equal areas by adding up thin triangles; and a numerical integration of
**r̈** = −μ**r**/r³ with SciPy, which shares no code with the model; in the plan's prototype it agreed to about 10⁻¹² of a for the
Earth (**observed**), and the tests check that the gap shrinks when the integrator's tolerance is
halved, which is evidence, not a proof.

Rounding in M = M₀ + n t also grows with time: after k periods the phase is off by about
2πk(1 + 1.5κ)ε radians (n inherits the energy's cancellation). The page prints this estimate for
each run.

### 26.7 What is proved, tested and observed
| Claim | Label |
|---|---|
| Two bodies reduce to one in the relative coordinate; both move about a fixed barycentre | **proved** (Newton's third law), **tested** (m₁**r₁** + m₂**r₂** = 0) |
| Bound orbits are ellipses with a, e from the energy and the eccentricity vector | **cited** (Murray and Dermott), **tested** against an independent integration |
| Newton from E = π converges for all e < 1 | **cited** (Charles and Tatum 1998); the bracket makes it safe regardless |
| Kepler's equation is solved to about ε·2π/(1 − e cos E) in at most 16 iterations | **tested** against 50-digit `decimal` |
| Periapsis and apoapsis distances, vis-viva, equal areas, the circular limit | **tested** |
| The period from T² = 4π²a³/μ closes an independently integrated orbit | **tested**, with an **observed** integration bound |
| The per-run check allowances | **engineering choice**, stated |

### 26.8 Checkpoint **[answer in your own words]**
1. Why can two bodies be replaced by one body moving about a fixed centre? What is the mass of
   that centre?
2. Where is the barycentre of the Earth and the Sun, roughly, and why does the Sun still move?
3. Why does Kepler's equation need Newton's method? What does the bracket add?
4. Why is the third-law row on the page not a test of anything?
5. Which conserved quantity tells you the ellipse does not rotate?
6. Why does an orbit with e = 0.99 lose more digits than a circle, and where on the orbit?

### 26.9 Exercises (no solutions given)
- **E26.1** A satellite is 400 km above the Earth (R = 6,371 km, M = 5.97 × 10²⁴ kg). Find its
  speed and period on a circular orbit. Check with the **leo satellite** preset.
- **E26.2** Halley's comet has a = 17.8 au and e = 0.967. Find its periapsis and apoapsis
  distances in au and its period in years (μ ≈ G M_⊙).
- **E26.3** Use vis-viva to find Halley's comet's speed at periapsis and at apoapsis. Check that
  r × v is the same at both (angular momentum).
- **E26.4** Solve M = E − 0.5 sin E for M = 1 by hand with Newton's method from E = π. How many
  steps until four decimal places stop changing?
- **E26.5** Show that cos E − e = (1 − e) − 2 sin²(E/2). Then take e = 0.99, E = 0.001 and compute
  both sides in Python. Which keeps more correct digits?
- **E26.6** Start the Earth with 1.5 times its speed. Is it still bound? What does the page say,
  and what is the escape speed?
- **E26.7** (stretch) Run the **equal binary** preset, then make m₂ ten times smaller. How do the
  two ellipses change, and why does the period change too?

---

## Part 27 — Long-run integrators on an orbit: what a fixed step cannot do

**Code:** `backend/src/simforge/physics/orbits/` (`integrator_study.py`, `integrator_model.py`,
`integrator_schemas.py`), the route `api/routes/orbit_integrators.py`, the page
`/physics/orbits/integrators` (`IntegratorOrbitsLab.tsx`, `IntegratorOrbitsResults.tsx`). Roadmap
4.4; plan and decisions D1-D11: `docs/plans/ROADMAP_4_4_PLAN.md`.
**Read after:** Part 21 (the symplectic steppers), Part 26 (the exact orbit) and Part 1.7 (rounding).

**Labels** as in Part 24: **proved**, **tested**, **observed**, **cited**.
**IB level:** 27.1-27.2 are IB Physics D.1 (orbits, energy) and the idea of a numerical step from
Maths; 27.3-27.6 are Beyond IB, as ideas, and are explained that way.

### 27.1 Intuition: a step is a small lie, and orbits last a long time
Part 26 gave the *exact* orbit with no time step. Most real problems have no such formula, so
programs march forward in small steps of length h. Each step is slightly wrong, and over **many
orbits** the small errors add up. This page asks how they add up for four methods, using the
exact orbit as the referee. One orbit is cut into N_o steps (`steps per orbit`), so h = T / N_o
and a method can be compared across presets, whatever the size of the orbit.

### 27.2 The four methods and what each one does to energy
- **Forward Euler** moves with the velocity it has, then updates the velocity. It adds a little
  energy every step: the orbit spirals outward. **Observed** here: its energy error grows with
  orbit number and is above 10 % by orbit 20 of the earth-sun preset at 100 steps per orbit.
- **Classical RK4** is much more accurate per step (order 4) but has no built-in conservation: its
  energy error also grows steadily (secular drift), only more slowly. **Observed**, not proved.
- **Symplectic Euler** and **velocity Verlet** (orders 1 and 2) update velocity and position in an
  order that keeps the geometry of the motion. Their energy error does not climb: it wiggles
  within a band whose width falls as h falls. That is **cited** (Hairer, Lubich, Wanner,
  *Geometric Numerical Integration*, ch. IX: a symplectic method follows a nearby "modified"
  system exactly, so its energy stays close for exponentially long); on the page it is shown as
  "stays bounded in these runs", never as a theorem.

### 27.3 Angular momentum: exact for two methods, by a short proof
Gravity points along the line to the centre, so q × a = 0 (the cross product of position and
acceleration vanishes). For symplectic Euler, L₁ = q₁ × v₁ = q × (v + h a) = q × v = L₀. Velocity
Verlet works the same way in two lines (plan R1). So **L is conserved exactly in real
arithmetic by both methods, and only rounding moves it** (**proved**). Euler is different: each
step adds h² (v × a), so L drifts (**tested** against that formula to 10⁻¹²). The page's check
IC2 allows rounding of 10²·ε·√n_steps, an empirical random-walk allowance, not a bound.

### 27.4 The error measured against the exact orbit
At each orbit end t = kT the integrated position is compared with the exact one from Part 26.
The difference is split along the direction of motion ("along-track", the phase slip) and across
it, and the **phase error** is the angle between the two position vectors, an independent view of
the same gap (positive is ahead; whole turns are counted, or a method that keeps gaining would
seem to jump back each time it is half a lap ahead). The angular-momentum and phase charts show these **orbit-end** values. The energy
chart is different: a symplectic method's energy error rises and falls *within* every orbit
(largest near periapsis, where the steps are hardest) and is often near its smallest at the
orbit end, so the end values alone would hide the band. The energy chart therefore draws an
**envelope**: the run is cut into at most 200 stretches of steps, and each point is the largest
|ΔE/E₀| inside its stretch. Only the energy chart has a logarithmic axis; L and phase errors are
signed, so they use linear axes. Below the charts an animation plays one period of the exact
orbit (the integrators are not animated).

### 27.5 Fitted slopes: what the table does and does not say
For each run the page fits log₁₀ of **each orbit's largest error** against log₁₀(orbit number) by
least squares; a slope s reads "the error grows like t^s". The largest error in each orbit, not
the value at its end, is used for the reason in 27.4: fitted on end values, Verlet's energy
looked as if it grew like t², when its band is in fact flat (slope about 0 in these runs). Every such number is labelled **observed (fitted)**: it
describes these runs, and says nothing about other orbits, which is why a run with fewer than 3
usable orbit ends shows a dash instead of a slope.

### 27.6 What a fixed step cannot do
An orbit with e = 0.7 moves fast at periapsis and slowly at apoapsis. A step small enough for
periapsis wastes work at apoapsis; a step fit for apoapsis is far too coarse at periapsis. The
study stops a run when it **escapes** (the integrated energy reaches zero: the orbit is no longer
bound), on a **close encounter** (r below 10⁻³ of the periapsis distance) or on **divergence**,
and reports the reason and the last orbit reached. With the `eccentric 0 7` preset at 40 steps
per orbit, Euler, symplectic Euler and Verlet escape before finishing the first orbit and RK4
after 4 (**observed** in the end-to-end test; no request was found that stops by close
encounter, so that branch is tested with a planted orbit). Adaptive steps, which shrink near
periapsis, are the cure; they are not in the engine yet, so e is capped at 0.9.

### 27.7 How we know (and what is cited)
| Claim | Label |
|---|---|
| L conserved exactly by symplectic Euler and velocity Verlet in exact arithmetic | proved |
| Euler's per-step ΔL = h²(v × a); the first-step identity of Euler on a circle | tested (10⁻¹²) |
| Fitted orders about 1, 4, 1, 2 over per-method step windows, ±0.25 | tested at the windows, observed |
| Symplectic energy stays bounded; RK4 and Euler drift | cited (HLW), observed in these runs |
| The exact reference one period later matches the state now within 10⁻⁹·\|r\| per orbit, up to 200 orbits | tested (self-consistency, IC5) |
| The reference is in fact good to about 6×10⁻¹² relative at 200 orbits | observed (a review measurement) |

### Checkpoint and exercises
**Checkpoint.** Why is a symplectic method's L unchanged by a step even though its position error
is not zero?
- **E27.1** Run `earth sun` at 100 and 1000 steps per orbit. How does Verlet's energy band change
  when N_o grows tenfold? Predict, then check the chart.
- **E27.2** A run that stops in its first two orbits shows a dash instead of a slope. Why can no
  slope be fitted there, while a run that stops at orbit 10 still gets one?
- **E27.3** Run `eccentric 0 7` with 200 steps. Which methods survive 20 orbits? What does that say
  about where the steps are needed?
- **E27.4** Repeat the proof of 27.3 for forward Euler's first step and find the extra term.
- **E27.5** Why is the fitted slope called "observed (fitted)" and not "the order of the method"?

## Part 28 — A gas of hard discs: pressure, temperature and the spread of speeds

**Code:** `backend/src/simforge/physics/kinetic/` (`engine_gas.py`, `speed_law.py`,
`gas_schemas.py`, `gas_model.py`), the route `api/routes/kinetic.py`, the page `/physics/gas`
(`GasLab.tsx`, `GasResults.tsx`, `animation/GasScene.tsx`). Roadmap 4.5 (4b); plan and decisions
D1-D8: `docs/plans/ROADMAP_4_5_PLAN.md`.
**Read after:** Part 25 (discs in a box: contact times and the collision rule) and Part 1.7
(rounding).

**Labels** as in Part 24: **proved**, **cited**, **tested**, **statistical**, **observed**.
**IB level:** 28.1-28.3 are IB Physics B.3 (gas laws and the kinetic model) as listed for P7 in
`IB_FOUNDATIONS.md` (the detailed syllabus lines are not verified there), here in two dimensions;
28.4-28.6 are Beyond IB, as ideas, and are explained that way.

### 28.1 Intuition: a gas is many collisions, and its numbers are averages **[IB-friendly]**
The IB kinetic model says: a gas is many small particles moving at random, bouncing off each other
and the walls; **pressure** is the push of the wall hits, and **temperature** measures the mean
kinetic energy. This page builds exactly that, with no formula for pressure put in: 200 discs at
most, each moving in a straight line until it meets another disc or a wall, and the simulation
**measures** what comes out.

Three things make it a real experiment rather than a cartoon:
- the collisions are **exact** (the same rule as Part 25, with e = 1: no energy is lost);
- the answers are **averages over time**, so each has an error bar;
- the answers are compared with laws found by other people (**cited**), never with the code's own
  output.

Units are SI: an argon-like disc has m ≈ 6.63 × 10⁻²⁶ kg and R = 1.88 × 10⁻¹⁰ m (a model
radius, of the order of argon's size). In 2-D a "volume" is an area A and a "pressure" is a force
per unit **length** of wall (N/m).

### 28.2 Temperature is kinetic energy **[IB-friendly]**
In 3-D the IB result is ½m⟨v²⟩ = (3/2)k_B T: three directions, ½k_B T each. A disc can only move
in two directions, so in 2-D

  KE per disc = k_B T, that is T = KE / (N k_B).

With e = 1 the total KE never changes (check **G1**: it is constant to rounding, **tested** over
100,000 events), so T is fixed by the starting temperature T₀ you type: the page sets
KE₀ = N k_B T₀ up to rounding. What *does* change is how that energy is shared out (28.4).

With two species (say helium-like and argon-like, mass ratio 10) the light discs move faster, but
in equilibrium **each species has the same mean KE** (equipartition, **cited**). The page measures
T₁ and T₂ separately and tests whether they agree (check **G6**, 28.5).

### 28.3 Pressure from wall hits **[IB-friendly]**
When a disc of mass m hits the right wall with velocity component vₓ, the wall reverses vₓ and
receives impulse 2m|vₓ|. Add up every wall impulse over a long time Δt and divide by Δt: that is
the average force. Divide by the length of wall and you have the 2-D pressure P.

**One disc, by hand (R1, tested to 10⁻¹²).** A disc in a box of width Lₓ can travel only
Lₓ − 2R between the walls (its centre stops R from each wall). It hits the right wall every
2(Lₓ − 2R)/|vₓ| seconds, so the average force on that wall is

  2m|vₓ| / (2(Lₓ − 2R)/|vₓ|) = m vₓ² / (Lₓ − 2R).

This is why the page uses the **reachable area** A′ = (Lₓ − 2R)(L_y − 2R) and the reachable
perimeter: with them, discs that never meet each other give exactly the 2-D ideal gas law
P A′ = N k_B T.

The page reports the **compressibility factor**

  Z = P A′ / (N k_B T),

which is 1 for an ideal gas. Any departure from 1 is caused by the discs hitting **each other**.

### 28.4 Why the speeds spread out, and which law they follow **[Beyond IB, as an idea]**
Start every disc at the same speed (preset `same speed`). After a few collisions per disc the
speeds are spread out: a glancing collision can leave one disc almost at rest and the other
faster. Total energy stays fixed; only the sharing changes.

Which spread? Count the ways to share a fixed energy among N discs. With energy E fixed, the N
velocity pairs lie on a "sphere" in 2N dimensions, and if the motion visits every part of it
evenly (**ergodicity: assumed, not proved** for discs in a box), the chance of one disc having
speed v works out (**proved, given ergodicity**: derived in the plan and in the tests) as

  f_N(v) ∝ v (1 − m v² / 2E)^(N−2), up to the largest speed √(2E/m).

For many discs this becomes the 2-D **Maxwell-Boltzmann** law f(v) = (m v / k_B T) e^(−m v² / 2k_B T).
The code uses the exact finite-N form for the test, as a cumulative probability:

<!-- src: backend/src/simforge/physics/kinetic/speed_law.py:58-63 -->
```python
def finite_n_cdf(v: float | FloatArray, mass: float, energy: float, n: int) -> float | FloatArray:
    """R3: F_N(v) = 1 − (1 − m v²/2E)^(n−1), 0 below v = 0 and 1 above √(2E/m)."""
    _check_n(n)
    va = np.asarray(v, dtype=np.float64)
    x = _x(va, mass, energy)
    return _out(np.where(va <= 0.0, 0.0, 1.0 - (1.0 - x) ** (n - 1)), v)
```

On the page each species gets a histogram (grey bars) with both laws drawn as expected counts:
the exact law for N discs (solid) and Maxwell-Boltzmann (dashed). For 40 discs they are already
close; for 50 or more they differ by at most 0.005 in cumulative probability, so the test cannot
tell them apart (the page says so).

### 28.5 What a statistical test can and cannot say **[Beyond IB, as an idea]**
The speeds are random, so "the histogram matches the curve" needs a rule. The page uses the
**Kolmogorov-Smirnov** test: it finds the largest gap D between the measured cumulative
proportion and the law's, and asks how often a gap that large would happen by chance if the law
were true. That chance is the **p-value**.

- The test **fails** if p < α = 0.001. So even when the law is right, about **1 run in 1,000
  fails** by bad luck (the false-alarm rate). With two species each is tested at α/2, so the
  whole check keeps a rate of at most 1 in 1,000.
- A **pass** does not prove the law; it means the data are consistent with it at this sample
  size. A planted wrong law (Maxwell-Boltzmann for N = 2) is rejected in the tests, which shows
  the test has teeth.
- The samples must be close to independent: one disc per snapshot, snapshots at least 5
  collisions per disc apart, at least 200 samples (otherwise "not enough samples"). For two
  species the 5 is multiplied by f = (m₁ + m₂)²/(4m₁m₂): a head-on collision between masses 1
  and 10 passes at most 40/121 of the energy, so f = 121/40 ≈ 3 collisions do the mixing one
  equal-mass collision does. A rule of thumb (labelled a heuristic), not a derivation.

Equipartition (G6) compares T₁ − T₂ with 3 standard errors. The error is taken from the
**difference in each time block**, because n₁T₁ + n₂T₂ is fixed: when one species is hot the other
is cool, so their errors are linked and adding them separately would understate the spread.

### 28.6 Error bars, equilibration and the walls **[Beyond IB, as an idea]**
- **Equilibration.** Statistics start only once **every** disc has had at least 10 collisions
  with other discs (wall hits do not change a speed). If that never happens the page says **"not
  equilibrated"**: no statistics, which is neither a pass nor a fail. A thin box is the easy way to
  see it.
- **Error bars.** The measurement time is cut into 20 blocks; Z is measured in each, and the
  standard error is the spread of the 20 values divided by √20 (**observed**, not a bound).
- **References for Z.** The virial series Z ≈ 1 + 2η′ + 3.128η′² (the 2η′ term is **exact** for
  hard discs; the next is **cited**), and Henderson's equation Z = (1 + η′²/8)/(1 − η′)²
  (**cited, approximate**), where η′ = NπR²/A′ compares the discs' area with the reachable
  area A′ (close to the fraction of the box they cover when the box is large).
- **Walls.** Even the dilute preset reads Z = 1.0194 ± 0.0001, about 7 standard errors below
  the virial value 1.0203; the wall layer below predicts about −0.0006 of that (**observed**).
- In the dense preset Z ≈ 1.88 while Henderson says 2.06: about 9 % low (**observed**).
  In a small box the discs crowd into a layer at the walls, so the middle of the box is slightly
  less dense than N/A′, and the wall pressure is lower. Making the box larger at the same η′
  shrinks the gap: −0.28 at 10 diameters, −0.18 at 15, −0.13 at 24 (**observed**, recorded in
  `SCIENTIFIC_VALIDATION.md`). Henderson describes an infinite gas; this is a small box.

### 28.7 Engineering: an event queue **[Beyond IB, as an idea]**
Part 25 re-checked every pair after every collision: fine for 8 discs, far too slow for 200
(about 20,000 pairs, hundreds of thousands of times). The gas engine keeps a **queue** of
predicted events sorted by time (a heap), and each disc carries a **collision counter**. When a
disc collides, every prediction involving it is now wrong, but rather than search the queue for
them, the engine just notes that the counter moved on: a popped prediction whose counters do not
match is **stale** and skipped.

<!-- src: backend/src/simforge/physics/kinetic/engine_gas.py:219-227 -->
```python
    def _valid(self, e: _Entry) -> bool:
        _, _, _, i, j, _, ci, cj = e
        return ci == self.count[i] and (j < 0 or cj == self.count[j])

    def _pop_valid(self) -> _Entry | None:
        while self._heap:
            e = heapq.heappop(self._heap)
            if self._valid(e):
                return e
```

Most of a run is one small calculation, "when will these two discs touch?", done millions of times. Calling
Part 25's function for it cost more than the arithmetic inside, so the engine has that formula written out in
its loop, and pairs that are moving apart leave before any square root. The run takes about half as long and every
number is the same to the last digit (**tested**).

Every event costs more when there are more discs to re-check, so one run may follow fewer events with 200
discs than with 40. When you move the discs slider past that point the page lowers Events for you and says so,
and puts your number back if you take discs away again (`mostEvents` in `lib/kinetic/gas_fields.ts`, the server's
own cost formula).

How do we know the new engine is right? It is **cross-checked** against Part 25's engine, an
independent implementation of the same rules: the same next event over 1,000 random states
(**tested**), and the same sequence for at least 40 events. After that the two drift apart, not
because one is wrong but because hard discs are **chaotic** (Part 25.6): a difference in the last
digit grows at every collision.

One more trap: events closer in time than rounding are treated as simultaneous. Part 25's window
had a floor of about 10⁻¹⁵ s, harmless for metre-sized discs; but argon-sized discs collide every
10⁻¹³ s, so that floor would have merged unrelated events. The gas uses the box crossing time
instead, and a test runs the same start scaled down by 10⁸ to show nothing changes.

### 28.8 What is proved, cited, tested, statistical and observed
| Claim | Label |
|---|---|
| KE constant to rounding; no overlap; pair momentum and angular momentum kept (G1-G3) | tested bounds, checked every run |
| The engine finds the same next event as 4.2's | tested (1,000 states) |
| One disc's wall pressure m vₓ²/(Lₓ − 2R) | proved by hand, tested to 10⁻¹² |
| The 2η′ term of Z | proved (exact for hard discs) |
| Henderson's equation, the next virial term | cited, approximate |
| The finite-N speed law | proved, given ergodicity (which is assumed) |
| Speeds follow it; species share T | statistical (α = 0.001; 3 standard errors) |
| Z in the presets; the wall-layer trend; run times | observed |

### 28.9 Checkpoint **[answer in your own words]**
Why does a run of 40 discs that all start at the same speed end up with a spread of speeds, even
though no energy is added or lost?

### 28.10 Exercises (no solutions given)
- **E28.1** Run `argon dilute`. Z is about 1.02. Use 28.6 to say which part of the 0.02 comes from
  the discs' own size.
- **E28.2** Run `he ar mixture`. Which species has the wider speed histogram? Use 28.2 to explain
  why, given that both have the same temperature.
- **E28.3** Change the seed of `same speed` five times and note the KS p-value each time. Roughly
  how many failures would you expect in 1,000 seeds? Why must a failing seed never be swapped for a
  passing one?
- **E28.4** Make a run that shows "not equilibrated". What did you change, and why does that cut
  the number of collisions between discs?
- **E28.5** Use 28.3 to show that one disc pushes on the right wall with pressure m vₓ²/A′ and on
  the top wall with m v_y²/A′. Why does the average of the two give k_B T/A′ for one disc, and
  P A′ = N k_B T for N discs that never meet?

---

## Part 29 — Four moving pictures: a pendulum, a circle, π, and two kinds of air

These four pages have few settings and one clear question each. The physics is close to the IB
course; what goes beyond it is marked **[beyond IB]**.

### 29.1 Does a bigger swing take longer? (`/physics/pendulum`)
**Intuition.** Pull a pendulum further and it has further to go, but it also gets pulled back harder
and moves faster. For small swings the two almost cancel, so the time stays the same. For big swings
the pull stops keeping up, and the swing takes longer.

**Why.** Gravity's pull along the arc is `mg sin θ`. The IB formula swaps `sin θ` for `θ`:

| θ | θ in radians | sin θ | the swap is too big by |
|---|---|---|---|
| 10° | 0.1745 | 0.1736 | 0.5 % |
| 60° | 1.047 | 0.866 | 21 % |
| 120° | 2.094 | 0.866 | 142 % |

With the swap you get simple harmonic motion and `T₀ = 2π√(l/g)`. Without it, Newton's second law is
`θ″ = −(g/l) sin θ`, and the period is **[beyond IB]**

`T = T₀ · (2/π) · K(sin²(θ₀/2))`,

where `K` is the *complete elliptic integral*, a function you look up or compute, like a sine. What
matters is what is missing from the bracket: no `l`, no `g`, no `m`. A 90° swing takes 1.18 times
the small-swing time on Earth, on the Moon, for any rod.

**How we know.** Three routes that share nothing give the same motion: the formula, a step-by-step
solver that only knows `θ″ = −(g/l) sin θ`, and, in the tests, a sum of cosines from a 19th-century
series. Near 180° the bob almost balances on top. There a tiny error grows, so the allowance for the
check grows too, as `1/cos(θ₀/2)`.

### 29.2 What sets the size and time of the circle? (`/physics/charged-particle`)
The magnetic force `F = qvB` is always at right angles to the velocity. A force at right angles does
no work, so the speed never changes; it only turns the particle. A force of constant size that is
always sideways is what circular motion needs:

`qvB = mv²/r`, so `r = mv/(qB)`.

One circle is `2πr` long, so `T = 2πr/v = 2πm/(qB)`. **The speed has cancelled.** A particle twice as
fast makes a circle twice as big in the same time. That is why the dashed particle on the page always
comes round together with the solid one, and it is how a cyclotron can use one steady frequency.

The page works in elementary charges and atomic mass units. It leaves out relativity, which would
make the particle act heavier by `γ − 1`: 0.5 % at a tenth of the speed of light, the page's limit.

### 29.3 How can collisions count the digits of π? (`/physics/collisions/pi`)
A small block sits between a wall and a big block that slides in. Nothing loses energy. If the big
one is 100 times heavier they collide 31 times; 10,000 times heavier, 314 times.

**Where the circle comes from.** Kinetic energy stays the same: `½mv² + ½MV² = E`. Call
`x = √M · V` and `y = √m · v`. Then `x² + y² = 2E`, a circle. Every state of the two blocks is a
point on it, and every collision jumps to another point:

- hitting the wall flips `v`, so the point jumps straight across the x-axis;
- hitting each other keeps momentum, `mv + MV = √m·y + √M·x`, which is a straight line, so the point
  jumps along a line that always has the same slope.

Two fixed directions, back and forth, cut the circle into equal arcs of `2θ`, where
`tan θ = √(m/M)` (the inscribed-angle theorem). The jumps stop when the big block is moving away
faster than the small one can follow. So the count is the number of whole `θ`s that fit before `π`:

`N = ⌈π/θ⌉ − 1`.

With `M = 10,000m`, `θ = arctan(1/100) ≈ 0.01`, and `π/0.01 = 314.16`. That is the whole trick.

**Proved and not proved.** The formula is proved. That it gives π's digits needs `arctan(0.01)` to
be close enough to 0.01, which could only fail if π had a very long run of nines at just the wrong
place. Nobody has found one, and nobody has proved there isn't one. So the page checks its five
cases and says no more.

**Watching it.** For five digits, nearly all 31,415 collisions happen in a moment. In real time you
would see a blur. So half the frames are spread evenly over time and half evenly over the
collisions, and the clock shows the true time of the frame you are on.

### 29.4 Does it matter which kind of air drag you use? (`/physics/projectile/drag-comparison`)
To compare two laws fairly you have to decide what "equal" means. Here both have the same drag at
the launch speed `v₀`: `R` times the weight.

- Grows with speed: `D = R·mg·(v/v₀)`
- Grows with speed squared: `D = R·mg·(v/v₀)²`

Below `v₀` the fraction `v/v₀` is under 1, and squaring makes it smaller. At half speed the first
kind is at a half and the second at a quarter. A throw from the ground only slows down, so the
squared kind takes less off it: 54 m against 45 m for the default throw. Throw slowly from high up
and the ball falls faster than `v₀`. Now squaring makes the fraction bigger, and the answer can turn
round. The page's sentence is written from the run, so it turns round too.

**This is a choice, not a fact about air.** Match them at another speed and the paths move. For a
real ball the squared kind is the one that fits.

### 29.5 A picture is a claim
Animation is persuasive, so it has rules here:

1. Every position on screen comes from the run, not from the drawing code. When a method's steps are
   too far apart to look smooth, the server joins them with a curve and the caption says so.
2. When the clock is not real time, the page says so.
3. When a model has no path, only a start and an end (a market before and after a tax), the lines may
   slide so you can see which one moved, but the note says the places between are not calculated.

The code: `frontend/src/components/animation/` has one small file per picture, and
`frontend/src/components/SettingsLab.tsx` is the page all four share.

### Checkpoint and exercises (no solutions)
**Checkpoint.** On the charged-particle page, why does doubling the speed leave the time alone, while
on the pendulum page a bigger swing takes longer?

- **E29.1** Use the pendulum page to find the angle at which a swing takes twice the small-swing time.
  How would the answer change on the Moon? Predict first.
- **E29.2** A student times 10 swings from 20° and gets `g` from `T₀ = 2π√(l/g)`. By about how many
  per cent is their `g` wrong because of the angle alone? Is it too big or too small?
- **E29.3** A proton and an alpha particle have the same kinetic energy. Work out the ratio of their
  radii, then check it by setting the speeds.
- **E29.4** Draw the circle of 29.3 for equal masses. Mark all 4 points and check that 3 collisions
  is right.
- **E29.5** Find a throw for which both kinds of drag give the same range within 1 %. Is it one where
  drag hardly matters, or one where the two effects cancel?

## Part 30 — A wind on the ball, and three stars on one path

Two additions with one idea each. A wind shows that **drag cares about the air, not the ground**. The
figure eight shows that **a motion can be exactly right and still fall apart when you touch it**.

### 30.1 Wind: the force depends on the speed through the air
**Intuition.** Cycle at 20 km/h with a 20 km/h wind behind you and you feel no air at all. The road
says you are moving; the air says you are not. Drag listens to the air.

So the drag law keeps its shape and only its velocity changes, from `v` to `v − w`, where `w` is the
wind:

- linear drag: `F = −b(v − w)`
- quadratic drag: `F = −c|v − w|(v − w)`

On the page a positive wind blows from behind the ball and a negative one against it. It is steady,
level and the same at every height. A real wind is weaker near the ground and comes in gusts.

**With no drag, wind does nothing.** Set `b` or `c` to 0 and `w` disappears from both laws. Wind has
no force of its own; drag is the only grip it has on the ball.

### 30.2 Linear drag: the wind moves the landing and nothing else
Write Newton's second law for each direction, with `k = b/m`:

`dvx/dt = −k(vx − w)` and `dvy/dt = −g − k vy`.

There is no `w` in the second one. So **height and flight time stay exactly the same**, whatever the
wind. The default throw (20 m/s at 45°, 1 kg, `b = 0.1 kg/s`) always lands after 2.76 s:

| Wind | Lands at | Flight time |
|---|---|---|
| none | 34.1 m | 2.76 s |
| 10 m/s from behind | 37.6 m | 2.76 s |
| 10 m/s against | 30.6 m | 2.76 s |

The exact solution of Part 3 gains one term in `x` and one in `vx`:

`x = vx₀ t ψ(kt) + w k t² φ(kt)` and `vx = vx₀ e^(−kt) + w k t ψ(kt)`.

You can check them without solving anything. At `t = 0` both extra terms are 0, so the start is right.
After a long time `vx` tends to `w`: the ball ends up drifting with the air.

**A ball can come back.** In a strong headwind the ball stops and then moves backwards, because the air
is still passing it. Throw at 75° into 60 m/s and it lands 20.6 m *behind* the cannon.

### 30.3 Quadratic drag: the directions are tied together
Now the speed `|v − w|` appears in both equations. A headwind raises it, so the air also resists the
climb more. The ball goes less high and lands sooner (default page: 2.59 s into 10 m/s, 2.67 s in still
air, 2.74 s with it behind). That is a real difference between the two laws, not a bug in one of them.

**How it is checked.** There is no exact path. But someone drifting along in a balloon at the wind's
speed feels still air, and Newton's laws are the same for them. So every check of Part 18 is made with
the velocity the balloonist sees. One case even becomes exact: if the wind equals the ball's horizontal
speed, the balloonist sees a ball go straight up and down, and that flight has formulas.

**Energy.** Still air can only take energy from the ball. A wind can also give some, so on these runs
the work done against drag can be negative. The bookkeeping, kinetic + potential + work against drag,
still has to stay constant.

The best-angle pages, the integrator study and the drag comparison still use still air.

### 30.4 Three stars: why there is usually no formula **[beyond IB]**
Two stars go round each other on ellipses for ever, and Part 26 has the formula. Add a third and there
is no general formula. Each star feels two pulls, both changing all the time. Usually two of them end
up close together and throw the third one out.

There are special exceptions. Cristopher Moore found one with a computer in 1993, and Alain Chenciner
and Richard Montgomery proved in 2000 that it exists: **three equal stars chase each other along one
figure of eight, each a third of a loop behind the next.**

**Why it can work.** Look at the start: stars 1 and 2 are at opposite ends and star 3 is exactly
half-way between them. Their pulls on star 3 cancel. Star 3 pulls both ends inwards, and they pull each
other. A sixth of a loop later the three are in line again,
with a different star in the middle.

### 30.5 One solution, every size
The page is solved once in "natural" units (`G = 1`, mass 1, size 1), where a loop takes 6.3259 units
of time. Newton's law then fixes the real time. Gravity is `Gm/a²`, so a distance `a` is covered in a
time that grows like `√(a³/(Gm))`:

`T² ∝ a³/m`, **Kepler's third law [IB SL]**, for an orbit that Kepler never saw.

For stars like the Sun and a size of 1 au, `T = 1.007` years. Four times the size: `√(4³) = 8` times
as long.

### 30.6 Kept, turned or lost
| Change | What happens in the run |
|---|---|
| none | the same eight for all 20 loops |
| star 1 starts 1 % too far out | still an eight after 15 loops, but it has turned by 71° |
| star 1 starts 5 % too far out | 7 loops on the eight; after 18 a star is five sizes from the middle |
| star 1 twice as heavy | not one loop |

These are **observed** in the numerical runs, not proved.

How does the program decide that three stars are "on an eight"? For each loop it turns the perfect
eight until it fits best, then measures how far the worst star is from it. More than a quarter of the
eight's size, and the stars have left. The quarter is our choice, and the first graph shows the
distance so you can judge it yourself.

### 30.7 When to stop believing a calculation
When two stars nearly hit, a tiny difference before becomes a big one after. This is **chaos**: the
law is exact, but a small error grows until the answer is worthless. A smooth picture would hide that.

So each run is solved twice, once 100 times more accurately than the other. While both agree to 0.1 %
of the size, the picture goes on. When they don't, it stops and says why. Agreement is evidence, not
proof, but it is honest about how far the evidence reaches. A run also stops when two stars come within
a ten-thousandth of the size, where the energy sum loses too many digits to test anything. The other checks are laws: total energy,
momentum and spin must stay the same, and the perfect eight must come back to its start.

The code: `backend/src/simforge/physics/three_body/model.py` (`accelerations` is Newton's law, star by
star) and `frontend/src/components/animation/FigureEightScene.tsx`.

### Checkpoint and exercises (no solutions)
**Checkpoint.** With linear drag a headwind leaves the flight time alone, but with quadratic drag it
shortens it. Which part of the second force law makes the difference?

- **E30.1** With linear drag, find a wind for which a 45° throw at 20 m/s lands at the same place as it
  would with no air at all. Predict first whether it must be faster or slower than the ball.
- **E30.2** Show from `dvx/dt = −k(vx − w)` that a ball thrown with `vx₀ = w` keeps its horizontal
  speed. What does the balloonist see?
- **E30.3** Can a wind from behind make a ball go *further* than with no air? Find a run that does, and
  say where the extra energy comes from.
- **E30.4** Predict the time for one loop at 2 au with stars of 2 solar masses. Then run it.
- **E30.5** Start star 1 1 % too close in instead of too far out. Which way does the eight turn now?
- **E30.6** Find the heaviest star 1 for which the eight still lasts all of 5 loops.

## Part F1 — IB Foundations: momentum, impulse and collisions

*IB Physics A.2 (momentum, impulse, collisions and explosions: 1-D SL, 2-D HL) with energy from
A.3. The page is `/foundations/physics/collisions`, in the separate IB Foundations area. It is a
precursor to Part 24 (collisions on a line) and Part 25 (discs), which go further.*

### F1.1 Momentum is kept; kinetic energy usually is not **[IB core]**

Intuition first. When two trolleys collide, each pushes the other for the same time with forces
that are equal and opposite (Newton's third law). So whatever momentum one gains, the other loses:
the total p = m₁v₁ + m₂v₂ cannot change, whatever the bodies are made of. Kinetic energy has no
such protection. Some of it can turn into sound, heat and bent metal, so it is kept only in an
*elastic* collision.

Try the "perfectly inelastic" preset: m = (2, 3) kg, u = (5, 0) m/s. They stick, so they share one
velocity V, and momentum alone gives it: 2·5 = (2 + 3)V, so V = 2 m/s. Kinetic energy before is
½·2·25 = 25 J; after, ½·5·4 = 10 J. The momentum bars are equal; the energy bars are not.

**Checkpoint:** in the "elastic equal" preset the bodies swap velocities. Show that both the
momentum and the kinetic energy are the same before and after.

### F1.2 Impulse and the force-time graph **[IB core]**

Impulse is the change in momentum of one body: J = Δp = m(v − u). Newton's second law in the form
F = Δp/Δt says the *average* force is J/Δt. On the page, the force-time graph shows a smooth
half-sine pulse with the dashed average beside it. Both have the same area, J.

Why crumple zones work: the impulse is fixed by the change in velocity, so making the contact
time Δt longer makes the average (and peak) force smaller. Change Δt on the page and watch the
force graph flatten while J stays the same.

The pulse shape is a **modelling choice**, marked so on the page: the IB guide only asks for the
area and the average. For this shape the peak is π/2 ≈ 1.57 times the average.

### F1.3 Explosions **[IB core]**

Two parts start together at velocity u and push apart. Total momentum stays (m₁ + m₂)u, so if you
know v₁ you know v₂: v₂ = ((m₁ + m₂)u − m₁v₁)/m₂. From rest, the momenta are equal and opposite,
so the lighter part moves faster. Kinetic energy *increases*: it comes from a store (a spring,
chemical energy). The page computes the energy released as ½m₁(v₁ − u)² + ½m₂(v₂ − u)², a sum of
squares, so it can never come out negative.

**Checkpoint:** m = (1, 3) kg from rest with v₁ = −3 m/s. Find v₂ and the energy released by hand,
then check on the page.

### F1.4 The coefficient of restitution **[Extension, beyond the IB guide]**

The IB guide does not ask you to solve momentum and energy together. To give every collision
between "elastic" and "stuck" one number, the page uses Newton's experimental law: the bodies
separate at e times the speed they approached, v₂ − v₁ = e(u₁ − u₂). With momentum conservation
this gives

    v₁ = V − e·m₂(u₁ − u₂)/(m₁ + m₂),   v₂ = V + e·m₁(u₁ − u₂)/(m₁ + m₂),

where V is the centre-of-mass velocity. e = 1 is elastic and e = 0 is stuck together. The energy
lost is ½μ(1 − e²)(u₁ − u₂)², with μ = m₁m₂/(m₁ + m₂). The page computes the loss from this
formula, not as "energy before minus energy after": near e = 1 the two energies are almost equal,
and subtracting them would leave mostly rounding noise (Part 1.7).

### F1.5 Two dimensions **[IB HL]**

In a plane, momentum is conserved in x and in y separately. IB HL questions give you three of
the four velocities; the page does the same: you give u₁, u₂ and v₁, and it finds v₂ from both
components. Then it checks the kinetic energy to say what kind of collision that was. If the
energy went *up*, the page flags it: a plain collision cannot do that.

The "glancing right angle" preset is the classic result: equal masses, one at rest, elastic, so
the two leave at 90° to each other. The vector diagram draws p₁ then p₂ tip to tail: before and
after, the chain ends at the same point, the total momentum.

### F1.6 How we know it is right

- **Exact tests:** every core function uses only +, −, × and ÷, so the tests run them on exact
  fractions. Momentum conservation, the restitution law and the energy-loss formula then hold
  *exactly*, with no tolerance at all.
- **Frame independence:** adding the same velocity w to every body (watching from a moving train)
  shifts every answer by w and leaves the energy lost unchanged. This catches sign errors that
  single examples miss.
- **A second engine:** each 1-D collision is also run through the Phase 4 event-driven engine
  (Part 24), a separate piece of code, and the two must agree.
- The per-run checks on the page are **model identities**: they test the arithmetic, not whether
  real trolleys behave like this.

### Exercises (no solutions)

- **EF1.1** A 0.5 kg ball at 6 m/s hits a 1.5 kg ball at rest and stops dead. Find the other
  ball's velocity, then the kinetic energy lost. Is this collision possible? Check e on the page.
- **EF1.2** Predict, then test: a light cart hits a heavy one at rest, elastically. Which way does
  the light cart go afterwards? What changes when the masses are equal?
- **EF1.3** Explain, using impulse, why a phone dropped on carpet is less likely to break than one
  dropped on tiles from the same height.
- **EF1.4** Show from v₂ − v₁ = e(u₁ − u₂) and momentum conservation that e = 0 gives v₁ = v₂ = V.
- **EF1.5 (HL)** Two cars of 1200 kg and 800 kg meet at a crossroads, one going east at 15 m/s and
  one north at 20 m/s, and lock together. Find the speed and direction just after. The page allows
  masses up to 1000 kg, so enter them as 1.2 and 0.8 kg (why does that not change the velocities?)
  and read the energy lost, scaled by 1000.
- **EF1.6** Why is "energy gained" impossible for a collision but normal for an explosion?

## Part F2 — IB Foundations: gravitational fields and circular orbits

*IB Physics D.1 (SL: Newton's law, g, Kepler's laws; HL: potential, energies, escape speed).
The page is `/foundations/physics/gravity`, in the separate IB Foundations area. It is a
precursor to Part 26 (two-body orbits), which drops the "planet stays still" simplification.*

### F2.1 Field strength falls with the square of the distance **[IB core]**

Intuition first. Gravity from a planet spreads out over bigger and bigger spheres as you move
away, and the area of a sphere grows as r². So the pull on each kilogram, the field strength
g = GM/r², falls as 1/r². Double the distance from the centre and g drops to a quarter.

Check it on the page: the Earth's surface is 6371 km from the centre, so g = GM/R² ≈ 9.82 N/kg
(G·M = 6.6743 × 10⁻¹¹ × 5.972 × 10²⁴ ≈ 3.99 × 10¹⁴ m³/s²). The space station at 6791 km feels
8.64 N/kg: still most of the surface value. Astronauts float because they are falling, not
because gravity has gone.

**Checkpoint:** on the log-log chart of g against r the line is straight. What is its gradient,
and why?

### F2.2 A circular orbit is a fall that never lands **[IB core]**

For a circle, gravity supplies exactly the centripetal force: GMm/r² = mv²/r, so v = √(GM/r).
The mass m of the satellite cancels. One lap is 2πr, so the period is T = 2πr/v = 2π√(r³/GM).
Square it: T² = (4π²/GM)·r³. That is Kepler's third law, and 4π²/(GM) is the same number for
every orbit round one body. The page plots T² against r³: a straight line through the origin.

Worked: r = 6.791 × 10⁶ m gives v = √(3.986 × 10¹⁴ / 6.791 × 10⁶) ≈ 7.66 km/s and T ≈ 5570 s,
about 93 minutes. The geostationary preset (r = 42 164 km) gives one sidereal day, 86 164 s.

**Checkpoint:** a higher orbit is slower. Use v = √(GM/r) to say by what factor v changes when r
is multiplied by 4.

### F2.3 Potential and energy **[IB HL]**

The potential V = −GM/r is the work done per kilogram to bring a mass from infinity, where V = 0,
to r. Gravity pulls inwards, so you do negative work on the way in: V is negative everywhere.
The field is minus the slope of V: g = −ΔV/Δr. The page checks this every run with the exact
difference quotient GM/(r² − h²).

On a circular orbit Ek = GMm/(2r) and Ep = −GMm/r, so the total E = −GMm/(2r): negative (the
satellite is bound) and equal to −Ek. To move out to a higher orbit E must rise (less negative),
although the satellite ends up slower: the energy goes into Ep, and some Ek is given back. The
escape speed √(2GM/r) is the speed that makes E = 0, √2 times the orbital speed. Atmospheric drag
takes energy away, so the orbit sinks and, oddly, the satellite speeds up (described, not
modelled).

### F2.4 The field between two bodies **[IB HL]**

On the line between the Earth and the Moon the two pulls point opposite ways. They cancel where
GM₁/x² = GM₂/(d − x)², which gives x₀ = d/(1 + √(M₂/M₁)). For the Earth and the Moon √(M₂/M₁) ≈
0.111, so x₀ ≈ 3.46 × 10⁸ m, nine-tenths of the way to the Moon. The potential is the sum of the
two (scalars add), and the null point sits at its highest point on the line.

### F2.5 What the IB picture leaves out **[Beyond IB]**

The formulas above hold the planet still. In fact both bodies circle their common centre of mass
(Part 26). The page also runs the 4.3 two-body engine, started at v = √(GM/r): it then follows a
slightly oval path with eccentricity m/(M + m) and a slightly shorter period. For a satellite
m/M ≈ 10⁻¹⁹ and the difference is invisible; for the Moon round the Earth (m/M ≈ 0.012) the page
notes it.

### F2.6 How we know it is right

- **A slower, more precise twin:** every formula is evaluated again in the tests with 50-digit
  decimals, over masses from 10¹⁵ to 10³² kg and radii from 1 km to 10¹³ m.
- **Hand-worked values:** Earth's surface g, the escape speed of 11.19 km/s, the geostationary
  sidereal day and the Earth-Moon null point.
- **A second engine:** the 4.3 two-body code, written separately, must give the eccentricity and
  period that vis-viva predicts.
- The per-run checks are **model identities**: they test the arithmetic, not real orbits.

### Exercises (no solutions)

- **EF2.1** Mars has M = 6.42 × 10²³ kg and R = 3390 km. Find g at its surface and the period of a
  satellite at r = 9400 km. Check on the page.
- **EF2.2** Explain why the mass of the satellite does not appear in v or T.
- **EF2.3 (HL)** Find the energy needed to move a 1000 kg satellite from r = 7000 km to
  geostationary orbit. Why is the answer positive although the satellite slows down?
- **EF2.4 (HL)** Show that the escape speed is √2 times the circular orbital speed at the same r.
- **EF2.5 (HL)** Where is the null point between two equal masses? Predict, then test with the
  "Field between two bodies" case.

## Part F3 — IB Foundations: simple harmonic motion

*IB Physics C.1 (SL: a = −ω²x, the period of a spring and of a pendulum; HL: the phase angle, the
velocity and energy equations). The page is `/foundations/physics/shm`, in the separate IB
Foundations area. It is a precursor to the oscillator parts of the main guide (damping, driving,
resonance), which go further.*

### F3.1 The defining equation a = −ω²x **[IB core]**

Intuition first. Pull a mass on a spring to one side: the spring pulls it back, harder the further
you pulled. It overshoots, and the spring pulls the other way. "Acceleration towards the middle,
in proportion to the distance" is all SHM is: a = −ω²x. The minus sign says "back towards
x = 0"; ω² says how strong the pull is per metre.

For a spring F = −kx, so a = −(k/m)x and ω = √(k/m). On the page the a against x chart is a
straight line through the origin with gradient −ω². With m = 0.5 kg and k = 20 N/m, ω² = 40 s⁻²,
so at x = 0.1 m the acceleration is −4 m/s².

**Checkpoint:** where in the motion is the acceleration zero, and where is it largest?

### F3.2 The period does not depend on the amplitude **[IB core]**

One full swing takes T = 2π/ω = 2π√(m/k). The amplitude x₀ is not in it. A bigger swing has
further to go, but the pull is stronger in proportion, so it goes faster and arrives at the same
time. Try x₀ = 0.01 m and 1 m on the page: the period does not change. Four times the spring
constant halves the period (the "stiffer spring" preset).

A pendulum is SHM only for small angles: the restoring force is mg sin θ, and sin θ ≈ θ (in
radians) when θ is small. Then ω = √(g/l) and T = 2π√(l/g), with no mass in it.

### F3.3 Phase, velocity and energy **[IB HL]**

The guide writes x = x₀ sin(ωt + φ). The phase angle φ sets where the motion starts: φ = 0 starts
at the middle moving outward, φ = π/2 starts at +x₀ at rest. Differentiating, v = ωx₀ cos(ωt + φ):
the velocity is a quarter cycle ahead of the displacement, so it is largest (ωx₀) at the middle
and zero at the ends. Eliminating the time gives v = ±ω√(x₀² − x²); the page plots v against x,
an ellipse.

Energy: Ep = ½mω²x² (for a spring that is ½kx²) and Ek = ½mv². Their sum is ½mω²x₀² at every
instant, because sin² + cos² = 1. On the energy chart the two curves trade twice per period and
the total stays flat. For the default spring that total is ½·20·0.1² = 0.1 J.

**Checkpoint:** at what displacement are Ek and Ep equal? (Hint: x = x₀/√2.)

### F3.4 How good is the small-angle pendulum? **[Beyond IB]**

The real pendulum's period grows with the amplitude. Its exact value needs an elliptic integral,
which the page computes with the arithmetic-geometric mean: T = 2π√(l/g)/AGM(1, cos(θ₀/2)). At
10° the SHM formula is 0.19% too short; at 60° it is 6.8% too short; at 90°, 15%. The page shows
both periods and a note once the gap passes 1%.

### F3.5 How we know it is right

- **A slower, more precise twin:** x, v and a are evaluated again in the tests with 50-digit
  decimals, sin and cos from their series.
- **A second engine:** the main lab's oscillator solver integrates m x'' + kx = 0 numerically and
  must follow x₀ sin(ωt + φ); the animation shows both.
- **A second method for the exact period:** SciPy's elliptic integral in the tests, and a direct
  integration of the real pendulum's equation every run.
- The per-run checks are **model identities**: they test the arithmetic, not real springs.

### Exercises (no solutions)

- **EF3.1** A 0.2 kg mass on a spring oscillates with T = 0.5 s. Find k. Check on the page.
- **EF3.2** Explain, without equations, why the period of a spring does not depend on the
  amplitude.
- **EF3.3** Find the length of a pendulum on the Moon (g = 1.62 N/kg) with T = 2 s.
- **EF3.4 (HL)** For x₀ = 0.1 m and ω = 5 rad/s, find the speed at x = 0.06 m. Where is Ek = Ep?
- **EF3.5 (HL)** Sketch x, v and a against t for φ = π/2. Which one leads, by how much?
- **EF3.6** Predict, then test: at what amplitude is the small-angle period 1% too short?

## Part F4 — IB Foundations: kinematics and motion graphs

*IB Physics A.1 (SL and HL alike: the equations of motion for uniform acceleration, motion graphs,
projectiles without fluid resistance; fluid resistance qualitatively). The page is
`/foundations/physics/kinematics`, in the separate IB Foundations area. It is a precursor to
Part 1 (the projectile with drag), which goes further.*

### F4.1 Three graphs, linked by gradient and area **[IB core]**

Intuition first. If you know where something is at every moment (the s-t graph), its velocity is
how steeply that graph climbs: the gradient. The velocity's own gradient is the acceleration. Go
the other way with areas: the area under the v-t graph is how far the position changed, and the
area under the a-t graph is how far the velocity changed.

The page stacks the three graphs on one time axis. With u = 4 m/s and a = −2 m/s² for 5 s the a-t
graph is flat at −2, the v-t graph is a straight line falling through zero at t = 2 s, and the s-t
graph is a parabola that peaks there at 4 m. The read-outs check two of the links: the area under
v-t is −5 m, the displacement, and the gradient of s-t at 2.5 s is −1 m/s, the velocity then.

**Checkpoint:** in the "steady velocity" preset, what shape is each graph, and why?

### F4.2 The suvat equations **[IB core]**

For constant acceleration: v = u + at (the v-t line), s = ut + ½at² (the area under it: a
rectangle ut plus a triangle ½at²), and, eliminating t, v² = u² + 2as. Worked: the default run
ends at v = 4 − 2·5 = −6 m/s and s = 4·5 − ½·2·25 = −5 m. Check the third: 36 = 16 + 2(−2)(−5). ✓

Displacement and distance differ when the motion turns back: the object went 4 m forward, then
9 m back, so it travelled 13 m but ended 5 m behind the start.

### F4.3 A projectile is two motions at once **[IB core]**

Without air resistance the only force is gravity, straight down. So across, nothing changes:
vₓ = u cos θ for the whole flight. Up and down, it is suvat with a = −g. The page's velocity chart
shows a flat vₓ line and a falling v_y line. Worked: 20 m/s at 45° has u_y = 14.14 m/s, so it rises
for 14.14/9.81 = 1.44 s, reaches 14.14²/(2·9.81) = 10.2 m, lands after 2.88 s and 14.14·2.88 =
40.8 m away. Launched horizontally from 45 m it lands after √(2·45/9.81) = 3.03 s, whatever its
speed: try 1 m/s and 50 m/s.

### F4.4 What air resistance changes **[Beyond IB; qualitative in the guide]**

Set the drag b above 0 and the page draws a second, dashed path from the main Physics Lab's
linear-drag model. It is shorter and lower, and it comes down more steeply than it went up: the
path is no longer symmetric. The guide asks only for this qualitative picture.

### F4.5 How we know it is right

- **Exact arithmetic:** the suvat formulas are checked in exact fractions, where v² = u² + 2as
  holds with no tolerance at all.
- **A second code path:** every projectile is also computed by the main lab's exact solution with
  b = 0 and must agree to rounding.
- **Known facts:** 45° beats 44° and 46° on level ground, and 30° and 60° tie.
- The per-run checks are **model identities**: they test the arithmetic, not real motion.

### Exercises (no solutions)

- **EF4.1** A car at 12 m/s brakes at 3 m/s². How far does it go before stopping? Check with the
  page (what duration should you choose?).
- **EF4.2** Sketch s-t, v-t and a-t for a ball thrown straight up and caught at the same height.
- **EF4.3** Explain why the displacement and the distance in the default run differ.
- **EF4.4** A ball is kicked at 15 m/s at 30°. Find its time of flight and range on level ground.
- **EF4.5** Predict, then test: which angle gives the longest range from a 20 m cliff, 45° or
  less? Why?
- **EF4.6** Describe, without numbers, how air resistance changes a projectile's path.

## Part F5 — IB Foundations: radioactive decay as a random process

*IB Physics E.3 (SL: random decay, half-life read from graphs; AHL: decay constant λ,
N = N₀e^(−λt), A = λN, T½ = ln 2/λ). The page is `/foundations/physics/decay`, in the separate IB
Foundations area. The plan is `docs/plans/TRACK_A_P10_PLAN.md`; the evidence is in
`SCIENTIFIC_VALIDATION.md`.*

### F5.1 Each nucleus is a coin **[IB core]**

Intuition first. A nucleus has no memory and no clock: in any short time it has the same chance to
decay, however long it has already waited. Nobody can say which nucleus goes next, only how likely
it is. So the simulation flips a weighted coin for every surviving nucleus in every step of Δt:
with s steps per half-life, each survives a step with probability p = 2^(−1/s), and after s steps
the chance of surviving is exactly ½. That is what a half-life means.

Counting the survivors of many coin flips is a binomial draw, so the code draws the number left
directly, one step at a time, with its own random stream for each run:

<!-- src: backend/src/simforge/foundations/physics/decay/core.py:33-39 -->
```python
    for r, child in enumerate(np.random.SeedSequence(seed).spawn(runs)):
        rng = np.random.Generator(np.random.PCG64(child))
        n = n0
        row = out[r]
        for k in range(n_steps):
            n = int(rng.binomial(n, p)) if n > 0 else 0
            row[k + 1] = n
```

**Checkpoint:** why does the chance of surviving two half-lives come out as ¼, whatever s is?

### F5.2 Random runs, one smooth curve **[IB core]**

Run the defaults (1000 nuclei, 20 runs). Each grey run is a little ragged, yet they crowd around the
blue curve N₀·2^(−t/T½). With "few nuclei" (50) the runs wander far from it; with "many nuclei"
(100,000) each run is almost the curve. The **relative** spread is √((1 − q)/(N₀q)) for the
fraction q still expected: large samples look smooth, and every sample looks noisy once only a few
nuclei are left.

The shaded band holds at least 95 % of runs **at each time separately**. A whole run often leaves
it somewhere, because it gets many chances to.

A useful fact the tests rely on: stepping does not add error. Surviving one step then another is the
same as surviving both, so the number left at any grid time has exactly the same chances as for
real, continuously decaying nuclei. The step size only changes how finely the curve is drawn
(compare the "one step per half-life" preset).

### F5.3 Reading the half-life off a noisy graph **[IB core, AHL]**

The table reads the half-life three ways. The SL way finds when run 1 first falls to N₀/2. One run
is noisy, so this is only an estimate, usually close but rarely exact. Averaging all the runs first
is steadier. The AHL way plots ln N against t: N = N₀e^(−λt) becomes the straight line
ln N = ln N₀ − λt, so the gradient is −λ and T½ = ln 2/λ. The page fits that line only where at
least 100 nuclei are expected in total, because the log of a tiny random count is unreliable.
By hand you would also average several halvings (N₀ → N₀/2 → N₀/4 …); the page uses only the
first one.

### F5.4 Activity **[AHL]**

Activity is decays per unit time. A counter would record a count rate, which is smaller (it
misses some decays and adds background), so the page never calls this a count rate. The page
counts the decays in each step and divides by Δt: the **mean activity over the step**. For large
s this approaches A = λN; with one step per half-life it is only 0.72 of λN at the start of the
step, because N falls during the step.

### F5.5 How we know the numbers are right

The tests compare the runs with the exact binomial law, computed in whole-number arithmetic, over
hundreds of fixed seeds, and check the half-life fit against a bound worked out from the same law.
Each run also checks itself: the decays add up (bookkeeping), the total left over all runs lies in
its exact range at one half-life and at the end, and the spread between runs matches the binomial
variance. Those last three are **statistical tests**: a correct program fails one about once in a
million runs, and the page labels them so. None of this shows that real nuclei obey the model;
that is its assumption.

### F5.6 Exercises (no solutions)

1. **Predict**, then check: with 50 nuclei and 20 runs, roughly how far from 25 do most runs land
   after one half-life? Use the binomial standard deviation.
2. **Explain** why the half-life read off a single run differs from the input, and why it differs
   less with 100,000 nuclei.
3. **Determine** λ from the gradient of ln N against t using the page's CSV export, and compare it
   with ln 2/T½.
4. **Explain** why the activity of one run looks noisier at late times than at early ones, though
   it is smaller.
5. **Discuss** what this model cannot show about radioactive decay, and what experiment would.

## Part F6 — IB Foundations: uncertainties and graphs with error bars

*IB Physics Tool 3 (SL and HL alike: processing uncertainties; graphing with error bars,
maximum and minimum gradient lines, the uncertainty of a gradient and an intercept). Two pages,
`/foundations/physics/uncertainty` and `/foundations/physics/graphing`, in the separate IB
Foundations area. A precursor to the Quant Lab's regression (Phase 5), which goes further.*

### F6.1 A measurement is a range **[IB core]**

Intuition first. Writing a length as (12.0 ± 0.1) cm says the true length is somewhere between
11.9 and 12.1 cm. Δa = 0.1 cm is the **absolute** uncertainty; Δa/a = 0.0083 is the
**fractional (relative)** uncertainty, 0.83 % as a percentage. Combine two measurements and the
answer is a range too. The question is how wide.

### F6.2 The IB rules **[IB core]**

- **Adding or subtracting:** absolute uncertainties add. (10.5 ± 0.1) − (10.0 ± 0.1) = 0.5 ± 0.2.
  The uncertainties still **add** when the values are subtracted: the "nearly equal difference"
  preset turns two 1 % measurements into a 40 % result.
- **Multiplying or dividing:** fractional uncertainties add. (10 ± 0.1) × (5 ± 0.2): 1 % + 4 % =
  5 %, so 50 ± 2.5.
- **A power:** multiply the fractional uncertainty by |n|. T = (1.52 ± 0.05) s has 3.3 %, so T²
  has 6.6 %.

The code is the rule, almost word for word:

<!-- src: backend/src/simforge/foundations/physics/uncertainty/core.py:59-70 -->
```python
    if op in ("add", "subtract"):
        absolute = da + db
        fractional = absolute / abs(value) if value != 0 else None
    elif op == "power":
        assert fa is not None  # a > 0 (schema)
        fractional = abs(n) * fa
        absolute = fractional * abs(value)
    else:
        assert fa is not None  # a > 0 (schema)
        assert fb is not None  # b > 0 (schema)
        fractional = fa + fb
        absolute = fractional * abs(value)
```

**Checkpoint:** why does a difference of two nearly equal numbers have a large percentage
uncertainty, even when each measurement is precise?

### F6.3 What the rule leaves out **[Beyond IB]**

Try the corners of the ranges. The largest product is 10.1 × 5.2 = 52.52, which is 2.52 above 50,
not 2.5. Multiply it out: (a + Δa)(b + Δb) = ab + aΔb + bΔa + ΔaΔb. The IB rule keeps the two
middle terms and drops ΔaΔb, which is tiny when the uncertainties are small. So the rule is a
**first-order estimate** of the worst case: exact for sums and differences, slightly under it for
products, quotients and powers. The page shows the true worst case beside the rule and the gap.

### F6.4 Worst case or typical? **[Beyond IB]**

The IB range answers "how far could the result be off?". A different question is "how far is it
off typically?". The page draws 100,000 random pairs (a, b) from the ranges and plots where the
results land. For the product above the results pile up in the middle, and their standard
deviation is about 1.19, under half the IB range of 2.5. Two independent errors rarely both sit at
their worst. The "quadrature" formula σ_f ≈ √((∂f/∂a σ_a)² + (∂f/∂b σ_b)²) predicts that spread to
first order. Both need an assumption the IB never makes: the **shape** of the errors (uniform in
the range, or normal with σ = Δ). That is why they are labelled beyond the syllabus.

### F6.5 Error bars and the maximum and minimum gradient lines **[IB core]**

On a graph each point gets a bar y ± Δy. A straight line "fits" when it passes through every bar.
Many lines do; the **maximum-gradient** and **minimum-gradient** lines set the range, and a
common convention takes half the difference: Δm = (m_max − m_min)/2. Each intercept is read off
the same two lines. With the default data (x = 1 to 5, Δy = 0.3) the maximum-gradient line joins
the bottom of the first bar and the top of the fourth (m = 2.1), the minimum-gradient line the top
of the second and the bottom of the fifth (m = 1.867), so Δm = 0.12; with the best-fit
(least-squares) gradient the page writes m = 1.99 ± 0.12.

By eye you slide a ruler until it just touches the bars. The page finds those lines exactly: the
extreme lines always pass through the end of one bar and the end of another, so it tries every
such pair and keeps the largest and smallest gradients that pass through all the bars. A drawn line can
give a somewhat different range, and the guide does not fix one method: some teachers use the
largest gap from the best-fit gradient instead, which the page also shows.

If **no** line passes through every bar, the page says so: a point may be wrong, the
uncertainties too small, or the relationship not a straight line. It then draws the usual by-eye
fallback through opposite ends of the first and last bars, labelled as such.

**Linearising.** IB graphs are often made straight first: T = 2π√(L/g) gives T² = (4π²/g)L, a
line through the origin. The "pendulum, linearised" preset plots T² against L, with each bar
Δ(T²) = 2(ΔT/T)·T² from the power rule in F6.2, so the two pages meet.

### F6.6 How we know it is right

- **Proofs:** the rule is exact for sums; for a product the worst case is the rule plus ΔaΔb;
  for a quotient it is the rule × b/(b − Δb). The tests check these against a 201 × 201 grid of
  the box.
- **Independent references:** the extreme lines are checked against a linear-programming
  solver (SciPy's `linprog`) on random data sets, and least squares against `numpy.polyfit`.
- **Statistical tests:** the sample mean and variance are compared with the exact ones (computed
  by quadrature); they can fail by chance about once in a million runs, labelled as such.

### Exercises (no solutions)

- **EF6.1** A cube has side (4.0 ± 0.1) cm. Find its volume with its absolute and percentage
  uncertainty. Check with the page (which operation?).
- **EF6.2** Explain why (10.5 ± 0.1) − (10.0 ± 0.1) has an uncertainty of 0.2, not 0.
- **EF6.3** For (10 ± 0.1) × (5 ± 0.2), show that the true worst case is 2.52 and say which term
  the IB rule drops.
- **EF6.4** Predict, then test: does the typical spread grow or shrink compared with the IB range
  when you combine more measurements? Why?
- **EF6.5** Use the pendulum preset's gradient to find g with its uncertainty.
- **EF6.6** Make up five points where no straight line fits. What does that tell you about the
  experiment?

## Part F7 — IB Foundations: forces on a slope

`/foundations/physics/slope`, model `physics.foundations.slope` v1.0.0.

### F7.1 Splitting the weight **[IB A.2]**
A 5 kg block weighs `mg = 49.05 N`. On a 30° slope, part of that points along the slope and part
into it: `mg sin 30° = 24.5 N` down the slope and `mg cos 30° = 42.5 N` into it. The slope pushes back
with a **normal force** equal to the second part, so the block does not sink in or lift off.

### F7.2 Two kinds of friction **[IB A.2]**
**Static friction** is a response: it matches whatever tries to move the block, up to a limit of
`μs·N = 0.4 × 42.5 = 17 N`. Here the pull is 24.5 N, so the block slides. Then **dynamic friction** takes
over, with one fixed size: `μd·N = 12.7 N`. What is left accelerates it:
`(24.5 − 12.7)/5 = 2.36 m/s²`.

<!-- src: backend/src/simforge/foundations/physics/slope/core.py:61-65 -->
```python
    if abs(drive) <= limit + 1e-12 * (weight + size):
        return Forces(weight, down, into, along, normal, limit, -drive, 0.0, "rests")
    friction = -math.copysign(b.dynamic_friction * normal, drive)
    state: Literal["slides_down", "slides_up"] = "slides_up" if drive > 0 else "slides_down"
    return Forces(weight, down, into, along, normal, limit, friction, drive + friction, state)
```

`drive` is the push minus the pull of gravity along the slope. At rest, friction is exactly `-drive`.
A common mistake is to write `F = μN` for a block at rest: that is only its largest value.

### F7.3 The angle that does not depend on the mass **[IB A.2]**
It starts to slip when `mg sin θ = μs mg cos θ`, so `tan θ = μs`: 21.8° for 0.4. The mass cancels.

**Checkpoint:** push up the slope with 30 N. The block stays, and friction now points *down* the
slope. Why?

### F7.4 Exercises (no solutions)
- **EF7.1** Show that the push that starts it moving up is `mg(sin θ + μs cos θ)`.
- **EF7.2** Tilt the push 30° above the slope. Why is a smaller push enough at some angles?
- **EF7.3** At what slope angle does a block with μs = 1 slip?

## Part F8 — IB Foundations: work, energy and power

`/foundations/physics/energy`, model `physics.foundations.energy` v1.0.0.

### F8.1 One budget, three accounts **[IB A.3]**
A 2 kg ball at 5 m has `mgh = 98.1 J` stored as height. On the way down it turns into movement,
`½mv²`, and the resistive force turns some into heat and sound: `W = Fs`, force times the distance
*along the track*. At every point the three add up to 98.1 J.

### F8.2 Why the shape stops mattering **[IB A.3]**
With no resistance, `½mv² = mgh`, so `v = √(2gh) = 9.90 m/s` on every track, and for every mass. With
resistance the shape matters, because a longer track loses more. The default dip and hill is 15.4 m
long, so `3 × 15.4 = 46.3 J` is lost and the ball arrives at 7.20 m/s.

The length of a curved track has no simple formula. The code cuts it into 400 pieces and adds them up
with Gauss-Legendre points, so that number is a **numerical approximation**, very close to the truth.
**[Beyond IB]**

### F8.3 Power and efficiency **[IB A.3]**
A motor takes 50 W for 4 s: 200 J in. Lifting 2 kg by 5 m needs 98.1 J. Efficiency is useful over
total: 49%. Lift it in the same time with less power and the efficiency rises, but never above 100%:
the page refuses a motor that would create energy.

**Checkpoint:** the ball stops on the hill with 50.8 J stored. Where are the other 47.3 J?

### F8.4 Exercises (no solutions)
- **EF8.1** Predict the resistive force that just stops the ball at the top of the hill, then test it.
- **EF8.2** Show that `P = Fv` gives the same useful power as `mgh/t`.
- **EF8.3** Double the mass with the same resistance. Why does the ball arrive faster?

## Part F9 — IB Foundations: standing waves

`/foundations/physics/standing-waves`, model `physics.foundations.standing_waves` v1.0.0.

### F9.1 Only some waves fit **[IB C.4]**
A string is held at both ends, so both ends must stay still: they are **nodes**. A wave has a node
every half wavelength, so the length must be a whole number of halves: `L = nλ/2`. For a 0.65 m
guitar string with waves at 286 m/s: `λ₁ = 1.30 m` and `f₁ = v/λ = 220 Hz`. The others are 440, 660, …

### F9.2 Pipes **[IB C.4]**
At an open end the air moves most (an **antinode**); at a closed end it cannot move (a node). Open at
both ends, the notes are the same whole multiples. Closed at one end, the length is an odd number of
quarter wavelengths, so only odd harmonics exist and the lowest note is an octave lower.

In the picture the dots are slices of air. They move *along* the pipe: sound is a longitudinal wave.

### F9.3 Where it comes from **[IB C.4]**
Two equal waves travelling in opposite directions add up to `2 sin(kx) cos(ωt)`: a shape that stays in
place while its size changes. Each run checks this sum at a grid of places and times.

**Checkpoint:** a pipe closed at one end plays 100 Hz. Which is its next note?

### F9.4 Exercises (no solutions)
- **EF9.1** Where should a guitarist press to raise the note by an octave?
- **EF9.2** How many nodes does harmonic n of a string have? And of an open pipe?
- **EF9.3** Real open pipes play slightly lower than this model. What does that say about where the
  antinode really is?

## Part F10 — IB Foundations: the Doppler effect

`/foundations/physics/doppler`, model `physics.foundations.doppler` v1.0.0.

### F10.1 Squeezed waves **[IB C.5]**
A source sends a crest every `T` seconds. If it moves towards you, each crest starts a little closer
than the last, so the gaps in the air shrink: `λ' = (v − us)/f`. For 500 Hz at 30 m/s in air at
340 m/s you hear `500 × 340/310 = 548 Hz`. After it passes, `500 × 340/370 = 459 Hz`.

### F10.2 A moving listener is not the same **[IB C.5, HL]**
If you move, the waves in the air keep their length; you just meet them more often:
`f' = f(v + uo)/v = 544 Hz`. Close to 548, but not equal. For sound it matters who moves, because the
air is a reference.

<!-- src: backend/src/simforge/foundations/physics/doppler/model.py:71-75 -->
```python
    if case == "source":
        return 1 / (1 - beta)
    if case == "observer":
        return 1 + beta
    return math.sqrt((1 + beta) / (1 - beta))
```

`beta` is the speed as a fraction of the wave's speed, positive when the two get closer.

### F10.3 Light **[IB C.5]**
The IB formula is `Δλ/λ ≈ v/c`. It is an approximation for speeds far below light's. The exact
formula, in the last line of code, comes from special relativity **[Beyond IB]**. At 3000 km/s (1% of
c) they differ by 0.03 nm; at 60,000 km/s the difference is plain on the graph. A galaxy moving away
is **redshifted**: its lines move to longer wavelengths.

**Checkpoint:** a source moves towards you at a steady speed. Does the note rise as it gets nearer?

### F10.4 Exercises (no solutions)
- **EF10.1** What happens to `f'` as the source's speed nears the speed of sound?
- **EF10.2** Find the speed at which the IB formula for light is 1 nm wrong at 656.3 nm.
- **EF10.3** Count the waves sent and met in the picture. How does the ratio give you `f'/f`?

## Part F11 — IB Foundations: heating and changes of phase

`/foundations/physics/heating`, model `physics.foundations.heating` v1.0.0.

### F11.1 Two things energy can do **[IB B.1]**
Heat 0.5 kg of ice from −20 °C at 1000 W. First its particles move faster and the temperature rises:
`Q = mcΔT = 0.5 × 2100 × 20 = 21 kJ`, so 21 s. Then it stops at 0 °C for 167 s, while
`Q = mL = 0.5 × 334,000 = 167 kJ` pulls the particles apart. Temperature measures the average *kinetic*
energy; melting changes the *potential* energy.

### F11.2 Reading the graph **[IB B.1]**
| Stage | Energy | Time at 1000 W |
|---|---|---|
| Warm the ice | 21 kJ | 21 s |
| Melt it | 167 kJ | 167 s |
| Warm the water | 210 kJ | 210 s |
| Boil it | 1130 kJ | 1130 s |

On a slope, the gradient is `P/(mc)`: a steep line means a small heat capacity. A flat part's length is
`mL/P`. Boiling is the longest by far, because every bond has to break, not just loosen.

**Checkpoint:** you double the mass. What happens to the slopes and to the flat parts?

### F11.3 Exercises (no solutions)
- **EF11.1** A second substance has a slope half as steep. What do you know about its heat capacity?
- **EF11.2** A real experiment always gives a longer time than this model. Why?
- **EF11.3** Find the power that boils away exactly half the water in 600 s.

## Part F12 — IB Foundations: the gas laws

`/foundations/physics/gas-laws`, model `physics.foundations.gas_laws` v1.0.0.

### F12.1 Pressure is hits **[IB B.3]**
A gas pushes on its box because particles keep hitting the walls. Halve the volume at one temperature
and they reach a wall twice as often: the pressure doubles. `pV` stays the same (Boyle's law).

### F12.2 Always kelvin **[IB B.3]**
At one volume, `p/T` stays the same, and at one pressure `V/T` does. Both need **kelvin**, which counts
from the point where the particles would have no more energy to give. From 27 °C to 54 °C is 300 K to
327 K: 9% more, not double.

### F12.3 One law for all of them **[IB B.3]**
`pV = nRT`, or `pV = NkT` counting particles. The average kinetic energy of a particle is `(3/2)kT`,
so it depends on the temperature alone. In the picture both boxes hold the same number of particles,
and their speeds follow `√T`.

**Checkpoint:** you squeeze a gas to half its volume and it keeps its pressure. What happened to its
temperature?

### F12.4 Exercises (no solutions)
- **EF12.1** Show that 100 kPa × 2 litres at 300 K is 0.0802 mol.
- **EF12.2** Why do the curves for two temperatures never cross?
- **EF12.3** Compare this page with the gas of hard discs in Part 28. What is assumed here that comes
  out of the collisions there?

## Part F13 — IB Foundations: resistors in circuits

`/foundations/physics/circuits`, model `physics.foundations.circuits` v1.0.0.

### F13.1 Two rules **[IB B.5]**
Charge is not used up, so the current into a junction equals the current out. Energy is not lost, so
the voltages round any loop add up to the emf. Every circuit on the page follows from these two
(**Kirchhoff's laws**).

### F13.2 Working one out **[IB B.5]**
R₁ = 3 Ω, then R₂ = 6 Ω beside R₃ = 12 Ω, on a 12 V cell with 1 Ω of its own. In parallel,
`1/R = 1/6 + 1/12`, so R = 4 Ω. The whole circuit is `1 + 3 + 4 = 8 Ω`, so `I = 12/8 = 1.5 A`. R₁ takes
4.5 V. The parallel pair has 6 V, so 1 A goes through R₂ and 0.5 A through R₃.

### F13.3 The cell keeps some **[IB B.5]**
The cell's own resistance takes `Ir = 1.5 V`, so only 10.5 V reach its terminals: `V = ε − Ir`. On the
"Cell" graph that is the falling line. The circuit settles where it meets the resistors' line.

**Checkpoint:** R₃ breaks, so no current can pass it. Does the current through R₂ rise or fall?

### F13.4 Exercises (no solutions)
- **EF13.1** Which resistor gets hottest in each connection? Use `P = I²R` or `P = V²/R`.
- **EF13.2** Show that three equal resistors in parallel have a third of the resistance of one.
- **EF13.3** Which outside resistance gets the most power out of this cell? Try values near 1 Ω.

### How we know the numbers in Parts F7-F13 are right
The defaults are worked by hand in `backend/tests/foundations/physics/test_kit_physics.py`. Hundreds of
random settings must pass their own checks, and many are compared with other methods: SciPy's integrator and root finder for the track, a
linear solver for the circuits, small steps of energy for the heating curve, and single crests timed
one by one for the Doppler effect. Each run repeats one to three such checks and shows them. This
proves the arithmetic of the *models*; how well a real slope or string follows them is a question for
an experiment.

## Part F14 — IB Foundations: three new pictures on the first pages

### F14.1 A trolley and its graphs
On the kinematics page the trolley's place is read from the same numbers as the s-t graph, and a line moves
along the three graphs with it. The marks are where it was at equal times: wide gaps mean fast. In the starting
run (u = 4 m/s, a = −2 m/s²) it stops for an instant at 2 s. The velocity is 0 there. The acceleration is not.

### F14.2 A collision in a plane
Before they touch, both bodies move at constant velocity, and again afterwards, so the picture needs no new
physics. It does need to know how they touch. Smooth round bodies can only push along the line joining their
centres, so that line is the direction of the impulse:

<!-- src: frontend/src/components/foundations/CollisionPlaneScene.tsx:32-34 -->
```ts
  let n: Vec = size > 0 ? [push[0] / size, push[1] / size] : [1, 0];
  const slack = 1e-9 * fastest;
  const possible = size > 0 && dot(closing, n) > slack && dot(minus(v1, v2), n) <= slack;
```

`possible` asks two things: were the bodies closing in along that line before, and are they separating after?
You choose the first body's final velocity freely, so you can ask for something no such collision could do.
Momentum is still conserved then, but the page says that the bodies would have to pass through each other.
The dot is the centre of mass. It moves in a straight line at a steady speed through the whole collision.

### F14.3 The map of a gravitational field
A **field line** follows the direction of g. An **equipotential** (HL) joins places with the same potential V.
Moving along one takes no work, so gravity has no part along it: the two kinds of line always cross at right
angles. The rings round one planet are equal steps of V apart, and they spread out because g = −ΔV/Δr gets
smaller. Between two bodies there is one place where the pulls cancel, and the field lines bend away from it.

The page finds both kinds of line by small steps and a grid, so their shape is **approximate**. The numbers
under the picture are not: they come from the formulas.

> **Checkpoint F14.** At the place where the pulls cancel, is the potential zero? Say why before you check.

### Exercises (no solutions)
1. Choose u and a so that the trolley ends where it started. Which area on the v-t graph tells you so?
2. For two equal masses, one at rest, find final velocities at 90° that keep the kinetic energy.
3. Give the two bodies equal masses. Where do the pulls cancel, and what do the lines look like there?

---

## Part F15 — IB Foundations: travelling waves

`/foundations/physics/waves`, model `physics.foundations.waves` v1.0.0.

### F15.1 The wave moves, the medium does not **[IB C.2]**
Shake the end of a rope up and down. The shape runs along the rope, but each piece of rope only goes up
and down. In the picture the arrow travels with the wave and the orange point stays at its place. In a
**transverse** wave the medium swings across the direction of travel, in a **longitudinal** one (sound)
along it.

### F15.2 v = fλ **[IB C.2]**
In one period `T` the source makes one whole wave, and that wave moves forward one wavelength. So the
speed is `λ/T`, and since `f = 1/T`, `v = fλ`. With 1 m/s and 2 Hz: `λ = 0.5 m`.

The medium sets `v`. The source sets `f`. The wavelength is what is left over: double `f` and `λ` halves.

### F15.3 Phase difference **[IB C.2]**
A point one wavelength away copies the source exactly: **in phase**, 0°. Half a wavelength away it does
the opposite: 180°. In between, `360° × distance/λ`. At 0.75 m, that is 1.5 wavelengths, so opposite.

**Checkpoint:** the graph along the wave and the graph at one point look the same. What is the distance
between two tops on each of them?

### F15.4 Exercises (no solutions)
- **EF15.1** Sound at 340 m/s has a frequency of 170 Hz. How far apart are two places in opposite phase?
- **EF15.2** The top speed of the medium is `2πfA`. Can it be more than the speed of the wave?

## Part F16 — IB Foundations: two-source interference

`/foundations/physics/interference`, model `physics.foundations.interference` v1.0.0.

### F16.1 Two waves, one place **[IB C.3]**
Two speakers play the same note. Where their waves arrive in step, the air moves twice as much: loud.
Where one is half a wave behind, one pushes while the other pulls: quiet. What decides is only the
**path difference**, how much further one wave had to travel:
- `nλ`: in step, **constructive**;
- `(n + ½)λ`: opposite, **destructive**.

### F16.2 The fringe spacing **[IB C.3]**
For light the slits are a fraction of a millimetre apart and the screen metres away. The two paths are
then almost parallel, and going `s = λD/d` along the screen adds one wavelength to the path difference.
For red light (633 nm), slits 0.25 mm apart and a screen at 2 m: `s = 5.06 mm`.

That is an approximation for small angles. The page uses the true distances and shows both. For light
they agree. For speakers 1.5 m apart, heard from 4 m, they don't, and the formula is only a guide.

<!-- src: backend/src/simforge/foundations/physics/interference/core.py:30-33 -->
```python
def path_difference(s: Setting, x: float) -> float:
    """r₂ − r₁, from r₂² − r₁² = 2xd: subtracting the paths would lose most digits for light."""
    near, far = paths(s, x)
    return 2 * x * s.gap / (near + far)
```

Why not simply subtract? Each path is about 2 m and the difference is 0.0000006 m. A computer keeps about
16 digits, and the first seven or so would cancel. `r₂² − r₁² = (r₂ − r₁)(r₂ + r₁)` gives the same number
without the loss.

### F16.3 Wide slits **[IB C.3, HL]**
A real slit has a width `b`, and light from its two edges interferes too. That one-slit pattern sits over
the fringes and dims them away from the middle. Where it is zero, at `b sin θ = λ`, a bright fringe can be
missing altogether.

**Checkpoint:** why do two separate lamps make no fringes?

### F16.4 Exercises (no solutions)
- **EF16.1** Show that a dark fringe is halfway between two bright ones.
- **EF16.2** Slits 0.30 mm apart are each 0.10 mm wide. Which bright fringe is missing? Check it on the page.
- **EF16.3** How close must two speakers be for there to be no quiet place at all?

## Part F17 — IB Foundations: springs

`/foundations/physics/springs`, model `physics.foundations.springs` v1.0.0.

### F17.1 A force that grows **[IB A.2]**
Pull a spring twice as far and it pulls back twice as hard: `F = kx`. The spring constant `k` says how many
newtons each metre costs. A load hangs still where `kx = mg`. With 0.5 kg on 50 N/m that is 9.81 cm.

### F17.2 Energy as an area **[IB A.3]**
The force starts at 0 and ends at `kx`, so on average it is half of that. Work is force times distance,
which gives `½kx × x = ½kx²`: the triangle under the force line. The page also adds up 1000 thin strips
under the line, and the sum agrees.

Lowering the load gave up `mgx`, and since `mg = kx` that is `kx²`, exactly twice what the spring stores.
Your hand held the load back on the way down and took the other half. Let go instead, and that half
becomes motion: the load bounces.

### F17.3 Giving it all back **[IB A.3]**
A squeezed spring pushes a trolley until it is straight again. `½kx² = ½mv²`, so `v = x√(k/m)`. The push is a
quarter of an oscillation, which takes `(π/2)√(m/k)` however far you squeeze (Part F3).

**Checkpoint:** why does squeezing twice as far make the trolley twice as fast, not four times?

### F17.4 Exercises (no solutions)
- **EF17.1** Two equal springs hang one below the other. What is the spring constant of the pair?
- **EF17.2** How far does the load of F17.1 fall if you let go of it instead of lowering it?

## Part F18 — IB Foundations: falling through a fluid

`/foundations/physics/fluid`, model `physics.foundations.fluid` v1.0.0.

### F18.1 Three forces **[IB A.2]**
The weight pulls down. The fluid pushes up with the weight of the fluid that had to make room,
`Fb = ρVg` with the density of the **fluid**. And the fluid holds the ball back the more the faster it
moves: for a small, slow, smooth ball `Fd = 6πηrv` (**Stokes' law**), with `η` the **viscosity**.

### F18.2 Terminal speed **[IB A.2]**
At first there is no drag, so the ball speeds up. More speed means more drag, until nothing is left over.
Setting drag equal to weight minus buoyancy gives `v = 2r²g(ρball − ρfluid)/(9η)`:

<!-- src: backend/src/simforge/foundations/physics/fluid/model.py:74-76 -->
```python
    net = (r.ball_density - r.fluid_density) * volume * r.gravity
    per_speed = 6 * math.pi * r.viscosity * radius  # drag for each m/s
    speed = abs(net) / per_speed
```

A 1 mm steel ball in glycerol ends at 1.02 cm/s, and is 99% of the way there after 5.7 thousandths of a
second. If the ball is less dense than the fluid, the same formula gives how fast it rises.

### F18.3 When Stokes' law stops working
The law needs smooth flow. The **Reynolds number** `2rρv/η` measures that, and must stay well below 1. In
water the same ball would go 14.8 m/s by the formula, with a Reynolds number near 30,000. That is nonsense
for a real ball, so the page says that the law does not fit there. Just below 1 the formula is still about 10% too fast; it is best below about 0.1.

The ball also has to set fluid moving as it speeds up, which the page leaves out. For steel that changes
little, but a light ball takes clearly longer to reach its final speed than the page says. The final speed is
the same.

**Checkpoint:** why is there a terminal speed at all?

### F18.4 Exercises (no solutions)
- **EF18.1** Two steel balls fall in glycerol, one with twice the radius. Compare their terminal speeds.
- **EF18.2** You time a ball between two marks. How would you find `η`, and what would you plot?

## Part F19 — IB Foundations: resistance of wires and sensors

`/foundations/physics/resistance`, model `physics.foundations.resistance` v1.0.0.

### F19.1 A wire **[IB B.5]**
Think of a wire as many short pieces in a row, and as many thin strands side by side. More pieces in a row:
more resistance. More strands: more ways through, so less. That gives `R = ρL/A`, where the
**resistivity** `ρ` belongs to the material and not to the wire. The page's checks do exactly this, with a
hundred pieces and a hundred strands. Twice as thick means four times the area, so a quarter of `R`.

### F19.2 Sensors **[IB B.5]**
A **thermistor** loses resistance as it warms up, and a **light-dependent resistor** (LDR) as it gets
brighter. The page uses the curves that makers fit to measurements, `R = R₂₅e^(B(1/T − 1/298.15))` with `T` in
kelvin and `R = R₁₀(10/lux)^γ`. You don't need these formulas for the IB, only which way they go.

### F19.3 The potential divider **[IB B.5]**
In series the same current flows through both, so each gets its share of the voltage:
`V₁ = V × R₁/(R₁ + R₂)`. That turns a change of resistance into a change of voltage, which a circuit can use.
Whether the reading goes up or down with temperature depends on which of the two you measure.

**Checkpoint:** in the dark a lamp should get a high voltage. Do you measure across the LDR or the resistor?

### F19.4 Exercises (no solutions)
- **EF19.1** A wire is stretched to twice its length, keeping its volume. What happens to `R`?
- **EF19.2** Which fixed resistor makes the reading change most around 40 °C? Try a few on the page.

## Part F20 — IB Foundations: background count and decay chains

`/foundations/physics/background`, model `physics.foundations.background` v1.0.0. Part F5 shows that single
decays are random; this page draws the averages.

### F20.1 The count that never reaches zero **[IB E.3]**
A detector also counts radiation from rocks, air and space. The source halves, the background does not. With
400 a minute from the source and 40 from around it, the count starts at 440 and has halved to 220 only when
the source gives 180. That takes 5.76 minutes, although the half-life is 5. So subtract the background
first, always.

### F20.2 A daughter that decays too **[IB E.3]**
A bath with the tap running and the plug out: the parent fills it, and it empties faster the fuller it is.
The number of daughters rises, then falls. At the top, as many are made as decay: the two **activities**
are equal, although the two numbers of nuclei are not.

The exact number is `N₂ = N₀λ₁(e^(−λ₁t) − e^(−λ₂t))/(λ₂ − λ₁)`. With equal half-lives that is 0 divided by 0, so the
code writes the same thing in a form that has no trouble there:

<!-- src: backend/src/simforge/foundations/physics/background/model.py:62-66 -->
```python
def _made(first: float, second: float, t: float) -> float:
    """(e^(−at) − e^(−bt))/(b − a), written so that equal half-lives need no special case."""
    slow, fast = min(first, second), max(first, second)
    z = (fast - slow) * t
    return t * math.exp(-slow * t) * (-math.expm1(-z) / z if z > 0 else 1.0)
```

**Checkpoint:** after a very long time, what is left?

### F20.3 Exercises (no solutions)
- **EF20.1** A count falls from 340 to 190 a minute in 8 minutes. The background is 40. What is the half-life?
- **EF20.2** If the daughter's half-life is much shorter than the parent's, compare the two activities later on.

## Part F21 — IB Foundations: the electric field of two charges

`/foundations/physics/charges`, model `physics.foundations.charges` v1.0.0.

### F21.1 Force and field **[IB D.2]**
Two charges push each other apart if they have the same sign and pull together if not. **Coulomb's law** says how
hard: `F = k q₁q₂ / r²`, with `k` = 8.99 × 10⁹ N m²/C². It has the same shape as Newton's law of gravitation. Twice
as far away means a quarter of the force. Both charges feel the same force, also when one is four times as large.

The **field** is that force shared out per coulomb: `E = F/q`. It is there whether or not a second charge comes to
feel it. Field lines point the way a *positive* charge is pushed, so out of + and into −, and they are close
together where the field is strong.

### F21.2 Where the field is zero **[IB D.2]**
Two fields add as arrows. They leave nothing where they are equally long and point opposite ways. Between two
charges of the same sign they do point opposite ways. With 4 nC and 1 nC the lengths match where one distance is
twice the other, because the distance is squared: `4/r₁² = 1/r₂²` gives `r₁ = 2r₂`. So 4 cm and 2 cm.

With opposite signs both arrows point the same way between the charges. They only oppose each other outside, and
there the smaller charge can only match the larger one from closer by. So the place lies beyond the smaller
charge. If the charges are equal and opposite there is no such place.

<!-- src: backend/src/simforge/foundations/physics/charges/model.py:79-85 -->
```python
    # The fields are equally strong where r₁/r₂ = √|q₁/q₂|: between equal signs, outside otherwise.
    a, b = math.sqrt(abs(q1)), math.sqrt(abs(q2))
    same = (q1 > 0) == (q2 > 0)
    if same:
        zero: float | None = d * a / (a + b)
    else:
        zero = None if a == b else d * a / (a - b)
```

### F21.3 Potential **[IB D.2, HL]**
The **potential** `V = kq₁/r₁ + kq₂/r₂` is the energy per coulomb that it takes to bring a charge there from far
away. It is a number, not an arrow, so it simply adds. The field is how steeply the potential falls, `E = −ΔV/Δr`.
That is why the field lines cross the lines of equal potential at right angles.

Zero field does not mean zero potential. Halfway between equal charges the field is 0 and the potential is not.
Halfway between equal and opposite charges it is the other way round.

**Checkpoint:** you double only charge 1. What happens to the force on charge 1, and on charge 2?

### F21.4 Exercises (no solutions)
- **EF21.1** Charges of 9 nC and −4 nC are 5 cm apart. Where is the field zero? Work it out, then check it.
- **EF21.2** On the page, find a place where the potential is zero but the field is not.

## Part F22 — IB Foundations: a charge between two plates

`/foundations/physics/deflection`, model `physics.foundations.deflection` v1.0.0.

### F22.1 A thrown ball, sideways **[IB D.3]**
Between two charged plates the field is the same everywhere: `E = V/d`. So the force `qE` is constant, and a
particle that flies in from the side moves like a thrown ball. Along the plates nothing pushes it, so that speed
stays. Across them it speeds up steadily, with `a = qE/m`. The path is a parabola.

The electron on the page spends 6 cm ÷ 20 million m/s = 3 ns between the plates. In that time it moves
`½at²` = 0.79 cm, which is less than the 1 cm to the plate. So it gets through.

A proton feels the same force the other way, but it is 1836 times heavier, so it hardly moves aside.

### F22.2 A magnetic field **[IB D.3]**
A magnetic field pushes a moving charge with `F = qvB`, always at right angles to its motion. So it turns the
particle and never changes its speed. Alone it makes a circle, `r = mv/(qB)`.

<!-- src: backend/src/simforge/foundations/physics/deflection/model.py:94-95 -->
```python
    push, spin = q * field / mass, q * b / mass
    first = push - spin * v  # the acceleration as it enters
```

`push` is the electric part of the acceleration and `spin` how fast the magnetic field turns the particle. `first`
is what is left of both as it enters. If that is 0, the particle goes straight.

### F22.3 Choosing one speed **[IB D.3]**
The two forces cancel when `qE = qvB`, so when `v = E/B`. The charge and the mass have dropped out: electrons and
alpha particles of that speed both fly straight on. Slower ones are bent by the electric field and faster ones by
the magnetic field. That makes a filter for speeds, used in front of many instruments that weigh particles.

### F22.4 What this page leaves out
Real fields bulge out a little at the ends of the plates. Gravity is far too weak to matter here. At 30 million m/s,
a tenth of the speed of light, relativity would change the numbers by about half a percent, so no particle enters faster than that.

**Checkpoint:** the electron leaves the electric field faster than it entered. Where does that energy come from?

### F22.5 Exercises (no solutions)
- **EF22.1** From which voltage on does the electron hit the plate? Work it out from the 0.79 cm at 200 V.
- **EF22.2** Set the voltage to 0 and type in a magnetic field of 25 mT. The electron comes back out. Predict how far below
  the entrance it comes out.

## Part F23 — IB Foundations: refraction

`/foundations/physics/refraction`, model `physics.foundations.refraction` v1.0.0.

### F23.1 Why light turns **[IB C.3]**
Think of a marching band that walks at an angle from a road into mud. The people who reach the mud first slow down
first, so the row turns. Light does the same. In glass of index 1.5 it travels at `c/1.5`, and the side of the beam
that arrives first slows down first. If it arrives head-on, the whole row slows down at once and nothing turns.

The crests can't break apart at the boundary: along it, both sides must have the same number of crests per length.
That gives **Snell's law**, `n₁ sin θ₁ = n₂ sin θ₂`. The angles are measured from the normal. The frequency stays, so the
wavelength shrinks with the speed.

### F23.2 When it can't get out **[IB C.3]**
From glass into air light bends away from the normal. At 41.8° the refracted ray would lie along the surface, `sin θ₂ = 1`.
That is the **critical angle**, `sin θc = n₂/n₁`. Beyond it Snell's law asks for a sine above 1, which no angle has:

<!-- src: backend/src/simforge/foundations/physics/refraction/model.py:68-69 -->
```python
    s = n1 * sine / n2
    return s if s <= 1 else None
```

Then all the light is reflected. Optical fibres work this way. It never happens going into the denser side.

### F23.3 The part that turns back
Even clear glass reflects a little, 4% head-on, which is why you see yourself in a window at night. The page uses
Fresnel's formulas for it. They are not in the syllabus; the shape of the curve is what to look at.

**Checkpoint:** a straw in water looks bent. Which way does the light from its end turn as it leaves the water?

### F23.4 Exercises (no solutions)
- **EF23.1** Find the critical angle from diamond (2.42) into water (1.33), and compare it with diamond into air.
- **EF23.2** Light passes through a flat window, 1.5 cm thick, at 40°. In which direction does it leave?

## Part F24 — IB Foundations: the greenhouse effect

`/foundations/physics/greenhouse`, model `physics.foundations.greenhouse` v1.0.0.

### F24.1 A bath with the tap running **[IB B.2]**
Water runs into a bath with no plug. The level rises until the drain takes out as much as the tap brings in. Earth's
temperature is that level. Sunlight is the tap. The drain is infrared: every warm body radiates `σT⁴` per
square metre, more the hotter it is.

A square metre facing the Sun gets 1361 W, the **solar constant**. Earth catches light like a disc, `πr²`, but spreads
it over a sphere, `4πr²`, so the average is a quarter: 340 W. Clouds, ice and sand reflect 30% (the **albedo**). That
leaves 238 W, and `σT⁴ = 238` gives 255 K. That is −19 °C, far too cold.

### F24.2 A drain that is partly blocked **[IB B.2]**
Air lets sunlight through but absorbs infrared: its gases have bonds that vibrate at those frequencies. The warm air
then radiates in both directions, so half of what it absorbed comes back down. With 78% absorbed, 39% comes back and
only 61% of `σT⁴` gets away. The ground must get hotter until that 61% is 238 W:

<!-- src: backend/src/simforge/foundations/physics/greenhouse/model.py:104-105 -->
```python
    ground = taken / (1 - a / 2)  # σT⁴ in equilibrium
    hot: float = (ground / STEFAN_BOLTZMANN) ** 0.25
```

That is 288 K, Earth's real average. More gas blocks more and the level rises: the **enhanced** greenhouse effect. The 78%
was chosen to give 288 K, so this agreement is no proof. The proof is that satellites see the missing infrared.

### F24.3 Why it takes years
Water stores a lot of heat. The deeper the layer that warms, the slower the curve, but it ends at the same
temperature. The page's 50 m take a few years; the whole ocean takes centuries.

**Checkpoint:** ice melts and the darker sea appears. Which setting changes, and in which direction does the temperature go?

### F24.4 Exercises (no solutions)
- **EF24.1** Mars gets 590 W/m² with an albedo of 0.25. Find its temperature without greenhouse gases.
- **EF24.2** Show that a perfect absorber (100%) warms the ground by the factor `2^¼`.

## Part F25 — IB Foundations: energy levels

`/foundations/physics/energy-levels`, model `physics.foundations.levels` v1.0.0.

### F25.1 A ladder, not a ramp **[IB E.1]**
On a ramp you can stand at any height; on a ladder only on the rungs. An electron in an atom has a ladder of energies.
When it falls from one rung to a lower one, the difference leaves as one **photon** of light, `E = hf`. Fixed rungs
give fixed differences, so a gas glows in a few exact colours: an **emission spectrum**. A fall from 3 to 2 is 1.89 eV,
656 nm, the red of a hydrogen lamp.

Going up needs a photon with exactly the difference. Cool gas takes those colours out of white light and leaves dark
lines at the same places: an **absorption spectrum**. Each element has its own ladder, so this is how we know what
stars are made of.

### F25.2 Bohr's rule **[IB E.1, HL]**
For hydrogen the rungs are `E = −13.6/n²` eV. The energy is negative because you would have to pay to set the electron
free. Bohr got them by allowing only orbits with `mvr = nh/2π`:

<!-- src: backend/src/simforge/foundations/physics/levels/model.py:90-92 -->
```python
def _speed(n: int) -> float:
    """From mvr = nh/2π, in m/s."""
    return n * PLANCK / (2 * math.pi * MASS * RADIUS * n * n)
```

The run checks itself by adding the kinetic and the electric energy on that circle. It gives the same `−13.6/n²`. The
circles themselves are wrong: a real electron has no path. The energies survived, the picture did not.

**Checkpoint:** why does a jump down to level 1 never give visible light?

### F25.3 Exercises (no solutions)
- **EF25.1** Which jump gives 434 nm? Work out its energy first.
- **EF25.2** Find the least energy that frees an electron from level 2, and the longest wavelength that can do it.

## Part F26 — IB Foundations: the gold foil experiment

`/foundations/physics/gold-foil`, model `physics.foundations.gold_foil` v1.0.0.

### F26.1 Cannonballs and tissue paper **[IB E.1]**
People thought an atom was a soft ball of positive charge. Fast alpha particles should fly through thin gold foil like
cannonballs through tissue paper. Nearly all did. About 1 in 8000 came back. So the positive charge, and almost all of the
mass, sits in something tiny. Most particles miss it; the few that come close are thrown back.

The page shows one nucleus at true scale. Aim 20 fm beside it and the particle turns by 97°. A gold atom is about
270,000 fm across, so almost no particle is aimed that well.

### F26.2 How close it gets **[IB E.1, HL]**
Straight at the nucleus, it slows down until all its kinetic energy is electric potential energy: `E = k·2e·Ze/d`. For
5 MeV and gold `d = 45.5 fm`. If it is aimed beside the centre it still moves sideways at the closest point, so it stops
approaching earlier:

<!-- src: backend/src/simforge/foundations/physics/gold_foil/model.py:112-113 -->
```python
    d = 2 * r.protons * KE2 / r.energy
    closest = d / 2 + math.hypot(d / 2, b)
```

`KE2` is `ke²`, 1.44 MeV fm, which keeps powers of ten out of the way.

### F26.3 The size of a nucleus **[IB E.1, HL]**
`R = 1.2 fm × A^⅓`: the volume grows with the number of nucleons, so all nuclei are equally dense, 2.3 × 10¹⁷ kg/m³. Give
the alpha enough energy and it touches. Then the **strong nuclear force** pulls as well, and the results no longer follow
Rutherford's formula. The page warns you when that happens.

**Checkpoint:** the energy doubles. What happens to the closest distance of a head-on particle?

### F26.4 Exercises (no solutions)
- **EF26.1** Find the closest distance for 7.7 MeV and silver (Z = 47).
- **EF26.2** Use the page to find the offset that turns a 5 MeV particle by 90°. Compare it with the head-on distance.

## Part F27 — IB Foundations: fission

`/foundations/physics/fission`, model `physics.foundations.fission` v1.0.0.

### F27.1 A rumour **[IB E.4]**
If everyone who hears a rumour tells more than one new person, it spreads. If fewer, it dies. One neutron splits a
uranium-235 nucleus, which sets 2 or 3 neutrons free. Some escape, some are absorbed by the **control rods**, some are
captured without a split. What counts is how many are left to split another nucleus, `k`:

<!-- src: backend/src/simforge/foundations/physics/fission/model.py:100-100 -->
```python
    k = r.released * stay * free * split
```

Above 1 the reaction grows, below 1 it dies out, and a reactor runs at exactly 1. With the page's numbers that needs rods
that absorb 37.5%.

A single reaction is a matter of chance, so the page draws one with random numbers beside the average. At `k = 1` a
hundred fissions can become 61 twelve generations later. A real core has some 10¹⁹ a second, so there chance evens out.

### F27.2 Slow neutrons split better **[IB E.4]**
Fission neutrons are fast, and fast ones mostly get captured by uranium-238. The **moderator** slows them down by
collisions with light nuclei, such as the hydrogen in water. It does not absorb them or slow the reaction: without it the reaction dies.

### F27.3 Where the energy comes from **[IB E.4]**
The pieces weigh 0.186 u less than the nucleus and the neutron did. `E = mc²` turns that into 173 MeV, mostly motion of
the two pieces, which heats the water. A 3 GW core uses about 3.6 kg of uranium-235 a day.

**Checkpoint:** rods in, moderator out: both stop the reaction. What does each one do to the neutrons?

### F27.4 Exercises (no solutions)
- **EF27.1** 2.4 neutrons, 25% escape, 15% are captured. Which rod setting keeps the reaction steady?
- **EF27.2** With `k = 1.01`, after how many generations has the reaction doubled?

## Part F28 — IB Foundations: fusion and stars

`/foundations/physics/stars`, model `physics.foundations.stars` v1.0.0.

### F28.1 Colour and brightness give the size **[IB E.5]**
No telescope shows most stars as more than a dot. But colour gives the temperature, and each square metre at that
temperature gives off `σT⁴`. If a cool star still shines brightly, it must have a lot of square metres. From
`L = 4πR²σT⁴`:

<!-- src: backend/src/simforge/foundations/physics/stars/model.py:133-134 -->
```python
    metres = math.sqrt(power / (4 * math.pi * SIGMA)) / t**2
    radius = metres / SUN_RADIUS
```

Betelgeuse has 3600 K and 100,000 times the Sun's light: 800 times its radius.

### F28.2 Your thumb and the horizon **[IB E.5]**
Hold up a thumb and close one eye, then the other: it jumps against the background. Earth's orbit does the same to
near stars. Half the shift over six months is the **parallax** `p`. In arcseconds, `d = 1/p` gives the distance in
parsecs, 3.26 light years each. Far stars shift too little to measure.

### F28.3 The Hertzsprung-Russell diagram **[IB E.5]**
Plot luminosity against temperature, hot on the left. Most stars lie on one band, the **main sequence**: they fuse
hydrogen into helium. Helium weighs 0.7% less, and the Sun turns that into light at 4.26 million tonnes a second.
Fusion pushes out, gravity pulls in, and the two balance.

A heavy star has more fuel but burns it far faster, so it lives much shorter. When the hydrogen in the core is used up,
stars like the Sun become red giants and then **white dwarfs**. Those above about 8 solar masses become supergiants and
end as neutron stars or black holes. The page's masses and lives are rules of thumb.

**Checkpoint:** two stars have the same colour, and one is 100 times as luminous. How do their radii compare?

### F28.4 Exercises (no solutions)
- **EF28.1** Vega: 9600 K, 47 times the Sun's light, parallax 0.130 arcseconds. Find its radius and distance.
- **EF28.2** Why must a white dwarf be small? Use `L = 4πR²σT⁴`.

## Part F29 — IB Foundations: rotation

`/foundations/physics/rotation`, model `physics.foundations.rotation` v1.0.0.

### F29.1 Everything has a twin **[IB A.4, HL]**
Push a door near its hinge and it hardly moves; push at the handle and it swings. What turns things is the **torque**
`τ = Fr sin θ`, force times distance from the axis. Each idea from straight motion has such a twin:

| Straight | Turning |
|---|---|
| force `F` | torque `τ` |
| mass `m` | moment of inertia `I = Σmr²` |
| `F = ma` | `τ = Iα` |
| momentum `p = mv` | angular momentum `L = Iω` |
| `½mv²` | `½Iω²` |

`I` depends on *where* the mass is. A hoop has all of it at the rim, so it is harder to turn than a ball of the same mass.

### F29.2 The race down the slope **[IB A.4, HL]**
A rolling body has to share its energy between moving along and turning. A hoop puts half into turning, a solid ball only
2/7, so the ball wins. Size and mass cancel; only the shape counts. Friction makes it turn. If the slope is too steep for
the grip, the body slips:

<!-- src: backend/src/simforge/foundations/physics/rotation/model.py:92-93 -->
```python
    if r.friction >= needed:
        a = GRAVITY * s / (1 + beta)
```

`beta` is `I ÷ mr²`: 2/5 for the ball, 1 for the hoop.

### F29.3 Clay on a wheel **[IB A.4, HL]**
Clay drops onto a wheel that turns freely. No torque acts from outside, so `L = Iω` stays the same. `I` grew, so `ω`
falls. A skater does the reverse: arms in, `I` falls, `ω` rises. The clay costs kinetic energy, because it slides until
it sticks.

**Checkpoint:** a can of soup and an empty can of the same mass race down a slope. Treat the soup as sliding inside
without friction. Which one wins, and why?

### F29.4 Exercises (no solutions)
- **EF29.1** A 2 kg cylinder of radius 0.1 m rolls down 3 m of a 25° slope. Find its speed.
- **EF29.2** Which friction coefficient does a hoop need to roll down 30°?

## Part F30 — IB Foundations: relativity

`/foundations/physics/relativity`, model `physics.foundations.relativity` v1.0.0.

### F30.1 One strange fact **[IB A.5, HL]**
Walk forwards on a train and your speeds add. Light doesn't do that: everyone measures the same `c`, however they move.
Take that as true and something else has to give. It is time and distance.

Picture a clock in which light bounces between two mirrors. On a passing ship the light has to go along a slant, which is
longer. Its speed is the same, so one tick takes longer. That factor is `γ`:

<!-- src: backend/src/simforge/foundations/physics/relativity/model.py:84-84 -->
```python
    return 1 / math.sqrt((1 - v) * (1 + v))
```

`(1 − v)(1 + v)` equals `1 − v²`, but keeps more correct digits when `v` is close to 1.

### F30.2 The same trip, told twice **[IB A.5, HL]**
A star 8 light years away, a ship at 0.8c, `γ = 1.67`. On Earth: 8 ÷ 0.8 = 10 years. On board 6 years pass. The crew
doesn't see its own clock run slow. For them the *way* is shorter, 8 ÷ 1.67 = 4.8 light years. The two stories
differ, and both give the same arrival. The **proper time** belongs to the clock that is present at both events, here the ship's.

What both agree on is the interval `(cΔt)² − Δx²`: 100 − 64 = 36, and on board 6² − 0 = 36.

### F30.3 Muons **[IB A.5, HL]**
Muons form about 10 km up and half of them decay every 1.52 µs. Without relativity, after 33.5 µs almost none would be left at
the ground. A fifth of them arrive, because for them only 3.35 µs pass.

**Checkpoint:** for the crew, Earth's clocks run slow. How can Earth still have aged 10 years when they arrive? (Look at the
line "same time for the ship".)

### F30.4 Exercises (no solutions)
- **EF30.1** Find `γ` for 0.6c, and the time on board for a trip of 3 light years.
- **EF30.2** A ship at 0.5c fires a probe forwards at 0.5c. Find its speed for Earth.

## Part F31 — IB Foundations: thermodynamics

`/foundations/physics/thermodynamics`, model `physics.foundations.thermodynamics` v1.0.0.

### F31.1 A bank account for energy **[IB B.4, HL]**
Heat `Q` is paid in, work `W` is paid out, and the **internal energy** is the balance: `Q = ΔU + W`. For an ideal gas the
balance shows only on the thermometer. On a pressure-volume diagram the work is the area under the curve.

At constant pressure, 2500 J of heat double the volume of our gas. It pushes the piston with 1000 J, and 1500 J stay
inside, because it has to get hotter to keep up the pressure:

<!-- src: backend/src/simforge/foundations/physics/thermodynamics/model.py:110-111 -->
```python
        work = a.pressure * (b.volume - a.volume)
        heat, entropy = energy + work, 2.5 * spread
```

Kilopascals times litres are joules.

### F31.2 Why heat never becomes work completely **[IB B.4, HL]**
At constant temperature all the heat becomes work, but only once. An engine has to go back to its start, and squeezing the
gas costs work. It costs less if the gas is cold, so an engine needs a cold side and gives heat to it. Carnot's cycle is the
best there can be: `1 − T_cold ÷ T_hot`. Between 600 K and 300 K that is half.

### F31.3 Entropy **[IB B.4, HL]**
Open a door to an empty room and the gas fills both. Nobody has ever seen it all go back. That isn't forbidden, only
hopelessly unlikely: with twice the space there are twice as many places for *every* molecule. **Entropy** counts the
arrangements, `S = k ln Ω`. The **second law** says it never falls in an isolated system. The free expansion shows it: no
heat, no work, the same temperature, but more entropy.

**Checkpoint:** a fridge makes its inside colder, so the entropy there falls. Why does that not break the second law?

### F31.4 Exercises (no solutions)
- **EF31.1** A gas at 200 kPa grows from 3 to 5 litres at constant pressure. Find `W`, `ΔU` and `Q` (monatomic).
- **EF31.2** A power station works between 800 K and 300 K and reaches 40%. How far is that from the limit?

## Part F32 — IB Foundations: induction

`/foundations/physics/induction`, model `physics.foundations.induction` v1.0.0.

### F32.1 Only change counts **[IB D.4, HL]**
Hold a magnet still inside a coil: nothing. Move it: the needle jumps. The **flux** `Φ = BA cos θ` tells how much
field passes through a loop. **Faraday's law** says that the voltage is how fast the flux changes, `ε = −NΔΦ/Δt`. There are three
ways to change it, and the page has all three: the area (a rod on rails), the angle (a generator) and the field.

### F32.2 Lenz: no free lunch **[IB D.4, HL]**
The minus sign means that the current acts *against* the change. The rod moves right, so the force on its current points
left, and somebody has to keep pulling. If it pointed right, the rod would speed itself up for ever, and energy would
come from nothing. The work of pulling is exactly the energy that the resistor turns into heat.

### F32.3 The generator **[IB D.4, HL]**
<!-- src: backend/src/simforge/foundations/physics/induction/model.py:97-97 -->
```python
            return top * omega * math.sin(omega * t)
```

`top` is the greatest flux linkage `NBA`. The voltage is greatest when no flux passes through the coil, since just then it
changes fastest. Twice the turning rate gives twice the frequency *and* twice the peak.

**Checkpoint:** a magnet falls through a copper pipe. Why does it fall slowly, although copper isn't magnetic?

### F32.4 Exercises (no solutions)
- **EF32.1** A 1.2 m rod moves at 5 m/s across 0.08 T. Find the voltage, and the force if the circuit has 0.4 Ω.
- **EF32.2** A generator has 200 turns of 50 cm² in 0.3 T. How fast must it turn to reach a peak of 12 V?

## Part F33 — IB Foundations: quantum physics

`/foundations/physics/quantum`, model `physics.foundations.quantum` v1.0.0.

### F33.1 A ticket machine **[IB E.2, HL]**
A ticket costs 2.3 and the machine takes one coin at a time. A thousand coins of 1 get you nothing; one coin of 3 gets you a
ticket and 0.7 change. That is the **photoelectric effect**. Light comes in photons of `E = hf`, and an electron must pay
the **work function** `Φ` with a single one:

<!-- src: backend/src/simforge/foundations/physics/quantum/model.py:85-86 -->
```python
    left = photon - r.work_function
    out = left > 0
```

Brighter light means more photons, so more electrons, but none of them faster. A wave would fill any purse in time, so
light can't be only a wave.

### F33.2 Billiards with light **[IB E.2, HL]**
An X-ray photon hits an electron and bounces off with less energy, so with a longer wavelength:
`Δλ = h/mc × (1 − cos θ)`, at most 4.85 pm. This **Compton effect** follows from conserving energy and momentum, as
for two balls. So a photon has momentum too. For visible light the change is far too small to notice.

### F33.3 Electrons that make a pattern **[IB E.2, HL]**
De Broglie turned it round: if waves act like particles, particles have a wavelength `λ = h/p`. Speed electrons up
with 54 V and it is 0.167 nm, about the distance between atoms in a crystal. So the rows of atoms act as a diffraction
grating. Davisson and Germer found the peak at 50°; the page's simple formula gives 50.9°.

You have a wavelength too, some 10⁻³⁶ m when you walk. No gap is that small.

**Checkpoint:** which of the three experiments shows light as particles, and which shows particles as waves?

### F33.4 Exercises (no solutions)
- **EF33.1** Zinc has a work function of 4.3 eV. Find the longest wavelength that frees electrons. Is it visible?
- **EF33.2** Which voltage gives electrons a wavelength of 0.1 nm?

## Part F34 — Targets, links and simulated readings

This part adds no physics. It shows three ways to use what the pages already compute.

### F34.1 A target turns the question round

Normally you choose settings and the model gives a result: 20 m/s at 45° goes 34.1 m. A target names
the result and asks for the settings: "land within 0.5 m of the flag at 30 m". That is an **inverse
problem**. Two things about it are worth noticing.

- **There can be more than one answer.** Below the best angle and above it, two different throws land in the
  same place. "Low" and "high" are both correct.
- **"Close enough" has to be stated.** A computed range is almost never exactly 30 m, so each target says how
  close counts. That number is a choice about difficulty, not a claim about accuracy.

How do we know a target is possible? Each one is stored with one solution, and a test runs that solution
through the real model. It is evidence for those 15 targets, not a proof about every target one could invent.

### F34.2 A link that carries the settings

An address such as `/foundations/physics/kinematics?setup=WyJwaHl…` holds the page's settings as text.
Base64url is only a way to write any data with characters that are safe in an address. It is **not** a secret
code: anyone can turn it back.

That has a consequence. Since anyone can write such an address, the page can't trust it. So it accepts only plain
numbers and short words, puts them in the form, and lets the usual checks judge them as if you had typed them.
Nothing runs until you press Run.

### F34.3 Measure it, then graph it

A model gives one exact-looking period. A stopwatch doesn't: your reactions vary. The page copies that by
adding a random error to each reading, and says how large it is. These are **simulated** readings. Never report
them as an experiment.

Worked example, a 1 m pendulum. Ten swings are timed five times: 19.83, 20.09, 20.16, 20.36, 19.90 s.

1. Mean = 100.34 ÷ 5 = 20.07 s, so T = 2.007 s.
2. Uncertainty of the ten swings = half the range = (20.36 − 19.83) ÷ 2 = 0.265 s, so ΔT = 0.0265 s.
3. T² = 4.027 s², and its uncertainty is 2T·ΔT = 2 × 2.007 × 0.0265 ≈ 0.11 s².

Why T² and not T? From T = 2π√(L/g), squaring gives T² = (4π²/g)·L. That is a straight line through the origin
in L, so its gradient is 4π²/g, and g = 4π² ÷ gradient. A curve would have to be judged by eye; a line has one gradient.

**Common mistake:** changing the angle as well as the length. Then two things vary, and the line no longer tells
you about one of them. The page starts a new table when another setting changes.

**Checkpoint.** Why time ten swings instead of one, if your reaction time is the same?

**Exercises.**
1. Take five rows with a 5° swing and find g. Repeat with 60°. Which way does g move, and why?
2. On the spring page the gradient is 1/k. Find k from your graph and compare it with the setting.
3. Find both launch angles that reach the flag at 30 m. Why are they not equally far from 45° when there is drag?

---

## Appendix — Symbol table

| Symbol | Meaning | Units | Code name |
|---|---|---|---|
| `t` | time | s | `t`, `_t` |
| `x`, `y` | horizontal and vertical position (in prose `y` is height) | m | `x`, `y`; `sol.y[:, 0]`, `sol.y[:, 1]` |
| `vx`, `vy` | velocity components | m/s | `vx`, `vy`; `s[2]`, `s[3]` |
| `r`, `v` | position and velocity vectors | m, m/s | — |
| `ŷ` | unit vector pointing up, `(0, 1)` | — | — |
| `s` | state vector `(x, y, vx, vy)`. In `fixed_step.py` it is called `y`! | mixed | `s`, `y` |
| `f(t, s)` | right-hand side: rates of change of the state | mixed | `f`, built by `rhs` |
| `m` | mass | kg | `mass` |
| `b` | linear drag coefficient | kg/s | `drag_coefficient` |
| `k` | drag rate `b/m`. Not the RK4 stages `k1…k4`! | 1/s | `k` |
| `g` | gravitational acceleration | m/s² | `gravity`, `g` |
| `τ` | relaxation time `1/k` | s | — |
| `v_t` | terminal speed `g/k` | m/s | `terminal_speed`, `vt` |
| `h₀` | launch height. Called `h` in `analytical.py:150` and in the tests' `setup()`! | m | `launch_height` |
| `h` | time step (effective, `T/N`) | s | `h` |
| `dt` | *requested* time step | s | `dt`, `dt_values` |
| `N`, `n` | number of steps; step index | — | `n_steps`, `n` |
| `T` | horizon: exact flight time | s | `horizon` |
| `u` | dimensionless time `k·t` | — | `u` |
| `ψ(u)`, `φ(u)` | `(1 − e^(−u))/u` and `(e^(−u) − 1 + u)/u²` | — | `psi`, `phi` |
| `z` | `λh`; for this problem `z = −kh` | — | `z` |
| `R(z)` | amplification factor (stability function) | — | `amplification_factor`, `*_stability` |
| `p` | convergence order | — | `order` |
| `C` | error constant in `e ≈ C·hᵖ` | — | `log10_constant` (as `log₁₀ C`) |
| `e(h)` | error at step size `h` | m or m/s | `max_position_error`, … |
| `ε` | machine epsilon, `2.22 × 10⁻¹⁶` | — | `EPS` |
| `I` | invariant `v + k·r + g·t·ŷ` | m/s | — |
| `θ` | launch angle above the horizontal | degrees in the API, radians inside the engine | `launch_angle_deg`, `launch_angle_rad`, `angle_deg` |
| `R(θ)` | range: horizontal distance at landing | m | `range` |
| `θ*`, `R*` | best angle and maximum range | degrees, m | `best_angle_deg`, `best_range` |
| `δ` | small change of angle near `θ*` (Part 11 only) | degrees | — |
| `c` | quadratic drag constant, `F = −c\|v\|v` (Part 18). Not `b`, not `C_d`! | kg/m | `drag_constant` |
| `C_d` | dimensionless drag coefficient, `c = ½ρC_dA` (explained only, not an input) | — | — |
| `ρ`, `A` | air density; the ball's cross-sectional area | kg/m³, m² | — |
| `κ` | `c/m` (Part 18). Not the linear `k`! | 1/m | `kappa` |
| `v_t` (Part 18) | terminal speed `√(mg/c)`; `null` in a vacuum | m/s | `terminal_speed`, `v_t` |
| `τ` (Part 18) | time scale `v_t/g` | s | — |
| `t_a`, `H` | apex time; apex height above the launch point (vertical throw) | s, m | `apex_time`, `apex_height` |
| `X` | dimensionless drop `gY/v_t²` in the fall formulas | — | `xi` |
| `W` | work done against drag, `dW/dt = c\|v\|³` | J | `drag_work`, state `s[4]` |
| `I` (Part 18) | hodograph invariant `1/vx² + (κ/g)[v·vy/vx² + asinh(vy/vx)]`. Not Part 6's `I`! | s²/m² | `hodograph_invariant` |
| `T_bound` | proved upper bound on the flight time | s | `flight_time_bound` |
| `S` | drag time `∫κ\|v\| dt` (path length in drag lengths `m/c`) | — | `drag_time_bound` (its bound) |
| `ε` (Part 19) | drag strength `κv₀²/g = (v₀/v_t)²`: launch drag over weight. Not machine epsilon (`ε_mach` in Part 19)! | — | `eps` |
| `F(θ)` | first-order fraction of range lost to drag, `R = (v₀²/g)[sin 2θ − εF(θ)] + O(ε²)` | — | `range_correction` (test helper) |
| `K` | how sharply the range curve bends at its top, `\|R″(θ*)\|` | m/rad² | `curvature` |
| `Δ` | grid step between angles (radians in `K`) | degrees, rad | `step` |
| `d₂` | the grid's second difference `R(θᵢ₊₁) − 2R(θᵢ) + R(θᵢ₋₁)` | m | `d2` |
| `ε_R` | solver-error scale in a range, `10·(rtol·R + atol)` (a convention, not a bound) | m | `eps_r` |
| `ω₀` (Part 20) | natural angular frequency `√(k/m)` of the oscillator | rad/s | `natural_angular_frequency`, `w0` |
| `γ` (Part 20) | damping rate `b/2m`. Not the Euler-Mascheroni constant, not a Lorentz factor | 1/s | `damping_rate` |
| `ζ` (Part 20) | damping ratio `γ/ω₀` (1 is critical damping) | — | `damping_ratio`, `zeta` |
| `Q` (Part 20) | quality factor `ω₀/2γ`; absent when `b = 0` | — | `quality_factor` |
| `ω_d`, `T_d` (Part 20) | damped angular frequency `√(ω₀² − γ²)` and period `2π/ω_d` | rad/s, s | `damped_angular_frequency`, `damped_period` |
| `δ` (Part 20) | steady-state phase lag behind the drive, 0 to π. Not a small step `δ` | rad | `phase_lag` |
| `X` (Part 20) | proved bound on \|x\| for the run; scales the solver's tolerances | m | `scale` |
| `ε_s` (Part 22) | settle tolerance: the leftover transient allowed, as a fraction of `A` (default `1e-6`) | — | `settle_tolerance`, `eps_s` |
| `t_s`, `n` (Part 22) | settle time (a whole number `n` of drive periods) | s, — | `settle_time`, `settle_periods` |
| `c`, `s` (Part 22) | lock-in components `A cos δ` and `A sin δ`. Not the drag constant `c` (Part 18) or Solow's `s` | m | `lock_in` |
| `M`, `N_W` (Part 22) | samples per drive period (64) and whole periods in the lock-in window (2). Not a mass | — | `SAMPLES_PER_PERIOD`, `WINDOW_PERIODS` |
| `e_x` (Part 22) | measured trajectory error `max\|x_num − x_exact\|` over the window | m | `trajectory_error` |
| `B1`, `r_A` (Part 22) | amplitude bound `2e_x + ε_s A + r_A` (proved given `e_x`) and the rounding allowance | m | `amplitude_bound`, `rounding_allowance` |
| `τ` (Part 23) | model time shown by the animation. Not the quadratic drag's time scale `τ = v_t/g` (Part 18) | s | `tau` |
| `r` (Part 23) | playback rate: model seconds per wall second. Not a position vector `r` | — | `rate` |
| `S` (Part 23) | displayed samples per oscillation period, `min((N − 1)/cycles, f·T/r)`; warns below 8 | — | `displayedSamplesPerPeriod` |
| `f_frame` (Part 23) | assumed nominal screen frame rate (60 Hz). Not the drive frequency | Hz | `F_FRAME`, `fFrame` |
| `e`, `e_w` (Part 24) | coefficients of restitution between blocks and at the walls. Not Euler's number | — | `restitution`, `wall_restitution` |
| `μ` (Part 24) | reduced mass `m₁m₂/(m₁ + m₂)` | kg | `mu` |
| `J` (Part 24) | impulse of a collision, `(1 + e)μc` | N s | `impulse` (signed, on block i) |
| `g`, `c` (Part 24) | gap between neighbours; closing speed `vᵢ − v_{i+1}`. Not gravity, not the drag constant | m, m/s | `g`, `c` |
| `σ` (Part 25) | sum of two radii, the centre distance at contact | m | `sigma` |
| `a`, `b`, `c`, `d` (Part 25) | the contact quadratic `at² + 2bt + c = 0`: `\|Δv\|²`, `Δr·Δv`, `\|Δr\|² − σ²` and its discriminant | m²/s², m²/s, m², m⁴/s² | `b`, `c`, `d` |
| `n̂`, `u` (Part 25) | unit vector along the line of centres; normal closing speed `−Δv·n̂` | —, m/s | `nx, ny`, `u` |
| `u` (Part 19) | estimated accuracy of the best angle, `2√(ε_R/K)` (an estimate, not a bound). Not Part 3's `u = k·t`! | degrees | `best_angle_uncertainty_deg` |

---

## Changes from the previous version of this guide

**Targets, links and simulated readings (2026-12-27):** added Part F34.

**This version (wind and three stars):**
- **Added Part 30:** a wind on the two projectile pages, and three equal stars on one figure-eight path;
  exercises E30.1-E30.6. The excerpts and line numbers of Parts 3 and 18 follow the changed code.

**Added with the moving pictures (2026-12-23):**
- **Added Part 29:** the pendulum at any swing, the circle of a charge in a magnetic field, the
  collisions that count π, two kinds of drag, and rules for honest animation; exercises
  E29.1-E29.5.

**Added with the rest of the IB physics pages (2026-12-23):** Parts F7 to F13 (slope, energy,
standing waves, Doppler, heating, gas laws, circuits), and F14 (a moving trolley, a collision in a
plane, the map of a gravitational field).

**Added with the HL-only physics topics (2026-12-25):** Parts F29 to F33.

**Added with climate, the atom and stars (2026-12-25):** Parts F24 to F28.

**Added with refraction (2026-12-25):** Part F23.

**Added with the shorter first wait (2026-12-25):** "A server that falls asleep" in 12.4, rewritten.

**Added with the resent run (2026-12-24):** "A letter lost in the post" in 12.4.

**Added with the faster public site (2026-12-24):** "A server that falls asleep" in 12.4, and in 28.7 why
the gas engine writes one formula out in its loop.

**Earlier (cancelling and accessibility):**
- **Added 12.4** (stopping a run, describing a graph in words, keeping the keyboard's place, smooth
  orbit paths) and a question in 12.5; **rewrote** the client and proxy steps in the request walk
  ([2] and [3]).

- **Extended 25.5** with the resting-contact rule for jammed discs, and a question in 25.8.

**Earlier (one simulator layout on every page):**
- **Rewrote 12.3** (the layout, the change sentence, lettered points, warnings beside the numbers,
  one clock), added plain headlines (16.1) and naming at save (16.4), and rewrote
  the layout question in 12.5.
- **Updated** 22 and 23 (the resonance page; a run plays when you press Run) and the line numbers
  for `IntegratorLab.tsx` and `timeline.ts`.

**Earlier (IB Foundations P1, kinematics and motion graphs):**
- **Added Part F4:** three graphs linked by gradient and area; the suvat equations; displacement
  against distance; a projectile as two motions; what air resistance changes (qualitative);
  exercises EF4.1-EF4.6.
- **Added** Part F4 to the reading order and the contents.

**Earlier (IB Foundations P5, simple harmonic motion):**
- **Added Part F3:** a = −ω²x; the period of a spring and a pendulum, independent of amplitude;
  phase, velocity and energy (HL); the exact pendulum period (beyond IB); exercises EF3.1-EF3.6.
- **Added** Part F3 to the reading order and the contents.

**Earlier (IB Foundations P9, gravitational fields and circular orbits):**
- **Added Part F2:** g = GM/r²; circular orbits and Kepler's third law; potential, orbital energy
  and escape speed (HL); the field between two bodies (HL); what the fixed-planet picture leaves
  out, checked with the Part 26 engine; exercises EF2.1-EF2.5.
- **Added** Part F2 to the reading order and the contents.

**Earlier (IB Foundations P3, momentum and collisions):**
- **Added Part F1:** momentum kept and kinetic energy not; impulse and the force-time graph;
  explosions; the coefficient of restitution as an extension; 2-D (HL); exact-fraction tests,
  frame independence and the cross-check with the Part 24 engine; exercises EF1.1-EF1.6.
- **Added** Part F1 to the reading order and the contents.

**This version (roadmap 4.3, two-body orbits):**
- **Added Part 26:** the reduction to one body and the barycentre; ellipses, a, e, vis-viva and the
  escape speed; Kepler's three laws as checks (and why the third is exact by construction on the
  page); Kepler's equation and Newton's method with a bracket, with a checked excerpt from
  `kepler.py`; cancellation near periapsis; the checks KP-C1 to KP-C4; checkpoint and exercises
  E26.1-E26.7.
- **Added** Part 26 to the header, the reading order (stage 19) and the contents.

**The previous version (roadmap 4.2, discs in a box):**
- **Added Part 25:** every pair as a candidate; the contact time as a quadratic and what b, c and
  d mean; the push along the line of centres and the 90° rule; the stable root c/(−b + √d), the
  cross-product discriminant and the conditioning of a near-contact; no position correction and
  the four checks CD-C1 to CD-C4; why 2-D collisions are chaotic; two checked excerpts from
  `engine_discs.py`, checkpoint and exercises E25.1-E25.7.
- **Added** Part 25 to the header, the reading order (stage 18), the contents and the symbol table.

**The previous version (roadmap 4.1, collisions on a line):**
- **Added Part 24:** events instead of time steps; the next-collision time from the gap and the
  closing speed; restitution, impulse and ΔKE = −½μ(1 − e²)c² with worked examples; walls; the
  simultaneous and e = 0 modelling rules; anchors and contact snapping; the four bookkeeping checks;
  Galperin's π; the inelastic-collapse threshold 7 − 4√3; two checked excerpts from `engine.py`,
  checkpoint and exercises E24.1-E24.7.
- **Added** Part 24 to the header, the reading order (stage 17), the contents and the symbol table.

**The previous version (roadmap 2.6, animation):**
- **Added Part 23:** a film is a list of photographs (samples, not motion); where the samples come
  from; sample-and-hold and its binary search; the anchored clock (no drift, exact end); aliasing
  and the stroboscope with the under-resolved-motion warning `S = min((N − 1)/cycles, f·T/r)`
  and why 8 and 60 Hz are display choices; the default rate and the master timeline; equal aspect;
  reduced motion; four checked excerpts from `timeline.ts`, checkpoint and exercises E23.1-E23.8.
- **Added** Part 23 to the header, the reading order (stage 16), the contents and the symbol table
  (`τ`, `r`, `S`, `f_frame`).

**This version (roadmap 2.5, generic sweeps):**
- **Added Part 22:** how a resonance curve is measured (from rest, wait, read); the settle time and
  why cycles, not seconds, set the cost; the lock-in and R3 (exact on a sinusoid over whole
  periods); the phase wrap near `π`; the power balance `sin δ = bωA/F₀`; the bounds C1-C4 (proved
  *given* the measured `e_x`) and C5 and `u` (observed); the rounding allowance's deviation from
  the plan; the cycles cap and the work budget; the shared sweep driver; three checked excerpts
  from `resonance_sweep.py`, one from `sweep.py`, checkpoint and exercises E22.1-E22.8.
- **Added** Part 22 to the header, the reading order (stage 15), the contents and the symbol table
  (`ε_s`, `t_s`, `c`, `s`, `M`, `N_W`, `e_x`, `B1`, `r_A`).

**This version (roadmap 2.3, oscillators):**
- **Added Part 20:** simple harmonic motion, damping and its three regimes, driving, resonance
  and the phase lag, Q, the unified exact solution and its three floating-point traps, scaling
  by a proved bound X, the per-run checks, the page's presets, five checked excerpts,
  checkpoint and exercises E20.1-E20.7. IB coverage claimed only for SHM (C.1).
- **Added** Part 20 to the header, the reading order (stage 13), the contents, Part 0 and
  Part 10's "After that" (now points to 2.4); symbol-table rows for `ω₀`, `γ`, `ζ`, `Q`,
  `ω_d`, `T_d`, `δ` and `X` (Part 20); two stale excerpt line references re-pointed earlier.

**Review of 2026-11-10 (no new part):** 18.14 gains "A check that cannot fail is not a
pass" (quadratic drag v1.0.1) and 18.15 a ninth checkpoint question.

**This version (roadmap 2.2, angle sweeps for both drag laws):**
- **Added Part 19:** why drag lowers the best angle; the drag strength `ε = (v₀/v_t)²`; the
  weak-drag result `θ* ≈ 45° − 6.02°·ε` (derivation in outline, a table of how far first order
  goes, and what is proved against observed); the sweep as ~100 runs of the 2.1 model; Brent's
  refinement and its local-maximum caveat; the flat top and the accuracy estimate `u`, with a
  worked number and why it is pessimistic; the work budget counted in evaluations; why it is a
  new model again; replay rules; checkpoint and exercises E19.1-E19.8.
- **Added** Part 19 to the header, the reading order (stage 12), the contents and Part 0; a
  pointer from 11.6; symbol-table rows (`ε` (Part 19), `F(θ)`, `K`, `Δ`, `d₂`, `ε_R`, `u`
  (Part 19)), with the clashes flagged.

**The previous version (roadmap 2.1, quadratic drag):**
- **Completed Part 18** (drafted from the plan before the code): the draft-status box is gone,
  every code placeholder is now a checked excerpt (the rise and fall formulas, the invariant
  and its residual, the integration cap, the guard, the mutant test, the input rule, the
  right-hand side, the events), the fall time uses the overflow-safe form actually built, the
  invariant's normalisation is explained, the mutant's effect on the speed bound is added, and
  the numbers say what was measured.
- **Added 18.10**, the stiffness guard redesign: why the product of two loose bounds
  over-refuses, the drag time `S` as the cost measure, its proved bound, and the two input
  rules found by measurement. Later sections renumbered (18.11-18.16); checkpoint questions 7-8
  and exercises E18.9-E18.10 added.
- **Added** Part 18 to the header, the reading order (stage 11) and Part 0; a fourth name
  clash (`b`, `k`, `c`, `κ`, `C_d`); symbol-table rows for Part 18.

**The previous version (roadmap 1.6, comparison and export):**
- **Added Part 17:** recomputing instead of storing (and the digest's three answers), RFC 4180
  and exact number round-trip, CSV formula injection and why numbers are exempt, the
  reference run in the URL, relative change and the reference-0 case, why replay tolerances
  are not significance tests, the JSON export; checkpoint and exercises.
- **Added** Parts 15-17 to the contents (15 and 16 were missing) and a reading-order stage.

**An earlier version (roadmap 1.5, the experiment log):**
- **Added Part 16:** model-written headlines, reopening a run, a race condition and how the
  log avoids it, labels versus results; checkpoint and exercises.

**An earlier version (roadmap 1.4, run record v2 and replay):**
- **Added Part 15:** two hashes (question and answer), the model registry, the migration and
  its transaction trap, declared tolerances, what the first replay found, what CI found
  (different CPUs, different last bits); checkpoint and exercises.
- **Updated** Part 8 step [4] (the endpoint is one call to the shared run path; the
  `execute_run` excerpt and table) and Part 11.5 (the sweep's hashed inputs now live in its
  registry entry).

**An earlier version (Workspace UI review fixes):**
- **Added lessons 5 and 6 to Part 14** (old results must say they are old; test the thing
  that is built) and checkpoint question 3.
- **Updated** the Part 8 step [1] excerpt and line table for `IntegratorLab.tsx` (the handler
  remembers which inputs a result belongs to, and builds the parameters field by field) and
  the step [2] reference for `client.ts`.

**An earlier version (review of the merged PRs):**
- **Added Part 14:** lessons from the review (event at a boundary, combination limits,
  tests that cannot fail, honest labels), with a checkpoint.
- **Updated** the line references and excerpts for `analytical.py` (exact 90°),
  `integrator_study.py` and `integrator_model.py` (the horizon is passed in, not recomputed),
  `routes/physics.py` (the experiment log is written off the event loop); the precision of the
  best angle (11, about 10⁻⁶°); the 25°/65° values (1 ulp apart); the 11.6 test table.

**An earlier version (working tools):**
- **Added Part 13**, on the project's Claude Code skills, the cloud-session hook and where
  "memory" lives (`CLAUDE.md`, the docs, `docs/LEARNING_LOG.md`).

**An earlier version (roadmap step 1.3, Quant Lab dataset profile):**
- **Updated** the Part 8 step [2] line references for `client.ts` (new type aliases moved
  `request` down eight lines; its code is unchanged). The Quant Lab has its own guide,
  [QUANT_LEARNING_GUIDE.md](QUANT_LEARNING_GUIDE.md).

**An earlier version (roadmap step 1.2, physics pages in the workspace):**
- **Added 12.3**, how the projectile and integrator pages map onto the workspace sections, and
  why this is a UI change only.
- **Updated** Part 8 line references for `IntegratorLab.tsx` (the submit handler moved down six
  lines; its code is unchanged) and the description of step [10].

**An earlier version (Economy Lab, task 1.1):**
- **Added Part 12**, a short bridge to the new Economy Lab guide
  ([ECONOMY_LEARNING_GUIDE.md](ECONOMY_LEARNING_GUIDE.md)), plus matching rows in the header,
  reading order and contents.
- **Updated Part 8** for code that moved: the run recorder is now `record_run` in
  `api/recording.py` (it was `_record_run` in `physics.py`), and line numbers in
  `client.ts` and `api/routes/physics.py` shifted. Part 11's route excerpt was updated to the
  new name. The quoted code is otherwise unchanged.

**The previous version (angle sweep):**
- **Added Part 11** on the angle sweep: the vacuum results, the search method, why the angle
  is known less precisely than the range (with measured numbers), what the tests show, and
  Exercises 9-12. Added matching rows to the reading order, the learning plan and the symbol
  table.
- **Updated line numbers** in Part 8 for `client.ts` and `api/routes/physics.py`. The
  angle-sweep commit added code above the quoted lines, so they had moved. The quoted code
  itself is unchanged.

**The previous version (rewrite for IBDP1):**
- Rewritten for an IBDP1 starting point. It adds prerequisites (Part 1), worked numerical
  examples throughout, and line-by-line tables for `analytical.py`, `fixed_step.py`,
  `integrator_study.py`, `convergence.py`, the integrator tests, the API route and the
  frontend request path.
- **Corrected:** the old Exercise 3 said RK4's finest rows "don't follow your prediction as
  cleanly". The data shows their local orders are clean (4.003 and 4.007). They are
  excluded by a deliberately conservative round-off floor (6.4).
- **Corrected:** the old stability section said "making `rtol` smaller can't fix"
  instability. `rtol` is a setting of *adaptive* solvers, which these fixed-step methods
  don't have. The accurate statement is that only a smaller `h`, or a different method,
  fixes instability.
- **Clarified:** "RK4's error ∝ `h⁴`" now distinguishes the global error (`h⁴`) from the
  per-step local error (`h⁵`). The Simpson's-rule link is now stated as holding only when
  `f` depends on `t` alone.
- **Clarified:** Verlet's famous property is *bounded* energy error for conservative
  systems, not exact energy conservation. Neither applies to this dissipative variant.
- **Clarified:** "quadratic drag has no exact solution" now reads "no general closed form
  in 2-D". (Purely vertical quadratic drag does have one.)
- **Added:** a warning about the `h`, `y` and `k` name clashes, and a symbol table.
- **Fixed (comments only, no behaviour change):** the source comment at
  `analytical.py:57-58` overstated the precision loss near `u = 0.1` and now gives measured
  figures (3.7). The test comment at `test_projectile_integrators.py:207` claimed
  `3.0 / 0.1 = 30.000000000000004`, but Python gives exactly `30.0`. It now says so, and a
  new case, `steps_for(0.27, 0.03) == 9`, genuinely exercises the rounding tolerance (5.7).
