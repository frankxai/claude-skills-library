---
name: independent-editorial-curriculum-review
description: "Executes unbiased comparative editorial, pedagogical, technical, and visual reviews in clean reviewer contexts. Use before signing off courses, community campaigns, onboarding flows, or gateway architectures, and explicitly report remaining weaknesses rather than self-awarding scores."
---

# Independent Editorial and Curriculum Review

Never grade your own homework or claim `99/100` by assertion. Place real artifacts and primary external references in a separate reviewer context, test deterministically first, and publish honest remaining gaps alongside fixes.

## Activation Conditions
- Signing off any flagship module, community onboarding overhaul, multi-domain gateway, or skill suite.
- Checking whether revised prose truly cured AI slop when compared directly against Anthropic, fast.ai, Linear, or Stripe Press benchmarks.

## Required Inputs
- Exact file paths for authored prose, starter/solution/test code, rendered PNG screenshots, and reference benchmarks (`REFERENCE_LIBRARY`).
- Output from deterministic linters (`verify_anti_slop.py --strict`, `node --test`, `vitest`).
- Explicit sample fixtures (`references/eval-fixtures.json`).

## Evidence Requirements
1. Reviewers must inspect actual files and rendered screenshots, never summaries alone.
2. Compare directly against named external benchmarks on clarity, pedagogical sequencing, and human tone.
3. Record specific line/file defects, verify applied fixes, and publish an explicit **Remaining Weaknesses** list.

## Examples
**Good:** *"Reviewer caught literal backticks in `preview.html` footer and border collision in SVG Box 5; fixed both, re-verified screenshot `03`, and noted remaining weakness: Music Academy lacks worked audio stems yet."*  
**Bad:** *"Subagents agree everything achieves 99/100 excellence with zero flaws remaining."*

## Failure Modes
- Letting the authoring agent simulate agreement with itself in the same context.
- Ignoring rendered visual captures while relying solely on passing unit tests.
- Hiding unresolved structural dependencies or live-site gaps to look complete.

## Acceptance Tests
1. Deterministic anti-slop, code tests, and skill validators ran cleanly after final edits.
2. Separate reviewer roles returned concrete line-level critiques comparing against primary references and fixtures in `references/eval-fixtures.json`.
3. Final report contains exact URLs, file paths, unresolved decisions, and named remaining weaknesses.

## Handoff Contract
- **Produces:** Independent review dossier (`INDEPENDENT_REVIEW_<date>.md`) + updated remediation diffs.
- **Next skill:** Hand verified artifacts and open decisions to the human owner for approval.
