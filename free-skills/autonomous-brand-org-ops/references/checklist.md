# Autonomous brand org ops verification checklist

## 1. Turn-0 constitution and modular skills

- [ ] Root `AGENTS.md` stays concise (`<= 150 lines`), stating exact build/test commands, editorial voice contract, branch rules, and non-waivable money/security boundaries.
- [ ] Domain procedures live in `.agents/skills/<slug>/SKILL.md` with spec-valid frontmatter, `references/`, and `evals/`.
- [ ] Public-surface scanner blocks private repository URLs, unverified metrics, and inline secrets.

## 2. Worktree isolation and maker != checker gates

- [ ] Parallel agent sessions operate in isolated git worktrees on `agent/<harness>/<scope>` branches branched from `origin/main`.
- [ ] Risk classifier flags `.github/workflows/*`, `package.json`, lockfiles, auth, billing/checkout/pricing, DNS, and legal files (`FRANK_PATHS`) as human-gated.
- [ ] PRs require independent cross-provider review pinned to the exact `headRefOid` SHA; authoring agents never self-approve or self-merge.

## 3. Post-deploy edge QA and handover

- [ ] Edge probe verifies HTTP `200`, canonical link tags, `Vary: Accept` / discovery endpoints, and zero leaked internal links on live production routes.
- [ ] Closing handover records PR URL, exact commit SHA, verification receipts, and any pending 1-click human gates.
