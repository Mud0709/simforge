# Track A plan, module E3: taxes, subsidies and price controls

Written 2026-12-14 for the IB Foundations (Track A) Economics module E3. Inputs:
`docs/IB_FOUNDATIONS.md` E3 and "Model identities vs claims about the real world";
`docs/plans/TRACK_A_A1_PLAN.md` (the E1 engine and its conventions); `ARCHITECTURE.md` "Adding
a new model". Track B is not touched: no Track B step depends on this module, and the Economy
Lab's later micro market stays planned in full.

## Scope
**In:** one model, `economy.foundations.intervention` v1.0.0, on the E1 core
(`foundations/economy/market/core.py`, reused unchanged): one straight-line market and one
government intervention: a specific (per-unit) tax, a specific subsidy, a maximum price
(ceiling) or a minimum price (floor, with the government buying the surplus). Outputs: the
prices consumers pay and producers receive, the quantity traded, shortage or surplus,
consumer and producer surplus, government revenue or spending, deadweight loss, the tax or
subsidy incidence (shares of the per-unit amount, and the elasticity form), before and after.
One endpoint, one page `/foundations/economy/intervention` (minimal UI: a diagram with the
shaded areas and a before/after table), a card on `/foundations/economy`, the 1.6 wiring, a
section in the Economics guide's Foundations part, a validation section and a step brief.
**Out:** ad valorem taxes (the catalogue's extension; a later version), a floor with unsold
surplus instead of government purchase, externalities (E4), shifts of the curves (A1 covers
them), any visual redesign (Phase 7 is undecided).

## Decisions (recommended options taken; the author may change any)
- **D1. Separate model, shared core.** A new model rather than new fields on A1: A1's runs and
  golden digest stay unchanged, and the page stays one idea. Id `economy.foundations.intervention`,
  package `simforge/foundations/economy/intervention/`, route
  `POST /api/v1/foundations/economy/intervention` in `api/routes/foundations_economy.py`.
- **D2. One intervention per run**, `kind ∈ {tax, subsidy, price_ceiling, price_floor}` with
  one `amount` (per-unit t or s, or the controlled price). `levied_on ∈ {sellers, buyers}` for
  a tax or subsidy (the IB point that it does not matter who pays).
- **D3. Market inputs as A1** (a, b, c, d, same bounds and defaults: Qd = 1000 − 50P,
  Qs = −200 + 100P, P* = 8, Q* = 600). The free-market equilibrium must be interior
  (Q* > 0 and P* above the supply start price), else the run is refused.
- **D4. Domain (refuse, saying what to change):** tax: producers' price Pp must stay above the
  supply start price (so Qt > 0 and Pp > 0); subsidy: consumers' price Pc > 0; ceiling: above
  the supply start price and > 0; floor: below the choke price. A ceiling at or above P*, or a
  floor at or below P*, is **not binding**: the outcome equals the free market and says so.
- **D5. Ceiling rationing:** the scarce units go to the buyers who value them most (efficient
  rationing, stated as an assumption: any other allocation loses more surplus, so the shown
  loss is the smallest a ceiling can cause).
- **D6. Floor:** producers sell Qs at the floor, consumers buy Qd, the government buys the
  surplus Qs − Qd at the floor price and the bought units give no value (stored or destroyed;
  stated). Welfare counts the purchase as a cost: W = CS + PS − G.
- **D7. Replay tolerance: exact**, as A1 D7 (+ − × ÷, min, max on floats in a fixed order).
- **D8. Per-run checks.** C1 deadweight loss two ways: from the surplus accounting
  (W* − CS − PS − net government flow) against the value-minus-cost form
  `[V(Q*) − V(Qc)] − [C(Q*) − C(Qp)]` (Qc consumed, Qp produced; V and C below), within an
  engineering rounding bound
  64u·(W* + CS + PS + |G|) (u = 2^-53; labelled engineering, not proved). C2 (tax, subsidy)
  levy-side equivalence: the outcome computed with the amount levied on buyers (demand shifted)
  equals the sellers' path (supply shifted), same bound idea on prices and quantity. C3 (tax,
  subsidy) incidence: the consumers' share (Pc − P*)/t equals d/(b + d) and the elasticity
  form PES/(PES − PED) at the free equilibrium. C4 (controls) the shortage or surplus equals
  |Qd − Qs| at the controlled price and the quantity traded is the short side.

## Proofs the tests rely on (model identities, linear curves, interior cases)
- Tax t on sellers: supply `c + d(P − t)`; `Pc = P* + td/(b + d)`, `Pp = Pc − t = P* − tb/(b + d)`,
  `Qt = Q* − tbd/(b + d)`. On buyers: demand `a − b(P + t)` at the sellers' price gives the same
  Pp, Pc, Qt (same two equations).
- Tax welfare: CS loss `(Pc − P*)(Q* + Qt)/2`, PS loss `(P* − Pp)(Q* + Qt)/2` (trapezia, valid
  while Pp ≥ supply start), revenue `tQt`, so `DWL = t(Q* − Qt)/2 = t²bd/(2(b + d))`.
- Subsidy s: `Pc = P* − sb/(b + d)`, `Pp = Pc + s`, `Qs = Q* + sbd/(b + d)`; spending `sQs`;
  `DWL = s(Qs − Q*)/2 = s²bd/(2(b + d))`.
- Ceiling Pmax < P*: traded `Qs = c + dPmax`; CS (efficient rationing)
  `= Qs(a/b − Pmax) − Qs²/(2b)`; `DWL = (Q* − Qs)(D⁻¹(Qs) − Pmax)/2`, `D⁻¹(q) = (a − q)/b`.
- Floor Pf > P*: `Qd = a − bPf`, `Qs = c + dPf`, `G = Pf(Qs − Qd)`;
  `DWL = ∫_{Qd}^{Q*}(D⁻¹ − S⁻¹) + ∫_{Qd}^{Qs} S⁻¹` (the surplus lost on the units no longer
  consumed plus the cost of producing the units nobody consumes), `S⁻¹(q) = max(0, (q − c)/d)`;
  a triangle plus a trapezium when Qd ≥ max(c, 0), with a kink at q = c otherwise.
- General form used by C1: welfare is the value of what is consumed minus the cost of what is
  produced (taxes, subsidies and purchases are transfers or costs counted on both sides):
  `V(q) = (aq − q²/2)/b` (area under demand), `C(q) = ∫₀^q S⁻¹` = `(q²/2 − cq)/d` when c ≤ 0, and
  `0` for q ≤ c, `(q − c)²/(2d)` above, when c > 0 (the first c units cost nothing, as in A1's
  producer surplus). Qc = Qp except under a floor (Qc = Qd, Qp = Qs).
- Incidence: `(Pc − P*)/t = d/(b + d) = PES/(PES − PED)` with PED = −bP*/Q*, PES = dP*/Q*.

## Tests (independent references)
`backend/tests/foundations/economy/test_intervention*.py`, written apart from the build:
the core on `fractions.Fraction` for the identities above (random cases, both levy sides);
hand-worked defaults (t = 3: Pc = 10, Pp = 7, Qt = 500, revenue 1500, DWL 150, CS 3600 → 2500,
PS 1800 → 1250; consumers bear 2/3); surpluses and DWL by SciPy `quad` of the demand and
supply integrals (value of consumption minus cost of production) for every kind; limits
(t → 0 gives the free market; a non-binding control changes nothing); refusals at each
domain edge; the API (refusals as 422, golden run, replay exact).

## Acceptance
- `cd backend && uv run pytest tests/foundations/economy tests/api -q`; ruff, ruff format,
  mypy clean; `make api-types` committed.
- `npx vitest run` for the new components; Playwright `foundations-intervention.spec.ts` and
  the stored-fields case; lint, prettier, tsc.
- Yes/no: the default run shows Pc 10, Pp 7, Qt 500, DWL 150; levying the tax on buyers gives
  the same numbers; a ceiling of 6 shows a shortage of 300 (Qd 700, Qs 400); a floor of 10
  shows a government purchase of 300 units (Qd 500, Qs 800); every check passes on the
  defaults.
