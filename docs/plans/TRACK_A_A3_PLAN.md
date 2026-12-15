# Track A plan, step A3: taxes, subsidies and price controls (catalogue E3)

Written 2026-12-14 for the IB Foundations (Track A) Economics step A3 (`docs/IB_FOUNDATIONS.md`
E3). Inputs: that entry and "Model identities vs claims about the real world";
`docs/plans/TRACK_A_A1_PLAN.md` (the E1 engine and its conventions); `ARCHITECTURE.md` "Adding
a new model". Reviewed by three reviewers (economics, validation, scope); their must-fix
points are applied below. Track B is not touched: no Track B step depends on this module, and
the Economy Lab's later micro market stays planned in full.

## Scope
**In:** one model, `economy.foundations.intervention` v1.0.0, on the E1 core
(`foundations/economy/market/core.py`, reused unchanged): one straight-line market and one
government intervention: a specific (per-unit) tax, a specific subsidy, a maximum price
(ceiling) or a minimum price (floor, with the government buying the surplus). Before and
after: the price consumers pay and producers receive, quantities demanded, supplied and
traded, shortage or surplus, consumer expenditure and producer revenue (for a floor, the part
paid by the government), consumer and producer surplus, government revenue or spending,
deadweight loss (for a floor in two parts), the incidence of a tax or subsidy, and the IB
words underallocation or overallocation. Endpoints `GET /api/v1/foundations/economy/intervention/info`
and `POST .../intervention/simulate`; a page `/foundations/economy/intervention` (minimal UI:
the diagram with shaded areas and a before/after table; the catalogue's bar chart is replaced
by the table, a scope choice); a card on `/foundations/economy`.
**Out (stated in the app and in `IB_FOUNDATIONS.md`, so 2.7 is not claimed complete):** ad
valorem taxes (SL 2.7 content; a later version), a floor with unsold surplus (for example a
minimum wage and unemployment), parallel markets and non-price rationing under a ceiling,
storage costs and effects on foreign producers, shifts of the curves (A1 has them),
externalities (E4), any visual redesign (Phase 7 is undecided).

## Decisions (recommended options taken; the author may change any)
- **D1. Separate model, shared core.** A1's runs and golden digest stay unchanged and the page
  stays one idea. Package `simforge/foundations/economy/intervention/`; routes in
  `api/routes/foundations_economy.py`.
- **D2. Inputs:** the market `a, b, c, d` (A1's constants, bounds, defaults and
  interior-equilibrium check imported, not copied; A1's shifts, gap and income are deliberately
  absent) and `intervention`, a discriminated union on `kind`, as the other Track A models:
  `Tax{per_unit, levied_on}`, `Subsidy{per_unit, levied_on}`, `PriceCeiling{price}`,
  `PriceFloor{price}`; defaults tax 3 on sellers, subsidy 3, ceiling 6, floor 10. `per_unit`
  in (0, 1e6], `price` in (0, 1e6]; non-finite values are refused by `StrictModel`.
- **D3. Domain rules in a schema `model_validator`** (422 with what to change; replay validates
  the same): tax: Pp above the supply start price (t < (P* − Pstart)(b + d)/b); subsidy:
  Pc > 0 (s < P*(b + d)/d); ceiling: above the supply start price; floor: below the choke price.
  A per-unit amount below 1e-6·P* is refused (the change would be mostly rounding; as A1's
  MIN_PCT).
- **D4. Binding** is decided by the sign of Qd − Qs at the controlled price (never by comparing
  the price with a rounded P*); a ceiling or floor that does not bind gives the free market
  and says so.
- **D5. Ceiling rationing is efficient** (the units go to the buyers who value them most; an
  assumption shown in the app: any other allocation loses more, so the loss shown is the
  smallest a ceiling can cause, and the consumers' gain depends on it).
- **D6. Floor:** producers sell Qs at the floor, consumers buy Qd, the government buys Qs − Qd
  at the floor and the bought units give no value (stored or destroyed; giving them away or
  exporting would change the welfare). The deadweight loss is shown in two parts: the surplus
  lost on units no longer consumed, and the cost of producing units nobody consumes.
- **D7. How each number is computed** (so the checks are not circular): prices by solving the
  shifted curves with `core.equilibrium` (tax on sellers: supply intercept c − dt; on buyers:
  demand intercept a − bt, giving Pp; subsidy: ±s the other way); CS and PS by the price-axis
  geometry (`core.consumer_surplus`, `core.producer_surplus`; under a ceiling the trapezium
  between demand and Pmax over [0, Qs]); DWL = W* − (CS + PS + R − G), with R tax revenue and G
  subsidy spending or the floor purchase.
- **D8. Replay tolerance: exact**, as A1 D7: plain Python floats, + − × ÷, min and max in a
  fixed order; no NumPy, no `fsum`.
- **D9. Per-run checks** (bounds first-order and doubled, as A1's `clearing_bound`; a check
  whose true value is within its bound of 0 is `informational`, not a pass):
  C1 DWL two ways: D7's accounting against the value-minus-cost form
  `[V(Q*) − V(Qc)] − [C(Q*) − C(Qp)]`, and for a tax or subsidy also against `t(Q* − Qt)/2` with
  `Q* − Qt = t·bd/(b + d)` (no cancellation). C2 (tax, subsidy) levy-side equivalence: the
  shown outcome uses the chosen side; the check recomputes with the other side and compares
  Pc, Pp and Q (bound from the two equilibrium solves). C3 (tax, subsidy) incidence: the
  consumers' share, (Pc − P*)/t for a tax and (P* − Pc)/s for a subsidy, against d/(b + d),
  with a bound that carries the 1/t term (as A1's `ib_vs_point_bound`); the point-elasticity
  form PES/(PES + |PED|) at the free equilibrium is shown as a labelled model identity, not as
  a check. C4 (controls) shortage or surplus = |Qd − Qs| and traded = the short side.

## Proofs the tests rely on (model identities, linear curves, interior cases)
- Tax t on sellers: `c + d(P − t)`: `Pc = P* + td/(b + d)`, `Pp = P* − tb/(b + d)`,
  `Qt = Q* − tbd/(b + d)`; on buyers the same two equations give the same values.
  Loss: CS `(Pc − P*)(Q* + Qt)/2`, PS `(P* − Pp)(Q* + Qt)/2` (valid while Pp ≥ the supply start;
  with c > 0 the start is 0 and PS includes A1's rectangle), revenue `tQt`, so
  `DWL = t(Q* − Qt)/2 = t²bd/(2(b + d))`. Underallocation.
- Subsidy s on sellers: `c + d(P + s)`: `Pc = P* − sd/(b + d)`, `Pp = P* + sb/(b + d)`,
  `Qs = Q* + sbd/(b + d)`; spending `sQs`; `DWL = s(Qs − Q*)/2`. Overallocation.
- Ceiling Pmax binding: traded `Qs = c + dPmax`; CS `= Qs·((a/b − Pmax) + (D⁻¹(Qs) − Pmax))/2`,
  `D⁻¹(q) = (a − q)/b`; `DWL = (Q* − Qs)(D⁻¹(Qs) − Pmax)/2`. Underallocation.
- Floor Pf binding: `Qd = a − bPf`, `Qs = c + dPf`, `G = Pf(Qs − Qd)`;
  `DWL = ∫_{Qd}^{Q*}(D⁻¹ − S⁻¹) + ∫_{Qd}^{Qs} S⁻¹`, `S⁻¹(q) = max(0, (q − c)/d)`, a kink at q = c
  when c > 0. Overallocation (more is produced than consumed).
- Value-minus-cost: `V(q) = (aq − q²/2)/b`; `C(q) = (q²/2 − cq)/d` when c ≤ 0; when c > 0,
  `0` for q ≤ c and `(q − c)²/(2d)` above (the first c units cost nothing, as A1's PS).
  Qc = Qp except under a floor (Qc = Qd, Qp = Qs).
- Incidence: `(Pc − P*)/t = d/(b + d) = PES/(PES + |PED|)` with point PED = −bP*/Q*,
  PES = dP*/Q* (an identity of linear curves).

## Hand-worked defaults (Qd = 1000 − 50P, Qs = −200 + 100P; P* 8, Q* 600, CS 3600, PS 1800)
| Case | Pc | Pp | Q | CS | PS | Gov | DWL |
|---|---|---|---|---|---|---|---|
| Tax 3 | 10 | 7 | 500 | 2500 | 1250 | +1500 | 150 |
| Subsidy 3 | 6 | 9 | 700 | 4900 | 2450 | −2100 | 150 |
| Ceiling 6 | 6 | 6 | 400 (Qd 700, shortage 300) | 4000 | 800 | 0 | 600 |
| Floor 10 | 10 | 10 | Qd 500, Qs 800 (purchase 300) | 2500 | 3200 | −3000 | 2700 = 150 + 2550 |
Each row sums back to W* = 5400 with the government column and the DWL. Consumers bear 2/3 of
the tax and get 2/3 of the subsidy.

## Tests (independent references, written apart from the build)
`backend/tests/foundations/economy/test_intervention*.py`: the plan's closed forms evaluated on
`fractions.Fraction` in the tests themselves (not the core run on Fractions) for random cases
and both levy sides; the table above; welfare by SciPy `quad` with the tests' own D⁻¹ and S⁻¹
(split at q = c; linear pieces, so a relative tolerance of 1e-12 is justified); limits (t → 0
gives the free market); non-binding controls at exactly the float P* (also a P* that is not
representable, such as 1000/3); domain edges (Pp just above the start, also with c > 0; Pc just
above 0; ceiling just above the start; floor with Qd below, at and above c); inputs at the
schema maxima; a corrupted result to show each check can fail; the API (422 refusals, golden
run, replay exact, `test_registry`).

## Wiring and documents
Backend: `api/registry.py`, `api/outputs.py` union, golden run (A1's digest unchanged).
Frontend: `lib/api/models.ts`, `lib/export/tables.ts`, `lib/reference/overlay.ts` (no overlay,
with the reason, as A1), `lib/reference/compare.ts` (nested `intervention` fields),
`lib/runs/pages.ts`, `lib/foundations/interventionFields.ts`, `e2e/stored-fields.spec.ts`, the
card on `/foundations/economy`. Docs: ROADMAP row A3 ✅ (its interleaving cell rewritten as a
fact), `IB_FOUNDATIONS.md` E3 status (what is deferred), `SCIENTIFIC_VALIDATION.md` section,
README, `ECONOMY_LEARNING_GUIDE.md` Part 19, `docs/briefs/A3.md`, `docs/INDEX.md`, HANDOFF; no
new ARCHITECTURE decision (the layout is decision 34).

## Acceptance
- `cd backend && uv run pytest tests/foundations/economy tests/api -q`; ruff, ruff format,
  mypy; `make api-types` committed; `npx vitest run` for the new files; lint, prettier, tsc;
  Playwright `foundations-intervention.spec.ts` and the stored-fields case;
  `scripts/run_logged.sh check 'scripts/check.sh --e2e'` or CI before the PR is ready.
- Yes/no: the page shows the table's four rows on their defaults; levying the tax on buyers
  gives the same numbers; a ceiling of 9 says "not binding"; a tax of 20 shows the 422 reason
  on the page; every check passes (not informational) on the defaults; a run reopens from the
  experiment log, compares and exports CSV.
