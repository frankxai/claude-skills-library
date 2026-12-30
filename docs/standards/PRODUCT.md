# Product standard: claude-skills-library

Who it serves: people who want a skill they can install and trust.
What a visitor gets in the first screen: what is here, how many, and how to install one.
What this repo must never do: list a skill it has not validated, or copy work without its licence.

## Targets

Each row is a number, the command that measures it and where the number comes from.

| Target | Number | Measured by |
|---|---|---|
| Skills that break the spec | 0 | `python3 scripts/validate_skills.py` |
| Broken internal links | 0 | `python3 scripts/check_links.py` |
| README counts that disagree with the files | 0 | `python3 scripts/check_counts.py` |

All three are existing gates in `.github/workflows/validate.yml`.

## Done means

A change is done when `.claude/skills/verify` passes, every target holds, and a stranger can follow the acceptance criteria in the PR.
