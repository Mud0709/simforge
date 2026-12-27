# Where these skills come from

Project skills load automatically in every Claude Code session opened in this repository.

| Skill | Source | Licence | Changes |
|---|---|---|---|
| `systematic-debugging` | [obra/superpowers](https://github.com/obra/superpowers) `skills/systematic-debugging` at `b739a8a` | MIT, (c) 2025 Jesse Vincent | Two references renamed to the skills installed here; its helper `find-polluter.sh` (npm-only) replaced by a pytest/Vitest loop in `root-cause-tracing.md`; its internal test-scenario files were not copied |
| `verification-before-completion` | obra/superpowers `skills/verification-before-completion` at `b739a8a` | MIT, (c) 2025 Jesse Vincent | None |
| `tdd` | [mattpocock/skills](https://github.com/mattpocock/skills) `skills/engineering/tdd` at `5beb35b` | MIT, (c) 2026 Matt Pocock | Points to SimForge's test standards; two references to skills not installed here replaced (marked "SimForge adaptation") |
| `grilling` | mattpocock/skills `skills/productivity/grilling` at `5beb35b` | MIT, (c) 2026 Matt Pocock | None |
| `ponytail` | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) `skills/ponytail/SKILL.md` at `96608e0` | MIT, (c) 2026 DietrichGebert (LICENSE kept in its folder) | Description narrowed and a "SimForge scope" section added: build and refactor work only, never tests or validation code, and how to turn it off. Loaded into `builder` through `skills:`. Savings: upstream claims far more than the one independent test I know of (JetBrains, about 10% lower cost over 80 paired tasks, from search summaries; I could not open that post here) |
| `simforge-status` | Written for SimForge | Project licence | — |
| `autopilot` | Written for SimForge | Project licence | — (protocol for scheduled, unattended ticks; state in `.claude/autopilot/STATE.md`) |

## Agents from outside

The seventeen files in `.claude/agents/agency/` come from
[msitarzewski/agency-agents](https://github.com/msitarzewski/agency-agents) at `687985b`, MIT,
(c) 2025 AgentLand Contributors (LICENSE kept in that folder). Changes: a "SimForge scope" section
that puts `CLAUDE.md` first, read-only tools and hook, a pinned model, shorter descriptions;
persona, memory, success-metric and advanced sections removed, with the steps that install tools,
keep a registry file or use an outside catalogue. Names are kept, so in this repository they
take the place of the same agents installed for the user. The rest of that collection is not copied.

Skills from the author's Claude account (marked *(account)* in `CLAUDE.md`, such as
`anthropic-skills:learn` or `data:validate-data`) are not stored here; they are available
only in sessions signed in to that account.

Deliberately not installed: the full Superpowers plugin (its session-start hook makes skill
use compulsory on every message and costs tokens every session), terse-output "token
saving" skills (they conflict with explanations meant for learning), and broad skill packs
whose overlap with `CLAUDE.md` would only add noise; code-graph or search MCP servers (Serena,
claude-context, codebase-memory, CodeGraph), rtk and repomix as a context feeder (independent
tests found they raise cost on small repos); agent teams; and Microsoft's TokenEconomizer
(Apache-2.0), a plugin that cannot run in cloud sessions: only its loop-guard idea is ported, as
`.claude/hooks/loop_guard.py`. Its tool pruning and micro-skills are already covered by the deny
list in `.claude/settings.json` and `.claude/autopilot/FINDINGS.md`.

The upstream repositories are under the MIT licence, which permits copying and modification
provided the copyright notice and permission notice are kept:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this
> software and associated documentation files (the "Software"), to deal in the Software
> without restriction, including without limitation the rights to use, copy, modify, merge,
> publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons
> to whom the Software is furnished to do so, subject to the following conditions: The above
> copyright notice and this permission notice shall be included in all copies or substantial
> portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
> EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
> FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
> HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
> CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
> USE OR OTHER DEALINGS IN THE SOFTWARE.
