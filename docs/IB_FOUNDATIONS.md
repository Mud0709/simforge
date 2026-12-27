# IB Foundations track (Track A): catalogue and syllabus mapping

> **ADDITIVE TRACK. This document adds to SimForge; it replaces nothing.** The existing
> roadmap (Track B, the Advanced Simulation Studio: Phases 0-7 in `ROADMAP.md`) is unchanged
> in scope, content and order. No Track B item may be removed, downgraded, merged away or
> postponed indefinitely because of this track. See "Preservation rule" below.

**Status:** recorded plan, merged in PR #4 (2026-10-16; mapping revised that day against the
official guides supplied by the author). Every module below is built; each entry says what it leaves out.
Every page carries a short lesson for newcomers since 2026-12-24 (`ARCHITECTURE.md`, decision 45).

## Purpose
Track A adds simpler, interactive simulations aligned with the IB Diploma Programme courses the
author is studying: **Physics HL** (including SL core) and **Economics SL** (with HL-only items
marked as optional extensions). Each simulation should let a student experiment, see cause and
effect, and then explain the result in their own words. The standards are the same as Track B:
stated assumptions and units, validated inputs, independent reference tests, and approximations
labelled as such.

## Preservation rule (non-negotiable)
1. Track B (Phases 0-7 and every item in the capability map) stays exactly as written in
   `ROADMAP.md`. Track A is listed in its own section and never edits Track B's phases.
2. Where a Track A module covers a topic that Track B also covers (supply and demand,
   collisions, oscillators, AD-AS, the multiplier, orbits, kinetic theory, regression), the
   Track A module is an
   **introductory precursor**. The Track B item remains planned in full.
3. **No dependency between the tracks.** Track B is the primary sequence and progresses on
   its own. Track A modules are additional milestones that may be interleaved when practical.
   No Track A module is ever a prerequisite for, or a gate on, any Track B step, and Track B
   never waits for Track A.
4. Shared code follows the project rule in `CLAUDE.md`: a shared abstraction is extracted
   only when real models from **at least two labs** need it. Later Track A modules may reuse
   an earlier module's engine *within the same lab* (E2, E3, E6 and E7 build on the E1 market
   engine); that is reuse of one model's code, not a new cross-lab abstraction.

## Syllabus sources and their limits
| Course | Guide that applies | Confidence |
|---|---|---|
| Physics SL/HL | **Official IB *Physics guide, first assessment 2025*** (published February 2023, updated May 2023), read directly from a copy supplied by the author. Five themes, 24 subtopics (A.1-E.5); the syllabus roadmap (guide p. 25) marks each subtopic as all students, all students plus additional HL, or HL only. Skills: Tools 1-3 and Inquiry 1-3 (guide pp. 27-32). | **Verified against the guide** for the themes, subtopic titles, SL/HL markers, A.1-A.5 and the Tools and Inquiry skills. Subtopic *content* for B-E was checked only at the level of the roadmap; detailed lines there are marked "verify". |
| Economics SL/HL | **Official IB *Economics guide, first assessment 2024*** (published February 2020; updated May 2020, August 2020, October 2020 and October 2022), read directly from a copy supplied by the author. Units: 1 Introduction to economics; 2 Microeconomics; 3 Macroeconomics; 4 The global economy, with subtopics 1.1-4.10 (guide pp. 20-21). | Unit and subtopic mapping **verified against this guide** (Units 1-4, including the HL-only markers and the "Diagrams and calculations" columns). **Cohort applicability: confirmed by the author** (2026-10-16; see below). |

**Which Economics guide applies to an IBDP1 student in October 2026 (exams May 2028)?**
- The supplied guide says "First assessment 2024". It does not state a last assessment session.
- A web search (2026-10-16) found **no Economics subject guide labelled "first assessment
  2027"**. The only IB document with that label it surfaced was the Extended Essay guide.
  ibo.org and the Programme Resource Centre, where a newer edition would appear, could not be
  checked from the development environment.
- **Decision (2026-10-16):** the author confirmed that this first-assessment-2024 guide is
  the edition to use for their course. The Economics mapping below is therefore treated as
  the reference for Track A. If the school later announces a different edition, every
  Economics subtopic number, HL marker and calculation listed here must be re-checked against
  it.
- The earlier draft cited a "first assessment 2022" guide from search excerpts. That label is
  superseded: the subtopic numbering matches, but the supplied 2024 guide is the reference.

**What was and was not checked (2026-10-16).** ibo.org cannot be reached from the development
environment (its network policy blocks it). The two official guides above were read directly
from copies supplied by the author: the syllabus outline, roadmap and skills sections, Physics
A.1-A.5, and Economics Units 1-4 (subtopics 2.1-2.8, 3.1-3.7, 4.1-4.6 line by line). Anything
not read line by line is marked "verify". **Before building a module, its mapping is re-checked
against the guide that applies to the author's exam session.**

**"Syllabus" vs "extension".** Each module separates what the guide requires (with its HL
markers) from modelling choices SimForge adds, such as explicit linear equations. An extension
is labelled in the app and never presented as examinable content.

Subtopic codes: Physics A.1-E.5; Economics 1.1-4.10 (2.5 is "Elasticities of demand", 2.6
"Elasticity of supply", 2.7 "Role of government in microeconomics", 2.8 "Market
failure—externalities and common pool or common access resources"; 2.4 and 2.10-2.12 are HL
only).

## Model identities vs claims about the real world
Several validation checks below are **model identities**: they hold exactly *inside* the stated
model, so they test that the code implements the model correctly. They are not evidence that
real markets or policies behave this way. In particular:
- **Welfare accounting** (`CS + PS + (government revenue − government spending) + DWL =
  initial total surplus`, where DWL is the deadweight loss) is an identity of partial-equilibrium, surplus-based welfare analysis with linear
  curves. It assumes surplus measures welfare, gains and losses are weighted equally across
  people, other markets are unaffected, and there are no administration, enforcement or
  compliance costs. For a **price ceiling**, the identity also needs an assumption about who
  gets the scarce units (the model assumes they go to the buyers who value them most); real
  rationing by queues or black markets loses more. For a **price floor** with government
  purchase, the cost of buying, storing or destroying the surplus enters as a cost.
- **The Pigouvian result** (a tax equal to the marginal external cost restores the social
  optimum) holds when the market is otherwise competitive, the external cost is known and
  measured in money, the tax equals the marginal external cost **at the social optimum** (with
  a constant marginal external cost, at every quantity), there are no other distortions, and
  enforcement is costless. Real policies face measurement problems, which the guide itself
  lists (2.8: "challenges involved in measurement of externalities").
- Each module's app text states which results are model identities, which are approximations
  and which come from data.

---

## Catalogue

Each entry lists: syllabus mapping, learning objective, controls, visualisation, equations,
assumptions, validation, what a student should be able to explain afterwards, an inquiry
question, a deeper extension, and links to Track B. Cost is a rough size (S, M or L PR).

### Economics

#### E1. Market equilibrium lab: demand, supply, shifts, shortages and surpluses (cost S-M)
- **Status:** built 2026-12-05 with E2 as one model, `economy.foundations.market`, page
  `/foundations/economy/market` (plan `docs/plans/TRACK_A_A1_PLAN.md`). Named shift buttons
  are left for the later UI design; shifts are entered as numbers of units. The surplus and
  elasticity graphs were added 2026-12-23.
- **Syllabus:** Econ 2.1 Demand, 2.2 Supply, 2.3 Competitive market equilibrium (diagrams of
  shifts, shortages and surpluses; consumer, producer and social surplus). HL: calculating
  consumer and producer surplus from a diagram (2.3). **Extension:** explicit linear
  equations for demand and supply are a SimForge modelling choice, *not* required by the
  guide; the app labels them as such.
- **Objective:** see how shifts in demand or supply change the equilibrium, and what happens
  when the price is not at equilibrium.
- **Controls:** intercepts and slopes of demand and supply; named shift buttons (income,
  price of a substitute, cost of production, number of firms); a "set price" slider.
- **Visualisation:** the standard diagram, with the baseline and shifted curves; shortage or
  surplus shaded at the chosen price; a table of P*, Q* before and after.
- **Equations:** `Qd = a − bP`, `Qs = c + dP` (b, d > 0). `P* = (a − c)/(b + d)`,
  `Q* = (ad + bc)/(b + d)`. Excess demand at price P: `Qd(P) − Qs(P)`.
- **Assumptions:** perfect competition, linear curves, ceteris paribus, a single good.
- **Validation (model identities):** closed-form equilibrium; `Qd(P*) = Qs(P*)` exactly in rational arithmetic;
  comparative-statics signs (demand up raises P* and Q*) on a grid; invalid inputs (no
  positive equilibrium) rejected.
- **Explain afterwards:** why a rise in demand raises both price and quantity, but a rise in
  supply raises quantity and lowers price; why a price above P* creates a surplus.
- **Inquiry:** demand and supply both rise. Can you predict the change in price? Find
  settings where it rises, falls and stays the same.
- **Extension:** derive P* and Q* yourself; consumer and producer surplus as triangle areas.
- **Track B link:** a **precursor** to the Economy Lab's "Later" item, a micro
  supply-and-demand market, which stays planned in full. Within Track A, E1 is the engine
  that E2, E3, E6 and E7 build on (E4 through E3).

#### E2. Elasticity and total revenue (cost S, built on E1)
- **Status:** built 2026-12-05 inside the E1 model (see E1). YED uses a linear income effect
  h (units per unit of income), so YED = hY/Q at the examined price.
- **Syllabus:** Econ 2.5 Elasticities of demand (PED and its relationship with total revenue;
  YED with the Engel-curve diagram; calculations of PED and YED from data; HL: changing PED
  along a straight-line demand curve) and 2.6 Elasticity of supply (PES; calculations from
  data).
- **Objective:** discover why the same price rise raises revenue for some goods and lowers it
  for others.
- **Controls:** a price slider moving along the demand curve; a price-change size; income
  for YED; preset goods (necessity, luxury, inferior good).
- **Visualisation:** demand curve coloured by elastic/unit/inelastic; a total-revenue curve
  directly below it, sharing the quantity axis; TR rectangle on the demand diagram.
- **Equations:** IB form `PED = %ΔQd / %ΔP`. Point PED on a line: `−bP/Q`.
  `|PED| = 1` at `P = a/(2b)`, where `TR = a²/(4b)` is greatest. `YED = %ΔQ/%ΔY`,
  `PES = %ΔQs/%ΔP`.
- **Assumptions:** as E1; YED uses a demand intercept that varies linearly with income.
- **Validation:** a bounded numerical maximiser (Brent's method) finds the TR-maximising
  price within its tolerance of the closed form `a/(2b)`: about `√ε·a/(2b)` relative
  (`ε = 2.2 × 10⁻¹⁶`), because near a maximum TR changes only with the *square* of the price
  error, so rounding of order `ε·TR` hides price errors up to about `√ε`. The maximum value
  itself is compared with `a²/(4b)` to a few `ε`. The IB
  percentage formula depends on the direction of the change, and a test documents this
  (the app shows the midpoint version as an extension, labelled as a different convention);
  sign tests for normal and inferior goods.
- **Explain afterwards:** why a firm facing elastic demand loses revenue by raising its price;
  why PED changes along a straight-line demand curve even though its slope is constant.
- **Inquiry:** is it ever possible for a price cut to leave revenue unchanged? Where?
- **Extension:** prove TR is maximal where `|PED| = 1` using calculus.
- **Track B link:** none directly (Phase 3's sensitivity analysis varies macro parameters; it
  has no elasticity content).

#### E3. Taxes, subsidies and price controls (cost M, built on E1)
- **Status:** built 2026-12-14 as `economy.foundations.intervention`, page
  `/foundations/economy/intervention` (plan `docs/plans/TRACK_A_A3_PLAN.md`): specific tax or
  subsidy (levied on either side), maximum price and minimum price with the government buying
  the surplus, on the E1 core. Percentage (ad valorem) taxes and a minimum wage with unsold
  surplus were added 2026-12-23. **Deferred, so 2.7 is not claimed complete:** parallel markets
  and non-price rationing under a ceiling, and the catalogue's before-and-after bar chart (a table
  instead).
- **Syllabus:** Econ 2.7 Role of government in microeconomics (indirect taxes, subsidies,
  price ceilings and floors; HL: calculating their effects on markets and stakeholders).
- **Objective:** see who really pays a tax, and why interventions create welfare losses.
- **Controls:** specific tax or subsidy per unit; ad valorem rate (extension); ceiling or floor
  price; who the tax is levied on (to show it does not matter).
- **Visualisation:** shifted supply curve; consumer price, producer price; shaded consumer
  surplus, producer surplus, government revenue or spending, and deadweight loss; a bar chart
  of the same areas before and after.
- **Equations (specific tax t):** `Pc = P* + t·d/(b + d)`, `Pp = Pc − t`,
  `Qt = Q* − t·bd/(b + d)`; consumer share of the tax `d/(b + d)`; revenue `t·Qt`;
  deadweight loss `½·t·(Q* − Qt)`.
- **Assumptions:** as E1; partial equilibrium with surplus as the welfare measure; no
  administration, enforcement or compliance costs; ceilings ration the scarce units to the
  buyers who value them most; for floors, the government buys the surplus at the floor price
  (the guide asks for the effects of floors on markets and stakeholders; the purchase
  arrangement is a modelling choice, stated in the app).
- **Validation (model identities, see "Model identities vs claims about the real world"):**
  the welfare accounting identity checked exactly; the incidence formula; deadweight loss
  `= ½·t²·bd/(b + d)` (exactly quadratic in t for linear curves); taxing the seller or the
  buyer gives identical outcomes. These test the implementation of the model, not real-world
  welfare.
- **Explain afterwards:** why the side with the more inelastic curve bears more of the tax;
  why a price ceiling can make some consumers worse off.
- **Inquiry:** a government wants to raise revenue with the least deadweight loss. Which
  goods should it tax? Test your answer.
- **Extension:** derive the incidence share in elasticity form.
- **Track B link:** Phase 3 fiscal policy works at the macro level; this is the micro view.

#### E4. Externalities and policy (cost M, built on E3)
**Status: built (2026-12-23)** as `economy.foundations.externalities`, page
`/foundations/economy/externalities`. Not built: common-pool resources (extension).
- **Syllabus:** Econ 2.8 (negative and positive externalities of production and consumption;
  MSB = MSC as the social optimum; responses including Pigouvian and carbon taxes, tradable
  permits, subsidies, legislation and regulation). HL: calculating welfare loss from a
  diagram.
- **Objective:** see the gap between private and social optimum, and how policy closes it.
- **Controls:** type of externality; marginal external cost or benefit; policy (tax, subsidy,
  permit cap, regulation) and its size.
- **Visualisation:** MPC, MSC, MPB, MSB curves; market and socially optimal quantities; the
  welfare-loss triangle that shrinks as the policy approaches the right size.
- **Equations:** `MSC = MPC + MEC` (constant MEC as the baseline); social optimum where
  `MSB = MSC`; welfare loss `½·MEC·(Q_market − Q_social)` (exact for linear curves and
  constant MEC); a Pigouvian tax equal to MEC restores `Q_social`.
- **Assumptions:** otherwise competitive market; linear curves; marginal external cost or
  benefit known to the government and measured in money; the tax equals the marginal external
  cost at the social optimum; no other distortions; costless enforcement; surplus-based
  welfare with equal weights.
- **Validation (model identities):** within those assumptions, a tax equal to MEC gives
  exactly `Q_social`; welfare loss is zero there and positive on both sides (over- and
  under-correction); with a fixed permit cap, the market permit price equals the tax that
  gives the same quantity. The app states that real policies face the measurement and
  information problems the guide lists, which these checks do not test.
- **Explain afterwards:** why the free market over-produces goods with external costs; why the
  "right" tax depends on information governments rarely have.
- **Inquiry:** what happens to welfare if the government sets the tax at twice the external
  cost?
- **Extension:** common-pool resources with a simple stock-and-harvest dynamic (a difference
  equation, like Solow), showing overuse.
- **Track B link:** none directly (Phase 3 is macro policy; it has no externality content). The
  extension's difference equation is the same kind of dynamics as the Economy Lab's Solow model.

#### E5. AD-AS diagram explorer (cost M)
**Status: built (2026-12-23)** as `economy.foundations.ad_as`, page
`/foundations/economy/ad-as`. Not built: the multiplier (it has its own page in the Economics lab) and the Phillips curve (E12).
- **Syllabus:** Econ 3.2 (AD and its components; SRAS; monetarist/new classical LRAS and
  the Keynesian AS curve; inflationary and deflationary/recessionary gaps); 3.3 objectives
  (HL: AD/AS link to the short-run and long-run Phillips curve). The guide uses diagrams, not
  equations, here; the linear functional forms are a labelled modelling choice.
- **Objective:** shift AD, SRAS and LRAS and read off output, the price level and the output
  gap, in both the neo-classical and Keynesian AS models.
- **Controls:** components of AD (C, I, G, X − M); cost shocks; a switch between
  neo-classical (vertical LRAS) and Keynesian (horizontal, then rising, then vertical) AS.
- **Visualisation:** the IB-style diagram with baseline and new curves; output gap labelled.
- **Equations:** linear AD and SRAS for the comparative statics; a piecewise Keynesian AS.
  These are **illustrative shapes**, not an estimated model, and the app says so.
- **Assumptions:** comparative statics only (no time path); illustrative functional forms.
- **Validation:** equilibrium solves both curves exactly; sign tests for each shock; the
  Keynesian flat section gives zero price-level change.
- **Explain afterwards:** why the same AD increase can cause inflation in one model and no
  inflation in the other.
- **Inquiry:** under what conditions does fiscal expansion raise output without inflation?
- **Extension:** the Keynesian multiplier (3.6, HL only: `1/(1 − MPC)` or
  `1/(MPS + MPT + MPM)`, and the effect on GDP of a change in an injection).
- **Track B link:** a **precursor** to Phase 3 (AD-AS with dynamics, the three-equation NK
  model, schools of thought). Phase 3 remains unchanged.
- **Diagrams as in an exam (2026-12-27):** the market, intervention, externality, AD-AS and market-power graphs name their
  curves and carry dotted lines to P and Q (or PL and Y) on the axes (`lib/charts/guides.ts`). The externality graph draws the
  tax, subsidy or permits; the neoclassical AD-AS graph draws short-run supply where wages have settled, with the slope it had
  (drawn from the model's long-run point). The full-employment wording follows the guide: only the natural rate is left.

#### E6. Exchange rates (cost S, reuses E1)
**Status: built (2026-12-23)** as `economy.foundations.exchange_rate`, page
`/foundations/economy/exchange-rate`. Floating and fixed rates.
- **Syllabus:** Econ 4.5 Exchange rates (floating-rate determination; factors shifting demand
  and supply of a currency; calculations: the price of a good in different currencies and
  changes in a currency's value from data; HL only: fixed versus floating systems).
- **Objective:** see how demand for exports, interest rates and speculation move a floating
  exchange rate, and the effect on import and export prices.
- **Visualisation, equations, validation:** the E1 engine with currency labels; conversion
  of prices at old and new rates checked exactly.
- **Track B link:** none yet.

#### E7. Trade and protection (cost M, reuses E1 and E3)
**Status: built (2026-12-23)** as `economy.foundations.trade`, page
`/foundations/economy/trade`. Tariff, quota and subsidy, for an importer or an exporter.
- **Syllabus:** Econ 4.1 Benefits of international trade (HL: quantities of exports and imports,
  import expenditure and export revenue from a diagram) and 4.2 Types of trade protection (HL:
  effects on stakeholders of tariffs, quotas and subsidies from a diagram).
- **Objective:** see who gains and loses from free trade and from a tariff.
- **Equations:** world price `Pw` with perfectly elastic world supply; imports
  `Qd(Pw) − Qs(Pw)`; tariff revenue; two deadweight-loss triangles.
- **Assumptions:** a small economy that takes the world price as given (perfectly elastic
  world supply); otherwise as E3.
- **Validation (model identities):** the welfare accounting identity as in E3; a tariff of
  zero reproduces free trade exactly.

#### E8. Inequality: Lorenz curve and Gini coefficient (cost S)
- **Syllabus:** Econ 3.4 Economics of inequality and poverty (Lorenz curve and Gini coefficient
  as measures; HL: constructing a Lorenz curve from income quintile data; HL: average and
  marginal tax rates). **Extension:** *calculating* the Gini coefficient is not listed as a
  required calculation in the guide.
- **Objective:** see how a tax-and-transfer scheme reshapes the Lorenz curve and the Gini
  coefficient.
- **Equations:** from grouped (quintile) shares, the trapezium rule
  `G = 1 − Σ (X_k − X_{k−1})(Y_k + Y_{k−1})`.
- **What "exact" means here:** this formula is **exact for the piecewise-linear Lorenz curve
  drawn through the grouped data points**. It is not the Gini coefficient of the underlying
  population, because it assumes everyone within a group has the same income. A Lorenz curve
  is convex, so the straight segments lie on or above it: the grouped Gini is a **lower bound**
  on the population Gini. The app says so.
- **Validation:** perfect equality gives 0; all income in the top quintile gives 0.8, the
  largest value five equal groups can show; a hand-worked textbook example; equal lump-sum
  transfers lower the grouped G. A test also checks the lower-bound property: splitting a
  synthetic population into finer groups never lowers G.
- **Status:** built 2026-12-15 as `economy.foundations.inequality`, page
  `/foundations/economy/inequality` (plan `docs/plans/TRACK_A_E8_PLAN.md`). Policy: a
  proportional income tax with part or all of the revenue returned as an equal lump-sum
  transfer; per-group average (= t), net and marginal rates. The lower-bound test uses nested
  groupings only (5, 10, 20 groups of 100 people), since non-nested groupings have no order.
  Tax bands, with average and marginal rates that differ, were added 2026-12-23.

#### E10. Monetary policy (cost S)
**Status: built (2026-12-24)** as `economy.foundations.monetary_policy`, page
`/foundations/economy/monetary-policy`.
- **Syllabus (from secondary sources, not the official guide):** Econ 3.5: real and nominal interest
  rates, expansionary and contractionary policy to close a gap, its limits (rates near zero, low
  confidence); the money market (HL).
- **Model:** the interest rate is set, or found where money demand meets a changed supply. Each
  percentage point moves consumption and investment by a chosen amount, and the AD-AS page's own
  engine (E5) does the rest. The rate stops at 0.
- **Not built:** money creation by banks and the money multiplier, the central bank's separate tools
  (HL), the exchange-rate channel.

#### E11. Common pool resources (cost S)
**Status: built (2026-12-24)** as `economy.foundations.commons`, page `/foundations/economy/commons`. Not built:
tradable permits and collective self-management (explained in the guide, not modelled).
- **Syllabus:** Econ 2.8: common pool resources, rivalry and non-excludability, and government responses.
- **Model:** a fish stock with logistic growth; boats enter while they earn a profit. The guide asks for the idea
  and the diagrams, not for this model.
- **Validation:** hand-worked cases; the best number searched in exact fractions; the path against Euler's method.

#### E12. The Phillips curve (cost S)
**Status: built (2026-12-24)** as `economy.foundations.phillips`, page `/foundations/economy/phillips`.
- **Syllabus:** Econ 3.3 (HL): the short-run and long-run Phillips curves, and stagflation.
- **Validation:** hand-worked cases; every point on its curves for random settings.

#### E13. Fiscal policy (cost S)
**Status: built (2026-12-25)** as `economy.foundations.fiscal_policy`, page `/foundations/economy/fiscal-policy`. It uses
the AD-AS page's engine (E5). Not built: debt over the years and supply-side policy (3.7).
- **Syllabus:** Econ 3.6: government spending and taxes, budget deficit and surplus, closing gaps. HL: the Keynesian
  multiplier `1/(1 − MPC)` or `1/(MPS + MPT + MPM)` and crowding out.
- **Validation:** hand-worked cases; 200 random policies whose first round is worked out in exact fractions and then
  followed round by round.

#### E14. Market power (cost M)
**Status: built (2026-12-25)** as `economy.foundations.market_power`, page `/foundations/economy/market-power`: monopoly,
monopolistic competition and perfect competition, with a price limit for the monopoly. Not built: oligopoly
(collusion and the payoff matrix) and other ways to deal with a monopoly.
- **Syllabus:** Econ 2.11 (HL): `MR = MC`, abnormal and normal profit, losses, the long run, welfare loss.
- **Validation:** hand-worked cases; the largest profit searched over 300,000 outputs for 150 random firms.

#### E9. Measuring economic activity (cost S, lower priority)
**Status: built (2026-12-23)** as `economy.foundations.gdp`, page
`/foundations/economy/gdp`. Nominal, real and per-person GDP and GNI, and a weighted price index.
- **Syllabus:** Econ 3.1 (calculations of nominal GDP, GNI, real GDP and GNI using a price
  deflator, per capita values); 3.3 (inflation rate from CPI data; HL: a weighted price
  index).
- Real versus nominal GDP, price indices, GDP per capita. Mainly calculations; lower
  simulation value, so listed last.

### Physics

#### P1. Kinematics and motion graphs (cost S, high reuse)
**Status: built (2026-12-05)** as `physics.foundations.kinematics`, page
`/foundations/physics/kinematics` (validation in `SCIENTIFIC_VALIDATION.md`; brief
`docs/briefs/A-P1.md`). The moving trolley and the shared time cursor were added 2026-12-23, and
a short lesson for newcomers 2026-12-24 (`ARCHITECTURE.md`, decision 45). Not
built from the plan below: the "acceleration" control for projectiles; the drag comparison uses the main lab's linear drag.
Syllabus lines re-checked 2026-12-05 against the Physics guide (first assessment 2025).
- **Syllabus:** Physics A.1 Kinematics (SL and HL; no additional HL content): the equations of
  motion; projectiles without fluid resistance treated quantitatively; the effect of fluid
  resistance **qualitatively** only. The trajectory equation is not required.
- **Objective:** link s-t, v-t and a-t graphs to the motion; see why a projectile's horizontal
  and vertical motions are independent.
- **Controls:** initial velocity, acceleration, launch speed and angle; a "drag on/off"
  comparison.
- **Visualisation:** the motion animated; three linked graphs with a shared time cursor;
  gradient and area read-outs.
- **Equations:** `v = u + at`, `s = ut + ½at²`, `v² = u² + 2as`; projectile components.
- **Validation:** reuses the existing exact projectile solution with `b = 0`; gradients and
  areas checked against the equations of motion.
- **Explain afterwards:** what the area under a v-t graph means; why the horizontal velocity
  of a projectile in a vacuum stays constant.
- **Inquiry:** two balls are released at the same time, one dropped and one thrown sideways.
  Which lands first? Then switch drag on.
- **Track B link:** reuses Phase 0 projectile code; leads into the existing projectile,
  angle-sweep and integrator pages. Those pages' quantitative drag goes beyond A.1; they do
  not label it as an extension yet, and building P1 should add that label.

#### P2. Forces and Newton's laws: free-body diagrams on a slope (cost S-M)
**Status: built (2026-12-23)** as `physics.foundations.slope`, page
`/foundations/physics/slope`. Not built: tension, springs, viscous drag and buoyancy
(extensions).
- **Syllabus:** Physics A.2 Forces and momentum (SL and HL): Newton's three laws; free-body
  diagrams in one and two dimensions; friction `Ff ≤ μs·FN` (static) and `Ff = μd·FN`
  (dynamic); tension; Hooke's law; viscous drag `Fd = 6πηrv` (the linear drag already in
  SimForge's projectile model); buoyancy.
- **Objective:** build the free-body diagram and predict whether and how fast a block moves.
- **Controls:** mass, slope angle, μs, μd, an applied force and its direction.
- **Visualisation:** the block with force arrows to scale; resolved components; resultant
  force and acceleration; a "does it move?" indicator.
- **Equations:** static if the required friction ≤ `μs·N`; otherwise
  `a = (F_parallel − μd·N)/m` with `N = mg cos θ ± (applied component)`.
- **Assumptions:** rigid block, point contact, constant coefficients, no air resistance.
- **Validation:** limiting angle `tan θ = μs` with no applied force; Newton's third-law pairs
  shown and checked to be equal and opposite; mass cancels when only gravity and friction act.
- **Explain afterwards:** why a heavier block slides at the same angle as a light one.
- **Inquiry:** find the smallest push that starts the block moving up the slope.

#### P3. Momentum, impulse and one-dimensional collisions (cost M)
**Status: built (2026-12-05)** as `physics.foundations.collisions`, page
`/foundations/physics/collisions` (plan `docs/plans/TRACK_A_A2_PLAN.md`; validation in
`SCIENTIFIC_VALIDATION.md`). Built by Claude rather than in author coding sittings (plan
revision of 2026-12-05). The moving picture of the plane collision was added 2026-12-23.
- **Syllabus:** Physics A.2 Forces and momentum (SL and HL): conservation of linear momentum,
  impulse `J = FΔt`, `F = Δp/Δt`, elastic and inelastic collisions of two bodies, explosions,
  and energy considerations in each. Guidance: quantitative collisions and explosions are
  **one-dimensional for SL and two-dimensional for HL**; "the use of simultaneous equations
  involving conservation of momentum and energy in collisions is not required". Energy
  comparisons use A.3.
- **Objective:** see that momentum is conserved in **every** collision while kinetic energy
  is conserved **only** in elastic ones.
- **Controls:** masses and initial velocities of two carts; collision type (elastic,
  inelastic, perfectly inelastic, explosion from rest); contact time for the force-time graph.
  Each mass is a property of its body and stays with it; nothing is exchanged except momentum
  and energy.
- **Visualisation:** the collision animated; momentum bars that keep the same total; kinetic
  energy bars whose total drops for inelastic collisions; a force-time graph whose area is
  the impulse.
- **Equations:** with coefficient of restitution e (0 = perfectly inelastic, 1 = elastic):
  `v1 = [(m1 − e·m2)u1 + (1 + e)m2·u2]/(m1 + m2)`,
  `v2 = [(m2 − e·m1)u2 + (1 + e)m1·u1]/(m1 + m2)`.
  Kinetic energy lost: `½·μ·(1 − e²)(u1 − u2)²` with `μ = m1m2/(m1 + m2)`.
  Impulse `J = m1(v1 − u1) = −m2(v2 − u2)`; average force `J/Δt`.
  The guide does not use e and does not require the simultaneous-equation solution, so these
  formulas are an **extension**, labelled as such. The core view uses only momentum
  conservation plus the chosen collision type.
- **HL view:** two-dimensional collisions (momentum conserved in each component), since the
  guide expects them quantitatively at HL.
- **Assumptions:** one dimension in the core (SL) view and two in the HL view; no external
  force during the collision; rigid bodies with constant mass.
- **Validation (model identities):** total momentum conserved to rounding for all e;
  kinetic-energy loss matches the formula; for e = 1 the relative velocity exactly reverses;
  the centre-of-mass velocity is unchanged; the kinetic-energy loss is the same in every
  inertial frame (a Galilean boost test, linking to HL A.5); explosions conserve zero total
  momentum.
- **Explain afterwards:** where the "lost" kinetic energy goes; why a car crumple zone
  reduces the force on passengers without changing the impulse.
- **Inquiry:** a light cart hits a heavy one at rest, elastically. Predict the direction of
  the light cart afterwards, then test it. What happens when the masses are equal?
- **Extension:** derive the e-formulas from momentum conservation and the definition of e.
- **Track B link:** a **precursor** to Phase 4 collisions (2-D discs, event-driven
  simulation) and Phase 4b kinetic theory. Phase 4 remains unchanged and does not depend on
  this module. If both exist, the 1-D formulas can serve as an extra reference test in
  Phase 4, but Phase 4 can derive them itself.

#### P4. Work, energy, power and efficiency (cost M)
**Status: built (2026-12-23)** as `physics.foundations.energy`, page
`/foundations/physics/energy`. A Sankey diagram of the motor was added
2026-12-24, and elastic energy is P12. Not built: fuels (extension).
- **Syllabus:** Physics A.3 Work, energy and power (SL and HL): `W = Fs cos θ`, Sankey diagrams,
  conservation of mechanical energy without resistive forces, the change in mechanical energy
  as the work of non-conservative forces, `P = Fv`, efficiency, energy density of fuels.
- **Objective:** follow energy transfers on a track with friction, and see efficiency and
  power.
- **Controls:** track shape (preset ramps), mass, friction, launch speed, motor power.
- **Visualisation:** energy bar chart (kinetic, gravitational potential, elastic, dissipated)
  updating as the object moves; Sankey-style efficiency diagram.
- **Equations:** `W = Fs cos θ`, `ΔEp = mgΔh`, `Ek = ½mv²`, `P = Fv`,
  `efficiency = useful output / input`.
- **Validation:** the energy total (including dissipated energy) is constant along the track;
  frictionless case returns to the starting height exactly.
- **Explain afterwards:** why the speed at the bottom doesn't depend on the slope's shape
  when there is no friction.

#### P5. Simple harmonic motion (cost M)
**Status: built (2026-12-05)** as `physics.foundations.shm`, page `/foundations/physics/shm`
(validation in `SCIENTIFIC_VALIDATION.md`; brief `docs/briefs/A-P5.md`). It uses the guide's
x = x₀ sin(ωt + φ) rather than the cosine form below.
- **Syllabus:** Physics C.1 Simple harmonic motion. SL: a = −ω²x, T = 1/f = 2π/ω, T = 2π√(m/k),
  T = 2π√(l/g), energy changes qualitatively. HL: phase angle, x = x₀ sin(ωt + φ),
  v = ωx₀ cos(ωt + φ), v = ±ω√(x₀² − x²), E = ½mω²x₀², Ep = ½mω²x² (checked 2026-12-05 against
  the Physics guide, first assessment 2025).
- **Objective:** see x, v and a out of phase, and the constant exchange of kinetic and
  potential energy.
- **Equations:** `x = A cos(ωt + φ)`, `ω = √(k/m)`, `T = 2π√(L/g)` for a small-angle pendulum.
- **Validation:** exact solution; period independent of amplitude for the spring; for the
  pendulum, the small-angle period is shown against the exact period (elliptic integral) so
  the approximation is visible and labelled.
- **Track B link:** a **precursor** to Phase 2 oscillators (damped and driven, resonance) and
  the nonlinear-pendulum extension. Phase 2 remains unchanged.

#### P6. Waves, superposition, standing waves and the Doppler effect (cost M-L)
**Status: C.4 and C.5 built (2026-12-23)** as `physics.foundations.standing_waves` and
`physics.foundations.doppler`, pages `/foundations/physics/standing-waves` and `.../doppler`. **C.2 and
the interference part of C.3 built (2026-12-24)** as `physics.foundations.waves` and
`physics.foundations.interference`, pages `.../waves` and `.../interference`: a travelling wave with
phase difference; two slits or two speakers with exact path lengths, `s = λD/d` beside them, and the
width of the slits (HL). Not built: refraction and Snell's law, diffraction by one slit on its own page,
gratings (HL).
- **Syllabus:** Physics C.2 Wave model, C.3 Wave phenomena, C.4 Standing waves and resonance,
  C.5 Doppler effect.
- **Objective:** see `v = fλ`, superposition, standing-wave harmonics in strings and pipes,
  and the frequency shift from a moving source.
- **Equations:** `y = A sin(kx − ωt)`; strings and open pipes `λn = 2L/n`; pipes closed at
  one end `λ = 4L/(2n − 1)`; Doppler `f' = f·v/(v ∓ us)` and `f' = f(v ± uo)/v`.
- **Validation:** nodes exactly at the predicted positions; superposition of two travelling
  waves equals the standing-wave formula; Doppler against the formula and its symmetry
  checks.

#### P7. Thermal physics: heating curves and gas laws (cost M)
**Status: built (2026-12-23)** as `physics.foundations.heating` and `physics.foundations.gas_laws`, pages
`/foundations/physics/heating` and `.../gas-laws`.
- **Syllabus:** Physics B.1 Thermal energy transfers (specific heat capacity, specific
  latent heat), B.3 Gas laws.
- **Equations:** `Q = mcΔT`, `Q = mL`, `pV = nRT`.
- **Validation:** heating curve plateaus at the right energies; gas-law invariants.
- **Track B link:** a **precursor** to Phase 4b kinetic theory, where pressure and
  temperature emerge from particles. Phase 4b remains unchanged.

#### P8. Electric circuits (cost M)
**Status: built (2026-12-23)** as `physics.foundations.circuits`, page
`/foundations/physics/circuits`. Resistivity, thermistors and light sensors are P14. Not built: variable
resistors (extension).
- **Syllabus:** Physics B.5 Current and circuits (all students; detailed lines: verify).
- **Validation:** Kirchhoff's laws checked on every circuit; power delivered equals power
  dissipated.

#### P9. Gravitational fields and circular orbits (cost S-M)
**Status: built (2026-12-05)** as `physics.foundations.gravity`, page
`/foundations/physics/gravity` (validation in `SCIENTIFIC_VALIDATION.md`; brief
`docs/briefs/A-P9.md`). Field lines (SL) and equipotentials (HL) were added 2026-12-23.
- **Syllabus:** Physics D.1 Gravitational fields. SL: Kepler's laws, Newton's law of gravitation,
  g, field lines. HL: Ep, V, g = −ΔV/Δr, W = mΔV, equipotentials, escape and orbital speed, the
  qualitative effect of drag; orbits circular, fields along the line joining two bodies
  (checked 2026-12-05 against the Physics guide, first assessment 2025).
- **Validation:** `T² ∝ r³` exactly; energy and speed formulas.
- **Track B link:** a **precursor** to Phase 4 orbits (Kepler's equation, long-run
  integrator studies). Phase 4 remains unchanged.

#### P10. Radioactive decay as a random process (cost S-M)
**Status: built (2026-12-14)** as `physics.foundations.decay`, page `/foundations/physics/decay`
(plan `docs/plans/TRACK_A_P10_PLAN.md`; validation in `SCIENTIFIC_VALIDATION.md`; brief
`docs/briefs/A-P10.md`). Background count and decay chains are P15. **Not covered, so E.3 is
not claimed complete:** how detectors work, α/β/γ properties and nuclear stability; the model
shows that decay is random but cannot show that it is spontaneous.
- **Syllabus:** Physics E.3 Radioactive decay (all students plus additional HL content;
  detailed lines: verify).
- **Objective:** see a smooth exponential emerge from random individual decays, and the
  fluctuations around it.
- **Equations:** `N = N0·e^(−λt)`, `T½ = ln 2 / λ`; each nucleus decays in a step with
  probability `1 − e^(−λΔt)`.
- **Validation:** recorded random seed (bit-identical replay); the mean of many runs matches
  the exponential within a statistically derived tolerance; the spread matches the binomial
  variance. These are statistical tests and are labelled as such.
- **Track B link:** the first seeded Monte Carlo model; feeds the Quant Lab's statistics
  thinking.

#### P12. Springs and elastic energy (cost S)
**Status: built (2026-12-24)** as `physics.foundations.springs`, page `/foundations/physics/springs`. Not built:
springs in series or parallel, and stretching past the limit of proportionality.
- **Syllabus:** Physics A.2 (Hooke's law) and A.3 (elastic potential energy).
- **Equations:** `F = kx`, `E = ½kx²`, `v = x√(k/m)`.
- **Validation:** hand-worked cases; the launch against a numerical solution of Newton's second law.

#### P13. Buoyancy and viscous drag (cost S)
**Status: built (2026-12-24)** as `physics.foundations.fluid`, page `/foundations/physics/fluid`. Not built:
turbulent drag (the projectile pages of Track B have it).
- **Syllabus:** Physics A.2: `Fb = ρVg`, `Fd = 6πηrv`, terminal speed.
- **Validation:** hand-worked case; the fall against a numerical solution of Newton's second law; a Reynolds number of
  1 or more is flagged, because Stokes' law no longer fits.

#### P14. Resistivity and sensors (cost S)
**Status: built (2026-12-24)** as `physics.foundations.resistance`, page `/foundations/physics/resistance`. Not
built: a wire that warms up.
- **Syllabus:** Physics B.5: `ρ = RA/L`, thermistors, light-dependent resistors, potential dividers.
- **Validation:** hand-worked cases. The sensor curves are typical fits, not laws, and say so.

#### P15. Background count and decay chains (cost S)
**Status: built (2026-12-24)** as `physics.foundations.background`, page `/foundations/physics/background`. Averages
only: P10 shows the randomness.
- **Syllabus:** Physics E.3: background radiation, count rate, and a daughter that decays too.
- **Validation:** hand-worked cases; chains against an equation solver; the peak against a search.

#### P16. The electric field of two charges (cost S)
**Status: built (2026-12-24)** as `physics.foundations.charges`, page `/foundations/physics/charges`. Not built:
charged spheres, electron orbits and Millikan's experiment.
- **Syllabus:** Physics D.2: Coulomb's law, electric field strength and field lines; HL potential, potential
  energy and equipotentials. The gravity page (P9) has D.1.
- **Validation:** hand-worked cases with `k` from the measured ε₀; the slope of the potential; symmetry.

#### P17. A charge between two plates (cost S)
**Status: built (2026-12-24)** as `physics.foundations.deflection`, page `/foundations/physics/deflection`. It links to
the Physics lab's charged particle for circles in a magnetic field.
- **Syllabus:** Physics D.3: uniform fields, the force on a moving charge, crossed fields. Not built: wires.
- **Validation:** hand-worked cases; paths against Newton's second law with the vector force, solved numerically.

#### P18. Refraction (cost S)
**Status: built (2026-12-25)** as `physics.foundations.refraction`, page `/foundations/physics/refraction`. Not built:
dispersion and lenses.
- **Syllabus:** Physics C.3: refraction at a boundary, Snell's law, critical angle and total internal reflection.
  Interference is on its own page (P6). The share that is reflected goes beyond the syllabus.
- **Validation:** hand-worked cases; the ray against the path of least time; Brewster's angle.

#### P19. The greenhouse effect (cost S)
**Status: built (2026-12-25)** as `physics.foundations.greenhouse`, page `/foundations/physics/greenhouse`. Not built: the
separate gases and their absorption spectra (the page describes them in words).
- **Syllabus:** Physics B.2: solar constant, albedo, emissivity, `σT⁴`, energy balance, the greenhouse effect.
- **Validation:** hand-worked cases; the warming curve against a numerical solution for 25 random planets.

#### P20. Energy levels (cost S)
**Status: built (2026-12-25)** as `physics.foundations.levels`, page `/foundations/physics/energy-levels`. Hydrogen only.
- **Syllabus:** Physics E.1: discrete levels, emission and absorption spectra, `E = hf`; HL: `E = −13.6/n²` and Bohr's
  quantised angular momentum.
- **Validation:** five measured hydrogen lines; Bohr's ground state.

#### P21. The gold foil experiment (cost M)
**Status: built (2026-12-25)** as `physics.foundations.gold_foil`, page `/foundations/physics/gold-foil`.
- **Syllabus:** Physics E.1: the experiment and what it showed; HL: `R = R₀A^⅓`, nuclear density, the closest distance
  of a head-on particle, deviations at high energy. The formula for the angle goes beyond the syllabus.
- **Validation:** hand-worked cases; 30 random paths against a numerical solution of Newton's law.

#### P22. Fission (cost M)
**Status: built (2026-12-25)** as `physics.foundations.fission`, page `/foundations/physics/fission`. Not built: waste over time.
- **Syllabus:** Physics E.4: chain reaction, control rods, moderator, energy released.
- **Validation:** hand-worked cases; the mean of 400 random reactions.

#### P23. Fusion and stars (cost S)
**Status: built (2026-12-25)** as `physics.foundations.stars`, page `/foundations/physics/stars`. Not built: a star's life as
an animation.
- **Syllabus:** Physics E.5: the Hertzsprung-Russell diagram, radius from temperature and luminosity, stellar parallax,
  fusion as the source of energy, the effect of mass on a star's end.
- **Validation:** the Sun by hand; radius and kind of eight known stars.

#### P24. Rotation (cost M)
**Status: built (2026-12-25)** as `physics.foundations.rotation`, page `/foundations/physics/rotation`. Not built: static
equilibrium with several torques, and a body whose own shape changes.
- **Syllabus:** Physics A.4 (HL): torque, moment of inertia, `τ = Iα`, angular suvat, angular momentum and impulse,
  kinetic energy of rotation, rolling. Sliding while rolling goes beyond the syllabus.
- **Validation:** hand-worked cases; moments of inertia by integration; 12 random slopes against a simulated friction force.

#### P25. Relativity (cost S)
**Status: built (2026-12-25)** as `physics.foundations.relativity`, page `/foundations/physics/relativity`. One dimension.
- **Syllabus:** Physics A.5 (HL): Lorentz factor and transformations, time dilation, length contraction, simultaneity,
  adding velocities, the space-time interval and diagram, muon decay.
- **Validation:** hand-worked cases; 100 random journeys against a boost matrix; the muon's measured mean life.

#### P26. Thermodynamics (cost M)
**Status: built (2026-12-25)** as `physics.foundations.thermodynamics`, page `/foundations/physics/thermodynamics`. Not built:
other engine cycles, refrigerators, and gases of larger molecules.
- **Syllabus:** Physics B.4 (HL): first law, four kinds of change, entropy in both forms, the second law, efficiency and
  the Carnot cycle.
- **Validation:** hand-worked cases; 30 random changes against numerical integration; the area of the drawn loop.

#### P27. Induction (cost S)
**Status: built (2026-12-25)** as `physics.foundations.induction`, page `/foundations/physics/induction`. Not built:
self-induction (described in words).
- **Syllabus:** Physics D.4 (HL): flux, Faraday's and Lenz's laws, a rod on rails, a generator and its frequency.
- **Validation:** hand-worked cases; the emf of 20 random coils against the slope of the flux.

#### P28. Quantum physics (cost S)
**Status: built (2026-12-25)** as `physics.foundations.quantum`, page `/foundations/physics/quantum`.
- **Syllabus:** Physics E.2 (HL): photoelectric effect, Compton scattering, de Broglie's wavelength, electron diffraction.
- **Validation:** hand-worked cases; 60 random collisions against solved energy and momentum balances; Davisson and
  Germer's measured angle.

#### P11. Measurement uncertainty and graphing (cost M; high IA value)
**Status: built (2026-12-15)** as `physics.foundations.uncertainty` and
`physics.foundations.graphing`, pages `/foundations/physics/uncertainty` and
`/foundations/physics/graphing` (plan `docs/plans/TRACK_A_P11_PLAN.md`; validation in
`SCIENTIFIC_VALIDATION.md`; brief `docs/briefs/A-P11.md`). **Not covered, so Tool 3 is not
claimed complete:** x uncertainty bars, linearising transforms in the app (a linearised preset
shows the idea), chained operations of more than two quantities, and significant-figure rules
beyond a labelled common convention.
- **Syllabus:** "Skills in the study of physics" (guide pp. 27-32). Tool 3: Mathematics,
  "Processing uncertainties" (absolute, fractional and percentage uncertainties; propagation
  through addition, subtraction, multiplication, division and powers) and "Graphing"
  (uncertainty bars, lines of best fit, maximum and minimum gradient lines "by eye",
  uncertainty in gradients and intercepts, linearising graphs). Tool 2: Technology includes
  "generate data from models and simulations" and "use computer modelling".
- **Objective:** see how uncertainties propagate and how a best-fit line with maximum and
  minimum gradients works.
- **Equations:** the IB rules (absolute uncertainties add for sums; fractional ones add for
  products; powers multiply the fractional uncertainty). These rules give a **first-order
  estimate of the worst case**: exact for sums and differences, slightly under it for products
  and quotients (the neglected term is `Δx·Δy`), so not a bound there. A Monte Carlo propagation answers a *different* question, the
  typical spread, which for independent errors is close to the root-sum-square (quadrature),
  not the IB sum. Example: `x ± 1` plus `y ± 1` has IB bound ± 2, while the Monte Carlo
  standard deviation is about 1.41 for Gaussian errors and 0.82 for uniform ones. The app
  shows both and labels which question each answers.
- **Validation:** for sums, every Monte Carlo sample with errors drawn inside the stated
  uncertainties lies inside the IB bound; for products, inside it up to the `Δx·Δy` term
  (a sampled check: 10⁶ draws for `(10 ± 0.1)(5 ± 0.2)` reached 2.518 against the IB value
  2.5 and the exact worst case 2.52); the Monte Carlo standard deviation matches the
  quadrature formula for small uncertainties within its statistical error (labelled as a
  statistical check); least squares checked against a closed form. The app notes that the guide's max/min-gradient method is
  done "by eye", while least squares is an extension.
- **Track B link:** a **precursor** to Phase 5 regression and uncertainty in the Quant Lab.
  Phase 5 remains unchanged.
- **Academic integrity:** this tool explains methods. If a student uses it for assessed work,
  they check that their teacher allows it, cite it, and make sure they can explain every step
  themselves; the IA remains the student's own work.

### Quant (IB Mathematics: analysis and approaches)
The Quant Research Lab's Foundations modules follow IB Maths AA, statistics and probability
(Topic 4). **Source limit:** the AA guide was not read directly for these entries; the
syllabus points and conventions below come from secondary revision notes (see "Sources") and
are marked "verify" until checked against the author's copy of the guide. Modules live under
`/foundations/quant` (model ids `quant.foundations.*`).

#### Q1. Describing data the IB way (cost S; built 2026-12-05)
- **Syllabus (verify):** AA SL 4.2 (box-and-whisker diagrams, outliers as more than
  1.5 × IQR beyond the quartiles) and 4.3 (mean, median, mode; quartiles; range, IQR,
  variance and standard deviation; the effect of constant changes on the data).
- **Objective:** compute and interpret the measures of centre and spread, and see why a GDC
  and a spreadsheet can disagree: IB quartiles are medians of halves (the median excluded for
  odd n) and σ divides by n, while data tools interpolate quartiles and report s (n − 1).
- **Equations:** definitions only; transformation rules `mean(ax + b) = a·mean + b`,
  `σ(ax + b) = |a|σ`, IQR scales by |a| (with a < 0 the quartiles swap).
- **Validation:** exact rational arithmetic on the values as written in decimal, rounded once;
  tests against hand-worked sets, closed forms for 1..n and Python's `statistics` module on
  exact fractions; per-run float cross-checks and exact transformation identities
  (`SCIENTIFIC_VALIDATION.md`, `quant.foundations.descriptive`).
- **Track B link:** a **precursor** to the Quant Lab's exploration (✅ 1.3 profiler, whose
  type 7 quartiles and s it shows beside the IB ones). Phase 5 is unchanged.
- **Added 2026-12-23:** a grouped table with the mean estimated from it, histograms and cumulative
  frequency graphs. **Not covered:** entering a frequency table without the raw values.

#### Q2. Correlation and the regression lines (cost M)
**Status: built (2026-12-23)** as `quant.foundations.regression`, page
`/foundations/quant/correlation`.
- **Syllabus (verify: from secondary sources, not the official guide):** AA SL 4.4 (scatter diagrams,
  Pearson's r, the y-on-x line, interpolation and extrapolation) and 4.10 (the x-on-y line).
- **Validation:** exact fractions; hand-worked values, Anscombe's published sets, two other
  implementations.
- **Track B link:** a **precursor** to the Quant Lab's correlation and regression pages (Phase 5), which
  add intervals and standard errors. Phase 5 is unchanged.
- **Not built:** Spearman's rank correlation (not in AA), piecewise models.

#### Q3. Binomial and normal distributions by chance (cost M)
**Status: built (2026-12-23)** as `quant.foundations.distributions`, page
`/foundations/quant/distributions`.
- **Syllabus (verify: from secondary sources, not the official guide):** AA SL 4.8 (binomial, mean and
  variance), 4.9 (normal, inverse normal) and 4.12 (z-values).
- **Validation:** exact fractions and direct integration for the chances; statistical checks, labelled as
  such, for the tries.
- **Decision (2026-12-23):** no shared random engine with P10. Each needs two library calls and its own
  exact law, so there is nothing to share.
- **Not built:** general discrete distributions beyond four outcomes (Q5 has expected value), finding μ or σ from given
  chances. Bayes' theorem (4.13) is in Q4.

#### Q4. Conditional probability, independence and Bayes (cost S)
**Status: built (2026-12-24)** as `quant.foundations.probability`, page
`/foundations/quant/probability`.
- **Syllabus (from secondary sources, not the official guide):** AA SL 4.6 and 4.11 (Venn and two-way
  tables, conditional probability, independence); HL 4.13 (Bayes' theorem, at most three events).
- **Three situations:** a test for an illness, a table of counts, three sources. A crowd of dots is
  sorted by the clue, so P(A|B) is a share that can be seen.
- **Validation:** exact fractions of the typed decimals; every outcome of two dice counted; a simulation.
- **Not built:** drawing without replacement, counting (4.10 HL).

---

#### Q5. Expected value and fair games (cost S)
**Status: built (2026-12-24)** as `quant.foundations.expected_value`, page `/foundations/quant/expected-value`. Four
prizes at most.
- **Syllabus:** Maths AA 4.7 (discrete random variables, expected value, fair games); variance is HL 4.14.
- **Validation:** exact fractions against sums worked by hand; simulated games against the chances over 40 seeds.

#### Q6. Sampling (cost S)
**Status: built (2026-12-24)** as `quant.foundations.sampling`, page `/foundations/quant/sampling`.
- **Syllabus:** Maths AA 4.1: population, sample, bias, and the five sampling techniques.
- **Validation:** the scatter of random and stratified samples against their formulas; systematic samples against
  all 25 possible ones; the biases of the two easy ways by hand.

#### Q7. The inverse normal (cost S)
**Status: built (2026-12-25)** as `quant.foundations.inverse_normal`, page `/foundations/quant/inverse-normal`.
- **Syllabus:** Maths AA 4.9 (values from a probability) and 4.12 (`z`, and an unknown mean or standard deviation).
- **Validation:** printed tables of `z`; the area under the curve integrated numerically for 150 random cases.

## Prioritised shortlist
Scored on educational value now (DP1 teaching order typically starts with mechanics and
microeconomics; verify against your school's scheme of work), implementation cost, prerequisites
and reuse of existing code.

| Rank | Module | Why now | Cost | Reuse |
|---|---|---|---|---|
| 1 | **E1 + E2** Market equilibrium and elasticity | Core early microeconomics; the engine for E2, E3, E6 and E7 (E4 through E3) | S-M | Workspace, `record_run`, schema-driven fields |
| 2 | **P3** Momentum and collisions | Core A.2 (1-D SL, 2-D HL); momentum vs kinetic energy is a classic confusion; exact validation; precursor to Phase 4 | M | Workspace, Plotly |
| 3 | **E3** Taxes, subsidies, price controls | Builds directly on rank 1; welfare accounting is an exact test | M | E1 engine |
| 4 | **P1 + P2** Kinematics graphs and slope forces | A.1-A.2; P1 reuses the projectile engine | S-M | projectile engine |
| 5 | **P11** Uncertainty and graphing | Useful across the whole course and the IA; precursor to Quant | M | none yet |

Every module of this catalogue is built (2026-12-25). What each one leaves out is listed under it.

## How the two tracks coexist
- **Track B is the primary sequence.** It proceeds in its own order (the remaining steps of
  Phase 1, then Phases 2-7) whether or not any Track A module has been built. Every original
  milestone stays, in its original order.
- **Track A is additional and optional in timing.** Its modules may be interleaved between
  Track B steps *when practical*. A reasonable rhythm is at most one Track A module between
  consecutive Track B steps, but this is a suggestion, not a schedule.
- **No cross-track prerequisites, in either direction.** No Track B step requires a Track A
  module, and no Track A module is allowed to block the next Track B step. If a Track A module
  is unfinished, Track B continues.
- **Inside Track A**, some modules build on others (E2, E3, E6 and E7 build on the E1 engine;
  E4 builds on E3).
  Those dependencies stay within Track A.
- **What Track A uses from Track B:** only what already exists (the workspace, `record_run`,
  schema-driven fields). If later Track B steps add replay or a generic log, Track A runs
  benefit automatically, but Track A never waits for them.
- **Order of Track A modules** can follow the school's teaching order.

## Product structure (proposed)
- Track A lives **inside** the Physics and Economy labs as a "Foundations" level, with a
  `/foundations` index listing every module by subject and syllabus topic. It is not a
  fourth lab.
- Pages reuse the existing `Workspace`. If the first module needs an "Explain" or "Check
  yourself" panel, it is added then, and becomes a shared component only when models in at
  least two labs need it (the `CLAUDE.md` rule).
- Engines stay in the Python core, like Track B, so every module gets the same validation and
  run records, and replay once Track B step 1.4 provides it (Track A does not wait for it). Slider updates call the API; revisit only if measured latency is a
  problem.
- Learning material goes into the existing lab guides (a "Foundations" part in
  `docs/LEARNING_GUIDE.md` and `docs/ECONOMY_LEARNING_GUIDE.md`).

## Sources
**Primary (read directly; copies supplied by the author, not committed to the repository):**
- International Baccalaureate Organization, *Diploma Programme Physics guide, first
  assessment 2025* (published February 2023, updated May 2023).
- International Baccalaureate Organization, *Diploma Programme Economics guide, first
  assessment 2024* (published February 2020, updated October 2022).

**Secondary (web search only, used for the cohort question and superseded where they
conflict with the primary sources):**
- Maths AA conventions for Q1-Q3 (quartile rules differ between hand methods and GDCs; σ,
  transformation rules): revision notes at https://www.revisiondojo.com/ib/ib-math-aa/sl-4-3-mean-median-mode-mean-of-grouped-data-standard-deviation-quartiles-iqr/notes
  (to be checked against the official *Mathematics: analysis and approaches guide*).
- Extended essay guide, first assessment 2027 (the only "first assessment 2027" IB document
  found): https://ibo.org/globalassets/new-structure/university-admission/pdfs/subject-guides/extended-essay-first-assessment-2027-guide-sbs.pdf
- IB subject briefs: https://ibo.org/globalassets/new-structure/programmes/dp/pdfs/sl-economics-en.pdf
  and https://ibo.org/globalassets/new-structure/programmes/dp/pdfs/hl-economics-en.pdf
- Economics review timing (third party): https://owltutors.co.uk/advice/ib/economics/syllabus/
