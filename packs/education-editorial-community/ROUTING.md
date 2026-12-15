# Routing & Auto-Activation Guide (`education-editorial-community`)

Keep Turn-0 context lean (`on-demand` loading) by matching user intent to one of the four **Flagship Orchestration Playbooks** or thirteen specialized domain skills below.

## Specialty Router Table (Low-Token Activation)

| Route Trigger / User Intent | Flagship Playbook | Underlying Skills Invoked | Human Gate |
|---|---|---|---|
| New academy course, curriculum overhaul, coding lab, audio/music stem lab, formative check | `academy-builder` | `curriculum-architecture`, `technical-lesson-production`, `audio-music-lab-production`, `educational-visual-direction`, `independent-editorial-curriculum-review` | Live publication, student access |
| AI-sounding draft, brand voice conflict, publication benchmark, model release dispatch (`Signals`) | `editorial-intelligence` | `editorial-reference-research`, `brand-voice-calibration`, `research-to-signal-dispatch`, `community-writing`, `independent-editorial-curriculum-review` | Public announcement blast |
| Circle space audit, Access Group setup, arrival flow, author/professor onboarding, multi-domain SSO | `community-builder` | `community-writing`, `author-faculty-onboarding`, `circle-publishing`, `multidomain-community-integration`, `independent-editorial-curriculum-review` | Space delete/rename, member permissions, AI spend > cap |
| SVG architecture diagrams, course artwork, preview screenshot QA | `learning-creative-director` | `educational-visual-direction`, `editorial-reference-research`, `brand-voice-calibration`, `independent-editorial-curriculum-review` | Paid media API spend |
| Student asking for help on a broken lab without dumping answers (**Isolated Learner Room Only**) | `socratic-learner-coach` | `socratic-learner-coach` *(must NOT co-load educator keys or internal rubrics)* | Answer-key bypass refusal |

## Harness Configuration Mapping

1. **Claude Code:** Uses `free-skills/<name>/SKILL.md` frontmatter `description` triggers natively; load project pack hooks or templates via `./install.sh "$PWD"`.
2. **Codex CLI / OpenCode:** Expose via `npx skills add frankxai/claude-skills-library --skill <name> -a codex -y` or point repo `AGENTS.md` to `.claude/skills/`. Keep individual playbooks `on-demand` so startup context stays below Turn-0 budgets.
3. **Gemini CLI / Antigravity:** Compatible with `.claude/skills/<name>/SKILL.md` and canonical substrate `skill-rules.json` keyword/intent routing (`keywords`: `curriculum`, `didactic reduction`, `anti-slop`, `humanize copy`, `circle spaces`, `access group`, `lesson diagram`, `independent review`).
4. **Hermes Agent:** Copy selected `SKILL.md` directories into `~/.hermes/profiles/<profile>/skills/` for isolated educator vs builder vs creative roles. Never co-locate internal maintainer grading rubrics inside student-facing profiles.
5. **OpenClaw:** Vendor only pinned commits verified in `SOURCES.md`; keep `draft-only` publishing enforcement intact.
