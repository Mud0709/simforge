# Roadmap 3.4 plan: shock library and impulse responses

Status: built (slices 1-4), reviewed (3 plan reviewers; slice reviews in the Review record). Step 3.4 of `ROADMAP.md` (Phase 3, Economy Lab). It builds on 3.3
(`economy.nk3` 1.0.0, merged) and the phase plan's row 3.4 and forks 2-3
(`docs/plans/ROADMAP_3_PHASE_PLAN.md`).

## Scope
A new model `economy.nk3.impulse_responses` 1.0.0, which is a study built from one `economy.nk3`
run (fork 3). It provides:
- a **named shock library** that covers the four kinds × profiles (one-off, persistent,
  permanent);
- **unit-normalised impulse responses** (IRFs) of x, π̃, r̃ and ũ for the chosen preset and
  parameters;
- per-variable **peak**, **half-life** and **cumulative response**, and the **sacrifice ratio**;
- a panel on `/economy/nk3` that shows them against the zero baseline ("baseline (no shock)").

No version bump of `economy.nk3` (fork 2a): its equations, schemas and golden run stay
byte-identical.

## Decisions
Each decision lists the options, the **choice** in bold, and the reason. To reverse one before
its owning slice, edit the decision; after that slice, edit the slice.

- **D1. Vehicle** (forks 2a, 3a). (a) **A new model id that takes `Nk3Parameters`, one preset
  and a horizon, and runs `economy.nk3`'s engine with a single unit shock**; (b) an extra
  endpoint on `economy.nk3`. (a), because 3.3's response and digest stay fixed. The study's
  response carries the underlying run's C1-C4 per-run checks unchanged.
- **D2. The library.** Each preset has a stable id `<kind>.<profile>`, a name, the profile, and a
  one-line "what this represents".
  - **Kinds:** `demand`, `fiscal`, `monetary`, `cost_push`.
  - **Profiles:** `one_off` (ρ = 0), `persistent` (ρ = 0.5 by default, user-set in [0, 0.95]; for
    cost-push in [0, 0.9], 3.3's D3 cap; the 0.95 cap keeps "persistent" visibly distinct from
    "permanent", whose ρ = 1 has its own presets), and `permanent` (ρ = 1).
  - `cost_push.permanent` is **not in the library** (3.3 D3: it leaves x* = −s/κ forever). That
    gives **11 presets**.
  - `fiscal` enters through d exactly as demand does (3.3 decision). Its presets exist so the IB
    vocabulary is present, and the panel says "same channel as demand in this model".
  - The library is also served as data (`GET .../impulse-responses/library`), so the frontend
    never hard-codes it.
- **D3. Normalisation and timing.** The shock has size +1 (one unit of its kind: a log point for
  demand and fiscal, a percentage point for monetary and cost-push) and starts at s = 1, from the
  steady state. IRFs are reported at lags j = t − s = 0..H − 1. "Unit-normalised" means the
  response per unit of shock. Linearity (R8 of 3.3) makes a size-A response A times this, and the
  panel says so.
- **D4. Metrics** (per variable y ∈ {x, π̃, r̃, ũ}). y_∞ is the R4 steady state (0 for a
  temporary shock).
  - **Peak:** the lag j* of the largest |y_j − y_∞| within the horizon. Report the signed y_{j*}
    and j*. The earliest j wins a tie.
  - **Half-life within the horizon:** the first lag j ≥ j* from which |y_k − y_∞| ≤
    ½|y_{j*} − y_∞| holds for every k up to H − 1. It is `null` with a reason when the horizon
    ends first, or when the peak deviation is 0.
    - It is reported as the number of lags after the peak, j − j*, and labelled "measured within
      the horizon". The asymptotic property ln 2 / (−ln r) with r = max(ρ(A), ρ_shock) (r = ρ(A) for a permanent shock, the rate at which
      the deviation from the new steady state decays) is reported
      beside it, labelled "asymptotic decay rate, a property of the parameters" (as in 3.2's
      half-life label); it is `null` when r = 0, or when the float r rounds to 1 next to the
      stability boundary.
  - **Cumulative response:** Σ_{j=0}^{H−1} y_j, in unit-periods, labelled "within the horizon".
    For x it is the cumulative output gap.
  - **Sacrifice ratio** (one number per run), over the disinflation episode:
    - Let p be the period of the highest π̃ (signed maximum, earliest on ties), and q > p the
      period of the lowest π̃ after p (earliest on ties). Then
      SR = (−Σ_{t=p+1}^{q} x_t) / (π̃_p − π̃_q), the output given up per point of inflation
      removed from peak to trough.
    - It is defined only when q exists and the numerator and the denominator each exceed twice
      their rounding bounds (a disinflation clearly happened within the horizon); otherwise it is
      `null` with a reason. A float plateau with rounding jitter therefore never yields a noise SR.
    - At the defaults it equals 1/κ for 8 presets: one-off and persistent demand and fiscal, all
      three monetary, and one-off cost-push (it is also defined for persistent cost-push, about 2.38,
      observed in slice 4). Permanent demand and fiscal give a monotone rise of
      π̃ (peak at H, no trough), so SR is `null` there; it is defined for them only under
      alternating parameters.
    - Source and units: the standard sacrifice ratio is output lost per point of permanent
      disinflation (Ball 1994, from memory, not verified in this session). The peak-to-trough
      window after a temporary shock is this plan's adaptation, labelled as such. Units: log
      points of output gap × periods per percentage point of inflation.
- **D5. The sacrifice-ratio identity (proved, taught).** Telescoping the Phillips curve over
  (p, q] gives π̃_q − π̃_p = κΣx_t + Σs_t. So whenever no cost-push term is active after p,
  **SR = 1/κ exactly in exact arithmetic wherever SR is defined**, whatever the policy rule.
  This covers every demand, fiscal and monetary preset, and one-off cost-push. Only persistent cost-push
  differs, by the term Σ_{t∈(p,q]} s_t.
  - Teaching point: a flatter Phillips curve (small κ) means a costlier disinflation, and in the
    backward-looking model the Taylor rule changes how fast the cost is paid but not how much.
    This is labelled a property of this model (accelerationist Phillips curve), not of real
    economies.
- **D6. Inputs** (3.3 D3 bounds reused). `Nk3Parameters` plus `preset` (one of the 11 ids, an
  enum), `persistence` (used only by persistent presets; a value sent with any other profile is
  refused with a message), and `horizon` H ∈ [2, 400] (default 40). Unstable parameters are
  refused by 3.3's exact check and message.
- **D7. Replay.** The study is deterministic. The summary fields are compared with the same rules
  as 3.3 (per-field tolerances; the integer lags j* and half-life compared exactly). If a
  recorded lag changes by a tie flip within rounding, the result is "differs", and that is
  documented.

## Reference formulas (derived on paper; checked by the reviewers)
- **I1** IRF = the `economy.nk3` paths for the single unit preset shock. Independent reference:
  the structural equations iterated in `Fraction` (as in 3.3, written again in the test file).
- **I2** Eigen-decomposition (one-off shocks, after the drive ends: demand and cost-push from
  lag 0, monetary from lag 1): x_j = c₁λ₁^j + c₂λ₂^j, with c₁, c₂ fitted from the first two
  post-drive values. Checked in `decimal` (50 digits) for distinct real λ. Since det A ≤ 0, the
  only repeated root is λ = 0 (T = 0, φ_x = 0, κaφ_π = 1): there the response is 0 after two
  lags, checked as an edge case.
- **I3** z-transform for AR(1) demand: X(z) = A·G(z)/(1 − ρz⁻¹), with G the one-off transfer
  function. Checked as a convolution of the one-off IRF with ρ^j in `Fraction`.
- **I4** Telescoped Phillips curve (D5): π̃_q − π̃_p = κΣ_{(p,q]}x + Σ_{(p,q]}s, in `Fraction`;
  hence SR = 1/κ for the listed presets.
- **I5** Okun: ũ_j = −x_j/β, so the peaks of ũ and x occur at the same lag and the cumulative
  responses relate by −1/β.
- **I6** Steady states (3.3 R4): permanent demand/fiscal gives π̃_∞ = 1/(aφ_π), r̃_∞ = 1/a;
  permanent monetary gives π̃_∞ = −1/φ_π.
- **I7** Homogeneity: the response to size A is A times the unit IRF (via `economy.nk3` with
  size A), and superposition across presets.

## Tolerances
IRF values reuse 3.3's per-period bounds (E^x, E^π, E^r, built in the test file, used at
twice), plus E^u_t = E^x_t/β + γ_1|ũ_t| for unemployment. Metrics:
- **Cumulative sums:** Σ E_j + γ_H Σ|y_j|.
- **SR:** first-order quotient bound (|ΔN|/|D| + |N||ΔD|/D²), with ΔN and ΔD from those sums.
- **Peak lag, half-life and the SR periods p and q:** compared exactly with the `Fraction`
  reference, only on cases whose margin to a tie or to the ½ threshold exceeds the bounds
  (including the float error of y_∞). The test asserts that margin.
  A case without margin is a finding, never a reason to loosen.
- **Eigen fits (I2):** against `decimal` within 3.3's eigenvalue bound plus γ_{2j+4}|terms|.
- **The u and γ_k definitions** are as in 3.3 (Higham 2002, §3.1).

## Slices (test-first with `tdd`)
### Slice 1: the study engine and metrics (risky: scientific core; `test-writer` with `model: opus`, main session builds, 1 `reviewer`)
Package `backend/src/simforge/economy/nk3_irf/` (`library.py`, `study.py`), using
`economy/nk3/simulation.py` unchanged. Pure functions: `presets()`,
`unit_shock(preset, persistence)`, `impulse_responses(e, preset, persistence, H)`,
`peak`, `half_life`, `cumulative`, `sacrifice_ratio`.

**Acceptance.** `cd backend && uv run pytest tests/economy/test_nk3_irf.py -q`
1. I1, I2, I3, I5 and I7 pass on at least: the defaults; a φ_x = 0 case; a T = 0 case (3.3's
   sgn(0) points); an alternating case; the λ = 0 repeated-root edge case.
2. I4 and D5 pass: SR = 1/κ exactly in `Fraction`, and the float SR is within the bound, for the
   8 presets where SR is defined at the defaults; it is `null`, with the reason, for permanent
   demand and fiscal there, and defined (= 1/κ) for them at κaφ_π = 1.5, φ_x = 0. Persistent cost-push matches I4 with the s-term.
3. The metric definitions are tested on small hand-made sequences (ties, never-crossing,
   zero peak, permanent level), with expected values written by hand.
4. Planted mutants are caught: a peak-lag off-by-one, a half-life that ignores "stays below",
   an SR window starting at p instead of p + 1 or ending at H instead of the trough, and Okun with
   the wrong sign. The SR window mutants are caught on hand-made sequences that do not obey
   the Phillips curve, since I4 holds for any window end (`monetary.one_off` also catches the
   end-at-H mutant).
5. The library has exactly 11 presets, and `cost_push.permanent` is absent.

### Slice 2: schemas, model, API, registry, golden run and contract (risky: inputs and limits; `test-writer` with `model: opus`, main session builds, `/security-review`)
Schemas `ImpulseRequest`/`ImpulseResponse`, `model.py` (`MODEL_INFO`, `UNITS`, `ASSUMPTIONS`,
`run()`), routes `POST /api/v1/economy/nk3/impulse-responses/simulate`, `GET .../info`,
`GET .../library`, the registry entry, outputs, a golden run appended for this model only, and
`make api-types`.

**Acceptance.** `cd backend && uv run pytest tests/economy/test_nk3_irf_schemas.py tests/api/test_nk3_irf_api.py tests/api/test_nk3_irf_limits.py tests/api/test_registry.py -q`, then `make api-types && git diff --exit-code frontend/src/lib/api` (the contract step of `scripts/check.sh`).
1. Every bound in D6 refuses with a 422 that names the field: non-finite values, an unknown
   preset, persistence with a non-persistent preset, cost-push ρ > 0.9, H outside [2, 400], and
   unstable parameters.
2. The response carries the nk3 C1-C4 checks, the equations (3.3's E-list plus the metric
   definitions), the illustrative note, and labels: "measured within the horizon", "asymptotic",
   "proved: SR = 1/κ here".
3. The `economy.nk3` golden digest is unchanged. The new golden run replays as identical.
4. The registry rebuilds the computation from stored inputs.

### Slice 3: the panel on `/economy/nk3` (routine: `test-writer`, main session builds)
An "Impulse responses" section with:
- a preset picker grouped by kind, filled from `/library`;
- a persistence field shown only for persistent presets;
- four IRF charts with the zero line labelled "baseline (no shock)";
- a metrics table with labels;
- the SR line "= 1/κ = … (proved for this preset)" or the reason it is null;
- a CSV export, and the 1.6 wiring (`frontend/CLAUDE.md`).

**Acceptance.** `cd frontend && npx vitest run src/components/Nk3ImpulsePanel.test.tsx` and
`CI=1 npx playwright test e2e/nk3-irf.spec.ts`
1. Picking `monetary.one_off` at the defaults shows SR = 2 (1/κ with κ = 0.5, a closed form
   written in the spec).
2. The x one-off demand IRF at lag 0 reads 1. At lag 1 it reads −aφ_πκ under φ_x = 0 (3.3 R3,
   written in the spec).
3. `cost_push.permanent` does not appear, and persistence appears only for persistent presets.
4. The CSV holds j and the four IRFs, and the stored-fields case passes.

### Slice 4: docs, guide, brief and close-out (routine: main session)
This slice updates:
- `SCIENTIFIC_VALIDATION.md` (new section, proved / tested / observed);
- `ARCHITECTURE.md` decision 27;
- `ROADMAP.md` 3.4 ✅;
- `README.md`;
- `docs/ECONOMY_LEARNING_GUIDE.md` Part 14, about 200 lines: what an IRF is, unit normalisation
  and linearity, peak and half-life, why SR = 1/κ (a telescoping argument at IB level), and the
  checkpoint and exercises;
- `docs/briefs/3.4.md`, and this plan's status set to "built".

**Acceptance.** `python3 scripts/doc_index.py --check`, `python3 scripts/check_excerpts.py`,
`cd backend && uv run pytest tests/scripts -q`.
1. Part 14 exists in the guide with a checkpoint and exercises without solutions.
2. `docs/briefs/3.4.md` exists, every claim labelled proved, tested or observed.
3. `ROADMAP.md` shows 3.4 ✅ and no other row changed.
4. The SV section lists the actual test files, and Ball (1994) is labelled "not verified".

## Risks
- Half-life and peak are discontinuous at ties. Mitigated by the margin-asserted cases and the
  documented replay rule (D7).
- SR = 1/κ may read as "policy does not matter". The guide and panel say that policy sets the
  speed of the disinflation, not its total cost, in this model only.

## Out of scope / Not done
Schools of thought (3.5), Monte Carlo (3.6), sensitivity (3.7), rational expectations, and
user-defined shock libraries.

## Forks for the author (recommended option taken)
D1 (a new model id), D2 (11 presets with the persistent ρ user-set), D4 (the SR window from the
inflation peak to its trough), D3 (unit size and start at s = 1).

## Review record
Three reviewers (maths, numerics and tests, scope and framing). Must-fix applied: SR is `null`
for permanent demand and fiscal at the defaults (8 presets defined, not 10); SR requires the
numerator and denominator above twice their bounds; the end-at-H mutant is caught on hand-made
sequences; SR's source and units are stated; Slice 2's contract command and Slice 4's yes/no
checks. Should-fix applied: margins for p and q, E^u, the 0.95 cap's reason, the half-life
counted from the peak and its asymptotic rate with ρ_shock, the λ = 0 repeated root.
