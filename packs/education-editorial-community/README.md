# Education, Editorial & Community Pack

Four coordinated public skill families and four flagship orchestration playbooks built for engineering teams, developer educators, founder publications, and builder communities.

## What Is Included

### 1. Four Coordinated Skill Families (13 Core Skills)
| Family | Skills Included | Focus |
|---|---|---|
| **Editorial Intelligence** | [`editorial-reference-research`](../../free-skills/editorial-reference-research/SKILL.md), [`brand-voice-calibration`](../../free-skills/brand-voice-calibration/SKILL.md), [`research-to-signal-dispatch`](../../free-skills/research-to-signal-dispatch/SKILL.md) | Primary-source benchmarking, Mode A/B/C editing, prompt-injection defense inside drafts, AI-slop elimination, dated signal testing |
| **Education Intelligence** | [`curriculum-architecture`](../../free-skills/curriculum-architecture/SKILL.md), [`technical-lesson-production`](../../free-skills/technical-lesson-production/SKILL.md), [`audio-music-lab-production`](../../free-skills/audio-music-lab-production/SKILL.md), [`socratic-learner-coach`](../../free-skills/socratic-learner-coach/SKILL.md), [`educational-visual-direction`](../../free-skills/educational-visual-direction/SKILL.md) | Didactic Reduction, runnable code labs, stem/audio A/B labs, isolated learner-room Socratic coaching, inspected SVG diagrams |
| **Community Intelligence** | [`community-writing`](../../free-skills/community-writing/SKILL.md), [`author-faculty-onboarding`](../../free-skills/author-faculty-onboarding/SKILL.md), [`independent-editorial-curriculum-review`](../../free-skills/independent-editorial-curriculum-review/SKILL.md) | Human-purpose onboarding & clinics, visiting author/professor co-creation packets, separated `audit` + `revised` outputs, blind rubrics |
| **Platform Operations** | [`circle-publishing`](../../free-skills/circle-publishing/SKILL.md), [`multidomain-community-integration`](../../free-skills/multidomain-community-integration/SKILL.md) | Draft-first staging, hard AI credit caps, Access Group space governance, SWR + atomic API budget circuit breaker, `0/0` Headless fallback |

### 2. Four Flagship Orchestration Playbooks
| Playbook | Orchestrates | Typical Trigger |
|---|---|---|
| [`academy-builder`](../../free-skills/academy-builder/SKILL.md) | Curriculum Architecture + Lesson Production + Visual Direction + Independent Review + Platform Ops | Launch or rebuild an academy track with verified runnable labs |
| [`editorial-intelligence`](../../free-skills/editorial-intelligence/SKILL.md) | Reference Research + Voice Calibration + Community Writing + Independent Review | Cure AI slop, align multi-brand copy, preserve factual precision |
| [`community-builder`](../../free-skills/community-builder/SKILL.md) | Community Writing + Circle Publishing + Multidomain Integration + Independent Review | Restructure spaces into Access Groups, overhaul arrival journeys |
| [`learning-creative-director`](../../free-skills/learning-creative-director/SKILL.md) | Educational Visual Direction + Reference Research + Voice Calibration + Independent Review | Design teaching diagrams, studio visuals, browser layout QA |

## Multi-Harness Installation

### Option 1: Portable `skills.sh` CLI (Claude Code, Codex, Cursor, Gemini CLI, OpenCode, Antigravity)
```bash
# Inspect available skills first
npx skills add frankxai/claude-skills-library --list

# Install the four flagship playbooks cleanly
npx skills add frankxai/claude-skills-library \
  --skill academy-builder \
  --skill editorial-intelligence \
  --skill community-builder \
  --skill learning-creative-director

# Or target a specific harness (non-interactive)
npx skills add frankxai/claude-skills-library --skill academy-builder -a claude-code -y
npx skills add frankxai/claude-skills-library --skill academy-builder -a codex -y
```

### Option 2: Pack Installer Script (Project-Scoped `.claude/skills/`)
```bash
git clone --depth 1 https://github.com/frankxai/claude-skills-library /tmp/csl
/tmp/csl/packs/education-editorial-community/install.sh "$PWD" --dry-run
/tmp/csl/packs/education-editorial-community/install.sh "$PWD"
```
This installs all 17 skills plus `ROUTING.md`, `SOURCES.md`, `NOTICE`, and `evals/rubric-criteria.csv` under `.claude/skills/`.

### Option 3: Hermes Agent & OpenClaw
- **Hermes Agent:** Copy the selected skill folders under `free-skills/` into your Hermes profile's `skills/` directory (`~/.hermes/profiles/<profile>/skills/`), keeping `socratic-learner-coach` isolated in student profiles cleanly separated from educator rubric keys (`Two-Room Rule`).
- **OpenClaw:** Vendor only reviewed skills with pinned commits into your local verified workspace; never auto-load unpinned public registry bundles.

## Public vs. Private Boundary
This public MIT package contains generic schemas, patterns, attribution notices, and synthetic regression fixtures only. Private brand voice samples, internal community drafts, member lists, and confidential business metrics live strictly in private estate repositories (`starlight-intelligence-academy`, `agentic-ops`) and are never shipped in `claude-skills-library`.

## Files
- [`SOURCES.md`](SOURCES.md): Pinned commit SHAs, licenses, security notes, and `adopt`/`adapt`/`reference`/`replace`/`reject` audit across external skill repositories.
- [`NOTICE`](NOTICE): Apache-2.0 and MIT attribution notices.
- [`ROUTING.md`](ROUTING.md): Low-token router table and multi-harness activation triggers.
- [`evals/rubric-criteria.csv`](evals/rubric-criteria.csv): Binary pass/fail evaluation rubric criteria.
- [`install.sh`](install.sh): Idempotent project installer (`--dry-run` supported).
