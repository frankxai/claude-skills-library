# web-excellence

A portable pack that makes website and web-design work go through the same
sequence in every repo, whether the session is running on a laptop or in a cloud
container.

It is four things:

1. **Eleven vendored skills** from the best public sources (Vercel, Emil Kowalski,
   nextlevelbuilder, arvindrk, Leonxlnx) — pinned to commits, re-syncable, MIT.
   See [SOURCES.md](SOURCES.md) for provenance and the assessment of each.
2. **Eleven native skills** that fill what none of them do: sequencing
   (`web-release-gate`), measurement (`core-web-vitals`), evidence
   (`visual-proof`), a measured and read review of a rendered site (`site-review`), dependency upkeep with a peer check (`web-steward`), and
   the GPU surface set: one governed shader or 3D surface per page with a
   probe that checks it (`gpu-surface`), a recipe per engine (`liquid-logo`,
   `shader-backdrop`, `liquid-glass`, `r3f-scene`), and one material and
   surface map per site (`material-system`).
3. **Four hooks** that make the sequence the default instead of a suggestion.
4. **Three agents** that hold the roles: `worker-web-builder` (the maker),
   `worker-visual-qa` (the judge, on a different model), and
   `worker-web-steward` (dependency and skill upkeep). They are compiled and
   evaluated in agentic-creator-os and carried here pinned to a commit, so they
   reach every repo the skills reach. See [SOURCES.md](SOURCES.md).

## Install

```bash
# from a clone of this repo
packs/web-excellence/install.sh /path/to/your/repo

# from anywhere
git clone --depth 1 https://github.com/frankxai/claude-skills-library /tmp/csl \
  && /tmp/csl/packs/web-excellence/install.sh "$PWD"
```

Re-run to upgrade; an installed skill that differs is set aside under
`.claude/skills/.replaced/<name>.<timestamp>/`, never overwritten. `--dry-run` shows the diff first. `--no-db`
skips `ui-ux-pro-max` (~1.8 MB of CSV) if repo size matters. `--no-agents`
skips the three agents. A local agent file that differs from the pack's is set
aside to `.claude/agents.replaced/<name>.<timestamp>.md` (outside `.claude/agents/`,
so the harness never loads two agents with one name) and named in the output.

Then add one line to the repo's `CLAUDE.md`:

> Website / web-design work goes through the `web-release-gate` skill first.
> See `.claude/skills/web-release-gate/SKILL.md`.

## Cloud sessions in any repo

A cloud session does not read `~/.claude` from your computer. Repo hooks run
there, but only in repos that carry the pack. To cover every repo an environment
opens, paste this once into that environment's **Setup script** on
claude.ai/code:

```bash
git clone --depth 1 https://github.com/frankxai/claude-skills-library /tmp/csl \
  && bash /tmp/csl/packs/web-excellence/cloud-setup.sh || true
```

[`cloud-setup.sh`](cloud-setup.sh) copies the skills and agents into the cloud
machine's `~/.claude` and writes the propose-the-build brief to
`~/.claude/CLAUDE.md`. It never overwrites a skill, agent or line that is already
there, and always exits 0, because a failing setup script stops the session. The
environment is cached, so an update to this pack can take about two days to
arrive. The write and Stop hooks still need the pack in the repo.

On your own machine, copy `hooks/web-excellence-propose.py` to
`~/.starlight/hooks/` and add it as a `SessionStart` hook in
`~/.claude/settings.json`. Repo copies then stay quiet.

## What actually enforces it

Skills alone do not enforce anything. Claude Code loads a skill when the task
matches its `description` — that makes a skill *available*, not *mandatory*, and
a skill with no valid YAML frontmatter is never loaded at all. Three layers,
weakest to strongest:

| Layer | Mechanism | Strength |
|---|---|---|
| Frontmatter | `description` matches the task → skill offered | availability only |
| `CLAUDE.md` line | in the system prompt every turn | strong, but competes with everything else in the file |
| **Hooks** | code that runs on real events | deterministic |

The hooks:

| Hook | Event | What it does |
|---|---|---|
| `web-excellence-session.py` | `SessionStart` | Injects the gate contract as `additionalContext`, and names the repo's own `design.md` / `taste.md` / `tailwind.config` as outranking the pack. Records which files were already uncommitted, so the Stop hook can tell this session's shell edits from earlier work. Silent if the pack is not installed. |
| `web-excellence-propose.py` | `SessionStart` | Asks the session to offer the page, app or tool that would serve the request better than text, to start the private and reversible part at once, and to finish in at most two look-and-fix rounds. Names only skills and agents that are on disk. Silent when a user-level copy or the cloud brief already covers the session. `WEB_PROPOSE=0` to disable. |
| `web-excellence-gate.py` | `PreToolUse` on `Edit\|Write\|MultiEdit\|NotebookEdit` | Fires the moment a UI file is written — `app/`, `components/`, `styles/`, any `.css` — with the checklist. Skips `api/`, `lib/`, tests, `route.ts`. Never blocks. Once per session (`WEB_GATE_EVERY_EDIT=1` to repeat). |
| `web-excellence-stop.py` | `Stop` | Closes the loop: if UI files changed (through Edit/Write, or through the shell, committed or not) and the transcript shows no executed audit and complete capture since that change began, blocks the stop **once** with what is missing. Guarded three ways against looping, and re-armed for the next change set. `WEB_GATE_NO_STOP=1` to disable. |

That last one is the loop. PreToolUse opens it, Stop closes it, and the state
file in `$TMPDIR` carries the touched-file list between them.

**The Stop hook's evidence check must never match a skill *name*.** The first
version did, and the PreToolUse reminder names the very skills it asks for — so
the reminder text landed in the transcript, the check saw the names, and the
gate passed on the strength of its own nagging. The loop was a no-op and nothing
caught it. `tests/test_hooks.py::test_reminder_cannot_satisfy_evidence` fails the
build if a marker ever reappears in the reminder.

Matching the markers as free text failed the same way one level down: the
`web-design-guidelines` skill quotes the guidelines URL, so loading the skills
closed the gate. A receipt now counts only where a run leaves it: a fetch of
the guidelines whose result is not an error (neither a failed call nor an
error page such as GitHub's `429: Too Many Requests`, which curl without `-f`
prints with exit 0), and a `capture.mjs` run whose result lists all six shots
(375 / 768 / 1440, light and dark) of the final state, or honestly reports that
nothing could be rendered. The run must start after the last UI edit, judged by
the touched files' modification times, so screenshots taken before a final
tweak do not count. A partial matrix, whether shots failed (`Incomplete:`) or
`--widths` / `--themes` asked for fewer, is not proof, and neither is a run
labelled `before`. Subagent transcripts
are read too. `test_skill_text_cannot_satisfy_evidence` holds that line.

The gate works in windows. The first UI change opens one, and receipts count
only from that point, so an audit run for an earlier task, or the "before"
capture, never covers a later change. A window closes when a stop finds both
receipts, or on the stop that follows its one block; the next UI change opens a
new window and re-arms the reminder and the block.

A UI change made through the shell counts too. The SessionStart hook records
which files were already uncommitted and where HEAD's reflog stands (resolving
the repo root when the session starts in a subdirectory), and Stop compares the
working tree with that, keeping both paths of a rename. It also reads the
`commit:` entries added to the reflog since then, so a shell edit committed in
the same turn is seen while other people's commits that a `git pull` or merge
brings in are not. The mark is a reflog position rather than a time because the
reflog keeps whole seconds, too coarse to order a commit against the moment a
window opened. Closing a window moves both marks forward.

Commands in `settings.json` use the exact `${CLAUDE_PROJECT_DIR}` placeholder
from the Claude Code hooks reference. Hooks run in the session's current
directory, so a relative path stops resolving after the agent `cd`s into a
subdirectory, and a POSIX default such as `${CLAUDE_PROJECT_DIR:-.}` is not
expanded where hooks run under PowerShell.

Re-running `install.sh` never overwrites a `.github/workflows/web-excellence.yml`
that differs from the pack's. A repo tunes its workflow (action pins, draft
gating), so the installer reports the difference instead.

## Brand material contract

`DESIGN-FOUNDATION.md` is the estate-wide contract: one token source in three
layers, the generated-UI signatures every site rules out, and how a brand
declares its material. A repo opts in with `.claude/ci/brand-lint.json`, which
the linter reads:

```json
{
  "maxRadius": 4,
  "rawBlur": "error",
  "glowShadow": "warn",
  "gradientText": "error",
  "bannedHex": ["#8b5cf6", "#7c3aed"],
  "maxFontFamilies": 3
}
```

Every key is optional and every line rule is a ratchet under `--changed`.
`python3 packs/web-excellence/tests/test_brand_lint.py` proves each rule fires
on a violation and stays quiet on the clean neighbour.

## Tests

```bash
python3 packs/web-excellence/tests/test_hooks.py
node --test packs/web-excellence/tests/peer-check.test.mjs packs/web-excellence/tests/install-agents.test.mjs
```

22 checks, no dependencies: gate path matching, fire-once-per-session, stop
blocks-then-never-again, no chaining, opt-out, case-insensitive contract
detection, `0600` state file, path-traversal-safe session ids, and the linter's
ratchet semantics both ways.

`peer-check.test.mjs` runs offline, and CI picks it up through the
`packs/*/tests/*.test.mjs` glob. It covers the semver range parser against the
peer ranges npm packages actually declare, the drift classes (a `0.x` minor
counts as breaking), and the pnpm importer reader.

`install-agents.test.mjs` installs into throwaway git repos and checks the
agents arrive byte for byte, an identical re-run leaves them alone, a diverged
local copy is set aside rather than deleted, and `--no-agents`,
`--skills-only`, and `--dry-run` write none. It also checks each vendored agent
is a compiled file whose name matches, with a model tier and no `Agent` tool,
and that the installer names any skill or agent the repo's `.gitignore` would
keep out of git. Repos that allowlist pack skills one by one otherwise lose
each new skill silently.

## Cloud sessions

Claude Code on the web, in a GitHub Action, or fired by a Routine runs in a
fresh container that clones the repo and nothing else. Consequences:

- **`.claude/` committed to the repo travels; `~/.claude/` does not.** Anything
  in a personal skills directory, or installed by a plugin marketplace on a
  laptop, is absent. This is why the pack installs *into the repo* and why the
  hooks are committed files rather than user settings.
- **Hooks run normally** in cloud sessions — same `.claude/settings.json`.
- **Playwright is preinstalled** at `/opt/pw-browsers` with
  `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`. Never run `playwright install`;
  `visual-proof` honors `PLAYWRIGHT_CHROMIUM_EXECUTABLE` for this.
- **The container is ephemeral.** Screenshots and Lighthouse JSON are evidence
  for the turn, not artifacts — they are gitignored by the installer. Anything
  worth keeping gets committed and pushed.
- `web-design-guidelines` fetches its rules over the network at run time. In a
  no-egress environment it will fail; say the audit could not run rather than
  substituting a remembered version of the rules.

## Recurring enforcement

Hooks cover the session. For drift between sessions, schedule the audit:

- A **Routine** (`/loop`, or a cron trigger) running the gate across changed
  routes weekly, writing findings to a PR or a committed file. A scheduled run
  that reports only into run history is a void loop — always leave a durable
  artifact.
- A **CI job** running the static half — the `web-design-guidelines` rule list
  is a fetchable markdown file, so a grep-based subset works without a model.

## What activates on its own

Nothing is a suggestion that a session can skip by not reading it. Each layer
catches the work at a different moment, and each one is tested.

| Layer | Fires when | What it does | Lives in |
|---|---|---|---|
| Skill descriptions | A request matches: "liquid metal logo", "mesh gradient hero", "frosted glass nav", "react-three-fiber scene", a ShaderGradient or Liquid Glass link | The model loads `gpu-surface` or the matching recipe | each `SKILL.md` `description` |
| `SessionStart` hook | Every session in a repo with the pack | Names the routing: shader, glass, mark or 3D work goes through `gpu-surface` first, then its recipe; the site-wide look goes through `material-system` | `web-excellence-session.py` |
| `PreToolUse` hook | An edit adds a canvas, shader, or 3D element (`<Canvas`, `@react-three/`, `@paper-design/`, `ShaderMount`, a WebGL context), or uses `backdrop-filter` | Injects the pointer to the recipe at that edit, even if the general reminder already fired. A canvas edit also arms the probe requirement | `web-excellence-gate.py` |
| `Stop` hook | A turn ends after a canvas edit | Blocks once unless `probe.mjs` ran after the last edit with every check passing, or printed its own `Cannot probe:` line. A failed report, a `cat` of the script, or pasted output does not count | `web-excellence-stop.py` |
| `CLAUDE.md` / `AGENTS.md` block | A harness reads the prompt, including Codex and Grok, which never load `.claude/skills` | Routes by name to the gate, the governor, the recipes and the three agents | `install.sh --claude-md`, from `claude-md.snippet.md` |
| Agents | A build or review is delegated | `worker-web-builder` routes to the recipes and runs the probe; `worker-visual-qa` runs the probe on any page with a canvas and treats a failed check as blocking | `agents/`, compiled in agentic-creator-os |

### Turn it on in a repo

```bash
packs/web-excellence/install.sh /path/to/repo --claude-md
```

Re-running upgrades the skills, hooks and agents in place. `--claude-md` writes
one fenced block (`<!-- web-excellence:begin -->` to `<!-- web-excellence:end -->`)
and replaces it in place on every run. A repo that already has its own "Web
design gate" section keeps its wording untouched: the installer adds a second,
separate block (`<!-- web-excellence:gpu:begin -->`) holding only the GPU routing
and the agent hand-offs, unless that section already names `gpu-surface`. It
writes to `CLAUDE.md` and `AGENTS.md` alike, so a harness that never reads one of
them still gets the contract. A symlinked prompt file is never written through.

### What it does not do

- **A package installed from the shell is not seen.** `pnpm add three` runs
  through Bash, and the gate hooks only watch edits. The skill descriptions and
  the prompt block are what catch it; `gpu-surface` section 2 says to run the
  peer check before installing.
- **Repos that already have the pack need a re-install** to receive the recipes
  and the new hooks. Nothing updates them by itself.
- **A site's material is an owner decision.** `material-system` drafts a block
  and a surface map as a proposal. No hook can approve it, and
  `worker-web-builder` is forbidden from writing it into `design.md`.
- **The probe checks the states exist, not that they look good.** The stills
  still have to be opened and judged.

## Layout

```
packs/web-excellence/
├── README.md              this file
├── SOURCES.md             upstream pins + why each skill was adopted or skipped
├── DESIGN-FOUNDATION.md   estate token architecture, material contract, anti-slop list, marks
├── install.sh             install into a repo (re-runnable; sets differing skills aside)
├── sync-upstream.sh       re-vendor from upstream, rewrite the pin table
├── sync-agents.sh         re-vendor the agents from an agentic-creator-os checkout
├── settings.snippet.json  the hooks block install.sh merges
├── claude-md.snippet.md   the CLAUDE.md / AGENTS.md block install.sh --claude-md writes
├── claude-md-gpu.snippet.md   the GPU-only block, added beside a hand-written gate section
├── ci/                    the model-free linter + its workflow
├── hooks/                 the three hooks
├── tests/                 test_hooks.py, peer-check.test.mjs, install-agents.test.mjs, gpu-scripts.test.mjs, site-review.test.mjs
├── agents/                3 agents — compiled in agentic-creator-os, never edited here
└── skills/                22 skills — 11 vendored, 11 native
```

Vendored skills are verbatim copies. Never hand-edit one — `sync-upstream.sh`
overwrites it. Local behavior belongs in the native skills or the hooks.
