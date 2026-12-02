Last updated: 2026-12-02, roadmap 3.5 built (schools of thought)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the 3.5 PR (schools of thought) from `feature/phase3-3-5-schools-of-thought`.**
Then 3.6 (Monte Carlo) waits for your go. The autopilot is still **paused** (scheduled task
disabled 2026-11-29) until you resume it yourself.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes);
`e2e/ad-as.spec.ts` "save, reopen…" failed once under the full parallel run and passed alone.

## Open decisions
- **3.5 forks, taken on the recommended option (not blocking):** D2 fixed sets (editing would
  break the school name); D3 one common rule φ_π = 0.5, φ_x = 0 for all sets, which differ only in
  a and κ (K 0.5/0.2, M 1.5/0.5, NC 1/1.5); D4 New Classical labelled "flexible prices,
  backward-looking expectations" rather than refused or given rational expectations.
- **3.5 note:** the New Classical `monetary.permanent` trough lag at H = 40 sits where lags differ
  only by rounding; replay on another CPU could say "differs" (3.4's exact-lag rule).
- **Golden pins:** re-pinning on this cloud CPU changes the `resonance_sweep` and `ad_as` digests;
  only the new 3.5 entry was pinned, the others left as they are.
- **3.4 and 3.3 notes still open:** Taylor/Okun defaults "not verified"; `api/replay.py` `flatten`
  has no recursion-depth cap (low risk).
- **Learning log:** entries 2.3 to 3.2 approved (DRAFT tags removed on `autopilot/working`);
  entries for 3.3 and 3.4 are not written yet.
- **Agent setup:** delete the old `claude/laughing-brahmagupta-50jkiy` branch when you like.
- **2.5 and 2.6 leftovers, A2 parked, Next.js 16.4.1 upgrade, roadmap gaps ("best angle against
  drag strength", "drag-law comparison"), ruleset without required checks:** unchanged.

## Last task: roadmap 3.5 (project thread, 2026-12-02)
- **Committed and pushed on `feature/phase3-3-5-schools-of-thought`, PR open (not merged):** plan
  (3 reviewers), slices 1-4, slice 1-2 review, whole-step review, all fixes.
- Focused runs: backend schools files 174 + 117 + 38 + 85 passed; panel, Nk3Lab and tables 108
  passed. Full `scripts/check.sh --e2e`: backend 6672 passed (6 skipped), frontend unit 606 passed,
  build passed on retry; Playwright 81 of 82 (the ad-as flake above, then 5/5 alone).

## Learning handoff
- **What it does:** one shock under three stylised sets (Keynesian, Monetarist, New Classical)
  that differ only in a and κ, framed as "what follows if you assume this".
- **Key concept:** SR = 1/κ (5, 2, 2/3) is about the Phillips-curve slope, not about who is right;
  faster adjustment leaves the total output response after impact the same (Σ|x_j| = 1).
- **Trade-off:** one common rule keeps comparisons clean but leaves school policy views as text.
