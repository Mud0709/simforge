# Track A plan, module A1: market equilibrium and elasticity (E1 + E2)

Written 2026-12-05 for the IB Foundations (Track A) Economics module. Inputs: `docs/IB_FOUNDATIONS.md`
E1 and E2, "Model identities vs claims about the real world"; `ARCHITECTURE.md` "Adding a new
model"; `docs/plans/TRACK_A_A2_PLAN.md` (the precedent for ids and placement). Track B is not
touched: the Economy Lab's micro supply-and-demand item stays planned in full; this module is
its precursor and neither depends on the other.

## Scope
**In:** one model, `economy.foundations.market` v1.0.0: linear demand and supply, shifts of
either curve, the equilibrium before and after, a chosen price with its shortage or surplus,
consumer and producer surplus (HL 2.3), and at that price PED (IB percentage form, its
reverse, the midpoint form and the point form), total revenue before and after a price change,
the unit-elastic price and largest revenue, YED (with a linear income effect) and PES. One
endpoint, one page `/foundations/economy/market`, the subject page `/foundations/economy`, the
1.6 wiring, an Economics "Foundations" part in `docs/ECONOMY_LEARNING_GUIDE.md`.
**Out:** taxes, subsidies, price controls (E3), externalities (E4), the AD-AS explorer (E5),
named shift buttons (the UI is kept minimal on purpose; the author has a later UI design), the
`/foundations` index page and the nav link (the Physics module's PR owns them).

## Decisions (recommended options taken)
- **D1. Who writes the code.** The A2 plan had the author hand-write the core in sittings. The
  author asked on 2026-12-05 for the IB modules to be built now, alongside Physics and Quant, so
  Claude builds everything; the pure core (`core.py`, stdlib only, + − × ÷ only) is short and
  commented so it can be read as a study text.
- **D2. Placement and id.** Package `simforge/foundations/economy/market/` (the layout the three
  Track A threads agreed); id `economy.foundations.market` (the experiment log's lab filter keeps
  ids that start with `economy.`); routes `/api/v1/foundations/economy/market/...`.
- **D3. The examined price** is the new equilibrium plus a gap (`price_gap`, default 0): every
  form field stays numeric, the default run shows the equilibrium, and a positive gap shows a
  surplus, a negative one a shortage.
- **D4. Curves end at the axes.** A quantity is never negative: above the choke price nothing is
  demanded, below the supply curve's start nothing is supplied. Elasticities need positive
  quantities at both prices, otherwise the run is refused and the message says what to change.
- **D5. Quantity traded off equilibrium** is the smaller of Qd and Qs (the short side), as in
  IB diagrams.
- **D6. Shifts** move the quantity intercepts (a horizontal shift by Δa or Δc), which is what
  "demand shifts right by 300 units" means on an IB diagram.
- **D7. Replay tolerance: exact.** The core uses only + − × ÷, min and max on Python floats,
  each correctly rounded by IEEE 754, so any CPU gives the same bits. No NumPy, no `fsum`, no
  transcendental function.
- **D8. Per-run checks.** C1 the market clears at P* (|Qd − Qs| within an engineering rounding
  bound, 8ε times the sum of the magnitudes involved); C2 the IB percentage PED from the start
  price equals the point PED there (a model identity of linear demand, same bound idea); C3 the
  sign of ΔTR matches the midpoint PED rule (ΔTR > 0 for a price rise exactly when
  |midpoint PED| < 1, an identity proved below), informational when ΔTR is within rounding of 0.

## Proofs the tests rely on (model identities, linear curves)
- `P* = (a − c)/(b + d)`, `Q* = (ad + bc)/(b + d)`; `Qd(P*) = Qs(P*)` exactly in rationals.
- IB PED from P₀ to P₁ = P₀(1 + r): `((Q₁ − Q₀)/Q₀)/r = (−bP₀r/Q₀)/r = −bP₀/Q₀`, the point PED
  at the start. From P₁ back to P₀ it is `−bP₁/Q₁`: the IB form depends on direction.
- `TR₁ − TR₀ = (P₁ − P₀)(a − b(P₀ + P₁))`; midpoint |PED| = `b(P₀ + P₁)/(Q₀ + Q₁)` < 1 ⇔
  `P₀ + P₁ < a/b` ⇔ ΔTR has the sign of ΔP.
- `TR = aP − bP²` is largest at `P = a/(2b)` (|PED| = 1), value `a²/(4b)`.
- YED with `Qd = a + h·ΔY − bP`: `((hYs)/Q)/s = hY/Q`. PES from P₀: `dP₀/Qs(P₀)`.
- CS `= (a/b − P*)Q*/2`; PS `= (P* − Pmin)(Qs(Pmin) + Q*)/2`, `Pmin = max(0, −c/d)` (a
  trapezium, exact for a straight line).

## Tests (independent references)
`backend/tests/foundations/economy/`: the core run on `fractions.Fraction` for exact identities
(market clearing, the PED, TR and surplus identities, 2000 random cases); hand-worked textbook
examples (Qd = 1000 − 50P, Qs = −200 + 100P: P* = 8, Q* = 600); comparative-statics signs on a
grid; SciPy's bounded Brent maximiser for the TR peak (tolerance √ε relative, as E2 explains);
surplus by SciPy `quad` against the trapezium; the API (refusals, the golden run, replay).

## Acceptance
- `cd backend && uv run pytest tests/foundations -q` and the API tests pass; ruff, mypy clean.
- `make api-types` committed; `npx vitest run` for the new components; `scripts/check.sh --e2e`
  once before the PR is ready.
