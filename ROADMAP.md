# Roadmap

SimForge is one scientific studio with **three labs**: Physics, Economy and Quant Research.
The plan builds a thin, working slice of every lab early (so the shared infrastructure is
designed against real examples from all three), then deepens each lab in turn.

**Two tracks.** Everything from "Capability map" to "Phase 7" below is **Track B, the
Advanced Simulation Studio**. An **additive** Track A, IB Foundations, is recorded at the end
of this file and in `docs/IB_FOUNDATIONS.md`. Track A adds simpler, IB-aligned simulations
alongside Track B. It does not remove, downgrade or reorder any Track B item, or postpone one
indefinitely. (Interleaving a Track A module can delay the next Track B step a little; that is
allowed.)

Rules for every phase:
- Each step is one reviewable PR that leaves the app working, with tests, an updated
  `SCIENTIFIC_VALIDATION.md` section and an updated learning guide.
- Scientific correctness, security and data integrity are requirements, not polish.
- A shared abstraction is extracted only when real models from at least two labs need it.
- Mathematical guarantees, tests and empirical evidence are labelled as such.

Legend: ✅ done · 🔜 next · ⏳ planned

---

## Capability map: what each lab will eventually contain

Tags: **Core** (on this roadmap), **Ext** (scheduled after the core), **Later** (only with a
clear purpose).

### Physics Lab
| Area | Contents |
|---|---|
| Projectile motion | ✅ linear drag (exact, adaptive and fixed-step solutions) · ✅ range against launch angle · ✅ quadratic drag (numerical, checked against the exact vertical flight, the c → 0 limit, terminal speed, the energy balance and a conserved quantity) · ✅ angle sweep for both drag laws (each law on its own page; quadratic: a grid of numerical runs with a refined best angle and an accuracy estimate) · ✅ drag-law comparison, both kinds matched at launch · Core: best angle against drag strength · ✅ steady wind, both drag laws |
| Oscillators | Core ✅: simple, damped and driven harmonic oscillator, resonance curve · ✅ nonlinear pendulum (elliptic-integral period) |
| Numerical methods workbench | ✅ Euler, RK4, implicit-drag Verlet convergence study (projectile) · ✅ symplectic Euler and velocity Verlet, long-run energy drift and event-location error, on a generic driver used by two models (the oscillator and the projectile) · Core: other time-stepping models on the same driver (orbits, later) · Ext: Boris pusher |
| Collisions | Core: 1-D elastic and inelastic (restitution), 2-D discs, momentum and energy bookkeeping, animation |
| Kinetic theory | Ext (after collisions are validated): a gas built from the collision engine; pressure, temperature, Maxwell-Boltzmann distribution checked statistically |
| Orbits | ✅ two-body orbits with Kepler's equation as the exact reference, conservation laws, Kepler's laws (4.3) · Core: long-run integrator comparison · ✅ figure-eight three-body orbit · Ext: Hohmann transfer |
| Charged particles | ✅ cyclotron motion (exact solution) · Ext: E×B drift |
| Not planned | CFD, relativity, quantum mechanics (hard to validate honestly at this stage) |

### Economy Lab
| Area | Contents |
|---|---|
| Growth | ✅ Solow growth model in discrete time, with a savings-rate policy experiment |
| Short-run macro | Core: Keynesian multiplier, AD-AS (short and long run), three-equation New Keynesian model with **backward-looking** expectations (IS curve, Phillips curve, Taylor rule) and Okun's law |
| Experiments | Core: demand, supply (cost-push), monetary and fiscal shocks; impulse responses; baseline against scenario |
| Schools of thought | Core: the same shock under named assumption sets (Keynesian, Monetarist, New Classical), framed as "what follows if you assume this" |
| Sensitivity and uncertainty | Core: parameter sweeps, tornado charts, random AR(1) shocks with recorded seeds, fan charts |
| Interpretation | Core: equations shown in the UI, results labelled as illustrative model output |
| Later | Rational-expectations models (need a dedicated solver); a micro supply-and-demand market; overlaying real data imported through the Quant Lab (real income shares are already presets on the IB inequality page) |

### Quant Research Lab
| Area | Contents |
|---|---|
| Data | ✅ CSV upload with size limits, type detection with overrides, missing-value and duplicate report; bundled synthetic datasets with known answers · ✅ cleaning as a replayable recipe · Later: public-domain samples with a clear purpose |
| Exploration | ✅ summary statistics, histograms, category counts, scatter matrix, time plots (5.2) |
| Statistics | Core: correlation with confidence intervals; OLS with robust standard errors, residual diagnostics (pandas for data handling, statsmodels where established implementations fit, checked against NIST certified values) |
| Time series | Core: returns, rolling volatility, decomposition, autocorrelation, stationarity tests, forecasts with prediction intervals always compared with naive baselines |
| Backtesting | ✅ an engine that cannot look ahead, transaction costs (6.1); walk-forward parameter choice, in- and out-of-sample splits, Sharpe intervals with a coverage simulation (6.2); overfitting dashboard with a shuffle null (6.3) and the deflated Sharpe ratio (6.4) |
| Overfitting | Core: parameter heatmaps, out-of-sample degradation, number of configurations tried, random/permutation nulls · Ext: deflated Sharpe ratio |

### Shared studio capabilities (built once)
Model registry, a common workspace layout (✅ first version), schema-driven forms (✅),
run records with model version, inputs, environment, dataset identity and seeds, replay with
a reproducibility verdict, comparison of runs, export, and per-run validation reporting.

**Reproducibility contract.** Same inputs and environment for a deterministic model:
bit-identical results. Different library versions or platform: agreement within a tolerance
each model declares in advance, with the largest difference reported. Random models record
their seed and generator. Datasets are identified by the SHA-256 of their bytes plus parsing
options (and later, the cleaning recipe).

---

## Phase 0: Foundation ✅
Scaffolds, strict schemas, experiment log, CI. Physics: projectile with linear drag (exact
vs adaptive), from-scratch integrator convergence study, range-against-angle sweep.

## Phase 1: Studio core and a walking skeleton across all three labs ✅
| Step | Outcome | Status |
|---|---|---|
| 1.1 | **Economy Lab's first model: Solow growth.** `/economy/solow` in the first version of the shared workspace (Parameters, Visualisation, Results, Assumptions, Validation); lab navigation | ✅ |
| 1.2 | **Physics moves into the workspace.** Projectile, integrator and angle-sweep pages use the same layout; exact-vs-numerical comparison shown under Validation | ✅ |
| 1.3 | **Quant Lab's first feature.** CSV upload and bundled synthetic datasets, identified by content hash (the file itself is not stored); column types with overrides, missing values, duplicates and summary statistics. Built on the standard `csv` module and NumPy; pandas arrives in Phase 5 | ✅ |
| 1.4 | **Run record v2, model registry and replay.** Migration of the experiment log; `POST /experiments/{id}/replay` with an identical / within tolerance / differs verdict (a dataset profile is replayed by supplying the file again; its SHA-256 must match) | ✅ |
| 1.5 | **Generic experiment log.** Runs by lab with model-supplied headlines; reopen a run (parameters in the URL), replay, name and annotate it | ✅ |
| 1.6 | **Comparison and export.** Pin a reference run and overlay another run of the same model, with a table of input and summary changes; recompute a stored run's series (digest-checked); export series as CSV and the run record as versioned JSON | ✅ |

Done when each lab has a real, validated feature in the same workspace and every run can be
saved, reopened, replayed, compared and exported.

## Phase 2: Physics Lab, mechanics and numerical methods ✅
Quadratic drag (validated against the exact vertical `tanh` solution, the c → 0 limit,
terminal speed and energy balance); angle sweeps for both drag laws; simple, damped and driven
oscillators; the methods workbench for any time-stepping model (symplectic methods, energy
drift, event-location error); generic sweeps; animation.

| Step | Outcome | Status |
|---|---|---|
| 2.1 | **Quadratic drag.** Validated against the exact vertical `tanh` solution, the c → 0 limit, terminal speed and energy balance, plus the hodograph invariant and two proved bounds; `/physics/projectile/quadratic-drag` (plan and amendments: `docs/plans/ROADMAP_2_1_PLAN.md`) | ✅ |
| 2.2 | **Angle sweeps for both drag laws.** The quadratic-drag sweep `physics.projectile.quadratic_angle_sweep` on `/physics/projectile/quadratic-drag` (every point a 2.1 run; best angle by Brent with an accuracy estimate; checked against the vacuum closed form, a weak-drag first-order result and an independent integration; work budget); the linear sweep unchanged (plan and amendments: `docs/plans/ROADMAP_2_2_PLAN.md`) | ✅ |
| 2.3 | **Simple, damped and driven oscillators.** Exact solution in every regime checked against a SciPy solve with measured per-run checks, `/api/v1/physics/oscillator/simulate` and the page `/physics/oscillator` (plan: `docs/plans/ROADMAP_2_3_PLAN.md`) | ✅ |
| 2.4 | **The methods workbench for any time-stepping model.** Symplectic methods, energy drift, event-location error. Built as a generic driver used by two models (the oscillator and the projectile): `POST /api/v1/physics/oscillator/integrators` and the page `/physics/oscillator/integrators`; per-run checks for the three Phase 0 models; landing-time error and a shared landing helper (plan: `docs/plans/ROADMAP_2_4_PLAN.md`) | ✅ |
| 2.5 | **Generic sweeps.** A model-free sweep driver (`numerics/sweep.py`) used by the two angle sweeps and a new simulated resonance curve for the driven oscillator: `POST /api/v1/physics/oscillator/resonance-sweep` and a panel on `/physics/oscillator` (plan: `docs/plans/ROADMAP_2_5_PLAN.md`) | ✅ |
| 2.6 | **Animation.** A player (play, pause, step, scrub, rate, reduced motion) that shows computed samples only, sample-and-hold, with no interpolated frame, on the three projectile and oscillator pages; a warning for an under-resolved oscillator run (plan: `docs/plans/ROADMAP_2_6_PLAN.md`) | ✅ |

Done when every item above is built and validated in the shared workspace: quadratic drag
against its references, angle sweeps for both drag laws, the three oscillators, the methods
workbench (2.4: a generic driver used by the oscillator and the projectile; further
time-stepping models such as orbits join it in Phase 4's long-run integrator comparison),
generic sweeps and animation.

## Phase 3: Economy Lab, macro policy studio ✅
Multiplier, AD-AS, the backward-looking three-equation NK model with Okun's law; shock
library and impulse responses; assumption sets for schools of thought; Monte Carlo runs with
seeds and fan charts; sensitivity analysis. Rational expectations stays a later extension.
Every page shows its equations, and every result is labelled as illustrative model output
(phase plan: `docs/plans/ROADMAP_3_PHASE_PLAN.md`).

| Step | Outcome | Status |
|---|---|---|
| 3.1 | **Keynesian multiplier.** A dynamic multiplier in discrete time (spending out of last period's income, with MPC, tax rate and MPM), fiscal and demand changes as baseline against scenario, checked against the closed-form geometric series, the formula 1/(MPS + MPT + MPM) and the balanced-budget result; `/economy/multiplier`; the lab's equations panel and "illustrative model output" label start here (plan: `docs/plans/ROADMAP_3_1_PLAN.md`) | ✅ |
| 3.2 | **AD-AS, short and long run.** Aggregate demand against short-run aggregate supply with backward-looking expectations, converging to long-run supply at potential output; demand, cost-push, monetary and fiscal shifts as baseline against scenario; `/economy/ad-as` (plan: `docs/plans/ROADMAP_3_2_PLAN.md`) | ✅ |
| 3.3 | **The backward-looking three-equation New Keynesian model with Okun's law.** IS curve, Phillips curve and Taylor rule, with unemployment from Okun's law; steady state and stability (eigenvalues, the Taylor principle); baseline against scenario; `/economy/nk3` (plan: `docs/plans/ROADMAP_3_3_PLAN.md`) | ✅ |
| 3.4 | **Shock library and impulse responses.** Demand, cost-push supply, monetary and fiscal shocks (one-off, persistent, permanent); impulse responses checked against closed forms; peak, half-life, cumulative response and the sacrifice ratio (plan: `docs/plans/ROADMAP_3_4_PLAN.md`) | ✅ |
| 3.5 | **Schools of thought.** The same shock under named assumption sets (Keynesian, Monetarist, New Classical), framed as "what follows if you assume this"; fixed sets of the NK model that differ only in a and κ, one common rule (plan: `docs/plans/ROADMAP_3_5_PLAN.md`) | ✅ |
| 3.6 | **Monte Carlo.** Random AR(1) shocks with recorded seeds; fan charts with the exact variance beside the estimates and statistical checks (plan: `docs/plans/ROADMAP_3_6_PLAN.md`) | ✅ |
| 3.7 | **Sensitivity analysis.** Parameter sweeps and tornado charts (the first Economy Lab user of `numerics/sweep.py`; plan: `docs/plans/ROADMAP_3_7_PLAN.md`) | ✅ |

Done when every item above is built and validated in the shared workspace: the multiplier,
AD-AS in the short and long run, the backward-looking three-equation NK model with Okun's law,
the four kinds of shock with impulse responses and baseline against scenario, the three
schools-of-thought assumption sets, Monte Carlo with recorded seeds and fan charts, parameter
sweeps and tornado charts, with equations shown in the UI and results labelled as
illustrative model output. Rational expectations stays a later extension.

## Phase 4: Physics Lab, collisions and orbits ✅
1-D and 2-D collisions with bookkeeping and animation; two-body orbits with Kepler's
equation; long-run integrator studies. **4b:** kinetic-theory gas, only after the collision
engine is validated.
(phase plan: `docs/plans/ROADMAP_4_PHASE_PLAN.md`; 4.1 plan: `docs/plans/ROADMAP_4_1_PLAN.md`; 4.2 plan: `docs/plans/ROADMAP_4_2_PLAN.md`; 4.3 plan: `docs/plans/ROADMAP_4_3_PLAN.md`; 4.4 plan: `docs/plans/ROADMAP_4_4_PLAN.md`; 4.5 (4b) plan: `docs/plans/ROADMAP_4_5_PLAN.md`)

| Step | Outcome | Status |
|---|---|---|
| 4.1 | **1-D collisions.** Blocks on a line with optional walls and restitution e ∈ [0, 1]; an event-driven engine, an event table with momentum and energy bookkeeping, a position-time diagram and animation; `/physics/collisions` | ✅ |
| 4.2 | **2-D discs.** Up to eight smooth discs in a box (a second event-driven engine beside 4.1's): contact times from a stable quadratic root, impulses along the line of centres, wall reflections, momentum, energy and angular-momentum bookkeeping, paths and animation; the "Discs in a box" view of `/physics/collisions` | ✅ |
| 4.3 | **Two-body orbits.** Exact positions from Kepler's equation for bound orbits, conservation laws and Kepler's laws checked per run, animation; `/physics/orbits` | ✅ |
| 4.4 | **Long-run integrator comparison.** Euler, RK4, symplectic Euler and velocity Verlet on the 2.4 driver over many orbits, against the exact orbit; `/physics/orbits/integrators` | ✅ |
| 4b | **Kinetic-theory gas** (4.5). Up to 200 elastic hard discs, one or two species, in an event-queue engine cross-checked with 4.2's: pressure from the wall impulses (Z beside the virial and Henderson references), temperature, the speed distribution tested against the exact finite-N law, equipartition; `/physics/gas` | ✅ |

## Phase 5: Quant Research Lab, data, statistics and forecasting ✅
Adds pandas for data handling. Cleaning recipes, exploration, correlation, OLS and diagnostics (NIST StRD references,
confidence-interval coverage simulations), time series and forecasting against baselines.
(phase plan: `docs/plans/ROADMAP_5_PHASE_PLAN.md`; 5.1 plan: `docs/plans/ROADMAP_5_1_PLAN.md`; 5.2 plan: `docs/plans/ROADMAP_5_2_PLAN.md`; 5.3 plan: `docs/plans/ROADMAP_5_3_PLAN.md`; 5.4 plan: `docs/plans/ROADMAP_5_4_PLAN.md`; 5.5 plan: `docs/plans/ROADMAP_5_5_PLAN.md`; 5.6 plan: `docs/plans/ROADMAP_5_6_PLAN.md`)

| Step | Outcome | Status |
|---|---|---|
| 5.1 | **Cleaning recipes and the shared data layer.** An ordered recipe of named steps applied to the original file every time, with a log of rows and cells each step changed and the cleaned table's profile; recipes stored only as a hash; `quant.data.clean`, a Clean section on `/quant/datasets` | ✅ |
| 5.2 | **Exploration.** Scatter matrix and time plots of the cleaned table with gaps, lag-1 autocorrelation in a stated order, a stated drawing subset; NIST StRD univariate references; `quant.data.explore`, `/quant/explore` | ✅ |
| 5.3 | **Correlation.** Pearson and Spearman for every pair of up to 8 columns (pairwise rows), exact and approximate p-values, Fisher z intervals, a stated many-tests warning; a seeded coverage simulation beside the exact coverage (Hotelling's density) and a heavy-tailed counterexample; NIST StRD Norris; `quant.stats.correlation`, `quant.stats.correlation.coverage`, `/quant/correlation` | ✅ |
| 5.4 | **OLS.** Least squares by pivoted QR with one refinement step on an exact residual (all 11 NIST StRD linear regression files), classical and HC0-HC3 standard errors, residual and Q-Q plots, Cook's distance, Breusch-Pagan, Jarque-Bera, Durbin-Watson; a seeded coverage simulation with equal and unequal spread; `quant.stats.ols`, `quant.stats.ols.coverage`, `/quant/regression` | ✅ |
| 5.5 | **Time-series analysis.** One column in date order (gaps refused, never bridged); log, differences and returns without cancellation; trailing rolling SD with annualising; ACF and PACF with white-noise and Bartlett bands, Ljung-Box; ADF and KPSS side by side (from 50 values) with a joint reading; STL decomposition; seeded size and power tests; three seeded samples; `quant.series.analyse`, `/quant/series` | ✅ |
| 5.6 | **Forecasting.** Mean, naive, seasonal naive and drift baselines and an AR(p) (own least squares by QR, AIC order) with 80 % and 95 % intervals, a log option (medians); rolling-origin evaluation with no look-ahead, MAE, RMSE and MASE against the naive benchmark; a seeded interval-coverage simulation with exact Student-t targets; `quant.series.forecast`, `quant.series.forecast.coverage`, `/quant/forecast` | ✅ |

## Phase 6: Quant Research Lab, backtesting and overfitting ✅
Walk-forward engine with a no-look-ahead guarantee test, costs, out-of-sample validation,
overfitting dashboard.
(phase plan: `docs/plans/ROADMAP_6_PHASE_PLAN.md`; 6.1 plan: `docs/plans/ROADMAP_6_1_PLAN.md`; 6.2 plan: `docs/plans/ROADMAP_6_2_PLAN.md`; 6.3-6.4 plan: `docs/plans/ROADMAP_6_3_PLAN.md`)

| Step | Outcome | Status |
|---|---|---|
| 6.1 | **Backtest engine**: a fixed strategy menu on one price series, a one-bar execution delay, proportional costs, equity and drawdown, point metrics, break-even cost, a bit-exact truncation (no-look-ahead) test; `quant.backtest.run`, `/quant/backtest` | ✅ |
| 6.2 | **Out-of-sample validation**: holdout and walk-forward parameter choice, Sharpe intervals (asymptotic and stationary bootstrap) with a coverage simulation; `quant.backtest.walk_forward` | ✅ |
| 6.3 | **Overfitting dashboard**: in- and out-of-sample heatmaps, configurations tried, degradation, a permutation null of the best Sharpe; `quant.backtest.overfit`, `/quant/overfitting` | ✅ |
| 6.4 | **Deflated Sharpe ratio** (extension, chosen 2026-12-11): probabilistic and deflated Sharpe ratios of the in-sample best, in `quant.backtest.overfit` | ✅ |

## Phase 7: Integration and visual polish ⏳
Design system, named studies, report export, Docker deployment, accessibility audit.
Performance work and a job queue only if measurement shows a need.

- **Page layout** 🔜: every page uses one simulator layout (settings left, scene and graph right,
  key numbers, the rest folded), and each study built earlier has its own page (built 2026-12-22
  on `feature/simple-simulator-layout`; ARCHITECTURE decision 11).
- **Public site** 🔜: deployed from `vercel.json`, with saved runs kept in each visitor's browser
  (built 2026-12-23 on `feature/public-hosting`; ARCHITECTURE decision 37).
- **Accessibility audit** 🔜: every page was checked with axe-core (light and dark, 1280 and 320 px wide), by
  keyboard and on a phone-sized screen, and the findings fixed; runs can be cancelled (built
  2026-12-23 on `feature/accessibility-and-leftovers`; ARCHITECTURE decision 38).
- **Moving pictures and real data** 🔜: a pendulum, a charged particle, two kinds of drag and the π
  collisions on pages of their own; economics curves that slide between two results; intervals that
  land one by one; CO₂ and oil prices bundled with their sources (built 2026-12-23 on
  `feature/moving-pictures`; ARCHITECTURE decision 39).
- **Pages that open on a result** 🔜: every page starts on a run of its default settings, asks for a
  guess before a rerun, explains its terms and fits a phone; the Quant pages say what changed and pick
  columns from a list (built 2026-12-23 on `feature/starting-picture-and-predict`; ARCHITECTURE
  decision 11).
- **Pages that explain themselves** 🔜: IB pages show their formula with the run's numbers and a
  practice question with working; orbits and gas take everyday units; the New Keynesian page opens on
  two plain settings; New Keynesian, Multiplier and Solow play through time (built 2026-12-24 on
  `feature/pages-explain-themselves`; ARCHITECTURE decisions 39 and 41).
- **Saved runs and data** 🔜: a saved run opens on its result and can be deleted, any result prints as a
  one-page report, and the Quant pages change their data in place (built 2026-12-24 on
  `feature/saved-runs-and-dataset-picker`; ARCHITECTURE decisions 42 and 43).
- **Moving between pages** 🔜: a chosen question or card grows into its simulator and back, the rest of
  the page rises in piece by piece, and drawings, graphs, menus and buttons have small movements of
  their own (built 2026-12-24 on `feature/page-transitions` and `feature/flowing-motion`; ARCHITECTURE decision 44).
- **Targets, links and measuring** 🔜: five pages set targets that the page checks, a link carries a page's exact
  settings to another browser, and simulated pendulum and spring readings go to the graphing page (built 2026-12-27
  on `feature/targets-and-links`; ARCHITECTURE decision 47).
- The rest of the phase (named studies, Docker) is not started.

---

## Track A: IB Foundations (ADDITIVE) ⏳

**Additive only.** Track A is a second track, not a change of direction. Every Track B item
above stays in scope, in order and planned in full. Where a Track A module covers a topic
Track B also covers (supply and demand, collisions, oscillators, AD-AS, the multiplier, orbits,
kinetic theory, regression), the Track A module is an introductory precursor and the Track B
item remains planned unchanged.

Accessible, IB-aligned simulations (Physics HL, Economics SL with HL extensions), held to the
same standards as Track B. The syllabus mapping was checked against the official Physics guide
(first assessment 2025) and Economics guide (first assessment 2024), both read from copies the
author supplied; the author confirmed the Economics edition for their course. Verified: the
Physics themes, subtopic titles, SL/HL markers, A.1-A.5 and the skills, and Economics Units
1-4. Detailed Physics B-E content is marked "verify" and is re-checked before a module is
built. Full catalogue, syllabus mapping and sources: `docs/IB_FOUNDATIONS.md` (status:
recorded plan; built modules are marked ✅ below).

| Step | Module | Possible interleaving point (optional, non-blocking) |
|---|---|---|
| A1 | Market equilibrium and elasticity (Econ 2.1-2.3, 2.5-2.6) ✅ built 2026-12-05 (`economy.foundations.market`, `/foundations/economy/market`) | built alongside Phase 4, on its own branch; no Track B step waited for it |
| A2 ✅ | Momentum, impulse and collisions (Physics A.2-A.3; 1-D SL, 2-D HL), plus the `/foundations` index | built after 4.3 (2026-12-05), in the separate `/foundations` area; Track B order unchanged |
| P5 ✅ | Simple harmonic motion (Physics C.1; SL and HL) | built after P9 (2026-12-05), in `/foundations/physics`, on the 2.3 oscillator engine; Track B order unchanged |
| P9 ✅ | Gravitational fields and circular orbits (Physics D.1; SL and HL) | built after A2 (2026-12-05), in `/foundations/physics`, on the 4.3 two-body engine; Track B order unchanged |
| P10 ✅ | Radioactive decay as a random process (Physics E.3; SL and AHL) | built after Phase 6 (2026-12-14), in `/foundations/physics`; Track B order unchanged |
| A3 | Taxes, subsidies and price controls (Econ 2.7: specific taxes and subsidies, maximum and minimum prices) ✅ built 2026-12-14 (`economy.foundations.intervention`, `/foundations/economy/intervention`); percentage taxes and a minimum wage added 2026-12-23 | built after Phase 6, on its own branch; no Track B step waited for it |
| A4 ✅ | Kinematics graphs and forces on a slope (Physics A.1-A.2) | kinematics graphs (P1) built 2026-12-05 and forces on a slope (P2) 2026-12-23, in `/foundations/physics` |
| A5 ✅ | Measurement uncertainty and graphing (Physics Tool 3; P11) | built after Phase 6 (2026-12-15), in `/foundations/physics` as two pages; x error bars and linearising transforms not yet covered; Track B order unchanged |
| Q1 | Describing data the IB way (Maths AA 4.2-4.3): IB quartiles and σ beside the interpolated ones, outliers, box plots, y = a x + b ✅ | built after 4.3, alongside Track B |
| Q2-Q3 ✅ | Correlation and regression (Maths AA 4.4, 4.10); binomial and normal distributions by chance (4.8, 4.9, 4.12) | built 2026-12-23 as two pages in `/foundations/quant`; Track B order unchanged |
| E8 ✅ | Inequality: the Lorenz curve and the Gini coefficient (Econ 3.4), with a proportional tax and an equal transfer | built 2026-12-15 (`economy.foundations.inequality`, `/foundations/economy/inequality`), on its own branch; Track B order unchanged |
| E4-E7, E9 ✅ | Externalities (2.8), the AD-AS diagram (3.2), exchange rates (4.5), trade and protection (4.1-4.2), measuring GDP and inflation (3.1, 3.3) | built 2026-12-23 as five pages in `/foundations/economy`; Track B order unchanged |
| P1, P3, P9, E1-E3, E8, Q1 ✅ | Additions to the first pages: a moving trolley, a moving collision in a plane, field lines and equipotentials, surplus and elasticity graphs, percentage taxes, a minimum wage, tax bands, grouped data | added 2026-12-23; Track B order unchanged |
| P2, P4, P6-P8 ✅ | Forces on a slope (A.2), work, energy and power (A.3), standing waves (C.4), the Doppler effect (C.5), heating (B.1), gas laws (B.3), circuits (B.5) | built 2026-12-23 as seven pages in `/foundations/physics`; Track B order unchanged |
| P12-P15 ✅ | Springs (A.2, A.3), buoyancy and viscous drag (A.2), resistivity and sensors (B.5), background count and decay chains (E.3); a Sankey diagram on the energy page | built 2026-12-24 as four pages; Track B order unchanged |
| P16, P17 ✅ | The electric field of two charges (D.2), a charge between two plates with an optional magnetic field (D.3) | built 2026-12-24 as two pages; Track B order unchanged |
| E11, E12, Q5, Q6 ✅ | Common pool resources (2.8), the Phillips curve (3.3 HL), expected value (AA 4.7), sampling (AA 4.1) | built 2026-12-24 as four pages; Track B order unchanged |
| E13, E14, Q7, P18 ✅ | Fiscal policy (3.6), market power (2.11 HL), the inverse normal (AA 4.9, 4.12), refraction (C.3) | built 2026-12-25 as four pages; Track B order unchanged |
| P19 to P23 ✅ | Greenhouse effect (B.2), energy levels and gold foil (E.1), fission (E.4), fusion and stars (E.5) | built 2026-12-25 as five pages; Track B order unchanged |
| P24 to P28 ✅ | Rotation (A.4), relativity (A.5), thermodynamics (B.4), induction (D.4), quantum physics (E.2) | built 2026-12-25 as five pages; Track B order unchanged |
| P6, E10, Q4 ✅ | Travelling waves (C.2), two-source interference (C.3), monetary policy (3.5), conditional probability (AA 4.6, 4.11, 4.13) | built 2026-12-24 as four pages; Track B order unchanged |

**Track B is the primary sequence and progresses independently.** The interleaving points are
suggestions, not dependencies: no Track A module is a prerequisite for any Track B step, and
Track B never waits for Track A. Track A's module order may follow the school's teaching
order; Track B's milestones and their order do not change.

