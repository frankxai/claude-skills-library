---
name: subagent-two-stage-review
description: "Execute complex multi-unit plans with fresh-context worker sessions and two separated review gates: Stage 1 verifies strict spec compliance before Stage 2 audits code quality and edge cases."
license: MIT
---

# Subagent two-stage review

Prevent self-grading drift and premature "looks good" approvals by splitting implementation from two sequential, independent review passes.

## Execution rhythm

1. **One bounded unit per fresh worker:** hand a subagent only the exact file paths, constraints, and acceptance checks for its slice rather than leaking sprawling chat history.
2. **Maker never checks:** the worker commits in its worktree and runs the repo's local gate, but never signs off its own PR.
3. **Stage 1 — Spec compliance audit (run first):** compare `git diff origin/main..HEAD` against the written brief:
   - Was every required behavior implemented with zero missing edge-case flags?
   - Did the worker sneak in unrequested files, dependency bumps, or secret/path leaks?
   - If Stage 1 fails, fix spec drift before evaluating style or refactoring.
4. **Stage 2 — Code quality and refutation audit (run second):** only after Stage 1 passes, run the repo gate independently, check error handling, input boundaries, reduced-motion/a11y states, and test one negative case. Require an explicit `PASS` or `REFUTED` verdict with a stated `Gap:`.

## Provenance

Re-expressed from `obra/superpowers` (`22f0b463e7a5e579904dd6211a520321035526f7`, MIT) `subagent-driven-development` two-stage reviewer workflow, wired directly to Starlight's maker-not-checker rule and `outside-judge` evidence contract.

Built on SIP.
