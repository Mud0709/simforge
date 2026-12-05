# IB Foundations P9: gravitational fields and circular orbits

## What was built
A small body circles a planet or star, and the page shows why the far planets are slow: the
field weakens with the square of the distance, so less pull is needed to keep a body turning.
In proper terms: IB Physics D.1, Newton's law of gravitation, g = GM/r², orbital speed and
period, Kepler's third law (SL); potential, potential energy, total orbital energy, escape speed
and g = −ΔV/Δr (HL); and the field and potential on the line joining two bodies, with the null
point. Page `/foundations/physics/gravity`, endpoint
`POST /api/v1/foundations/physics/gravity/simulate`.

## What it shows, and how we know
| Claim | How it was checked | Label |
|---|---|---|
| Every formula (g, F, v, T, V, energies, escape speed) is computed correctly | the same formula in 50-digit `decimal` on a grid of masses and radii, within 10⁻¹⁴ relative | Tested |
| T²/r³ is the same for every orbit round one body: 4π²/(GM) | per-run check GF-THIRD-LAW, worst ratio 0.103 of its allowance on the test grid | Proved and Observed |
| A geostationary orbit (r = 42 164 km) takes one sidereal day | hand-worked: 86 164.1 s, matched to 0.01% | Tested |
| The field is minus the gradient of the potential | per-run check GF-GRADIENT against the exact difference quotient GM/(r² − h²) | Proved and Tested |
| The total energy is −Ek and half of Ep | per-run check GF-ENERGY | Proved and Tested |
| The textbook period ignores the planet's own motion; the 4.3 engine does not | the engine's e and period match the vis-viva closed forms e = m/(M + m) | Proved and Tested |
| Between the Earth and the Moon the pulls cancel at 3.46 × 10⁸ m from the Earth | hand-worked x₀ = d/(1 + √(M₂/M₁)), and GF-NULL each run | Tested |

## One figure to reproduce
Default orbit (the space station, r = 6791 km): the T² against r³ line passes through the origin
and the orbit's marker sits on it; T = 5569.5 s, about 93 minutes.

## Two-minute demo
1. Open `/foundations/physics`, then the orbits module. 2. Run the space-station default: point
at v = 7.66 km/s and T ≈ 93 min. 3. Pick the geostationary preset: slower, higher, one day. 4.
Switch to "Field between two bodies" with the Earth-Moon preset and point at the null point,
much nearer the Moon. The checks that back it: GF-THIRD-LAW and GF-NULL in Validation.

## Three questions you should be able to answer
1. Moving to a higher orbit makes a satellite slower. Why does it still need energy?
2. Why is the gravitational potential negative everywhere, and what does "zero at infinity" mean?
3. Why is the null point between the Earth and the Moon much closer to the Moon?
