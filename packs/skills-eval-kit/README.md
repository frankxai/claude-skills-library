# Skills Eval Kit

A free static checker for Claude Code and Agent Skills. Point it at any folder of `SKILL.md`
files. It reports problems in five areas: frontmatter that will not load, descriptions too vague,
too broad or too close to another skill to route well, skills too big for progressive
disclosure, secret patterns, and broken references. You get a terminal table, a JSON report and a
self-contained HTML report.

Node only (tested on Node 22). No dependencies, no network, no model calls, no API key.

## Quick start

```bash
git clone --depth 1 https://github.com/frankxai/claude-skills-library.git
node claude-skills-library/packs/skills-eval-kit/bin/skills-eval.mjs "$HOME/.claude/skills"
open skills-eval-report.html    # Linux: xdg-open, Windows: start
```

Point it at a project's `.claude/skills`, a plugin's `skills/` folder, or a whole repo. It finds
every folder that holds a `SKILL.md`, at any depth.

![Skills Eval Report for this repo's free-skills folder](demo/report.png)

Terminal output for this repo's `free-skills/` (from [demo/free-skills/terminal.txt](demo/free-skills/terminal.txt)):

```text
skills-eval-kit 0.1.0: 148 skill(s) in free-skills

CHECK    SEVERITY SKILLS HITS  TITLE
FM008    warn     2      2     name uses a reserved word
TRG002   warn     2      2     Description has no "when to use" cue
TRG005   warn     3      4     Description overlaps another skill
SIZE001  warn     13     13    SKILL.md body over 500 lines
SIZE002  warn     5      5     SKILL.md over ~5,000 tokens
SIZE003  info     19     19    Long body with no supporting files
SIZE004  info     40     74    Long reference file without a contents list
REF002   warn     8      12    Mentioned bundled file does not exist
REF003   warn     3      4     Link leaves the skill folder
...
pass 119 · warn 29 · fail 0 · 0 error(s), 42 warning(s), 93 note(s)
```

The full demo, with the whole-repo run and notes on false positives, is in
[demo/SUMMARY.md](demo/SUMMARY.md).

## Checks

| ID | Severity | What it catches |
|---|---|---|
| FM001 | error | no YAML frontmatter block |
| FM002 | error | `name` missing |
| FM003 | error | `name` not lowercase, digits and single hyphens, or over 64 characters |
| FM004 | error | `name` differs from the folder name |
| FM005 | error | `description` missing |
| FM006 | error | `description` over 1024 characters |
| FM007 | info | key outside the Agent Skills spec and known Claude Code extensions |
| FM008 | warn | `name` contains `anthropic` or `claude` |
| FM009 | error | file named `skill.md` or similar instead of `SKILL.md` |
| FM010 | warn | unquoted value that a strict YAML parser rejects (`: `, leading `[`, ` #`, tabs) |
| TRG001 | warn | description under 12 words |
| TRG002 | warn | description never says when to use the skill |
| TRG003 | warn | vague filler ("helps with", "various", "stuff", "and more") |
| TRG004 | warn | universal scope ("every task", "always use", "everything") |
| TRG005 | warn | description shares at least 50% of its content words with another skill (Jaccard) |
| TRG006 | info | description written in first or second person |
| TRG007 | warn | two skills with the same `name` |
| SIZE001 | warn | SKILL.md body over 500 lines |
| SIZE002 | warn | SKILL.md over about 5,000 tokens (characters / 4) |
| SIZE003 | info | body over 300 lines and no other files in the folder |
| SIZE004 | info | reference Markdown over 100 lines with no contents list |
| SEC001 | error | credential-shaped token in any text file in the skill folder (value never printed) |
| REF001 | error | relative Markdown link that does not resolve |
| REF002 | warn | `references/`, `scripts/`, `assets/` or `templates/` path named in SKILL.md but missing |
| REF003 | warn | link that leaves the skill folder (works in the repo, breaks after install) |
| STR001 | warn | unclosed code fence |

Each rule's reason is printed in the HTML report. The size and description rules follow
Anthropic's public skill authoring guidance. The name and length rules follow the Agent Skills
spec, as `scripts/validate_skills.py` in this repo does. The secret patterns are the ones
`packs/estate-guard` uses.

## Options

```text
node skills-eval.mjs [path] [--out-dir dir] [--json file] [--html file] [--no-json] [--no-html]
                     [--ignore path]... [--label text] [--overlap 0.5] [--fail-on error|warn|never]
                     [--limit 40] [--no-timestamp] [--no-color]
```

Exit codes: `0` clean at the `--fail-on` level, `1` findings at that level, `2` usage error or
no skills found. In CI, `--fail-on error` (the default) blocks broken skills, and
`--fail-on warn` holds a stricter bar.

Paths in the reports are relative to the scanned folder, so a report can be shared without
leaking your home directory.

## How this compares to Anthropic's own tooling

What each tool does, from Anthropic's docs as read on 2026-12-09:

- **`claude plugin eval`** ([docs](https://code.claude.com/docs/en/plugin-evals.md)) runs a
  plugin's eval cases in fresh sessions, with and without the plugin. It grades with regex,
  tool-use and file checks plus an optional model judge. It reports scores, the delta against
  the baseline, a JSON result and an HTML report. Every case is an agent run, so it uses plan
  usage or API spend. Its docs list no static lint of SKILL.md text. `claude plugin validate`
  checks manifest syntax and schema.
- **skill-creator** ([anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/skill-creator))
  is a skill for writing skills. It runs with-skill and baseline subagents on test prompts,
  grades them and benchmarks pass rate, time and tokens. Its description optimizer tests
  should-trigger and should-not-trigger queries over several iterations. It needs model calls
  throughout. Its 500-line guidance is advice, not an enforced check.
- **`/skill-doctor`** in Claude Code reports listing cost and recent usage per skill, for
  example skills that never fire. We could not find a public docs page for it, so treat this
  description as unverified.

What this kit adds: a free, offline, deterministic pass that runs in seconds, before any of
those. It catches problems that stop a skill from loading or routing well. Examples: YAML a real
parser rejects, a description with no "use when", two skills competing for the same words, a
body too large to load cheaply, a link that breaks after install, or a key pasted into a script.
Those tools do not check these statically.

What it does not do: it does not run an agent and it cannot tell you a skill works. A skill can
pass every check here and still not change what Claude does. Use `claude plugin eval` or
skill-creator for that. We have not benchmarked this kit's heuristics against labelled data.
The TRG and REF002 rules are heuristics with known false positives, listed in
[demo/SUMMARY.md](demo/SUMMARY.md).

## Tests

```bash
node --test packs/skills-eval-kit/tests/skills-eval-kit.test.mjs
```

Every check has a failing fixture, and the suite asserts that the fixture table covers every
check ID. Seven checks also have a near-miss fixture that must stay quiet. The fixtures are
written to a temp directory at test time (see `tests/fixtures.mjs`). A committed bad fixture
would trip this repo's own link, mirror and secret gates.

## Paid packs

Join the [Starlight waitlist](https://www.frankx.ai/waitlist?intent=claude-skills-library&utm_source=github&utm_medium=readme&utm_campaign=skills-eval-kit)
for paid packs of skills that ship with recorded behavioural evals.
