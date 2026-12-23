Last updated: 2026-12-23, every IB Foundations module built on a stack of four PRs
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge in this order, each once its CI is green: PR #75 (new interface), #77 (hosting), #79
(accessibility), #81 (starting pictures), then the IB stack: #78 (economics), #80 (physics), #85
(maths) and the PR of `feature/ib-foundations-gaps` (additions to the first IB pages). Each IB PR is
stacked on the one before it. GitHub CI is the full check (decision 2026-12-10). Known red: none.

Then PR for `feature/public-hosting` (built on #75): the Vercel setup, with saved runs kept in each
visitor's browser. PR #76 (Next.js 16.5.3), which the host needs, is merged.

## Open decisions
- **Maths syllabus labels:** the Maths AA references (Q1-Q3) come from secondary sources, not the
  official guide. They are marked "verify" in `docs/IB_FOUNDATIONS.md`.
- **Extensions not built** (listed per module in `docs/IB_FOUNDATIONS.md`): elastic energy, fuel energy
  density, resistivity, variable resistors and thermistors, parallel markets, a monopsony wage.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs); a stored summary
  holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay layer; `flatten` has
  no recursion cap; the ruleset without required checks is unchanged.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates).

## Last task: the rest of the IB Foundations track (2026-12-23)
- **New pages (14):** externalities, AD-AS, exchange rates, trade, GDP; slope, energy, standing waves,
  Doppler, heating, gas laws, circuits; correlation, distributions. They share one kit
  (ARCHITECTURE decision 37): a page is a definition plus its picture.
- **Additions to the first pages:** a trolley tied to the motion graphs, a moving plane collision, field
  lines and equipotentials, surplus and elasticity graphs, percentage taxes, a minimum wage, tax bands,
  grouped data. The physics list links to the oscillator and resonance pages for C.4.
- **Versions:** no number a released model gave before has changed, so all stay at 1.0.0.
- **Reviews:** one fresh review per subject and one of the additions; findings fixed.
- **Checks:** counts are in each PR.
- **State:** #78, #80 and #85 are open as drafts; nothing here is merged.

## Learning handoff
- **What it is:** each page asks one question, moves what the model says moves, and answers in words.
- **Key concept:** an average hides the marginal. A 40% top rate can mean paying 24% of your income.
- **Trade-off:** a picture needs choices the formula does not make (the size of a disc, how two bodies
  touch). Each page says which parts are drawing and which are calculated.
