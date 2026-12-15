# IB Foundations E8: the Lorenz curve and the Gini coefficient

## What was built
Line every household up from poorest to richest and ask: what share of all income do the
poorest fifth hold, the poorest two fifths, and so on? Plot those running shares and you get a
curve that sags below the diagonal; the more it sags, the more unequal the incomes. Then a flat
income tax whose revenue is handed back in equal amounts. In proper terms: IB Economics 3.4, the
Lorenz curve, the line of perfect equality and the Gini coefficient (A/(A + B)), with HL average
and marginal tax rates; calculating the Gini is an extension. Page
`/foundations/economy/inequality`, endpoint `POST /api/v1/foundations/economy/inequality/simulate`.

## What it shows, and how we know
| Claim | How it was checked | Label |
|---|---|---|
| The trapezium Gini is computed correctly | exact `Fraction` arithmetic on 200 random share lists | Tested |
| Trapezium G equals the mean-absolute-difference G | algebra; per-run check C1 | Proved and Tested |
| After the policy G′ = G(1 − t)/(1 − t + s·t) | algebra; exact fractions; per-run check C2 | Proved and Tested |
| A proportional tax alone leaves G unchanged | s = 0 case of C2; test | Proved and Tested |
| All income in the top group gives 1 − 1/n | hand value for n = 2..20 | Tested |
| The grouped G is a lower bound | convexity; 100 people grouped into 5, 10, 20 | Proved and Tested |

## One figure to reproduce
Shares 6, 11, 16, 22, 45: G = 1 − 3.22/5 = 0.356. With t = 0.2 and s = 1: G′ = 0.2848, and the
poorest group pays 1.2, receives 4, a net rate of −46.7 %.

## Two-minute demo
1. Open `/foundations/economy`, then the Lorenz curve lab. 2. Run the defaults: point at the
shaded area A and G = 0.356. 3. Set "Share of revenue returned" to 0 and run: G stays 0.356, as
a proportional tax alone changes no shares. 4. Set it back to 1: G falls to 0.285 and the poorest
group's net rate is −46.7 %. 5. Pick "made up deciles" to see finer groups. Checks that back it:
C1 and C2 in Validation.

## Three questions you should be able to answer
1. Why does a 20 % flat tax on its own leave the Gini unchanged?
2. Why can a grouped Gini never reach 1, and why does it understate inequality?
3. What is the difference between a group's average tax rate and its net rate here?
