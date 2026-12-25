# SimForge

**Interactive simulation and quantitative research, built so the results can be checked.**

Every SimForge model states its assumptions and units, validates its inputs, records how
each run was produced, and is tested against analytical results wherever they exist.

![Projectile page: settings, the cannon with its angle, height and range, the path and the key numbers](docs/images/projectile-lab.png)

| Module | Status | Scope |
|---|---|---|
| **Physics Lab** | Projectile models (linear and quadratic drag), integrator convergence studies (projectile and oscillator), simple, damped and driven oscillators, collisions on a line, discs in a box, two-body orbits, a long-run integrator comparison and a kinetic-theory gas of hard discs | Motion, collisions, energy transfer, orbital mechanics. Numerical results compared with theory. |
| **Economy Lab** | Solow growth model with a savings-policy experiment; Keynesian dynamic multiplier with fiscal and demand shocks; AD-AS in the short and long run with demand, fiscal, monetary and cost-push shocks; a backward-looking three-equation New Keynesian model (IS curve, Phillips curve, Taylor rule) with Okun's law | Growth, then interest rates, taxes, spending and supply shocks, and their effect on inflation, output and unemployment. |
| **Quant Research Lab** | CSV import and dataset profile | Data import and exploration, then regression, hypothesis tests, time series, backtesting and overfitting checks. |

## What works today

The projectile model (2-D motion under gravity with linear drag `F = −bv`) solves each problem
**twice**: once with the exact closed-form solution and once with an adaptive Runge-Kutta
integrator (SciPy `solve_ivp`). It then reports how far apart the two are:

- error in flight time, range, maximum height and impact speed;
- maximum position error at the solver's own steps;
- an energy-balance residual (`KE + PE + work against drag` should be constant), an
  invariant the solver is never told about.

With default settings the two agree to about 1e-11 m.

New here? The app's own guide (`/guide`) shows what is on a page and where every simulator is.
`/faq` answers common questions and `/about` says how the numbers are checked.

Every model page has the same layout: settings on the left; on the right the moving picture, one
graph at a time behind tabs, and the key numbers with a sentence about what your last change did.
Each page asks one question and opens on a real run that answers it. Change a setting and you can
guess what will happen before you press Run.
"Full results, checks and assumptions" unfolds the rest, including **Validation**: the comparison
with the exact solution (or, for the integrator study, the pre-declared fit rule and every run's
inclusion decision). A failed check or an early stop is always said beside the key numbers.

**Best launch angle** (`/physics/projectile/best-angle`). Sweep the launch angle from 0° to 90° and
find the angle that throws furthest. Without drag, from ground level, that's 45°. Drag pulls it
lower: about 30° for the default `b = 1 kg/s`. The result is compared with the closed-form
vacuum optimum.

**Quadratic drag** (`/physics/projectile/quadratic-drag`). Air resistance that grows with the
square of the speed, `F = −c|v|v`, closer to what a thrown ball feels. A 2-D flight with this
drag has no exact formula, so the adaptive solver's answer is checked in other ways on every
run: against the exact solution for a throw straight up (`tan` on the way up, `tanh` on the
way down), the drag-free limit, the terminal speed `√(mg/c)`, the energy balance and a
lesser-known conserved quantity of the motion (the hodograph invariant), plus two proved
bounds. The page shows the trajectory beside the drag-free one, speed against time with the
terminal speed, and the energy budget. It is a separate model from the linear one, so every
run saved before it replays exactly as before.

**Best angle with quadratic drag** (`/physics/projectile/quadratic-drag/best-angle`). There is no formula for any range, so every point of the curve is a full
quadratic-drag simulation (about 100 per sweep), and the best angle is found by refining the
best grid point with a Brent search. It is reported with an accuracy *estimate* (for example
"42.98° ± 0.002° (estimate)" at the defaults), beside the exact drag-free curve and optimum,
and every check of every run is summarised under Validation. A work budget (300 000 solver
evaluations per sweep) keeps one request from running for minutes; for weak drag the result is
checked against a hand-derived formula, θ* ≈ 45° − 6.02°·(v₀/v_t)².

**Oscillators** (`/physics/oscillator`). A mass on a spring, with optional damping and a
sinusoidal drive. Three presets (Simple, Damped, Driven) fill the form; the page shows the
displacement against the exact solution (with the decay envelope when there is one), the energy
budget and, for a driven run, the resonance curve. Every quantity is labelled numerical, exact
or formula, and quantities that do not exist for a case (no Q without damping, no steady state
without a drive) are shown as absent, never as 0. Runs the page cannot do accurately or in time
are refused with the number to change.

**Collisions on a line** (`/physics/collisions`, `POST
/api/v1/physics/collisions/line/simulate`). Up to four blocks on a frictionless line, with
optional walls and a coefficient of restitution for the blocks and one for the walls. There is no
time step: each block moves in a straight line until the next collision, whose time comes from the
gap and the closing speed. Presets include equal masses, Newton's cradle (with gaps), an inelastic
pair, Galperin's π billiard (31 collisions at 1 : 100, 314 at 1 : 10⁴) and a three-block run that
looks like inelastic collapse (a labelled heuristic). The page shows the table of collisions, a
position-time diagram, momentum and kinetic energy, an animation, and checks that momentum and
energy balance against the wall impulses and the ΔKE of each collision.

**Discs in a box** (the second view of `/physics/collisions`, `POST
/api/v1/physics/collisions/discs/simulate`). Up to eight smooth discs in a rectangular box, with
one coefficient of restitution between discs (at least 0.01) and one at the walls. Each collision
time is the root of a quadratic (computed in a numerically stable form), and a collision pushes
only along the line joining the centres. Presets include the 90° rule (equal elastic discs leave
at right angles), a head-on pair that matches the line view, a wall bounce, an inelastic
off-centre hit, a break of a small triangle and eight discs as a preview of a gas. The page shows
the paths of the centres, momentum and kinetic energy, an animation, the table of collisions and
checks of momentum, energy, overlap and angular momentum.

**Two-body orbits** (`/physics/orbits`, `POST /api/v1/physics/orbits/two-body/simulate`). Two
point masses under their mutual gravity on a bound orbit (eccentricity up to 0.99), given as the
position and velocity of one seen from the other. The position at any time comes from Kepler's
equation, solved by Newton's method inside a bracket, so the motion is exact with no time step.
Presets: the Earth and the Sun, the Earth and the Moon, a space station in low Earth orbit,
Halley's comet and an equal-mass binary star. The page shows the orbit's elements, both bodies'
paths about their centre of mass, the separation, the kinetic and potential energy, the areal
velocity (flat: Kepler's second law), an animation and checks of energy, angular momentum, the
Laplace-Runge-Lenz vector and Kepler's equation.

**Long-run integrator comparison** (`/physics/orbits/integrators`, `POST
/api/v1/physics/orbits/integrators/simulate`). Euler, RK4, symplectic Euler and velocity Verlet step
the same bound orbit (eccentricity up to 0.9, up to 200 orbits, 8 to 20,000 steps per orbit) and are
compared with the exact orbit of the page above. The page shows the energy, angular-momentum and phase
errors against orbit number, the last orbit against the exact ellipse, fitted growth slopes (labelled
observed) and the reason a run stopped early (the orbit escaped). Presets: the Earth and the Sun, an
equal-mass binary and a comet-like e = 0.7 orbit.

**Four pages built round a moving picture.** *Pendulum* (`/physics/pendulum`): a real swing of up to
179° beside the small-swing formula, and how the period grows with the angle. *Charge in a magnetic
field* (`/physics/charged-particle`): the circle, the force that bends it, and the same particle at
twice the speed. *Collisions that count π* (`/physics/collisions/pi`): 3, 31, 314, 3,141 and 31,415
collisions, counted one by one. *Two kinds of drag* (`/physics/projectile/drag-comparison`): one
throw with no air, drag that grows with speed and drag that grows with speed squared.

**Three stars on one path** (`/physics/three-body`, `POST /api/v1/physics/three-body/figure-eight/simulate`).
Three equal stars follow each other round one figure eight. Move one star or change its mass and the
eight turns, or falls apart. A run stops where two solutions of different accuracy no longer agree.
The two projectile pages (linear and quadratic drag) also take a steady wind.

**Kinetic-theory gas** (`/physics/gas`, `POST /api/v1/physics/kinetic/gas/simulate`). Up to 200
smooth, perfectly elastic discs (one or two species, one radius) in a box, in SI units, run for
many collisions by an event-driven engine. The page shows each species' speed histogram against the
exact law for N discs and the 2-D Maxwell-Boltzmann law, the compressibility factor Z from the wall
impulses beside two approximate references (the virial series and Henderson's equation), the
temperature per time block and an animation. Each run checks energy, overlaps and every
collision's momentum, tests the speeds (Kolmogorov-Smirnov, α = 0.001) and, for two species,
equipartition. Presets: a dilute argon-like gas, a dense fluid, a helium-argon mixture and an
all-same-speed start.

**IB Foundations: momentum and collisions** (`/foundations/physics/collisions`,
`POST /api/v1/foundations/physics/collisions/simulate`). The first module of the IB-aligned
Foundations area (`/foundations`), kept apart from the main labs. Two bodies collide on a line
(elastic, inelastic or perfectly inelastic, through the coefficient of restitution, an
extension), push apart in an explosion, or collide in a plane (HL: v₁ given, v₂ from momentum in
each component). The page shows momentum and kinetic-energy bars before and after, a force-time
graph whose area is the impulse, the moving bodies in one or two dimensions, marks each result
as IB syllabus, extension or modelling choice, and checks momentum, Newton's third law, the energy
bookkeeping and agreement with the 4.1 collision engine.

**IB Foundations: gravitational fields and circular orbits** (`/foundations/physics/gravity`,
`POST /api/v1/foundations/physics/gravity/simulate`). A small body on a circular orbit round a
planet or star: field strength, orbital speed, period and Kepler's third law as a straight line
(SL), then the potential, the energies and the escape speed (HL), each marked SL or HL; or the
field and potential on the line between two bodies, with the null point and a map of the field
lines (SL) and equipotentials (HL). The orbit is animated
with the 4.3 two-body engine, which also checks the textbook period.

**IB Foundations: simple harmonic motion** (`/foundations/physics/shm`,
`POST /api/v1/foundations/physics/shm/simulate`). A mass on a spring or a simple pendulum: x, v
and a against time, a = −ω²x as a straight line, v against x and the energy trade (HL), with the
phase angle; each result marked SL, HL or beyond IB. The pendulum shows its small-angle period
beside the exact one. The main lab's oscillator engine animates the motion and checks it.

**IB Foundations: radioactive decay as a random process** (`/foundations/physics/decay`,
`POST /api/v1/foundations/physics/decay/simulate`; IB Physics E.3). Many seeded random runs of
the same sample beside the expected curve N₀·2^(−t/T½) and the exact binomial band, the mean
activity over each step, and the half-life estimated from the random data three ways (reading
the graph, the mean of runs, the AHL ln N gradient), with statistical checks labelled as such.

**IB Foundations: uncertainties and graphs with error bars** (`/foundations/physics/uncertainty`
and `/foundations/physics/graphing`; IB Physics Tool 3). The IB propagation rule step by step
beside the true worst case and a seeded random sample of the typical spread; and data with error
bars, with the exact maximum- and minimum-gradient lines through every bar, Δm and Δc, and a labelled
by-eye fallback when no straight line fits.

**IB Foundations: kinematics and motion graphs** (`/foundations/physics/kinematics`,
`POST /api/v1/foundations/physics/kinematics/simulate`). Constant acceleration on a line, with the
s-t, v-t and a-t graphs, a moving trolley tied to them, and read-outs of the area under v-t and the gradient of s-t; or a
projectile without air resistance, its velocity components and an animation, with an optional
drag path (beyond IB) from the main lab's projectile solution.

**Simulated resonance curve** (`/physics/oscillator/resonance`,
`POST /api/v1/physics/oscillator/resonance-sweep`). Drive a damped spring at each frequency in a
range, wait out the transient, and read the steady amplitude and phase lag with a lock-in; the
points sit over the exact formula, the peak is refined and reported with an accuracy *estimate*
beside the exact resonance frequency, and the checks (proved bounds given the measured error,
an observed peak check) are listed in a checks
table under the result. A work budget and a cycle limit refuse
sweeps that would run too long, naming what to change.

**Animation** (every page whose model moves). A run plays once when you press Run; play, pause,
step and scrub through it: a marker moves along the flight or the spring, and a dot follows on the
graph, beside a hollow marker for the exact (or drag-free) reference. Each frame shows one *computed* sample, held
until the next one (no frame between samples is invented). The playback rate is shown, "real time"
is labelled approximate, an under-resolved spring run is warned about, and Play is switched off
when the device asks for reduced motion (the slider and step buttons still work).

**Integrator convergence study** (`/physics/projectile/integrators`). Forward Euler, classical
RK4 and velocity Verlet, written from scratch, solve the same problem over a range of fixed
time steps. A log-log plot shows the error falling as hᵖ. Orders are fitted only over step
sizes that pass a pre-declared rule (stable, asymptotic, above round-off). Observed orders on
the default case: 1.009, 4.027 and 2.000, against theoretical 1, 4 and 2.

**Oscillator methods study** (`/physics/oscillator/integrators`, `POST
/api/v1/physics/oscillator/integrators`). Euler, RK4, symplectic Euler and velocity Verlet on an
undamped spring, with orders fitted over one period and the energy followed over up to 1000
periods. Euler gains energy exactly as 1 + θ² per step; the symplectic methods keep a conserved
"shadow" energy, so their true energy stays in a proved bounded band. Observed orders on the
default case: 1.013, 4.000, 1.014 and 2.000. The projectile study above now also measures how
well each method places the landing between two steps, and the three projectile pages show
per-run checks.

**Solow growth model** (`/economy/solow`, the first Economy Lab model). Capital
accumulation in discrete annual time with Cobb-Douglas production and growing labour and
technology. Change the savings rate in a chosen year and compare the scenario with the
baseline: capital and consumption per effective worker, output per actual worker, steady
states, the golden-rule savings rate (α) and the speed of convergence. Each run reports
its own numerical checks.

![Solow page: settings, capital and consumption paths, and the key numbers](docs/images/solow-lab.png)

**Keynesian multiplier** (`/economy/multiplier`, `POST /api/v1/economy/multiplier/simulate`). A
dynamic multiplier in discrete time: households spend out of last period's income, with a
marginal propensity to consume, an income tax rate and an import propensity. Add up to four
shocks (government spending, a lump-sum tax, private demand), see output with and without them
round by round, the budget balance and the long-run multiplier 1/(MPS + MPT + MPM). The page
shows its equations and labels every number as illustrative model output; each run reports its
own checks.

**AD-AS, short and long run** (`/economy/ad-as`, `POST /api/v1/economy/ad-as/simulate`).
Aggregate demand against short-run aggregate supply, with firms expecting last period's price
level, and long-run supply at potential output. Add up to four shocks (demand, fiscal,
monetary, cost-push), see output and prices with and without them, inflation, the AD-AS
diagram and the long-run price change; money is neutral in the long run under these
assumptions. The page shows its equations and assumptions and labels every number as
illustrative model output; each run reports its own checks.

**Three-equation New Keynesian model** (`/economy/nk3`, `POST /api/v1/economy/nk3/simulate`).
An IS curve (demand answers last period's real interest rate), a Phillips curve with firms
expecting last period's inflation, and a Taylor rule for the central bank, with unemployment from
Okun's law. Add up to four shocks (demand, fiscal, monetary, cost-push), see the output,
inflation, real-rate and unemployment gaps, the eigenvalues that decide whether the economy
returns to its target, and the steady-state inflation gap that a fixed neutral rate leaves after a
permanent demand shift. A parameter set whose policy rule would make the oscillation grow is
refused, with both sides of the stability condition. The page shows its equations and
assumptions, the stability triangle, and labels every number as illustrative model output; each
run reports its own checks.
**Impulse responses** (`/economy/nk3/impulse-responses`) picks one shock from a library of 11 (demand,
fiscal, monetary and cost-push; one-off, persistent or permanent) and traces the response to a
unit shock (`POST /api/v1/economy/nk3/impulse-responses/simulate`): its peak, half-life (measured
and asymptotic), cumulative response, and the sacrifice ratio, which equals `1/κ` wherever the
Phillips curve's telescoping argument applies.
**Schools of thought** (`/economy/nk3/schools`) runs one library shock under three fixed, stylised parameter
sets labelled Keynesian, Monetarist and New Classical (`POST /api/v1/economy/nk3/schools/simulate`),
side by side. The sets share one policy rule and differ only in `a` and `κ`; each states what it
assumes, and the page frames them as "what follows if you assume this", never as a verdict.
**Monte Carlo** (`/economy/nk3/monte-carlo`) drives the same model with 1-4 random AR(1) shocks over up to 20,000
paths (`POST /api/v1/economy/nk3/monte-carlo/simulate`). The seed is an input, so a run can be
repeated exactly. Fan charts show the sample median with 50 % and 90 % bands, next to the exact
90 % band from the model's variance. Three statistical checks test the final period against the
exact mean, variance and coverage.
**Sensitivity** (`/economy/nk3/sensitivity`) asks which parameter an outcome leans on
(`POST /api/v1/economy/nk3/sensitivity/simulate`). A tornado chart moves each parameter by ±δ
with the others fixed, and a sweep moves one parameter across a range, showing unstable or
undefined points as gaps. Closed forms (for example the spectral radius and its best κ) sit beside
the computed values.

**IB Foundations: market equilibrium and elasticity** (`/foundations/economy/market`, `POST
/api/v1/foundations/economy/market/simulate`; Track A, IB Economics 2.1-2.3 and 2.5-2.6). Straight-line
demand and supply: shift either curve, read the equilibrium before and after, set a price to see
the shortage or surplus, and measure consumer and producer surplus (shaded), PED (the IB formula, its
reverse and the midpoint form), total revenue, YED and PES. Every number is a closed form; the
equations are a modelling choice, labelled as such.

**IB Foundations: Lorenz curve and Gini coefficient** (`/foundations/economy/inequality`, `POST
/api/v1/foundations/economy/inequality/simulate`; Track A, IB Economics 3.4). Enter the income of
each quintile or decile and see the Lorenz curve and the grouped Gini (a stated lower bound),
then add a proportional tax, or one with bands, and an equal lump-sum transfer: each group's average, net and
marginal rates, and the Gini after. Presets are made-up and say so.

**IB Foundations: taxes, subsidies and price controls** (`/foundations/economy/intervention`,
`POST /api/v1/foundations/economy/intervention/simulate`; Track A, IB Economics 2.7). On the same
straight-line market: a specific tax or subsidy (levied on buyers or sellers, with the same
result), a percentage tax, a maximum price, a minimum price with the government buying the
surplus, or a minimum wage. Shows the
prices buyers pay and sellers keep, quantities, consumer and producer surplus, government
revenue or spending, the deadweight loss and who bears a tax, all as closed forms.

**IB Foundations: five more economics topics** (Track A). Externalities
(`/foundations/economy/externalities`, 2.8), the AD-AS diagram (`.../ad-as`, 3.2), exchange rates
(`.../exchange-rate`, 4.5), trade and protection (`.../trade`, 4.1-4.2) and measuring GDP and inflation
(`.../gdp`, 3.1 and 3.3). Each page asks one question and answers it in words with every run. All
numbers are closed forms for made-up straight lines.

**IB Foundations: seven more physics topics** (Track A). Forces on a slope (`/foundations/physics/slope`,
A.2), work, energy and power (`.../energy`, A.3), standing waves (`.../standing-waves`, C.4), the
Doppler effect (`.../doppler`, C.5), heating and changes of phase (`.../heating`, B.1), the gas laws
(`.../gas-laws`, B.3) and circuits (`.../circuits`, B.5). Each has a moving picture drawn from the run.

**IB Foundations: waves, monetary policy and conditional probability** (Track A). Travelling waves
(`/foundations/physics/waves`, C.2), two-source interference of light or sound (`.../interference`, C.3),
monetary policy (`/foundations/economy/monetary-policy`, 3.5) and conditional probability with Bayes'
theorem (`/foundations/quant/probability`, AA 4.6, 4.11 and 4.13).

**IB Foundations: springs, fluids, resistance and decay chains** (Track A). Springs
(`/foundations/physics/springs`, A.2 and A.3), a ball falling through a fluid (`.../fluid`, A.2), the resistance
of wires and sensors (`.../resistance`, B.5), and background count and decay chains (`.../background`, E.3). The
energy page also draws a motor's Sankey diagram.

**IB Foundations: electric fields** (Track A). Two charges with their field lines, the force between them and the
place without a field (`/foundations/physics/charges`, D.2), and an electron, proton or alpha particle between charged
plates, with a magnetic field that can keep it straight (`/foundations/physics/deflection`, D.3).

**IB Foundations: shared resources, the Phillips curve, expected value and sampling** (Track A). A shared fishing
ground with licences or a tax (`/foundations/economy/commons`, 2.8), inflation against unemployment in the short
and long run (`/foundations/economy/phillips`, 3.3 HL), a wheel of fortune and its fair price
(`/foundations/quant/expected-value`, AA 4.7) and five ways to sample a school (`/foundations/quant/sampling`, AA 4.1).

**IB Foundations: fiscal policy, market power, the inverse normal and refraction** (Track A). A government that spends
or taxes its way towards full employment (`/foundations/economy/fiscal-policy`, 3.6), a monopoly beside firms with rivals
(`/foundations/economy/market-power`, 2.11 HL), working backwards from a probability
(`/foundations/quant/inverse-normal`, AA 4.9 and 4.12) and light at the edge of glass (`/foundations/physics/refraction`, C.3).

**IB Foundations: climate, the atom and stars** (Track A). Why Earth is 33 K warmer than sunlight alone would make it
(`/foundations/physics/greenhouse`, B.2), the colours of hydrogen (`/foundations/physics/energy-levels`, E.1), the bounce
that revealed the nucleus (`/foundations/physics/gold-foil`, E.1), a chain reaction held by control rods
(`/foundations/physics/fission`, E.4) and the size of a star that looks like a dot (`/foundations/physics/stars`, E.5).

**IB Foundations: the HL-only physics topics** (Track A). Why a ball beats a hoop down a slope
(`/foundations/physics/rotation`, A.4), why a fast traveller ages less (`/foundations/physics/relativity`, A.5), how much
heat can become work (`/foundations/physics/thermodynamics`, B.4), how motion makes a voltage
(`/foundations/physics/induction`, D.4) and three experiments on waves and particles (`/foundations/physics/quantum`, E.2).

**Dataset profile** (`/quant/datasets`, the first Quant Research Lab feature). Upload a CSV
file (UTF-8, at most 2 MiB and 50,000 rows) or use a bundled synthetic sample, and see what
is actually in it: row and column counts, inferred column types (with the reason for each,
and the option to override), missing values and how they were written, exact duplicate rows,
descriptive statistics for numeric, categorical and date columns, a preview and two charts.
Malformed files are rejected with row and line numbers, never repaired silently. The file
is used for that one request and not stored; saving a run to the experiment log (opt-in)
keeps only the file's SHA-256, its size, the settings (including any missing-value markers you
typed) and a few counts.

![Dataset profile page: file settings, a histogram of one column and the key numbers](docs/images/quant-lab.png)

**Cleaning recipes** (roadmap 5.1, `/quant/clean`). Build an ordered
list of named steps (drop duplicates, drop or fill missing values, carry the last value forward
after a date sort, keep rows in a range or by category, rename, retype, sort) and apply it to
the original file. A log shows the rows before and after and the cells changed by every step,
followed by the cleaned table's profile and exact accounting checks. The file is never edited
and the recipe is never stored: a saved run keeps only its SHA-256, and a replay asks for the
recipe again (copy it as JSON from the editor).

**Exploration** (roadmap 5.2, `/quant/explore`). Pick up to 8 numeric columns of the cleaned
table and an optional date column: a scatter matrix, a time plot per column with gaps shaded
(intervals over 1.5 × the median, a heuristic), and per column the profile's statistics plus
the lag-1 autocorrelation, computed in time order when a date column is chosen. Charts draw
every k-th complete row (stated on the page); statistics use every row. Checked against NIST
StRD certified values.

**Correlation** (roadmap 5.3, `/quant/correlation`). Pearson's r and Spearman's r_s for every
pair of 2-8 numeric columns, each pair over its own complete rows, with a two-sided p-value
(exact under bivariate normality for r; exact by enumeration for r_s up to 9 rows) and an
approximate 90, 95 or 99 % interval (Fisher's z). The page warns about many tests, dependence
in time-ordered rows and causation, and draws the scatter of any pair. A seeded simulation
(`/quant/correlation/coverage`) shows what "95 %" means: how often the interval contains
a known true correlation, beside the exact coverage for normal data and with heavy-tailed data
that breaks the assumption. Checked against NIST StRD Norris and exact arithmetic.

**Regression** (roadmap 5.4, `/quant/regression`). Least squares of one numeric column on 1-10
others, with classical standard errors (exact under the textbook assumptions) beside robust
HC3 ones (HC0-HC2 on request), R² and adjusted R², F, and folded diagnostics: residual and Q-Q
plots, leverage and Cook's distance, Breusch-Pagan, Jarque-Bera and, with a date column,
Durbin-Watson. A seeded simulation shows which slope interval keeps its "95 %" when the error
spread grows with x. Solved by QR with one refinement step, never the normal equations; checked
against all 11 NIST StRD linear regression files.

**Time series** (roadmap 5.5, `/quant/series`). One column in date order (missing values, rows
without a date and repeated dates are refused, never bridged): log, differences or returns, a
trailing rolling standard deviation (annualised for returns), the ACF and PACF with their bands,
Ljung-Box, ADF and KPSS side by side with a joint reading, and an STL decomposition when a period
is given. Checked against NIST's lag-1 autocorrelations, hand-worked examples, AR(1) theory,
statsmodels and seeded size and power simulations; three seeded samples (random-walk prices, an
AR(1) series, a monthly series with a season) come with it.

**Forecasting** (roadmap 5.6, `/quant/forecast`). Forecast a column a few steps ahead with four
simple baselines (the mean, the last value, the value one season ago, a straight-line drift) and an
AR(p) model whose order AIC can choose, each with 80 % and 95 % intervals (the log option gives
medians). Every method is refitted at up to 200 past origins using only the data before each, and
scored by MAE, RMSE and MASE against the naive forecast, labelled as evidence about this series
only. A seeded simulation checks how often the intervals catch the future, against exact
coverage where it is known. Checked against hand-worked fractions, statsmodels' AutoReg and
Ljung-Box, AR(1) theory and the no-look-ahead perturbation test.

**Backtesting** (roadmap 6.1, `/quant/backtest`). Replay one trading rule (buy and hold, a
moving-average crossover, momentum or mean reversion) on a price series, deciding at each close
with only the prices seen so far and trading at the next close, paying a cost per unit traded.
The metrics (return, volatility, Sharpe ratio, drawdown, turnover, the break-even cost) sit beside
buy-and-hold over the same days and are labelled point estimates. A test cuts the series after
every day and demands identical signals, and a deliberately leaky rule must fail it. Two new
samples carry a planted momentum edge (trends lasting weeks) and a planted mean-reversion edge.
**Out of sample** (`/quant/backtest/out-of-sample`, roadmap 6.2) tries a grid of settings, chooses on train periods
only (holdout or walk-forward) and judges the winners on the periods after, with in- and
out-of-sample Sharpe ratios side by side and labelled intervals (Lo, Mertens, stationary
bootstrap); `/quant/backtest/sharpe-coverage` simulates how often each interval keeps its promise.
**Overfitting** (`/quant/overfitting`, roadmaps 6.3-6.4) runs every setting of a rule on in- and
out-of-sample periods and draws both as heatmaps on one scale: how far the in-sample best decays,
whether the in-sample ranking survives, the best Sharpe ratio the same number of useless settings
would show on noise, a shuffle test that reruns the whole search on the returns in random order
(a valid test when returns are independent; its p-value is a Monte Carlo estimate), and the probabilistic and deflated Sharpe
ratios, each labelled by how it was obtained.

**IB Foundations: describing data the IB way** (`/foundations/quant/descriptive`, Track A,
Maths AA 4.2-4.3). Type a data set and get the mean, median, mode, quartiles, σ, the 1.5 × IQR
outliers, a box plot, a histogram and a cumulative frequency graph, with the IB conventions (medians of halves, σ dividing by n) beside
the interpolated quartiles and s that spreadsheets use, and the effect of y = a x + b. Values
are read as the decimals typed and every statistic is exact before it is rounded once.

**IB Foundations: correlation, and luck** (Track A). Correlation and regression
(`/foundations/quant/correlation`, Maths AA 4.4 and 4.10) turns a line until it fits your points best,
then predicts with it. Binomial and normal distributions (`/foundations/quant/distributions`, 4.8, 4.9
and 4.12) piles up as many as 100,000 random tries beside the exact chances.

**Experiment log and replay** (`/experiments`). Every saved run from all three labs, newest
first and filterable by lab, each under its page's name with a one-line result written by its model. Name a
run as you save it, or later here. Open one to see it on its page again, with its result worked out from the
stored inputs and checked against the original's fingerprint. Add a note, replay it, or delete it for good.
Saved runs record their inputs, versions, the git commit and a SHA-256 fingerprint of the
outputs. `POST /api/v1/experiments/{run_id}/replay` reruns one and says whether the same
answer came back: **identical** (bit for bit), **within tolerance** (each model declares how
far each stored value may move, and why) or **differs**. A dataset profile of an uploaded file
is replayed by sending the same file again; its SHA-256 is checked before it is read.

**One-page report.** Any result prints on one A4 page, or saves as a PDF from the browser's print window:
the question, the answer, a graph, the key numbers and the settings.

**Your own data on any Quant page.** Each page has a list of the built-in datasets and a button for a CSV file
of your own. It fills in the columns when there is one sensible choice, says which it took, and asks when
there isn't. The last result stays on screen until you run the page again.

**Comparison and export.** On any lab page, pin a run as the **reference run**, change the
inputs and run again: the charts draw the reference's curves faded under the new ones, and a
table lists the inputs that changed and how each summary value moved (absolute and relative
change, with no "significant" verdict). A saved reference stays in the address (`?ref=<run_id>`),
so a reload recomputes it from the experiment log, labelled "bit-identical" when its output
fingerprint matches the original's. The data behind each model's charts downloads as CSV (made in
your browser, numbers at full precision, units in the headers; the dataset profile exports
column statistics, never your rows), and every saved run's record downloads as versioned JSON
from the experiment log. The API routes are `POST /api/v1/experiments/{run_id}/outputs`
(recompute a stored run, never saved) and `GET /api/v1/experiments/{run_id}/export`.

Details, measured results and caveats are in [SCIENTIFIC_VALIDATION.md](SCIENTIFIC_VALIDATION.md).

**Learning guides.** [docs/LEARNING_GUIDE.md](docs/LEARNING_GUIDE.md) covers the Physics Lab
and the shared engineering; [docs/ECONOMY_LEARNING_GUIDE.md](docs/ECONOMY_LEARNING_GUIDE.md)
covers the Economy Lab; [docs/QUANT_LEARNING_GUIDE.md](docs/QUANT_LEARNING_GUIDE.md) covers
the Quant Research Lab.

## Quick start (macOS or Linux)

Prerequisites: [uv](https://docs.astral.sh/uv/) (`brew install uv`) and Node.js 20.9+
(`brew install node@22`). uv installs the right Python version automatically.

```bash
make setup     # install backend + frontend dependencies from lockfiles
make dev       # API on http://127.0.0.1:8000, app on http://localhost:3000
```

Then open http://localhost:3000. Interactive API docs are at http://127.0.0.1:8000/docs.

Without `make`, use `./scripts/setup.sh` and `./scripts/dev.sh`. In the cloud, open the repo
in GitHub Codespaces or any devcontainer host; `.devcontainer/` runs setup automatically.
In Claude Code cloud sessions, `.claude/hooks/session-start.sh` installs the dependencies at
startup the same way CI does; `.claude/skills/` holds the project's Claude Code skills
(sources in `.claude/skills/SOURCES.md`).

Configuration is optional. See [.env.example](.env.example); no secrets are required.

## Public site

`vercel.json` deploys the app to Vercel as one project: import the repository there and
keep the suggested settings. The public server stores no runs or files; each visitor's
saved runs stay in their own browser (ARCHITECTURE decision 37).

## Checks

```bash
make check     # everything CI runs, except end-to-end tests
make e2e       # also run Playwright tests (starts both servers)
```

| Layer | Tools |
|---|---|
| Backend | ruff (lint + format), mypy `--strict`, pytest with coverage |
| Contract | OpenAPI → TypeScript types regenerated and diffed |
| Frontend | ESLint, Prettier, `tsc`, Vitest + Testing Library, `next build` |
| End-to-end | Playwright: browser → Next.js → FastAPI → NumPy/SciPy → SQLite |

After changing a backend schema, run `make api-types` and commit the regenerated files.

## Project layout

```
backend/    FastAPI + NumPy/SciPy. Scientific code in src/simforge/<lab>/<model>/ is pure.
frontend/   Next.js + TypeScript + Plotly. API types generated from the backend schema.
scripts/    setup, dev and check scripts (CI runs the same steps)
```

Design decisions are explained in [ARCHITECTURE.md](ARCHITECTURE.md). The plan for all three
labs is in [ROADMAP.md](ROADMAP.md). An additional, IB-aligned **Foundations** track of simpler simulations
is planned alongside it, without changing that roadmap: see
[docs/IB_FOUNDATIONS.md](docs/IB_FOUNDATIONS.md).

## Engineering standards

- No approximation is presented as an exact result. Every number is labelled by how it was
  obtained.
- Inputs are validated at the boundary. Non-finite values are rejected.
- Tests use independent references (textbook formulas, limits, invariants, 50-digit
  evaluations), never the code's own output.
- Runs record their input hash and library versions so they can be reproduced.
