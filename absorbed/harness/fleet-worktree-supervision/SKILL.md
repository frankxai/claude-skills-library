---
name: fleet-worktree-supervision
description: "Supervise parallel agent runs with isolated git worktrees, single-root state containment, and lane-based session visibility without adding a competing coordinator. Use when dispatching multi-repo or multi-branch agent fleets."
license: Apache-2.0
---

# Fleet worktree supervision

Run parallel workers safely by isolating every session's filesystem, branch, and runtime state while keeping Starlight's single-chair governance intact.

## Worktree and branch isolation

- Every write-capable session gets its own git worktree branched from `origin/main` as `agent/<harness>/<scope>`. Never let two concurrent workers write inside one checkout.
- Keep all orchestration state, logs, manifests, and worktree directories inside one bounded root (`~/.agent-harness/` or `~/.starlight/`), never scattered across OS app-data folders or repository trees.
- Before spawning a worker on `c940`, run `capacity.mjs`: `HOLD` (< 4 GiB free RAM) stops spawns, `BOUNDED` (4–6 GiB) allows 1 sequential lane, `ALLOW` (> 6 GiB) caps local lanes at 2.

## Session lane board

Group active fleet sessions into four explicit states so a human operator sees only what needs action:

1. **Working** — worker active inside its worktree under a wall-clock timeout and process-tree kill guard.
2. **Needs attention** — gate failed twice, merge conflict detected, or human-button gate reached (money, secrets, merge, publish).
3. **Ready for review** — commits ahead > 0, clean worktree (`dirty = 0`), repo gate green, and independent verifier returned `PASS`; draft PR opened.
4. **Clean no-op** — parity check confirmed zero drift; zero commits and zero orphan worktrees left behind.

## Provenance

Re-expressed from `ComposioHQ/agent-orchestrator` (`94437220ea1ac27a4d9163da99ee8d00a4d8b624`, Apache-2.0) worktree-per-session and lane-board model, adapted to Starlight's RAM capacity gates, `~/.agent-harness` root containment, and one-chair doctrine.

Built on SIP.
