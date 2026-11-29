# Local sessions brief (the author's Mac)

For a Claude Code session running on the author's laptop (VS Code extension, desktop app or
terminal). Read this file first, then `CLAUDE.md`. Part 1 applies to every local session;
part 2 only to a Track A coding sitting.

## Part 1: every local session uses the Brain vault

The author keeps an Obsidian vault at `~/Brain`. Its `Machine/` folder is Claude's backend
across all projects (rules in `~/Brain/CLAUDE.md` and `~/Brain/Machine/CLAUDE.md`). This
repository stays SimForge's source of truth: state lives in `docs/HANDOFF.md` and
`.claude/autopilot/`, never copied into the vault.

**Setup (once per clone):** `python3 scripts/connect_vault.py`, then restart Claude Code. It
writes `.claude/settings.local.json` (personal, not committed) so the session can read the
vault and edit `Machine/` without prompts, and can never open
`Imports/Apple Notes/_Private/`. If the vault is not reachable, say so in one line and carry on
with the repository alone.

**At the start**, after the start-hook brief and `docs/HANDOFF.md`:
- Read the confirmed vault findings only:
  `grep -hE '^- \[([3-9]|[1-9][0-9]+)\]' ~/Brain/Machine/Findings/*.md`.
- Never list or read whole vault folders, `Imports/` or `Attachments/`.

**At the end of meaningful work** (on top of this repository's own report and handoff):
1. Write `~/Brain/Machine/Sessions/YYYY-MM-DD-HHMM simforge <topic>.md`, at most 20 lines,
   with properties `type: session`, `date`, `project: simforge`, `status`, `next`. It
   points to the repository: branch, last commit, what changed in one or two lines, and
   "full state: `docs/HANDOFF.md`". No copied plans or decisions.
2. Append `- HH:MM simforge: <what changed>` under `## Activity` in
   `~/Brain/Machine/Daily/<today>.md`. If the note is missing, create it with properties
   `type: daily` and `date:` only; never write usage numbers (a script does).
3. A lesson that cost time or tokens goes to `~/Brain/Machine/Findings/` as
   `- [1] lesson (first: date)`, or raises an existing count. SimForge-only lessons go to
   `.claude/autopilot/FINDINGS.md` instead.
4. A file made for the author that is **not** part of this repository (a summary, a study
   sheet) is saved into the vault by the `brain-vault` rules. Files of the repository stay in it.

Everything outside `~/Brain/Machine/` is the author's side: never write your own text there.

## Part 2: Track A coding sittings (parked since 2026-11-23)

A2 is parked for assessments (`docs/HANDOFF.md`). Resume only when the author says so; the
session that restores it names the branch in `docs/HANDOFF.md`.

### Who and what
- The author is an IBDP1 student **who does not yet know how to code**. VS Code is installed.
- Track A (IB Foundations) is the simpler, IB-aligned track: `docs/IB_FOUNDATIONS.md`. The
  current module is **A2 Momentum and collisions**, planned in `docs/plans/TRACK_A_A2_PLAN.md`.
- The author writes the small physics functions in
  `backend/src/simforge/physics/foundations/collisions/core.py`, one sitting at a time, by
  following `docs/FOUNDATIONS_CODING_GUIDE.md`. Claude writes the tests (already committed)
  and later the API, frontend and docs.

### Your role: a tutor, not a ghostwriter
- **Never write the author's function bodies** (the stubs in `core.py` that say "you write
  this function"). Teach the concept, show the guide's worked example for a *different*
  function, and give hints one rung at a time (Chapter 0, "The hint ladder").
- After three hints, follow Chapter 0's stuck rule. You may then write a line *together*,
  with the author typing it. Record it in the authorship ledger at the end of the guide.
- **Never edit the test files** under `backend/tests/physics/foundations/`, and never ask the
  author to. A test that looks wrong is reported to the author, not changed.
- You may run setup commands (`git`, `uv`, `pytest`) and explain what they do and what their
  output means. Plain language first, then the term.
- **One step at a time.** Give one instruction, wait for the result, then give the next. The
  author said a long list of steps was overwhelming.

### Git
- Work only on the working branch named in `docs/HANDOFF.md`. Never push to `main`, never
  merge, and never open a PR. The cloud session handles PRs.
- If the repository is not cloned yet, clone `https://github.com/Mud0709/simforge` (guide 1.3).
  Then switch to that branch with `git switch <branch>` and run `git pull`.
- Git identity (guide 1.2): `Mud0709` and `324319297+Mud0709@users.noreply.github.com`.
  Commits made from the laptop carry no Claude trailer.
- Tests were committed in `a6e9f5f`. The author's commit must change `core.py` only.
- While a local sitting is in progress, the cloud session does not touch the branch. Before
  starting, run `git pull`.

### Sitting 0 (when resumed)
1. Guide chapter 1: check that `uv` is installed, the repository is cloned and the branch is
   checked out. Run `cd backend` and then `uv sync`. Skip any step that is already done.
2. Run `uv run pytest tests/physics/foundations -q`. Expect **6 failed** with
   `NotImplementedError`, and explain why that is the goal (guide chapter 5).
3. Guide chapters 2-4, kept short: variables, functions, `return`.
4. Guide 9.1: the author writes `momentum`. Run the test again until it shows **6 passed**.
5. Guide 1.8: commit `core.py` with a short message and push it.
6. Tell the author to return to the cloud chat and say "pushed". The cloud session then
   checks that the test is unchanged, runs the full checks and prepares sitting 1.
