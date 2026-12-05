# IB Foundations P1: kinematics and motion graphs

## What was built
Something speeds up, slows down or turns back on a line, and the page draws where it is, how
fast it goes and how its speed changes, one graph under the other. The gradient of each graph is
the next one down; the area under each is the change in the one above. Then a projectile, whose
horizontal and vertical motions run separately. In proper terms: IB Physics A.1, the equations of
motion for uniform acceleration (suvat), motion graphs, and projectiles without fluid resistance;
fluid resistance only qualitatively (here a dashed drag path, beyond IB). Page
`/foundations/physics/kinematics`, endpoint `POST /api/v1/foundations/physics/kinematics/simulate`.

## What it shows, and how we know
| Claim | How it was checked | Label |
|---|---|---|
| v = u + at and s = ut + ½at² are computed correctly | exact `Fraction` arithmetic on a grid of u, a and T | Tested |
| v² = u² + 2as at every instant | exactly in fractions; per-run check KIN-SUVAT | Proved and Tested |
| The area under v-t is the displacement | per-run check KIN-AREA (trapezoids, exact for a straight line) | Proved and Observed |
| The gradient of s-t is the velocity | per-run check KIN-GRADIENT (central difference, exact for a parabola) | Proved and Observed |
| The projectile matches the main lab's exact solution at b = 0 | per-run check PROJ-ENGINE, worst 0.19 of its allowance on the test grid | Tested and Observed |
| 45° gives the longest level range; 30° and 60° tie | the model at 44°, 45°, 46°, 30° and 60° | Tested |
| A horizontal launch lands after √(2h/g) whatever its speed | 1 m/s and 50 m/s from 20 m give the identical time | Tested |

## One figure to reproduce
Default line motion (u = 4 m/s, a = −2 m/s², 5 s): the v-t line crosses zero at t = 2 s, where the
s-t parabola peaks at 4 m; at the end v = −6 m/s and s = −5 m, but 13 m were travelled.

## Two-minute demo
1. Open `/foundations/physics`, then kinematics. 2. Run the default and point at the turn: v = 0
where s peaks. 3. Read the area under v-t (−5 m) against the displacement. 4. Pick "off a cliff",
then change the speed: the time of flight stays 3.03 s. 5. Pick "with drag" to see the dashed,
shorter path. Checks that back it: KIN-AREA and PROJ-ENGINE in Validation.

## Three questions you should be able to answer
1. Why can the displacement be −5 m when the object travelled 13 m?
2. What does the area under a v-t graph mean, and why can it be negative?
3. Why does a projectile's horizontal velocity stay constant without air resistance?
