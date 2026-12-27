Last updated: 2026-12-27, batch D of the complete review, on `fix/settings-and-layout`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
#117 (`fix/misleading-results`) is merged. Merge, each once its CI is green: #119 (`fix/exam-diagrams`), #118
(`feature/targets-and-links`), then #120 (`fix/settings-and-layout`), which contains both. Batches E (accessibility) and F of the review wait. #111 to #115 are merged.

## Open decisions
- **Learning log:** the `DRAFT` entries wait for the author to read them.
- **axe-core in CI:** the audit was run by hand; running it on every PR needs a new developer
  dependency.
- **Bug fixes (choices made, 2026-12-22):** a price that changes more than 1e12-fold in one
  period is refused by all three backtest endpoints; a drag rate above 0 but below 1e-200 1/s is
  refused with "use 0"; forward fill leaves gaps after an invalid cell missing; a robust error
  that is 0 to rounding is shown as undefined, not as p near 0.
- **Discs (decided 2026-12-23):** resting rule built as v1.1.0; stored v1.0.0 disc runs open but
  can't be rerun. Open: a heavy disc squeezing a much lighter one still reaches the event cap.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs); the ruleset
  without required checks is unchanged; the gas page's default run takes about
  7 s on a cloud machine (it was 13 s) and longer on the public site.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates); a
  production build (`next build`, `next start`) runs the suite far faster than `next dev`.

## On `fix/settings-and-layout`: layout and not losing work (2026-12-27)
- **Settings:** no box of their own to scroll, Run and Reset under them, one lesson setting at a time on a phone (decision 48).
- **Coming back:** Back, Forward and reload restore a page's last run; a link starts it afresh. Named runs outlive unnamed ones.
- **Files:** graphs save light and large under their title; results files say each number's meaning and unit.
- **Finding pages:** IB Physics and Economics are grouped by theme or unit, also in the menu. The guide has a new picture.
- **Changes in words:** switches, choices and method lists are named instead of "one setting".

## On `feature/targets-and-links`: targets, links and measuring (2026-12-27)
- **Targets:** 15 on projectile, IB kinematics, circuits, market and π collisions (`lib/targets/`); a test proves each reachable.
- **Links:** `?setup=` fills in a page's settings in any browser, `?target=` opens a target (decision 47).
- **Measure it, then graph it:** simulated pendulum and spring readings go to the graphing page (`lib/measure/`).
- **Not built:** targets on other pages; links for Quant pages that need a table.

## On `fix/misleading-results`: faults from the complete review (2026-12-27, #117, merged)
- **Marking and typing:** practice answers are marked strictly (`lib/practice`, a `margin` where a common mistake lands
  within 1%); a setting that adjusts another waits for the whole number (`KitLab`).
- **Graphs:** energy drift draws every method; long oscillator runs ask for enough points; orbits show each closest approach;
  collisions have a graph each for momentum and kinetic energy; phase error counts whole turns (orbit integrators v1.2.0).
- **Words:** answers no longer say more than the run shows (GDP, saving, fits, out-of-sample tests, heavy damping).
- `e2e/complete-review.spec.ts` has a browser test for the worst ones. Its first test types key by key: `fill()` can't catch
  faults that happen while typing.

## On `fix/exam-diagrams`: diagrams and wording that the exam asks for (2026-12-27)
- Curve names and dotted guides on the IB economics graphs, the policy line on externalities, SRAS after wages settle, and
  the diagram right under the answer. Price axes frame the market when demand is very inelastic.
- Contractionary and expansionary policy are named; fixed exchange rates are no longer marked HL; orbital speed, largest SHM
  speed and Doppler calculations are; Lenz's law is about the change in flux.

## Before it: the missing IB topics (2026-12-25)
- **Economics and maths:** fiscal policy (E13, 3.6), market power (E14, 2.11 HL), inverse normal (Q7), refraction (P18, C.3).
- **Climate, the atom and stars:** greenhouse effect (P19, B.2), energy levels and gold foil (P20, P21, E.1), fission
  (P22, E.4), fusion and stars (P23, E.5).
- **HL-only physics:** rotation (P24, A.4), relativity (P25, A.5), thermodynamics (P26, B.4), induction (P27, D.4), quantum
  physics (P28, E.2). Every IB Physics subtopic has a page now.
- **Not built:** payoff matrices for oligopoly (2.11), supply-side policy (3.7), and what each module lists in
  `docs/IB_FOUNDATIONS.md`.
- Each set had a fresh independent review; its findings are fixed on its branch.

## Learning handoff
- **What it is:** goals to reach, links that carry settings, and readings to graph, on top of the models already there.
- **Key concept:** an inverse problem gives the result and asks for the settings; it can have more than one answer.
- **Trade-off:** a link needs no server or account, but anyone can write one, so the page checks it like typed input.
