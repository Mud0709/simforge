# SimForge learning log

One short entry per merged milestone, newest first: what was built, what it taught, and what
to revisit. Detail lives in the learning guides, `ARCHITECTURE.md` and
`SCIENTIFIC_VALIDATION.md`; this log only points to it. New entries are added after each
merge, from the learning handoff in `docs/HANDOFF.md`, in the branch of the next change
(never directly on `main`): first as a draft whose heading ends "(DRAFT, awaiting the
author)", written by the autopilot's first tick after the merge or by the `simforge-status`
skill; it is approved when the author removes that tag.

**Commit hashes in entries before the workflow entry were rewritten on 2026-11-02** (all
commits now authored by Mud0709 with Claude as co-author). The hashes in those entries are the old ones; `docs/history-rewrite-map.txt`
maps each to its new hash. GitHub PR pages keep the old hashes.

---

## Exam labels, and pages that keep your work (DRAFT, awaiting the author)
- **Merged:** PRs #119 (2026-12-27, `53397d6`) and #120 (2026-12-27, `20d0a7f`).
- **What changed:** economics graphs carry an exam's labels and guide lines (#119). Back and reload bring a page back,
  settings can be reset, a phone shows the picture and Run first, and the IB pages are grouped by theme (#120).
- **Key concepts:** resetting by building the simulator again needs no code per form; anything that arrives late (a fetched
  run) must not overwrite what the reader did meanwhile; a function made anew counts as a change, and made graphs redraw.
- **Where to look:** `ARCHITECTURE.md` decision 48.

## Targets, links that carry settings, and simulated readings (DRAFT, awaiting the author)
- **Merged:** PR #118 (2026-12-27, `606f603`).
- **What changed:** five pages set goals and count tries; a link can hold a page's settings; pendulum and spring readings
  can be sent to the graphing page.
- **Key concepts:** a target is an inverse problem: the result is given, the settings are asked for, and there can be more
  than one answer. A link needs no server or account, but anyone can write one, so the page checks it like typed input.
- **Where to look:** `ARCHITECTURE.md` decision 47, `frontend/src/lib/targets/`.

## Marking, graphs and words that agree with the numbers (DRAFT, awaiting the author)
- **Merged:** PR #117 (2026-12-27, `a401969`).
- **What changed:** practice answers are marked strictly but accept sensible rounding; typing one setting no longer resets
  another; the energy drift graph draws every method; answers claim only what the run shows.
- **Key concepts:** a marking tolerance must be smaller than the mistake it should catch; a right number can still
  sit beside a wrong story; a test that fills a box at once can't see a fault that happens key by key.
- **Where to look:** `frontend/src/lib/practice/`, `frontend/e2e/complete-review.spec.ts`.

## Fourteen IB pages, and a page for every IB Physics subtopic (DRAFT, awaiting the author)
- **Merged:** PRs #112 (2026-12-25, `7cfd80a`) and #113 (2026-12-25, `12bed5c`); this entry arrives with the third, #114.
- **What changed:** fiscal policy, market power, inverse normal and refraction (#112); greenhouse effect, energy
  levels, gold foil, fission and stars (#113); rotation, relativity, thermodynamics, induction and quantum physics (#114).
- **Key concepts:** most of the new physics asks what stays the same (energy, angular momentum, the space-time
  interval); a simple model is useful when it says what it leaves out.
- **Where to look:** `docs/IB_FOUNDATIONS.md`, modules E13, E14, Q7 and P18 to P28.

## Ten visible mistakes from the third review (DRAFT, awaiting the author)
- **Merged:** PR #111 (2026-12-25, `f89ebe6`).
- **What changed:** results, texts and graphs of the same run now agree (the biggest inflation gap, the market's two
  comparisons, legend colours, the pendulum's label); settings no longer lead to runs that must fail; a click while a
  page loads no longer freezes the site for 4 s.
- **Key concepts:** every "went up" needs a "from what"; a test that fails now and then can be a real fault.
- **Revisit:** `docs/LEARNING_GUIDE.md`, "Two comparisons, kept apart"; `docs/ECONOMY_LEARNING_GUIDE.md` 14.1,
  permanent shocks.

## Faults from the second whole-site review (DRAFT, awaiting the author)
- **Merged:** PR #88 (2026-12-24, `2d4a789`).
- **What changed:** the Run button no longer disappears when a picture has nothing to play. The IB AD-AS page says
  whether wages rise or fall in the long run, the kinematics headline uses the range with drag when drag is on, and
  every page starts from values its model accepts. No model's numbers changed.
- **Key concepts:** a control must not live inside something that can vanish; wrong words around a right number
  are still a fault.
- **Where to look:** `ARCHITECTURE.md` decision 11.

## Moving pictures, real data and the remaining IB pages (DRAFT, awaiting the author)
- **Merged:** PR #82 (2026-12-24, `0f36ad1`), which also brought in PRs #79, #81, #83 and #84.
- **What changed:** four physics pages (pendulum at any swing, π from colliding blocks, a charge in a magnetic
  field, two kinds of drag), CO₂ and oil price data, four countries on the inequality page, the remaining IB
  pages, and discs that come to rest against a wall. Every page opens on a real run and asks for a guess first.
- **Key concepts:** a pendulum's period does depend on its swing, and the school formula is its small-swing limit;
  a formula and a step-by-step picture of the same thing check each other.
- **Decisions and trade-offs:** `orbits.integrators` and the discs model became v1.1.0, because their results
  changed; older disc runs can be opened but not rerun.
- **Where to look:** `SCIENTIFIC_VALIDATION.md` ("Four pages with moving pictures"), `ARCHITECTURE.md` decision 39.

## Accessibility, and runs that can be cancelled (DRAFT, awaiting the author)
- **Merged:** PR #79 (2026-12-24, inside `0f36ad1`).
- **What changed:** "Cancel run" stops the calculation on the server too. Every graph has a description in words,
  the keyboard focus stays where it was, and all pages fit a 320 px screen. `true` is no longer accepted where a
  number is expected.
- **Key concepts:** closing a page does not stop work on a server unless the server checks; accessibility is
  mostly structure (headings, labels, focus), not decoration.
- **Where to look:** `ARCHITECTURE.md` decision 38, Learning Guide 12.4.

## One simulator layout on every page (DRAFT, awaiting the author)
- **Merged:** PR #75 (2026-12-23, `d2b10e3`).
- **What changed:** settings on the left; the moving scene, one graph at a time and the key numbers on the right;
  the rest folded below. Each page's subtitle is a question that the run answers, with letters A, B, C tying the
  answer to places on the graph. Fourteen studies got a page of their own. No model changed.
- **Key concepts:** a cause is named only when exactly one setting changed, the same rule as a fair test; a
  letter is read from the drawn line, so the words and the graph can't disagree.
- **Where to look:** `ARCHITECTURE.md` decision 11, Learning Guide 12.3.

## Bug hunts two and three, and a safer Next.js (DRAFT, awaiting the author)
- **Merged:** PR #73 (2026-12-22, `12a18cf`), PR #74 (2026-12-23, `8305d05`) and PR #76
  (2026-12-23, `86a6766`).
- **What changed:** 16 bugs from a second review of Phases 0 to 6 (#73): black chart data invisible
  in dark mode, robust errors divided by rounding noise, results judged stale by a file's name
  instead of its contents, forward fill copying an invalid cell. Then charts that went wrong on
  ordinary untidy files (#74): text such as `$1,100.13`, or columns named 2019 and 2020, were drawn
  on a number line. #76 moves Next.js to 16.5.3, because the old version had published security
  advisories.
- **Key concepts:** a variance that is 0 to rounding has no meaningful p-value, so "undefined" is
  the right answer; a hash of the contents identifies a file, its name does not; a label that looks
  like a number is still a label.
- **Decisions and trade-offs:** absurd inputs (a price moving more than 1e12-fold in a period, a
  drag rate below 1e-200 1/s) are refused with a reason; model versions kept, so a few old runs
  that held a wrong number replay as "differs".
- **Revisit:** why a robust standard error of 1e-17 is worse than one that is missing.
- **Next:** the new page layout.

## IB Foundations: intervention, decay, uncertainties, inequality (DRAFT, awaiting the author)
- **Merged:** PRs #67 (A3 taxes, subsidies and price controls), #68 (P10 radioactive decay), #69
  (P11 uncertainties and graphs) and #70 (E8 Lorenz curve and Gini), all 2026-12-15.
- **What it does:** four IB topics, each with its own page, checks and guide part: who really
  pays a tax; random decay runs around the smooth half-life curve; the IB error rules beside the
  exact worst case; how a tax and transfer change the Gini coefficient.
- **Key concepts:** welfare loss as an area; a random process has a predictable average; the IB
  rule is exact for sums and first order for products; a Gini from groups is a lower bound on the
  Gini of the people in them.
- **Decisions and trade-offs:** percentage taxes left for later; the decay band is for one moment
  at a time, not a whole run; Gini 0 is exact when incomes are equal.
- **Revisit:** why two graphs with the same data can have different maximum-gradient lines by eye.
- **Next:** the remaining IB topics; Track B is unaffected.

## A student walkthrough, and plainer words (DRAFT, awaiting the author)
- **Merged:** PR #66 (2026-12-15, `ce82333`) and PR #72 (2026-12-15, `f97b576`).
- **What changed:** every page driven in a browser the way a student would. A two-column scatter
  chart stayed blank, some Quant forms ran together on one line, wide tables stretched a phone's
  screen, and the resonance sweep didn't say its result was out of date. Then the home, Foundations and Quant pages
  were reworded to say what you do there.
- **Key concepts:** unit tests check the parts, a walkthrough checks the whole; a skip link
  lets a keyboard user jump past the menu.
- **Decisions and trade-offs:** wording only in #72, so no result could change.
- **Revisit:** which of these bugs a unit test could have caught.
- **Next:** Phase 7, one design for every page.

## Roadmap 6.3-6.4: overfitting and the deflated Sharpe ratio (DRAFT, awaiting the author)
- **Merged:** PR #65 (2026-12-11, `cad0ac8`): `quant.backtest.overfit`, page `/quant/overfitting`.
  Phase 6 complete.
- **What it does:** tries every setting of one trading rule on the first part of a price series and
  shows how each does on the rest. It then asks how good the best would look if the returns were
  pure noise: by shuffling them, and with the deflated Sharpe ratio.
- **Key concepts:** the best of N tries looks good even when nothing works, and more tries make it
  look better; a permutation test builds its own "no pattern" world by shuffling.
- **Decisions and trade-offs:** heatmaps on one split only; a shuffle destroys volatility
  clustering too, so it tests "no order at all"; the published approximation is shown beside the
  computed integral.
- **Revisit:** the deflated ratio's false-alarm rate is about 5 % for one trial only, and why.
- **Next:** Phase 7.

## Roadmap 6.1-6.2: an honest backtester and out-of-sample validation (DRAFT, awaiting the author)
- **Merged:** PR #64 (2026-12-11): the Phase 6 plan, 6.1 `quant.backtest.run` and 6.2
  `quant.backtest.walk_forward` (+ its coverage simulation), page `/quant/backtest`.
- **What changed:** a fixed strategy menu replayed in time order with a one-bar delay and
  costs, beside buy-and-hold; a grid of settings chosen on train periods only (holdout or
  walk-forward) and judged on the periods after; Lo, Mertens and stationary-bootstrap intervals
  for the Sharpe ratio, with a simulation of how often each keeps its 95 % promise.
- **Key concepts:** look-ahead is tested by cutting the series (bit-exact truncation); a Sharpe
  ratio has a standard error; choosing on the same data you report flatters.
- **Decisions and trade-offs:** selection by in-sample Sharpe only; block length by the n^(1/3)
  rule; drawdown interval illustrative, with no coverage row.
- **Revisit:** a CPU-dependent LAPACK result made one OLS accuracy floor fail on one CI runner;
  the floors now allow 1.0 digit (2026-12-11).
- **Next:** 6.3-6.4, the overfitting dashboard and the deflated Sharpe ratio.

## Phase 5: data layer, correlation and regression, time series and forecasting (DRAFT, awaiting the author)
- **Merged:** PRs #60 (data 5.1-5.2), #61 (gas mixture spacing follow-up), #62 (statistics
  5.3-5.4) and #63 (time series 5.5-5.6), 2026-12-10 to 2026-12-11.
- **What changed:** uploads cleaned by a stored recipe (hash only) and explored; correlation
  with intervals and its coverage; OLS checked against all 11 NIST StRD files; stationarity
  tests, STL and ARIMA (statsmodels, a decided dependency); baseline and AR forecasts with
  rolling-origin evaluation and MASE.
- **Key concepts:** a recipe makes cleaning reproducible; certified reference data tests
  numerics; a forecast is judged on data it never saw, against a naive baseline.
- **Decisions and trade-offs:** pandas + statsmodels added (OLS and correlation are own code);
  three PRs stacked and merged in order; GitHub CI as the full check.
- **Revisit:** accuracy floors measured on one machine need a cross-machine allowance.
- **Next:** Phase 6.

## Bug hunt fixes: input crashes, stale results, gas work limit (DRAFT, awaiting the author)
- **Merged:** PR #56 (2026-12-10), one combined PR for a 26-item bug hunt after Phase 4: backend
  crashes on extreme but valid inputs, frontend panels that did not mark results stale, small
  correctness fixes, polish, and the gas model's work limit.
- **What changed:** tiny amplitudes and drives no longer underflow into a 500 (oscillator
  simulate and resonance sweep); a profile whose values differ only by rounding no longer
  breaks the histogram; a projectile launched at a tiny angle from the ground gets a stated
  minimum flight time; NK3 impulse and schools panels mark old results stale; gas runs are
  charged by a measured cost model capped at the costliest preset.
- **Key concepts:** "valid input" includes the extremes (1e-300 is a legal amplitude); a crash
  there is a bug, not a misuse. A work limit should follow measured cost (events × particles),
  not a guess, and must still admit every preset.
- **Decisions and trade-offs:** one combined PR checked by GitHub CI, because local full checks
  are slow in the cloud. Six polish items (row-remove focus, request cancellation, dark-mode
  chart colours, a resonance pre-estimate, a discs reopen error, chart accessibility) moved to
  the Phase 7 refactor.
- **Revisit:** the Phase 7 list above.
- **Next:** Phase 5 (data, statistics, forecasting).

## Roadmap 4.5: kinetic-theory gas (DRAFT, awaiting the author)
- **Merged:** PR #55 (2026-12-10, step 4b): `physics.kinetic.gas`, the page `/physics/gas`.
  Phase 4 complete.
- **What it does:** up to 200 elastic hard discs of one or two species in an event-queue engine;
  pressure from the impulses on the walls (compared with the ideal-gas, virial and Henderson
  references), temperature from kinetic energy, the distribution of speeds tested against the
  exact finite-N law, equipartition between species.
- **Key concepts:** a statistical test can only fail to find a difference, and fails about 1 time
  in 1,000 by design; a small box reads a lower pressure than the bulk law because of the layers
  next to the walls.
- **Decisions and trade-offs:** an event queue is far faster than re-checking every pair, but
  needs stale-event bookkeeping; it is cross-checked against the simpler 4.2 engine.
- **Revisit:** speed-test sample spacing for small unequal-mass mixtures (follow-up decided
  2026-12-10: scale the spacing by (m₁ + m₂)²/(4m₁m₂)).
- **Next:** the bug-hunt fixes, then Phase 5.

## IB Foundations, first three modules: A2 momentum, A1 market, Q1 descriptive statistics (DRAFT, awaiting the author)
- **Merged:** PR #48 (2026-12-09, Track A2, Physics: momentum, impulse and collisions), PR #49
  (Q1, Quant: describing data the IB way) and PR #50 (A1, Economy: market equilibrium and
  elasticity). The first modules of the additive Track A, in the new `/foundations` area; Track B is
  unchanged.
- **What they do:** A2 runs 1-D and 2-D collisions and explosions and shows momentum kept and
  kinetic energy kept only when elastic (pages `/foundations/physics/collisions`). A1 takes
  straight-line demand and supply, finds equilibrium before and after a shift, surpluses, PED, YED,
  PES and total revenue (`/foundations/economy/market`). Q1 summarises a data set the IB way
  (`/foundations/quant/descriptive`). Guides: Physics, Economy and Quant guides; briefs
  `docs/briefs/A2.md` and `docs/briefs/A1.md`.
- **Key concepts:** momentum is conserved because the forces between the bodies are equal and
  opposite; energy lost = ½μ(1 − e²)(u₁ − u₂)²; on a straight-line demand curve PED changes along
  the curve even though the slope does not; tests check these against exact fraction arithmetic.
- **Decisions and trade-offs:** Track A modules are simpler precursors; they do not replace the
  Track B items on the same topics. Detail for each is in its brief and plan
  (`docs/plans/TRACK_A_A1_PLAN.md`, `TRACK_A_A2_PLAN.md`).
- **Revisit:** the next IB Physics modules chosen on 2026-12-05 (circular orbits, SHM, motion
  graphs); Q1 conventions (quartile rules differ between hand methods and GDCs).
- **Next:** Track B 4.4, the long-run integrator comparison (plan first).

## Roadmap 4.3: two-body orbits (DRAFT, awaiting the author)
- **Merged:** PR #47 (2026-12-05, step 4.3): `physics.orbits.two_body` v1.0.0, the page
  `/physics/orbits`. Plans merged before it: PR #45 (4.3) and PR #46 (a resting-contact rule for
  disc jams, not built).
- **What it does:** two point masses on a bound orbit (e ≤ 0.99), given as the relative position
  and velocity; the position at any time comes from Kepler's equation M = E − e sin E, solved by
  Newton's method inside a bracket, so there is no time step. Both bodies move about a fixed
  barycentre. The page shows the elements, both paths with periapsis and apoapsis, the energy
  split, the areal velocity, an animation and four checks (energy, angular momentum, the
  eccentricity vector, the Kepler residual). Guide: Physics Part 26; brief `docs/briefs/4.3.md`.
- **Key concepts:** two bodies reduce to one around a centre of mass m₁ + m₂; Kepler's equation
  has no formula for E; long ellipses lose digits near periapsis, so cos E − e and 1 − e cos E are
  rewritten with sin²(E/2); the third-law row is exact by construction, and the real check is an
  independent numerical integration in the tests.
- **Decisions and trade-offs:** the relative state as input, e capped at 0.99, replay within
  tolerance (sin, cos and atan2 are not correctly rounded). The plan review caught a circular
  start placed at the wrong angle and a loss of digits near periapsis; the build found that the
  planned stop test looped near periapsis at e ≥ 0.9; the code review found a 500 on an absurdly
  short run. All fixed with tests.
- **Revisit:** unbound orbits; the phase error grows with time (printed per run).
- **Next:** 4.4, the long-run integrator comparison against this exact orbit (plan first).

## Roadmap 4.2: discs in a box
- **Merged:** PR #44 (2026-12-04, step 4.2): `physics.collisions.discs` v1.0.0, the "Discs in a
  box" view of `/physics/collisions`. Plan merged before it: PR #43.
- **What it does:** up to eight smooth discs in a rectangular box with restitution e (at least
  0.01) between discs and e_w at the walls; a second event-driven engine finds each contact time
  as the root of a quadratic and pushes only along the line of centres. The page shows the paths
  of the centres, momentum and energy, an animation, the event table and four checks (momentum,
  energy, overlap, and angular momentum at disc collisions). Guide: Physics Part 25; brief
  `docs/briefs/4.2.md`.
- **Key concepts:** the 90° rule for equal elastic discs; the stable root c/(−b + √d) and the
  cross-product discriminant, with the conditioning of a near-contact stated; no position
  correction (only an approaching pair can collide, and the overlap is measured); 2-D collisions
  are chaotic, so long runs are checked by conservation laws.
- **Decisions and trade-offs:** a separate engine beside 4.1's (4.1 untouched); e = 0 stays in
  4.1. Reviews found a divide-by-zero from a subnormal speed at a near-contact, rounding floors
  that underflowed and let a corner jam repeat at one instant, and a false plan claim about small
  e; all fixed with tests. A disc pressed into a wall or corner with a small e_w still cascades
  at one instant (labelled): there is no resting-contact rule.
- **Revisit:** the resting-contact rule; grazing contacts are ill-conditioned; replay "differs"
  after a code change is expected in a chaotic system.
- **Next:** 4.3, two-body orbits (plan first).

## Roadmap 4.1: collisions on a line (DRAFT, awaiting the author)
- **Merged:** PR #42 (2026-12-03, step 4.1, 45 files): `physics.collisions.line` v1.0.0 and the page
  `/physics/collisions`. Also merged that day: PR #40 (the Phase 4 plan) and PR #41 (Phase 3
  cleanup: transitive tie groups, a re-pinned sensitivity golden run).
- **What it does:** up to four blocks on a line with optional walls and restitution e and e_w;
  an event-driven engine jumps from one collision to the next (time = gap / closing speed), so
  the motion between events is exact. The page shows the event table, a position-time diagram,
  momentum and kinetic energy, an animation and four bookkeeping checks. Guide: Physics Part 24;
  brief `docs/briefs/4.1.md`.
- **Key concepts:** events instead of time steps; restitution and ΔKE = −½μ(1 − e²)c²; anchored
  positions so rounding does not build up; Galperin's π (31 collisions at 1 : 100, 3,141 at
  1 : 10⁶, matched exactly); inelastic collapse below e = 7 − 4√3, shown only as a labelled
  heuristic.
- **Decisions and trade-offs:** simultaneous collisions resolved left to right (a modelling rule,
  so touching starts are refused); with e = 0 a touching group takes one common velocity, and a
  stuck group driven into a wall rests in one event; each event's ΔKE comes from its formula so
  the energy check compares two routes. Reviews found a slow pair jumping ahead of the first
  collision, a missed slow collision beside a fast block, and quadratic-time sampling (6 s to
  under 1 s); all fixed with regression tests.
- **Revisit:** Galperin is tested only to 1 : 10⁶; the collapse label is a heuristic; replay of
  near-simultaneous events can honestly say "differs".
- **Next:** 4.2, discs in a box (plan first).

## Roadmap 3.7: sensitivity analysis (DRAFT, awaiting the author)
- **Merged:** PR #39 (2026-12-02, step 3.7, 40 files): `economy.nk3.sensitivity` v1.0.0 and the
  "Sensitivity" panel on `/economy/nk3`. Phase 3 is complete.
- **What it does:** a tornado moves each NK parameter by ±δ with the others fixed, and a sweep
  moves one parameter across its range, for six outcomes; unstable points are gaps, and the
  sweep's extremes are refined with Brent's method from `numerics/sweep.py`. Guide: Economy
  Part 17; brief `docs/briefs/3.7.md`.
- **Key concepts:** one-at-a-time changes hide interactions (κ and φ_π tie because the model sees
  only c = κaφ_π, except after a cost-push shock); shocks die out fastest at
  κ* = (1 − aφ_x)/(aφ_π), not at the largest κ; the sacrifice ratio has only a κ bar (SR = 1/κ).
- **Decisions and trade-offs:** local and one-at-a-time, so cheap and readable but silent on
  global uncertainty; the work budget is checked before any work; replay of extreme locations
  uses Brent's stopping rule as an engineering tolerance, not a proved bound; reviews limited the
  tie to non-cost-push shocks and added a planted-fault test for SN-C2.
- **Revisit:** the tie comparator is not transitive at rounding level; replay recomputes the study
  for its tolerance floor; global and interaction sensitivity.
- **Next:** Phase 4, collisions and orbits (needs a phase plan first).

## Roadmap 3.6: Monte Carlo with recorded seeds (DRAFT, awaiting the author)
- **Merged:** PR #38 (2026-12-02, step 3.6, 43 files): `economy.nk3.monte_carlo` v1.0.0 and the
  "Monte Carlo" panel on `/economy/nk3`.
- **What it does:** 1-4 random AR(1) shocks drive the NK model over up to 20,000 paths from a seed
  you can see and retype; fan charts sit beside the exact 90 % band from Σ_t = MΣ_{t−1}Mᵀ + BBᵀ,
  and three statistical checks test the final period. Guide: Economy Part 16; brief
  `docs/briefs/3.6.md`.
- **Key concepts:** a seed makes randomness repeatable; sampling error shrinks like 1/√N; a 90 %
  pointwise band holds about 90 % of paths at each period but only about 2.5 % of whole paths;
  a statistical check fails a correct model at a stated rate (at most 10⁻⁶ each).
- **Decisions and trade-offs:** randomness is an input, never hidden state; replay is exact for
  the exact sd and counts and uses an engineering tolerance (not a proved bound) for drawn
  statistics; the reviews added a floor on σ (underflow) and a note when results are stale.
- **Revisit:** a NumPy upgrade changes the draws (re-pin the golden run); a deterministic
  scenario under the fan; whole-path bands.
- **Next:** 3.7, sensitivity analysis.

## Roadmap 3.5: schools of thought (DRAFT, awaiting the author)
- **Merged:** PR #37 (2026-12-02, step 3.5, 40 files): `economy.nk3.schools` v1.0.0 and the
  "Schools of thought" panel on `/economy/nk3`.
- **What it does:** one library shock under three fixed sets labelled Keynesian, Monetarist and
  New Classical. They share one inflation-only rule and differ only in a and κ, so every gap
  between them comes from those two assumptions. Guide: Economy Part 15; brief `docs/briefs/3.5.md`.
- **Key concepts:** the sacrifice ratio is 1/κ (5, 2, 2/3), a fact about the Phillips-curve slope,
  not a verdict; faster adjustment is not a smaller total (Σ|x_j| = 1 for every set); the New
  Classical set has backward-looking expectations, so it says nothing about policy ineffectiveness.
- **Decisions and trade-offs:** the plan review replaced school-specific rules with one common rule
  (a Taylor rule is not a money-growth rule, and mixed differences confound); fixed sets, not
  editable; the characterisations are from textbook accounts, not verified.
- **Revisit:** the New Classical `monetary.permanent` trough lag at H = 40 can flip on another CPU;
  a rational-expectations extension.
- **Next:** 3.6, Monte Carlo with recorded seeds.

## Roadmap 3.4: shock library and impulse responses (DRAFT, awaiting the author)
- **Merged:** PR #36 (2026-11-30, step 3.4, 39 files): `economy.nk3.impulse_responses` v1.0.0 and
  the "Impulse responses" panel on `/economy/nk3`. PR #34 and #35 (agent setup slimmed from 8
  agents to 3; the autopilot branch renamed) merged alongside.
- **What it does:** one unit shock from a library of 11 (4 kinds × one-off, persistent,
  permanent; no permanent cost-push), traced through the NK model; peak, half-life (measured and
  asymptotic), cumulative response and the sacrifice ratio. Guide: Economy Part 14.
- **Key concept:** the telescoping Phillips curve gives SR = 1/κ whatever the policy rule, so
  policy sets the speed of a disinflation, not its total cost, in this backward-looking model.
- **Decisions and trade-offs:** a new model id so 3.3 stays byte-identical; measured metrics are
  honest about the horizon but can flip at ties, so the asymptotic half-life is shown beside them.
- **Revisit:** the panel does not call persistent cost-push SR 1/κ even at ρ = 0 (conservative); the 3.3
  notes (unverified Taylor/Okun defaults, `flatten` without a depth cap).
- **Next:** 3.5, schools of thought.

## Roadmap 3.3: the backward-looking three-equation NK model (DRAFT, awaiting the author)
- **Merged:** PR #33 (2026-11-29, step 3.3, 42 files): `economy.nk3` v1.0.0 and `/economy/nk3`.
- **What it does:** an IS curve, an accelerationist Phillips curve and a Taylor rule in gap form,
  with unemployment from Okun's law; eigenvalues, the stability triangle and steady states.
  Guide: Economy Part 13.
- **Key concepts:** stability needs 0 < κaφ_π < 2(1 − aφ_x) (the Jury conditions; the Taylor
  principle in real-rate form); a permanent demand shift with a fixed r* leaves a steady inflation
  bias d/(aφ_π).
- **Decisions and trade-offs:** fiscal policy enters only through demand; abstract periods; the
  Taylor and Okun defaults are borrowed from textbook accounts and labelled "not verified".
- **Revisit:** verify the default coefficients; the `flatten` recursion cap (low risk).
- **Next:** 3.4, the shock library.

## Roadmap 2.5 to 3.2: sweeps, the animation player, the multiplier and AD-AS
- **Merged:** PR #28 (2026-11-29, step 2.5, generic sweeps, 56 files), PR #29 (local-session vault
  pairing, docs only), PR #30 (step 3.1, the Keynesian multiplier, 47 files), PR #31 (step 2.6,
  animation; Phase 2 complete, 24 files) and PR #32 (step 3.2, AD-AS, 44 files). PR #28 also carried the A2 park.
- **What it does:** 2.5 adds a generic parameter sweep with a run budget; 2.6 adds a player that
  replays a run's computed samples on the three physics pages; 3.1 and 3.2 start the Economy
  Lab with the multiplier and an aggregate demand and supply page (shock editor shared by both).
  Guide parts: 22 (2.5), 23 (2.6), 11 (3.1) and 12 (3.2) in the learning guides.
- **Key concepts:** sample-and-hold playback shows only computed samples, and too few samples per
  period cause aliasing (the page warns below 8); a sweep is bounded by an explicit budget;
  Economy models keep their own checks and replay tolerances like the Physics ones.
- **Decisions and trade-offs:** 2.6 took the recommended options (one Physics-internal player,
  `n_samples` not exposed, a keydown handler on the slider); 2.5 treated `numerics/` as exempt
  from the "two labs" rule (open, in the handoff). Reviews found fixes in each step (2.6: 3 slice
  and 4 whole-step fixes; 3.1 and 3.2: whole-step wording fixes).
- **Revisit:** the 2.5 review leftovers (D9 note, SweepPanel, wall-clock tests); the briefs' demos
  in a browser; the Next.js upgrade; whether Phase 3 is authorised for the autopilot.
- **Next:** the author's call on Phase 3 authorisation; until then the autopilot has no step to start.

## Roadmap 2.4: the methods workbench
- **Merged:** PR #27 (2026-11-20), the whole of step 2.4, planned and built in one chat session
  (5 slices; 64 files changed, about 8 700 lines added).
- **What it does:** one fixed-step driver in `numerics/` runs any convergence study; the
  oscillator (new page `/physics/oscillator/integrators`) and the projectile integrator study
  use it. It adds symplectic Euler and velocity Verlet, long-run energy drift, landing-time
  (event-location) error, and per-run checks on the three oldest projectile models. Part 21 of
  the learning guide and `docs/briefs/2.4.md` explain it.
- **Key concepts:** a symplectic method conserves a slightly different energy H~ exactly, so the
  true energy wobbles but never drifts; measure order over every step, because at t = T
  symplectic Euler looks second order (its first-order error cancels over a full period);
  near theta = 2 rounding is magnified by H~'s conditioning, so the check scales for it.
- **Decisions and trade-offs:** every plan recommendation taken at the author's request; four
  decisions taken during the build (max-over-nodes error, conditioning-scaled threshold,
  `np.hypot` for bit-identical refactors, a pre-asymptotic exclusion for strong drag), each
  reversible and listed in the journal; refactors proved bit-identical by golden digests before
  each version bump. CI: a stale ruff cache hid an import-order error; a Ubuntu mirror outage
  failed Playwright until a re-run.
- **Revisit:** the brief's demo in a browser; the worth-doing list in
  `docs/journal/2026-11-19-1207-2-4-plan-and-build.md` (a planted wrong stepper in the
  event-order fit, a derived projectile threshold floor, a "proved inequality" check kind);
  the Next.js upgrade; which further models join the workbench.
- **Next:** 2.5 (generic sweeps) plan tick.

## Roadmap 2.3: the damped, driven oscillator
- **Merged:** PR #26 (`bcf6518`, 2026-11-19), which carried the rest of step 2.3 (slices 3 to 5: the
  endpoint and corners test, the frontend lab, the docs close-out) and PR #25's hook fixes. Slices 1
  and 2 were logged with the entries below.
- **What it does:** the Physics Lab has an oscillator page: you set the damping and the driving
  force, solve it numerically, and see it against the exact solution, with checks per run and an
  exported table. Part 20 of the learning guide and `docs/briefs/2.3.md` explain it.
- **Key concepts:** exact solution and numerical solution compared with a justified tolerance;
  half-power points are at sqrt(w0^2 + g^2) -/+ g, not w0 +/- g (the whole-step review caught that
  claim); a limit (cycles, right-hand-side evaluations, Q cap) is a decision with a record.
- **Decisions and trade-offs:** limits live in the backend schema only; the full end-to-end check
  passed on its third run (2872 tests; the first two hit a known Next.js build notice and a
  sandbox browser path, not code).
- **Revisit:** the brief's demo was not run in a browser by the autopilot; the worth-doing review
  items (per-method run cost, high-Q resonance curve, `F0 = 0`); the Next.js upgrade decision.
- **Next:** 2.4 plan tick (🔜 moves to 2.4); the per-step cost line for 2.3 is written by that tick.

## Roadmap 2.3 slice 2 and lean agents
- **Merged:** PR #20 (`97ffe6b`, 2026-11-13) and PR #23 (`58396d3`, 2026-11-15). PR #23 carried
  2.3 slice 2 (the numerical oscillator solve, its run model and schemas), the 2.4 notes, the
  excerpt check, the PR template, and the hooks, pinned agents and `run_logged.sh` work.
- **What it does:** the oscillator can now be solved numerically and compared with the exact
  solution of slice 1 (code: `numerical.py`, `model.py`, `schemas.py` under the physics lab; thresholds
  were measured, not guessed). Each helper agent has its model and effort in its own file, and
  hooks stop an agent doing what its role forbids. Test output stays in a log and only a digest is read.
- **Key concepts:** a numerical answer is checked against an exact one with a tolerance you can
  justify; a limit that was measured (N_MAX = 500 cycles) is a decision with a record; a rule in a hook
  is a fact, a rule in prose is a request.
- **Decisions and trade-offs:** thresholds set from measurement with a 10x margin goal (one corner has
  4.6x, noted); limits live in `schemas.py` only; more `CLAUDE.md` text costs tokens in every session.
- **Revisit:** the slice 2 review's worth-doing items (per-method run cost for RK45 and Radau,
  the high-Q resonance curve, free-decay thresholds, `F0 = 0`), which slice 3 or a fix unit takes.
- **Next:** 2.3 slice 3 (the endpoint and the corners test), starting with its Acceptance block.

## Workflow: handoffs, a fresh-session autopilot, author commits and token-saving docs
- **Merged:** PR #15 (`074fe01`), PR #16 (`8e7596e`) and PR #17 (`067c3e7`), 2026-11-02 to
  2026-11-09 (current hashes, after the rewrite). PR #17 also carried 2.3 slice 1 (the
  oscillator's exact solution), which is logged with 2.3.
- **What it does:** every chat starts from a git-computed brief and a short handoff file, and
  is warned when it starts on the wrong branch; the autopilot runs in a fresh session twice a
  day, never merges, counts its runs in git, and calls a slice done only when its acceptance
  commands pass; commits are the author's, with Claude as co-author; large documents are
  opened one section at a time through `docs/INDEX.md`.
- **Key concepts:** a single source of truth (git and one handoff file instead of chat
  memory); provenance (commit trailers tell the autopilot's writes from the author's); a
  commit hash fingerprints its metadata, so the rewrite changed every hash but no file; an
  index trades a little upkeep for much cheaper reading.
- **Decisions and trade-offs:** runs capped by counting, because fresh sessions cannot read
  usage; one review round for plans (cheaper, with acceptance tests as the backstop); unsigned
  commits instead of "Unverified" badges.
- **Revisit:** whether the effort ladder lowers the cost per step (the journal now records it),
  and the start-up context size measured with `/context`.
- **Next:** 2.3 slice 2, starting with its acceptance tests.

## Roadmap 2.2: angle sweeps for both drag laws
- **Merged:** PR #14, `0ea819a` (2026-10-29).
- **What it does:** the best launch angle with quadratic drag: a grid of 2.1 runs, the best
  grid angle refined by bounded Brent, and an accuracy estimate for that angle; a sweep panel
  on the quadratic-drag page (export, compare, reopen). The linear sweep is unchanged. Also
  adds the autopilot's daily allowance and push notifications.
- **Key concepts:** at a smooth maximum the curve is flat, so if the computed range is within
  ε_R of the true one, the best angle is within about 2√(ε_R/K) (to a quadratic
  approximation; a square root, so the angle is less certain than the range); validating against the vacuum answer (45°) and a weak-drag first-order result; a
  work budget (300 000 force evaluations) so a request finishes within the 30 s proxy limit.
- **Decisions and trade-offs:** a new model rather than an option on 2.1; the accuracy is
  labelled an estimate, not a bound; the best grid point is kept if it beats Brent's
  refinement.
- **Revisit:** why the angle accuracy scales with the square root of the range accuracy.
- **Next:** 2.3, simple, damped and driven oscillators.

## Roadmap 2.1: projectile motion with quadratic drag
- **Merged:** PR #13, `646e996` (2026-10-28).
- **What it does:** a new model and page for air resistance F = −c|v|v, with no exact 2-D
  solution, checked against the exact vertical rise (tan) and fall (tanh), terminal speed
  √(mg/c), the c → 0 limit, an energy balance and the hodograph invariant.
- **Key concepts:** validating without an exact answer; a wrong force law passes the 1-D
  references but fails energy and the invariant; the drag time S = ∫κ|v| dt as the solver's
  real cost; last-bit CPU differences need written tolerances.
- **Decisions and trade-offs:** a new model, not an option (keeps old runs replayable);
  the guard redesigned after measuring the planned one over-refuse 193 of 1007 runs;
  measured input rules (atol ≤ 1% of the slowest speed; flight ≥ 1 µs).
- **Revisit:** why exact step counts in replay can differ between CPUs.
- **Next:** 2.2, angle sweeps for both drag laws.

## Roadmap 1.6: comparison and export
- **Merged:** PR #12, `82ca0b2` (2026-10-25).
- **What it does:** pin a reference run and overlay a run of the same model, with a table
  of input and summary changes; recompute a stored run's series (digest-checked); export
  CSV in the browser and a versioned JSON record. Completes Phase 1.
- **Key concepts:** recompute, don't store (the digest proves a match); RFC 4180 and exact
  number round-trip; CSV formula injection (numbers exempt); relative change undefined at
  a zero reference; tolerances are not significance tests.
- **Decisions and trade-offs:** CSV made in the browser (covers unsaved runs and uploads);
  reference in the URL, not the database; same-model overlay only; a fresh reviewer per
  slice caught four bugs.
- **Revisit:** why "not bit-identical" no longer claims a cause.
- **Next:** Phase 2, starting with 2.1 quadratic drag.

## Roadmap 1.5: a usable experiment log; the autopilot
- **Merged:** PR #11, `d949170` (2026-10-24).
- **What it does:** the experiment log gets headlines written by each model, a lab filter and
  paging; a saved run reopens on its page with its inputs; Replay from the log shows the
  verdict; runs can have a name and a note (schema v3). Also adds the autopilot protocol,
  state and journal, and records the 1.6 plan (comparison and export).
- **Key concepts:** labels vs results (PATCH may change only the name and note); migrations
  that chain v1 → v2 → v3 in one transaction; a race condition in parallel e2e tests ("the
  newest row" was another test's run).
- **Decisions and trade-offs:** reopening fills the form but runs nothing; replays are saved
  only when asked; the autopilot never merges and pauses after 6 commits without the author.
- **Revisit:** why an uploaded file has to be supplied again to reopen or replay its run.
- **Next:** roadmap 1.6, run comparison and export.

## Roadmap 1.4: model registry, run record v2 and replay
- **Merged:** PR #10, `9ed5c21` (2026-10-23).
- **What it does:** one registry entry per model and one shared run path; run record v2 with
  an output digest, code identity and a backed-up migration of v1 logs; golden runs; replay
  with a verdict: identical, within tolerance or differs.
- **Key concepts:** a digest (SHA-256 of canonical JSON) shows bit-identity, not correctness;
  tolerances declared in advance, each with a reason; CI's CPUs changed the last bits
  (summation order), about 1e-15 relative.
- **Decisions and trade-offs:** golden runs pass on a matching digest, otherwise only within
  tolerance, with a warning saying so; each run records its CPU model; the original run is
  never changed, a replay is a new linked record.
- **Revisit:** why the same code and libraries gave different digests on another machine.
- **Next:** 1.5, a usable experiment log.

## Review fixes: Economy, Workspace UI and docs
- **Merged:** PR #9, `41ee90e` (2026-10-22).
- **What it does:** fixes the remaining review findings: the Solow convergence note's real
  reason, a fuller bit-identity check; a Workspace out-of-date note and status line, a
  Parameters panel never taller than the window; IB Foundations and roadmap wording.
- **Key concepts:** results marked out of date when the form no longer matches them; a
  worst-case uncertainty bound (IB rules) vs a typical spread (Monte Carlo).
- **Decisions and trade-offs:** the ROADMAP no longer says "verified" for what was not
  checked; a shared AssumptionsList replaces four copies.
- **Revisit:** why IB's uncertainty rules are exact for sums but only first order for
  products.
- **Next:** roadmap 1.4.

## Review fixes: Physics and Quant labs
- **Merged:** PR #8, `c80fd6d` (2026-10-21).
- **What it does:** fixes bugs found by reviewing all merged work: a false t = 0 landing,
  physical input limits, exact vertical launch, stray-quote rejection, private error
  messages, exact SD 0 for constant columns.
- **Key concepts:** an event at the starting point; limits on derived quantities (k = b/m);
  mutation checks prove a test can fail; middleware order decides which layer answers.
- **Decisions and trade-offs:** some previously accepted (absurd) inputs are now refused,
  each with a reason; near-vertical rounding left alone (it is rounding of the input).
- **Revisit:** why the t = 0 bug looked like *perfect* accuracy.
- **Next:** remaining Economy, Workspace UI and docs fixes; then 1.4.

## Claude Code project setup
- **Merged:** PR #7, `b041fc9` (2026-10-21).
- **What it does:** project skills (debugging, verification, TDD, grilling, status) and a
  cloud-session hook that installs dependencies.
- **Key concepts:** CLAUDE.md is the only memory that persists; a hook's stdout enters the
  context.
- **Next:** review fixes (PR #8).

## Roadmap 1.3: Quant Lab CSV import and dataset profile
- **Merged:** PR #6, `e8b3371` (2026-10-19).
- **What it does:** imports a CSV (or a bundled synthetic sample) and describes it: column
  types with reasons and overrides, missing values, exact duplicates, descriptive statistics,
  preview and charts. Descriptive only: nothing is inferred or predicted.
- **Key concepts:** parsing bytes → text → rows; strict type inference that flags ambiguity
  (`1,200`, `007`, `01/02/2024`, `NA` = Namibia); missing vs invalid; type-7 quartiles and
  sample SD (n − 1) vs IB's σ (n); overflow-safe statistics by power-of-two scaling; a hash
  identifies bytes, it does not prove the data are right.
- **Decisions and trade-offs:** no pandas yet (stdlib `csv` + NumPy, easier to control);
  datasets are request-only, never stored; base64 upload inside JSON so the strict schema
  applies; a request-size guard on every route.
- **Revisit:** why position-based overrides had to be cleared when the delimiter changes;
  why a one-column file cannot tell a blank line from an empty value.
- **Next:** roadmap 1.4, run record v2, model registry and replay.

## Roadmap 1.2: Physics pages in the shared workspace
- **Merged:** PR #5, `43bd4ce` (2026-10-16).
- **What it does:** the projectile and integrator pages use the same five-region workspace as
  the Solow page (Parameters, Visualisation, Results, Assumptions, Validation).
- **Key concepts:** UI refactor vs scientific engine (the numbers did not change, so the
  backend tests could not move); what "Validation" means on each page.
- **Decisions and trade-offs:** one component per region, reusing the Solow pattern rather
  than a new abstraction; Assumptions and Validation stacked full width because the error
  tables did not fit at half width.
- **Revisit:** which tests would catch a changed number, and which would not.
- **Next:** 1.3, the Quant Lab's first feature.

## IB Foundations track recorded (docs only)
- **Merged:** PR #4, `621f16c` (2026-10-16).
- **What it does:** records Track A, simpler IB-aligned simulations, as an additive track
  mapped to the official Physics (2025) and Economics (2024) guides.
- **Key concept:** additive means Track A never replaces, reorders or blocks Track B.
- **Revisit:** whether and when to interleave a Track A module (A2 is optional).

## Roadmap 1.1: Economy Lab, Solow growth model
- **Merged:** PR #3, `04e5c30` (2026-10-15).
- **What it does:** a discrete-time Solow model with a savings-policy experiment, in the
  first version of the shared workspace, with per-run checks.
- **Key concepts:** steady state and convergence; the golden rule (s = α); computing
  `n + g + ng + δ` and `1 − ρ` directly to avoid cancellation; proofs vs tests vs empirical
  bounds.
- **Revisit:** `docs/ECONOMY_LEARNING_GUIDE.md` exercises.

## Phase 0: Physics foundation, integrator study and angle sweep
- **Merged:** PR #1, `543b98e`, and PR #2, `0636ae9` (2026-10-15).
- **What it does:** projectile motion with linear drag solved exactly and numerically; a
  from-scratch convergence study of Euler, RK4 and Verlet; range against launch angle.
- **Key concepts:** exact vs numerical solutions; convergence order and log-log plots; a
  pre-declared fit rule; floating-point rounding and catastrophic cancellation.
- **Revisit:** `docs/LEARNING_GUIDE.md` checkpoints and exercises.
