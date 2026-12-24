---
name: proportional-verification
description: "Scale local verification to the actual blast radius of a change: skip heavy suites for small reversible styling tweaks, run targeted tests for behavior edits, and push verified fixes promptly without unsolicited refactors."
license: Apache-2.0
---

# Proportional verification

Match verification depth to change risk so agents neither ship untested behavior bugs nor burn laptop RAM running full monorepo builds for trivial edits.

## Blast-radius tiers

- **Tier 1 — Pure prose, docs, or small reversible CSS tweaks** (spacing, color token, opacity, `prefers-reduced-motion` rule): inspect the diff directly and run only fast static/syntax/format checks (`prettier --check`, markdown/manifest validator). Do not trigger multi-minute browser suites locally.
- **Tier 2 — Pure functions, API routes, CLI scripts, or parsers:** require targeted unit tests covering both happy paths and negative/invalid-input cases (`node --test` or single-file `vitest run`), plus schema/lint checks relevant to the touched files.
- **Tier 3 — SSR, auth, money paths, or cross-repo contracts:** run targeted contract tests locally and delegate full `next build` / Playwright E2E to cloud CI on a draft PR when local RAM is in `HOLD` or `BOUNDED`.

## Execution discipline

1. **Stay strictly within scope:** complete the requested change without unsolicited cleanup, adjacent reformatting, or speculative abstractions.
2. **Test changed behavior, not line count:** add unit tests for every new exported API or non-trivial state transition.
3. **Commit and push promptly:** once required local checks and hooks pass, commit and push to the draft PR branch without hoarding fixes across unrelated workstreams. Never bypass git hooks.

## Provenance

Re-expressed from `omnigent-ai/omnigent` (`4614ea9c54cd3ad80642c8437ad4272455077616`, Apache-2.0) proportional verification and hook-safety guidelines, integrated with `c940` RAM-tier build delegation and Starlight's 3-tier verification split.

Built on SIP.
