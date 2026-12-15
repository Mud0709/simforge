# Track A plan, step E8: inequality, the Lorenz curve and the Gini coefficient

Written 2026-12-15 for the IB Foundations (Track A) Economics module E8 (`docs/IB_FOUNDATIONS.md`
E8). Inputs: that entry, "Model identities vs claims about the real world", and the A1/A3
conventions (`economy.foundations.<module>`, `/foundations/economy/...`, equations list,
illustrative note, exact replay for + − × ÷ only). Track B is not touched.

## Scope
**In:** one model, `economy.foundations.inequality` v1.0.0: the income shares of n equal-sized
groups (quintiles by default), the Lorenz curve through them, the grouped Gini coefficient, and a
flat-rate income tax whose revenue is partly returned as an equal lump-sum transfer, with the
Lorenz curve and Gini after it and each group's average and marginal tax rates (HL). Endpoints
`GET /api/v1/foundations/economy/inequality/info`, `.../presets`, `POST .../simulate`; page
`/foundations/economy/inequality` (minimal UI: Phase 7 undecided); a card on the economy page.
**Out:** groups of unequal size, progressive tax bands, poverty lines and measures, any real
country's data (presets are made-up and say so), the Gini of an underlying population (the
grouped Gini is a lower bound, stated).

## Decisions (recommended options taken; the author may change any)
- **D1. Inputs** (`InequalityRequest(StrictModel)`; booleans refused by
  `Annotated[float, Field(strict=True)]` on every float, list items included; integer JSON such
  as `6` still accepted): `income_shares`: 2..20 numbers (`min_length`/`max_length` constants),
  each finite, ≥ 0 and ≤ 1e12, sum > 0, and each nonzero share at least 1e-9 of the total (so
  the net rate below stays finite; a `model_validator` like quant `descriptive`), any scale
  (normalised to shares of the total); listed poorest group first, and sorted if not, with a note (a Lorenz curve needs
  ascending order). `tax_rate` t in [0, 0.95] (default 0.2); `transfer_share` s in [0, 1]
  (default 1: all revenue returned). Default shares 6, 11, 16, 22, 45 (made-up, labelled).
- **D2. Lorenz points** X_k = k/n, Y_k = (y_1 + … + y_k)/Σy, with (0, 0) first; Y_n set to 1
  exactly.
- **D3. Grouped Gini** by the trapezium rule `G = 1 − Σ (X_k − X_{k−1})(Y_k + Y_{k−1})`. Exact
  for the piecewise-linear curve through the points; a lower bound on the population Gini
  (convexity), stated. Largest value with n equal groups: 1 − 1/n (all income in the top
  group). Also the Lorenz areas A = ½ − B and B = Σ…/2, so G = A/(A + B) = 2A.
- **D4. Tax and transfer.** Each group pays t·y_k; a share s of the revenue R = tΣy is shared
  equally, T = sR/n per group; disposable income y'_k = (1 − t)y_k + T. Per group: average tax
  rate = tax ÷ income = t for every group (so the tax is **proportional**: average = marginal);
  marginal rate t; and, in a separate column, the **net rate** (t·y_k − T)/y_k = (tax paid −
  transfer received) ÷ pre-tax income (negative when the group receives more than it pays;
  `None` with a note when y_k = 0, never NaN or inf; the UI and CSV show "undefined"). Wording:
  "the tax is proportional; the transfer is a transfer payment; the two together are progressive
  in net terms." With s = 0 the Gini is unchanged (a proportional tax alone does not redistribute):
  the page says so. Revenue not returned (1 − s) is spent outside the model. Notes: pre-tax
  incomes do not respond to t (no effects on incentives to work: this is only the mechanical
  effect, and equity-versus-efficiency, incentives and cost to government are outside the model);
  regressive (often indirect) taxes and in-kind provision of merit goods are not modelled.
- **D5. Checks** (all exact identities up to rounding; absolute allowance 64 ulp of 1 ≈ 1.4e-14, since G ≤ 1;
  measured worst 1.75 ulp over 20,000 random cases):
  C1 the trapezium Gini equals the mean-absolute-difference form `Σ_i Σ_j |y_i − y_j| /
  (2n²ȳ)` (equal for equal-sized groups; a second code path); C2 the after-policy Gini equals
  the closed form `G·(1 − t)/(1 − t + s·t)` (scaling incomes leaves G unchanged; adding a
  constant c multiplies it by μ/(μ + c)); C3 income is conserved: Σy' = Σy·(1 − t + s·t).
- **D6. Replay exact:** only + − × ÷, abs and sorting of floats in a fixed order.
- **D7. Presets** (made-up, labelled): "equal shares" (20 each: G = 0), "all to the top group"
  (0, 0, 0, 0, 100: G = 0.8 = 1 − 1/5), "deciles" (10 made-up decile shares).
- **D8. Display:** income (not wealth) Lorenz chart (line of perfect equality, "before taxes and
  transfers", "after taxes and transfers (disposable income)"; area A shaded for before; the
  curve "bows below the line of perfect equality"), a per-group table in sorted order (share
  before/after, average tax rate, net rate, marginal rate), Gini before/after (also as the Gini
  index, G × 100)
  with a one-sentence reading, and the lower-bound note. IB labels: Lorenz and Gini SL;
  average and marginal tax rates HL; calculating G is an extension (labels checked against the
  guide wording in IB_FOUNDATIONS before publishing; no unverified claims).

## Proofs the tests rely on (model identities)
- With equal widths 1/n, the trapezium Gini equals `(1/(n²ȳ))·Σ_{i<j}|y_i − y_j|`, i.e. the
  equal-weight mean-absolute-difference Gini (standard identity; the test checks it with
  `fractions.Fraction` on random integer shares).
- G is scale-invariant; adding c to every income gives G' = G·μ/(μ + c). With y' = (1 − t)y + T,
  μ' = (1 − t)μ + T and T = s·t·μ, so G' = G(1 − t)/(1 − t + s·t).
- All income in the top group: Y = (0, …, 0, 1), G = 1 − (1/n)·1 = 1 − 1/n.

## Hand-worked example (defaults)
Shares 6, 11, 16, 22, 45 (sum 100): Y = 0, .06, .17, .33, .55, 1. Σ(Y_k + Y_{k−1}) = .06 + .23 +
.50 + .88 + 1.55 = 3.22; G = 1 − 3.22/5 = 0.356. With t = 0.2, s = 1: G' = 0.356·0.8/1.0 =
0.2848. Bottom group: pays 1.2, receives 4, net average rate (1.2 − 4)/6 = −46.7 %.

## Tests (independent references, written apart from the build)
`tests/foundations/economy/test_inequality_model.py`, `tests/api/test_foundations_inequality_api.py`:
hand values; `Fraction` references for G on random shares; the closed form for G'; equal shares
G = 0; top group 1 − 1/n for n = 2..20; s = 0 leaves G unchanged; the lower-bound property on
nested groupings (100 equal-sized synthetic people grouped into 5, then 10, then 20: G never
falls); net rate `None` for a zero group and refusal of a tiny nonzero share (< 1e-9 of the
total); every preset validates and passes C1-C3; −46.7 % within rounding (floats compared with
tolerances, e.g. G' = 0.28479999999999994); unsorted input sorted with a note; zeros allowed; refusals (sum 0,
negative, n < 2 or > 20, t > 0.95, s outside [0, 1], booleans, non-finite); checks fail on
corrupted inputs; API 422s, presets, golden run, replay exact, `test_registry`.

## Wiring and documents
Backend `foundations/economy/inequality/{__init__,schemas,core,model}.py`; routes in
`api/routes/foundations_economy.py` (info, presets as in `foundations_physics.py`, simulate;
`_inequality_tolerances` declaring exactly one tolerance with a reason per stored field, and
`_inequality_headline`, as `_market_*` do); registry; registry CASES and stored-fields values
used by no other test; outputs union; golden run. Frontend: client,
models, pages, export tables, compare fields, stored-fields case, fields, Lab and Results
components, page, economy-page card, Vitest, e2e. Docs: ROADMAP Track A row; IB_FOUNDATIONS E8
status; SCIENTIFIC_VALIDATION section; README; ARCHITECTURE API rows; ECONOMY_LEARNING_GUIDE
chapter; brief `docs/briefs/A-E8.md`; INDEX; HANDOFF. Open PRs 66-69 touch the same union files (outputs, registry, tables.ts,
compare.ts, stored-fields, golden runs): merge main in after each merge (merge-clean rule).

## Acceptance
- `cd backend && uv run pytest tests/foundations/economy/test_inequality_model.py
  tests/api/test_foundations_inequality_api.py tests/api/test_registry.py
  tests/api/test_golden_digests.py tests/api/test_replay.py -q`; ruff, mypy; `make api-types`;
  Vitest, lint, prettier, tsc; Playwright `e2e/foundations-inequality.spec.ts` and the
  stored-fields case; doc index and excerpts; GitHub CI green.
- Yes/no: defaults show G = 0.356 before and 0.2848 after; "all to the top group" shows 0.8;
  the bottom group's net average rate is −46.7 %; every check passes on every preset; a run
  reopens from the experiment log, compares and exports CSV.

## Changes during the build
- Presets: a fifth, "tax without transfer" (t = 0.3, s = 0), shows that a proportional tax alone
  leaves the Gini unchanged. The default shares are also a preset, "made-up quintiles".
- Response: `max_gini` (1 − 1/n), `policy_note` and `rate_note` are separate fields, and the
  chart draws only one curve when the policy changes nothing.
- Guide chapter: ECONOMY_LEARNING_GUIDE Part 20.
