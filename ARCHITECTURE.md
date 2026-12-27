# Architecture

SimForge is a **modular monolith**: one deployable backend and one frontend, with strict
internal boundaries between modules. This document records the structure and the reasoning
behind it.

## System overview

```
Browser ──► Next.js (TypeScript, :3000) ──/api/* proxy──► FastAPI (Python, :8000)
              │  UI, charts, form UX                         │  body-size guard, HTTP layer
              │                                              │  (validation, errors)
              │  types generated from OpenAPI                ▼
              │                                        Scientific core (NumPy / SciPy)
              │                                              │  pure functions, no I/O
              │                                              ▼
              └──────────────────────────────────────  SQLite experiment log
```

## Repository layout

```
simforge/
├── backend/                         Python 3.12, managed by uv (uv.lock pins everything)
│   ├── src/simforge/
│   │   ├── core/                    Shared: StrictModel base, run metadata, hashing, errors
│   │   ├── numerics/                Model-independent methods written from scratch:
│   │   │   ├── fixed_step.py          Euler, RK4, symplectic Euler, velocity Verlet, fixed-step
│   │   │   │                            driver, stability functions, harmonic closed forms
│   │   │   ├── events.py              locating an event between nodes (linear, cubic Hermite)
│   │   │   ├── workbench.py           model-free convergence driver and energy envelope
│   │   │   ├── sweep.py               1-D sweep driver: Brent refinement of a grid maximum,
│   │   │   │                            curvature, peak count, work budget (2.5)
│   │   │   └── convergence.py         order fitting and local orders
│   │   ├── economy/solow/           Solow growth model: simulation.py (pure engine),
│   │   │                              schemas.py, model.py (assumptions, units, per-run checks)
│   │   ├── economy/multiplier/      Keynesian dynamic multiplier (3.1): the same three files
│   │   ├── economy/ad_as/           AD-AS, short and long run (3.2): the same three files
│   │   ├── economy/nk3/             backward-looking three-equation NK model with Okun's law (3.3): the same three files
│   │   ├── economy/shocks.py        shock paths shared by Economy Lab models (3.1, 3.2, 3.3)
│   │   ├── economy/equations.py     `Equation` and the illustrative-output note (3.1)
│   │   ├── physics/projectile/      One model = one package:
│   │   │   ├── analytical.py          exact solution (pure NumPy/SciPy)
│   │   │   ├── numerical.py           ODE integration (pure NumPy/SciPy)
│   │   │   ├── model.py               orchestration + assumptions, units, model version
│   │   │   ├── schemas.py             validated request/response contract (Pydantic)
│   │   │   ├── integrator_study.py    convergence study engine (Verlet, stability, fit rule)
│   │   │   ├── landing.py             landing and apex events shared by both drag solvers (2.4)
│   │   │   ├── integrator_model.py    study orchestration + assumptions
│   │   │   ├── integrator_schemas.py  study API contract
│   │   │   ├── quadratic_reference.py quadratic drag: exact vertical flight, terminal speed,
│   │   │   │                            hodograph invariant, proved bounds (roadmap 2.1)
│   │   │   ├── quadratic_numerical.py quadratic drag ODE solve (state x, y, vx, vy, W)
│   │   │   ├── quadratic_model.py     guard, references, diagnostics, per-run checks
│   │   │   ├── quadratic_angle_sweep.py quadratic-drag angle sweep: a grid of 2.1 runs,
│   │   │   │                            Brent refinement, accuracy estimate, work budget,
│   │   │   │                            aggregated checks (roadmap 2.2)
│   │   │   └── quadratic_schemas.py   quadratic-drag API contract and input rules (both
│   │   │                                quadratic models)
│   │   ├── physics/sweep_checks.py  one check aggregated over a sweep's runs (2.5)
│   │   ├── physics/oscillator/      Harmonic oscillator (roadmap 2.3; route in api/routes/oscillator.py, page /physics/oscillator):
│   │   │   ├── analytical.py          exact solution in every regime, scale X, resonance curve
│   │   │   ├── numerical.py           scaled ODE solve (xi, eta and both works), maxima events
│   │   │   ├── model.py               stiffness guard, run-cost budget, measured checks, series
│   │   │   ├── schemas.py             request/response contract and input limits
│   │   │   └── integrator_{study,schemas,model}.py  methods study (roadmap 2.4; route /oscillator/integrators)
│   │   ├── physics/collisions/      1-D collisions (4.1) and discs in a box (4.2); route in api/routes/collisions.py, page /physics/collisions:
│   │   │   ├── engine.py              event-driven motion: candidates, anchors, restitution, collapse label
│   │   │   ├── model.py               work budget, exact samples, bookkeeping, checks CL-C1 to CL-C4
│   │   │   ├── schemas.py             request/response contract, input limits and presets
│   │   │   ├── engine_discs.py        2-D events: stable contact-time root, impulses along the line of centres
│   │   │   ├── discs_model.py         work budget, exact samples, bookkeeping, checks CD-C1 to CD-C4
│   │   │   └── discs_schemas.py       discs request/response contract, input limits and presets
│   │   ├── physics/orbits/          two-body orbits from Kepler's equation (4.3); route in api/routes/orbits.py, page /physics/orbits; long-run integrator comparison (4.4, integrator_*.py), page /physics/orbits/integrators
│   │   ├── physics/three_body/      three equal stars on one figure-eight path (numerical, two accuracies); route in api/routes/physics_more.py, page /physics/three-body
│   │   ├── physics/kinetic/         hard-disc gas (4.5): engine_gas.py (event queue), speed_law.py, gas_schemas.py, gas_model.py; route api/routes/kinetic.py, page /physics/gas
│   │   ├── quant/profiling/         Dataset profile: limits.py, parsing.py (bytes -> text table),
│   │   │                              inference.py (cell and column types), statistics.py,
│   │   │                              model.py (orchestration, checks), schemas.py, samples/
│   │   ├── quant/data/              Shared data layer (5.1): recipe.py (steps), clean.py (apply,
│   │   │                              log, CleanTable), table.py (load_table), model.py, schemas.py;
│   │   │                              explore.py (r1, subset, gaps) + explore_model.py (5.2)
│   │   ├── quant/stats/             Statistics (5.3-5.4): correlation.py (r, r_s, p, Fisher interval),
│   │   │                              correlation_model.py, coverage.py + coverage_model.py
│   │   │                              (seeded interval-coverage simulation); ols.py (QR fit,
│   │   │                              refinement, classical and HC errors), diagnostics.py (Cook's,
│   │   │                              BP, JB, DW, Q-Q), ols_model.py, ols_coverage.py +
│   │   │                              ols_coverage_model.py; schemas.py
│   │   ├── quant/series/            Time series (5.5): load.py (one column in date order, gaps
│   │   │                              refused), transforms.py (returns, rolling SD),
│   │   │                              autocorrelation.py (ACF, PACF, bands, Ljung-Box),
│   │   │                              stationarity.py (ADF, KPSS by statsmodels), decompose.py
│   │   │                              (STL), numerics.py, model.py, schemas.py; forecasting
│   │   │                              (5.6): forecast.py (baselines, AR(p) by QR, ψ-weights),
│   │   │                              evaluate.py (rolling origin, MASE), forecast_model.py,
│   │   │                              forecast_coverage.py + forecast_coverage_model.py
│   │   ├── quant/backtest/          Backtesting (6.1): engine.py (signals window by window,
│   │   │                              one-bar delay, costs, equity, metrics, break-even),
│   │   │                              model.py, schemas.py; 6.2: walk_forward.py (folds,
│   │   │                              selection, joined path), uncertainty.py (Lo, Mertens,
│   │   │                              stationary bootstrap), walk_forward_model.py,
│   │   │                              sharpe_coverage.py + sharpe_coverage_model.py;
│   │   │                              6.3-6.4: overfit.py (E[max of N], rank correlation,
│   │   │                              shuffle null, PSR, DSR), overfit_model.py
│   │   ├── persistence/             SQLite experiment log (stdlib sqlite3)
│   │   ├── api/                     FastAPI routes (physics, oscillator, economy, quant, experiments; each
│   │   │                              model's registry entry sits next to its route),
│   │   │                              app.py (app factory, OnDemand for the public site),
│   │   │                              runs.py (ModelEntry + the shared run path), registry.py
│   │   │                              (every model by id), recording.py (run metadata +
│   │   │                              experiment log), errors, body_limit.py (request-size guard),
│   │   │                              rerun.py (the refusals shared by replay and recompute),
│   │   │                              replay.py, outputs.py (recomputed outputs, roadmap 1.6)
│   │   ├── config.py                Settings from SIMFORGE_* environment variables
│   │   ├── packed_libraries.py      Unpacks pandas and statsmodels on the public host
│   │   └── main.py                  The whole API, for a server of your own
│   ├── tests/                       pytest: physics/, economy/, quant/ (reference tests), api/,
│   │                                persistence
│   └── scripts/export_openapi.py    Writes the API contract for the frontend
├── frontend/                        Next.js 16 App Router, React 19, TypeScript (strict)
│   ├── src/app/                     One folder per page (55 routes). The menu in lib/nav/menus.ts
│   │                                lists them; every study a model offers has its own route,
│   │                                e.g. /physics/projectile/best-angle, /economy/nk3/monte-carlo
│   ├── src/components/              Workspace (shared layout, used by every model page), Bench
│   │                                (the same layout for studies without a stored-run
│   │                                workspace), GraphTabs, playback (the moment the scene and
│   │                                the graphs share), animation/ (the scenes and the player),
│   │                                one <Model>Lab and <Model>Results per model,
│   │                                AngleSweepPanel (the shared SweepPanel and a per-model
│   │                                SweepAdapter), Nk3Studies, ChecksTable,
│   │                                NumberField, PlotlyChart, ExperimentLog; the reference run
│   │                                and export pieces: useReferenceRun, ReferenceRunPanel,
│   │                                ComparisonTable, CsvDownloads
│   ├── src/lib/api/                 openapi.json + generated schema.d.ts + typed client;
│   │                                models.ts narrows a response to one model by its id
│   ├── src/lib/export/              csv.ts (RFC 4180 writer, formula guard), tables.ts (what
│   │                                each model exports as CSV)
│   ├── src/lib/reference/           overlay.ts (a reference run's curves per chart),
│   │                                compare.ts (input and summary differences)
│   ├── src/lib/fields.ts            Schema-driven form fields for every lab (bounds and integer
│   │                                types read from openapi.json); lib/projectile and lib/economy
│   │                                list each model's fields; lib/quant encodes uploads
│   └── e2e/                         Playwright full-stack tests
├── scripts/                         setup.sh, dev.sh, check.sh (used locally and mirrored in CI)
├── .github/workflows/ci.yml         backend, frontend, api-contract, e2e jobs
├── .claude/                         Claude Code setup: skills/ (project skills, sources in
│                                    SOURCES.md) and a SessionStart hook that installs
│                                    dependencies in cloud sessions
└── .devcontainer/                   Reproducible cloud dev environment (Codespaces etc.)
```

## Key decisions

### 1. Modular monolith, not microservices
All three labs share validation, metadata, persistence and deployment. Separate services
would add network boundaries, deployment and versioning work without any benefit at this
scale. Boundaries are enforced by package structure instead: `physics/` never imports
`api/` or `persistence/`. A module could be extracted later if it ever needed to be.

### 2. The scientific core is pure and framework-free
`analytical.py` and `numerical.py` take a frozen dataclass of floats and return arrays. They
know nothing about HTTP, JSON or databases. This means they can be:
- tested directly and quickly (about 1 s for the full suite),
- reused from notebooks or scripts,
- reasoned about mathematically, with no hidden state.

Pydantic lives at the boundary (`schemas.py`). `model.py` is the only place that converts
between the two.

### 3. Validation at the boundary, with stated units
Every schema inherits `StrictModel`, which:
- rejects unknown fields (`extra="forbid"`), so a typo is an error rather than a silent default;
- rejects `NaN`/`±Infinity` (`allow_inf_nan=False`). This matters because Python's `json`
  parser accepts these non-standard literals;
- is immutable once validated.

Field descriptions state SI units, and every response includes a `units` map and the model's
`assumptions`. Valid inputs that the model cannot handle well (for example a stiff problem
sent to an explicit solver) raise `ModelDomainError` and produce a 422 response with an
explanation.

Bounds are physical, not just "positive". A bound such as `mass > 0` still admits 1e-305 kg,
where the arithmetic overflows. The projectile therefore has floors (mass ≥ 1e-6 kg, speed
≥ 1e-3 m/s) and a limit on the *combination* that the physics depends on, the drag rate
`k = b/m ≤ 1e4 s⁻¹`. A test runs every corner of the allowed space and requires a result or a
422 with a reason, never a 500. Validation errors echo the rejected input back to the
client, as FastAPI does by default, except that file content (`content_base64`) is always
replaced by a note, and so are long strings in the echoed input or field location.

### 4. One source of truth for the API contract
Backend Pydantic schemas → `openapi.json` → `openapi-typescript` → `schema.d.ts`. The
frontend's types *and* its form bounds come from this file. A CI job regenerates both files
and fails if they differ from what is committed, so the frontend and backend cannot drift
apart without anyone noticing.

### 5. The experiment log stores inputs, not outputs (plus a fingerprint of the outputs)
Each saved run records validated inputs, a SHA-256 hash of their canonical JSON, the model
version, library versions and summary metrics. Time series are deliberately not stored:
models are deterministic, so the inputs together with the versions are the reproducible
record. The stdlib `sqlite3` module is used because there is one table and no ORM is
needed yet. A `schema_version` table guards against silent incompatibility.

**Run record v2 (roadmap 1.4).** Two hashes answer two different questions:
- the **input hash** says the same *question* was asked;
- the **output digest** (SHA-256 of the canonical JSON of the full response without its run
  metadata) says the same *answer* came back. JSON writes each float in its shortest exact
  form, so equal digests mean every output value is bit-identical. It is returned with every
  run, so anyone can recompute it from the response.

v2 records also store the CPU model (another processor can round the last bits differently,
which CI showed) and the git commit of the code that ran (`SIMFORGE_GIT_COMMIT` if the
deployment sets it, else the checkout's commit with `-dirty` if it has changes, else
`unknown`) and the Python implementation, plus `record_version` and `replay_of` (the run a
replay reproduced). **Migration:** a v1 log is copied to `<name>.v1.bak`, then three columns
are added in one real transaction (Python's `sqlite3` would otherwise commit before each
`ALTER TABLE`; a test shows a failed migration leaves nothing half done). Old rows are never
rewritten: they read as v1 records with no digest. A log newer than the code is refused.
**Golden runs** (`tests/api/golden_runs.json`, checked by `tests/api/test_golden_digests.py`)
pin the outputs of fixed inputs for each model version, so outputs cannot change without a
version bump. On the pinning machine the digest must match; elsewhere the summary must agree
within the declared replay tolerances. They guard against regressions; they are not evidence
of correctness.

### 6. The browser talks only to Next.js
Next.js rewrites `/api/*` to FastAPI. This avoids CORS configuration in normal use and keeps
the backend address out of client bundles. CORS is still configurable for direct API clients.

### 7. Charts: Plotly, loaded lazily
Plotly gives zoom, pan, hover and export for free, which suits exploratory science. It needs
`window`, so `PlotlyChart` imports it inside an effect. Data drawn in "black" uses `INK`
(`lib/charts/ink.ts`), which the wrapper turns into the theme's text colour. The wrapper is about 50 lines
instead of a dependency on `react-plotly.js`. It also says what a chart cannot show: a note
under a log axis counts the values of 0 or below that are left out, and a failed load of the
library is an alert, not an empty box (2026-12-10). Pages load `plotly.js-cartesian-dist-min` (1.4 MB),
Plotly's own build without 3D, maps and WebGL; only a chart of more than 2,000 points
(`scattergl`) or a scatter matrix (`splom`) loads the whole library (4.6 MB) (2026-12-24). A new trace type must be
in the small build or in `NOT_FLAT`: the small build draws an unknown one as an empty graph, with no error. An unexpected error while drawing a page
reaches the app's error boundary (`app/error.tsx`) instead of blanking the page.

### 8. Tooling
| Concern | Backend | Frontend |
|---|---|---|
| Dependencies | uv + `uv.lock` | npm + `package-lock.json`, exact versions |
| Lint / format | ruff | ESLint (next config), Prettier |
| Types | mypy `--strict` + pydantic plugin | `tsc` strict + `noUncheckedIndexedAccess` |
| Tests | pytest, warnings are errors | Vitest + Testing Library; Playwright E2E |

### 9. Generic numerics live apart from any model
`numerics/` holds methods that know nothing about physics (Euler, RK4, order fitting). A
problem supplies a right-hand side `f(t, y)`. Problem-specific schemes stay with their
problem; velocity Verlet with implicitly solved linear drag, for example, lives in
`physics/projectile/integrator_study.py`, because its exact implicit solve depends on the
force law. The oscillator methods study (roadmap 2.4) reuses `numerics/` directly (decision 21); orbits will too.

### 10. One experiment-log path for every model, and a model registry
Every endpoint, in every lab, records runs through one helper (`record_run` in
`api/recording.py`). It moved there from the physics routes when the Economy Lab became the
second lab to need it. Each model hashes exactly the inputs that affect its numbers and
stores a small, model-specific summary.

Since roadmap step 1.4 each model describes itself once, as a `ModelEntry` (`api/runs.py`)
placed next to its route: how to compute it, which inputs are hashed, what summary is stored,
how the response is built, and how to **rebuild a request from stored inputs**. Every model
endpoint is one call to `execute(entry, ...)`, and `api/registry.py` lists the entries by
model id. Replay looks a stored run's model up in the registry and goes through the same
entry, so a replay asks exactly the question the original asked, computed by the same code.
The registry is a plain tuple and a lookup function, not a plugin framework; all five models
in all three labs needed it. Introducing it changed no response: every endpoint's full
response was compared byte for byte before and after. The frontend's experiment log renders a one-line
"key result" per model (step 1.5 on the roadmap replaces the per-model branches with
headlines supplied by a model registry).

### 11. One scientific workspace for every lab
`components/Workspace.tsx` lays out every model page the same way (layout of 2026-12-22, which
replaced five stacked sections):

- **Left:** the settings (**Parameters**), the run button, and one or two "Try this" questions.
- **Right:** the moving picture, where the model has one, with its play bar; below it one graph
  at a time behind tabs (`GraphTabs`), and the **key numbers** with one sentence saying what the
  last change did (`lib/workspace/readings.ts`: it compares two results and names the setting
  that changed; with more than one changed it says so and names no cause).
- **One run button, always.** A scene that plays brings the bar with the run button in it
  (`RunBar`); a scene that draws a still has none, so the workspace adds one (`RunBarIfMissing`
  in `playback.tsx`, which counts the bars on the page).
- **Folded below:** "Full results, checks and assumptions", which holds **Results**,
  **Validation** and **Assumptions**. **Validation** still answers "how do we know these numbers
  are right?" and nothing in it was removed.

**What limits the numbers is never folded away.** A failed check, a check without a verdict, a
run that stopped early, a gas that has not settled or a note about an untidy data file is listed
beside the key numbers (`lib/workspace/warnings.ts`). Key numbers are rounded for reading and say
how they were obtained; full precision stays in Results.

Each region is a labelled section, so tests and screen readers can find it. The component only
arranges content; each model supplies its own form, scene, charts and tables, split into one piece
per region (e.g. `ProjectileCharts`, `ProjectileValidation`, `IntegratorOrders`).

**The page explains itself where the reader is looking**, with no separate instructions. The
subtitle is the question the page answers, the graph's lines are named for what they stand for,
one thing to try sits beside the settings, and the model's description and limits are in the fold, as
"How the model works" (`ModelPage`). Right under the run button (at the top of the result on
`Bench` pages), `WhatHappened` says what the last change did (`changeSentence`) and why
(`lib/workspace/explain.ts`). A reason is given only when exactly one setting changed and the
numbers of the two runs bear it out; otherwise the page gives none. The sentence reports the reading the
changed setting is about, or the first one that moved. A loaded preset (`Presets`) or a switched case is
named instead of counted, until a setting is edited, and a preset that moves several settings is
called a different experiment, with no before and after. Two settings are named together, and all the
edits to one shock count as one change. `whyProjectile.ts` covers all
six projectile settings; the Solow and Monte Carlo rules are in `explain.ts`. Their tests check every
claim against separately computed runs over a grid of settings, and `e2e/explain.spec.ts` checks
them against real ones.

**Every page answers its question.** `lib/workspace/answers/` has one function per model that
reads the result and answers the page's question in the question's own words, never with a bare yes
or no. It returns null when the numbers support none of its sentences. The integrator studies always give
the measured error and never call an energy or an orbit "kept": the claim that an energy error
doesn't drift is made only where it is proved (symplectic methods with ωh < 2).

**The answer is lettered on the graph.** `lib/workspace/points.ts` ties a phrase of the answer
("in year 42") to a point of a line already drawn, and `AnswerPoints` puts the same A, B, C on both.
A mark is always read from the drawn data, never worked out separately; a phrase the answer doesn't
use, or a line the graph doesn't have, gives no mark. On bars the letter sits at the bar's end. Legends name what a line stands for; how it was
computed is said in the note under the graph and in the fold.
Axes are named in words, with the symbol only where a formula on the page uses it; `PlotlyChart` wraps
a name that is longer than its axis (`wrapName`), and a test refuses an axis named by a symbol alone.

**A run is named where it is saved.** `RunName` sits under the answer on every page that saves runs
(`SaveRun` on the Quant pages) and writes through the same `PATCH` as the experiment log.

**The top of the site.** `SiteNav` opens each menu as one panel as wide as the screen: a column per
topic, then the question of the page being pointed at and a link to the lab's own page (`index`).
Topics are drawn by `LabFigure`: small SVG curves from each topic's own formula, hidden from screen
readers. A new topic in `menus.ts` needs a drawing there; `LabFigure.test.tsx` fails without one.
The home page's launcher is the full-width scene behind the heading. `LaunchStage` gets the
heading's measured height (`clear`), so the path never crosses the text, and takes its colours from
`.home-scene` in `globals.css` (`night`), which turns to night in a dark theme.

**Light and dark.** `lib/theme.ts` keeps `data-theme` on `<html>`, set by a small script before the
first paint. It follows the device until a visitor picks the other theme with `ThemeSwitch`, kept in
that browser. Dark styles hang on `:root[data-theme="dark"]`, never on `prefers-color-scheme`, and
charts redraw when the attribute changes.

**Found from outside.** `app/sitemap.ts` lists every page for search engines, read from the folders at build
time; `app/robots.ts` points to it and keeps `/api/` out. A shared link shows `app/opengraph-image.png`, a
screenshot of the home page to retake when that page changes. The public address is in `lib/site.ts`.

**Pages about SimForge itself.** `/` (a small launcher computed in the browser from the exact no-air
formula, then the questions), `/guide`, `/faq` and `/about` are static and linked from the footer
(`SITE_LINKS`), so the menu bar holds simulators only. `lib/nav/menus.ts` and
`lib/nav/foundations.ts` are the one list of pages and questions; the menus, home page, guide and
experiment log read it, and `lib/nav/pages.test.ts` checks it against each page's source. The
pictures in `public/guide/` (light and dark) are screenshots of real pages and have to be retaken
when those pages' layout changes.

**A data page is never empty.** With no dataset chosen, a Quant page offers one suited sample
(`NeedsData`): one unsaved profile request, then the column names are filled in.

**Studies have their own pages.** Best angle, resonance, the four NK3 studies, cleaning,
out-of-sample and the interval simulations used to sit below another model's page. Each now has
a route and a menu entry. Those that are not a stored-run workspace use `Bench`: settings left,
result right, with the same change sentence, key numbers and guess. `lib/workspace/settings.ts` names
each setting for the sentence, and its test fails when a setting of a starting run has no name.

**A page opens on a real run.** `public/starting/<model id>.json` holds the request a page's default
form sends and the server's answer to it. `useStartingRun` shows it when the page opens, and it counts as
the run before the visitor's first one. It is not saved and has no run id of its own. The files are
written by `scripts/starting-runs.mjs`, which presses each page's own run button, so the defaults are
kept in one place. `tests/api/test_starting_runs.py` needs one file per model and computes each one again:
a model that changes without its file being remade fails there. `e2e/starting-runs.spec.ts` checks
the other half: that each page's form still sends the stored request. A page opened on a saved run shows
that run instead (decision 42).

**Guess first.** While the settings differ from the result, `GuessFirst` asks whether the headline number
will go up, down or stay the same. It can be ignored. `lib/workspace/guess.ts` marks the guess from the two
results, with the same rounding the page shows, so "stayed the same" means the number on screen did. It asks
nothing when the next run can't be compared (`comparable`), such as after a change of data file.

**Two comparisons.** An economy run has a before and an after of its own (a market before and after a
shift). `hasOwnBefore` names those models: there the change sentence ends "since your last run" and the
answer starts "In this run:".

**A refusal belongs to its settings.** `useRefusal(key)` keeps the server's message with the settings that
were sent, and shows it only while the form still holds them.

**Words on this page.** `lib/words.ts` has one plain line for each term a page shows; `ModelPage`
lists the ones its page uses.

**Real-life scene on top, data below.** The scene carries text labels where they help (the
cannon: angle, maximum height, range); the graphs mark the start, the highest point and the
finish with solid dots and no text.

The workspace also owns three behaviours every page needs:
- **Placeholders.** A page passes each region's content, or `null` before there is a result,
  plus one placeholder text per region.
- **Out-of-date results.** Each page remembers the inputs its result was computed from (one
  string of all the form's values). When the form no longer matches, the page passes a
  `staleNote` and the workspace marks the key numbers, Visualisation, Results and Validation.
  Old results stay visible, labelled, rather than disappearing or passing as current. The
  `Bench` studies keep the same rule with their own note.
- **One short live status line.** Screen readers hear "Running…" and "Run complete. Showing run
  …", not every chart and table (the regions themselves are not live).

Shared pieces used by all three labs: `ChecksTable` (decision 12) and `AssumptionsList`.
Chart components are wrapped in `React.memo`, so typing in the form does not redraw Plotly
charts. The Parameters panel is sticky but never taller than the window; a long form scrolls
inside it.

### 12. Per-run validation is data, not decoration
A model can return `checks`: each has a value, an optional limit, a pass/fail/info status and
a *kind* (exact identity, numerical diagnostic or informational). The Validation section
renders them. They describe one run; proofs and grid evidence live in
`SCIENTIFIC_VALIDATION.md` and the test suite, and the page says so. When the dataset profile
became the second model to report checks, the `ValidationCheck` schema moved to
`core/schemas.py` (its OpenAPI name is unchanged) and the table moved from `SolowResults` to a
shared `ChecksTable` component; the Solow page renders exactly as before.

**A check that cannot fail gives no verdict** (review 2026-11-10). A threshold that allows an
error larger than the quantity itself (above 100%) is reported with `passed = null` and a
note, not as passed: the quadratic-drag model and its sweep (v1.0.1, a version bump because
stored responses can differ) and the oscillator. A sweep's aggregate is failed if any run
failed, else no verdict if any run had none, else passed. The three Phase 0 physics models
gained `checks` in roadmap 2.4: the projectile and its linear sweep in slice 3 (v1.1.0), the
integrator study in slice 4 (v1.1.0, with the landing-time order checks).

### 13. Imported datasets live for one request; their identity is a hash
An uploaded CSV is sent as base64 inside the JSON body, so it goes through the same strict
schema, OpenAPI contract and error handling as every other request. (A multipart form upload
would need another dependency and spools large files to temporary disk.) The bytes exist only
in memory while the profile is computed: they are not written to disk, the database or the
logs, and the server keeps nothing afterwards. The browser keeps the file in memory so the
user can re-profile it with different settings; reloading the page discards it.

Identity, not storage: a profile is determined by the model version, the SHA-256 of the exact
bytes and the canonicalised options (markers sorted and de-duplicated, overrides sorted).
`input_hash` covers all of them, so changed settings can never be mistaken for an earlier
result; the page also marks a result stale as soon as any setting differs from the one it was
computed with. A hash identifies bytes; it is not evidence that the data are accurate. Saving
to the experiment log is opt-in and stores only the hash, size, options and counts: no rows,
file name or column names (overrides refer to column positions). The options do include the
missing-value markers the user typed; a marker is, by definition, text that occurs in the
data, so markers should be generic tokens (`NA`, `-999`), not personal values. Replay (roadmap 1.4)
will ask for the file again and check the hash. Because identity is the bytes, an upload whose
bytes equal a bundled sample is reported as that sample (`source: "sample"`, its `sample_id`),
whichever way it arrived, so it replays without the file and with an identical verdict
(2026-12-10; before, the provenance label alone made such a replay "differs"). The model stays
v1.0.0: no output changes for any other input, and a version bump would refuse every stored
profile's replay (409). An exception to "outputs change only with a version bump": such
an upload saved before the change still replays "differs", on `source` and `sample_id` alone.
Three bug fixes of 2026-12-22 are exceptions for the same reason (versions kept, so every other
stored run still replays): an OLS run holding a robust error that was only rounding noise, and any
run whose recipe forward-filled past an invalid cell, replay as "differs"; a backtest with a price
move above 10¹²-fold, or a projectile with a drag rate between 0 and 1e-200 s⁻¹, is refused.
The options added on 2026-12-23 to three IB models (taxes, inequality, describing data) are an
exception too: no earlier number changes, but the responses gain fields and edited text, so an
older run replays as "within tolerance" and not "identical".
The wind added on 2026-12-24 to `physics.projectile` and `physics.projectile.quadratic_drag` is the
same kind of exception: with no wind (the default) every number is bit-identical to before, and the
response gains one input, `wind_speed`. Only these two requests take it; their parameter classes
subclass the shared ones, so the sweeps, the integrator study and the drag comparison refuse it.
Because there is no authentication, the
experiment log is visible to anyone using the deployment; no stronger isolation is claimed. The
public site therefore stores no runs (decision 37).

Parsing uses the standard `csv` module and statistics use NumPy. Pandas arrived in Phase 5
(the author's decision of 2026-12-10), but its CSV reader is still not used: it pads short
rows, treats strings such as "NA" as missing and guesses types by default, all of which this
feature must control explicitly.

**Cleaning recipes and the shared data layer (roadmap 5.1).** `quant/data/` is the one path
from a source to an analysis table for every Phase 5 model: bytes → the 1.3 text table →
an ordered recipe of named steps → `CleanTable` (typed accessors with validity masks). Pandas
holds the table during the recipe as `object` columns of Python `str`, so cells stay
byte-identical; 1.3's classification decides what each cell is, computed once per distinct
text and permuted with the rows. A recipe names columns and holds values from the file, so it
is treated like the file: the request carries it, the input hash covers its SHA-256, and a
saved run stores only that hash and its length. Replay asks for the recipe again
(`replay_needs_recipe` on the log, a `recipe` field on replay and recompute requests), checks
its SHA-256 before use and passes it to the model's rebuild under `recipe_supplied`. The body
limit has room for a 32 KiB recipe escaped six-fold, so an oversized recipe is a 422 that
names the limit, never a bare 413. The browser keeps the chosen file, options and recipe in a
`QuantDataProvider` around every `/quant` page, in memory only.
The provider also holds the saved run last reopened, so its settings are applied again once its file is
chosen, on the page itself or on the dataset page (decision 43). A run
stores the file's SHA-256 and column positions, so `lib/quant/reopen.ts` fills in the column
names only when the chosen file has that hash and no recipe was used. The hash, not the file's
name, also decides whether a result on the page is stale.

**Exploration (roadmap 5.2).** `quant.data.explore` loads the cleaned table with
`load_table` and reuses 1.3's `numeric_stats` (through the shared `numeric_summary`) for every
summary; only the lag-1 autocorrelation (`quant/data/explore.py`, corrected two-pass centring,
`math.fsum`), the subset rule and the gap finder are new. Charts receive a stated subset
(every k-th complete row, at most 5,000 scatter or 10,000 time points), so the response is
bounded by the caps, not the file: the largest measured is about 2.9 MB (10,000 dated rows of
8 full-precision columns). Saved runs store the chosen columns
as **positions in the cleaned table**, never names; the rebuild loads the cleaned table to map
positions back to names, so a replay needs the file and recipe as for 5.1.

**Correlation (roadmap 5.3).** `quant/stats/` is the statistics package that 5.4 (OLS) joins.
`quant.stats.correlation` loads the cleaned table as 5.2 does and stores columns as positions;
the pure functions in `correlation.py` take float arrays and know nothing about tables. SciPy
supplies only quantiles, CDFs and ranks; r itself is SimForge's own (scaled, corrected
two-pass, `math.fsum`), checked against NIST StRD and exact fractions. The pair scatter on the
page is a separate 5.2 explore call for two columns, so the correlation response holds numbers
only (28 pairs at most). `quant.stats.correlation.coverage` is a separate seeded model with no
dataset: its inputs are its settings, so a stored run replays without any file, and its cost is
capped by a `WorkBudget` (20,000,000 units; the worst request takes about 4.4 s).

**Regression (roadmap 5.4).** `quant.stats.ols` follows the same shape: the model loads the
cleaned table, keeps the rows complete in the response and every predictor, and stores the
response, predictors and optional date column as positions. `ols.py` is pure and never forms
XᵀX: power-of-two column scaling, pivoted QR from SciPy, and one refinement step on a residual
computed exactly (Dekker products, `math.fsum`), checked against all 11 NIST StRD linear
regression files and exact fractions. `diagnostics.py` reuses `fit()` for the Breusch-Pagan
auxiliary regression. In 5.4 statsmodels was a development dependency only, used by tests as
an independent implementation; from 5.5 it is a runtime dependency (below). The plots carry at most 5,000 points
(every k-th by fitted value, stated). `quant.stats.ols.coverage` is a separate seeded model like
5.3's (one log-normal design per seed, `WorkBudget` 20,000,000; the worst request takes about
0.7 s).

**Time series (roadmap 5.5).** `quant.series.analyse` loads the cleaned table and reads one
column through `quant/series/load.py`, the shared series loader 5.6 reuses: date order by a stable
sort (`quant/data/order.py`, shared with exploration and regression), and a refusal, never a
bridge, for a missing value, a missing date or a repeated date. The pure core (transforms,
rolling SD, ACF, PACF, Ljung-Box) is SimForge's own code; ADF, KPSS and STL call statsmodels,
now a runtime dependency (decided 2026-12-10), always on a power-of-two-scaled copy. statsmodels
reports problems through Python's global warnings filter while requests run in a thread pool,
so each call records warnings under one lock (`stationarity.py` states the accepted overlap). The
stored inputs are the column positions and the settings as sent (nulls stay null, so a replay
re-derives the defaults); the stored summary holds counts, flags and the statsmodels version,
so a replay under a different statsmodels shows a mismatch. The version is not put in the run
metadata's environment, which would change every model's stored environment.

**Forecasting (roadmap 5.6).** `quant.series.forecast` reuses the 5.5 loader and adds no
dependency: the four baselines and the AR(p) are SimForge's own code (`forecast.py`), the AR fitted
through one unpivoted QR whose R also gives every lower order's RSS, so the AIC search costs one
factorisation. `evaluate.py` holds the rolling origin; the training slice `y[:t].copy()` is made in
one place, the no-look-ahead guarantee a perturbation test checks. Every bound that depends on T is
refused before any fit, and the work (Σ n_eff·(columns + 4) over all fits, an upper bound from T and
the settings alone) is charged to a `WorkBudget` of 150,000,000 before running. Stored inputs are
the column positions and the settings as sent; the summary holds counts and the resolved settings.
`quant.series.forecast.coverage` is a separate seeded model like 5.3's and 5.4's.

**Backtesting (roadmap 6.1).** `quant.backtest.run` reuses the 5.5 loader and adds no dependency.
`quant/backtest/engine.py` is pure NumPy: a fixed menu of rules as functions of the prices up to
each close, a one-bar delay (wₜ = sₜ₋₁), costs charged from equity at the trade, and point
metrics. The no-look-ahead guarantee is structural (each window statistic is reduced on its own,
on prices rescaled by an exact power of two, so a prefix gives bit-identical signals) and tested
(truncation at every t; a deliberately leaky rule fails), and every run repeats the truncation at
5 cuts. Buy-and-hold over the same span is always computed beside the rule. Stored inputs follow
5.5-5.6 (positions, hashes, the settings as sent, with the strategy as a tagged object); the
summary holds counts, labels and four metrics compared within 10⁻⁹ on replay.

**Out-of-sample validation (roadmap 6.2).** `quant.backtest.walk_forward` reuses the 6.1 loader
and engine and adds no dependency. The engine gained a window-statistic cache shared across the
settings of one grid (keyed by window and statistic, private to one price series) and uncut
per-period returns for ranking. `walk_forward.py` builds the folds, ranks the settings on train
periods only, and joins the winners' positions into one path evaluated by the 6.1 engine;
`uncertainty.py` holds the Sharpe standard errors and the stationary bootstrap. Every run cuts
the series at three train ends and recomputes the choice (`selection_no_future`). Three work
limits (signals, ranking, bootstrap) are charged before any work. Stored inputs are the column
positions and the settings as sent (grid, split, block, seed); the summary adds the chosen
setting per fold, compared exactly on replay. `quant.backtest.walk_forward.coverage` is a seeded
model like 5.3's, with each row's large-n limit stated.

**Overfitting dashboard (roadmaps 6.3-6.4).** `quant.backtest.overfit` reuses 6.2's grid,
`holdout`, `select` and window cache on one split: every setting's in-sample Sharpe ratio (6.2's
train score) and out-of-sample one (the setting alone from flat). `overfit.py` is pure
statistics: E[max of N normals] by quadrature, Spearman by ranks, the shuffle null (the in-sample
returns permuted, prices rebuilt, the whole search rerun B times on one seeded PCG64 stream), PSR
and DSR. The null's cost is charged per rule type with coefficients fitted from timed runs
(window statistics per distinct window, plus a per-setting cost), limit 3,000,000,000 units.
Per run, the series cut at the train end must leave the best, every in-sample Sharpe ratio and
the first 10 shuffles identical. Stored inputs as 6.2 (positions, settings as sent, seed); the
summary's best, ranks, shuffle count and p compare exactly on replay.

### 14. Request bodies are capped before they are read
`api/body_limit.py` refuses any request body larger than `MAX_REQUEST_BYTES` with 413: at once
if `Content-Length` says so, otherwise while counting a chunked body. The limit is derived in
`quant/profiling/limits.py`: 2 MiB of file, its base64 length (4 characters per 3 bytes,
2,796,204), plus 64 KiB for the JSON and options. The schema caps the base64 length, and the
decoded size is also checked, by the parser, because base64's 3-byte groups let that length
decode to 1 byte more. Every other endpoint's body is under a kilobyte, so they are unaffected
(a test confirms it). The guard is added before the CORS middleware, so CORS wraps it and a
413 still carries the CORS headers a browser needs to read the message.

### 15. Replay compares answers, not just questions
`api/replay.py` reruns a stored run through its registry entry (decision 10). It refuses
anything that would not be a reproduction (a changed model version, inputs that no longer
validate or hash the same, a re-supplied file whose SHA-256 differs, which is checked before
the file is read), then compares output digests. When digests are missing (v1 records) or
differ, it compares the stored summary field by field against tolerances each model declares
next to its entry, with a reason for each; a test makes sure every stored field has exactly
one rule. A saved replay is a **new** record with `replay_of` pointing to the original, so the
log stays append-only.

### 16. The experiment log is generic (roadmap 1.5)
The log page knows nothing about individual models. Each registry entry writes its own
one-line **headline** from a stored summary (computed when the log is read, so old runs get
one too; an unknown model or an older summary shape gets "—"), and says whether a replay
needs a file (`replay_needs_file`, true for an uploaded dataset). The page filters by lab,
loads 50 runs at a time, replays a run in place and links to `/<page>?run=<id>`, where the
lab page fills its form from the stored inputs and shows its result (decision 42). A run can carry a
**name** and a **note** (schema v3, migrated like v2: backup, one transaction). They are
labels, not part of the scientific record: `PATCH` can change only them, and the page shows
them as plain text. With no authentication, anyone using the deployment can edit labels;
deletion came later (decision 42). A row that no longer parses as a
record (only possible if the database is edited outside SimForge: a non-object `inputs`, a
non-finite number, bad JSON) raises `UnreadableRecordError`: the list shows it as a placeholder
(its identity columns, no data, a note saying it cannot be read) so pages keep their size, and
the run's own endpoints answer 422 naming it, never a 500 (2026-12-10).

### 17. Comparison and export (roadmap 1.6)
A lab page can pin a run as its **reference run**: the charts draw the reference's curves
faded under the new run's, and a table shows what changed. Any chart's data downloads as CSV,
and any saved run's record as JSON. The plan and its decisions (D1-D8) are in
`docs/plans/ROADMAP_1_6_PLAN.md`; the choices that shape the code are:

- **Series are recomputed, not stored, and the digest says whether the recomputation is
  exact.** Decision 5 stands: the log keeps no curves. `POST /experiments/{id}/outputs`
  (`api/outputs.py`) rebuilds the stored request, runs it through the same registry entry as
  the original, saves nothing, and returns `{original_run_id, digest_match, response}`.
  `digest_match` is true when the new output digest equals the stored one (every value
  bit-identical), false when both exist and differ, and null for a v1 record with no digest.
  The page labels a recomputed reference "recomputed, bit-identical", "recomputed, not
  bit-identical (cause not checked; usually another CPU or library version)" or "cannot be
  checked". The response is a union of the six models' responses, told apart by
  `model.id` (adding a literal field to tell them apart would have changed every digest).
- **One refusal helper for every rerun.** Replay and recompute both start with
  `prepare_rerun` (`api/rerun.py`), so they refuse exactly the same cases with the same
  status and message (unknown model 422, changed model version 409, stored inputs no longer
  valid 422, an uploaded file missing or different 422, checked before it is read); a test
  sends the same bad cases to both routes. Both then pass the stored input hash to
  `execute_run`, which refuses (409) a rebuilt request that no longer hashes the same.
- **CSV is made in the browser.** `lib/export/tables.ts` turns each model's response into
  wide tables (one column per quantity, `name [unit]` headers from the response's own `units`
  map), and `lib/export/csv.ts` writes them as plain RFC 4180 (comma, CRLF, quoting) with each
  number in its shortest round-trip form. Only the browser has an unsaved run or an uploaded
  file's profile, so a server-side CSV route could not serve those. Provenance lives in the
  filename, `<model>_<first 8 characters of the run id>_<table>.csv`, not in comment lines,
  which break ordinary CSV readers. The dataset profile exports its per-column statistics,
  never the file's rows.
- **The CSV formula guard.** Text that starts with `=`, `+`, `-`, `@`, a tab or a carriage
  return gets a leading `'`, so a spreadsheet shows it as text instead of running it as a
  formula (CSV or formula injection). Headers are guarded too, because Quant column names come
  from the user's file. Numbers are never prefixed: a negative number starts with `-`, and a
  number is written by the code, not taken from the user. Run names and notes never appear in
  CSVs or filenames.
- **A versioned JSON export.** `GET /experiments/{id}/export` returns `RunExport
  {export_version: 1, exported_at, record}`, where `record` is exactly what
  `GET /experiments/{id}` shows, as a download named `<model>_<run8>.json`. The version lets a
  future import or report check what it reads. It holds the record only, no series; an
  unsaved run has no record to export.
- **The reference run lives in the URL.** Pinning a saved run sets `?ref=<run_id>` (like
  `?run=` for reopening), so a reload, or a copied link, recomputes it from the log. An unsaved
  run, or a profile of an uploaded file (whose recomputation needs the file), is held in the
  tab's memory only and labelled as lost on reload. Not a database flag: a pinned run is one
  person's working choice, and with no authentication a flag would be global for everyone.
  A refused reference (409, 422, 404) is shown as a message and the page works without one.
- **Same-model overlay only.** `lib/reference/overlay.ts` keeps each model's curves as named
  series with units, and draws a reference only over runs of the same model, with a warning
  when the model versions differ. The dataset profile is compared in the table only. Named
  series with units leave room for a later cross-model overlay.
- **A comparison without verdicts.** `ComparisonTable` lists the inputs that differ and,
  for every stored summary value, the reference value, the new value, the change
  (new − reference) and the relative change ((new − reference) / |reference|, shown as "—"
  when the reference is 0). It says nothing about whether a change matters: replay
  tolerances measure whether a recomputation reproduced a run, not whether two different
  scenarios differ meaningfully.
- **A drift check for the copied field lists.** The comparison rebuilds, in the browser,
  the inputs and summary a run record stores (`lib/reference/compare.ts`). The Playwright test
  `e2e/stored-fields.spec.ts` saves one real run per model (two for the dataset profile) and
  requires the browser's fields to equal the stored record's exactly, so a change to what the
  backend stores cannot silently desynchronise the table.

On the page, the reference run is a section of the folded details, and a line beside the key
numbers says so while one is drawn (`ReferenceNotice`); the CSV buttons sit in each model's Results,
and the experiment log has an "Export JSON" link per run.

### 18. Quadratic drag is a new model, not an option (roadmap 2.1)
`physics.projectile.quadratic_drag` (v1.0.0; now v1.0.1, see below) has its own parameters, endpoint, registry entry,
page and four modules (`quadratic_reference.py`, `quadratic_numerical.py`,
`quadratic_model.py`, `quadratic_schemas.py`); the plan and its amendments are in
`docs/plans/ROADMAP_2_1_PLAN.md`. The choices that shape the code:

- **A new model, because of input hashes and replay.** The linear model, the integrator study
  and the angle sweep share `ProjectileParameters` and store it as dumped. A `drag_law` field
  would enter every rebuilt request, so every stored run of those three models would hash
  differently and replay would refuse it (409); their responses and digests would change too,
  forcing three version bumps for unchanged physics. A new model is purely additive, and the
  golden test shows the existing digests unchanged. It reuses `SolverSettings` and
  `NumericalResult` unchanged; the cost is about 40 lines of event logic copied from
  `numerical.py`, left for the methods workbench (roadmap 2.4) to share.
- **A guard from a proved bound, not from an exact answer.** With no exact flight time, the
  integration is capped at twice a proved flight-time bound, and explicit methods are refused
  (422, with the reason) when a proved bound on the drag time `S = ∫κ|v| dt` exceeds 1e4,
  the linear model's limit. `S` measures the cost of an explicit method directly; the plan's
  `κ·max(v₀, v_t)·T_bound` multiplied two loose bounds and refused runs that finish. Radau
  has no drag-time limit.
- **Input rules where the measurements said so.** Besides the linear model's field bounds and
  a drag-rate limit `κ·max(v₀, v_t) ≤ 1e4 s⁻¹`, the request requires
  `atol ≤ 0.01·min(v₀, v_t)` (above it the velocity is not error-controlled and runs became
  very slow) and a drag-free flight of at least 1 µs (the landing cannot be resolved below
  it). Both live on this model's request, not on the shared `SolverSettings`, so the linear
  model is untouched.
- **Per-run checks and replay rules share their scales.** The energy balance and the
  hodograph invariant are checked on every run against `1e4 × accuracy + 1e-9` (empirical),
  and the replay tolerances for the same residuals use the same accuracy scales, with rtol
  floored at 1e-10.

### 19. The quadratic-drag angle sweep is a new model built from 2.1 runs (roadmap 2.2)
`physics.projectile.quadratic_angle_sweep` (v1.0.0; now v1.0.1) lives in `quadratic_angle_sweep.py`, with
its request and response appended to `quadratic_schemas.py` and its route and `ModelEntry`
appended to `api/routes/physics.py`; the plan and its amendments are in
`docs/plans/ROADMAP_2_2_PLAN.md`. The choices that shape the code:

- **A new model, for the reason of decision 18.** A `drag_law` field on the linear sweep's
  request would change the input hash of every stored linear sweep, and a quadratic sweep
  needs inputs the linear one lacks (`drag_constant` in kg/m, the solver settings). The linear
  model, its sweep and the 2.1 model keep their versions and digests; the golden test shows it.
- **Each point is a call to the 2.1 model, not a new solver.** The sweep calls
  `quadratic_model.run` per angle, so every point is bit-identical to a single 2.1 run on the
  same machine and gets the same guard, events and checks; no 2.1 code changed. The 2.1
  checks are aggregated per check id over every run (passed only if all passed; the run
  closest to its limit is reported with its angle). The grid-and-Brent logic was first
  repeated from `angle_sweep.py`; since roadmap 2.5 (slice 2) both sweeps call the shared
  driver `numerics/sweep.py` (`refine_maximum`, `interior_peaks`, `WorkBudget`), bit-identical
  with no version bump, and the per-run check aggregation lives in `physics/sweep_checks.py`
  (plan `docs/plans/ROADMAP_2_5_PLAN.md`, D3-D5).
- **A work budget in right-hand-side evaluations.** A sweep is ~100 numerical solves, so it is
  capped at 3e5 evaluations in total (a server constant, not a request field), checked after
  each run, and refused with a 422 that says what to change. A count is reproducible on one
  machine; a timeout is not. The value was measured against the Next.js proxy's 30 s timeout.
  The stiffness guard runs at every grid angle before any solve, and the 2.1 input rules are
  checked once, at the sweep's smallest flown angle.
- **An accuracy estimate, labelled as one.** The response carries `best_angle_uncertainty_deg`
  (`u = 2√(ε_R/K)`, `null` with a reason at an edge), and its replay rule is derived from how
  `u` is computed; the best angle replays within `max(1e-5°, u)`.
- **One panel, two adapters.** `AngleSweepPanel.tsx` holds a generic `SweepPanel` and a
  `SweepAdapter` interface (run function, labels, optional drag-free curve, extra stats, an
  optional angles field); the linear page's adapter keeps its behaviour, and the quadratic
  page's (`QuadraticAngleSweepPanel.tsx`) adds the estimate, the dashed drag-free curve, the
  peak count and a number-of-angles field. No cross-model overlay (decision 17 stays
  same-model only).

### 20. The oscillator is a pure exact solution plus a checked numerical solve (roadmap 2.3)
`physics.oscillator` lives in `physics/oscillator/` (plan and decisions D1-D17:
`docs/plans/ROADMAP_2_3_PLAN.md`). The choices that shape the code:

- **The exact solution is the reference, not a result to trust blindly.** `analytical.py` is
  pure and gives one unified form for under-, critically and over-damped motion, the steady
  state and the undamped beat form; `numerical.py` solves the same equation with SciPy and
  `model.py` checks the two against each other on every run.
- **Scaled variables.** The solve uses tau = w0 t, xi = x/X, eta = v/(w0 X) so tolerances are
  fractions of a proved scale X at any unit scale; the two works are integrated from b v^2
  and F0 cos(wt) v, never from the force.
- **Limits come from measurement.** Q <= 1e4 when b > 0, a minimum duration, 500 cycles, a
  stiffness guard and a run-cost budget of right-hand-side evaluations (not a timeout) are
  set from measured error and cost (`SCIENTIFIC_VALIDATION.md`); a refused run is a 422 naming
  the number to change.
- **Missing quantities are `null`, never 0** (undriven, undamped or overdamped runs), and the
  page shows them as absent.
- **The page derives its form from the OpenAPI schema** (`lib/oscillator/fields.ts`); it
  computes no physics, so the backend's numbers are the only ones shown.

### 21. The methods workbench is a model-free driver, with studies per model (roadmap 2.4)
Plan and decisions D1-D17: `docs/plans/ROADMAP_2_4_PLAN.md`.

- **The driver knows no physics.** `numerics/workbench.py` takes a `Problem` (right-hand side,
  exact answer at the node times, error groups, an exclusion rule supplied by the model) and
  runs, fits and excludes; `numerics/fixed_step.py` holds the steppers and `numerics/events.py`
  the event location. It is a generic driver used by two models, the oscillator and the
  projectile, not by every time-stepping model. Each model keeps its own study (its fit rules, its
  checks, its schema): the oscillator's in `physics/oscillator/integrator_*.py`, the projectile's in
  `physics/projectile/integrator_study.py`. Problem-specific schemes stay with the problem
  (decision 9).
- **The shared landing helper.** The linear and quadratic drag solvers call one
  `physics/projectile/landing.solve_to_landing` (two events, the SciPy call, status handling),
  verified bit-identical before the models' version bump.
- **The error norm is `hypot`.** For a two-component error group the driver uses `np.hypot`
  (no overflow or underflow in the squares). The oscillator's `scaled` group uses it too. The
  projectile study's golden digest stayed unchanged; last-bit differences on other inputs are
  possible without a version bump (a changed last bit is not a change of meaning).
- **Orders are fitted on the maximum error over all nodes**, not at the endpoint (symplectic
  Euler's endpoint error is superconvergent), and long-run behaviour is judged by the modified
  energy, with thresholds scaled by its conditioning near `theta = 2`.

### 22. A resonance sweep is a new model built from 2.3 runs, on a shared sweep driver (roadmap 2.5)
Plan and decisions D1-D14: `docs/plans/ROADMAP_2_5_PLAN.md`; model
`physics.oscillator.resonance_sweep` v1.0.0 in `physics/oscillator/resonance_sweep.py`.

- **One driver, three users.** `numerics/sweep.py` (`refine_maximum`, `curvature`,
  `interior_peaks`, `WorkBudget`) knows no physics, units or messages; the linear and quadratic
  angle sweeps and the resonance sweep call it, the first two bit-identical with no version bump
  (their golden digests and tests unchanged). Each model turns `WorkBudgetExceededError` into
  its own message. Per-run check aggregation lives in `physics/sweep_checks.py` (two physics
  users, decision 19), not in `core/`.
- **Each point is a 2.3 run, not a new solver.** `model.run_with_solution` returns the 2.3
  computation and its `OscillatorSolution`; `run` wraps it (the `physics.oscillator` golden
  digest is unchanged). The sweep waits a whole number of drive periods until the proved
  transient envelope is below `settle_tolerance`, then reads amplitude and phase with a lock-in
  over two whole periods from the dense output.
- **The checks are bounds given a measurement.** C1-C4 are proved inequalities given the
  measured trajectory error e_x against the exact solution (so they are not a priori bounds on
  the solver); C5 (the peak against the exact ω_r, with the estimate u) is labelled observed.
  The rounding allowance r_A is a derived form checked by measurement (a deviation from the plan's
  D10 form; `SCIENTIFIC_VALIDATION.md`).
- **The cost limit is measured, not assumed.** A work budget of 1e6 right-hand-side evaluations
  (charged after each run, so a refusal can overshoot by one run), Q <= 300, 201 frequencies and
  DOP853 or RK45 only were set against the 30 s proxy limit with half of it as margin
  (decisions 19 and 20's method). A sweep far over the budget is refused after its first runs, from
  a projection of the rest (2026-12-23). The projection only refuses above 3 times the budget, so it
  never turns away a sweep the budget would admit in the cases measured, and changes no result.
- **The page's panel is separate.** `ResonanceSweepPanel.tsx` has its own form and run button on
  its own page, `/physics/oscillator/resonance`; `AngleSweepPanel`'s `SweepPanel` was not generalised to any swept
  variable (a D13 deviation). No cross-model overlay (decision 17).

### 23. The animation plays back computed samples; the player is shared inside the Physics lab (roadmap 2.6)
Plan and decisions D1-D12: `docs/plans/ROADMAP_2_6_PLAN.md`; code in
`frontend/src/lib/animation/timeline.ts` and `frontend/src/components/animation/`. No backend,
schema, stored-run or API-contract change: the browser only selects and draws the series the API
already returns.

- **Sample-and-hold, no interpolation (D3).** A frame at model time τ shows sample *i*, the
  largest *i* with tᵢ ≤ τ (binary search), labelled as numerical solver output. Nothing between
  two samples is drawn, so no frame can be mistaken for an exact or computed position it is not.
  Frames may skip samples at high rates (each shown frame is still a sample); the density of the
  series is not changed (a field for `n_samples` was left for the author).
- **Shared inside one lab (D4).** A timeline module, one player and two scenes serve three pages
  of two model families (linear and quadratic projectile, oscillator). `CLAUDE.md` asks for real
  models from at least two labs before a shared abstraction; as in decision 21 for the sweep
  driver (2.5), this is read as lab-internal sharing, outside that rule, with Phase 4 collisions
  and orbits as the planned next users. If the author reads the rule strictly, the player stays
  local to each page until then (an open note in the plan).
- **An anchored clock (D6).** On Play (and on a rate change or scrub) the player stores
  (wall₀, τ₀); each frame τ = min(τ₀ + r(now − wall₀), t_end). No summed frame times, so no drift;
  the end is hit exactly by clamping; at t_end it stops (no loop). The clock and the media query
  are injected into `AnimationPlayer`, so tests drive it by hand. React state holds only the
  sample index.
- **Display choices are labelled.** The 1-2-5 rate list, the 8-samples-per-period warning and the
  assumed 60 Hz frame rate are display decisions, not model results (`SCIENTIFIC_VALIDATION.md`,
  "Animation"). `prefers-reduced-motion` disables Play without removing any content.
- **A run plays when it is run (2026-12-22).** Inside a workspace the scene plays once after Run
  is pressed, because pressing Run is the request. Under reduced motion it does not move and shows
  the finished run. The scene owns the clock; graphs read the moment from a small store
  (`playback.tsx`), so a frame redraws only the marker and never the page.
- **The speed belongs to the page, not to the run (2026-12-24).** Each run mounts a new player, so
  the workspace holds the speed between them (`playback.tsx`, `startingRate`). It changes by itself
  only when a run would play in under 1 s or over 30 s, for that run alone,
  and the page says so; a picked speed stays.

### 24. Shocks and equations are data in the response; deviations have their own recurrence (roadmap 3.1)
(23 is taken by 2.6 Animation, PR #31 on another branch.) Plan and decisions D1-D10:
`docs/plans/ROADMAP_3_1_PLAN.md`; model `economy.multiplier` v1.0.0 in `economy/multiplier/`.

- **Shocks are a shared profile, not a model option.** `economy/shocks.py` holds
  `ShockProfile{size, start_period >= 1, persistence in [0, 1]}` and `shock_path` (repeated
  multiplication, 0 before the start). The multiplier wraps it as `MultiplierShock{kind,
  profile}` (at most 4 per run, size at most 1e4). Later Economy Lab models can reuse the
  profile; no abstraction beyond it was extracted (only one economy model uses it so far).
- **Equations are data, not page text.** `economy/equations.py` holds `Equation{id, text,
  meaning}` and `ILLUSTRATIVE_NOTE`; the response carries `equations` (E1-E6), `assumptions`,
  `units`, `method_note` and `illustrative_note`, and the page renders them through
  `EquationsList` and `IllustrativeNote`. The text the user reads is therefore the text the
  tests can read. The Solow page does not show equations (a phase-plan fork, not changed).
- **The response `deviation` is its own recurrence.** dY_t = dA_t + b dY_(t-1) from 0, summed
  from the shocks' components, never `scenario - baseline` (cancellation when dY is small
  against Y). The level difference is kept as the per-run check C3, judged against a derived
  rounding bound; `budget_deviation` is the one place a difference of two paths is reported.
- **Per-run checks C1-C5** follow decision 12: C1 is an exact identity (bit-identical paths
  before the first effect, a tax change one period later than spending); C2-C4 are numerical
  diagnostics whose thresholds are derived in code comments (C4 judged per period); C5 is
  informational (`passed = null`).
- **Replay tolerances are per summary field and derived** (`_multiplier_tolerances` in
  `api/routes/economy.py`): closed forms at 1e-12 relative, the long-run response and the
  impact multiplier at twice gamma_8, the final response and the cumulative multiplier at twice
  the deviation bound. A null summary value is compared exactly. There is no work budget:
  the cost is O(H x 4) arithmetic with H at most 400.

### 25. AD-AS is a gap-form model with two contracting recurrences, and the shock editor is shared (roadmap 3.2)
Plan and decisions D1-D12: `docs/plans/ROADMAP_3_2_PLAN.md`; model `economy.ad_as` v1.0.0 in
`economy/ad_as/`, page `/economy/ad-as`.

- **A new model in gap form, not a change to 3.1.** Output gap `x_t` and price level `p_t` in log
  points from the starting steady state (no level inputs); AD, SRAS with naive expectations
  `pᵉ_t = p_{t-1}`, and LRAS at `x = 0`. `economy.multiplier` and `economy.solow` are unchanged
  and not re-versioned. Expectations and timing are listed in the response `assumptions`, so
  they are labelled as assumptions wherever the page shows them.
- **Each path has its own contracting recurrence** (`φ = 1/(1 + ηκ)`), both from exact zeros;
  the structural AD and SRAS equations are not used to compute `x` but are the per-run checks
  C2 and C3 (the 3.1 rule "deviations, not differences", decision 24). In the tests, the
  recurrences are cross-checked against a per-period exact solve of AD and SRAS in `Fraction`.
- **Per-run checks follow decision 12** (C1 exact identity before the first shock; C2 and C3
  numerical diagnostics; C4 informational). Each period is judged against its own derived bound,
  which carries an absolute underflow term (`μ = 2⁻¹⁰⁷⁴`) so paths that go subnormal are still
  judged; thresholds are constants with derivations in `model.py`.
- **`ShockProfile` has a second user** (`economy/shocks.py` unchanged); the model wraps it as
  `AdAsShock{kind: demand | fiscal | monetary | cost_push, profile}`, at most 4, size at most 100 log
  points, cost-push persistence at most 0.9 (refused above, naming the cap). No shared
  abstraction beyond the profile was extracted; `_gamma` stays a four-line helper per module.
- **The shared `ShockListEditor`** (`frontend/src/components/ShockListEditor.tsx`) was extracted
  from `MultiplierLab` because the AD-AS page is its second real user in the same lab. It is
  controlled; the kinds, the profile fields with their per-model bounds, the default shock and the
  maximum count are props. The multiplier's tests and spec pass unchanged.
- **Replay tolerances are per summary field and derived** (`_ad_as_tolerances`): φ and the
  half-life at 1e-12 relative, `Δp*` at twice gamma_4 of its terms, the impact values at twice
  gamma_6, the final values at twice the path bounds the checks use; every rule comes from the
  validated stored inputs, never the stored summary. No work budget: the cost is O(4H) with H at
  most 400. The baseline paths (identically 0) are not sent; the page draws the zero lines.

### 26. The NK model is in deviation form, refuses unstable sets exactly and has a second-order gap recurrence (roadmap 3.3)
Plan and decisions D1-D12: `docs/plans/ROADMAP_3_3_PLAN.md`; model `economy.nk3` v1.0.0 in
`economy/nk3/`, page `/economy/nk3`.

- **Deviation form, a new model.** Every variable is a departure from its steady state (output gap
  `x`, inflation gap `π̃`, real-rate gap `r̃`, unemployment gap `ũ`), period 0 the steady state,
  no level inputs (as decision 25). `r` is the **real** rate, so the Taylor principle is `φ_π > 0`
  and the nominal rate is an equation, not an output; `r*` is fixed, so a permanent demand shift
  leaves a steady-state inflation gap (not the Barro-Gordon bias). Expectations and timing are in
  the response `assumptions`. `economy.ad_as` and the older models are unchanged.
- **Recursive timing, a second-order gap recurrence.** IS uses last period's rate, so the model is
  solved period by period (IS, Phillips curve, rule, Okun). The gap has its own recurrence
  `x_t = T x_{t-1} - D x_{t-2} + drive` in shock increments (decision 24's rule: deviations, not
  differences), the inflation gap another; the structural IS and Phillips curve are **cross-checked**
  as the per-run checks C2 and C3 and, in the tests, against the structural equations iterated in
  `Fraction`. The rule and Okun are one evaluation each and have no check.
- **Unstable sets are refused, decided exactly.** `0 < κaφ_π < 2(1 − aφ_x)` (Jury) is evaluated in
  `Fraction` of the float inputs, and a set outside it raises `ModelDomainError` in `model.run`
  before any computation, naming both sides and what to lower; no rounding at the boundary, and the
  replay refuses an unstable stored run (422). Every output stays bounded for H at most 400.
  `alternating_mode` is decided in rationals too.
- **Per-run checks C1-C4** follow decision 12 (C1 exact, C2 and C3 per-period diagnostics, C4
  informational). Rounding counts are **per kind**: summing `k` shock paths of one kind adds `k − 1`
  roundings bounded by their magnitudes `K`, so the count is `n + k − 1` (found in the slice 1-2
  review and tested with four monetary or four cost-push shocks).
- **`ShockListEditor` has a third user** (props: four kinds, size ±100, default demand +1, ρ 0.8,
  at 5, at most 4); no new abstraction was extracted. `economy/shocks.py` is unchanged.
- **Replay: `flatten` now descends into list elements** (`api/replay.py`), numbering them
  (`eigenvalues.0`, `eigenvalues.1`), because the summary holds two eigenvalues and each needs its
  own numeric tolerance; before 3.3 a list field was compared whole. Tolerances are per summary
  field, derived from the stored inputs (`_nk3_tolerances`): eigenvalues and spectral radius at
  `2γ_10(|T| + √(T² + 4aφ_x)) + 2δ_T` absolute, the margin and the steady states at twice γ_3, γ_4 and
  γ_6 of their terms, the finals at twice the path bounds the checks use. No work budget: the bounds
  cost O(H²) ≤ 1.6·10⁵.

### 27. Impulse responses are a study model on the NK engine, with the shock library served as data (roadmap 3.4)
Plan and decisions D1-D7: `docs/plans/ROADMAP_3_4_PLAN.md`; model `economy.nk3.impulse_responses`
v1.0.0 in `economy/nk3_irf/`, page `/economy/nk3/impulse-responses`.

- **A study, not a new engine** (as decisions 19 and 22 for the sweeps). The model takes
  `Nk3Parameters`, one preset and a horizon, builds one unit shock and calls `economy.nk3`'s
  `run` unchanged, so 3.3's response, version and golden digest stay byte-identical. The study's
  response carries that run's C1-C4 checks as they are.
- **The library is data.** `library.py` lists the 11 presets (`<kind>.<profile>`, no
  `cost_push.permanent`) and `GET .../impulse-responses/library` serves them; the schema's
  `PresetId` enum is asserted equal to the library at import, and the frontend never hard-codes a
  preset. Persistence is an input only for persistent presets (refused otherwise), with the caps
  0.95 and 0.9 for cost-push checked in one validator so each message names its own cap.
- **Measured and asymptotic are kept apart.** Peak, half-life and cumulative are measured within
  the horizon; the asymptotic half-life is a formula of the parameters; each is labelled so in the
  response units and on the panel. The sacrifice ratio is `null` with a reason unless both sums
  clear twice their rounding bounds; the panel claims `SR = 1/κ` ("proved for this preset") only
  where the telescoping identity applies (not persistent cost-push).
- **Replay.** Integer metrics (lags, half-lives) and reasons replay exactly, so a tie flip within
  rounding is "differs" (D7); real metrics get per-field bounds from the stored inputs
  (`_irf_tolerances`). The response echoes the request's `persistence` (null when the preset's own
  or the default was used) so the stored inputs and the comparison's fields agree.
- **Frontend.** `Nk3ImpulsePanel` has its own page with the model's parameters in its form
  (`Nk3Studies.tsx`, `Nk3Parameters.tsx`; the other three studies share them). A stored IRF run
  reopens there with its parameters, preset, persistence and horizon.

### 28. Schools of thought are fixed, named parameter sets run through the 3.4 study (roadmap 3.5)
Plan and decisions D1-D8: `docs/plans/ROADMAP_3_5_PLAN.md`; model `economy.nk3.schools` v1.0.0 in
`economy/nk3_schools/`, page `/economy/nk3/schools`.

- **A study of a study.** The request is 3.4's without parameters (preset, persistence, horizon;
  the persistence rule is 3.4's own `check_persistence`, shared). `run` calls 3.4's `run` once per
  set, so 3.3 and 3.4 stay byte-identical and their golden digests are unchanged.
- **The sets are data and fixed** (`sets.py`, `GET .../schools/sets`). They are not stored
  inputs, so changing any value needs a version bump (replay refuses other versions). Every set
  uses the same rule (`φ_π = 0.5`, `φ_x = 0`, `β = 2`): differences come from `a` and `κ` alone,
  and each school's policy views are text marked "not modelled".
- **Response and replay.** `schools` is a list in historical order; the stored summary is
  `{set id: 3.4 summary}`, rebuilt by `compare.ts` from the list. Replay uses 3.4's tolerance
  rules for each set's own study, prefixed with the set id (`keynesian.*.peak_lag`, ...).
- **Framing is part of the contract**: the response carries `framing_note` and each set's
  `assumes` and `policy_views`; the panel shows the note before any chart, uses equal-weight
  colours with a dash per set, and never ranks.

### 29. Monte Carlo is a model of its own on the NK engine, with the seed as an input (roadmap 3.6)
Plan and decisions D1-D9: `docs/plans/ROADMAP_3_6_PLAN.md`; model `economy.nk3.monte_carlo` v1.0.0
in `economy/nk3_mc/`, page `/economy/nk3/monte-carlo`.

- **Randomness is an input, never hidden state.** The seed is part of the request (default
  12345, a strict integer in `[0, 2⁵³ − 1]` so JavaScript holds it exactly); the server never
  picks one. `Generator(PCG64(SeedSequence(seed)))` draws everything in one call of shape
  `(K, H, N)`, and the response names the generator, the draw order and the NumPy version.
- **Replay across machines.** Paths use elementwise operations only; stored means and sds use
  `math.fsum`; the exact covariance recursion runs in Python floats. Replay is exact for the
  exact sd and the counts and uses an engineering tolerance (`10⁻⁹ · exact_sd`, not a proved
  bound) for drawn statistics. A NumPy upgrade changes the draws, so its golden run is re-pinned
  then. The golden test compares declared tolerances when a digest differs across CPUs.
- **Statistical checks are a new check kind** (`statistical_test`): pass or fail at a stated
  false-alarm probability, shown as such ("Statistical test" in the checks table).
- **Limits.** `n_paths ∈ [100, 20000]`, `horizon ∈ [2, 200]` and `H·N ≤ 10⁶`, so one run stays
  under about 100 MB. The stored summary is the final period only; the full bands are recomputed
  on reopening. No reference overlay (a fan is not one curve).

### 30. Sensitivity is a study model over the 3.4 study, on the shared sweep driver (roadmap 3.7)
Plan and decisions D1-D9: `docs/plans/ROADMAP_3_7_PLAN.md`; model `economy.nk3.sensitivity`
v1.0.0 in `economy/nk3_sens/`, page `/economy/nk3/sensitivity`.

- **The first Economy user of `numerics/sweep.py`** (P6): `WorkBudget` (charged before any
  work), `refine_maximum` (with a new, backward-compatible `maxiter`) and `interior_peaks`. These
  are now shared by two labs; nothing else moved (`physics/sweep_checks.py` stays in Physics).
- **Each point is one 3.4 run** (one 3.3 run inside), so 3.3-3.6 are unchanged and the sacrifice
  ratio keeps 3.4's rounding-bound rule. Unstable or undefined points are data (`null` with a
  reason), not errors; only an unstable base is refused.
- **Stored summary**: the tornado keyed by parameter (never the display order, which can change
  with near-ties), fixed-shape extremes (fields `null` when nothing is defined), counts. Replay
  uses engineering tolerances (Brent's stopping rule for the refined positions; 10⁻⁹ relative with
  an absolute floor for values).

### 31. Collisions are event-driven, and their samples are exact (roadmap 4.1)
Plan and decisions D1-D9: `docs/plans/ROADMAP_4_1_PLAN.md`; model `physics.collisions.line`
v1.0.0 in `physics/collisions/` (`engine.py`, `schemas.py`, `model.py`), page `/physics/collisions`.

- **No time step.** Between collisions each block moves in a straight line, so the engine jumps
  from one collision to the next: it computes every candidate (the adjacent pairs and the outer
  blocks with their walls, at most 5) after each event, so no event queue can go stale.
  Positions are anchors x(t) = x_k + v(t − t_k), never stepped, so rounding does not build up.
- **A third label for computed numbers.** Samples of this model are *exact* motion evaluated at
  the sample times (in floating point), not the output of a numerical solver and not a closed
  form of the inputs. The page labels them "exact samples". The animation keeps decision 23's
  sample-and-hold; the samples include every collision time while there are at most 2,000.
- **Modelling rules, stated as assumptions:** simultaneous collisions are resolved one pair at a
  time from left to right; with e = 0 the touching cluster takes one common velocity. Touching
  starts are refused, so Newton's cradle needs gaps.
- **Checks are engineering bounds** (8ε × events × scale): momentum against the wall impulses,
  energy against the ΣΔKE of the events, overlap depth, and momentum at each block-block event.
  The inelastic-collapse label is a heuristic, not a proof.
- The work budget is the shared `WorkBudget` (`max_events × N`), charged before any work.

### 32. Discs in a box: 2-D events, no position correction, a stable root (roadmap 4.2)
Plan and decisions D1-D11: `docs/plans/ROADMAP_4_2_PLAN.md`; model `physics.collisions.discs`
v1.1.0 in `physics/collisions/` (`engine_discs.py`, `resting_contact.py`, `discs_schemas.py`,
`discs_model.py`), the
second view ("Discs in a box") of `/physics/collisions`.

- **A second engine beside 4.1's** (plan fork 1): 4.1's validated engine, tests and golden run
  stay untouched; the disc model imports only 4.1's `_ratio_check`. This partly reverses the
  phase plan's "one engine"; 4b builds on `engine_discs.py`. A shared module is extracted only
  when a third user arrives.
- **All candidates recomputed after every event**: with at most 8 discs that is 28 pairs and at
  most 16 wall candidates, so no event queue is kept and none can go stale (4b needs one).
- **The contact time is the root of a quadratic, in its stable form**: t = c / (−b + √d), with
  the discriminant computed as d = a σ² − (Δr × Δv)², which keeps its digits at a graze. The
  time's error is still about ε(|Δr|² + σ²)/|c| when a pair nearly touches, whatever the formula:
  that conditioning is stated, not hidden.
- **No position correction** (fork 2): a pair is not pushed apart after a collision (in 2-D a
  push must pick a direction and moves the centre of mass). A root counts only for an
  approaching pair, with a floor built from the discs' own speeds, so a pair left a hair inside
  contact is separating and cannot collide again at once. The deepest overlap is measured
  (check CD-C3) against δ_g = 8ε(L + R_max + V t).
- **e ≥ 0.01 for discs** (fork 6); e = 0 stays in 4.1, whose stuck-group rules have no 2-D
  version yet.
- **Jammed discs come to rest by a modelling rule** (v1.1.0, decided 2026-12-23; plan
  `docs/plans/DISCS_RESTING_CONTACT_PLAN.md`). A disc pressed into a wall by another cascades at one
  instant when e_w is small. When the last 10 closing speeds of such a cascade are all below a thousandth
  of its largest, and the touching group presses on a wall, one perfectly inelastic push on every
  touching contact replaces the rest (an event of kind `"jam"`). Elastic discs never qualify. `jam_rule: "none"` keeps the old behaviour. At most 100 jams per run.
  - *Changed from the plan (J4):* "halving closing speeds" also stopped rows of bouncy discs whose
    collisions end by themselves, so the test is now how little speed is left. While a cascade dies
    out, "pairs first" can keep a fast contact waiting again and again; from there on, the fastest
    collides first. Touching means a gap of at most 64 roundings of the coordinates.
  - *Changed from the plan (J5):* the active-set method solves its small systems in exact fractions, not by
    QR in floating point. That removes the error at mass ratios of 10⁸ (measured with floats: up to
    2e-7 of the speed) and keeps every machine's bits the same, in fewer lines. The worst
    solve measured took 35 ms, so 100 jams add at most a few seconds and the work limit is unchanged.
  - *Stored v1.0.0 runs* open and fill the form with the rule off; they can't be rerun (409), as for any
    changed version. The discs golden run is re-pinned.
  - *Not covered:* a heavy disc squeezing a much lighter one dies out too slowly to trigger the
    rule, and free discs away from walls are left alone; both can still reach the event cap, labelled.
- **Checks are engineering bounds**, as in 4.1, and CD-C4 adds the angular momentum about the box's
  centre at each disc-disc event (the impulse acts through both centres, so it has no torque).
- **One page, two views** (fork 4): a switch mounts only the view shown (the forms share labels),
  and a reopened run picks the view from its model id; `DiscScene` is a new scene, not a branch
  of `CollisionScene`. The work budget is `max_events × (N(N − 1)/2 + 2N)`, limit 880,000.

### 33. Two-body orbits: exact from Kepler's equation, a safeguarded solver, replay within tolerance (roadmap 4.3)
Plan and decisions O1-O11: `docs/plans/ROADMAP_4_3_PLAN.md`; model `physics.orbits.two_body`
v1.0.0 in `physics/orbits/` (`kepler.py`, `two_body.py`, `schemas.py`, `model.py`), the page
`/physics/orbits`.

- **Exact, no time step:** the input is the relative state (body 2 seen from body 1); the elements
  follow from it, and the state at any time from the mean anomaly M = M₀ + n t and Kepler's equation
  M = E − e sin E. Both bodies are drawn about the barycentre, at rest at the origin.
- **A safeguarded Newton solver:** start at E = π, a closed bracket from the sign of the residual,
  bisection when a step leaves it, and a stop test at the rounding noise of the residual divided by
  the slope 1 − e cos E (the plan's ε-only test flipped between two floats near periapsis). At most
  64 iterations; the tests hold it to 16 (a scan of 100,000 values of M saw 14).
- **Cancellation-free forms:** cos E − e, 1 − e cos E and 1 − e² are written with sin²(E/2) and
  1 − e computed once, because near periapsis at e = 0.99 the textbook forms lose two digits.
  E₀ is measured from the same ω as the rotation, so a circular start (e is rounding noise) is
  reproduced where it began.
- **Bound orbits only, e ≤ 0.99** (fork 2): the conditioning 1/(1 − e) is capped at 100, and the
  per-run checks (energy, angular momentum, Laplace-Runge-Lenz vector, Kepler residual) are
  engineering bounds scaled by κ = (1 + e)/(1 − e).
- **Replay within tolerance, not bitwise:** sin, cos and atan2 are not correctly rounded, so a
  replay on another machine can differ in the last bit. Every stored field has a rule with an
  absolute scale (a for positions, √(μ/a) for velocities, 10⁻⁹ for e), and ω is not stored.
- **No work budget:** the work is at most `n_samples` Kepler solves of at most 64 iterations each.

### 35. Long-run integrator comparison: a relative-motion study on the 2.4 driver, errors against the 4.3 exact orbit (roadmap 4.4)
Plan and decisions D1-D11: `docs/plans/ROADMAP_4_4_PLAN.md`; model `physics.orbits.integrators`
v1.0.0 in `physics/orbits/` (`integrator_study.py`, `integrator_schemas.py`, `integrator_model.py`),
the page `/physics/orbits/integrators`.

- **Reuse, no new driver:** the study integrates the relative state with `integrate_fixed` and the
  symplectic steppers of 2.4, and measures every node against 4.3's exact Kepler orbit. Early stops
  (escape, close encounter, divergence) are a thin wrapper around each stepper; the shared driver is
  unchanged.
- **Workbench function `invariant_error(t, values, scale)`:** the relative drift of a conserved
  quantity, in `numerics/workbench.py`. Used by this model only; promoted to shared use only when a
  second lab needs it (the two-lab rule of `CLAUDE.md`).
- **Honest labels:** growth slopes are least-squares fits labelled "observed (fitted)"; the symplectic
  energy bound is cited, not proved. Response size is bounded by decimation (orbit-end series, 200
  energy bins, the last orbit's path); total work is capped at 800,000 steps per request.
- **Replay:** within tolerance (sin, cos, atan2 are not correctly rounded); counts and stop reasons
  exact.

### 36. A kinetic-theory gas: an event-queue engine beside 4.2's, statistics with stated error rates (roadmap 4.5)
Plan and decisions D1-D8: `docs/plans/ROADMAP_4_5_PLAN.md`; model `physics.kinetic.gas` v1.1.0 in
`physics/kinetic/` (`engine_gas.py`, `speed_law.py`, `gas_schemas.py`, `gas_model.py`), the page
`/physics/gas`.

- **A second engine, not a mode of 4.2's** (fork 1): 4.2 recomputes every pair at every event
  (O(N²)), fine for eight discs, too slow for 200. The gas engine keeps a heap of candidate events
  and a collision counter per disc; an entry whose counters have moved on is stale and skipped,
  and the heap is compacted when stale entries outnumber live ones three to one. It writes 4.2's
  pair formula `_pair` (contact time and closing speed) out in its inner loop, which halves the time of a
  run (2026-12-24; a test holds the two equal to the last bit), and re-implements the short elastic impulse, wall rule and overlap measure, so
  4.2's engine, golden digests and stored runs are untouched. A test ties the two engines
  together: the same next event over 1,000 random states.
- **Scale-free simultaneity window:** 4.2's τ = 4ε·max(t, 1 s) never drops below about 10⁻¹⁵ s,
  harmless for metre-sized discs but too coarse for argon-sized ones (about 10⁻¹³ s between events); the gas uses the box crossing time
  instead, and a test runs the same start scaled by 10⁻⁸ in length.
- **N ≤ 200, no cell lists** (fork 2): the work max_events × (20 + N (1 + q̂)), with q̂ the
  estimated share of pair events from the packing, is charged to the `WorkBudget` before the
  run (`WORK_LIMIT_GAS` = 12,900,000, the costliest preset's work; measured model and the worst
  request, about 15 s, in `SCIENTIFIC_VALIDATION.md`; changed 2026-12-10). The page keeps its own copy of
  the formula (`mostEvents`) and lowers Events when discs are added; the server's check stays the rule.
- **SI units and up to two species of one radius** (forks 3, 4), so the one-component virial and
  Henderson references apply to the mixture too.
- **Statistics as model output, each with its error rate:** block averages (20 blocks) for error
  bars, a Kolmogorov-Smirnov test with α = 0.001 against the exact finite-N law, a 3-standard-error
  test for equipartition; Z itself is observed and never pass or fail. "Not equilibrated" is a
  third outcome, not a failure.
- **Replay identical:** only +, −, ×, /, √ and `math.fsum` in the engine and NumPy's PCG64 for the
  start; the stored statistics allow 10⁻⁹ relative for a library's last bit.
- **Own page** (fork 5) `/physics/gas`, with its own scene (`GasScene`: species colours, 100
  frames that skip collisions, labelled so) rather than 4.2's per-event `DiscScene`.

### 37. The public site stores no runs; each browser keeps its own
Two storage modes, one setting (`SIMFORGE_RUN_STORAGE`, 2026-12-23). `server` is the default and is
unchanged: one SQLite log. `browser` is for a server that strangers share: `BrowserKeptRuns` stores
nothing and opens no file, and a saved run comes back in `metadata.saved_run`, which the browser
keeps (`lib/runs/browserRuns.ts`, newest 200). Replay and recomputed outputs then take the run in
the body (`record`). It is JSON **text** in both directions, never re-serialised, because
JavaScript writes 1.0 as 1 and the input hash would no longer match. The server treats it as
untrusted: hash check, then the same rebuild, limits and refusals as a stored run. A server with
its own log refuses a sent run. `metadata` is outside the output digest, so no digest changed.

**Hosting.** `vercel.json` deploys both halves as one Vercel project: `/api/*` goes to FastAPI
(`backend/hosted.py`), everything else to Next.js, so there is still one origin and no CORS. The
host first installed the libraries but not SimForge's own package, so `hosted.py` puts `src` first
on the import path; its 2026-12 build tool installs both. Alternatives: one shared list (strangers could read and rename
runs) and no saving online. Considered and not chosen: a fractional CPU for the ~10 s gas run.

**The host sleeps when idle.** Measured on the public site: a projectile run after a quiet spell took 8.3 s
on 2026-12-24 and 6.6 s on 2026-12-25, against 0.2 s straight after. The run itself takes milliseconds.
- *Download nothing:* above 225 MB the host leaves the libraries out and downloads them at **every start**
  (2.2 and 2.5 s in its log). So its build runs `scripts/slim_libraries.py`: the libraries' own tests go, and
  pandas and statsmodels are zipped; `simforge/packed_libraries.py` unpacks them when a run first imports
  one. Their installation records are zipped with them, because the host reuses the environment for its next
  build and would take them for installed. That leaves room for most compiled code too. Uvicorn is a development dependency, because the host has its own.
- *Load only what was asked for:* `hosted.py` runs `OnDemand` (`api/app.py`), which imports a routes module at
  its first request. `ROUTES` lists each module's addresses; a test compares it with the real routes. A
  saved run's replay and the API docs still load everything. pandas, statsmodels, `scipy.stats` (where few models
  of a module need it) and `scipy.signal` are imported inside the functions that use them.
- *Start early:* a small script in the page's text (`WAKE_SCRIPT` in `lib/api/waking.ts`) asks for
  `/api/v1/health?page=...` before the rest of the code arrives, which gets that page's models ready.
  `WakeServer` does the same on each move to another page, and when a setting changes after 4 quiet minutes.
- *One start at a time:* a run pressed meanwhile waits for that start, at most 6 s. Sent at once it went to a
  second server, which started from nothing as well (two starts in the host's log). None of this happens on a
  server of your own.
- *Measured here:* the bundle that the host's own build tool makes answers its first projectile run 1.1 s
  after its process starts, on a cloud machine. The public site has not been timed with it yet.
- *Say so:* after 0.6 s a run shows a moving line, the seconds so far and, after 3 s, whether
  the server was asleep (`CancelRun.tsx`).
- *A dropped connection:* the browser sends a run once more after 0.5 s and says so (`lib/api/client.ts`).
  Only when no whole answer came, never after a refusal, and only here: a server with its own log may
  already have saved the run. A second drop is reported as before.
- Not chosen: a timer that keeps the server awake all day, which would spend the free plan's hours on
  nobody.

### 38. A run can be cancelled, and every page works without a mouse or sight (roadmap 7.3)
**Cancelling.** Closing the connection is the signal, so there is no job id and no queue.
- *Browser:* `lib/api/running.ts` gives every POST an `AbortSignal`. "Cancel run" appears after
  0.6 s; leaving the page or starting another run there cancels too.
- *API:* `api/cancellation.py` (plain ASGI middleware) watches for the disconnect and sets a flag.
- *Models:* long loops call `core/cancellation.py`'s `stop_if_cancelled()`, which only reads
  the flag, so it cannot change a number. The run ends as status 499 and nothing is recorded.
- Work inside one library call (a single SciPy solve, a statsmodels fit) can't be interrupted;
  the run stops at the next check.
- The proxy waits 120 s instead of Next's 30 s. Runs are still planned to fit 30 s.

**Reading a graph without seeing it.** `PlotlyChart` is a `figure` with a name and a description in
words, built by `lib/charts/describe.ts` from the drawn data: the axes, then each line's start, end,
highest and lowest point. It states what is drawn and draws no conclusion. The SVG itself is hidden from
screen readers; the toolbar is not. Plotly's "Share" button is removed: it uploads the
chart to another company's site.

**Keyboard.** `PageKeyboard` (once, in the layout) makes a table that overflows its box focusable, so
the arrow keys scroll it; moves the focus to the first refused field after a submit; and brings an error that
appears off-screen into view. `removeRow` keeps the focus in the list when a row is deleted.

**Pressed too early.** A page is readable before its code arrives. `lib/early.ts` notes a setting
typed or a Run pressed in that gap and replays them once the code is there. Before, the page showed the
new setting but ran the old one, and Run reloaded the page.

**Reopened runs keep later edits.** `useReopenedRun` lays what the reader changed on top of the
stored inputs, so fetching a file for a Quant run no longer undoes them.

**Checked by** `e2e/accessibility.spec.ts`: every page in the menus has orderly headings and named
controls and fits 320 px, and a cancelled run is not in the log. The axe-core audit was run by hand; it is
not in CI, because it would add a dependency.

### 34. IB Foundations live in their own area, on the same studio core (Track A)
Track A modules (`docs/IB_FOUNDATIONS.md`) are kept apart from the main labs, for a later UI of
their own, but use everything the labs use: strict schemas, `ModelEntry` and `execute`, the
registry, the experiment log, replay and the 1.6 wiring.

- **Layout, for all three labs:** backend packages `simforge/foundations/<lab>/<module>/`, route
  modules `api/routes/foundations_<lab>.py` under `/api/v1/foundations/<lab>/`, pages under
  `/foundations/<lab>/`, an index at `/foundations` and one "IB Foundations" nav link.
- **Model ids keep the lab prefix,** `<lab>.foundations.<module>` (e.g.
  `physics.foundations.collisions`), because the experiment log's lab filter keeps ids starting
  with `<lab>.`; a Foundations run therefore appears in its lab's log.
- **Reuse is one-way and same-lab:** a Foundations module may call a main-lab engine of its own
  lab (P3 cross-checks every 1-D collision with the 4.1 line engine), never the reverse, so no
  Track B step depends on Track A.
- **P3 momentum and collisions** (plan `docs/plans/TRACK_A_A2_PLAN.md`, revised 2026-12-05): one
  model, a request whose `setup` is told apart by `kind` (`collision_1d`, `explosion_1d`,
  `collision_2d`); the core is small pure functions that run on `Fraction`, so its identities are
  tested exactly; the page reuses the 4.1 `CollisionScene` for the 1-D animation.
- **P9 gravitational fields and circular orbits:** one model, `setup` told apart by `kind`
  (`circular_orbit`, `field_on_line`); closed forms in a pure core, cross-checked against the 4.3
  two-body engine (`physics.orbits.two_body`), whose run also feeds the page's `OrbitScene`.
- **P5 simple harmonic motion:** one model, `setup` told apart by `kind` (`spring`,
  `pendulum`); closed forms in a pure core, cross-checked against the 2.3 oscillator engine
  (`physics.oscillator.numerical`), whose solution also drives the page's `OscillatorScene`.
- **P1 kinematics and motion graphs:** one model, `setup` told apart by `kind` (`line`,
  `projectile`); suvat closed forms in a pure core, the projectile cross-checked against the main
  lab's exact solution at b = 0, which with b > 0 also draws the optional drag path.
- **P11 uncertainties and graphing** (2026-12-15): two models on two pages, because their inputs
  share nothing (two measurements and an operation; a list of up to 50 points). No main-lab
  engine fits, so the checks use independent identities (corners of the box, quadrature
  moments, the feasible-line polygon). The propagation model is seeded (one PCG64 stream);
  the graph points derive from `FoundationsInput` too, so the subnormal rule covers them.
- **No subnormal inputs** (2026-12-10): every Foundations physics request model derives from
  `foundations/physics/inputs.py::FoundationsInput`, which refuses a float with
  0 < |x| < 2.2e-308 (422 naming the field; 0 stays valid). The checks' relative scales
  underflowed to 0 on such inputs and gave false Fails or a 500.

### 39. Pictures move only through computed values; simple pages share one lab component
Every moving picture reads the run's own arrays (`AnimationPlayer`), so the scene, the graphs and
the table cannot disagree. A clock that is not real time says what it counts (`unit`, `say`).
Economics models compare equilibria and calculate no path between them. There a line may slide from
its old place to its new one (`slide` on `PlotlyChart`, `lib/charts/slide.ts`), the finished graph
is drawn first, the note says the places between are not computed, and `prefers-reduced-motion`
turns it off.

The words beside a playing picture do not follow every frame. The player hands each scene two
moments: the one to draw, and `read`, which changes at most four times a second. A caption takes
all its numbers from `read`, so they belong to one computed sample; paused or ended, both moments
are the same. Changing readings sit on their own line (`SceneNote`), each in a space as wide as its
widest text (`Reading`, `lib/animation/steady.ts`), so nothing beside them moves.
**Rejected:** hiding the readings until the run ends, which would hide the numbers people watch for.

Five pages have settings that are a plain list of numbers. They share `SettingsLab`: each gives its
fields, scene, graphs and table, and nothing else. A page with cases, editors or files keeps its own
lab. **Rejected:** moving the older labs onto it now, which would change tested pages for no gain.

Real datasets are bundled files with a named source and a licence that allows it
(`samples/README.md`), read like any other sample. **Rejected:** fetching them live, which needs the
network, changes results from day to day and breaks replay.

Four economies play their own computed periods this way: AD-AS, the New Keynesian model (three bars
around normal), the multiplier (each period's extra output split into the change itself, ΔA, and
income spent again, b·ΔY of the period before) and Solow (the saving curve against the line of what
keeps capital level). The multiplier's split and the Solow line are worked out in the browser from
the run's own numbers, with the model's own rule. The IB pages that only compare two equilibria
still have no path to play.

**Three stars (2026-12-24).** The figure eight is unstable to large changes, so a long run can turn into
rounding noise that still looks smooth. `three_body/model.py` solves each run at two accuracies and cuts it
where they part; the response says why it ended (`ending`). The stars are numbered 1 to 3, because the
letters A, B, C mark places on graphs. **Rejected:** a fixed time limit, which cuts good runs and keeps
bad ones.

### 40. The later IB Foundations modules share one kit (Track A)
Twelve small modules across all three labs need the same response, form, reopening, comparison and
export, so these are written once (2026-12-23):
- **Backend** `foundations/kit.py`: `KitInputs` (strict floats, no subnormals) and one response shape.
  A module adds typed `parameters`, `result` and `summary`, and gives its graph as named `lines`.
  `api/routes/foundations_kit.py` builds the registry entry.
- **Frontend** `lib/foundations/kit/`: one definition per module (fields, "Try this", key numbers,
  the answer, letters, graphs, tables), drawn by `components/KitLab.tsx`. `names.ts` writes each
  curve's name (AD₁, MPC, Pw) on the curve itself, clear of the other names and points.
  A module with a moving picture has it in `components/foundations/`, listed by model id in `SCENES`. `ids.ts` is plain data, so
  the comparison and the run links can import it without the definitions.
- **Test data** `kit/fixtures.json` holds real responses, written by
  `backend/scripts/export_kit_fixtures.py`; expected numbers in the tests are worked by hand.
- Earlier Foundations modules keep their own components; nothing is moved for its own sake.

### 41. A page explains itself from the run's own numbers
Built 2026-12-24, all in the browser; no model or request changed.
- **The formula with this run's numbers** (`lib/worked/`, `WorkedFormula`): each IB page writes its
  formula, puts the run's inputs in and shows the result. `workedLine` evaluates the printed line
  itself and adds digits until it gives the run's answer to the figures shown; if it never does, the
  line is left out, so a page cannot print a sum that is wrong.
- **A practice question** (`lib/practice/`, `Practice`): the questions are data in `questions.json`,
  each with the request that has the same numbers. A backend test runs the model on every request and
  compares, so an answer key cannot drift from the model. Marking accepts 1% and names a known slip.
- **Units people use** (`lib/units.ts`, `units` on a field): only what is shown changes. The form keeps
  the SI text, so requests, hashes and replays are as before. The playback clock picks its unit by the run's length, so an orbit
  counts in days (`clockText`).
- **A plain way into a hard model** (`Nk3Simple`): two controls write the same shock and the same φ_π
  as the full list, which is folded below. There is one state, so the two cannot disagree.
- **The sentence after a run** talks about the numbers a setting is about (`about` and `spoken` in
  `readings.ts`), which may be several.
- **Words** (`lib/words.ts`): one plain line per term; a test fails for a word no page shows.
**Rejected:** asking the backend for these texts. They restate numbers it already sends, and a new
field would change every stored output.

### 42. A saved run opens on its result, can be deleted, and prints as one page
**Opening (2026-12-24).** The log keeps inputs and no curves (decision 5). `useReopenedRun` fills in
the form, `lib/runs/openedRun.ts` holds the run being opened, and `useStartingRun` asks for
`POST /experiments/{id}/outputs` in place of the page's starting run. The page says whether the
result is identical to the saved one (`digest_match`), differs, or can't be worked out. Only an
identical result keeps the saved run's id; any other is shown as an unsaved run. A run on an uploaded
file can't be shown until the file is chosen again. Storing the curves was the alternative: it would show
old results of changed models, but the log would grow by megabytes and v1 to v3 runs would have none.

**After a reload (2026-12-24).** A phone may reload a page by itself, and settings lived only in memory.
`lib/runs/keptRun.ts` keeps small notes per tab (`sessionStorage`), one for each of its last 12 pages: the page, its
last saved run and its speed. On a reload, or by Back and Forward (since 2026-12-27), the page opens that run exactly as
above, says so, and offers "Start from the defaults". A link empties the note of the page it opens, so a page opened from
the menu starts on its defaults.
Changes that were never run are lost, and the Quant Lab pages are left out, because
most of them read a table that is not kept either. Storing every form's own text was the alternative: it would keep unrun
changes too, but every page would need its own code for it.

**Deleting.** `DELETE /experiments/{run_id}` removes one row, also an unreadable one. On the public site the
server stores nothing, so the browser removes its own copy (`removeRun`). The log asks first,
because nothing can bring a run back. There are no accounts, so on a shared server anyone can delete
any run; that is why it was left out until the public site stopped storing runs. CORS still allows no
`DELETE` from another website.

**The report.** `RunReport` shows the question, the answer, one graph, the key numbers, the settings
and the run's identity on one A4 page and hands it to the browser's own print window, which also saves
PDFs, so there is no PDF library. It draws from what the page already shows (`ReportGraphs`
collects the open graph), so it can't disagree with it. It is offered only while the result
belongs to the settings on screen.
To stay on one page the graph gets shorter first, then the text gets smaller, down to 7.5pt: how
much room the text needs depends on the fonts of the reader's computer.

### 43. The data is changed on the page that uses it
**Decision (2026-12-24).** `DatasetPicker` sits at the top of all nine Quant pages that read a
table: the built-in samples, or a CSV file of the reader's own. The dataset page stays the place to see a
file's profile and change how it is read.
- **Columns are filled in only when one answer is sensible** (`lib/quant/guess.ts`): the column
  already chosen, the only one named as a price, or the only one of numbers (above 0, where the page
  needs prices). Otherwise the box stays empty and the page asks. Either way it says which
  columns it took. Picking the first column of numbers was rejected: `Close` and `Adj Close` give two
  different backtests, and nobody would notice.
- **The old result stays**, marked as the previous data's, until the page is run again.
- **Settings that belong to one table** don't follow to the next: the period and periods per year are
  cleared, and cleaning steps are put aside with their dataset and come back with it (`switchTo`).
- **A saved run on a file** gets its own columns, by position, when that very file is chosen
  (SHA-256) and read the same way, and never a guess. Settings changed since are kept on top.
- **A saved run on a sample** brings that sample with it, whatever data was in use, so its result
  always stands beside its own data.
- The names of the samples are kept in the frontend, so the list needs no request; a browser test compares
  them with the server's.

### 44. Moving between pages is animated by the browser, inside each page
**Decision (2026-12-24, extended 2026-12-25).** What is chosen (a question, a card, a menu link) grows into the
simulator it leads to, and the simulator shrinks back into its row on the way out. The question
glides to its place under the new title, a lab's drawing to the top of its page, and the rest of the
page rises into place piece by piece. It uses React's `ViewTransition` and the browser's View
Transitions, so there is no new dependency; a browser without them only gets the rising pieces.
- **Who does what.** `PageTransition` goes round what a page draws. `lib/motion/journey.ts` decides which
  piece becomes which, by giving both the same `view-transition-name` for the length of the move.
  `app/motion.css` holds the look of everything that moves on the site.
- **A move that never starts.** After a click within moments of a page loading, Chromium sometimes took no picture
  of the old page until its own 4 s limit, and nothing moved meanwhile. `journey.ts` skips such a move after 0.8 s, so
  the new page appears without its animation. **Observed** (2026-12-25, Chromium 141, six loading pages at once):
  3 freezes in 373 tries before, 0 in 438 after.
- **Results do not wait for it.** The new page loads under the animation. React holds a page's
  effects, and so the request for its first result, until an animation ends unless something updates, so
  `PageTransition` updates at the start. Measured on a production build on one machine (median of 7), the
  first result is on the page 62 to 78 ms after the click.
- **A moving piece must not be replaced.** The browser ends the whole animation, without an error, when
  an element with a name leaves the page. So `Workspace` keeps one `.ws-view` element before and
  after the first result, and a phone's fixed run button has no name of its own. Browser tests check
  that the move lasts its full 0.55 s, not only that it starts.
- **It sits in each page, not in the root layout.** Swapping pages from the layout also remade the
  layouts between, and the Quant layout keeps the file someone has opened, which was lost.
- **Clicks:** the browser gives the arriving page no clicks until the animation ends. A press during it ends
  it at once and is passed on to the button, link or menu under the pointer; a slider or list needs a
  second press. The running move is remembered by hand, because `document.activeViewTransition` is
  missing in some browsers that do animate, such as Chromium 141. A button also keeps its press when the page
  scrolls to a run's answer under a pointer that stands still.
- **Back and Forward** get the rising pieces only, because React leaves them out; the first page of a
  visit is simply there. The Quant pages that wait for their data have no card to grow into: they
  fade, and the bench rises when it is ready.
- **Reduced motion** turns all of it off.
**Rejected:** an animation library (a new dependency for the same effect), and sliding whole pages
sideways, which suggests an order that the pages don't have.

### 45. A lesson runs on the simulator, and a letter keeps one colour
Built 2026-12-24 on the kinematics page first, then on every page of the three labs.
- **A step is data** (`lib/lessons/`): the settings it starts from (the rest are the page's defaults),
  one idea, one change to make, a value that does it, and a reply from the run's numbers. `progress` answers only if the asked
  setting is the only one that moved, so a reply can't describe another experiment.
- **A lesson uses the real model.** Each step sends an ordinary request with `save_experiment: false`:
  exercises don't fill the experiment log.
- **One hook for every page** (`useLesson`): it fills in the form and presses Run, so a step is an
  ordinary run of the page. `e2e/lessons.spec.ts` plays every lesson on the real server.
- **While it runs the page shows less** (`learning` on `Workspace`): the lesson, the settings, the
  picture and the graphs, and the formula only when the step is about it.
- **Settings for a newcomer** (`letter` and `plain` on a field): the quantity's letter, large, and one
  plain line. A quantity the page draws in colour can have that colour in the settings and sentences too
  (`tone`). A field without them looks as before.
- **The step's setting stands out wherever it is** (`Asked`, `Setting`): a page tells the context which setting
  is asked for, so a select or a slider outside the shared form is marked the same way as a number box.
  Rows of a table of bodies become flat names (`b1-mass`, `lib/lessons/rows.ts`), so a step can ask for one cell.
  Pages built on `Bench` take the same `lesson` as those on `Workspace`.
- **Where a page reads a table of data, the table is one more setting** (`useLessonData`). A step opens a
  built-in sample as it came, because the lesson speaks of that sample's numbers. `fill` may return a promise:
  the step runs once the data has loaded, and says so if it doesn't. A file of the reader's own stays in the list.
**Rejected:** a separate tutorial page (it takes the reader away from the simulator) and a tour that
starts by itself (someone who knows the topic would have to close it every time).

## API endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Status and library versions |
| GET | `/api/v1/physics/projectile/info` | Model metadata |
| POST | `/api/v1/physics/projectile/simulate` | Exact vs adaptive SciPy solution |
| POST | `/api/v1/physics/projectile/integrators` | Fixed-step convergence study |
| POST | `/api/v1/physics/oscillator/integrators` | Methods study on the undamped oscillator: orders, long-run energy drift, modified energy for the symplectic methods, per-run checks |
| POST | `/api/v1/physics/projectile/angle-sweep` | Range against launch angle, and the best angle |
| POST | `/api/v1/physics/projectile/quadratic-drag/simulate` | Quadratic drag: adaptive SciPy solution with the exact vertical flight, vacuum comparison, diagnostics and per-run checks |
| POST | `/api/v1/physics/oscillator/simulate` | Simple, damped or driven harmonic oscillator: adaptive SciPy solution beside the exact one, derived quantities, steady state and resonance curve (`null` where undefined), and per-run checks |
| POST | `/api/v1/physics/projectile/quadratic-drag/angle-sweep` | Range against launch angle with quadratic drag (one 2.1 run per angle), the refined best angle with an accuracy estimate, the exact drag-free curve and optimum, and checks over every run |
| POST | `/api/v1/physics/oscillator/resonance-sweep` | Simulated resonance curve: one 2.3 run from rest per drive frequency, lock-in amplitude and phase beside the exact curve, the refined peak with an accuracy estimate and the exact ω_r, and checks over every run |
| GET | `/api/v1/physics/collisions/line/info` | Model metadata |
| GET | `/api/v1/physics/collisions/line/presets` | The eight presets (id, note, request) |
| POST | `/api/v1/physics/collisions/line/simulate` | Up to four blocks on a line with optional walls and restitution: the event table (first 2,000 rows), exact samples, momentum and energy bookkeeping, the stop reason, the collapse label and four per-run checks |
| GET | `/api/v1/physics/collisions/discs/info` | Model metadata |
| GET | `/api/v1/physics/collisions/discs/presets` | The six presets (id, note, request) |
| POST | `/api/v1/physics/collisions/discs/simulate` | Up to eight smooth discs in a box with restitution: the event table (first 2,000 rows), exact samples of the centres, momentum (vector) and energy bookkeeping, the stop reason, the collapse label and four per-run checks |
| GET | `/api/v1/physics/orbits/two-body/info` | Model metadata |
| GET | `/api/v1/physics/orbits/two-body/presets` | The five presets (id, note, request) |
| POST | `/api/v1/physics/orbits/two-body/simulate` | Two bodies on a bound orbit, exact from Kepler's equation: the elements, both bodies about the barycentre at even sample times, the energy split, the areal velocity, periapsis and apoapsis passages and four per-run checks |
| GET | `/api/v1/physics/kinetic/gas/info` | Model metadata |
| GET | `/api/v1/physics/kinetic/gas/presets` | The four presets (id, note, request) |
| POST | `/api/v1/physics/kinetic/gas/simulate` | Up to 200 elastic hard discs (one or two species) in a box: Z with its standard error beside the virial and Henderson references, temperatures, speed histograms with both laws, the Kolmogorov-Smirnov test, 20 time blocks, 100 animation frames and six per-run checks |
| GET | `/api/v1/economy/solow/info` | Model metadata |
| POST | `/api/v1/economy/solow/simulate` | Solow baseline and savings-policy scenario, with per-run checks |
| GET | `/api/v1/economy/multiplier/info` | Model metadata |
| POST | `/api/v1/economy/multiplier/simulate` | Keynesian dynamic multiplier: baseline and shocked scenario (up to four shocks), the response from its own recurrence, budget balance, rounds, the multiplier formulas, equations as data, and five per-run checks |
| GET | `/api/v1/economy/ad-as/info` | Model metadata |
| POST | `/api/v1/economy/ad-as/simulate` | AD-AS, short and long run: output gap and price level from their own recurrences with up to four shocks (demand, fiscal, monetary, cost-push), inflation, AD and SRAS positions, the convergence factor, adjustment half-life and long-run price change, equations as data, and four per-run checks |
| GET | `/api/v1/economy/nk3/info` | Model metadata |
| POST | `/api/v1/economy/nk3/simulate` | Backward-looking three-equation New Keynesian model with Okun's law: output, inflation, real-rate and unemployment gaps from their own recurrences with up to four shocks (demand, fiscal, monetary, cost-push), eigenvalues, spectral radius, stability margin, the steady state, equations as data, and four per-run checks; an unstable parameter set is refused (422) |
| GET | `/api/v1/economy/nk3/impulse-responses/info` | Model metadata |
| GET | `/api/v1/economy/nk3/impulse-responses/library` | The 11 shock presets (id, kind, profile, name, description) |
| GET | `/api/v1/economy/nk3/schools/info` | Model metadata |
| GET | `/api/v1/economy/nk3/schools/sets` | The three fixed school sets (id, name, assumes, policy views, parameters) |
| POST | `/api/v1/economy/nk3/schools/simulate` | One unit library shock under the Keynesian, Monetarist and New Classical sets: each set's four responses, 3.4 metrics and checks, with the framing note |
| POST | `/api/v1/economy/nk3/impulse-responses/simulate` | Impulse responses of `economy.nk3` to one unit library shock: x, π̃, r̃, ũ at lags 0..H−1, per-series peak, half-life and cumulative response, the asymptotic half-life, the sacrifice ratio (or why it is undefined), and the underlying run's checks |
| GET | `/api/v1/economy/nk3/monte-carlo/info` | Model metadata |
| POST | `/api/v1/economy/nk3/monte-carlo/simulate` | Monte Carlo of `economy.nk3` under 1-4 random AR(1) shocks with a recorded seed: per-period mean, sd and quantiles of x, π̃, r̃, ũ beside the exact sd and 90 % band, pointwise coverage, five sample paths, the final-period summary and three statistical checks |
| GET | `/api/v1/economy/nk3/sensitivity/info` | Model metadata |
| POST | `/api/v1/economy/nk3/sensitivity/simulate` | Sensitivity of one outcome of `economy.nk3` (spectral radius, half-life, sacrifice ratio, cumulative output or unemployment, long-run inflation) for one library shock: a ±δ one-at-a-time tornado over the five parameters and a sweep of one parameter with gaps, refined extremes, closed forms where they exist, and three per-run checks |
| GET | `/api/v1/foundations/physics/collisions/info`, `.../presets` | IB Foundations P3: model metadata and presets |
| POST | `/api/v1/foundations/physics/collisions/simulate` | IB Foundations P3: a 1-D collision (with e), a 1-D explosion, or a 2-D collision from a given v₁; momentum, energy, impulse, force pulse, 1-D frames and per-run checks |
| GET | `/api/v1/foundations/physics/gravity/info`, `.../presets` | IB Foundations P9: model metadata and presets |
| POST | `/api/v1/foundations/physics/gravity/simulate` | IB Foundations P9: a circular orbit (g, v, T, Kepler's third law; HL potential, energies, escape speed; the 4.3 engine run) or the field and potential on the line between two bodies, with per-run checks |
| GET | `/api/v1/foundations/physics/shm/info`, `.../presets` | IB Foundations P5: model metadata and presets |
| GET | `/api/v1/foundations/economy/inequality/info`, `.../presets` | IB Foundations E8: model metadata and presets |
| POST | `/api/v1/foundations/economy/inequality/simulate` | IB Foundations E8: Lorenz curve and grouped Gini before and after a proportional or banded tax with an equal lump-sum transfer, per-group average, net and marginal rates, and per-run checks |
| GET, POST | `/api/v1/foundations/economy/externalities/info`, `.../simulate` | IB Foundations E4: market, best and policy quantities, welfare loss, permits |
| GET, POST | `/api/v1/foundations/economy/ad-as/info`, `.../simulate` | IB Foundations E5: AD-AS before and after a change, Keynesian or neoclassical |
| GET, POST | `/api/v1/foundations/economy/exchange-rate/info`, `.../simulate` | IB Foundations E6: a floating or fixed rate after shifts, and what goods cost |
| GET, POST | `/api/v1/foundations/economy/trade/info`, `.../simulate` | IB Foundations E7: no trade, free trade and a tariff, quota or subsidy |
| GET, POST | `/api/v1/foundations/economy/gdp/info`, `.../simulate` | IB Foundations E9: nominal, real and per-person growth, and a weighted price index |
| GET, POST | `/api/v1/foundations/economy/monetary-policy/info`, `.../simulate` | IB Foundations E10: an interest rate or money supply change, traced to output and prices |
| GET, POST | `/api/v1/foundations/physics/slope/info`, `.../simulate` | IB Foundations P2: forces on a block on a slope, whether it slides, and the pushes that hold or move it |
| GET, POST | `/api/v1/foundations/physics/energy/info`, `.../simulate` | IB Foundations P4: energy along a track with resistance, or the efficiency of a motor |
| GET, POST | `/api/v1/foundations/physics/standing-waves/info`, `.../simulate` | IB Foundations P6: harmonics of a string, an open or a closed pipe |
| GET, POST | `/api/v1/foundations/physics/doppler/info`, `.../simulate` | IB Foundations P6: a moving source or listener of sound, or light |
| GET, POST | `/api/v1/foundations/physics/waves/info`, `.../simulate` | IB Foundations P6: a travelling wave and one watched point |
| GET, POST | `/api/v1/foundations/physics/interference/info`, `.../simulate` | IB Foundations P6: two slits or two speakers, exact path lengths and the pattern |
| GET, POST | `/api/v1/foundations/physics/heating/info`, `.../simulate` | IB Foundations P7: temperature and phase of a heated sample over time |
| GET, POST | `/api/v1/foundations/physics/gas-laws/info`, `.../simulate` | IB Foundations P7: an ideal gas before and after one change |
| GET, POST | `/api/v1/foundations/physics/circuits/info`, `.../simulate` | IB Foundations P8: three resistors on a real cell, in series, parallel or both |
| GET, POST | `/api/v1/foundations/physics/springs/info`, `.../simulate` | IB Foundations P12: a hung load or a launched trolley, force and stored energy |
| GET, POST | `/api/v1/foundations/physics/fluid/info`, `.../simulate` | IB Foundations P13: a ball in a fluid with weight, buoyancy and Stokes drag |
| GET, POST | `/api/v1/foundations/physics/resistance/info`, `.../simulate` | IB Foundations P14: a wire from its resistivity, or a sensor in a potential divider |
| GET, POST | `/api/v1/foundations/physics/background/info`, `.../simulate` | IB Foundations P15: a count with background, or a decay chain of two |
| GET, POST | `/api/v1/foundations/physics/charges/info`, `.../simulate` | IB Foundations P16: field, potential and force of two point charges |
| GET, POST | `/api/v1/foundations/physics/deflection/info`, `.../simulate` | IB Foundations P17: a charged particle between two plates, with an optional magnetic field |
| GET, POST | `/api/v1/foundations/quant/correlation/info`, `.../simulate` | IB Foundations Q2: Pearson's r, both regression lines and a prediction, from two lists of numbers |
| GET, POST | `/api/v1/foundations/quant/distributions/info`, `.../simulate` | IB Foundations Q3: seeded binomial or normal tries beside the exact chances |
| GET, POST | `/api/v1/foundations/quant/probability/info`, `.../simulate` | IB Foundations Q4: conditional probability from a test, a table or three sources |
| GET, POST | `/api/v1/foundations/economy/commons/info`, `.../simulate` | IB Foundations E11: a shared fishing ground with free entry, licences or a tax |
| GET, POST | `/api/v1/foundations/economy/phillips/info`, `.../simulate` | IB Foundations E12: short-run and long-run Phillips curves after a demand or cost change |
| GET, POST | `/api/v1/foundations/quant/expected-value/info`, `.../simulate` | IB Foundations Q5: expected value, fair price and simulated games |
| GET, POST | `/api/v1/foundations/quant/sampling/info`, `.../simulate` | IB Foundations Q6: five sampling methods on a made-up school |
| GET, POST | `/api/v1/foundations/economy/fiscal-policy/info`, `.../simulate` | IB Foundations E13: spending and taxes, the multiplier, crowding out, the output gap and the budget |
| GET, POST | `/api/v1/foundations/economy/market-power/info`, `.../simulate` | IB Foundations E14: a monopoly, monopolistic competition or perfect competition in the short and long run |
| GET, POST | `/api/v1/foundations/quant/inverse-normal/info`, `.../simulate` | IB Foundations Q7: a value, mean or standard deviation from a probability |
| GET, POST | `/api/v1/foundations/physics/refraction/info`, `.../simulate` | IB Foundations P18: a light ray at the boundary of two materials |
| GET, POST | `/api/v1/foundations/physics/greenhouse/info`, `.../simulate` | IB Foundations P19: the ground and one layer of atmosphere, in balance and on the way there |
| GET, POST | `/api/v1/foundations/physics/energy-levels/info`, `.../simulate` | IB Foundations P20: a jump between two levels of hydrogen and its photon |
| GET, POST | `/api/v1/foundations/physics/gold-foil/info`, `.../simulate` | IB Foundations P21: an alpha particle's path past a nucleus |
| GET, POST | `/api/v1/foundations/physics/fission/info`, `.../simulate` | IB Foundations P22: a chain reaction by chance, and the energy released |
| GET, POST | `/api/v1/foundations/physics/stars/info`, `.../simulate` | IB Foundations P23: radius, distance and kind of a star |
| GET, POST | `/api/v1/foundations/physics/rotation/info`, `.../simulate` | IB Foundations P24: a body rolls down a slope, or is turned on an axle |
| GET, POST | `/api/v1/foundations/physics/relativity/info`, `.../simulate` | IB Foundations P25: one journey, timed by two observers |
| GET, POST | `/api/v1/foundations/physics/thermodynamics/info`, `.../simulate` | IB Foundations P26: a change of a gas, or a Carnot cycle |
| GET, POST | `/api/v1/foundations/physics/induction/info`, `.../simulate` | IB Foundations P27: the emf in a rod, a turning coil or a changing field |
| GET, POST | `/api/v1/foundations/physics/quantum/info`, `.../simulate` | IB Foundations P28: photoelectric effect, Compton scattering, electron diffraction |
| POST | `/api/v1/foundations/physics/shm/simulate` | IB Foundations P5: SHM of a spring or a small-angle pendulum over two periods (x, v, a, energies), the 2.3 engine's x, the pendulum's exact period, and per-run checks |
| GET | `/api/v1/foundations/physics/uncertainty/info`, `.../presets` | IB Foundations P11: model metadata and presets |
| POST | `/api/v1/foundations/physics/uncertainty/simulate` | IB Foundations P11: two measurements combined by +, −, ×, ÷ or a power: the IB rule, the true worst case, the quadrature spread, a seeded sample and per-run checks |
| GET | `/api/v1/foundations/physics/graphing/info`, `.../presets` | IB Foundations P11: model metadata and presets |
| POST | `/api/v1/foundations/physics/graphing/simulate` | IB Foundations P11: points with y error bars: least squares, the exact max/min gradient lines (or a by-eye fallback), Δm, Δc and per-run checks |
| GET | `/api/v1/foundations/physics/kinematics/info`, `.../presets` | IB Foundations P1: model metadata and presets |
| POST | `/api/v1/foundations/physics/kinematics/simulate` | IB Foundations P1: motion on a line (s-t, v-t, a-t, area and gradient read-outs) or a projectile without fluid resistance (with an optional linear-drag path), and per-run checks |
| GET | `/api/v1/quant/datasets/samples` | Bundled synthetic datasets |
| POST | `/api/v1/quant/datasets/profile` | Profile an uploaded CSV (base64) or a bundled sample |
| POST | `/api/v1/quant/data/clean` | Apply a cleaning recipe to an upload or a sample: a log of every step and the cleaned table's profile (roadmap 5.1) |
| POST | `/api/v1/quant/data/explore` | Explore up to 8 numeric columns of the cleaned table: summaries, lag-1 autocorrelation, a stated scatter subset, time plots with gaps (roadmap 5.2) |
| POST | `/api/v1/quant/stats/correlation` | Pearson and Spearman correlation for every pair of 2-8 numeric columns of the cleaned table, with p-values and intervals (roadmap 5.3) |
| POST | `/api/v1/quant/stats/correlation/coverage` | Seeded simulation of how often the correlation intervals contain the true value, beside the exact coverage (roadmap 5.3) |
| POST | `/api/v1/quant/stats/ols` | Least squares of one numeric column on 1-10 others of the cleaned table, with classical and HC0-HC3 standard errors and diagnostics (roadmap 5.4) |
| POST | `/api/v1/quant/stats/ols/coverage` | Seeded simulation of how often the classical and HC slope intervals contain the true slope, with equal or unequal error spread (roadmap 5.4) |
| POST | `/api/v1/quant/series/analyse` | One column of the cleaned table in date order: a transform, rolling SD, ACF and PACF with bands, Ljung-Box, ADF and KPSS, and STL with a period (roadmap 5.5) |
| POST | `/api/v1/quant/series/forecast` | Forecasts from the mean, naive, seasonal naive and drift baselines and an AR(p) with 80 % and 95 % intervals, scored by rolling origin against the naive benchmark (roadmap 5.6) |
| POST | `/api/v1/quant/series/forecast/coverage` | Seeded coverage of forecast intervals on random walks and AR(1) series, with exact targets where known (roadmap 5.6) |
| POST | `/api/v1/quant/backtest/run` | One rule from a fixed menu on one price series, with a one-bar delay and proportional costs, beside buy-and-hold over the same span (roadmap 6.1) |
| POST | `/api/v1/quant/backtest/walk-forward` | A grid of one rule's settings chosen in-sample (holdout or walk-forward) and judged out-of-sample, with Lo, Mertens and stationary-bootstrap intervals for the Sharpe ratio (roadmap 6.2) |
| POST | `/api/v1/quant/backtest/walk-forward/coverage` | Seeded simulation: how often each Sharpe-ratio interval contains the true value (roadmap 6.2) |
| POST | `/api/v1/quant/backtest/overfit` | Every setting of one rule in- and out-of-sample, the best's decay, the best expected on noise, a shuffle null with its p-value, PSR and DSR (roadmaps 6.3-6.4) |
| POST | `/api/v1/physics/pendulum/simulate` | A pendulum released from up to 179°: exact, numerical and small-angle motion |
| POST | `/api/v1/physics/charged-particle/simulate` | A charged particle circling in a uniform magnetic field |
| POST | `/api/v1/physics/collisions/pi/simulate` | Two blocks and a wall: collisions counted against the digits of π |
| POST | `/api/v1/physics/projectile/drag-comparison/simulate` | One throw with no air, linear drag and quadratic drag |
| POST | `/api/v1/physics/three-body/figure-eight/simulate` | Three equal stars on one figure-eight path, and what a small change does to it |
| GET | `/api/v1/experiments`, `/api/v1/experiments/{run_id}` | Experiment log |
| GET | `/api/v1/experiments?lab=&limit=&offset=` | The log, newest first, with each model's one-line headline |
| PATCH | `/api/v1/experiments/{run_id}` | Set a run's name and note (nothing else can change) |
| DELETE | `/api/v1/experiments/{run_id}` | Remove a run for good: 204, or 404 if there is none |
| POST | `/api/v1/experiments/{run_id}/replay` | Rerun a stored run; verdict identical / within tolerance / differs |
| POST | `/api/v1/experiments/{run_id}/outputs` | Recompute a stored run's full response, with whether it is bit-identical; saves nothing |
| GET | `/api/v1/experiments/{run_id}/export` | The run record as a versioned JSON download (`export_version: 1`) |

### 46. One sky, one slider, and a drawing for every page on a list
Built 2026-12-24. Static looks only; what moves is decision 44.
- **The home page's sky is the site's one decoration** (`--plate` in `globals.css`): it tops the lab
  and IB list pages, the cards on them and the invitation to a lesson. Pictures that are not
  the cannon scene stand on a pale version of it (`--stage-bg`). Both have a dark version.
- **Every IB card has its own drawing** (`ModuleFigure.tsx`), from the topic's formula like those of
  `LabFigure`. They are pictures, not results, and are hidden from screen readers.
- **Sliders are drawn by the page**, so they look alike in every browser. CSS can't read a slider's value,
  so each one passes it as `--at` (`sliderAt`), which fills the track up to the thumb.
- **The whole card, tile or row is the link**: the link's `::after` covers it, so there is still one link
  for a keyboard or a screen reader.
- **The answer stands on a tint** and the key numbers are larger, since they are what a run is for.
**Rejected:** a colour per lab (blue, green and orange already mean something in the graphs) and
photographs (they would say nothing about the model).

### 47. A link carries settings in the address; a target is data that a test proves reachable
Built 2026-12-27.
- **`?setup=`** holds the model's id and its inputs, as a run record names them, in base64url
  (`lib/share/setup.ts`). Nothing is stored, so it opens in any browser, unlike `?run=`, whose run lives in one
  browser (decision 37). It only fills in the form: the reader presses Run.
- **An address is untrusted input.** Only plain data passes (finite numbers, texts of at most 60 characters, limits on depth
  and count), for a page that exists. The form's checks and the server's schemas then treat it as typed
  settings. If a page still can't draw what it holds, `LinkGuard` removes it and opens the page as usual.
- **The opening picture is never passed off as the link's result.** It stays, marked as out of date, until the reader
  runs the settings (`linkFilled` in `useStartingRun`).
- **Quant Lab pages that need a table have no such link**, since an address can't hold the table.
- **Targets are data** (`lib/targets/targets.json`): what to read from the response, how close it must come, and one solution.
  `test_targets.py` runs every solution through its model, and checks that the page's starting run misses. `?target=`
  names a target and leaves the settings out, so a link never gives the answer away.
- **Simulated readings** (`lib/measure/`) are made in the browser, never by a model, and are labelled as made up.
  They reach the graphing page through the same `?setup=` link.
**Rejected:** storing shared setups on the server (it would need accounts or a clean-up rule), a sender's own text in
a link (anyone could put words on the site), and points or streaks for targets.

### 48. Settings scroll with the page, and one button puts them back
Built 2026-12-27.
- **No box that scrolls by itself.** The settings stick beside the picture. For a form taller than the window,
  `useTallSide` sets a negative `top`, so it moves with the page until its end shows. Only a lesson keeps its own scroll.
- **Reset is a remount.** `StartAgain` (in `ModelPage`) gives the simulator a new `key`, so every form goes back to its own
  starting state without code of its own. It also drops the page's kept run and `?run=` or `?setup=`, but not `?target=`.
- **A phone** has one row for the lesson's invitation, Run fixed at the bottom with a button to the settings beside it, and
  in a lesson the one setting a step asks for straight under its text.
- **A refused run says so beside Run**, naming the setting; the reason stays by the setting, which takes the focus.
- **A saved graph is drawn again for paper**: light colours on white, three times the size, named after its title. The
  results file of an IB page says what each number is and its unit, read from the API contract (`kit/meaning.ts`).
- **At 200 saved runs** the browser drops the oldest that has no name or note first.
**Rejected:** a reset function per form (about 100 forms, each a place to forget a setting).

### 49. Formulas are typed on one line and drawn as mathematics
Built 2026-12-27, all in the browser; no model, request or stored run changed.
- **One place reads them.** `lib/maths/parse.ts` turns a typed line into fractions, roots, powers and indices, and `Maths`
  draws it with HTML and CSS. The source stays one line, so `workedLine` still evaluates the same text that is drawn.
- **How to type one:** `÷` is always a fraction and `_` starts an index (`v_x`). A `/` becomes a fraction only between
  mathematical terms: units (`m/s`), dates and "and/or" stay as typed.
- **Drawn once, read once.** The drawn copy is hidden from screen readers, which get the typed line. A test that reads the
  text of an element finds both; `typed()` in `components/typed.fixture.ts` leaves the drawn copy out.
- **Tests:** `parse.test.ts` works out each sum as typed and as drawn, and the two must agree.
- **Not covered:** graph titles, legends and dropdown lists hold plain text only, so formulas there stay on one line.
**Rejected:** KaTeX (a new dependency with its own fonts, and every formula would need a second, LaTeX, copy that could
drift from the one that is evaluated).

## Adding a new model (the intended pattern)

1. Create `backend/src/simforge/<lab>/<model>/` with pure `analytical.py`/`numerical.py`
   (or `simulation.py`), plus `schemas.py` and `model.py` (`MODEL_INFO`, `UNITS`,
   `ASSUMPTIONS`, `run()`).
2. Write reference tests *first*. List them in `SCIENTIFIC_VALIDATION.md`.
3. Add a route in `api/routes/` with the model's `ModelEntry` next to it, call
   `execute(entry, ...)` from the endpoint, and add the entry to `api/registry.py`. A new routes module, or
   an address outside its module's others, also goes in `ROUTES` (`api/app.py`; a test fails without it). The
   registry test then checks that stored inputs rebuild the same computation.
4. Run `make api-types`, then build the UI in `frontend/src/components/` inside `Workspace`
   (a study: inside `Bench`), in a `ModelPage` (it brings the page transition), with its route in `src/app/` and its entry in
   `lib/nav/menus.ts` (a new topic also needs a drawing in `LabFigure.tsx`), with form fields declared through `spec()` in `lib/fields.ts`. Add the model to the
   response union in `api/outputs.py` and `lib/api/models.ts`, give it CSV tables
   (`lib/export/tables.ts`), reference curves (`lib/reference/overlay.ts`) and its stored
   fields (`lib/reference/compare.ts`), and add a case to `e2e/stored-fields.spec.ts`.
   Give it a starting run: a line in `scripts/starting-pages.mjs`, `useStartingRun` in the lab, then
   `node scripts/starting-runs.mjs <model id>` with the app running. Remake the file whenever the
   model or the page's defaults change. A `Bench` page also names its settings in
   `lib/workspace/settings.ts`.
   Show any text that can hold a formula through `Maths` (decision 49). Name the terms its page shows in `lib/words.ts`. An IB page also gets its formula in
   `lib/worked/`, a drawing in `ModuleFigure.tsx` (a test fails without one), a question in `lib/practice/questions.json` (a test fails without one), a plain line
   on its settings and a lesson in `lib/lessons/` (listed in `e2e/lessons.spec.ts`; a kit page only needs
   its entry in `KIT_LESSONS`).
5. Add a chapter to the lab's learning guide (`docs/`).

## Deliberately not included (yet)
No accounts or authentication, no background job queue, no ORM or migrations framework, no
containerised deployment and no paid APIs. Each will be added only when a concrete
need appears (see ROADMAP.md).
