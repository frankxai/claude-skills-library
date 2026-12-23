# Demo: the kit run on this repository

Generated on 2026-12-20, after main was merged into this branch, with skills-eval-kit 0.1.0 and `--no-timestamp`, so rerunning the
commands below on the same commit gives byte-identical JSON. Nothing in any skill was changed
to improve these numbers. They are a report, not a cleanup.

| Run | Command | Exit | Skills | Pass | Warn | Fail | Errors | Warnings | Notes |
|---|---|---|---|---|---|---|---|---|---|
| `free-skills/` | `node packs/skills-eval-kit/bin/skills-eval.mjs free-skills --out-dir packs/skills-eval-kit/demo/free-skills --no-timestamp` | 0 | 148 | 119 | 29 | 0 | 0 | 42 | 93 |
| whole repo | `node packs/skills-eval-kit/bin/skills-eval.mjs . --label claude-skills-library --out-dir packs/skills-eval-kit/demo/whole-repo --no-timestamp` | 1 | 217 | 145 | 71 | 1 | 1 | 93 | 118 |

Reports: [free-skills HTML](free-skills/skills-eval-report.html) ·
[free-skills JSON](free-skills/skills-eval-report.json) ·
[whole-repo HTML](whole-repo/skills-eval-report.html) ·
[whole-repo JSON](whole-repo/skills-eval-report.json) ·
terminal captures in `free-skills/terminal.txt` and `whole-repo/terminal.txt`.

## free-skills/ by check

| Check | Severity | Rule | Skills | Hits |
|---|---|---|---|---|
| FM008 | warn | name uses a reserved word | 2 | 2 |
| TRG002 | warn | description has no "when to use" cue | 2 | 2 |
| TRG005 | warn | description overlaps another skill | 3 | 4 |
| SIZE001 | warn | SKILL.md body over 500 lines | 13 | 13 |
| SIZE002 | warn | SKILL.md over ~5,000 tokens | 5 | 5 |
| SIZE003 | info | long body with no supporting files | 19 | 19 |
| SIZE004 | info | long reference file without a contents list | 40 | 74 |
| REF002 | warn | mentioned bundled file does not exist | 8 | 12 |
| REF003 | warn | link leaves the skill folder | 3 | 4 |

No secret-pattern hits, no broken relative links and no frontmatter errors in `free-skills/`.
That matches what `python3 scripts/validate_skills.py` already enforces in CI.

## What the whole-repo run adds

The whole-repo run also scans `absorbed/`, `packs/*/skills/`, `.grok/skills/` and `template/`.

- The one error is `template/`: its name is the placeholder `your-skill-name`. That is by design.
- TRG007 (20 skills) is the ten `packs/skills-with-evals` mirrors of `free-skills` skills. The
  repo keeps them byte-identical on purpose (`tests/skill-mirrors.test.mjs`). The warning is still
  true for anyone installing both copies into one skills folder.
- One STR001 hit: `packs/web-excellence/skills/improve-animations/PLAN-TEMPLATE.md`. A
  ```` ```css ```` line inside its ```` ```markdown ```` block cannot close that block under
  CommonMark, so the block's last fence (line 66) is left open.
- TRG002 rises from 2 to 19, mostly in `absorbed/` and `.grok/skills/`, whose descriptions say
  what the skill does but not when to use it.

## Read these numbers with care

- These are static heuristics. A warning is a prompt to look, not a defect verdict.
- The 4 TRG005 hits are the `partner-anthropic`, `partner-nvidia` and `partner-vercel` skills.
  They share a description template. Their domains differ, so this is partly template overlap.
- REF002 flags a path such as `scripts/foo.mjs` written in SKILL.md prose when the skill folder
  has no such file. Some of these refer to the user's project, not the skill, so expect some
  false positives.
- No check here measures whether a skill changes what an agent does. That needs a behavioural
  eval (see the comparison in the [kit README](../README.md)).
