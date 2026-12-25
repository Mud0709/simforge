# SimForge Economy Lab learning guide

**Who this is for:** an IBDP1 student building SimForge who wants to *understand* the Economy
Lab's models, maths and code well enough to explain and change them.

**What it covers:** the Solow growth model (`economy.solow` v1.0.0), the first Economy Lab
model (Parts 0-10), the Keynesian dynamic multiplier (`economy.multiplier` v1.0.0, Part 11) and AD-AS in the short and long run (`economy.ad_as` v1.0.0, Part 12) and the backward-looking three-equation New Keynesian model with Okun's law (`economy.nk3` v1.0.0, Part 13), with its shock library and impulse responses (`economy.nk3.impulse_responses` v1.0.0, Part 14), three schools-of-thought assumption sets (`economy.nk3.schools` v1.0.0, Part 15), a seeded Monte Carlo with fan charts (`economy.nk3.monte_carlo` v1.0.0, Part 16), and a sensitivity study with tornado charts and sweeps (`economy.nk3.sensitivity` v1.0.0, Part 17).
Every number in a worked example was computed by running the code; every quoted code excerpt is
checked against the real file by a script.

**Companion guide:** [LEARNING_GUIDE.md](LEARNING_GUIDE.md) covers the Physics Lab and the
shared engineering (floating-point numbers, tests as evidence, how a request travels through
the app). This guide links to it instead of repeating it.

---

## How to use this guide

### Difficulty labels
| Tag | Meaning |
|---|---|
| **[IB Econ]** | Ideas from IB Economics (growth, saving, investment, living standards) |
| **[IB Maths]** | IB Maths AA/AI: sequences, exponents, logarithms, derivatives |
| **[Beyond IB]** | University-level ideas, built from intuition first |

### Two passes
- **First pass (core):** Parts 0-6. You'll understand what the model says and why.
- **Second pass (deeper):** Parts 7-9: numerical methods, the code and the tests.

Each part ends with a **checkpoint**: one or two questions to answer *before* moving on.
Exercises are in Part 10 (Solow), 11.10 (multiplier; it can be read after Part 1, and 11.7 refers back to Part 7) and 12.11 (AD-AS; it can be read after Part 1, and 12.8 refers back to Parts 7 and 11). No solutions are printed, on purpose: send me your working and I'll
give feedback.

### Contents
- [Part 0 — What the Economy Lab does now, and where it is going](#part-0--what-the-economy-lab-does-now-and-where-it-is-going)
- [Part 1 — Prerequisite ideas](#part-1--prerequisite-ideas)
- [Part 2 — Building the Solow model](#part-2--building-the-solow-model)
- [Part 3 — The steady state](#part-3--the-steady-state)
- [Part 4 — How the economy gets there](#part-4--how-the-economy-gets-there)
- [Part 5 — The savings-policy experiment](#part-5--the-savings-policy-experiment)
- [Part 6 — The golden rule](#part-6--the-golden-rule)
- [Part 7 — Numerical methods: what can go wrong with exact formulas](#part-7--numerical-methods-what-can-go-wrong-with-exact-formulas)
- [Part 8 — The code, piece by piece](#part-8--the-code-piece-by-piece)
- [Part 9 — Proofs, tests and evidence](#part-9--proofs-tests-and-evidence)
- [Part 10 — Exercises and learning plan](#part-10--exercises-and-learning-plan)
- [Part 11 — The Keynesian multiplier](#part-11--the-keynesian-multiplier)
- [Part 12 — AD-AS: short run, long run and expectations](#part-12--ad-as-short-run-long-run-and-expectations)
- [Part 13 — The three-equation New Keynesian model: the central bank steers](#part-13--the-three-equation-new-keynesian-model-the-central-bank-steers)
- [Part 14 — Shock library and impulse responses: one push, traced to the end](#part-14--shock-library-and-impulse-responses-one-push-traced-to-the-end)
- [Part 15 — Schools of thought: what follows if you assume this](#part-15--schools-of-thought-what-follows-if-you-assume-this)
- [Part 16 — Monte Carlo: many random futures, one honest band](#part-16--monte-carlo-many-random-futures-one-honest-band)
- [Part 17 — Sensitivity: which assumption matters most?](#part-17--sensitivity-which-assumption-matters-most)
- [Part 20 — IB Foundations: the Lorenz curve and the Gini coefficient](#part-20--ib-foundations-the-lorenz-curve-and-the-gini-coefficient)
- [Part 21 — IB Foundations: externalities](#part-21--ib-foundations-externalities)
- [Part 22 — IB Foundations: the AD-AS diagram](#part-22--ib-foundations-the-ad-as-diagram)
- [Part 23 — IB Foundations: exchange rates](#part-23--ib-foundations-exchange-rates)
- [Part 24 — IB Foundations: trade and protection](#part-24--ib-foundations-trade-and-protection)
- [Part 25 — IB Foundations: measuring GDP and inflation](#part-25--ib-foundations-measuring-gdp-and-inflation)
- [Part 26 — IB Foundations: percentage taxes, a minimum wage and tax bands](#part-26--ib-foundations-percentage-taxes-a-minimum-wage-and-tax-bands)
- [Part 27 — IB Foundations: monetary policy](#part-27--ib-foundations-monetary-policy)
- [Part 28 — IB Foundations: shared resources](#part-28--ib-foundations-shared-resources)
- [Part 29 — IB Foundations: the Phillips curve](#part-29--ib-foundations-the-phillips-curve)
- [Part 30 — IB Foundations: fiscal policy](#part-30--ib-foundations-fiscal-policy)
- [Part 31 — IB Foundations: market power](#part-31--ib-foundations-market-power)
- [Appendix — Symbol table](#appendix--symbol-table)

---

## Part 0 — What the Economy Lab does now, and where it is going

Open `/economy/solow`. You choose an economy (capital share, depreciation, population and
technology growth), a starting point, and a **savings policy**: from a chosen year, the
country saves a different share of its output. SimForge runs two versions of history side by
side, a **baseline** (no change) and a **scenario** (the change), and shows:

- capital and consumption per worker over time, and output per worker as an index;
- the **steady state** each savings rate leads to, and how fast the economy approaches it;
- the **golden-rule** savings rate, which gives the most consumption in the long run;
- this run's **validation checks**.

The page uses the studio's shared **workspace**: settings on the left, graphs and key numbers on
the right, and the full results, checks and assumptions folded below. Every lab uses it.

**Where the lab is going** (see `ROADMAP.md`): short-run macroeconomics next (the multiplier,
AD-AS, and a three-equation New Keynesian model with inflation, output and unemployment), then
monetary and fiscal policy experiments, demand and supply shocks, comparisons of schools of
thought, and uncertainty with Monte Carlo fan charts. Solow came first because it is the
simplest model with a genuinely economic dynamic and exact results to check against.

---

## Part 1 — Prerequisite ideas

### 1.1 Growth rates and compounding **[IB Maths]**
If a quantity grows by 2% a year, it is multiplied by `1.02` each year: after t years it is
`1.02ᵗ` times its starting value. That is a **geometric sequence** with ratio `1 + g`.

Two growth factors combine by **multiplying**, not adding. If the number of workers grows by
1% and the output of each worker by 2%, total output grows by a factor
`1.01 × 1.02 = 1.0302`, which is 3.02%, not 3%. The extra `0.01 × 0.02 = 0.0002` is the
*cross term*: the 2% growth also applies to the 1% of new workers. This tiny term matters
later (Part 3).

**Check yourself:** a population grows 5% a year and income per person 10%. By what
percentage does total income grow?

### 1.2 Per-person quantities **[IB Econ]**
Living standards are about output *per person*, not total output. A bigger country produces
more just by being bigger. Solow goes one step further and divides by **effective
workers** `A·L`: the number of workers `L` times their technology `A`. One worker with twice
the technology counts as two effective workers.

Why? Because with technology growing at g, even a perfectly stable economy has output per
worker growing at g forever. Dividing by `A·L` removes that steady growth, and what is left
**settles down**. That makes the maths far easier, and we can multiply `A` back in at the
end (Part 4.4).

### 1.3 Production functions and diminishing returns **[IB Econ → IB Maths]**
Output is produced from capital `K` (machines, buildings) and effective labour `A·L`:

`Y = K^α (A·L)^(1−α)`, with `0 < α < 1`

This is the **Cobb-Douglas** production function.
- **Constant returns to scale:** double both K and AL, and Y doubles.
- **Diminishing returns to capital:** per effective worker it becomes `y = k^α` (with
  `k = K/(AL)`). For α = 0.3, doubling k raises y by a factor of only `2^0.3 ≈ 1.23`. Each
  extra machine adds less than the last.

Diminishing returns are the heart of the model. They are why saving more cannot make an
economy grow faster *forever*.

**Check yourself:** sketch `y = k^0.3` for k from 0 to 10. Where is it steepest?

### 1.4 Recurrences: one step at a time **[IB Maths]**
A **recurrence** gives next year's value from this year's: `k_{t+1} = f(k_t)`. Start from
`k_0`, apply f repeatedly, and you get the whole path. The Physics Lab approximated
*continuous* motion with small steps, which caused a discretisation error. Here the model
itself is **defined** in whole years, so applying f *is* the model: there is no
approximation, only rounding (Part 7).

A **fixed point** is a value with `f(k*) = k*`. Start there, and you stay there.

---

## Part 2 — Building the Solow model

### 2.1 The story in words **[IB Econ]**
Each year, the economy produces output. A share `s` is saved and invested in new capital;
the rest is consumed. Capital wears out at rate δ. The workforce grows at n and technology at
g. Capital per effective worker rises if investment more than replaces worn-out capital *and*
equips the new effective workers; otherwise it falls.

### 2.2 The equations, with timing **[IB Maths]**
SimForge uses this timing, stated in the model's assumptions:

- output of year t: `Y_t = K_t^α (A_t L_t)^(1−α)`;
- saving in year t, `s_t Y_t`, becomes capital at the **start of year t+1**;
- depreciation applies to this year's capital: `K_{t+1} = s_t Y_t + (1 − δ) K_t`;
- `L_{t+1} = (1 + n) L_t` and `A_{t+1} = (1 + g) A_t`.

### 2.3 Dividing by effective labour: a full derivation **[IB Maths]**
We want an equation for `k_t = K_t / (A_t L_t)`.

1. Divide the capital equation by next year's effective labour `A_{t+1} L_{t+1}`:
   `k_{t+1} = [s_t Y_t + (1−δ) K_t] / (A_{t+1} L_{t+1})`.
2. Next year's effective labour is this year's times both growth factors:
   `A_{t+1} L_{t+1} = (1+n)(1+g)·A_t L_t`. Call `D = (1+n)(1+g)`.
3. So `k_{t+1} = [s_t Y_t/(A_t L_t) + (1−δ) K_t/(A_t L_t)] / D`.
4. `Y_t/(A_t L_t) = k_t^α` (from 1.3), and `K_t/(A_t L_t) = k_t`. Therefore:

**`k_{t+1} = [s_t·k_t^α + (1 − δ)·k_t] / D`**

That one line is the whole model. Everything else follows from it.

**Worked step** (default inputs: α = 0.3, s = 0.2, δ = 0.05, n = 0.01, g = 0.02, starting at
half the steady state, `k_0 = 1.84462`):

| Piece | Value |
|---|---|
| `k_0^0.3` | 1.20163 |
| Investment `s·k_0^α` | 0.240327 |
| Surviving capital `(1−δ)·k_0` | 1.75239 |
| Sum | 1.99271 |
| `D = 1.01 × 1.02` | 1.0302 |
| `k_1 = 1.99271 / 1.0302` | **1.93430** |

Capital per effective worker rose from 1.84462 to 1.93430.

**Checkpoint 2:** in step 1, why do we divide by *next* year's effective labour, not this
year's? What would go wrong otherwise?

---

## Part 3 — The steady state

### 3.1 Deriving k* **[IB Maths]**
At a steady state `k_{t+1} = k_t = k*`. Substitute into the recurrence and multiply by D:

`D·k* = s·k*^α + (1−δ)·k*`, so `s·k*^α = [D − (1−δ)]·k*`.

Call the bracket **λ**. Expanding `D = 1 + n + g + ng`:

**`λ = n + g + ng + δ`**

Divide both sides by `k*` and solve: `k*^(α−1) = λ/s`, so

**`k* = (s/λ)^(1/(1−α))`**

λ is the rate at which capital per effective worker is "diluted": by depreciation (δ), by new
workers (n), by better technology (g), and by the cross term (ng). A steady state needs
`λ > 0`; the API requires `λ ≥ 0.001` (Part 7.4 explains why).

**Defaults:** `λ = 0.01 + 0.02 + 0.0002 + 0.05 = 0.0802`, so
`k* = (0.2/0.0802)^(1/0.7) = 3.68924`. Output per effective worker there is 1.47938 and
consumption 1.18351.

### 3.2 Discrete and continuous time give different answers **[IB Maths]**
Textbooks often use continuous time, where the steady state is `(s/(n+g+δ))^(1/(1−α))`. For
the defaults that is 3.70242, not 3.68924. The only difference is the `ng` term, which comes
from compounding two growth rates over a whole year (1.1). Neither is "wrong": they are
different timing assumptions. SimForge states which one it uses, and a test checks that the
two agree exactly when n = 0 or g = 0.

### 3.3 Why there is exactly one steady state **[IB Maths → Beyond IB]**
Look at the growth factor of k, `φ(k) = k_{t+1}/k_t = [s·k^(α−1) + 1 − δ]/D`.
- Because `α − 1 < 0`, `k^(α−1)` **falls** as k rises. So φ falls as k rises.
- For tiny k, φ is huge (capital is very productive, so it grows fast).
- For huge k, φ approaches `(1−δ)/D`, which is **below 1** exactly when λ > 0.

A function that falls continuously from above 1 to below 1 crosses 1 exactly **once**. That
crossing is k*. Below it, φ > 1 (k grows); above it, φ < 1 (k shrinks). This is
diminishing returns in action.

### 3.4 A number with a meaning: the capital-output ratio **[IB Econ]**
At the steady state, `k*/y* = s/λ`. With the defaults that is 2.49 **years**: the capital
stock is worth about two and a half years of output. Real economies typically have ratios of
roughly 2-4, so the defaults are in a plausible range.

**Checkpoint 3:** if a country raises its savings rate from 0.2 to 0.3, by what factor does
k* rise for α = 0.3? (Use the formula; the app says 6.58409.) Why is the factor bigger than
1.5?

---

## Part 4 — How the economy gets there

### 4.1 The path is monotone, and never overshoots **[Beyond IB, built on IB Maths]**
This is a short proof. You can follow it with only the facts above.
1. f is **increasing**: more capital this year means more next year
   (`f′(k) = [αs·k^(α−1) + 1 − δ]/D > 0`).
2. If `k < k*`, then `f(k) > k` (3.3: φ > 1) and `f(k) < f(k*) = k*` (step 1).
   So `k < f(k) < k*`: next year is higher, but still below k*.
3. The path therefore rises every year and never passes k*. A sequence that keeps rising but
   stays below a ceiling must settle at a limit, and that limit must be a fixed point, which
   is k*.

The same argument from above shows a path starting above k* falls towards it. No overshoot,
no oscillation. This is a **mathematical guarantee**, true for every accepted input.

### 4.2 How fast: the convergence factor ρ **[IB Maths: derivatives]**
Close to k*, f is almost a straight line with slope `ρ = f′(k*)`. Each year the gap to k*
shrinks by a factor of about ρ. Substituting `s·k*^(α−1) = λ` into f′:

**`ρ = (αλ + 1 − δ)/D`** and **`1 − ρ = (1−α)λ/D`**

Defaults: `ρ = 0.945506`, so the gap shrinks about 5.45% a year. The **half-life**, the time
for a small gap to halve, solves `ρʰ = 0.5`: `h = ln 0.5 / ln ρ = 12.37 years`.

Two things to notice:
- ρ **does not depend on s**. Saving more changes *where* the economy goes, not how fast it
  closes the gap.
- The half-life is an **approximation** (the straight-line view of f). Far from k*, the true
  speed differs. The app labels it "linearised, near k*".

### 4.3 Per effective worker vs per actual worker **[IB Econ]**
| Measure | Formula | In the steady state |
|---|---|---|
| Output per effective worker | `y = k^α` | constant |
| Output per actual worker | `Y/L = A·y` | grows at **g** |
| Total output | `Y = (Y/L)·L` | grows at `n + g + ng` |

So the Solow model's message about living standards is: **in the long run, only technology
raises output per worker.** Saving more gives a one-off boost to the *level*, not a
permanently higher growth rate. The app shows Y/L as an index (year 0 = 100) on a log scale,
where constant growth is a straight line.

### 4.4 The growth rate of output per worker **[Beyond IB]**
Growth of output per actual worker is

`G_t = (Y/L)_{t+1}/(Y/L)_t − 1 = (1+g)·φ(k_t)^α − 1`

Below k*, `k_t` rises (4.1) and φ falls (3.3), so `G_t` **falls every year towards g, from
above**. Above k*, it rises towards g from below. In the default run, `G_0 = 3.463%`, falling
towards g = 2%.

Notice the proof needed *two* facts: k moves monotonically, **and** φ is decreasing. Monotone
k alone would not have been enough.

**Checkpoint 4:** a poor country starts far below its steady state. According to 4.4, should
it grow faster or slower than a rich one with the same parameters? This is called
**convergence**; look up whether real data support it.

### 4.5 The same story as a moving picture **[IB Econ]**
The picture on the page has two lines. **Saved** is `s·k^α`: it bends, because each extra machine adds
less than the one before. **Needed to stay level** is `(n + g + ng + δ)·k`: it is straight, because twice
the machines need twice the replacing. Where Saved is higher, capital grows, so the dot moves right.
The dot stops where they cross, and that is the steady state of Part 3. In the policy year only the
Saved curve jumps up. The dot jumps with it, then takes decades to move along to the new crossing.

**Checkpoint.** Which of the two lines moves if population growth rises? Which way does the dot go?

---

## Part 5 — The savings-policy experiment

### 5.1 Exact timing **[IB Maths]**
The savings rate is `s₀` for years `t < T_c` and `s₁` from year `T_c` on. `s_t` is the share
of year t's output that is saved, so:
- consumption changes **in year T_c** (more saved means less consumed that same year);
- capital first changes in **year T_c + 1**.

Default run (`s₀ = 0.2 → s₁ = 0.3` at year 20):

| Year | Baseline k | Scenario k | Baseline c | Scenario c |
|---|---|---|---|---|
| 19 | 3.00815 | 3.00815 | 1.11322 | 1.11322 |
| 20 | 3.04412 | 3.04412 | 1.11719 | **0.977544** |
| 21 | 3.07825 | **3.21380** | 1.12094 | 0.993582 |
| 100 | 3.68173 | 6.53948 | 1.18278 | 1.22959 |

Consumption drops sharply at the policy year, then recovers. In this run the scenario's
consumption only overtakes the baseline's in **year 42**: 22 years of sacrifice for higher
long-run consumption.

### 5.2 Which side of the new steady state? **[IB Maths]**
After the change, the economy heads for `k*(s₁)`. You might guess "saving rose, so k is below
the new steady state". Often true, but **not always**: if the economy started far above
`k*(s₀)` and the change comes early, k can still be above `k*(s₁)`. The proof in 4.1
applies to each stretch of constant saving separately, from *whichever* side the path is on.
The tests read the side from the data and check that all four combinations (saving up or
down, starting below or above) really occur.

### 5.3 "Identical before the change", bit for bit **[Beyond IB]**
Both histories are computed by the same function, with the same numbers, in the same order,
until year T_c. So their values must be **bitwise identical** there, not just close. The app
reports this as an "exact identity" check: the number of differing entries must be 0.

**Checkpoint 5:** why must consumption differ at year T_c but capital only from T_c + 1?
Point to the exact equation responsible.

---

## Part 6 — The golden rule

### 6.1 Deriving s = α **[IB Maths: optimisation]**
Which savings rate gives the most consumption **in the steady state**? Consumption per
effective worker there is `c* = (1−s)·k*^α`. Using `s·k*^α = λk*` (3.1), rewrite it as a
function of k* alone:

`c* = k*^α − λk*`

Differentiate and set to zero: `α·k*^(α−1) = λ`. The second derivative,
`α(α−1)k*^(α−2)`, is negative, so this is a maximum. Comparing with `s·k*^(α−1) = λ` gives

**`s_gold = α`**

for any n, g and δ. With α = 0.3, steady-state consumption is 1.18351 at s = 0.2, 1.23210 at
s = 0.3 and 1.09546 at s = 0.5.

### 6.2 Saving too much **[IB Econ]**
Saving above α means **dynamic inefficiency**: the economy keeps so much capital that just
replacing its wear and tear eats into consumption. Try `s₁ = 0.5` in the app: over 300 years,
scenario consumption **never** rises above the baseline's. Saving less would give more
consumption both now and later.

### 6.3 What the golden rule is not
It compares *steady states*. It ignores the generations who sacrifice consumption during the
transition (5.1). Whether a country *should* move to it is a value judgement about future
versus present consumption. The model can inform it, not settle it.

### 6.4 How the tests check it independently
Testing `golden_rule_savings_rate(e) == α` would only test that we typed α. Instead, a test
finds k* by **root-finding** (Brent's method on `f(k) − k = 0`, never using the closed form),
then **numerically maximises** consumption over s. It must land within `10⁻⁶` of α. As with
the angle sweep in the Physics Lab, the peak is flat, so the maximiser is only known to about
`√ε`. Two more tests check that α beats a 197-point grid of other savings rates, and that it
wins in long simulations.

**Checkpoint 6:** why does `c* = k*^α − λk*` have a maximum, when `k*^α` keeps rising with
k*? Sketch both terms.

---

## Part 7 — Numerical methods: what can go wrong with exact formulas

### 7.1 Exact model, inexact arithmetic **[Beyond IB]**
The recurrence is the model, so there is no discretisation error. The only error source is
floating-point rounding (see LEARNING_GUIDE.md section 1.7). Each operation can be off by
about `u = 2⁻⁵³ ≈ 1.1 × 10⁻¹⁶` relative. Usually harmless, with two exceptions below.

### 7.2 Catastrophic cancellation in λ **[Beyond IB]**
Mathematically, `λ = (1+n)(1+g) − (1−δ)` and `λ = n + g + ng + δ` are equal. Numerically they
are not. Take `n = 0`, `g = 0.001`, `δ = 0.0011`. The exact answer is 0.0021.
- **Subtraction form:** the computer stores `1.001` and `0.9989` with tiny rounding errors.
  Subtracting two numbers near 1 leaves a small result, but the absolute errors stay the
  same size, so the *relative* error explodes: the result is `0.0020999999999998797`, a
  relative error of `5.7 × 10⁻¹⁴` (516 u).
- **Direct form:** `0.0021000000000000003`, error `1.0 × 10⁻¹⁶` (about 1 u).

The subtraction form would then feed into k*, raised to the power `1/(1−α)`, amplifying the
error further. On the validation grid it lost up to about 900 times the achievable precision.
SimForge uses the direct form, and computes `1 − ρ = (1−α)λ/D` directly for the same reason.
A test keeps the bad form documented, so nobody "simplifies" it back.

### 7.3 Why rounding errors scale with 1/(1−ρ) **[Beyond IB]**
Start a path exactly at k*. Each step adds a rounding error of a few u, and each step also
shrinks old errors by ρ. The errors add up like a geometric series:
`u(1 + ρ + ρ² + …) = u/(1−ρ)`. When ρ is close to 1 (slow convergence), errors pile up more.
With α = 0.95 and λ = 0.0011, `1/(1−ρ)` is about 18 000.

So the tests use the bound `64u/(1−ρ)`, not a fixed `10⁻¹⁴`. Be precise about its status: the
geometric-series argument is a **heuristic**, not a proof. The bound is an **empirical**
claim that held on a grid of 780 parameter combinations, with the worst case at 4.75 out of
64. That is evidence, not a theorem, and SCIENTIFIC_VALIDATION.md says so.

### 7.4 When a correct test fails for a numerical reason **[Beyond IB]**
During development, a test checked that the distance `|k_t − k*|` shrinks every year. It
failed in some cases, yet the maths was right. The case: α = 0.95, saving jumps from 0.01 to
0.2, so the new k* is `20²⁰ ≈ 10²⁶` times bigger than k. Subtracting a tiny k from a huge k*
just gives k* back (the change is far below k*'s rounding unit), so the computed distance
does not move. The fix tests the equivalent statement directly, "k moves towards k*", by
comparing consecutive values of k. The lesson: **a failing test can be a numerical artefact,
and the fix is a better test of the same claim, never a weaker claim.**

### 7.5 The continuous-time limit **[Beyond IB]**
If every rate is multiplied by a small ε, one model "year" represents a short period ε, and
the discrete model should approach the continuous one. In continuous time,
`z = k^(1−α)` satisfies the **linear** equation `dz/dτ = (1−α)(s − λz)`, whose exact solution
is `z(τ) = z* + (z₀ − z*)e^(−βτ)` with `z* = s/λ` (the capital-output ratio, in years) and
`β = (1−α)λ` (per year). The tests check:

| ε | Steady-state gap to continuous | Path gap | `(1−ρ)/ε` (β = 0.056) |
|---|---|---|---|
| 0.1 | 3.570 × 10⁻⁴ | — | — |
| 0.01 | 3.571 × 10⁻⁵ | 3.500 × 10⁻⁵ | 0.055985 |
| 0.001 | 3.571 × 10⁻⁶ | 3.500 × 10⁻⁶ | 0.055998 |
| 0.0001 | — | 3.500 × 10⁻⁷ | 0.056000 |

Each column shrinks 10× when ε shrinks 10×: **first-order** convergence, the same idea as the
Physics Lab's convergence orders.

**Checkpoint 7:** explain to a friend why two formulas that are equal on paper can give
different answers on a computer, using the λ example.

---

## Part 8 — The code, piece by piece

The engine is `backend/src/simforge/economy/solow/simulation.py`: plain Python and NumPy,
no web or database code (the same rule as the physics engine).

### 8.1 λ, written to avoid cancellation
<!-- src: backend/src/simforge/economy/solow/simulation.py:65-68 -->
```python
def effective_depreciation(e: SolowEconomy) -> float:
    """lambda = n + g + n g + delta, computed without cancellation."""
    n, g = e.population_growth, e.technology_growth
    return n + g + n * g + e.depreciation
```
The direct sum from 7.2. Line 67 unpacks n and g only to keep line 68 readable.

### 8.2 One year of the model
<!-- src: backend/src/simforge/economy/solow/simulation.py:71-75 -->
```python
def step(e: SolowEconomy, savings_rate: float, k: float) -> float:
    """One year of the recurrence: k_{t+1} = (s k^alpha + (1 - delta) k) / D."""
    return (
        savings_rate * math.pow(k, e.capital_share) + (1.0 - e.depreciation) * k
    ) / growth_factor(e)
```
This is the boxed equation from 2.3, term for term. `math.pow(k, α)` is `k^α`.

### 8.3 The steady state
<!-- src: backend/src/simforge/economy/solow/simulation.py:78-83 -->
```python
def steady_state_capital(e: SolowEconomy, savings_rate: float) -> float:
    """k* = (s / lambda)^(1 / (1 - alpha)). Requires lambda > 0."""
    lam = effective_depreciation(e)
    if not lam > 0:
        raise ValueError(f"no positive steady state: lambda = {lam!r} must be > 0")
    return math.pow(savings_rate / lam, 1.0 / (1.0 - e.capital_share))
```
| Line | Meaning |
|---|---|
| 80 | λ from 8.1 |
| 81-82 | Refuses λ ≤ 0, where no positive steady state exists. `not lam > 0` also catches NaN |
| 83 | `k* = (s/λ)^(1/(1−α))` from 3.1 |

### 8.4 Speed of convergence
<!-- src: backend/src/simforge/economy/solow/simulation.py:91-107 -->
```python
def convergence_gap(e: SolowEconomy) -> float:
    """1 - rho = (1 - alpha) lambda / D, computed directly (no 1 - rho subtraction)."""
    return (1.0 - e.capital_share) * effective_depreciation(e) / growth_factor(e)


def convergence_factor(e: SolowEconomy) -> float:
    """rho = f'(k*) = (alpha lambda + 1 - delta) / D, the local contraction factor."""
    lam = effective_depreciation(e)
    return (e.capital_share * lam + 1.0 - e.depreciation) / growth_factor(e)


def half_life(e: SolowEconomy) -> float:
    """Years for a small deviation from k* to halve, from the linearisation: ln 0.5 / ln rho.

    An approximation: valid only near k*.
    """
    return math.log(0.5) / math.log1p(-convergence_gap(e))
```
`convergence_gap` is `1 − ρ` computed directly (7.2). `half_life` uses `log1p(x)`, which
computes `ln(1 + x)` accurately even when x is tiny. Here `x = −(1 − ρ)`, so `log1p(x)` is
`ln ρ` without ever forming `1 − (1 − ρ)`.

### 8.5 The policy schedule and the path
<!-- src: backend/src/simforge/economy/solow/simulation.py:110-133 -->
```python
def savings_schedule(
    initial_rate: float, new_rate: float, policy_year: int, horizon: int
) -> list[float]:
    """s_t for t = 0..horizon: ``initial_rate`` for t < policy_year, ``new_rate`` after.

    ``s_t`` is the share of year-t output that is saved, so it first affects ``k_{t+1}``.
    """
    if not 0 <= policy_year <= horizon:
        raise ValueError("policy_year must lie in [0, horizon]")
    return [initial_rate if t < policy_year else new_rate for t in range(horizon + 1)]


def simulate_capital(e: SolowEconomy, savings: Sequence[float], k0: float) -> FloatArray:
    """k_0..k_H for the schedule ``savings`` (length H + 1; its last entry is not used).

    A plain Python loop over floats on purpose: every scenario goes through this one code
    path, so equal inputs give bit-identical outputs.
    """
    if not (k0 > 0 and math.isfinite(k0)):
        raise ValueError("k0 must be positive and finite")
    k = [k0]
    for s in savings[:-1]:
        k.append(step(e, s, k[-1]))
    return np.array(k, dtype=np.float64)
```
| Line(s) | Meaning |
|---|---|
| 119 | `s_t`: s₀ before the policy year, s₁ from it (5.1) |
| 128-129 | Rejects a non-positive, infinite or NaN starting capital |
| 130-132 | The recurrence, one year at a time. `savings[:-1]` because s_H, the last year's rate, affects only that year's consumption, never a capital stock inside the horizon |

Both the baseline and the scenario go through this one loop, which is what makes 5.3's
bit-identity guaranteed rather than lucky.

### 8.6 Validation at the boundary
The API schema (`economy/solow/schemas.py`) sets every bound, rejects unknown fields and
non-finite numbers (the shared `StrictModel`), and adds two cross-field rules: λ must be at
least 0.001, and the policy year must be inside the horizon. Rates are fractions per year
everywhere. The form never converts from percent, so what you type is exactly what is hashed
and stored.

<!-- src: backend/src/simforge/economy/solow/schemas.py:66-78 -->
```python
    @model_validator(mode="after")
    def _steady_state_must_exist(self) -> Self:
        n, g, d = self.population_growth, self.technology_growth, self.depreciation
        lam = n + g + n * g + d
        # The relative slack lets inputs whose exact sum is the bound (e.g. n = -0.05,
        # delta = 0.051) pass even though float rounding puts the sum a few ulps below it.
        if lam < MIN_EFFECTIVE_DEPRECIATION * (1 - 1e-12):
            raise ValueError(
                f"n + g + n*g + delta = {lam:.6g} is below {MIN_EFFECTIVE_DEPRECIATION:g}: "
                "capital per effective worker would not settle at a steady state within any "
                "useful horizon. Raise depreciation, population growth or technology growth."
            )
        return self
```
Lines worth noticing: λ uses the same direct sum as the engine, and the relative slack
`(1 − 1e-12)` lets inputs whose *exact* sum is 0.001 (like n = −0.05, δ = 0.051) through,
even though rounding puts their float sum a few units of the last place below it. A test
uses exactly that case.

JSON Schema can say "δ ≤ 1", but it cannot say "n + g + ng + δ ≥ 0.001": that is a rule about
a *sum* of fields. So the server publishes the bound as an extra key in the contract
(`x-min-effective-depreciation`) and the form reads it from there and applies the same rule,
with the same slack, before sending. The number lives in one place (the Python constant), so
the two checks cannot drift; the server still decides.

### 8.7 The workspace and the per-run checks
`model.py` runs both paths, builds the steady states, the golden rule and ρ, and computes the
per-run **checks**. Each check has a *kind*: exact identity (must be exactly right),
numerical diagnostic (must be below a limit), or information. The frontend's
`Workspace.tsx` arranges every model page (Learning Guide 12.3); `SolowResults.tsx` fills it. The route records every run in the experiment log through the shared `record_run`
helper (`api/recording.py`), which every lab now uses. When the Quant Lab's dataset profile
became the second model with per-run checks, the check schema (`ValidationCheck`) moved to
`core/schemas.py` and the table that draws the checks became the shared `ChecksTable.tsx`.
The workspace also marks results as out of date when you edit an input after a run (ARCHITECTURE
decision 11). This is the
project's rule for shared code in action: extract it when a second real example needs it,
not before.

A check's *note* is a claim too, and it must be true. An early version said "not yet
converged: the horizon is short compared with the half-life" for the default run, which is
80 years, about 6.5 half-lives, after the change. The real reason is how strict 1e-6 is: each
half-life only halves the gap, and 0.0068 is still 2^12.7 times 1e-6. The note now gives the
half-lives that have passed and the estimate for how many more are needed, and a test
simulates those extra years to check the estimate.

**Checkpoint 8:** find the line that makes the baseline and scenario go through the same
code. Why would computing the baseline with a different (but mathematically equal) formula
break the bit-identity check?

**Checkpoint 8b:** the identity check compares k and y up to year T_c, but c and i only up to
T_c − 1. Why? What would the check report for T_c = 0?

### 8.8 A reference run is not the baseline (roadmap 1.6)
Two different comparisons now exist on the Solow page, and the names keep them apart:
- **Baseline vs scenario** is *inside one run*: the same economy with and without the savings
  change. It is the policy experiment of Part 5.
- **Reference run vs this run** compares *two runs*: you pin a run, change any input (α, δ, the
  policy year…) and run again. Its curves are drawn faded under the new ones, and a table shows
  each changed input and how each summary value moved, absolutely and relatively. How that
  works, and why the table never says a change is "significant", is in Part 17 of the main
  guide. The CSV download gives both paths year by year, with the units in the headers.

**Checkpoint 8c:** you pin a run and then change only the new savings rate s₁. Which summary
values must have a change of exactly 0, and which part of the model guarantees it?

---

## Part 9 — Proofs, tests and evidence

Three different kinds of support, which SimForge never mixes up:

| Kind | What it gives | Solow examples |
|---|---|---|
| **Mathematical guarantee** | True for every accepted input, proved on paper | unique k*, monotone convergence (4.1), G_t → g monotonically (4.4), s_gold = α (6.1) |
| **Test** | Checks the code obeys the maths, for many inputs | 195 economies × 3 savings rates × 4 starts checked for monotone paths; golden rule by root-finding; bit-identity before the policy year |
| **Empirical evidence** | Held on a stated grid, not proven | rounding bounds: k* error ≤ 3.21 of 8 units, path ≤ 4.75 of 64 units (7.3) |

A test can only check finitely many cases, so it can never replace the proof. A proof says
nothing about rounding, so it can never replace the tests. Both are needed.

The full list of checks is in `SCIENTIFIC_VALIDATION.md` under `economy.solow`, and the tests
are in `backend/tests/economy/test_solow.py` (engine),
`backend/tests/economy/test_solow_checks.py` (per-run checks) and
`backend/tests/api/test_solow_api.py` (API).

---

## Part 10 — Exercises and learning plan

Try each on paper first, then check in the app. Send me your working.

### Exercise E1: one step by hand **[IB Maths]**
With the defaults and `k_1 = 1.93430`, compute `k_2` by hand using 2.3's table layout. Then
compute `G_1`. Does it fit 4.4's prediction?

### Exercise E2: the ng term **[IB Maths]**
Find a combination of n and g within the app's limits where the discrete and continuous
steady states differ by more than 1%. Predict first using 3.2, then check with the formula.

### Exercise E3: the half-life by hand **[IB Maths: logs]**
Show that `h = ln 0.5 / ln ρ` solves `ρʰ = 0.5`. Then predict how the half-life changes when
α rises from 0.3 to 0.6, with the other defaults. Check with the app.

### Exercise E4: when does the sacrifice pay off? **[IB Econ]**
In the default run, consumption falls at year 20 and only overtakes the baseline in year 42.
Change *one* parameter so the payoff comes sooner, and explain why it works.

### Exercise E5: dynamic inefficiency **[IB Econ + IB Maths]**
Start the economy at its steady state (initial capital 1) with `s₀ = 0.5`, then cut saving to
`s₁ = 0.3` = α. Predict what happens to consumption at the policy year and afterwards.
Explain why both the current and the future generations are better off.

### Exercise E6 (stretch): prove the growth result **[Beyond IB]**
Write out, in your own words, why `G_t > g` and strictly falling when the economy starts
below k*. Name both facts the proof needs.

### Exercise E7 (coding): break it on purpose
In a scratch copy (do not commit), change `effective_depreciation` to the subtraction form.
Run `uv run pytest tests/economy -q`. Which tests fail, and which still pass? Why do so many
still pass?

### A suggested learning plan
| Session | Read | Do | You're ready to move on when you can… |
|---|---|---|---|
| 1 | Parts 0-2 | Checkpoints 1-2, Exercise E1 | derive the recurrence from the four starting equations |
| 2 | Parts 3-4 | Checkpoints 3-4, Exercises E2 and E3 | derive k*, ρ and the half-life, and explain why ρ doesn't depend on s |
| 3 | Parts 5-6 | Checkpoints 5-6, Exercises E4 and E5 | explain the consumption dip and the golden rule to someone else |
| 4 | Parts 7-9 | Checkpoints 7-8, Exercises E6 and E7 | say which claims are proved, tested or only observed |

---

## Part 11 — The Keynesian multiplier

Open `/economy/multiplier`. The government raises its spending by 10 in period 5 and keeps it
there. Output does not rise by 10: it rises by 10, then 15.4, then 18.3, and settles near 21.7.
This Part explains why, with the model `economy.multiplier` v1.0.0. Everything is in **model
units**: the numbers show how a mechanism works, not what any real economy would do (the page
says so under "illustrative model output"). Symbols here: `c` is the marginal propensity to
consume out of *disposable* income (in Parts 2-6, `c` meant consumption per worker; the two never
meet); `τ` the income-tax rate; `m` the import propensity.

### 11.1 The story: money going round **[IB Econ]**
Suppose the government pays a builder 10. That 10 is someone's income. The builder spends part of
it at home, and that part becomes another person's income, who spends part of *that*, and so on.
Each round is smaller than the one before, because some of every extra unit of income **leaks
out**: it is **saved** (not spent), **taxed** (paid to the government) or **spent on imports**
(income for a foreign firm, not a domestic one).

What is left to be spent at home is a fraction `b` of the income (for the defaults, 0.54). The
rounds are `10, 10b, 10b², …`, a geometric series. Its total is `10/(1 − b)`. That is the
**multiplier**: `k = 1/(1 − b)`, here 1/0.46 = 2.17, so +10 of spending ends up as about +21.7
of output. A **leakage** is anything that stops income being re-spent at home; the bigger the
leakages, the smaller the multiplier.

### 11.2 The model, with its timing **[IB Maths]**
Time is in periods (period 0 is the starting steady state; shocks start at period 1 or later).
Spending on domestic output is the sum of four things:

`Y_t = C_t + I_t + G_t + X − M_t`  (E1)

Households spend out of **last** period's income: that is the "lag" and it is an **assumption**
(a different lag would change the build-up, not the final multiplier).

`C_t = C̄ + c[(1 − τ)Y_{t−1} − T_{t−1}]`  (E2),  `M_t = m·Y_{t−1}`  (E3)

`(1 − τ)Y − T` is disposable income: income after income tax `τY` and a fixed (lump-sum) tax `T`.
Put E2 and E3 into E1 and collect everything that does not depend on income into
`A_t = C̄ + I_t + G_t + X − c·T_{t−1}` ("autonomous spending"). Then

`Y_t = A_t + b·Y_{t−1}`,  with `b = c(1 − τ) − m`  (E4)

which is the sequence idea of Part 1.4 again: a rule that turns one value into the next. If
`A` stays fixed, the output that repeats itself (a fixed point) solves `Y = A + bY`, so

`Y* = A/(1 − b)`  (E5)

The page's inputs are limited so that `b ≥ 0` (imports cannot exceed induced spending) and
`c ≤ 0.95`, which keeps `1 − b ≥ 0.05` and the multiplier at most 20. **Labelled: proved** that
`Y*` is the only fixed point and that the gap to it shrinks by `b` each period
(`SCIENTIFIC_VALIDATION.md`, R1).

### 11.3 Round by round, with the default numbers **[IB Maths]**
Defaults: `c = 0.8`, `τ = 0.2`, `m = 0.1`, so `b = 0.8×0.8 − 0.1 = 0.54`. Baseline output
`Y* = 869.57`. A permanent +10 of government spending from period 5. The response `ΔY` is the
extra output compared with no shock, and it obeys its own version of E4:

`ΔY_t = ΔA_t + b·ΔY_{t−1}`, starting from `ΔY = 0`.

| Period | New spending `ΔA` | Carried over `b·ΔY_{t−1}` | `ΔY` |
|---|---|---|---|
| 4 | 0 | 0 | 0 |
| 5 | 10 | 0 | 10 |
| 6 | 10 | 0.54 × 10 = 5.4 | 15.4 |
| 7 | 10 | 0.54 × 15.4 = 8.316 | 18.316 |
| 8 | 10 | 0.54 × 18.316 = 9.891 | 19.891 |
| ∞ | 10 | | 10/0.46 = 21.739 |

(These values were computed by running the code; the page shows them too.) Two readings of
the same numbers. **The build-up:** the first period's effect is the **impact multiplier**, 1
for a spending change (the spending itself, no rounds yet); the effect grows towards `k`.
**The rounds:** if the spending were a **one-off** (persistence 0), the chart "rounds of
spending" shows `10, 5.4, 2.916, 1.575, 0.850, …`, each `b` times the one before; adding them
up gives `ΔY` for the permanent case. The page's "persistence" `ρ` is the share of the shock
still present next period: 0 is one-off, 1 is permanent, in between it fades.

After `n` periods the permanent gap to the long-run value is `b^n` of the original: with
`b = 0.54`, about 0.54^36 = 2.3e-10 by period 40. With `b` near 0.95, 400 periods still leave
about 1e-9. That is why the validation table reports the distance as information, not a
pass or fail.

**Checkpoint 11.A.** Without the page: for `b = 0.5`, a one-off spending of 8, what are the
first four rounds and their sum after infinitely many rounds? Why must `b < 1` for the sum
to exist?

### 11.4 Leakages and the IB formula **[IB Econ]**
The IB formula for the multiplier is `1/(MPS + MPT + MPM)`: one over the sum of the marginal
propensities to save, to be taxed and to import (the extension noted in
`docs/IB_FOUNDATIONS.md`, HL only; the app only claims the algebra below). In SimForge these are
shares of **national income** (an extra unit of income Y):

| Leakage | Share of an extra unit of income | Default |
|---|---|---|
| saved `MPS` | `(1 − c)(1 − τ)`: of what is left after tax, the part not consumed | 0.2 × 0.8 = 0.16 |
| taxed `MPT` | `τ` | 0.20 |
| imported `MPM` | `m` | 0.10 |
| **re-spent at home** | `b = c(1 − τ) − m` | 0.54 |

The four shares add to exactly 1: `MPS + MPT + MPM + b = 1` (**proved**, R2: expand
`(1 − c)(1 − τ) + τ + m + c(1 − τ) − m`). Hence `1 − b = MPS + MPT + MPM = 0.46`, and
`k = 1/(1 − b) = 1/(MPS + MPT + MPM) = 2.17`. Note the trap: `c` is a share of *disposable*
income, so `1/(1 − c)` is **not** this multiplier unless `τ = m = 0`. With `τ = m = 0`, `MPS = 1 − c`
and the formula collapses to the textbook `1/(1 − c) = 1/MPS`. With `c = 0.8` that would be 5,
more than twice the 2.17 above: taxes and imports halve the effect.

The code adds the three leakages directly instead of computing `1 − b`, because when `b` is close
to 1 the subtraction loses digits (the same lesson as `λ` in Part 7.2).

<!-- src: backend/src/simforge/economy/multiplier/simulation.py:54-56 -->
```python
def withdrawal_rate(e: MultiplierEconomy) -> float:
    """w = 1 - b = MPS + MPT + MPM, by the direct sum (no cancellation)."""
    return (1.0 - e.mpc) * (1.0 - e.tax_rate) + e.tax_rate + e.import_propensity
```

**Checkpoint 11.B.** `c = 0.9`, `τ = 0.1`, `m = 0.05`. Find MPS, MPT, MPM, `b` and `k`. Check that
the four shares add to 1. By how much does `k` change if `m` doubles, and which way?

### 11.5 Tax changes and the balanced budget **[IB Econ → IB Maths]**
A change in the lump-sum tax `ΔT` works through consumers: disposable income changes by `−ΔT`, so
spending changes by `−c·ΔT`, not by `ΔT`. Two differences from spending (the size is **proved**, R3 and R4; the lag is a model **assumption**):
- It acts **one period later** in this model (households respond to last period's income).
  A tax cut of 10 at period 5 first raises output in period 6.
- The **tax multiplier** is smaller: `ΔY* = −c·ΔT/(1 − b)`, and `−c/(1 − b) = −1.739`, against
  `+2.174` for spending. Only the share `c` of the 10 is spent; the rest is saved.

**A balanced-budget change:** raise spending by `a` and taxes by `a`. Spending adds `a`
to `A`, taxes remove `c·a`: net `(1 − c)a`, so `ΔY* = (1 − c)a/(1 − b)` (**proved**, R5). Only when
`τ = m = 0` does `1 − b = 1 − c` and the result become exactly `a`: a "balanced-budget multiplier of
1" (the Haavelmo result). With the defaults it is `0.2 × 10/0.46 = 4.35`, not 10. (**Observed:**
a run with both shocks at H = 400 gave 4.3478.) A rise of both is "balanced" only *ex ante*: the
government plans equal changes, but extra income brings extra tax receipts, see 11.6.

**Checkpoint 11.C.** Why does a tax cut of 10 add less to output than a spending rise of 10?
In what units is each multiplier, and why does the sign differ?

### 11.6 What does the spending cost? **[IB Econ]**
The page also plots the **budget balance**: `τY_t + T_t − G_t`, tax revenue minus spending (positive
is a surplus). More output means more tax revenue, so a rise in spending partly pays for itself.
Long run (permanent `ΔG = a`): `Δbalance* = τa/(1 − b) − a` (**proved**, R6). With the defaults
`0.2 × 10/0.46 − 10 = −5.65`: of the 10, about 4.35 (a share `τ/(1 − b) = 43%`) comes back as taxes
and the net cost is 5.65. (**Observed**: a run at H = 40 gave −5.652.) It is always less than the full
cost when `(1 − c)(1 − τ) + m > 0`. In the balanced-budget case of 11.5 the long-run balance
*improves* by `τ(1 − c)a/(1 − b) = 0.87`. So "balanced" there means only ex ante.

What this leaves out (so do not read it as a forecast): no interest on debt, no effect of
borrowing on interest rates (crowding out arrives with the New Keynesian model, roadmap 3.3),
and no response of private spending to expected taxes.

**Checkpoint 11.D.** If `τ = 0`, what does the formula say about the long-run balance after a
permanent rise in spending? Does that match your intuition?

### 11.7 Deviations versus differences of levels **[Beyond IB]**
Two ways to get the extra output from the shock:
1. **The difference:** run the economy twice (with and without the shock) and subtract.
2. **The deviation's own rule:** run `ΔY_t = ΔA_t + b ΔY_{t−1}` from 0, as in 11.3.

On paper they are the same (**proved**: the model is linear in the shocks, R7). In a computer
they are not. Output is about 870 and each stored number is off by up to about 870 × 1.1e-16 ≈
1e-13 (Part 7.1). A shock whose true effect is 1e-6 would be measured by the subtraction with
only about 7 correct digits (a rough estimate); the second way never subtracts, so it keeps
full precision. This is **catastrophic cancellation** again (Part 7.2). SimForge reports the
second as the response, and keeps the subtraction as a **check** (`deviation_consistency`): the two
must agree within a bound derived from the rounding model.

<!-- src: backend/src/simforge/economy/multiplier/simulation.py:91-96 -->
```python
def _recur(a: FloatArray, b: float, y0: float) -> FloatArray:
    y = np.empty_like(a)
    y[0] = y0
    for t in range(1, len(a)):
        y[t] = a[t] + b * y[t - 1]
    return y
```

<!-- src: backend/src/simforge/economy/multiplier/simulation.py:105-108 -->
```python
def simulate_deviation(e: MultiplierEconomy, shocks: Sequence[Shock], horizon: int) -> FloatArray:
    """dY_0..dY_H by dY_t = dA_t + b dY_{t-1} from dY = 0."""
    da = _delta_autonomous(e, shocks, horizon)
    return _recur(da, spending_propensity(e), float(da[0]))
```

The same function `_recur` makes the level path (`simulate_levels`, starting at `Y*`) and the
deviation (starting at 0): one recurrence, two inputs. Shocks are plain data too: a size, a
start period and a persistence, turned into a path by repeated multiplication by `ρ`
(`economy/shocks.py:27-34`), and the equations E1-E6 you read on the page are sent by the server
(`economy/equations.py`), not typed into the page.

### 11.8 What is proved, tested and observed **[Beyond IB]**
- **Proved on paper** (`SCIENTIFIC_VALIDATION.md`, `economy.multiplier`): the fixed point and its
  convergence (R1), the leakage identity (R2), the closed form of `ΔY` after a shock that fades
  by `ρ` (R3), the long-run effects (R4), the balanced-budget result (R5), the long-run budget
  (R6), adding shocks (R7).
- **Tested:** the code against *exact fractions* (the same inputs as exact rationals, so only
  the code's rounding is measured), on 44 combinations of parameters and shocks; the closed
  forms against exact iteration; **three planted mistakes** (leaving out `m`, an unlagged tax,
  a shock one period late) that the test helper must reject.
- **Per run, five checks** (the Validation table): same paths before the first effect (an exact
  identity), the steady-state residual, the response against the difference of levels, the
  identity `Y = C + I + G + X − M`, and the distance from the long-run value (information
  only). The thresholds come from counting roundings, twice the count.
- **Observed**, on one machine: with the defaults the checks sit far below their thresholds
  (for example, the difference check reads 0.023 against a limit of 2).
- **Limits.** Demand sets output (spare capacity), prices and interest rates are fixed, shocks are
  not anticipated, and the first shock only is drawn in "rounds of spending". Timing is a modelling
  choice. Output is illustrative, never a forecast.

### 11.9 Checkpoints (answers to yourself first)
1. In your own words: why is the second round smaller than the first, and what are the three
   places the missing income goes?
2. The impact multiplier of a spending shock is 1. What is it for a tax shock (the code divides
   the first effect by the shock's size), and why is it not 1? (Hint: how much of `ΔT` is spent?)
3. What would have to be true for the balanced-budget multiplier to equal exactly 1?
4. A friend says "the multiplier is 1/(1 − MPC)". What are they assuming, and what does the
   page show if they are wrong?
5. Which of the checks on the page compares the code with a closed form, and which only
   compares it with itself?

### 11.10 Exercises (no solutions printed: send me your working)
**Exercise M1: by hand [IB Maths].** With `c = 0.75`, `τ = 0.2`, `m = 0.05` find `b` and `k`; then
find `ΔY` for periods 5 to 9 after a permanent +20 of spending at period 5. Check on the page.

**Exercise M2: sum the rounds [IB Maths: series].** Show that `10 + 10b + 10b² + …` equals
`10/(1 − b)`, and for `b = 0.54` find how many rounds are needed to get within 1% of the total.
Compare with the chart.

**Exercise M3: the tax multiplier [IB Econ].** Find the tax cut that gives the same long-run `ΔY*`
as a spending rise of 10 at the defaults. What does it cost the budget in the long run, compared
with the spending rise?

**Exercise M4: a persistence experiment [IB Econ + IB Maths].** Set persistence 0.5 for a +10
spending shock. Work out `ΔY` for the first three periods by hand using the recurrence, and
explain why `ΔY` rises, peaks and falls back. Check the peak on the page.

**Exercise M5: leakages [IB Econ].** Find parameters that give a multiplier of exactly 2 and
exactly 5. For each, list MPS, MPT and MPM. Which leakage would a government find easiest to
change, and what does that do to the budget balance?

**Exercise M6 (coding): break it on purpose.** In a scratch copy (do not commit), delete the
`- e.mpc * e.lump_sum_tax` term from `_baseline_autonomous` or change the tax lag in
`_delta_autonomous`. Run `uv run pytest tests/economy -q`. Which tests fail, and which checks
on the page would notice? Which kinds of mistake would the page's checks *not* notice?

| Session | Read | Do | You're ready to move on when you can… |
|---|---|---|---|
| 1 | 11.1-11.3 | Checkpoint 11.A, Exercises M1-M2 | produce the rounds table for any `c`, `τ`, `m` |
| 2 | 11.4-11.6 | Checkpoints 11.B-11.D, Exercises M3-M5 | explain the three multipliers and the budget cost |
| 3 | 11.7-11.8 | Checkpoints 1-5 of 11.9, Exercise M6 | say which claims are proved, tested or observed |

---

## Part 12 — AD-AS: short run, long run and expectations

Open `/economy/ad-as`. The central bank raises the money supply by 5 log points in period 5 and
keeps it there. Output jumps 3.33 above potential and the price level rises 1.67; then output
falls back towards potential while prices keep rising until they have gone up the full 5. This
Part explains why, with the model `economy.ad_as` v1.0.0. Everything is in **log points** from
the starting steady state (for small changes, about percent) and in **model units**: the numbers
show how a mechanism works under stated assumptions, not what any real economy would do (the page
says so under "illustrative model output"). Symbols: `x` is the output gap (output minus
potential), `p` the price level (both 0 at the start), `η` and `κ` two slopes, `φ` a convergence
factor. Part 11 used `b` and `k` for the multiplier; they do not appear here.

### 12.1 The diagram you know **[IB Econ]**
In the standard diagram, **aggregate demand (AD)** slopes down: a higher price level lowers the real
value of money balances, so people buy less. **Short-run aggregate supply (SRAS)** slopes up:
when output is above potential, firms pay more for labour and materials and raise prices.
**Long-run aggregate supply (LRAS)** is vertical at **potential output**: in the long run
output depends on capacity, not on the price level. The short run is the time while firms' price
expectations have not caught up; the long run is when they have.

SimForge draws the same picture with the horizontal axis as the **output gap** `x` (0 is
potential) and the vertical axis the price level `p`. LRAS is the vertical line `x = 0`. A shock
shifts AD or SRAS; the economy moves along its curves in the short run, then drifts to the new
point where AD meets LRAS. The page's AD-AS diagram shows AD and SRAS before the first shock (AD₁,
SRAS₁), at the first shock (AD₂, SRAS₂) and at the horizon (AD₃, SRAS₃), named on the lines, and the
path of `(x, p)` between them. Curves that did not move share one label, such as "AD₂, AD₃".

### 12.2 The model in four lines **[IB Maths]**
Each period `t`, two equations hold **together**:

- AD (E1): `x_t = d_t + η(m_t − p_t)`. Output rises with a demand shift `d_t` (consumers,
  investors, government) and with **real money balances** `m_t − p_t` (money minus prices, both
  in logs). With `η = 1` this is the quantity equation `m + v = p + y` with `v` (velocity)
  absorbed into `d`.
- SRAS (E2): `p_t = pᵉ_t + κx_t + s_t`. Prices exceed what firms **expected** by `κ` times the
  output gap, plus a cost-push shock `s_t`.
- Expectations (E3): `pᵉ_t = p_{t−1}`. Firms expect this period's price to equal last period's.
  This is an **assumption** (naive or backward-looking expectations), not a result. It is the
  reason adjustment is gradual.
- LRAS (E4): `x = 0`.

Demand and fiscal shifts both add to `d_t` one for one (the label only records the cause; there
is no multiplier and no crowding out here, unlike Part 11 and roadmap 3.3), monetary shifts add
to `m_t` and cost-push shifts to `s_t`. A shock of size `a` and persistence `ρ` is
`a·ρ^(t−s)` from its start period `s` (E7): `ρ = 1` is permanent, `ρ = 0` is one period.

**Checkpoint 12.A.** With `η = 1`, a permanent rise of 5 in `m` and no other shock, what is
output if prices have not moved at all? Why can that not last?

### 12.3 Solving the two equations together **[IB Maths]**
Put E2 and E3 into E1. Algebra (a **proved** step, R1; `SCIENTIFIC_VALIDATION.md`) gives
`p_t` as a weighted average of last period's price and the long-run price:

`p_t = φ·p_{t−1} + (1 − φ)(m_t + d_t/η) + φ·s_t`,  with `φ = 1/(1 + ηκ)`  (E5)

`φ` is between 0 and 1: each period the remaining gap to the long-run price shrinks by the
factor `φ`, without oscillating (R2). The code computes `φ` and, for each of `x` and `p`, a
recurrence that starts from 0:

<!-- src: backend/src/simforge/economy/ad_as/simulation.py:44-46 -->
```python
def convergence_factor(e: AdAsEconomy) -> float:
    """phi = 1 / (1 + eta kappa): the share of last period's gap left after one period."""
    return 1.0 / (1.0 + e.eta * e.kappa)
```

With the defaults `η = 1`, `κ = 0.5`: `φ = 1/1.5 = 2/3`. The shock is `+5` money from period 5.
The page's numbers (computed by running the code):

| Period | Price rule `p_t = φ(p_{t−1} + κη·m)` | `p` | `x` | `π = p_t − p_{t−1}` |
|---|---|---|---|---|
| 4 | nothing yet | 0 | 0 | 0 |
| 5 | (2/3)(0 + 0.5 × 5) | 1.667 | 3.333 | 1.667 |
| 6 | (2/3)(1.667 + 2.5) | 2.778 | 2.222 | 1.111 |
| 7 | (2/3)(2.778 + 2.5) | 3.519 | 1.481 | 0.741 |
| 8 | (2/3)(3.519 + 2.5) | 4.012 | 0.988 | 0.494 |
| ∞ | | 5 | 0 | 0 |

Check the two curves in any row: AD says `x + p = 5` (`η = 1`, `m = 5`: 3.333 + 1.667 = 5);
SRAS says `p_t − p_{t−1} = κx_t`: 2.778 − 1.667 = 1.111 = 0.5 × 2.222. The output gap shrinks
by `φ` each period (3.333, 2.222 = 3.333 × 2/3, 1.481, …).

### 12.4 The impact split: how much is output, how much is price **[IB Econ]**
When AD shifts right by `D` (for demand and fiscal, `D = a`; for monetary, `D = ηa`), the
economy slides along SRAS, so **on impact** (**proved**, R4):

`output rises by φD`,   `prices rise by κφD`

The steeper SRAS is (bigger `κ`), the more of the shift lands on prices. The two textbook limits
(**proved**, R7; **tested** at the input bounds): a **flat** SRAS (`κ → 0`, the Keynesian case)
puts almost all of the shift on output; a **vertical** SRAS (`κ → ∞`, the classical case) puts
almost all on prices and none on output. At `η = 5`, `κ = 0.01` the output share is 0.952 of
`D`; at `κ = 5` it is 0.038 (`1/26`), and prices take 0.96 of `D/η`.

**Checkpoint 12.B.** For `η = 1`, `κ = 1`: what is `φ`, and how does a demand shift of 8 split
between output and prices in the first period? Which diagram limit is this closer to?

### 12.5 The long run: self-correction and money neutrality **[IB Econ]**
The long run is where AD meets LRAS (`x = 0`, E6): `p* = m + d/η`. **Proved** results of this
model (R5):

- A **permanent money rise** `Δm` raises the long-run price level by exactly `Δm` and output
  by nothing: money is **neutral**. In the table above, `p → 5` and `x → 0`.
- A **permanent demand or fiscal shift** `Δd` raises the long-run price level by `Δd/η` and leaves
  output at potential: higher prices cut real balances until the demand shift is cancelled in real terms.
- A **temporary shock** (`ρ < 1`) leaves no trace: `p` and `x` return to 0.

The page's summary shows `Δp*` (a number: 0 when every shock is temporary, labelled so). Be
careful with the claim: this is "self-correcting" **because** firms' expectations catch up with
prices (E3) and potential output is fixed. Both are assumptions. A real economy may not return
to the old potential, or may take years, which is why the roadmap plans other assumption
sets (schools of thought, roadmap 3.5) and keeps rational expectations for a later extension.

How fast? The **convergence factor** `φ` and the **adjustment half-life** `ln 2/ln(1 + ηκ)`
(the number of periods for a gap to halve, **proved** from `φ^n = ½`) describe the mechanism. At
the defaults the half-life is 1.71 periods. They are properties of how fast expectations catch up,
**not** of a particular run: a shock that persists (`ρ` near 1) keeps pushing the economy, so
the run's response decays at the slower of `φ` and `ρ`. With `ηκ = 0.001`, `φ^400 ≈ 0.67`: even
400 periods do not reach the long run, which is why the Validation table shows the distance as
information (C4), not a pass or fail.

**Checkpoint 12.C.** At the defaults, why does output return to potential even though the money
stock never returns to its old level? What would have to be different for it not to?

### 12.6 The four shifts, and stagflation **[IB Econ + IB Maths]**
| Shock | Enters through | Impact `x` | Impact `p` | Long run |
|---|---|---|---|---|
| Demand | `d_t` | `φa` | `κφa` | `Δp* = a/η` if permanent |
| Fiscal | `d_t` (same as demand) | `φa` | `κφa` | `Δp* = a/η` if permanent |
| Monetary | `m_t` | `ηφa` | `κηφa` | `Δp* = a` if permanent (neutral) |
| Cost-push | `s_t` | `−ηφa` | `φa` | back to the start (permanent refused) |

**Stagflation.** A cost-push shock (higher wages, an oil price jump) lifts prices and **lowers**
output at once: `p` up, `x` down, which no shift of AD alone can do. At the defaults, a one-off
cost-push of +5 gives `x = −3.33` and `p = +3.33` in its first period (**tested** against the
closed form), then both fade back to 0 (**proved**, R5). SimForge treats `s_t` as an
**inflation shock**: it adds to *this period's* inflation, because firms' expectation is last
period's price. A shock that persists is therefore an impulse every period it lasts, and the
total output lost is `−a/(κ(1 − ρ))` (**proved**, R6), which grows without limit as `ρ → 1`.
That is why the page **caps cost-push persistence at 0.9** and refuses 1: it keeps output's
return to potential within the horizon, and is a modelling choice, not a law.

The **cumulative output gap** is the total extra (or lost) output over the whole adjustment. For
a permanent rise in money it is `Δm/κ` (R6; 10 at the defaults), a first look at the cost of
disinflation that roadmap 3.4 will turn into a sacrifice ratio. Fiscal shifts: the multiplier of
Part 11 is *not* composed in. The size you enter is the shift of AD itself.

**Checkpoint 12.D.** Why can a demand shock not produce stagflation in this model, but a
cost-push shock can? Sketch the AD-AS diagram for each.

### 12.7 Why expectations matter **[IB Econ]**
The only reason this model has a short run is E3. If firms *knew* where prices were going,
`pᵉ_t = p*_t`, then SRAS would be `p = p* + κx` and AD would give `x(1 + ηκ) = 0`: the economy
would jump to the long run in the first period, with no output effect at all of a permanent
money rise (one line of algebra in this model; **not built or tested** in SimForge, which uses
only naive expectations). The slower the expectations adapt, the bigger and longer the real
effect of a demand or money shock. That is at the core of the debate between Keynesian and
monetarist views, which roadmap 3.5 will show side by side. For now:
**"output returns to potential" is a result of the assumption "firms expect last period's
price", not an independent fact.**

### 12.8 One recurrence for each variable **[Beyond IB]**
One might compute `p_t` by the recurrence and then output as `x_t = d_t + η(m_t − p_t)` from AD.
That subtracts two nearly equal numbers once `p_t` is close to its long-run value, and rounding
error then dominates a tiny `x_t`. So `x` has **its own contracting recurrence**, in the shock's
changes `Δe_t` (the shock's size at its start, `(ρ − 1)·e_{t−1}` after it, never the difference
of two path values):

<!-- src: backend/src/simforge/economy/ad_as/simulation.py:85-89 -->
```python
def _recur(drive: FloatArray, phi: float) -> FloatArray:
    y = np.zeros_like(drive)
    for t in range(1, len(drive)):
        y[t] = phi * (y[t - 1] + drive[t])
    return y
```

Price and gap both call `_recur`, with different "drive" series. AD and SRAS are then **checks**
(C2 and C3): the code's `x` and `p` must satisfy both equations within a derived rounding bound.
Each period is judged against its **own** bound, not one global scale (the 3.1 lesson), and the
bound includes a tiny absolute term, because in some runs (`η = κ = 5`, for example) the paths fall below the smallest ordinary float
after about 200 periods, and a bound proportional to the value would be uselessly small. In the
tests the recurrences are also compared with a separate solve that handles AD and SRAS together
in each period, in fractions: two independent computations of the same model.

The page's shock list is the same component as Part 11's, `ShockListEditor`, given different
kinds, size bounds (100 here, 10 000 there), default shock and maximum count as props.

### 12.9 What is proved, tested and observed **[Beyond IB]**
- **Proved on paper** (`SCIENTIFIC_VALIDATION.md`, `economy.ad_as`): the reduced recurrences (R1),
  monotone convergence (R2), the paths for each kind (R3), the impact split (R4), neutrality and
  the long run (R5), the cumulative gap (R6), the two limits (R7), superposition and the half-life
  formula (R8).
- **Assumptions** (not proved, not tested as true): naive expectations, the timing within a
  period, fixed potential output, fiscal equals demand, cost-push as an inflation impulse, log
  points as approximate percent.
- **Tested:** the code against *fractions* on a 61-case grid, with `φ` near 1 and near 1/26, a
  cancelling pair of shocks and a run that goes subnormal; the closed forms against iteration;
  **four planted mistakes** (η left out of `φ`, no expectation inertia, a shock one period late,
  a wrong term in the gap recurrence) the test helper must reject; the half-life against 50-digit
  decimals; the four checks on hand-made faults.
- **Per run, four checks** (the Validation table): the start is untouched before the first shock
  (an exact identity), AD holds, SRAS holds (rounding diagnostics, each period against its own
  bound), and the distance from the long run (information only).
- **Observed**, on one machine: at the defaults the AD check reads 0.061 and the SRAS check 0.021
  against a limit of 2; over the whole test grid the worst readings were 0.19 and 0.11.
- **Limits.** No interest rate or crowding out (3.3), potential output never shifts, no
  forward-looking expectations, `impact_*` use the first shock only. Output is illustrative.

### 12.10 Checkpoints (answers to yourself first)
1. In your own words: what is the difference between the short run and the long run in this model,
   and which single equation creates it?
2. State the neutrality result and the two assumptions it depends on.
3. A friend says "demand shocks always raise inflation". In which limit of `κ` is that closest to
   true, and in which is it false on impact?
4. What does the adjustment half-life *not* tell you about a run with `ρ = 0.999`?
5. Which check on the page compares the code with a closed form, and which compares the code
   with the model's own two equations? Which is information only?

### 12.11 Exercises (no solutions printed: send me your working)
**Exercise A1: by hand [IB Maths].** With `η = 1`, `κ = 1` and a permanent demand shift of +8 at
period 3, find `φ`, then `x` and `p` for periods 3 to 6 from the recurrences. Check AD and SRAS in
each period and compare with the page.

**Exercise A2: the half-life [IB Maths: logs].** For which `ηκ` is the half-life exactly one
period? What are `φ` and the first-period split for that value?

**Exercise A3: the limits [IB Econ].** Use `η = 5` and set `κ` to 0.01, then 1, then 5 with a
permanent demand shift. Describe how the impact split and the plane's picture change. Which
textbook case does each resemble, and what is each missing?

**Exercise A4: stagflation [IB Econ].** At the defaults add a one-off cost-push shock of +5 at
period 5. Describe the path of `p`, `x` and inflation. Then try persistence 0.5, and find the
total output lost using the formula `−a/(κ(1 − ρ))`; compare with the sum of `x` from the CSV download.

**Exercise A5: neutrality [IB Econ + IB Maths].** Show from E1-E3 that, with `x = 0` and `p`
constant, `p = m + d/η`. Then explain in words why a permanent rise in `m` cannot change output
in the long run here, and what you would change to make it matter.

**Exercise A6 (coding): break it on purpose.** In a scratch copy (do not commit), change
`-e.eta * path` in `gap_components` or the `(profile.persistence - 1.0)` factor. Run
`uv run pytest tests/economy/test_ad_as.py tests/economy/test_ad_as_checks.py -q`. Which tests
fail, and would the page's checks notice? Which kinds of mistake would they not notice?

| Session | Read | Do | You're ready to move on when you can… |
|---|---|---|---|
| 1 | 12.1-12.3 | Checkpoint 12.A, Exercises A1-A2 | produce the table of `x` and `p` for any `η`, `κ` |
| 2 | 12.4-12.7 | Checkpoints 12.B-12.D, Exercises A3-A5 | explain impact split, neutrality and stagflation |
| 3 | 12.8-12.9 | Checkpoints 1-5 of 12.10, Exercise A6 | say which claims are proved, assumed, tested or observed |

---

## Part 13 — The three-equation New Keynesian model: the central bank steers

Open `/economy/nk3`. Demand rises by 1 log point in period 5 and fades by 20% a period. Output
jumps 1 above potential, inflation rises 0.5, and the central bank raises the real interest rate
0.75. Next period output is back near 0.05, then it bounces to 0.35, then dips below zero, and the
swings fade over the following periods. This Part explains why, with the model `economy.nk3` v1.0.0. Everything is in
**model units**: the numbers show how a mechanism works under stated assumptions, not what any real
economy would do (the page says so under "illustrative model output"). Symbols: `x` is the output
gap (log points, about percent), `π̃` the inflation gap (inflation minus the target), `r̃` the
real-rate gap (the real interest rate minus its neutral level `r*`), `ũ` the unemployment gap, all
0 at the starting steady state. `a`, `κ`, `φ_π`, `φ_x` and `β` are the model's five sensitivities.
Part 12 used `η`, `κ` and `φ`; `κ` means the same kind of thing (how hard output pushes prices) but
`φ` does not appear here, and `φ_π` and `φ_x` are new.

### 13.1 The central bank as a thermostat **[IB Econ]**
A thermostat compares the room with a target and turns the heating up when it is too cold. A central
bank does the same with inflation and output: when inflation is above target or output above
potential, it raises the interest rate to cool demand; when below, it lowers it. Two things make
this harder than a thermostat. **A lag**: firms and households respond to the rate set *last*
period, so the bank is always acting on yesterday's information. **Expectations**: firms set prices
by looking at last period's inflation, so inflation has momentum.

The model has three equations, one per idea you know from IB Economics, and a fourth line that is a
definition:
- **IS curve (E1)**: `x_t = −a·r̃_{t−1} + d_t`. Output is high when last period's real rate was low
  (`a` is how sensitive demand is) or when a demand shift `d_t` pushes it up.
- **Phillips curve (E2, E3)**: `π̃_t = π̃_{t−1} + κ·x_t + s_t`. Inflation is last period's inflation
  (expectations are **backward-looking**, an assumption), plus `κ` times the output gap, plus a
  cost-push shock `s_t`.
- **Taylor rule (E4)**: `r̃_t = φ_π·π̃_t + φ_x·x_t + m_t`. The bank raises the real rate when
  inflation or output is high; `m_t` is a monetary shock (the bank deviating from its rule).
- **Okun's law (E5)**: `ũ_t = −x_t/β`. When output is below potential, unemployment is above its
  natural rate.

Each period they are solved **in this order**: IS (using last period's rate), Phillips, rule, Okun.
That order is the timing assumption, and it is why the response to a rate change comes one period
late. Shocks work as in Part 12: size `A`, persistence `ρ`, `A·ρ^(t−s)` from period `s`.
Demand and fiscal shocks both shift `d_t` one for one; monetary shocks shift `m_t` and so hit output
one period later; cost-push shocks add to inflation each period they last.

**Checkpoint 13.A.** In period 5 (the first period of the default shock) the rate in IS is last
period's, which is 0. What is `x_5`? Then compute `π̃_5` and `r̃_5` and compare with the page.

### 13.2 A worked example **[IB Maths]**
Defaults: `a = 1`, `κ = 0.5`, `φ_π = 0.5`, `φ_x = 0.5`, `β = 2`, and `d = 1·0.8^(t−5)` from period 5.
(`a = 1` and `κ = 0.5` are **arbitrary round numbers**, not estimates.) The page's numbers, computed by
running the code and matching the hand arithmetic:

| Period | `x_t = −r̃_{t−1} + d_t` | `π̃_t = π̃_{t−1} + 0.5x_t` | `r̃_t = 0.5π̃_t + 0.5x_t` | `ũ_t = −x_t/2` |
|---|---|---|---|---|
| 4 | 0 | 0 | 0 | 0 |
| 5 | −0 + 1 = **1** | 0 + 0.5 = **0.5** | 0.25 + 0.5 = **0.75** | −0.5 |
| 6 | −0.75 + 0.8 = **0.05** | 0.5 + 0.025 = **0.525** | 0.2625 + 0.025 = **0.2875** | −0.025 |
| 7 | −0.2875 + 0.64 = **0.3525** | 0.525 + 0.1763 = **0.7013** | 0.3506 + 0.1763 = **0.5269** | −0.1763 |
| 8 | −0.5269 + 0.512 = **−0.0149** | 0.7013 − 0.0074 = **0.6938** | 0.3469 − 0.0074 = **0.3395** | 0.0074 |

Read the story: the bank hits hard in period 5, which kills most of the demand boom in period 6
(`x = 0.05`) because the rate is still high; but the rate then falls with inflation lagging at 0.525,
so period 7 demand springs back up (0.3525). The economy **overshoots** because of the lag. The
bank is always steering by last period's picture. Inflation rises until output drops below potential (period 8), then starts to fall:
it only comes down while output is *below* potential; at period 40 it is 0.012.

### 13.3 Why `φ_π > 0` is the Taylor principle here **[IB Econ]**
Taylor's rule is usually written for the **nominal** interest rate `i`. The principle says the bank
must raise `i` by *more than one for one* with inflation, so that the **real** rate rises when
inflation rises. SimForge puts the rule on the **real** rate `r` instead (the way the
Carlin-Soskice textbook model does): `r̃ = φ_π·π̃ + …`. Under backward expectations the nominal rate
is `i = r + π`, so a one-point rise in inflation raises `i` by `1 + φ_π`. That is more than one
exactly when `φ_π > 0`. So here the Taylor principle is the simple condition **`φ_π > 0`**, and the
form's bound refuses `φ_π = 0` with "at 0 inflation never returns to target (a unit root)". If
you wrote the rule for the nominal rate, the same condition would read `φ_π > 1`: two
parameterisations of one idea.

The defaults are borrowed from Taylor's 1993 rule, whose coefficients on inflation and on the gap
are usually quoted as 1.5 and 0.5 (the real-rate form subtracts the 1 in `i = r + π`, leaving
0.5 and 0.5). **This is from standard textbook accounts, not verified against Taylor's paper in this
session**, and Taylor used quarterly data with annualised rates while this model uses abstract
periods: the numbers are borrowed, not calibrated.

**Checkpoint 13.B.** Why must a bank that keeps the *real* rate fixed when inflation rises (`φ_π =
0`) fail to bring inflation back? (Think about what the Phillips curve does to `π̃` when `x` stays
positive.)

### 13.4 Overshooting and the stability triangle **[IB Maths]**
Can the bank react too strongly? Yes. With a lag, a strong reaction over-corrects, the over-correction
needs its own correction, and the swings can grow. Take `φ_x = 0` for the simplest case. Then
`π̃` obeys `π̃_t = (1 − κaφ_π)·π̃_{t−1}` (after a shock has gone), a geometric sequence with ratio
`q = 1 − κaφ_π`:
- `0 < κaφ_π < 1`: `0 < q < 1`, inflation falls back smoothly;
- `1 < κaφ_π < 2`: `−1 < q < 0`, inflation swings above and below target with shrinking swings
  (an **overshooting** response);
- `κaφ_π > 2`: `|q| > 1`, the swings **grow**.

With `φ_x > 0` the full condition is **`0 < κ·a·φ_π < 2(1 − a·φ_x)`**, from the two eigenvalues of
the model (the numbers that give the speed and the sign of the decay; see 13.7). In the plane with
`a·φ_x` across and `κ·a·φ_π` up, this is a **triangle** with corners `(0, 0)`, `(1, 0)` and `(0, 2)`;
the page draws it with your current point. Inside, every shock fades; on or outside the edge, the
oscillation does not shrink. The code decides it in exact fractions, so the edge itself is refused:

<!-- src: backend/src/simforge/economy/nk3/simulation.py:69-72 -->
```python
def is_stable_exact(e: Nk3Economy) -> bool:
    """0 < kappa a phi_pi < 2 (1 - a phi_x) (Jury, R2), decided in rationals of the inputs."""
    a, kappa, phi_pi, phi_x = (Fraction(v) for v in (e.a, e.kappa, e.phi_pi, e.phi_x))
    return 0 < kappa * a * phi_pi < 2 * (1 - a * phi_x)
```

An unstable set is **refused** with a message giving both sides and what to lower, not drawn. Try
`φ_π = 2` at the defaults: `κaφ_π = 1` and `2(1 − aφ_x) = 1`, so you land exactly on the edge and the
server answers 422. (Showing the explosion would be a fine lesson; it is left to a later step.)

**Checkpoint 13.C.** At the defaults, the page accepts `φ_π` up to just below 2. What
bound must `φ_x` stay below (with `φ_π` left at 0.5)? Use the condition.

**On the page.** The page opens on two controls: what happens, and how tough the bank is on inflation
(this is `φ_π`). Try the slider at 0.1, 1 and 1.9 with "People spend more". Gentle: hardly any swing,
but inflation is still well above target many periods later. Tough: inflation is held down, and output
swings up and down for a long time. In the middle both die out soonest (the spectral radius is 0.97,
0.71 and 0.97). The zigzag is a delay, not a mistake in the model: the bank reacts now, spending
answers one period later, and by then the reason has partly gone. Think of a shower whose water takes
a few seconds to warm up.

**Checkpoint 13.E.** If spending reacted to the interest rate in the same period, would you still
expect a zigzag? Say why before you look at the equations.

### 13.5 The steady-state inflation gap from a fixed `r*` **[IB Econ]**
Make the demand shock **permanent** (persistence 1) and look at the dashed lines. Output returns to
potential, but inflation settles at `π̃* = 2` and the real rate at `r̃* = 1`. Why? In the long run
`x = 0`, so IS says `0 = −a·r̃* + D_p`, giving `r̃* = D_p/a = 1`: the bank must keep the real rate
1 above neutral to hold demand down against a permanent +1 shift. The rule says `r̃* = φ_π·π̃*`, so
`π̃* = r̃*/φ_π = 2`. The bank can only keep the rate that high by seeing inflation 2 points above
target: its rule links the two.

This is the **steady-state inflation gap from a fixed neutral rate**. It is **not** the
**Barro-Gordon inflation bias**, which arises when a central bank *without commitment* targets
output above potential and the public anticipates it. Here the bank wants exactly potential output;
the gap arises only because the model's `r*` does not move when demand does. A bank that knew the new
neutral rate would add a permanent monetary shift `M_p = D_p/a` to its rule and the gap would vanish,
which is what the formula `π̃* = (D_p/a − M_p)/φ_π` says (try it).

**Checkpoint 13.D.** Give `π̃*` and `r̃*` for a permanent demand shock of 3, `a = 1.5`, `φ_π = 0.5`,
and no other shock. Then give `π̃*` if you add a permanent monetary shock of 2.

### 13.6 Okun's law and the other shocks **[IB Econ]**
**Okun's law** is a regularity between output and unemployment: when output falls below potential,
unemployment rises above its natural rate. The model writes it `ũ = −x/β`. With `β = 2`, a 1-point
output gap means 0.5 points of unemployment gap, as the table shows. Okun's original estimate of the
coefficient was about 3 and 2 is a later rule of thumb; **both are from standard textbook accounts,
not verified against the original papers in this session**. It is a stylised fact, not a law of
nature; in SimForge it is one line (no check, because a one-evaluation definition cannot fail
usefully).

The shocks behave as you would expect from Part 12 with the bank now reacting:
- **Monetary** shock (+1 to `m`): the rule is tighter, so output falls one period later (`x_{s+1} =
  −a`, for a one-off shock) and inflation after.
- **Cost-push** shock: inflation rises at once and then output falls (**stagflation**) because the bank
  raises the rate; capped at persistence 0.9 as in Part 12.
- **Demand** and **fiscal** shocks behave alike (fiscal is a demand shift of the stated size here;
  the multiplier of Part 11 is not composed in).

### 13.7 Two recurrences, and what the eigenvalues say **[Beyond IB]**
Computing `x_t` from IS directly subtracts nearly equal numbers once the economy settles, as in
Part 12. So `x` and `π̃` each have their **own** recurrence, in the shock's changes `Δe` (the shock
at its start, `(ρ − 1)·e_{t−1}` after), starting from exact zeros. The gap's recurrence has two lags,
`x_t = T·x_{t−1} − D·x_{t−2} + (shock terms)`, with these coefficients:

<!-- src: backend/src/simforge/economy/nk3/simulation.py:51-55 -->
```python
def coefficients(e: Nk3Economy) -> tuple[float, float, float]:
    """(T, D, q): trace and determinant of the state matrix, and the inflation coefficient."""
    kap = (e.kappa * e.a) * e.phi_pi
    ax = e.a * e.phi_x
    return (1.0 - kap) - ax, -ax, 1.0 - kap
```

`T = 1 − κaφ_π − aφ_x` and `D = −aφ_x`. The two **eigenvalues** `λ₁`, `λ₂` are the numbers solving
`λ² = Tλ − D`. They give the ratios by which the two "modes" of the response change each
period: the larger decays like `λ₁ⁿ`, and a **negative** eigenvalue means that mode flips sign each
period (the overshoot). Because `D ≤ 0`, both are real, so the model has no cycles of its own, only
sign flips. At the defaults `T = 0.25`, `D = −0.5` and the eigenvalues are 0.843 and −0.593: the
spectral radius is 0.843 (slow decay) and one eigenvalue is negative (the bounce you saw). The
stability condition in 13.4 is exactly "both eigenvalues are inside −1 to 1".

IS and the Phillips curve are the model's own equations, so after the run they become the
**per-run checks** C2 and C3: the code's `x` and `π̃` must satisfy them within a derived rounding bound,
each period against its own bound (the 3.1 lesson). C1 checks that nothing moves before the first
shock; C4 reports the distance from the steady state (information only). When several shocks of one
kind are summed, the bound counts one extra rounding per added path (found in review). The
page's shock list is the same `ShockListEditor` as Parts 11 and 12, now with its third user.

### 13.8 What is proved, tested and observed **[Beyond IB]**
- **Proved on paper** (`SCIENTIFIC_VALIDATION.md`, `economy.nk3`): the reduction of the recurrences
  to the equations (R1), stability and the eigenvalues (R2), closed forms when `φ_x = 0` (R3), the
  steady state (R4), Cayley-Hamilton (R5), boundedness (R6), signs (R7), superposition (R8).
- **Assumptions** (not proved, not tested as true): backward-looking expectations, the timing, `r` is
  the real rate, a fixed neutral rate `r*`, linearity, fiscal equals demand, cost-push as an inflation
  impulse, abstract periods, no lower bound on the rate, and that Taylor's and Okun's coefficients
  are as the textbook accounts quote them (not checked here).
- **Tested:** the code against fractions on a 71-case grid, including a case where `T` nearly
  cancels and runs that go subnormal; the eigenvalues against 50-digit decimals; the closed forms
  against iteration; **four planted mistakes** (no policy lag, no inflation inertia, a monetary shock
  one period early, a wrong sign in the gap recurrence) that the test helper must reject; the stability
  edge, refused exactly and accepted one float step inside; the checks on hand-made faults.
- **Observed**, on one machine: at the defaults the IS check reads 0.029 and the Phillips check 0.026
  against a limit of 2; over the whole grid the worst were 0.067 and 0.056.
- **Limits.** A fixed `r*`, no lower bound on the rate, backward expectations, no cycles of its own,
  unstable sets refused rather than shown, illustrative output.

### 13.9 Checkpoints (answers to yourself first)
1. In one sentence each: what do the IS curve, the Phillips curve and the Taylor rule say?
2. Why does the response to a rate change arrive one period late, and which line of the model is
   responsible?
3. State the Taylor principle in this model, and in a nominal-rate version of it.
4. Why does the model refuse `φ_π = 2` at the defaults, and what would the page have to do to show it?
5. A friend says the permanent inflation gap after a permanent demand shift is the Barro-Gordon bias.
   What is different about the cause?
6. Which check compares the code with a model equation, which with an exact identity, and which is
   information only?

### 13.10 Exercises (no solutions printed: send me your working)
**Exercise N1: by hand [IB Maths].** With the defaults but a one-off demand shock of +2 at period 3
(`ρ = 0`), compute `x`, `π̃`, `r̃` and `ũ` for periods 3 to 6 from the four equations. Compare with the
page.

**Exercise N2: the edge [IB Maths].** Set `φ_x = 0`. For which `φ_π` is `q = 0` (inflation returns in one
step), and for which is `q = −1`? Try the value just below and just above on the page.

**Exercise N3: the steady state [IB Econ + IB Maths].** Derive `π̃*` and `r̃*` for a permanent demand
shift `D_p` and a permanent monetary shift `M_p` from `x = 0`. What `M_p` removes the inflation gap, and
what does that say about what the central bank would have to know?

**Exercise N4: Okun [IB Econ].** With `β = 3` and then `β = 2`, how much unemployment does a 2-point
output gap mean? What does the difference tell you about trusting `β` from a textbook?

**Exercise N5: stagflation and policy [IB Econ].** Add a one-off cost-push shock of +2 at period 5.
Describe `π̃`, `x`, `r̃` and `ũ`. Then raise `φ_π` towards 1.5: what happens to the output loss and to
how fast inflation returns? Which refusal do you meet if you go past 2?

**Exercise N6 (coding): break it on purpose.** In a scratch copy (do not commit), change the lag in
`gap_components` for the monetary kind, or the sign of the cost-push term. Run
`uv run pytest tests/economy/test_nk3.py tests/economy/test_nk3_checks.py -q`. Which tests fail, and
would the page's checks notice?

| Session | Read | Do | You're ready to move on when you can… |
|---|---|---|---|
| 1 | 13.1-13.3 | Checkpoints 13.A-13.B, Exercise N1 | reproduce the table of `x`, `π̃`, `r̃`, `ũ` for any defaults |
| 2 | 13.4-13.6 | Checkpoints 13.C-13.D, Exercises N2-N5 | explain overshooting, the triangle and the steady-state gap |
| 3 | 13.7-13.8 | Checkpoints 1-6 of 13.9, Exercise N6 | say which claims are proved, assumed, tested or observed |

---

## Part 14 — Shock library and impulse responses: one push, traced to the end

Open `/economy/nk3/impulse-responses`. Pick "monetary,
one-off" and press Run. The central bank raises the real rate by 1 percentage point for one
period. Next period output falls 1 below potential and inflation falls 0.5 below target; then both
swing back and forth and fade. Under the charts a line says the **sacrifice ratio is 2, which is
1/κ, proved for this preset**. This Part explains what an impulse response is, how SimForge
measures one, and why that 2 is not a coincidence. Model: `economy.nk3.impulse_responses` v1.0.0,
built on Part 13's `economy.nk3`. Same symbols as Part 13; numbers are illustrative model output.

### 14.1 What an impulse response is **[IB Econ]**
Tap a glass and listen: the sound tells you about the glass, not the tap. An **impulse response
function** (IRF) does the same for an economy: hit it with one standard shock, from rest, and trace
how each variable moves at each period afterwards. The shape (how big, how fast, does it overshoot,
how long until it settles) is a fingerprint of the model's parameters.

SimForge's library has **11 presets**: four kinds (demand, fiscal, monetary, cost-push) times three
profiles:
- **one-off**: the shock lasts one period (ρ = 0);
- **persistent**: it fades by a fraction each period (ρ = 0.5 unless you type another value, at
  most 0.95, or 0.9 for cost-push);
- **permanent**: it never fades (ρ = 1).

There is no permanent cost-push preset, because Part 13's model refuses it: it would leave output
below potential forever. Fiscal presets exist so the IB vocabulary is there, but in this model a
fiscal shock moves `d_t` in the IS curve exactly as a demand shock does, so the panel says "same
channel as demand in this model" and the two give identical responses.

**Read a permanent shock differently.** After a one-off shock everything comes back, so you ask how big the
gap got and how long half of it took to fade. After a permanent one inflation never comes back: at the
defaults it settles 2 points above target. So the page gives the biggest gap over the whole run, and the
time to get *halfway to the new level* in place of the time to halve.

### 14.2 Unit shocks and linearity **[IB Maths]**
Every preset has **size 1** (a log point for demand and fiscal, a percentage point for monetary and
cost-push) and starts at period 1. Lag `j` means "j periods after the shock starts", so lag 0 is the
period of impact. Why only size 1? Because the model is **linear**: every equation is a sum of
constants times variables. Double the shock and every response doubles; a shock of size A gives A
times these responses (I7, tested). One unit IRF therefore describes every size. Two shocks at once
give the sum of their IRFs (superposition, also tested).

Linear does not mean the *shape* is simple. Part 13's gap recurrence
`x_t = T x_{t−1} − D x_{t−2} + drive` has two eigenvalues `λ₁, λ₂`, and once the drive has ended
the response is a mix of two geometric sequences, `x_j = c₁λ₁^j + c₂λ₂^j` (I2). At the defaults
`λ₁ = 0.84307` and `λ₂ = −0.59307`: the negative one makes the sign alternate (overshooting), the
larger one sets how slowly the last of the response fades.

### 14.3 A worked example by hand **[IB Maths]**
Defaults: `a = 1`, `κ = 0.5`, `φ_π = φ_x = 0.5`, `β = 2`. Preset **demand, one-off**: `d = 1` at lag
0 and 0 afterwards. From rest:

| Lag | `x_j = −a r̃_{j−1} + d_j` | `π̃_j = π̃_{j−1} + κx_j` | `r̃_j = φ_π π̃_j + φ_x x_j` | `ũ_j = −x_j/β` |
|---|---|---|---|---|
| 0 | 0 + 1 = 1 | 0 + 0.5 = 0.5 | 0.25 + 0.5 = 0.75 | −0.5 |
| 1 | −0.75 | 0.5 − 0.375 = 0.125 | 0.0625 − 0.375 = −0.3125 | 0.375 |
| 2 | 0.3125 | 0.28125 | … | … |

The page shows 1, −0.75, 0.3125, −0.29688 for `x` at lags 0-3 (computed by the code and matching
the table). Notice the bounce: the rate rise at lag 0 hits demand at lag 1, by which time the shock
has gone, so output overshoots below zero.

### 14.4 Peak, half-life and cumulative response **[IB Econ + IB Maths]**
Three numbers summarise each IRF, all **measured within the horizon** (lags 0 to H − 1):
- **Peak:** the lag where the variable is furthest from its long-run value, and the signed value
  there. For demand, one-off, output peaks at lag 0 with 1. If two lags tie, the earlier wins.
- **Half-life:** how many lags after the peak until the variable is within half the peak distance
  **and stays there** for the rest of the horizon. For `x` above: the peak is 1, so the threshold is
  0.5; lag 1 (−0.75) is still outside, lag 2 (0.3125) is inside and so is every later lag. Half-life
  = 2 lags. "Stays there" matters: with overshooting, a variable can dip inside the band and leave
  it again. If the horizon ends first, the half-life is "—" with the reason.
- **Cumulative response:** the sum of the IRF over the horizon, in unit-periods. For output it is
  the total output gap: the area under the curve.

Beside the table is the **asymptotic half-life** `ln 2 / (−ln r)`, where `r` is the slowest decay
rate (the larger of `|λ|` and the shock's own ρ). At the defaults `r = 0.84307`, so it is
`0.6931/0.1707 ≈ 4.06` lags. This is a **formula of the parameters**, not a measurement: it says how
fast the tail shrinks in the long run, while the measured half-life also depends on the first few
lags. The two can disagree, and the panel labels them differently on purpose.

**Checkpoint 14.A.** Why can the measured half-life of `x` (2) be shorter than the asymptotic one
(4.06)? Which part of the response does each describe?

### 14.5 The sacrifice ratio **[IB Econ]**
Bringing inflation down usually costs output: firms sell less and workers lose jobs while prices
cool. The **sacrifice ratio** (SR) measures the price: output given up per point of inflation
removed. The textbook definition is about a permanent disinflation (Ball 1994, quoted from memory,
not verified here). SimForge adapts it to one shock:
- find the period `p` where inflation is highest, and the period `q` after it where inflation is
  lowest;
- SR = (output lost between them) / (inflation removed) = `(−Σ_{t=p+1}^{q} x_t) / (π̃_p − π̃_q)`.

It is shown only when a real disinflation happened: both the top and the bottom of the fraction
must be clearly bigger than rounding error. Otherwise the panel shows "—" and the reason. For
permanent demand at the defaults, inflation keeps rising to a new level (`π̃_∞ = 2`), so there is no
trough: "inflation is still rising at the horizon".

**Worked example, monetary one-off.** `π̃_0 = 0` (the highest), `x_1 = −1`, `π̃_1 = 0 + 0.5·(−1) = −0.5`
(the lowest after it). SR = `−(−1) / (0 − (−0.5)) = 1/0.5 = 2`.

### 14.6 Why SR = 1/κ: a telescoping sum **[IB Maths]**
The Phillips curve says each period's change in inflation is `κx_t + s_t`. Add it up from `p + 1`
to `q`:

`(π̃_{p+1} − π̃_p) + (π̃_{p+2} − π̃_{p+1}) + … + (π̃_q − π̃_{q−1}) = κ(x_{p+1} + … + x_q) + Σs_t`.

On the left every middle term cancels with its neighbour (like a folding telescope), leaving
`π̃_q − π̃_p`. If no cost-push shock is active after `p`, `Σs_t = 0`, so

`π̃_p − π̃_q = −κ Σ x_t`, and SR = `(−Σx_t)/(π̃_p − π̃_q) = 1/κ`.

That is a **proof**, and notice what is missing from it: `φ_π`, `φ_x` and `a` never appear. In this
model the policy rule changes **how fast** the disinflation happens and how the cost is spread over
time, but **not the total cost** per point. A flatter Phillips curve (smaller κ) means a costlier
disinflation. This is a property of an accelerationist (backward-looking) Phillips curve, not a
claim about real economies; with forward-looking expectations, credible policy can lower the cost.

The proof needs no cost-push term after `p`, so it covers every demand, fiscal and monetary preset
and one-off cost-push. **Persistent cost-push** keeps pushing prices during the window, adding
`Σs_t`, so its SR differs (about 2.38 at the defaults), and the panel does not call it 1/κ. At the
defaults SR is defined for 9 presets and equals 2 = 1/κ for 8 of them (observed, to within the last
digits of floating point).

**Checkpoint 14.B.** Without running anything, predict the SR of "demand, persistent" with κ = 0.25.
Then check it on the page. What would change if you raised `φ_π`?

### 14.7 How the code is organised **[Beyond IB]**
- `economy/nk3_irf/library.py`: the 11 presets as data, and `unit_shock(preset, persistence)`, which
  turns a preset into one `economy.nk3` shock of size 1 at period 1.
- `economy/nk3_irf/study.py`: runs the NK engine once and slices periods 1..H into lags 0..H−1; then
  the pure functions `peak`, `half_life`, `cumulative`, `sacrifice_ratio` and
  `asymptotic_half_life`.
- `economy/nk3_irf/model.py` and `schemas.py`: the request (preset, persistence only for persistent
  presets, horizon 2-400), the rounding bounds, and the response with units, equations and notes.
- The panel `Nk3ImpulsePanel.tsx` reads the library from the API, so adding a preset in Python adds
  it to the page. `economy.nk3` itself was not changed.

The study adds no new numerics: it **reuses** a tested engine and adds definitions on top. That is
why most of its tests check definitions (hand-made sequences such as `[1, −3, 3, 2]`, where `|−3| = |3|` tie and the earlier lag 1 must win) and
identities (the telescoped Phillips curve in exact fractions) rather than new solvers.

### 14.8 What is proved, tested and observed **[Beyond IB]**
- **Proved on paper** (`SCIENTIFIC_VALIDATION.md`, `economy.nk3.impulse_responses`): the IRF is the
  NK run of the unit shock (I1), the two-mode form after a one-off drive (I2), the persistent IRF as
  a convolution (I3), the telescoped Phillips curve and SR = 1/κ where it applies (I4, D5), Okun's
  link between `ũ` and `x` (I5), the steady states (I6), linearity (I7).
- **Assumptions:** everything in Part 13, plus the unit size and the peak-to-trough SR window
  (this plan's adaptation of the standard definition).
- **Tested:** the IRFs against the equations iterated in exact fractions, eigen-modes against
  50-digit decimals, the metrics on hand-made sequences with answers written by hand, planted
  mistakes (a peak one lag off, a half-life that forgets "stays below", an SR window to the horizon)
  that the tests must catch, every refusal at the API, and the panel in a real browser.
- **Observed**, on one machine: SR = 2 for 8 presets at the defaults, about 2.38 for persistent
  cost-push, `null` for permanent demand and fiscal; the asymptotic half-life 4.06 lags.
- **Limits:** one shock per study; measured metrics can jump at ties; Part 13's limits all apply.

### 14.9 Checkpoints (answers to yourself first)
1. What does "unit-normalised" mean, and why is one IRF enough for every shock size here?
2. Define peak, half-life and cumulative response in your own words. Which one needs the phrase
   "and stays there", and why?
3. Why is there no "cost-push, permanent" preset?
4. State the telescoping argument in three lines. Which parameter does SR depend on, and which do
   not appear?
5. Why does the panel refuse to call the persistent cost-push SR "1/κ"?
6. A friend says "SR = 1/κ proves monetary policy doesn't matter". What is wrong with that sentence?

### 14.10 Exercises (no solutions printed: send me your working)
**Exercise I1: by hand [IB Maths].** Extend the table of 14.3 to lag 4 for `x`, `π̃`, `r̃` and `ũ`.
Compare with the CSV from the panel.

**Exercise I2: half-life [IB Maths].** Use the monetary one-off IRF of `x` from the page. Find the
peak and the measured half-life by hand from the first eight values, then compare with the table.

**Exercise I3: telescoping [IB Maths].** Write the telescoping argument for a window `(p, q]` with a
persistent cost-push shock `s_j = ρ^j` at lag `j` and find the extra term. Does it make SR larger or smaller
than 1/κ when `s_t > 0`? Check against the page's 2.38.

**Exercise I4: flatter Phillips curve [IB Econ].** Halve κ (keep the model stable). Predict the SR,
then run "monetary, one-off". What happens to the speed of the disinflation and to its cost? Relate
this to an IB discussion of the costs of reducing inflation.

**Exercise I5: persistence [IB Econ + IB Maths].** Run "demand, persistent" for ρ = 0.2, 0.5 and 0.9.
How do the peak, half-life and asymptotic half-life change? When does the shock's own ρ, rather
than the eigenvalue, set the asymptotic rate?

**Exercise I6 (coding): break it on purpose.** In a scratch copy (do not commit), change
`half_life` in `study.py` so it stops at the first lag inside the band. Run
`uv run pytest tests/economy/test_nk3_irf.py -q`. Which tests fail, and which hand-made sequence
shows the difference?

| Session | Read | Do | You're ready to move on when you can… |
|---|---|---|---|
| 1 | 14.1-14.3 | Checkpoints 1, 3; Exercise I1 | reproduce the demand one-off table |
| 2 | 14.4-14.5 | Checkpoints 14.A, 2; Exercise I2 | measure a peak and a half-life by hand |
| 3 | 14.6-14.8 | Checkpoints 14.B, 4-6; Exercises I3-I6 | prove SR = 1/κ and say where it fails |

## Part 15 — Schools of thought: what follows if you assume this

Open `/economy/nk3/schools`. Leave "demand,
one-off" and press Compare. Three lines appear on each chart, labelled Keynesian, Monetarist and New
Classical. The blue Keynesian inflation line barely moves and then takes ages to fade; the green New
Classical one jumps to 1.5 and is almost gone within three lags. Above the charts a note says these
are **assumption sets, not verdicts**. This Part explains what the three sets are, what they can and
cannot tell you, and why the honest framing matters as much as the maths. Model:
`economy.nk3.schools` v1.0.0, built on Part 14's study. Same symbols as Parts 13-14; every number is
illustrative model output.

### 15.1 Why compare schools at all **[IB Econ]**
Macroeconomists disagree less about algebra than about **assumptions**: how sticky are prices, how
strongly does spending react to interest rates, how do people form expectations? IB groups the
debate as **Keynesian** against **Monetarist/New Classical** (the AS diagram: the Keynesian reverse-L
AS curve against the Monetarist/New Classical vertical LRAS at full employment). A clean way to see what each assumption
does is to keep one model and change only the numbers that encode it. That is all this panel does:
"if you assume this, then this follows".

It is **not** a test of which school is right. Real schools differ in theory, evidence and values;
one stylised parameter set each cannot settle that, and the page says so before any chart.

### 15.2 The three sets **[IB Econ]**
All three use Part 13's equations, the same Okun coefficient β = 2 and the **same policy rule**
(the real rate responds only to inflation: φ_π = 0.5, φ_x = 0). They differ only in two numbers:

| Set | a (how much spending reacts to the real rate) | κ (how fast prices react to the output gap) | λ = 1 − κaφ_π |
|---|---|---|---|
| Keynesian | 0.5 (small: an IS curve that is steep) | 0.2 (flat SRPC: sticky prices) | 0.95 |
| Monetarist | 1.5 (large: spending is rate-sensitive) | 0.5 (moderate) | 0.625 |
| New Classical | 1.0 (the middle value) | 1.5 (steep short-run supply: flexible prices) | 0.25 |

The values are **stylised**: chosen to display each assumption, not estimated from data. The
characterisations follow standard textbook accounts (for example Snowdon and Vane, *Modern
Macroeconomics*, 2005), from memory, not verified in this project.

Why one rule for all? Each school did have policy views (Keynesians: active, often fiscal,
stabilisation; Monetarists: a steady money-growth rule; New Classicals: credible rules). This model
has no money-growth rule and no separate fiscal lever (fiscal policy is a demand shift, Part 14), so
giving each set "its" rule would be a stand-in, and it would mix two differences into every
comparison. With one rule, **every difference you see comes from a and κ**. The policy views are
written in the table, marked "not modelled here".

### 15.3 What all three share, and the honest label on New Classical **[IB Econ]**
- **The accelerationist Phillips curve** π̃_t = π̃_{t−1} + κx_t is in every set. It has a natural
  rate and a vertical **long-run Phillips curve (LRPC)**; inflation inertia is full. So the
  "Keynesian" set is a post-1970 Keynesian, not the 1960s stable trade-off along one SRPC.
- **The whole model is New Keynesian**: a later synthesis. The schools are built inside it.
- **Expectations are backward-looking in every set.** New Classical economics assumes **rational
  expectations**, which this model does not have. So two famous New Classical claims, **policy
  ineffectiveness** and **costless credible disinflation**, are neither shown nor refuted here. The
  New Classical set's small sacrifice ratio comes from its large κ alone, not from credibility. Its
  name on the page says "flexible prices, backward-looking expectations" for that reason.

### 15.4 A worked example by hand **[IB Maths]**
With φ_x = 0 the model has one decay rate, λ = 1 − κaφ_π (Part 13). For a one-off unit demand
shock, lag 0 is the shock period:
- x_0 = 1 (the shock itself), π̃_0 = κ (the Phillips curve);
- from then on x_j = −aφ_πκλ^{j−1} and π̃_j = κλ^j.

| Lag | Keynesian x, π̃ | Monetarist x, π̃ | New Classical x, π̃ |
|---|---|---|---|
| 0 | 1, 0.2 | 1, 0.5 | 1, 1.5 |
| 1 | −0.05, 0.19 | −0.375, 0.3125 | −0.75, 0.375 |
| 2 | −0.0475, 0.1805 | −0.234375, 0.1953125 | −0.1875, 0.09375 |

Read it as an IB economist: the shock opens an **inflationary gap**; the central bank raises the
real rate; next period output falls below potential (a **recessionary gap**) while inflation comes
down. Small κ: inflation hardly reacts and returns slowly. Large κ: inflation reacts a lot and
returns fast. Try one line of the table yourself before reading the CSV.

### 15.5 What is proved about the differences **[IB Maths]**
The page only claims an ordering where it is proved; everything else is "measured in this run".
- **Sacrifice ratio = 1/κ** (Part 14.6): 5, 2 and 0.667. A flatter Phillips curve makes each point
  of disinflation cost more output. This is the cleanest school contrast in the model, and it is a
  statement about κ, not about who is right.
- **The rate channel:** a one-off monetary shock gives x_1 = −a exactly, so −0.5, −1.5 and −1. The
  Monetarist assumption (large a) makes monetary policy bite harder on output.
- **Speed is not size:** the tail of x decays like λ^j, faster for larger κa, but the total
  Σ_{j≥1}|x_j| = 1 for every set (a geometric series: aφ_πκ/(1 − λ) = 1). Faster adjustment does
  not mean less total output response after impact; it means the same total, sooner.
- **Inflation at a fixed horizon:** for demand, fiscal and monetary shocks |π̃_j| ≤ κ·Σ|x_k| (the
  telescoped Phillips curve), so a small κ caps inflation over the horizon (a bound, not a lag-by-lag ordering: at later lags a larger κ can show less inflation). It does not hold
  for cost-push shocks (they push inflation directly), nor for the permanent-demand long run, where
  π̃_∞ = 1/(aφ_π) does not depend on κ at all (4, 1.33 and 2 here).

### 15.6 Reading the comparison fairly **[IB Econ]**
Three habits for an evaluation paragraph:
1. **Attribute to assumptions, not schools.** Say "with sticky prices (small κ), inflation returns
   slowly", not "Keynesian economies are slow".
2. **Separate speed from cost.** The New Classical set adjusts fastest; the total output response
   after impact is the same for all three; the sacrifice ratio differs because κ differs.
3. **Name what the model leaves out:** rational expectations, credibility, money-growth rules,
   separate fiscal policy, different rules per school. A conclusion that needs any of these cannot
   come from this panel.

This is the IB evaluation skill in action: the conclusion is conditional on stated assumptions.

### 15.7 How the code is organised **[Beyond IB]**
- `economy/nk3_schools/sets.py`: the three sets as data (`SchoolSet`: id, name, assumes, policy
  views, parameters) and the common rule. Changing a value needs a version bump: the sets are not
  stored with a run, so replay trusts the version number.
- `economy/nk3_schools/model.py`: builds 3.4's request for each set and calls 3.4's `run` three
  times. No new numerics.
- `schemas.py`: the request is 3.4's without parameters; the persistence rule is 3.4's own
  `check_persistence`, shared so both refuse the same inputs with the same message.
- The route stores `{set id: 3.4 summary}` and replays it with 3.4's tolerance rules, each prefixed
  with its set id. `Nk3SchoolsPanel.tsx` reads the presets from the API and shows the framing note
  first.

### 15.8 What is proved, tested and observed **[Beyond IB]**
- **Proved on paper** (`SCIENTIFIC_VALIDATION.md`, `economy.nk3.schools`): the closed forms of 15.4,
  SR = 1/κ, x_1 = −a for a monetary shock, the geometric total, the inflation bound.
- **Tested:** each set's run equals a separate 3.4 run and a separate 3.3 run exactly (this is
  plumbing evidence, not science); the closed forms and identities in exact fractions; the stability
  margins; the refusals at the API; the framing in the panel and in a browser.
- **Assumptions:** the stylised values and the unverified characterisations of 15.2.
- **Observed**, on one machine: the Keynesian inflation half-life measured as 14 lags (asymptotic
  13.5); the New Classical one 1 lag (asymptotic 0.5).
- **Limits:** one set per school; one rule for all; backward-looking expectations everywhere.

### 15.9 Checkpoints (answers to yourself first)
1. Which two parameters differ between the sets, and what does each encode in words?
2. Why does the page use one policy rule for all three sets? What would go wrong with three rules?
3. Why can this model not test the policy-ineffectiveness proposition?
4. The New Classical SR is 0.667. Give the correct reason in one sentence, and one tempting wrong
   reason.
5. "The New Classical economy recovers faster, so it loses less output." Correct this sentence.

### 15.10 Exercises (no solutions printed: send me your working)
**Exercise S1: by hand [IB Maths].** Extend the table of 15.4 to lag 4 for all three sets, then
check against the CSV.

**Exercise S2: the rate channel [IB Econ].** Run "monetary, one-off". Read x at lag 1 for each set
and explain it from the IS curve in one line. Link it to the IB debate on the effectiveness of
monetary policy.

**Exercise S3: build a fourth set [IB Econ].** Type a = 0.5, κ = 1.5, φ_π = 0.5, φ_x = 0 into the NK
form above and run Impulse responses with "demand, one-off". Which school's assumptions are you now
mixing? Is the model stable (check κaφ_π < 2)?

**Exercise S4: evaluation paragraph [IB Econ].** Write 150 words on "Sticky prices make
disinflation costly" using the panel's sacrifice ratios as evidence, with one sentence on what the
model leaves out.

**Exercise S5 (coding): break it on purpose.** In a scratch copy (do not commit), change the
Monetarist κ in `sets.py` to 0.6. Run `uv run pytest tests/economy/test_nk3_schools.py
tests/api/test_golden_digests.py -q`. Which tests fail, and why does the golden digest catch it?

| Session | Read | Do | You're ready to move on when you can… |
|---|---|---|---|
| 1 | 15.1-15.3 | Checkpoints 1-3 | explain the three sets and what they leave out |
| 2 | 15.4-15.6 | Checkpoints 4-5; Exercises S1, S2, S4 | prove SR = 1/κ per set and write a conditional conclusion |
| 3 | 15.7-15.8 | Exercises S3, S5 | say what each test proves and what it does not |

## Part 16 — Monte Carlo: many random futures, one honest band

Open `/economy/nk3/monte-carlo`. Leave the defaults (one demand shock with
ρ = 0.8 and σ = 1, N = 2000 paths, 40 periods, seed 12345) and press Run. Four fan charts appear:
a shaded band that widens over the first periods and then settles, a median line near zero, five
thin grey sample paths, and two dashed lines. The table says the output gap's standard deviation
at period 40 is about 1.120 (estimate) against 1.111 (exact). This Part explains where the fan
comes from, why the estimate and the exact value differ, and what a fan chart does and does not
promise. Model: `economy.nk3.monte_carlo` v1.0.0, built on Part 13's equations. Every number is
illustrative model output.

### 16.1 Why simulate randomness at all **[IB Econ]**
Parts 13-15 hit the economy with **one** shock and traced it. Real economies are hit by small
surprises every period: a good harvest, a nervous consumer, an oil price jump. Central banks show
this uncertainty as a **fan chart** (the Bank of England's inflation fans are the famous example):
not one forecast line but a band that says "the outcome will probably lie in here". A Monte Carlo
simulation builds such a band by brute force: draw many random futures and look at how they
spread.

### 16.2 The random shock: AR(1) **[IB Maths]**
Each random shock follows e_t = ρ e_(t−1) + σ η_t, where η_t is a fresh standard normal draw each
period (mean 0, sd 1, independent of everything before). ρ is the memory (Part 14's persistence)
and σ the size of each new surprise. Starting from e_0 = 0, the variance builds up:
Var e_1 = σ², Var e_2 = σ²(1 + ρ²), and in general

Var e_t = σ²(1 + ρ² + … + ρ^(2(t−1))) = σ²(1 − ρ^(2t))/(1 − ρ²),

a geometric series (IB AA). It approaches σ²/(1 − ρ²) only as t grows; at ρ = 0.8 and σ = 1 that
limit is 2.78, but at t = 1 it is only 1. That is why the fan **widens** at first: the paths start
together at the steady state and spread out. (At ρ = 1 the variance would be tσ² and keep growing:
the panel caps ρ at 0.95.)

### 16.3 Seeds: randomness you can repeat **[Beyond IB]**
A computer's "random" numbers come from a deterministic algorithm (here PCG64) started from a
**seed**. Same seed, same numbers, same paths, every time: that is what makes a Monte Carlo run a
reproducible experiment and lets SimForge replay it. Change the seed and you get a different, equally
valid sample. The page shows the seed with every estimate; "New seed" picks one and writes it down.
The draws are made in one stated order (shock, then period, then path), and the response states
the NumPy version, because NumPy does not promise identical draws across versions.

### 16.4 Exact against estimate **[IB Maths]**
The model is linear and the draws are normal, so every gap at every period is **exactly** normal
with mean 0. Its variance can be computed without any simulation: by linearity each draw η_j
contributes σ times Part 14's impulse response g at lag t − j, so

Var x_t = σ² Σ_(ℓ=0)^(t−1) g_ℓ²,

summed over the shocks. SimForge computes the same thing with a covariance recursion
Σ_t = MΣ_(t−1)Mᵀ + BBᵀ (one subtlety: the IS curve uses **last** period's rate, so x_t needs
Σ_(t−1), not Σ_t). The tests check the two routes agree in exact fractions.

So the table has two kinds of number:
- **exact** (sd 1.111 at period 40): a property of the model, the same for every seed;
- **estimate** (sd 1.120 from 2000 paths with seed 12345): a sample statistic, which changes with
  the seed. Its typical error shrinks like 1/√N: four times the paths halves the error.

### 16.5 Pointwise bands and whole paths **[IB Econ + IB Maths]**
The dashed lines are the exact 90 % band, 0 ± 1.645 sd_t (1.645 = Φ⁻¹(0.95)). At **each** period
about 90 % of paths lie inside it (1782 of 2000 at period 40 here: 89.1 %, an estimate). But a fan
is **pointwise**. Ask instead "what share of whole paths stays inside the band at all 40
periods?" With the defaults it is only about 2.5 % (observed in this run). Each period gives a path
another chance to step outside. Reading a central bank's fan as "90 % of futures look like this"
is a common mistake.

### 16.6 Statistical checks and false alarms **[Beyond IB]**
Each run tests itself three ways at period H, on the output gap: is the sample mean close enough
to 0, is the sample variance close enough to the exact one (a χ² test), and is the count inside
the exact band close enough to 90 % of N (a binomial test)? "Close enough" is set so that a
**correct** model fails each check with probability at most 10⁻⁶. That is the honest price of testing
random output: no threshold makes false alarms impossible, so the page states the rate (at most
3 in a million runs for the three together). The automated tests go further: at fixed seeds they
show that planted mistakes (σ used as the variance, ρ^t in place of ρ^(2t), the same draws reused
on every path) **do** fail.

### 16.7 How the code is organised **[Beyond IB]**
- `economy/nk3_mc/simulation.py`: `step` (one period of the 3.3 equations, used on arrays of paths
  and on plain numbers alike), `draws` (the seeded generator), `simulate`, and `exact_sd` (the
  covariance recursion in plain Python floats).
- `economy/nk3_mc/model.py`: bands, final-period statistics with `math.fsum`, the three checks.
- Replay: the exact sd and the counts must match exactly; the drawn statistics allow 10⁻⁹ of the sd,
  an **engineering** tolerance that absorbs last-bit noise but still catches different draws.
- `Nk3MonteCarloPanel.tsx`: the inputs, the fans, the table and the checks.

### 16.8 What is proved, tested and observed **[Beyond IB]**
- **Proved:** the AR(1) variance formula; Var by the impulse response; the mean 0; the exact
  distributions behind the three checks (normal, χ², binomial).
- **Tested:** the covariance recursion against fractions; sample moments against them at fixed
  seeds, with planted mutants; reproducibility of seeds; every refusal at the API; the panel.
- **Observed:** the numbers on this page for seed 12345; whole-path coverage of about 2.5 %.
- **Limits:** Gaussian, independent shocks only; no deterministic scenario under the fan;
  pointwise bands only; everything in Part 13's limits.

### 16.9 Checkpoints (answers to yourself first)
1. Why does the fan widen at first, even though the shocks are the same size every period?
2. Which numbers in the table change when you change the seed, and which do not? Why?
3. You quadruple N. What happens to the gap between the estimated and the exact sd, roughly?
4. What does "90 % pointwise" mean, and why is whole-path coverage so much lower?
5. A check fails once in a run. Is the model wrong? What would you do next?

### 16.10 Exercises (no solutions printed: send me your working)
**Exercise M1: variance by hand [IB Maths].** For ρ = 0.8 and σ = 1, compute Var e_t for t = 1, 2,
3 and the limit. How many periods until it reaches 90 % of the limit?

**Exercise M2: the 1/√N law [IB Maths].** Run N = 400, 1600 and 6400 with the same seed. Record
|estimated sd − exact sd| at period 40 each time. Does the error roughly halve each step? Why only
roughly?

**Exercise M3: monetary noise [IB Econ].** Replace the demand shock with a monetary one. Why is the
output gap's exact sd 0 at period 1, and what does that say about the lag of monetary policy?

**Exercise M4: fan charts in the news [IB Econ].** Find a central bank fan chart. Write 100 words on
what it promises and what it does not, using 16.5.

**Exercise M5 (coding): break it on purpose.** In a scratch copy (do not commit), make `draws`
reuse the first path's numbers for every path. Run `uv run pytest tests/economy/test_nk3_mc.py -q`.
Which test catches it, and why can the mean check alone not?

| Session | Read | Do | You're ready to move on when you can… |
|---|---|---|---|
| 1 | 16.1-16.3 | Checkpoints 1-2; Exercise M1 | explain the widening fan and the role of the seed |
| 2 | 16.4-16.6 | Checkpoints 3-5; Exercises M2-M4 | separate estimates from exact values and read a fan honestly |
| 3 | 16.7-16.8 | Exercise M5 | say what each test proves and what it does not |

---

## Part 17 — Sensitivity: which assumption matters most?

Open `/economy/nk3/sensitivity`. Leave the defaults (outcome: asymptotic
half-life; shock: demand, one-off; δ = 0.1; sweep κ from 0.01 to 5 in 41 points) and press Run.
A **tornado chart** appears: horizontal bars for κ and φ_π (marked "tied"), then a, then φ_x, and
an empty row for β. Below it, a **sweep** of the half-life against κ dips to a minimum near κ = 1
and then stops at κ = 2, with the rest of the range left as gaps. This Part explains what these
pictures say, why κ and φ_π tie, why the curve has a corner, and what one-at-a-time sensitivity
can never show. Model: `economy.nk3.sensitivity` v1.0.0, built on Parts 13 and 14. Every number is
illustrative model output.

### 17.1 Why sensitivity analysis **[IB Econ]**
Every model rests on parameter values that nobody knows exactly: how strongly spending reacts to
interest rates (a), how fast prices react to a boom (κ), how hard the central bank leans (φ_π,
φ_x). A result that flips when a parameter moves a little is fragile; one that barely moves is
robust. Sensitivity analysis asks, before anyone trusts a conclusion: **which assumptions is it
leaning on?** It is the modeller's version of "evaluate" in an IB essay: not just "what does the
model say?" but "how much would that change if the assumptions were different?".

### 17.2 The tornado chart **[IB Econ]**
Take the outcome at the form's parameters (the **base**: a half-life of 4.06 periods at the
defaults). Now move **one** parameter to 0.9 and then 1.1 times its value, keeping the others
fixed, and record the outcome each time. The difference between the two is the **swing**. Do this
for all five parameters and draw each pair as a bar starting from the base value, longest at the
top: the chart looks like a tornado, hence the name. At the defaults:

| Parameter | Outcome at 0.9× | Outcome at 1.1× | Swing |
|---|---|---|---|
| κ (tied) | 4.52 | 3.68 | 0.837 |
| φ_π (tied) | 4.52 | 3.68 | 0.837 |
| a | 4.35 | 3.83 | 0.525 |
| φ_x | 3.91 | 4.21 | 0.308 |
| β | 4.06 | 4.06 | 0 |

Read it like this: the half-life depends most on κ and φ_π, less on a, and not at all on β (the
Okun coefficient only converts the output gap into unemployment, Part 13). Notice that a larger
φ_x makes the half-life **longer**: leaning on the output gap slows the return of inflation here,
a result you would not guess from words alone.

### 17.3 Why κ and φ_π tie: the blind spot of one-at-a-time **[IB Maths]**
In Part 13's equations, inflation feeds into the rate as φ_π π̃, and inflation itself is built
from κ times the output gap. Divide inflation by κ and the model only ever sees the product
c = κaφ_π. So multiplying κ by 1.1 or multiplying φ_π by 1.1 does exactly the same thing to the
output gap and to how fast shocks die out: their bars are equal (the page marks them "tied").
This holds after a demand, fiscal or monetary shock; a cost-push shock enters the Phillips curve
directly, so it breaks the tie.
This is the general lesson: **a tornado moves one parameter at a time**, so it cannot show
interactions. If two parameters only matter through their product, the chart shows two equal bars
and hides the fact that they are one lever. (The sacrifice ratio is the exception: it is 1/κ,
Part 14, so there κ alone has a bar.)

### 17.4 The sweep and its corner **[IB Maths]**
The tornado looks at small changes. The sweep moves one parameter across its whole range. For the
spectral radius (how fast shocks die out, Part 13), with T = 1 − a(κφ_π + φ_x), the exact formula is

ρ(A) = |T|/2 + √(T²/4 + aφ_x).

While T > 0, raising κ lowers T and ρ falls: shocks die faster. Once T < 0, the largest root is
negative: the economy **overshoots**, swinging past the target each period, and ρ rises again. The best κ is where T = 0:
κ* = (1 − aφ_x)/(aφ_π) = 1 at the defaults, with ρ = √(aφ_x) = 0.707 and a half-life of
ln 2/(−ln 0.707) = 2 periods. The sweep finds this numerically: the grid's lowest point is refined
between its neighbours with Brent's method (a search that narrows an interval, as in the Physics
Lab's angle sweeps) to κ = 0.9999995, half-life 2.000001. The curve has a **corner** there (the |T|), so
it has no smooth bottom to fit: Brent still works because the curve goes down then up. The
headline lesson: **a more aggressive central bank is not always a faster one.** The sweep moves κ,
but because of the tie (17.3) raising φ_π by the same factor moves c, and so ρ, in exactly the same way.

### 17.5 Gaps: where the model stops making sense **[IB Econ]**
Above κ = 2 the default economy is unstable (Part 13's condition κaφ_π < 2(1 − aφ_x)). Those
points are not errors: they are **gaps** with the reason "unstable", and the sweep never draws a
line across them. Other outcomes have their own gaps: the sacrifice ratio is undefined when there
is no clear disinflation, and a half-life with r within 10⁻⁸ of 1 is refused because rounding in r
would swamp it. In the tornado, a row whose ±δ crosses into a gap is listed **first**: falling off
the edge of the model is the biggest sensitivity of all.

### 17.6 A surprise: what cumulative output measures **[IB Maths]**
Choose "Cumulative output gap Σx". The Phillips curve says π̃_t − π̃_(t−1) = κx_t (no cost-push), so
adding these up from the start telescopes (IB AA sums):

Σ x_j (j = 0 … H−1) = π̃_(H−1)/κ.

After a temporary shock, inflation returns to 0, so the cumulative output gap tends to 0 too (about
0.00075 at the defaults): the boom is paid back by a later slump. The number does **not** measure
"output lost"; it measures the inflation still left at the horizon. The run checks this identity
at every point (check SN-C1).

### 17.7 What is proved, tested and observed
- **Proved** (on paper, in the plan): the ρ(A) formula and κ*; SR = 1/κ where Part 14 proves it;
  π̃_∞ = 1/(aφ_π) for a permanent demand shift; Σũ = −Σx/β; Σx = π̃_(H−1)/κ; the κ-φ_π tie.
- **Tested** (`backend/tests/economy/test_nk3_sens.py`): each against an independent reference
  (fractions, closed forms), with planted mistakes that must fail.
- **Per run** (the checks table): SN-C1 the closed form within an engineering rounding bound;
  SN-C2 the refined extremes stay in their interval and beat the grid; SN-C3 the base equals a
  separate run.
- **Observed**: the swings and curves at your parameters.

### 17.8 Limits
One parameter at a time (no interactions); local ±δ changes (a turning point between low and high
hides a change: the row says so); no randomness in the parameters (that would be global
sensitivity, out of scope); a work budget (`numerics/sweep.py`'s `WorkBudget`, shared with the
Physics Lab's sweeps) caps a run at 200,000 simulated periods.

### 17.9 Checkpoints (answer them yourself first)
1. Why does β have no bar for the half-life but a bar for cumulative unemployment?
2. Why are the κ and φ_π bars equal, and what would a two-parameter chart show that this cannot?
3. Explain in words why raising κ beyond κ* makes shocks die out **more slowly**.
4. Why is a gap more important than a long bar?
5. After a one-off demand shock, why is the cumulative output gap so close to zero?

### 17.10 Exercises (no solutions printed: send me your working)
**Exercise S1: the corner [IB Maths].** With a = 1, φ_π = 0.5, φ_x = 0.5, compute ρ(A) by hand at
κ = 0.5, 1 and 1.5. Sketch ρ against κ and mark the corner.

**Exercise S2: persistence hides the model [IB Econ].** Choose demand, persistent, ρ = 0.9, and the
half-life. Every bar is zero. Why? (Hint: r = max(ρ(A), ρ_shock).) What does the half-life measure
then?

**Exercise S3: tornado for policy [IB Econ].** Run the sacrifice ratio tornado. Write 100 words
for a central bank: which parameter would you most want to estimate well before a disinflation,
and why?

**Exercise S4 (coding): break it on purpose.** In a scratch copy (do not commit), make
`cumulative_unemployment` ignore β. Run `uv run pytest tests/economy/test_nk3_sens.py -q`. Which
test catches it?

| Session | Read | Do | You're ready to move on when you can… |
|---|---|---|---|
| 1 | 17.1-17.3 | Checkpoints 1-2; Exercise S3 | read a tornado and name its blind spot |
| 2 | 17.4-17.6 | Checkpoints 3-5; Exercises S1-S2 | explain the corner, the gaps and the telescoped sum |
| 3 | 17.7-17.8 | Exercise S4 | say what each check proves and what it does not |

---

## Part 18 — IB Foundations: market equilibrium and elasticity

Open `/foundations/economy/market` and press Run with the defaults. Demand is `Qd = 1000 − 50P`,
supply is `Qs = −200 + 100P`, and demand then shifts right by 300 units. The equilibrium moves
from P* = 8, Q* = 600 to P* = 10, Q* = 800. This Part is the first **IB Foundations** chapter of
this guide: it follows IB Economics 2.1-2.3 (demand, supply, equilibrium, surplus) and 2.5-2.6
(PED, YED, PES). Model: `economy.foundations.market` v1.0.0. The straight-line equations are a
SimForge modelling choice that makes every number exact; in an IB answer you usually reason
with a diagram, and the guide's own rules on which calculations are required come first.

### 18.1 Where the curves cross **[IB Econ 2.3]**
Demand slopes down (a higher price, fewer buyers); supply slopes up (a higher price, more
sellers). At most prices the two quantities differ. **Equilibrium** is the one price where they
agree: set `a − bP = c + dP` and solve, `P* = (a − c)/(b + d)`, then
`Q* = (ad + bc)/(b + d)`. For the defaults before the shift: `(1000 + 200)/150 = 8`, and
`1000 − 50 × 8 = 600`. The code does exactly this:

<!-- src: backend/src/simforge/foundations/economy/market/core.py:30-34 -->
```python
def equilibrium(a: Num, b: Num, c: Num, d: Num) -> tuple[Num, Num]:
    """(P*, Q*) where the two straight lines cross: a - bP = c + dP."""
    p = (a - c) / (b + d)
    q = (a * d + b * c) / (b + d)
    return p, q
```

A **shift** changes `a` or `c`: "demand shifts right by 300" means 300 more units are wanted at
*every* price, so `a` becomes 1300. That is different from a **movement along** the curve, which
is a change of price with `a` fixed.

**Checkpoint.** Supply shifts right (lower costs). Without calculating, what happens to P* and
Q*? Now check: `P* = (a − c)/(b + d)` has `c` with a minus sign.

### 18.2 Shortage and surplus **[IB Econ 2.3]**
Set "Examine a price above equilibrium by" to −4, so P = 6. Then `Qd = 1300 − 300 = 1000` and
`Qs = −200 + 600 = 400`: a **shortage** of 600. Only 400 units change hands, because sellers
cannot sell what they do not make; the lab calls this the **short side** of the market. A price
above P* gives a **surplus** instead. In a real market the shortage pushes the price up and the
surplus pushes it down: the lab compares the two states and does not model that path
(comparative statics).

### 18.3 Consumer and producer surplus **[IB Econ 2.3, HL]**
Consumer surplus is the area under demand and above the price: buyers who would have paid more
than P* keep the difference. On a straight line it is a triangle,
`CS = ½ × (a/b − P*) × Q*`: after the shift, `½ × (26 − 10) × 800 = 6400`. Producer surplus is
the area above supply and below P*: `½ × (10 − 2) × 800 = 3200`, where 2 is the price at which
supply starts (`−c/d`). When `c > 0` supply starts at P = 0 and the shape is a trapezium; the
lab then treats the first c units as costing nothing to make, and says so.

### 18.4 PED and why the IB formula has a direction **[IB Econ 2.5]**
`PED = %ΔQd / %ΔP`. With the defaults, the price rises 10 % from 10 to 11, quantity falls from
800 to 750 (−6.25 %), so PED = −0.625: **inelastic**. Now go back from 11 to 10: quantity rises
50/750 = 6.67 % while the price falls 9.09 %, so PED = −0.733. Same two points, two answers. The
IB formula measures each change from where you *start*, so the answer depends on the direction.
The lab shows both, plus the **midpoint** form (changes measured from the averages, the same in
both directions), which is an extension, not IB.

A surprise **[HL]**: measured from P₀, the IB formula on a straight line gives *exactly*
`−bP₀/Q₀`, however large the change. Proof: `ΔQ = −bΔP`, so
`(ΔQ/Q₀)/(ΔP/P₀) = −bP₀/Q₀`. The slope `b` is the same everywhere, but `P/Q` grows as you move
up the line, so **PED changes along a straight-line demand curve**. Near the top it is elastic,
near the bottom inelastic, and exactly in the middle, at `P = a/(2b)`, it is −1.

### 18.5 PED and total revenue **[IB Econ 2.5]**
Total revenue is `TR = P × Q`. After the 10 % rise, TR goes from 8000 to 8250: revenue rose
because demand is inelastic (quantity fell by a smaller percentage than price rose). Algebra
makes this exact: `TR₁ − TR₀ = (P₁ − P₀)(a − b(P₀ + P₁))`. The second bracket is positive exactly
when the midpoint |PED| is below 1. So a price rise raises revenue when demand is inelastic and
lowers it when demand is elastic, and revenue is largest at the unit-elastic price
`a/(2b) = 13`, where it is `a²/(4b) = 8450`. The second chart draws TR along the demand curve:
a hill with its top at 13.

### 18.6 YED and PES **[IB Econ 2.5-2.6]**
**YED** = `%ΔQd / %ΔY`. The lab assumes each extra unit of income adds `h` units of demand at
every price. With Y = 2000, h = 0.15 and a 10 % rise in income, demand rises by 30 units on 800,
so YED = 3.75 % / 10 % = 0.375: a **normal good, a necessity** (0 to 1). A negative h gives an
**inferior good** (YED < 0); YED above 1 is a **luxury**. **PES** = `%ΔQs / %ΔP`: at P = 10, a
10 % rise moves Qs from 800 to 900, so PES = 12.5 % / 10 % = 1.25, elastic.

### 18.7 How we know the numbers are right
Every formula uses only + − × ÷, so the same code runs on exact fractions in the tests
(`backend/tests/foundations/economy/test_market_core.py`), where the identities above hold with
no rounding at all, over 2000 random markets. Independent methods check the rest: SciPy's Brent
maximiser finds the top of the revenue hill, and numerical integration finds the surplus areas.
Each run shows three checks (the market clears, the IB PED equals the slope form, revenue moves as
PED says). These are **model identities**: they prove the code follows the model, not that real
markets have straight-line curves (`docs/IB_FOUNDATIONS.md`, "Model identities").

### 18.8 Exercises (no solutions)
1. Demand and supply both shift right by 200. Predict P* and Q*, then run it. Find settings where
   the price rises, falls, and stays the same.
2. Find a price change that leaves total revenue (almost) unchanged. Where is it on the line?
3. Explain in two sentences why a firm facing elastic demand loses revenue by raising its price.
4. **[HL]** Show that consumer surplus is `Q*²/(2b)`, and check it with the lab's numbers.
5. Set `h` so that the good is a luxury at the default price. What happens to YED if you raise
   the examined price, and why?

## Part 19 — IB Foundations: taxes, subsidies and price controls

Page `/foundations/economy/intervention`, model `economy.foundations.intervention` (Track A, A3).
It reuses Part 18's straight-line market and adds one government policy. Every number is a closed
form; the plan is `docs/plans/TRACK_A_A3_PLAN.md` and the evidence is in
`SCIENTIFIC_VALIDATION.md`.

### 19.1 A tax drives a wedge **[IB Econ 2.7]**
A specific tax of t per unit means the price buyers pay (Pc) and the price sellers keep (Pp)
differ by exactly t. In the diagram the supply curve moves up by t (sellers need t more to offer
the same quantity). The market settles where the new curve meets demand: that sets Pc, and
Pp = Pc − t. On the defaults (Qd = 1000 − 50P, Qs = −200 + 100P, P* = 8, Q* = 600) a tax of 3
gives Pc = 10, Pp = 7 and Q = 500.

The code solves exactly that: move one curve by t and find where the lines cross (Part 18.1).

<!-- src: backend/src/simforge/foundations/economy/intervention/model.py:271-275 -->
```python
    if side == "sellers":
        pc, q = core.equilibrium(a, b, c - d * t, d)
        return pc, pc - t, q
    pp, q = core.equilibrium(a - b * t, b, c, d)
    return pp + t, pp, q
```

**Checkpoint.** Levy the same tax on buyers instead. Before running it, predict Pc, Pp and Q.

### 19.2 Who really pays: incidence **[IB Econ 2.7, HL]**
The law says who hands the money over; the market decides who bears it. Buyers' share is
(Pc − P*)/t, here (10 − 8)/3 = 2/3. For straight lines it is d/(b + d), which equals
PES/(PES + |PED|) at the free equilibrium: **the more inelastic side bears more**. This is why
taxing goods with inelastic demand (cigarettes, fuel) raises revenue without cutting sales much,
and why most of that tax lands on buyers.

### 19.3 Welfare: who gains, who loses, what disappears **[IB Econ 2.7, HL]**
Count four groups: consumers (CS), producers (PS), the government (revenue +, spending −) and
nobody. With the tax of 3: CS falls 3600 → 2500, PS 1800 → 1250, the government gains
3 × 500 = 1500, and the total falls from 5400 to 5250. The missing 150 is the **deadweight
loss**: the 100 units no longer traded were worth more to buyers than they cost to make. It is
the triangle ½ × t × (Q* − Qt), and because Q* − Qt itself grows with t, the loss grows with
**t squared**: doubling a tax exactly quadruples its loss
(for straight lines, while the tax stays in the page's allowed range).

A subsidy is the mirror image: more is traded than buyers value at its cost
(overallocation), and the spending exceeds the gains to consumers and producers by the loss.

### 19.4 Maximum and minimum prices **[IB Econ 2.7]**
A **maximum price** below P* only matters if it binds. At a ceiling of 6, buyers want 700 but
sellers offer 400: a shortage of 300, and only 400 are traded (the short side, Part 18.2). The
loss is the triangle between demand and supply from 400 to 600. SimForge assumes the scarce units
go to the buyers who value them most; any other rationing (queues, luck) loses more.

A **minimum price** above P* creates a surplus. At a floor of 10, sellers offer 800, buyers want
500, and in this model the government buys the 300 left over for 3000. The loss has two parts:
the surplus lost on the 100 units buyers no longer consume (150), and the cost of making the 300
units the government buys, which nobody consumes (2550): 150 + 2550 = 2700. A control on the "wrong" side (a ceiling above P*) does not bind and changes
nothing; the page says so.

### 19.5 How we know the numbers are right
The tests rebuild every case from first principles in exact fractions, using a different route
to welfare (value of what is consumed minus the cost of what is produced) from the code's areas
of triangles. SciPy integrates the curves as a third route. Each run also checks itself: the loss
two ways (C1), the same outcome whichever side is taxed (C2), the share d/(b + d) (C3) and the
shortage or surplus (C4). These are model identities: they show the code follows the model, not
that real governments get these results (no admin costs, no black markets).

### 19.6 Exercises (no solutions)
1. **Calculate** the deadweight loss of a tax of 6 on the defaults, then explain why it is four
   times the loss of a tax of 3. Check on the page.
2. **Explain** why, on the defaults, consumers bear two thirds of any tax. Change one slope so
   producers bear most of it.
3. A government wants £1000 of revenue with the smallest loss. **Compare** taxing a good with
   steep demand and one with flat demand, using the page.
4. **Evaluate** a maximum price of 6 from the point of view of a consumer who still gets the good
   and one who does not.
5. **Discuss** why the floor's loss is larger than the tax's loss on the same market, though
   both raise the price buyers pay to 10.

## Part 20 — IB Foundations: the Lorenz curve and the Gini coefficient

Open `/foundations/economy/inequality` and press Run with the defaults. Five equal groups of
households (quintiles) receive 6, 11, 16, 22 and 45 % of income (made-up shares). The Gini
coefficient is 0.356 before taxes and transfers and 0.285 after a 20 % flat tax whose revenue is
handed back in equal amounts. This Part follows IB Economics 3.4 (economics of inequality and
poverty). Model: `economy.foundations.inequality` v1.0.0. Calculating the Gini is an
**extension**: the IB guide asks you to draw and interpret it, not to compute it.

### 20.1 The Lorenz curve **[IB Econ 3.4]**
Line the households up from poorest to richest. Walk along the line and keep two running totals:
the share of households passed (X) and the share of all income they hold (Y). Plot Y against X
and you have the **Lorenz curve**. If everyone earned the same, the poorest 20 % would hold 20 %
of income, the poorest 40 % would hold 40 %, and so on: the **line of perfect equality**. With
the defaults the poorest 20 % hold 6 %, the poorest 40 % hold 17 %, then 33 %, 55 % and 100 %.
The further the curve bows below the line of perfect equality, the more unequal the incomes.

### 20.2 The Gini coefficient as two areas **[IB Econ 3.4; calculating it is an extension]**
Call the area between the line of perfect equality and the curve A, and the area under the curve
B. The **Gini coefficient** is `G = A/(A + B)`. The whole triangle under the line has area ½, so
`G = 2A`: 0 means perfect equality, and values near 1 mean one group holds almost everything.
Published data often uses the **Gini index**, G × 100. With straight lines between the group
points, B is a sum of trapeziums of width 1/n, and the code does exactly that:

<!-- src: backend/src/simforge/foundations/economy/inequality/core.py:31-37 -->
```python
def gini_trapezium(cumulative: list[float]) -> float:
    """G = 1 − Σ (X_k − X_{k−1})(Y_k + Y_{k−1}) with X_k = k/n (equal widths 1/n)."""
    n = len(cumulative) - 1
    s = 0.0
    for k in range(1, n + 1):
        s += cumulative[k] + cumulative[k - 1]
    return 1.0 - s / n
```

By hand for the defaults: `Σ(Y_k + Y_{k−1}) = 0.06 + 0.23 + 0.50 + 0.88 + 1.55 = 3.22`, so
`G = 1 − 3.22/5 = 0.356`.

Two honest limits. First, with five groups the Gini can never exceed `1 − 1/5 = 0.8` (all
income in the top group): the cap comes from grouping the data, not from the economy. Second,
the method assumes everyone inside a group earns the same, so it misses inequality inside each
group: the grouped Gini is a **lower bound** on the Gini of the whole population. Ten groups
(deciles) show more of it than five.

### 20.3 A proportional tax alone changes nothing **[IB Econ 3.4, HL tax rates]**
Set "Share of revenue returned" to 0. A 20 % tax takes the same fraction of every income, so
every group's *share* is unchanged and the Gini stays at 0.356. The **average tax rate** (tax ÷
income) is 20 % for everyone and equals the **marginal** rate: that is what makes the tax
**proportional**.

### 20.4 The transfer does the redistributing **[IB Econ 3.4]**
Now hand the revenue back as an equal cash **transfer payment**. Each group pays `t·y` and
receives the same `T`. For the poorest group: it pays 1.2, receives 4, so its **net rate**,
`(tax paid − transfer received) ÷ pre-tax income`, is `(1.2 − 4)/6 = −46.7 %`: it gains. The
richest group pays 9 and receives 4: a net rate of +11.1 %. Because T is the same for everyone,
the net rate rises with income, so **the tax and the transfer together are progressive in net
terms**, though the tax on its own is proportional. The Gini falls by the factor
`(1 − t)/(1 − t + s·t)`: here `0.8/1.0`, so `0.356 × 0.8 = 0.2848`.

What the lab does *not* show: pre-tax incomes do not respond to the tax, so the equity versus
efficiency trade-off, incentives to work and the cost to government are outside the model, as
are regressive (often indirect) taxes and in-kind provision of merit goods. Those belong in your
evaluation.

### 20.5 How we know the numbers are right
Each run checks three **model identities**: the trapezium Gini equals the mean-absolute-
difference form `Σᵢ Σⱼ |yᵢ − yⱼ| / (2n²ȳ)` (a different calculation that must agree for equal
groups); the after-policy Gini equals the closed form above; and income adds up,
`Σy′ = Σy(1 − t + s·t)`. The tests (`backend/tests/foundations/economy/test_inequality_model.py`)
recompute the Gini with exact fractions on 200 random sets of shares and check the lower-bound
property by grouping 100 made-up people into 5, 10 and 20 groups.

### 20.6 Four real countries
The buttons **Norway**, **United Kingdom**, **Brazil** and **South Africa** load the real share of
each fifth of the people (World Bank, 2021 to 2024). Load two in turn and the curve slides from one
to the other. Three cautions, all useful in an evaluation:

- The shares mostly come *after* taxes and benefits, so the page's 20 % tax is one more on top.
- Some countries measure income and others measure spending. People save in good years and borrow in
  bad ones, so spending is usually spread more evenly. Comparing the two kinds is not quite fair.
- Five groups hide the gaps inside each fifth, so this Gini is a little below the published one:
  0.495 against 0.541 for South Africa.

### 20.7 Exercises (no solutions)
0. Which of the four countries has the lowest Gini? What tax rate, paid back equally, would bring
   South Africa's down to it? Predict with `(1 − t)/(1 − t + s·t)`, then check.
1. Make up quintile shares with a Gini near 0.25 and another near 0.6. Sketch both Lorenz curves
   before you run them.
2. Keep t = 0.2 and lower s from 1 to 0 in steps. Describe what happens to the Gini, and explain
   why s = 0 changes nothing.
3. Enter the deciles preset, then merge pairs of deciles into quintiles by hand and run that. Why
   is the quintile Gini smaller (or, at most, equal)?
4. **[HL]** For the defaults, find the income at which the net rate is exactly 0.
5. Evaluate: "A higher tax rate with full transfers always makes a country better off." Use the
   lab for the equity side and your own reasoning for the efficiency side.

## Part 21 — IB Foundations: externalities

Open `/foundations/economy/externalities` and press Run. The market is the one from Part 18:
`Qd = 1000 − 50P` and `Qs = −200 + 100P`, so P* = 8 and Q* = 600. Model:
`economy.foundations.externalities` v1.0.0.

### 21.1 Two costs, one market **[IB Econ 2.8]**
A factory pays for its materials. It does not pay for its smoke, which costs the neighbours $3
per unit. The seller's cost is the **marginal private cost** (MPC). Add the harm and you have the
**marginal social cost**, `MSC = MPC + 3`. The market stops where buyers' benefit meets MPC, at
600. Everyone together does best where benefit meets MSC. Between those two quantities each extra
unit costs society more than it is worth.

How far apart are they? A gap of $1 between what buyers pay and sellers get moves the quantity by
`k = bd/(b + d) = 50·100/150 = 33.3` units (the same k as for a tax in Part 19), so $3 moves it by
100. The best quantity is **500**.

### 21.2 The loss is a triangle **[IB Econ 2.8, HL]**
At Q = 600 the last unit costs society $3 too much; at 500 the gap is 0. The **welfare loss** is
`½ × 3 × 100 = $150`. A good that *helps* others is the mirror image: benefit to everyone lies
above benefit to buyers, the market makes too little, and the best quantity is 700.

### 21.3 Policies **[IB Econ 2.8]**
- **Tax.** A tax equal to the harm makes sellers feel it, and the market moves to 500 by itself.
  A tax of $6 overshoots to 400 and loses exactly as much as no tax at all.
- **Subsidy.** The mirror image, for goods that help others.
- **Tradable permits or a legal limit.** Fix the quantity and let the permit find its price. With
  500 permits each is worth $3: the same outcome as the tax, reached from the other side.

**Checkpoint:** why does the $6 tax waste as much as doing nothing? (Compare the two distances
from 500.)

### 21.4 Exercises (no solutions)
1. Change the harm to $6. Predict the best quantity and the loss before you run it.
2. The government can only guess the harm. Is a guess of $4 better or worse than no tax when the
   true value is $3?
3. **[HL]** Show that doubling the harm makes the welfare loss four times as big.

## Part 22 — IB Foundations: the AD-AS diagram

`/foundations/economy/ad-as`, model `economy.foundations.ad_as` v1.0.0. This page compares two
equilibria. The Economics lab's AD-AS page (Part 12) follows the economy through time.

### 22.1 Demand for everything **[IB Econ 3.2]**
**Aggregate demand** is all spending: `AD = C + I + G + (X − M)`. The defaults add up to 730 at a
price level of 100. At a lower price level more is bought: here 5 more for each index point.

### 22.2 Two views of supply **[IB Econ 3.2]**
**Keynesian.** With idle workers firms can make more at the same price: the curve is flat. Close to
full employment good workers and parts run short: it climbs. At full employment nothing more can
be made: it is upright. The code is a choice between those three parts:

<!-- src: backend/src/simforge/foundations/economy/ad_as/core.py:38-47 -->
```python
    floor = BASE - RISE + kappa
    start = potential - SPAN
    flat = spending(total, alpha, floor)
    if flat <= start:
        return floor, flat, "spare"
    if spending(total, alpha, BASE + kappa) >= potential:
        return long_run_price(total, alpha, potential), potential, "full"
    slope = alpha * RISE / SPAN
    output = (flat + slope * start) / (1 + slope)
    return floor + (output - start) * RISE / SPAN, output, "bottleneck"
```

By hand: at the flat level 80, spending is `730 + 5 × 20 = 830`. That is below 900, where the climb
starts, so the economy sits on the flat part. $50 billion more spending gives 880 at the same prices.

**Neoclassical.** Short-run supply slopes up because wages lag behind prices. Once wages catch up,
output returns to **potential output** (1000), whatever demand is. The same $50 billion now moves
the price level from 82 to 85.3 and output from 820 to 853 at first, and only prices in the end.

So the answer to "does spending bring output or prices?" is: it depends on how much spare capacity
there is, and on how long you wait. That is the argument between the two schools in one picture.

### 22.3 Supply shocks **[IB Econ 3.2]**
Set every spending change to 0 and raise firms' costs by 10. Output falls *and* prices rise
(stagflation). No shift of AD can fix both at once.

**Checkpoint:** on the Keynesian curve at full employment, a rise in costs of 5 changes nothing.
Why? (What is setting the price level there?)

### 22.4 Exercises (no solutions)
1. How much extra government spending takes the Keynesian economy exactly to 900?
2. Find a change that raises output *and* lowers prices.
3. The numbers here are made up. Which conclusions would survive different numbers?

## Part 23 — IB Foundations: exchange rates

`/foundations/economy/exchange-rate`, model `economy.foundations.exchange_rate` v1.0.0.

### 23.1 A currency has a price **[IB Econ 4.5]**
The rate is the price of one pound in dollars. Americans who want British goods or British savings
**demand** pounds. People in Britain who want American things **supply** them. The two lines cross
at $1.25. If £128 million more is wanted each day, the rate rises by `128/(800 + 480) = 0.10` to
$1.35. The pound **appreciates**.

### 23.2 What it does to prices **[IB Econ 4.5]**
A £20 good cost an American `20 × 1.25 = $25`; now it costs $27. A $50 good cost `50/1.25 = £40` in
Britain; now it costs £37.04. Exports get dearer abroad and imports cheaper at home.

A trap: the pound rose by 8%, but the dollar did not fall by 8%. It fell by `1 − 1/1.08 = 7.4%`,
because the two percentages start from different bases.

### 23.3 Fixing the rate **[IB Econ 4.5, HL]**
To hold $1.25 the central bank must meet the extra £128 million itself. It sells pounds and
collects $160 million a day in **reserves**. In the other direction it pays out dollars, and
reserves can run out. That is why a weak fixed currency is the one that gets into trouble.

**Checkpoint:** UK interest rates rise. Which line moves, and which way?

### 23.4 Exercises (no solutions)
1. British tourists rush to New York. Predict the rate for an extra £128 million offered.
2. A British firm imports parts and exports the finished good. Is a strong pound good for it?

## Part 24 — IB Foundations: trade and protection

`/foundations/economy/trade`, model `economy.foundations.trade` v1.0.0, on the same home market.

### 24.1 Opening the border **[IB Econ 4.1]**
At home alone, P = 8. The world sells at 5. Buyers now take 750, home firms make only 300, and 450
are imported. Buyers gain $2025, firms lose $1350, and the country gains the difference, $675. It
gains, but not everyone in it does.

### 24.2 Three ways to protect **[IB Econ 4.2; amounts HL]**
| Policy | Buyers | Home firms | Government | Foreign sellers | Country |
|---|---|---|---|---|---|
| $1 tariff | −725 | +350 | +300 | 0 | −75 |
| Quota of 150 | −1400 | +800 | 0 | +300 | −600 |
| $1 subsidy | 0 | +350 | −400 | 0 | −50 |

Read each row across: the last column is what is left. The tariff wastes two triangles: units
people no longer buy ($25) and units made at home for more than they cost abroad ($50). The subsidy
wastes only the second, because the price buyers pay does not move. A quota also hands the higher
price to foreign sellers (**quota rent**).

**Checkpoint:** which quota gives the same price as the $1 tariff, and who is worse off under it?

### 24.3 Exercises (no solutions)
1. Raise the world price to 10. Who wants free trade now?
2. **[HL]** At what tariff do imports stop? What does the government collect just below it?
3. The model leaves out jobs and new industries. Use one of them to argue for a tariff, then
   against it.

## Part 25 — IB Foundations: measuring GDP and inflation

`/foundations/economy/gdp`, model `economy.foundations.gdp` v1.0.0.

### 25.1 Peeling a number **[IB Econ 3.1]**
GDP rose from $500 billion to $530 billion: 6%. Prices rose 4%, so in year 1 prices the country
made `530/1.04 = 509.6`: 1.9% more. The population rose 3%, so **real GDP per person** went from
$10,000 to $9895. A country can grow while its average person has less.

Growth rates multiply; they do not subtract: `1.06 = 1.04 × 1.03 × 0.9895`. Each run checks that.
**GNI** adds the income residents earn abroad and takes away what foreigners earn here.

### 25.2 Building an inflation rate **[IB Econ 3.3, HL]**
A **weighted price index** counts each price rise by its share of spending. Housing takes 35% of
the budget and rises 5%, so it adds 1.75 points. Add up all four and inflation is 3.95%.

**Checkpoint:** petrol doubles in price. What else do you need to know before you can say what that
does to inflation?

### 25.3 Exercises (no solutions)
1. Find the GDP growth that leaves the average person exactly as well off as before.
2. Poor households spend a larger share on food. What does one national index hide from them?

### How we know the numbers in Parts 21-25 are right
Every formula is worked by hand for the defaults in
`backend/tests/foundations/economy/test_kit_economy.py`, and compared with exact fractions, a sum of
thin slices or a search along the curves on hundreds of random markets. Each run repeats two or
three such checks and shows them. All of this proves the arithmetic of the *model*. None of it is
evidence that a real market behaves this way.

## Part 26 — IB Foundations: percentage taxes, a minimum wage and tax bands

### 26.1 A tax that grows with the price
**Intuition.** A tax of $3 per unit lifts the supply curve by the same distance everywhere. A tax of 40%
takes little from a cheap good and a lot from an expensive one, so the new curve is steeper and turns away
from the old one.

The tax r is a share of the price sellers keep, Pp. Buyers pay `Pc = (1 + r)Pp`. Put that into demand and set
it equal to supply:

`a − b(1 + r)Pp = c + dPp`, so `Pp = (a − c)/(b(1 + r) + d)`.

With the starting market and 100%: `Pp = 1200/(100 + 100) = 6`, so buyers pay 12 and 400 units are sold.
Now look at the tax per unit: 12 − 6 = 6. A fixed tax of $6 gives exactly the same prices. Each run checks
this by solving that fixed tax separately. The two taxes differ only when the market moves: if demand
rises, the fixed tax stays at $6 and the percentage takes more.

### 26.2 A minimum wage is a price floor nobody pays for
In this lab's minimum price the government buys the surplus. In a job market nobody does. The "good" is
labour, employers are the buyers and the surplus is people who want a job at that wage and cannot find one.

At a wage of 10, employers want 500 workers and 800 people want a job, so 300 go without. The 500 hired earn
2 more each, but workers as a group gain only 950: the first 500 gain 1000 between them, and the 100 who
lost their jobs give up 50.

That is the **best case**, because the model gives the jobs to the people willing to work for least. It also
assumes many employers. One large employer that sets wages (a monopsony) can behave very differently, and
real studies disagree about how many jobs a minimum wage costs. The page shows a model, not that evidence.

### 26.3 Average and marginal tax rates
With tax bands, each rate applies only to the part of an income inside its band.

<!-- src: backend/src/simforge/foundations/economy/inequality/core.py:57-63 -->
```python
def band_tax(y: float, t: float, allowance: float, higher_from: float, higher: float) -> float:
    """Tax with bands: nothing up to the allowance, then t, then the higher rate on the rest."""
    if y <= allowance:
        return 0.0
    if y <= higher_from:
        return t * (y - allowance)
    return t * (higher_from - allowance) + higher * (y - higher_from)
```

Take the richest group, with an income of 45: nothing on the first 10, 20% of the next 15 (3) and 40% of the
last 20 (8). It pays 11. Its **marginal** rate is 40%, the tax on one more unit. Its **average** rate is
11/45 = 24.4%. A common mistake is to say that moving into a higher band taxes everything at the higher rate.

The average rate rises with income, which is what "progressive" means. So bands narrow the gap even when
none of the money is paid back, which one rate for everyone never does.

### 26.4 Two new graphs on the market page
**Surplus** shades what buyers and sellers gain at the equilibrium. **Elasticity** colours the demand line:
above its middle |PED| is more than 1, below it less than 1. The slope is the same all the way down, but the
same $1 is a large percentage of a low price and a small one of a high price.

> **Checkpoint 26.** A government doubles a percentage tax from 40% to 80%. Does the tax per unit double?
> Decide first, using what happens to the price sellers keep.

### Exercises (no solutions)
1. Find the fixed tax that matches a 40% tax in the starting market, by hand, then check it.
2. Set a wage of 12, then make demand for labour less sensitive to it (b = 20). Do more or fewer people lose out? Why?
3. Set the tax bands so that every group pays the same average rate. What do you have to do to the tax-free
   income?

---

## Part 27 — IB Foundations: monetary policy

`/foundations/economy/monetary-policy`, model `economy.foundations.monetary_policy` v1.0.0.

### 27.1 One price that moves the others **[IB 3.5]**
The interest rate is the price of borrowing. When the central bank cuts it, loans get cheaper and saving
pays less. Households buy more on credit (C) and firms build more (I). Both are part of aggregate demand,
so AD shifts right. The page starts with a **recessionary gap**: output of $935 billion where the economy
could make $1000 billion. A cut from 5% to 4% adds $20 billion of consumption and $30 billion of
investment.

### 27.2 Why output rises by less **[IB 3.2, 3.5]**
AD moves $50 billion to the right, but output rises by only $25 billion. On the sloping part of the
Keynesian curve some firms are already short of workers, so part of the extra spending goes into prices:
87 to 92. On the flat part all of it would become output; on the vertical part, none.

- A rate cut is **expansionary**; it closes a recessionary gap at 2.4% here.
- A rate rise is **contractionary**; it fights inflation when output is above its potential.

### 27.3 The real interest rate **[IB 3.5]**
If a loan costs 4% and prices rise by 2%, the money you pay back is worth 2% less. The loan really costs
about 2%: `real rate = nominal rate − expected inflation`. This is itself an approximation. The exact form
is `(1.04/1.02) − 1 = 1.96%`.

### 27.4 Where it runs out **[IB 3.5]**
Set the rate to 0 and try to cut again: nothing happens. Or set "How much people react" to 0: loans are
cheap and nobody wants one. These are the two limits to name in an evaluation. In both cases many
economists turn to fiscal policy (the Multiplier page).

### 27.5 The money market **[IB 3.5, HL]**
A central bank can also change the supply of money and let the rate follow. People hold more money when the
rate is low, because holding it costs less interest. So money demand slopes down, supply is a vertical line,
and the rate is where they meet. $20 billion of extra money gives the same cut as before.

**Checkpoint:** which of the two graphs shows the cause and which the effect?

### 27.6 Exercises (no solutions)
- **E27.1** Halve the reaction. What rate would close the gap now?
- **E27.2** Start with spending of $1100 billion and the neoclassical curve. What should the bank do?
- **E27.3** Name one effect of a rate cut that this page leaves out. (Hint: Part 23.)

## Part 28 — IB Foundations: shared resources

`/foundations/economy/commons`, model `economy.foundations.commons` v1.0.0.

### 28.1 Two properties **[IB 2.8]**
A fish in the open sea is **rivalrous** (if you catch it, I can't) and **non-excludable** (nobody can keep
you out). That makes the sea a **common pool resource**. A park with a gate is excludable, and a street
lamp is not rivalrous, so neither has this problem.

### 28.2 Why too many boats come **[IB 2.8]**
One more boat catches fish, and leaves fewer for all the others. The owner sees the first effect and not
the second, a **negative externality**. So boats keep coming while a boat still earns something. On the page
a boat catches 1% of the fish a year. At 400 t that is 4 t, worth $8000, exactly what a boat costs. There it
stops: 24 boats, 400 t left and nobody earns more than elsewhere.

With 12 boats 700 t would stay. Each boat then catches 7 t, and together they earn $72,000 more than they
cost. Fewer boats catch 84 t instead of 96 t, but at half the cost.

### 28.3 How fish grow back
Few fish have few young. A full sea has no room for more. In between, the stock grows fastest. The
simplest formula for that is `growth = g × S × (1 − S/K)`, and the stock settles where growth equals the
catch:

<!-- src: backend/src/simforge/foundations/economy/commons/model.py:84-91 -->
```python
    def outcome(boats: float) -> Outcome:
        fish = k * (1 - q * boats / g)
        return Outcome(
            boats=boats,
            fish=fish,
            catch=q * boats * fish,
            surplus=boats * (earns * fish - r.boat_cost),
        )
```

The curve of revenue against boats bends down because of this: beyond 20 boats, more boats catch *less*.

### 28.4 Rules **[IB 2.8]**
- **Licences** set the number directly. With 30 licences nothing changes, since only 24 boats would come.
- **A tax** makes each boat pay for the harm it does. The right one is $6000: what a boat still earns
  above its cost when there are 12. Fishers end up with nothing extra; the government has the money.

Both work here because the page knows the sea. A real government has to estimate it, and must also catch
those who break the rule. Elinor Ostrom showed that villages often manage shared resources well with rules
of their own.

**Checkpoint:** why do cheaper boats not make the fishers richer in the end?

### 28.5 Exercises (no solutions)
- **EE28.1** The price of fish doubles. Work out how many fish are left with free entry, then check it.
- **EE28.2** The Fish tab dips below 400 t before it settles. Explain that with the boats that came early.

## Part 29 — IB Foundations: the Phillips curve

`/foundations/economy/phillips`, model `economy.foundations.phillips` v1.0.0. All of it is HL.

### 29.1 The short run **[IB 3.3, HL]**
When spending rises, firms look for workers. Unemployment falls, and wages and prices rise faster than
people expected. So in the short run there is a trade: 3% unemployment instead of 5%, for 4% inflation
instead of 2%. That is a move **along** the short-run curve (A to B).

### 29.2 The long run **[IB 3.3, HL]**
Workers signed their contracts expecting 2%. Next time they expect 4% and ask for more. The whole
short-run curve **shifts** up, and unemployment goes back to its **natural rate** (B to C). The long-run
curve is a vertical line there. In a formula: `π = πe − b(u − uₙ)`. If inflation equals what people expect,
`π = πe`, then `u` must equal `uₙ`.

The tab "Keep it there" shows what holding unemployment at 3% takes: a new surprise every year, so 2, 4, 6, 8%
and so on.

### 29.3 Dearer production **[IB 3.3, HL]**
If oil gets dearer, the curve shifts up at once and there is no trade to make: unemployment and inflation both
rise. That is **stagflation**. More spending would bring the jobs back at the price of even more inflation.

### 29.4 What this page leaves out
Real data are a cloud, not a line, and the cloud moves. How fast expectations follow is a guess here (one
step). If people saw the policy coming, B might never happen. The New Keynesian pages of the Economy lab
model expectations properly.

**Checkpoint:** which curve moves when people expect more inflation, and which never moves on this page?

### 29.5 Exercises (no solutions)
- **EE29.1** Inflation is 10% and expected. How much extra unemployment, and for how long, brings it to 4%?
- **EE29.2** Draw the same story in an AD-AS diagram with an upward-sloping SRAS.

## Part 30 — IB Foundations: fiscal policy

`/foundations/economy/fiscal-policy`, model `economy.foundations.fiscal_policy` v1.0.0. The economy is the one of the
AD-AS page.

### 30.1 A government in a slump **[IB 3.6]**
The economy makes $935 billion a year and could make $1000 billion. The missing 65 is a **recessionary gap**: people
and machines have nothing to do. The government can fill it by buying more itself, or by taxing less so that
others buy more. Both are **expansionary** and move aggregate demand to the right. Against inflation it does the
opposite.

Spend $40 billion more and output rises by only $20 billion. The other half went into higher prices, because on
the sloping part of the supply curve firms can make more only at higher cost.

### 30.2 Spending beats a tax cut **[IB 3.6]**
A new school is $40 billion of demand straight away. Of a tax cut, households save a part and spend a part on
imports, so less reaches firms at home: $26.7 billion with the page's numbers.

<!-- src: backend/src/simforge/foundations/economy/fiscal_policy/model.py:151-153 -->
```python
    n = SHOWN_ROUNDS if r.rounds == "all" else 1
    each = [first * (1 - leak) ** i for i in range(n)]
    running = [sum(each[: i + 1]) for i in range(n)]
```

### 30.3 Money that is spent again **[IB 3.6, HL]**
What the builders earn, they spend too, minus what leaks out: saving, tax and imports. If half leaks away, the rounds
are 40, 20, 10, 5 ... and add up to 80. That is the **multiplier**, `1/(MPS + MPT + MPM)`. In the code `each` holds
the rounds and `leak` is the sum of the three shares. Below them the multiplier is used directly, so the answer does
not depend on how many rounds are drawn.

### 30.4 What it costs **[IB 3.6, HL]**
The budget goes from a deficit of 10 to one of 45, not 50: people earn more, so they pay more tax. To borrow, the
government competes with firms for loans. Interest rates rise and firms invest less: **crowding out**. At 100% the
policy moves nothing.

**Checkpoint:** the government spends 30 more and also taxes 30 more. Why does demand still rise?

### 30.5 Exercises (no solutions)
- **EE30.1** Saving 10%, tax 25% and imports 15%: find the multiplier. What is it for a country that imports 40%?
- **EE30.2** Use it to find the extra spending that closes the gap, then check it. (AD has to rise by $130 billion.)

## Part 31 — IB Foundations: market power

`/foundations/economy/market-power`, model `economy.foundations.market_power` v1.0.0. All of it is HL.

### 31.1 One more unit **[IB 2.11, HL]**
A monopoly must lower its price to sell one more, and it lowers it for **all** units. So **marginal revenue** falls
faster than the price: `P = 20 − 0.12Q`, but `MR = 20 − 0.24Q`. As long as the next unit brings in more than it costs,
making it adds profit. The firm stops where `MR = MC`: 50 units. Buyers will pay $14 for that many.

<!-- src: backend/src/simforge/foundations/economy/market_power/model.py:106-107 -->
```python
        quantity = (a - c) / (2 * (b + d))
        price = a - b * quantity
```

### 31.2 Who pays **[IB 2.11, HL]**
The 51st unit would cost about $8 and somebody would pay almost $14 for it. It isn't made, because selling it would
push down the price of the other 50. All those missing trades, up to 80 units where demand meets `MC`, are the
**welfare loss**: a triangle of $90 a day.

Raise the fixed costs and nothing changes but the profit. They are the same at every output, so they can't change
which output is best.

### 31.3 Other markets **[IB 2.11, HL]**
- **Perfect competition:** thousands of farms sell the same wheat. Each takes the price as it is, so `MR = P` and it
  produces where `P = MC`. Profit draws in new farms until it is gone. Then `P` is the lowest average cost.
- **Monopolistic competition:** cafés that each differ a little. One has some power over its price, but rivals take
  buyers away until its demand curve just touches `AC`. The profit is normal, and there is still a small welfare loss.

### 31.4 A price limit
Set at $10.40 it makes the monopoly choose 80 units, because every unit then sells for the same price. Lower than that,
the last units cost more than they bring in: the firm makes fewer and there is a shortage.

The page has no **oligopoly**. There the best choice depends on what a few rivals do, which needs a payoff matrix.

**Checkpoint:** why is a monopoly's price always on the elastic part of its demand curve?

### 31.5 Exercises (no solutions)
- **EE31.1** With `P = 30 − 0.1Q` and `MC = 6 + 0.1Q`, find the monopoly's output, its price and the welfare loss.
- **EE31.2** Find the fixed costs at which the default monopoly makes only normal profit.

## Appendix — Symbol table

| Symbol | Meaning | Units | Code name |
|---|---|---|---|
| `t` | year | year | `years`, `t` |
| `K`, `L`, `A` | capital, workers, technology | model units | — |
| `k` | capital per effective worker `K/(AL)` | model units | `capital`, `k` |
| `y` | output per effective worker `k^α` | per year | `output` |
| `c`, `i` | consumption and investment per effective worker | per year | `consumption`, `investment` |
| `Y/L` | output per actual worker (index, year 0 = 100) | index | `output_per_worker_index` |
| `G_t` | growth of Y/L from year t to t+1 | per year | `output_per_worker_growth` |
| `α` | capital share | — | `capital_share` |
| `s`, `s₀`, `s₁` | savings rate; before and after the policy | fraction of output | `savings_rate`, `new_savings_rate` |
| `δ` | depreciation rate | per year | `depreciation` |
| `n` | population (labour) growth | per year | `population_growth` |
| `g` | technology growth | per year | `technology_growth` |
| `D` | `(1+n)(1+g)` | — | `growth_factor` |
| `λ` | `n + g + ng + δ` | per year | `effective_depreciation` |
| `k*` | steady-state capital per effective worker | model units | `steady_state_capital` |
| `ρ` | convergence factor `f′(k*)` | per year | `convergence_factor`, `rho` |
| `1 − ρ` | convergence gap, computed directly | per year | `convergence_gap`, `one_minus_rho` |
| `φ(k)` | growth factor of k, `f(k)/k` | — | — |
| `T_c`, `H` | policy year, horizon | years | `policy_year`, `horizon_years` |
| `u` | unit roundoff `2⁻⁵³ ≈ 1.1e-16` | — | `U` in tests |
| `ε` | rate scaling in the continuous limit (Part 7.5 only) | — | `eps` |
| `z`, `β` | `k^(1−α)` and `(1−α)λ` in continuous time | years, per year | — |
