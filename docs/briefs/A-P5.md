# IB Foundations P5: simple harmonic motion

## What was built
A mass on a spring, or a pendulum, swings back and forth, and the page shows why the time for a
swing does not depend on how big the swing is: the pull back to the middle grows in step with the
distance. In proper terms: IB Physics C.1, a = −ω²x, ω = √(k/m) or √(g/l), T = 2π/ω (SL); the phase
angle, x = x₀ sin(ωt + φ), v = ±ω√(x₀² − x²) and the energies ½mω²x² and ½mω²x₀² (HL). The pendulum
also shows its exact period (beyond IB). Page `/foundations/physics/shm`, endpoint
`POST /api/v1/foundations/physics/shm/simulate`.

## What it shows, and how we know
| Claim | How it was checked | Label |
|---|---|---|
| x, v and a are computed correctly | the same formulas in 50-digit `decimal` over a wide grid of x₀, ω and φ | Tested |
| The period does not depend on the amplitude; 4k halves it | the model at x₀ = 0.01 and 1.5 m gives the identical T; k = 80 gives T/2 | Tested |
| Ek + Ep stays equal to ½mω²x₀² | per-run check SHM-ENERGY at 161 times, worst 0.19 of its allowance | Proved and Observed |
| The main lab's oscillator engine moves the same way | per-run check SHM-ENGINE, worst 0.008 of the 2.3 threshold | Tested and Observed |
| The small-angle period is too short, by 0.19% at 10° and 6.8% at 60° | the AGM period against SciPy's elliptic integral and tabulated factors | Tested |
| The exact period describes the real pendulum | per-run check SHM-PENDULUM-EXACT: a direct integration of θ'' = −(g/l) sin θ | Tested |

## One figure to reproduce
Default spring (0.5 kg, 20 N/m, x₀ = 0.1 m): the a against x chart is a straight line through the
origin with gradient −ω² = −40 s⁻², and T = 0.993 s.

## Two-minute demo
1. Open `/foundations/physics`, then SHM. 2. Run the default spring and point at the straight
a-x line and the energy chart: kinetic and potential trade, the total stays flat. 3. Run "stiffer
spring": the period halves. 4. Run "pendulum large angle": the SHM period is 2.006 s, the real one
2.153 s. The checks that back it: SHM-ENERGY and SHM-PENDULUM-EXACT in Validation.

## Three questions you should be able to answer
1. Why does a bigger swing not take longer, for an ideal spring?
2. Where in the motion is the speed largest, and where is the acceleration largest?
3. Why does the pendulum formula T = 2π√(l/g) get worse at large angles?
