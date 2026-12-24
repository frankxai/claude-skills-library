---
name: ci-review-reaction-loop
description: "React deterministically to CI failures and PR review threads: inspect exact failing job logs, classify real regressions vs pre-existing repo advisories, push minimal fix commits on the same branch, and cap retries."
license: Apache-2.0
---

# CI and review reaction loop

Turn red checks and automated review comments into bounded, evidence-backed fixes on the existing PR branch rather than opening duplicate PRs or guessing from status summaries.

## Reaction sequence

1. **Read exact job logs first** — run `gh pr view <n> --json statusCheckRollup` and `gh run view <runId> --job <jobId> --log-failed`. Never guess why a check failed from its job title alone.
2. **Classify the failure** into one of three buckets:
   - **Code or format defect in our diff** (e.g., Prettier mismatch, TypeScript error, unit test regression): fix immediately in the worktree, re-run the local check, commit, and push to the same branch.
   - **Pre-existing repo-wide block** (e.g., `pnpm audit` high advisory in unrelated workspace packages): document the exact advisory, package path, and PR number; do not touch unrelated dependencies unless dependency remediation is the slice's explicit goal.
   - **Transient runner failure**: verify before requesting one rerun.
3. **Bounded retry cap** — allow at most 2 automated worker fix rounds on the same failing gate. If the same gate fails twice, stop, preserve logs, and move the session to `Needs attention`.
4. **Same-branch discipline** — always push follow-up fixes to the existing `agent/<harness>/<scope>` branch so review history and Vercel previews stay unified; never open a second PR for the same task.

## Provenance

Re-expressed from `ComposioHQ/agent-orchestrator` (`94437220ea1ac27a4d9163da99ee8d00a4d8b624`, Apache-2.0) CI/review feedback routing loop, adding Starlight's three-way failure classification, 2-retry ceiling, and same-branch anti-duplication guard.

Built on SIP.
