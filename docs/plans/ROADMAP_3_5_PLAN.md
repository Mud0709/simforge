# Roadmap 3.5 plan: schools of thought

Status: planned and reviewed (3 plan reviewers, findings applied; see Review record). Step 3.5
of `ROADMAP.md` (Phase 3, Economy Lab). It builds on 3.3 (`economy.nk3` 1.0.0) and 3.4
(`economy.nk3.impulse_responses` 1.0.0), both merged, and the phase plan's row 3.5 and forks
8-9 (`docs/plans/ROADMAP_3_PHASE_PLAN.md`).

## Scope
A new model `economy.nk3.schools` 1.0.0: **one library shock (3.4's presets) traced under three
named parameter sets of the 3.3 equations**, Keynesian, Monetarist and New Classical, side by
side. Each set states what it assumes about the economy; the page frames every set as "what
follows if you assume this", never a verdict. No change to `economy.nk3` or
`economy.nk3.impulse_responses` (schemas, digests and golden runs stay byte-identical, checked).

## Decisions
Each lists the options, the **choice** in bold, and the reason.

- **D1. Vehicle** (fork 9a). (a) **A new model id that takes 3.4's `preset`, `persistence` and
  `horizon`, and runs 3.4's study (`nk3_irf.model.run`) once per set**; (b) a parameter on
  3.4's model; (c) AD-AS sets. (a): 3.3 and 3.4 stay fixed.
- **D2. The sets are fixed, not editable.** (a) **fixed**; (b) editable. (a), because an edited
  set no longer carries its school's name honestly. The panel shows the values and says "type
  them into the NK form above to explore around a set". The set values are not stored inputs,
  so **changing any set value requires a version bump** (replay refuses other versions).
- **D3. One common policy rule; the sets differ only in what they assume about the economy.**
  (a) **every set uses the same inflation-only rule φ_π = 0.5, φ_x = 0, and β = 2**; (b) a
  school-specific rule per set. (a), from the reviews: a Taylor-type rule is not a Monetarist
  money-growth rule, Keynesians stressed fiscal policy (which this model has only as a demand
  shift), and a different rule per set confounds every comparison. With one rule, every
  difference between sets comes from a and κ alone, and each set has a single real decay rate
  λ = 1 − κaφ_π (no alternating mode). Each school's policy views are stated in words,
  labelled "not modelled here".

  | Set | a | κ | λ = 1 − κaφ_π | Assumes about the economy (stylised) |
  |---|---|---|---|---|
  | `keynesian` | 0.5 | 0.2 | 0.95 | sticky prices (flat short-run Phillips curve, small κ); spending not very rate-sensitive (small a) |
  | `monetarist` | 1.5 | 0.5 | 0.625 | spending rate-sensitive (large a); prices adjust at a moderate speed |
  | `new_classical` | 1.0 | 1.5 | 0.25 | flexible prices and fast market clearing (steep short-run supply, large κ); expectations here are still backward-looking (D4) |

  Stability: 0 < κaφ_π = 0.05, 0.375, 0.75 < 2 (3.3's Jury condition with φ_x = 0).
  **Shared by all three sets** (stated on the page): the accelerationist Phillips curve
  π̃_t = π̃_{t−1} + κx_t (a natural rate, a vertical long-run Phillips curve, full inflation
  inertia), so the Keynesian set is a post-1970 Keynesian, not the 1960s stable trade-off; and
  the whole model is New Keynesian, a later synthesis inside which the sets are built.
  Values are stylised to display each assumption, not estimated or cited numbers;
  characterisations from standard textbook accounts (e.g. Snowdon and Vane, *Modern
  Macroeconomics*, 2005), **from memory, not verified in this session**, labelled so on the page
  and in the brief.
- **D4. New Classical without rational expectations** (fork 8a). Labelled "flexible prices,
  backward-looking expectations". The page and response say: policy ineffectiveness and
  costless credible disinflation need rational expectations, which this model lacks. Its small
  sacrifice ratio (1/κ = 2/3) and short-lived output gap come only from the large κ, not from
  credibility; nothing here shows or refutes those propositions.
- **D5. Framing.** A fixed note on the response and page, shown before any chart: "Schools of
  thought here are assumption sets: what follows if you assume this. Each is one stylised
  parameter set inside a New Keynesian model, with the same policy rule; they say nothing about
  which school is right." Sets in historical order, equal-weight neutral colours, no "best"
  highlighting, no ranking or sorting by any metric. Each metric cell carries its label
  (proved / measured within the horizon), as 3.4 does.
- **D6. Response.** `schools: list[SchoolResult]` in D3's order; each has `id`, `name`,
  `assumes`, `policy_views` (words, "not modelled here"), `parameters`, the four IRF series,
  its 3.4 `summary`, `sacrifice_ratio_note` and `checks` (3.3's per-run checks for that set).
  Shared: `preset`, `persistence`, `shock`, `horizon`, `lags`, `units`, `assumptions`
  (3.4's plus "common rule" and "shared Phillips curve"), `equations` (3.4's), `framing_note`,
  `method_note`, `illustrative_note`. The stored summary is `{set id: 3.4 summary}`;
  `compare.ts` rebuilds that dict from the list.
- **D7. Replay tolerances.** 3.4's rules for each set, prefixed with its id
  (`keynesian.*.peak_lag`, ...): no new bounds (a reviewer checked every flattened field of 4
  presets matches exactly one rule).
- **D8. Sets served as data** (`GET /api/v1/economy/nk3/schools/sets`). Headline: each set's x
  peak and sacrifice ratio, e.g. "keynesian x peak 1, SR 5; monetarist ...". No reference overlay (as 3.4).

## Reference formulas (independent of the code)
Timing as 3.4: the unit shock starts at period 1; lag j is period j + 1.
- **S1 Identity.** For each set, every series, summary field and check equals (i) a separate
  3.4 run and (ii) a separate 3.3 run (`economy.nk3`) with that set's parameters and the unit
  shock. Exact float equality: orchestration evidence, labelled so, not science.
- **S2 Closed forms (φ_x = 0, every set).** With c = κaφ_π and λ = 1 − c, a one-off unit
  demand or fiscal shock gives x_0 = 1, π̃_0 = κ, and for j ≥ 1 x_j = −aφ_πκλ^{j−1},
  π̃_j = κλ^j (derived on paper, confirmed by a reviewer). References use `Fraction(float)`
  of the parameters (0.5 and 1.5 are binary; κaφ_π is then exact in rationals of the floats).
- **S3 Sacrifice ratio** (3.4 I4): SR = 1/κ = 5, 2 and 2/3 wherever 3.4 defines it with no
  cost-push after the peak.
- **S4 Limits, stated only where true.** (a) Rate channel: a one-off monetary shock gives
  x_1 = −a exactly, so the Keynesian set's output response to a rate shock is a third of the
  Monetarist set's. (b) Inflation inertia: for demand, fiscal and monetary presets at a fixed
  H, |π̃_j| ≤ κ·Σ_{k≤j}|x_k| (telescoped Phillips curve), so the inflation response shrinks
  with κ at fixed horizon (not for cost-push, and not the permanent-demand long run π̃_∞ =
  1/(aφ_π), which does not depend on κ). (c) Speed: the tail decays as λ^j, faster for larger
  c ∈ (0, 1]; the total Σ_{j≥1}|x_j| = 1 for every c ∈ (0, 1] (geometric series), so faster
  adjustment does not mean a smaller total output response after impact. Each tested on the
  sets and on a κ sweep inside the stability region, in `Fraction`.
- **S5** The page claims an ordering only where S3 or S4 proves it; any other comparison is
  "observed in this run", and differences are attributed to a and κ (D3), never to a school.

## Tolerances
None new: S1 is exact equality; S2-S4 compare the float run with `Fraction` within 3.3's
per-period bounds (twice), as 3.4 does.

## Slices (test-first with `tdd`)
### Slice 1: sets and study (risky: scientific core; `test-writer` with `model: opus`, main session builds, 1 `reviewer`)
Package `backend/src/simforge/economy/nk3_schools/` (`sets.py` pure data, `model.py`
orchestrating 3.4's `run` per set).
**Acceptance.** `cd backend && uv run pytest tests/economy/test_nk3_schools.py -q`
1. S1 (both parts) holds for all 11 presets at H = 40, for each set.
2. S2 and S3 hold for each set against `Fraction`.
3. S4 (a)-(c) hold; each set's exact stability margin is positive.
4. The text: New Classical says "backward-looking expectations" and names rational
   expectations as absent; every set lists assumptions and policy views marked "not modelled".

### Slice 2: schemas, API, registry, golden run, contract (risky: inputs and limits; `test-writer`, main session builds, `/security-review`)
`POST /api/v1/economy/nk3/schools/simulate`, `GET .../schools/info`, `GET .../schools/sets`;
`ModelEntry` with D7's tolerances and D8's headline; registry, `outputs.py`, a golden case
appended to `tests/api/test_registry.py` and pinned with `uv run python -m tests.api.pin_golden_runs`.
**Acceptance.** `cd backend && uv run pytest tests/economy/test_nk3_schools_schemas.py tests/api/test_nk3_schools_api.py tests/api/test_nk3_schools_limits.py tests/api/test_registry.py tests/api/test_golden_digests.py -q`,
then `make api-types` and commit, then `git diff --exit-code frontend/src/lib/api`.
1. Unknown fields or preset, non-finite or out-of-range persistence/horizon, the cost-push cap,
   persistence on a non-persistent preset are refused with 422 (an over-size body with 413), and a
   message saying what to change; values at the bounds are accepted.
2. A stored run replays within tolerance; every flattened summary field matches one rule.
3. The `economy.nk3` and `economy.nk3.impulse_responses` golden digests are unchanged.
4. The response carries the framing note and every set's assumptions and policy views.

### Slice 3: the panel on `/economy/nk3` (routine; `test-writer`, main session builds)
`Nk3SchoolsPanel`: preset, persistence, horizon; one chart per variable with three
equal-weight lines; a table of each set's parameters, assumptions and policy views; a metrics
table per set with labels and no ranking; the framing note first; each set's checks. 1.6 wiring:
response union, CSV (all three sets), stored fields (`compare.ts`, dict from the list), reopening
(`lib/runs/pages.ts` → `/economy/nk3`), no overlay, a `stored-fields` case for
`economy.nk3.schools`.
**Acceptance.** `cd frontend && npx vitest run src/components/Nk3SchoolsPanel.test.tsx` and
`CI=1 npx playwright test e2e/nk3-schools.spec.ts e2e/stored-fields.spec.ts --trace off`.
1. The framing note is visible before any chart.
2. Three lines per chart, labelled by set; the table shows assumptions and policy views.
3. A run reopens with its inputs; CSV holds all three sets; the stored-fields case passes.

### Slice 4: docs, guide, brief (routine: main session)
`SCIENTIFIC_VALIDATION.md` section (S1 labelled orchestration), `ARCHITECTURE.md`,
`ROADMAP.md`, `README.md`, `docs/ECONOMY_LEARNING_GUIDE.md` Part 15 (~250 lines; IB terms
SRPC/LRPC, natural rate, recessionary/inflationary gap; the IB "Monetarist/New Classical"
grouping against Keynesian; sacrifice ratio marked beyond IB), `docs/briefs/` 3.5.
**Acceptance.** `python3 scripts/doc_index.py --check`, `python3 scripts/check_excerpts.py`,
then `scripts/run_logged.sh check 'scripts/check.sh --e2e'` green once.

## Risks
- **Framing** (largest): D3's common rule, D4, D5, S5.
- **Calibration provenance:** stylised values and unverified characterisations, labelled.
- **Keynesian half-life** (λ = 0.95, asymptotic ≈ 13.5 periods) needs H ≳ 30 to be measured;
  shorter horizons give 3.4's `null` with its reason.

## Out of scope / Not done
Rational expectations (later extension); school-specific policy rules; money-growth rules;
user-editable sets; AD-AS sets (fork 9b); other schools; changes to 3.3 or 3.4.

## Forks for the author (recommended option taken)
D2 fixed sets; D3 one common rule with stylised a and κ; D4 label New Classical honestly
instead of refusing it or building rational expectations. Reverse before slice 1 by editing
this plan; after, a version bump.

## Review record
Plan review (3 reviewers, 2026-12-02). Science: S4's "x shrinks as κ grows" and "π̃ vanishes as
κ → 0" were false or partial (restated as S4 a-c); λ = 0.1 not exact for φ_π = 0.3; φ_π = 0.3
confounded π̃_∞. Framing: a Taylor rule is not Monetarist; the accelerationist curve is shared;
New Classical's small SR comes from κ; Keynesian values looked slow by construction and
confounded. These led to D3's common rule. Architecture: golden digests, a limits file,
compare.ts mapping, pages.ts, a direct 3.3 identity, the version-bump rule and a headline added.
Slice reviews (2026-12-02). Slices 1-2 (1 reviewer, correctness and input security): no must-fix;
the method note's "proved" SR ordering narrowed to where SR = 1/κ, D8's headline brought in line
with the code, "wages" dropped from the Keynesian text (no wage equation). Slice 3 tests: the
panel's horizon label collided with the NK form's "Horizon"; renamed "Schools horizon". Test
findings: S4(b) holds as a bound only (pinned by a test); the New Classical
`monetary.permanent` trough lag at H = 40 has no exact margin (documented).
Whole-step review (2026-12-02): no must-fix; the guide and D3 lost "wages", the panel's "proved"
SR label now fails safe for any lasting cost-push preset, exact values in the Part 15.4 table,
the Keynesian reverse-L AS named, the reopen message names persistence.
