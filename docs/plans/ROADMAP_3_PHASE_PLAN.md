# Roadmap Phase 3 plan: Economy Lab, macro policy studio (phase level)

Status: **plan, reviewed** (2026-11-28; 3 reviewers, must-fix applied: the multiplier
citation, the Monte Carlo test design, the Taylor mapping and the New Classical set;
worth-doing items under "Not done"; written in a session the author started, with
the recommended answer taken at every fork and each fork listed under "Forks for the
author"). It touches the scientific core, so it needs 3 `reviewer`s (angles a, b, c of the
autopilot skill, step 3) before any build. Phase 3 is **not authorised** for the autopilot:
no roadmap row is 🔜, and Phase 2 (2.6 Animation) is unfinished. Step 3.1 has a full plan
(`docs/plans/ROADMAP_3_1_PLAN.md`); steps 3.2-3.7 get theirs in their own plan ticks.

## Scope
**Rows:** `ROADMAP.md`, Phase 3 paragraph and step table 3.1-3.7 (split in this change, every
item kept in the paragraph's order); capability map, Economy Lab rows "Short-run macro",
"Experiments", "Schools of thought", "Sensitivity and uncertainty", "Interpretation"
(`ROADMAP.md:46-50`). **Out:** the "Later" row (`ROADMAP.md:51`: rational expectations, a micro
market, real-data overlays). Track A's AD-AS explorer E5 (`docs/IB_FOUNDATIONS.md:219-240`,
comparative statics, multiplier as extension) is an optional precursor only; no Track B item
is shortened because of it, and nothing here builds or waits for it.

## Before deciding
1. **What a macroeconomist / computational economist would do that a naive plan would not.**
   (a) **Fix the timing convention first.** Discrete periods; which variables are
   predetermined (lagged spending in the multiplier, last period's inflation in expectations,
   last period's real rate in the IS curve as in Carlin and Soskice's three-equation model) and
   when a shock first moves each variable. The Solow model already does this
   (`economy/solow/model.py:73`, "annual_timing"); every Phase 3 model states its own.
   (b) **Start from the steady state and prove it is one.** Each model is a linear difference
   equation x_t = M x_{t−1} + B e_t. Report the steady state (closed form), its residual in
   floating point, and **stability from the eigenvalues of M**: |λ| < 1 (for 2 × 2 systems the
   Jury / Schur-Cohn conditions |det M| < 1, |tr M| < 1 + det M). In the NK model this is where
   the **Taylor principle** lives. Mapping (stated in the 3.3 plan): the rule here sets the
   **real** rate, r_t − r* = φ_π(π_t − π^T) + φ_x x_t, so the nominal rate i_t = r_t + π_t
   responds by 1 + φ_π and the Taylor principle is φ_π > 0. With M =
   [[−aφ_x, −aφ_π], [−κaφ_x, 1 − κaφ_π]] (det = −aφ_x), stability is aφ_x < 1 and
   0 < κaφ_π < 2(1 − aφ_x); with φ_x = 0, 0 < κaφ_π < 2. Too aggressive a rule (or too large κ)
   becomes oscillatory, then unstable. Unstable inputs are
   refused at the boundary with the condition named, not simulated into overflow.
   (c) **Use closed forms as the independent reference.** Linear recurrences have exact
   solutions: geometric series for a scalar recurrence, eigen-decomposition (or the
   z-transform) for 2 × 2 systems, exact rational iteration with `fractions.Fraction` for
   rational inputs. Tests compare the floating-point recurrence with these, with tolerances
   derived from standard rounding-error analysis (Higham, *Accuracy and Stability of Numerical
   Algorithms*, 2nd ed., ch. 3-4), never with the code's own output.
   (d) **Compute deviations, not differences.** Impulse responses are scenario minus baseline;
   subtracting two levels loses digits when the shock is small. Linearity lets the response be
   computed by its own recurrence from zero; the level difference is then a check.
   (e) **Known qualitative results as tests**: long-run money neutrality in AD-AS, output
   returning to potential, the balanced-budget multiplier of 1 (lump-sum taxes, no leakages
   other than saving), the sacrifice ratio, and the steady-state inflation bias of a Taylor
   rule with a fixed neutral rate under a permanent demand shift.
   (f) **Seeded Monte Carlo with statistical tests of known moments.** Paths start from zero,
   so they are **not stationary**: an AR(1) at period t has the exact variance
   σ²(1 − ρ^{2t})/(1 − ρ²) (→ σ²/(1 − ρ²) only as t → ∞, and with no stationary variance at
   ρ = 1, where it is tσ²); the whole linear system has the exact transient covariance
   Σ_t = MΣ_{t−1}Mᵀ + BQBᵀ, Σ_0 = 0 (iterated exactly; `scipy.linalg.solve_discrete_lyapunov`,
   already a dependency, only for the t → ∞ limit when stable). Tests use **independent
   paths at fixed t** against Σ_t (sample variance against χ² bounds); the Monte Carlo mean
   equals the deterministic path (zero-mean shocks, linear model). Fan-chart coverage is
   compared with **exact Gaussian quantiles from Σ_t**, not with simulated-quantile bands (whose
   coverage is not exactly binomial), and the test says whether it is pointwise (per period)
   or whole-path. Each test fixes its seed, sizes N for a stated false-alarm probability, and
   names a mutant it must catch (for power), e.g. σ used as the variance or ρ^t instead of
   ρ^{2t}.
   (g) **Label the output.** Every result is "illustrative model output" from stated
   assumptions and illustrative calibrations, not a forecast; the equations are on the page;
   "schools of thought" are assumption sets ("what follows if you assume this"), not verdicts
   on which school is right.
2. **Raw material (checked).** `economy/solow/` (`model.py`: `MODEL_INFO`, `UNITS`,
   `ASSUMPTIONS`, `METHOD_NOTE`, `per_run_checks`, `run`; baseline and scenario in one run,
   `identical_before_policy` exact-identity check, lines 185-258); `api/routes/economy.py`
   (`SOLOW` `ModelEntry`, declared replay tolerances with reasons, lines 42-98);
   `api/registry.py`; `core/schemas.py` (`StrictModel`: unknown fields and non-finite floats
   rejected; `ValidationCheck` kinds); `numerics/sweep.py` (`refine_maximum`, `curvature`,
   `interior_peaks`, `WorkBudget`, no physics); `ARCHITECTURE.md` decisions 5, 10-12, 15, 17, 22
   and "Adding a new model"; `SCIENTIFIC_VALIDATION.md:1609-1747` (`economy.solow`);
   `docs/ECONOMY_LEARNING_GUIDE.md` (Parts 0-10; Part 8.8 separates baseline vs scenario from
   reference run vs this run). Textbook sources (to be cited in each step plan; numbers not
   verified in this session): Carlin and Soskice, *Macroeconomics: Institutions, Instability,
   and the Financial System* (2015), three-equation model; Taylor (1993) for the rule's form;
   Okun (1962); standard texts for the lagged (expenditure-lag) multiplier, and Haavelmo
   (1945) for the balanced-budget result (Samuelson (1939) is the multiplier-accelerator, not
   this model).
3. **Methods and tools.** NumPy (recurrences, `numpy.random.Generator` with `PCG64`), SciPy
   (`linalg.solve_discrete_lyapunov`, `stats` for test thresholds only), stdlib `fractions`.
   Plotly (in use) for fan charts (filled quantile bands) and tornado charts (horizontal bars).
   **No new dependency** (`backend/pyproject.toml:7-13`; `frontend/package.json:22-27`); no
   LaTeX renderer: equations are Unicode text.
4. **What proves it right, other than Claude saying so.** Closed forms and exact rational
   iteration; eigenvalues and the Jury conditions checked against simulated decay; textbook
   limits (κ → 0, flat Phillips curve; φ_y = 0; one-period shocks); the IB identity
   MPS + MPT + MPM + MPC_domestic = 1 in exact arithmetic; Lyapunov covariances and binomial
   coverage tests at fixed seeds; planted mutants (off-by-one timing, a missing leakage, a sign
   flip in the Taylor rule) that the tests must catch; golden digests per model version.

## Cross-step architecture decisions
Each: options, **choice**, reason. Reversal: edit the decision before the owning step's plan
tick; after it, that step's plan.

- **P1. One model per concept, one page per base model.** (a) **separate models with their own
  ids, schemas and pages: `economy.multiplier` (`/economy/multiplier`), `economy.ad_as`
  (`/economy/ad-as`), `economy.nk3` (`/economy/nk3`); the 3.4-3.7 studies are new models built
  from `economy.nk3` runs, shown as panels on `/economy/nk3`** (the precedent of decisions 18,
  19 and 22: a sweep is a new model built from runs, not an option); (b) one generic linear
  "scenario engine" model with the three economies as options. (a) keeps each model's
  equations, references and version separate (a change to one never re-versions another);
  (b) would be an abstraction before three real users exist. Versions start at 1.0.0.
- **P2. Baseline against scenario lives inside one run** (the Solow precedent,
  `economy/solow/model.py:261-304`): the request holds the economy and a list of changes; the
  response holds both paths and the deviation path; the stored record is inputs plus summary
  (decision 5). Reference run vs this run (decision 17) stays the way to compare two runs.
- **P3. Shocks are strict schemas with one profile shape.** `economy/shocks.py` (new in 3.1):
  `ShockProfile{size, start_period ≥ 1, persistence ρ ∈ [0, 1]}` with path
  e_t = size·ρ^(t − start) for t ≥ start (ρ = 0 one-off, 0 < ρ < 1 decaying, ρ = 1 permanent),
  plus a per-model `kind` enum listing only the kinds its equations have (multiplier:
  government spending, lump-sum tax, private demand; AD-AS and NK: demand, cost-push, monetary,
  fiscal; in the NK model "fiscal" enters only through d_t, the IS-curve demand term). At most 4 shocks per run. Sharing inside one lab is not the cross-lab rule's case
  (precedent `physics/sweep_checks.py`, two physics users).
- **P4. Equations are data in the response**, `equations: list[Equation{id, label, text,
  meaning}]` in Unicode plain text, from `economy/equations.py`; the page shows them in the
  Assumptions region through a shared `EquationsList`, with an `IllustrativeNote` above the
  results. Because they are in the response they are covered by the output digest and change
  only with the model version (`ModelInfo.version`: "version of its equations").
- **P5. Randomness (3.6).** `numpy.random.Generator(PCG64(SeedSequence(seed)))`; `seed` is a
  required-with-default request input in 0 ≤ seed < 2⁵³ (exact in JavaScript), never chosen by
  the server; paths drawn in a fixed order; the response states the generator name. Same
  inputs and NumPy version: bit-identical (the digest checks it). NumPy does not promise the
  same normal draws across versions, so replay on another NumPy may honestly say "differs";
  the 3.6 plan declares what tolerance, if any, is defensible.
- **P6. Sensitivity reuses `numerics/sweep.py` (3.7).** It is the first non-physics user, so
  the "real models from at least two labs" rule (`CLAUDE.md`, Standards) is met **for the
  pieces both labs use** (`WorkBudget`; `refine_maximum` if a "parameter value giving the
  worst outcome" is reported). Anything else (e.g. moving `physics/sweep_checks.py`
  aggregation to `core/`) is decided in the 3.7 plan, only if the Economy model needs it. No
  registry-wide "sweep any input of any model" (2.5's D1a stays out).
- **P7. Units and periods.** Periods are abstract model periods ("period"), stated in
  assumptions; rates in percent per period, gaps in percent of potential output, levels in
  "model units" (illustrative). Calibrations are illustrative, each value cited to its source
  in the step plan.

## Steps
| Step | Outcome; models, endpoints, pages | Independent references | Risk | Slices | Depends on |
|---|---|---|---|---|---|
| 3.1 | Dynamic multiplier `economy.multiplier`; `POST /api/v1/economy/multiplier/simulate`; `/economy/multiplier`; `economy/shocks.py`, `economy/equations.py`, `EquationsList`, `IllustrativeNote` | geometric-series closed forms in `Fraction`; 1/(MPS+MPT+MPM); balanced-budget result; tax multiplier −c/(1−b) | risky (core, limits) | 5 | Phase 1 only |
| 3.2 | AD-AS in price-level form `economy.ad_as` (AD y_t = ȳ + d_t + η(m_t − p_t) from demand and money, SRAS p_t = p^e_t + κ(y_t − ȳ) + s_t with naive expectations p^e_t = p_{t−1} (adaptive with weight 1), LRAS at potential); `/economy/ad-as` | closed-form convergence factor 1/(1+ηκ); long-run neutrality Δp* = Δm; impact split; sign tests | risky | 5 | 3.1 (shocks, equations) |
| 3.3 | Backward-looking NK `economy.nk3`: IS x_t = −a(r_{t−1} − r*) + d_t, PC π_t = π_{t−1} + κx_t + s_t, Taylor r_t − r* = φ_π(π_t − π^T) + φ_x x_t + m_t, Okun u_t − u* = −x_t/β; "fiscal" enters only via d_t; `/economy/nk3` | eigenvalues and Jury conditions (0 < κaφ_π < 2(1 − aφ_x)); φ_x = 0 scalar decay 1 − κaφ_π; exact rational iteration; steady-state inflation bias d/(aφ_π) | risky | 5-6 | 3.1 |
| 3.4 | Shock library and IRFs `economy.nk3.impulse_responses`: named presets of the four kinds × profiles, unit-normalised IRFs for x, π, r, u, peak, half-life, cumulative loss, sacrifice ratio; panel on `/economy/nk3` | eigen-decomposition / z-transform closed forms; superposition | risky | 4-5 | 3.3 |
| 3.5 | Schools of thought `economy.nk3.schools`: one shock under Keynesian, Monetarist and New Classical sets (named parameter sets of the 3.3 equations, each with its stated assumptions), side by side | per-set limits (κ small / large, a small); identity with three separate 3.3 runs | risky (framing) | 4 | 3.3, 3.4 |
| 3.6 | Monte Carlo `economy.nk3.monte_carlo`: AR(1) shocks e_t = ρe_{t−1} + ση_t, recorded seed, quantile fan charts | exact transient variance σ²(1−ρ^{2t})/(1−ρ²) and Σ_t at fixed t; mean = deterministic path; coverage against Gaussian quantiles from Σ_t | risky (stats, limits) | 5 | 3.3 |
| 3.7 | Sensitivity `economy.nk3.sensitivity`: one-parameter sweeps and a tornado chart of a chosen outcome; on `numerics/sweep.py` | closed-form derivatives at the default (e.g. ∂ long-run quantities); monotonicity proved in the plan; budget | risky (limits) | 4-5 | 3.3, `numerics/sweep.py` |

## Forks for the author
Each: options, **recommended choice taken**, how to reverse.
1. **Step split and order.** (a) **seven steps in the paragraph's order** (3.1-3.7 above);
   (b) merge 3.3 and 3.4; (c) sensitivity before Monte Carlo. No dependency forces a reorder.
   Reverse: edit the step table (a roadmap-order change, so the author's call anyway).
2. **Where the four shock kinds first appear.** (a) **the shared `ShockProfile` from 3.1; each
   base model accepts the kinds its equations have from its first version; 3.4 adds the named
   library and the IRF study as a new model** (no version bump of `economy.nk3`); (b) 3.3 with
   one demand shock only, all kinds in 3.4 as `economy.nk3` v1.1.0 (old runs then refuse replay,
   decision 15). Reverse: before 3.3's plan tick, move the kinds into 3.4.
3. **Models and pages** (P1): (a) **one model per concept, studies built from `economy.nk3`
   runs**; (b) one generic scenario engine. Reverse: before 3.2.
4. **Equations in the UI** (P4): (a) **Unicode text in the response, rendered by
   `EquationsList`**; (b) a LaTeX renderer such as KaTeX (a new dependency: a genuine stop);
   (c) static text in the frontend (not versioned with the model). Reverse: in 3.1 slice 2/4.
5. **Solow and the new label.** (a) **`economy.solow` unchanged in Phase 3** (adding equations
   to its response changes its digest and needs a version bump); (b) a frontend-only
   illustrative label and equations on the Solow page. Reverse: a small frontend slice in any
   step.
6. **Periods** (P7): (a) **abstract "periods"**; (b) quarters (Taylor's original calibration
   is quarterly data, annualised rates); (c) years. Reverse: in 3.3's plan.
7. **AD-AS form (3.2).** (a) **price-level form** (IB diagrams; distinct from NK3); (b)
   Mankiw's inflation-form dynamic AD-AS (nearly the NK3 model twice). Reverse: 3.2's plan.
8. **New Classical without rational expectations (3.5).** (a) **represented by its
   market-clearing assumptions (steep short-run supply, fast price adjustment) inside the
   backward-looking equations, with φ_π chosen so that κaφ_π stays inside (0, 2(1 − aφ_x))
   (a large κ at an ordinary φ_π would make the model unstable), labelled "flexible prices,
   backward-looking expectations": policy ineffectiveness needs rational expectations, so the
   label and page must not imply it; the rational-expectations version stays a later
   extension**; alternatives for the stability issue: refuse that set, or show the
   instability as the lesson; (b) build rational expectations now (the roadmap says later: a
   scope change, a stop); (c) drop New Classical (removes a Track B item: a stop). Reverse:
   3.5's plan.
9. **Schools vehicle (3.5).** (a) **the 3.3 equations with named parameter sets**; (b) AD-AS
   only; (c) both. Reverse: 3.5's plan.
10. **Taylor rule neutral rate (3.3).** (a) **fixed r*, with the steady-state inflation bias
    under a permanent demand shift reported and taught**; (b) an r* that adjusts (an
    extension). Reverse: 3.3's plan.
11. **RNG** (P5): (a) **PCG64 from a user-visible seed, 0 ≤ seed < 2⁵³**; (b) Philox; (c)
    server-chosen seeds (breaks "same inputs, same answer"). Reverse: 3.6's plan.
12. **Sensitivity scope** (P6): (a) **an `economy.nk3` sensitivity study on `numerics/sweep.py`,
    sharing only what both labs use**; (b) a registry-wide sweep of any model. Reverse: 3.7's
    plan.
13. **3.1 model form** (detail in the 3.1 plan, D1-D3): an expenditure-lag dynamic multiplier
    with b = c(1 − τ) − m ≥ 0 and deviations computed by their own recurrence.
14. **Sequencing against Phase 2.** (a) **Phase 3 waits: 3.1 is planned now but not built or
    authorised until Phase 2 (2.6) is finished**; (b) build 3.1 alongside 2.6 (two steps open
    at once, against one capability per PR in flight). Reverse: the author authorises 3.1.

## Risks
- **Framing** (largest for 3.5): school labels can read as verdicts. Each set lists its
  assumptions and the page says "what follows if you assume this".
- **Calibration provenance**: illustrative values must be cited; none is verified in this
  session (Before deciding 2).
- **Statistical tests are random** (3.6): fixed seeds make them deterministic; thresholds at a
  stated false-alarm probability (e.g. 1e-6) so a correct model essentially never fails.
- **Replay of random models across NumPy versions** (P5): may honestly differ; decided in 3.6.
- **Instability near the Jury boundary**: inputs refused with a margin, the eigenvalue modulus
  reported.

## Out of scope / Not done
Rational expectations, the micro market and real-data overlays (`ROADMAP.md:51`); the Track A
AD-AS explorer (optional, separate); changes to `economy.solow`; a cross-lab sweep framework;
Phase 2 step 2.6 (another branch).
Review items (2026-11-28, worth doing, applied only as the one-line wordings above: "fiscal"
via d_t, naive expectations, the AD equation): none left open at phase level beyond fork 14.

## Genuine stops found
None. Checked: no new dependency (backend `pyproject.toml:7-13`, frontend `package.json:22-27`);
no roadmap scope or order change (every paragraph and capability-map Core item is in the step
table, in order; "Later" untouched); Track A untouched; no auth, network or new stored user
data (seeds and shocks are inputs, stored as every input is); no guard-rail file touched. Two
forks would become stops if reversed: 4(b) (new dependency) and 8(b)/(c) (scope change).
