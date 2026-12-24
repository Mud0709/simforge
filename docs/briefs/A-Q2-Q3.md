# Track A, Q2 and Q3: correlation and regression, binomial and normal (IB Foundations)

## What was built
Two pages. One asks whether one thing can predict another (Maths AA 4.4, 4.10) and shows a line turning
until the squares on its misses are smallest. The other asks how many tries it takes for luck to even
out (4.8, 4.9, 4.12) and shows random tries piling up into the shape the formula expects.

## What it shows, and how we know
| Claim | How it was checked | Label |
|---|---|---|
| r and both lines | exact fractions; hand values; Anscombe's published sets; NumPy and `statistics` | Proved, Tested |
| No other line has a smaller total of squares | algebra; 500 other lines | Proved, Tested |
| Binomial and normal chances | exact fractions with `math.comb`; direct integration | Tested, to rounding |
| The share is in the band at least 95% of the time, at any one number of tries | exact binomial law; 1000 seeds | Proved, Tested |
| The tries follow the distribution | statistical checks on every run, false alarms about 1 in 10⁶ | Statistical evidence |
| "Well" or "roughly" for a size of r | none: a rule of thumb | Convention |
| That one thing causes the other | not tested | Not claimed |

## One figure to reproduce
Correlation page, starting data: r = 0.809. Change the last y from 70 to 20 and r becomes −0.0805.

## Two-minute demo
1. Open `/foundations/quant/correlation` and run. Watch the total of the squares fall to its lowest value.
2. Set "The value you know" to 20: the answer warns that the data stop at 8.
3. Open `/foundations/quant/distributions` with 10 tries, then 10,000, and compare the two shapes.

## Three questions you should be able to answer
1. Why are there two regression lines, and which one predicts x?
2. Why do four times as many tries only halve the gap?
3. Why can a statistical check never prove that the random numbers are right?
