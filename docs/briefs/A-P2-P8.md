# Track A, P2, P4 and P6-P8: the rest of the physics pages (IB Foundations)

## What was built
Seven pages that each answer one question: will a block slide (A.2), where energy goes (A.3), which
notes a string or pipe can play (C.4), how motion changes a wave (C.5), why a temperature stops rising
(B.1), what squeezing or heating does to a gas (B.3), and how resistors share current and voltage
(B.5). Each has a moving picture drawn from the numbers of the run.

## What it shows, and how we know
| Claim | How it was checked | Label |
|---|---|---|
| A block slips when tan θ = μs, whatever its mass | algebra; a run at exactly that angle; random pushes either side | Proved, Tested |
| Without resistance the speed at the bottom depends only on the height | energy conservation; three track shapes | Proved, Tested |
| With resistance, where a ride stops on a curved track | SciPy's integrator and root finder, to 1e-8 | Numerical approximation, Tested |
| A closed pipe has only odd harmonics | the wave drawn from the run is level at the open end | Proved, Tested |
| A moving source and a moving listener give different notes | two crests timed one by one, on every run | Proved, Tested |
| The IB's Δλ/λ ≈ v/c drifts from the exact formula at high speed | both are shown | Approximation, labelled |
| Currents and voltages in each circuit | Kirchhoff's equations solved by a linear solver | Tested |
| Real slopes, strings and gases behave this way | not tested | Not claimed |

## One figure to reproduce
The Doppler page with the default source: 10 waves sent and 10 met (548/500 × 10 = 10.97, just short of the 11th), with the gaps in front of the
source shorter than those behind it.

## Two-minute demo
1. Open `/foundations/physics/slope`, run, then lower the angle to 20° and run again: the block stays.
2. Open Energy and set the resistive force to 6 N: the ball stops on the hill and would roll back.
3. Open Circuits: the charge in R₂ moves twice as fast as in R₃, and together they carry what R₁ does.

## Three questions you should be able to answer
1. Why is friction on a block at rest usually less than μs·N?
2. Where does the energy go while ice melts, if not into temperature?
3. Why does a listener who moves hear a different note from one whose source moves equally fast?
