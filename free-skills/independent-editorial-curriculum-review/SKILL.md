---
name: independent-editorial-curriculum-review
description: "Executes unbiased editorial, pedagogical, technical, and visual audits from a separate reviewer context, outputting separated audit findings and clean revised deliverables plus named-reviewer signoff gates. Use before publishing lessons, onboarding copy, or community gateways."
license: MIT
metadata:
  family: community-intelligence
  version: "2.0.0"
  updated: "2026-12-14"
  adapted_from: "learning-commons-org/agent-skills@1f65ee88 (Apache-2.0, see NOTICE), twe-nextgen/skills@541e1ddf (MIT), alirezarezvani/claude-skills@40b19f35 (MIT), getedgehq/skills@25f1ee25 (Apache-2.0, see NOTICE)"
---

# Independent Editorial and Curriculum Review

Prevent self-grading bias by reviewing real files, tests, and rendered captures in a separate context against explicit external benchmarks and binary pass/fail rubrics.

Patterns adapted with attribution from `learning-commons-org/agent-skills` (`1f65ee88`, Apache-2.0 `NOTICE`, separated `audit-<slug>.md` and `revised-<slug>.md` artifacts + binary criterion CSVs), `twe-nextgen/skills` (`541e1ddf`, MIT, persona friction walkthrough & "documentation wearing a course's clothes" check), `alirezarezvani/claude-skills` (`40b19f35`, MIT, named-reviewer open-blocker human gate), and `getedgehq/skills` (`25f1ee25`, Apache-2.0 `NOTICE`, honest tie/negative-result reporting).

## Activation Conditions
- Signing off courses, onboarding sequences, documentation hubs, multi-domain gateways, or evaluation runs.
- Running blind A/B/C/D comparisons across unassisted vs skill-assisted vs orchestrated outputs.

## Context Requirements
1. Exact file paths to full authored artifacts (prose, `starter/`, `solution/`, `test/`, rendered PNG captures).
2. Deterministic check outputs (`verify_anti_slop`, unit tests, build logs).
3. Explicit reference benchmarks (`REFERENCE_LIBRARY`) and binary rubric criteria (`rubric-criteria.csv` or `references/eval-fixtures.json`).
4. Named human reviewer identifier when closing any blocking ship gate.

## Decision Rules
1. **Separate context & read full artifacts:** Never review from author summaries. Inspect exact files, test outputs, and actual screenshots in a fresh reviewer turn or clean subagent.
2. **Walk through the learner/member persona first:** Flag every point where a real practitioner would skim, stall, or close the tab. Specifically call out **"documentation wearing a course's clothes"** whenever 3+ consecutive units explain configuration features without forcing a real decision or exercise.
3. **Require separated artifacts on repairs:** Write diagnosis (`audit-<slug>.md`) separately from the clean teaching/community text (`revised-<slug>.md`) so change notes never pollute learner-ready materials.
4. **Fail closed on blockers & never invent lift:** Refuse signoff if any severity-1 defect (broken command, symbol drift, fabricated metric, privacy leak, pseudoscience claim, or missing named reviewer) remains open. If comparative arms tie, report `Tie (no lift demonstrated)` candidly rather than forcing a winner.
5. **Reject self-awarded scores:** Never state "99/100" or "zero flaws"; always publish a concrete **Remaining Weaknesses** section.

## Output Contract
Produce two distinct files plus a short summary:
1. `audit-<slug>.md`: Binary rubric pass/fail table, line-cited defects ranked by severity (`BLOCKER` / `MAJOR` / `MINOR`), persona friction log, deterministic check outcomes, and explicit **Remaining Weaknesses**.
2. `revised-<slug>.md`: Clean revised deliverable ready to stage without inline review clutter.
3. Short verdict line naming open blockers or confirming readiness for named human gate signoff.

## Worked Examples
**Independent Finding Example (Accepted):**
- *Blocker B1:* Lesson prose references `guard.wrap()` on line 42, while `solution/guard.js` exports `createGuard()`. Fails code-to-prose drift check.
- *Major M1 (Persona Friction):* Sections 2-4 describe API flags in sequence with zero learner decision or failing test ("documentation wearing a course's clothes").
- *Honest Comparative Verdict:* "Arm C and Arm D tied 5/5 on Claim Honesty; Arm D reduced defect count on visual alignment but cost 2.4x token budget."

## Failure Modes
- Letting the authoring agent simulate agreement with itself in the same context window.
- Auditing prose edits without checking rendered viewport captures or running unit tests.
- Hiding ties or marginal regressions behind inflated qualitative summaries.

## Evaluation Fixtures
Deterministic & blind regression fixtures live in `references/eval-fixtures.json`.

---
Built on SIP
