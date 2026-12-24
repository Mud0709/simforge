# Track A plan: the twelve remaining IB Foundations modules

Written 2026-12-23. Inputs: `docs/IB_FOUNDATIONS.md` (E4-E7, E9, P2, P4, P6-P8, Q2, Q3), its
"Model identities vs claims about the real world", and the E8 conventions
(`TRACK_A_E8_PLAN.md`). Track B is not touched. Decision 2026-12-23: the syllabus core of every
module, HL parts included; the catalogue's "Extension" lines stay listed for later.

## Grouping
Three pull requests on stacked branches, each holding the one before: Economics
(`feature/ib-foundations-remaining`), Physics, Maths. One commit per module.

## Shared shape (G)
- **G1.** Models `<lab>.foundations.<module>` v1.0.0; `POST /api/v1/foundations/<lab>/<module>/simulate`
  and `GET .../info`; flat request fields; no presets endpoint ("Try this" questions cover it).
- **G2.** One response shape (`foundations/kit.py`): model, parameters, units, assumptions,
  equations, `result` (typed per module), `summary` (the stored headline numbers), checks, notes,
  method_note, metadata. Three labs use it, so it is shared. The page side has one matching
  form component driven by a per-module definition (fields, reading, answer, tables, marks).
- **G3.** Floats strict (no booleans), finite, no subnormals; bounds keep every product finite.
- **G4.** Replay: exact for + − × ÷ models; relative 1e-12 where sqrt/trig/exp enter.
- **G5.** Page rules: one question; an answer in the question's words; letters where the answer
  names a place on the graph; axis names in words; checks and assumptions in the fold.

## Economics (all straight-line; model identities; made-up numbers)
Qd = a − bP, Qs = c + dP with c ≤ 0 (supply starts at a price ≥ 0, so every area is a triangle or
trapezium). k = bd/(b + d): change in quantity per unit of price wedge.
- **E4 externalities.** Four types; e > 0 money per unit, s = −1 (negative) or +1 (positive).
  Q_opt = Q_m + s·e·k. Production types shift MSC (MPC + e or − e); consumption types shift MSB
  (MPB − e or + e). Policies: none, tax t (Q = Q_m − tk), subsidy g (Q = Q_m + gk), permits/limit
  (Q = min(cap, Q_m); permit price (Q_m − cap)/k). Welfare loss ½(Q − Q_opt)²/k. Domain: 0 < Q_opt ≤ a,
  0 < Q ≤ a. Checks: loss = W(Q_opt) − W(Q), W(Q) = ∫(MPB − MPC) + s·e·Q; Pigouvian rate e gives Q_opt;
  permit price = the tax giving the same quantity.
- **E5 AD-AS.** AD: Y = C + I + G + NX + changes − α(P − 100). Neoclassical: SRAS
  Y = Y_p + β(P − 100 − κ), LRAS Y = Y_p; a change in potential output moves both; long-run point
  AD ∩ LRAS. Keynesian: flat at 80 + κ up to Y_p − 100, straight rise to 100 + κ at Y_p, then
  vertical. Illustrative shapes, stated. Checks: the point lies on both curves; a bisection on the
  AS curve finds the same point; long-run output = Y_p.
- **E6 exchange rates.** The E1 lines for a currency (rate = foreign units per home unit); floating:
  new crossing; fixed (HL): rate held, central bank supplies D−S at that rate, reserves change by that
  × rate. Export price p·r, import price p/r. Checks: market clears (with the bank's trade);
  converted prices move by r₁/r₀ and r₀/r₁.
- **E7 trade.** World price P_w taken as given. Importer (P_w < P_autarky) or exporter. Policies for an
  importer: tariff (price min(P_w + t, P_aut)), quota (price (a − c − q)/(b + d) if binding; rent shown
  separately), production subsidy (consumers still pay P_w; refused if it ends imports). Losses:
  consumption (b/2)(P₁ − P_w)², production (d/2)[(P₁ − P_w)² − (max(P_w, P_start) − P_w)²]. Check:
  CS + PS + government + rent + losses = the free-trade surplus.
- **E9 GDP and prices.** Two years of nominal GDP, deflator, population, net income from abroad:
  real = nominal/deflator × 100, GNI, per person, growth. A weighted price index Σw(p₁/p₀)/Σw.
  Checks: (1 + nominal growth) = (1 + real)(1 + deflator inflation), and the same with population;
  the index equals the cost ratio of the fixed basket.

## Physics
- **P2 slope.** m, θ, μs ≥ μd, F at angle φ above the up-slope direction, g; block starts at rest.
  N = mg cos θ − F sin φ (> 0 required); D = F cos φ − mg sin θ; at rest if |D| ≤ μs·N (1 + 1e-12),
  friction = −D; else a = (D − sgn(D)μd·N)/m. Also arctan μs and the smallest push up. Check: the
  forces resolved horizontally and vertically give m·a (a second frame).
- **P4 energy.** (i) Track of height H, length L, three shapes (straight, steep start, dip and hill),
  constant resistive force R: ½mv² = ½mv₀² + mg(H − y) − R·s; it stops where that reaches 0. Arc length
  by quadrature; time by segments, labelled numerical. Check: work of each force integrated
  separately. (ii) Motor: useful mgh, input Pt, efficiency; > 100 % refused; check P = Fv.
- **P6a standing waves.** String, open pipe, pipe closed at one end (odd harmonics only): λ, f, nodes,
  antinodes. Check: the sum of two travelling waves = the standing-wave formula; nodes stay at 0.
- **P6b Doppler.** Moving source f·v/(v ∓ u), moving observer f(v ± u)/v (sound, HL); light
  Δλ/λ ≈ u/c (SL) beside the exact relativistic value (beyond IB). Check: crests emitted one by one
  and timed on arrival.
- **P7a heating curve.** Constant power; mcΔT and mL stages through melting and boiling (water values
  by default). Check: energy stepped in small amounts reaches the same state.
- **P7b gas laws.** Constant T, p or V from (p₁, V₁, T₁); n, N, mean ½mv² = 3/2 kT. Checks: pV/T kept;
  pV = NkT.
- **P8 circuits.** Cell (ε, r) with three resistors: series, parallel, or R1 + (R2 ∥ R3). Checks:
  Kirchhoff's laws solved as a linear system give the same currents; power in = power out.

## Maths
- **Q2 correlation and regression.** 3-200 pairs, exact rational sums rounded once: r, y on x, x on y,
  prediction flagged inside or outside the data. Constant x refused; constant y: r undefined.
  Checks: product of the two gradients = r²; both lines pass through the mean point.
- **Q3 binomial and normal.** Seeded samples beside exact probabilities, P(a ≤ X ≤ b), mean and
  variance, z-values, the running proportion with a 95 % band. Checks labelled statistical, with the
  stated false-alarm rate. P10's sampler is two library calls, so no engine is extracted.

## Tests
Per module: hand-worked values; `Fraction` or high-precision references; limits (zero policy =
baseline, no friction, θ = arctan μs, r = 0, closed ends); random cases for each check; refusals;
API 422s; registry case, golden run, stored-fields case; page component test and answer tests;
Playwright: each page runs, answers, reopens.

## Acceptance
`scripts/check.sh --e2e` passes on each branch; every module is on its subject page with its
question; every check passes at the defaults and on random valid inputs; each run reopens from the
log and exports CSV; validation, guide, catalogue, roadmap and README rows exist for each.

## Changes after the plan review (three fresh reviews, 2026-12-23)
- **E4:** permit price max(0, ·); the check solves the curves by bisection instead of repeating the
  formula; a limit without auctioned permits raises no revenue (said on the page).
- **E5:** inflationary gap on the Keynesian vertical section = AD at the full-employment price − Y_p;
  P, Y > 0 in every state; the check walks along the AS curve's own length (a flat or vertical part
  is no function of P or of Y); defaults start on the flat section. **Deferred:** the HL
  link to the Phillips curve.
- **E6:** percentage change of both currencies (the other one changes by r₀/r₁ − 1).
- **E7:** quota price (a − q)/b when home firms supply nothing; production loss
  (d/2)[(max(P₁, P_start) − P_w)² − (max(P_w, P_start) − P_w)²]; import spending and export revenue;
  changes for consumers, producers and government; exporters need P_w < a/b.
- **E9:** inflation from the index; index × 100; weights are base-year spending shares.
- **P2:** the smallest push exists only if it leaves the block on the slope; "no push is enough"
  and "lifts off first" are results. Static test has an absolute floor.
- **P4:** starts from rest only if mg sin α(0) > R; the first zero of ½mv² is found by bisection
  and called "stays" or "turns back". **Deferred:** elastic energy and fuel energy density.
- **P6a:** end conditions checked (a node at a fixed end, no slope at an open end); harmonics by
  number. **P6b:** u < v; the light check includes time dilation. **P7a:** at exactly a melting or
  boiling temperature the sample starts in the colder phase. **P8:** R > 0, r ≥ 0. **Deferred:**
  resistivity and non-ohmic components.
- **Q2:** constant y gives null r, null x-on-y; residuals sum to 0 and are orthogonal to x. **Q3:**
  bounds (samples ≤ 100,000, seed < 2⁵³), upper-tail survival functions, a band "at each sample size
  separately" from exact binomial quantiles, checks at a false-alarm rate of 10⁻⁶ each.
- **Kit:** one Vitest runs over every kit module and fails if its inputs, summary, tables, reading,
  answer or an expected mark is missing.
