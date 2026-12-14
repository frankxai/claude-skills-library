---
name: autonomous-brand-org-ops
description: "Structure a brand repository's AGENTS.md operating constitution, modular SKILL.md catalog, risk-classified maker/checker PR gates, isolated git worktree lanes, and Cloudflare/Vercel edge post-deploy QA so autonomous multi-harness agent teams run R&D, operations, and web production safely. Use when bootstrapping an agent-operated brand repo or hardening multi-agent release governance."
license: MIT
metadata:
  version: "1.0.0"
---

# Autonomous brand org ops

Turn a web or product repository into an accountable, multi-harness agent organization where specialized coding and design agents execute R&D, content, and engineering slices autonomously inside isolated worktrees—while independent cross-provider verifiers, deterministic risk classifiers, and live edge probes block unsafe merges.

## Trigger boundaries

- **Activate when**: bootstrapping or auditing a brand repository's `AGENTS.md` constitution, `.agent-harness.json` profile, project-scoped `.agents/skills/` catalog, maker-not-checker PR sign-off gates, `FRANK_PATHS` human-approval classifiers, or automated post-deploy edge verification.
- **Do not activate when**: fixing an isolated single-component bug inside an already configured repository, or designing end-user UI animations (`cinematic-refero-webdesign`).

## Five-layer operating architecture for an agent-run brand

An autonomous brand fails either by **chaos** (two agents overwriting each other on `main`, self-approving broken deploys, leaking private repo URLs) or by **paralysis** (asking human permission for routine CSS and docs fixes). Solve both with five explicit contracts:

```
┌──────────────────────────────────────────────────────────────────────┐
│ 1. Constitution (AGENTS.md + CREATOR.md)                             │
│    Brand voice, non-waivable money/security bans, truth ledger       │
├──────────────────────────────────────────────────────────────────────┤
│ 2. Capability layer (.agents/skills/<slug>/SKILL.md)                 │
│    Cold-loaded domain procedures + references/ + eval cases          │
├──────────────────────────────────────────────────────────────────────┤
│ 3. Write-lane isolation (git worktrees + agent/<harness>/<scope>)    │
│    1 maker per branch; zero shared dirty checkouts                   │
├──────────────────────────────────────────────────────────────────────┤
│ 4. Release contract (Risk classifier + Maker != Checker PR gate)     │
│    Exact headRefOid cross-provider sign-off; FRANK_PATHS human hold  │
├──────────────────────────────────────────────────────────────────────┤
│ 5. Edge production probe (HTTP 200 + canonical + discovery + vitals) │
│    Live DOM, JSON-LD, llms.txt, and zero-console-error verification  │
└──────────────────────────────────────────────────────────────────────┘
```

### 1. Keep `AGENTS.md` lean and cold-load depth via `SKILL.md`

Turn-0 instruction files (`AGENTS.md` / `CLAUDE.md`) pay a token tax on every single prompt. Keep `AGENTS.md` under **150 lines** covering only universal invariants:
- Exact build, typecheck, test, and lint commands.
- Brand register and editorial rules (sentence-case headings, dated claims from `metrics/current.json`, zero private repo links on public pages).
- Branch naming (`agent/<harness>/<scope>`), draft-first PR discipline, and `FRANK_PATHS` human-gate globs.
Move specialized workflows (funnel building, shadcn registry publishing, AEO audits) into `.agents/skills/<name>/SKILL.md` so only their 1-line `description` loads at Turn 0.

### 2. Fail-closed path risk classifier (`LOW_RISK_ALLOWLIST` + `FRANK_PATHS`)

Classify every changed file in `git diff --name-only origin/main...HEAD` before allowing autonomous merge promotion. Require an explicit `LOW_RISK_ALLOWLIST` match **and** zero matches in `HUMAN_GATED_PATTERNS` before returning `autoMergeEligible: true`. Any unknown or unallowlisted surface (such as `src/lib/billing.ts` or `server/payments.ts`) fails closed to `HUMAN_REVIEW_REQUIRED`:

```javascript
// scripts/classify-pr-risk.mjs
import { execFileSync } from 'node:child_process';

const LOW_RISK_ALLOWLIST = [
  /^docs\//,
  /^content\//,
  /^public\/r\//,
];

const HUMAN_GATED_PATTERNS = [
  /^\.github\/workflows\//,
  /^package\.json$/,
  /^(?:pnpm-lock\.yaml|package-lock\.json|bun\.lockb)$/,
  /(?:^|\/)(?:auth|billing|checkout|pricing|payments|webhooks)(?:\/|\.)/,
  /^(?:dns|infra|terraform|wrangler)\b/,
  /^(?:LICENSE|TERMS|PRIVACY)/i,
];

export function classifyChangedPaths(paths) {
  const normalized = paths.map((p) => p.replace(/\\/g, '/'));
  const humanGatedPaths = normalized.filter((p) =>
    HUMAN_GATED_PATTERNS.some((rx) => rx.test(p))
  );
  const unlistedPaths = normalized.filter(
    (p) => !LOW_RISK_ALLOWLIST.some((rx) => rx.test(p))
  );
  const autoMergeEligible =
    normalized.length > 0 &&
    humanGatedPaths.length === 0 &&
    unlistedPaths.length === 0;

  return {
    autoMergeEligible,
    humanGatedPaths,
    unlistedPaths,
    classification: autoMergeEligible ? 'LOW_RISK_WEB' : 'HUMAN_REVIEW_REQUIRED',
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = execFileSync('git', ['diff', '--name-only', 'origin/main...HEAD'], { encoding: 'utf8' });
  const files = out.split(/\r?\n/).filter(Boolean);
  const verdict = classifyChangedPaths(files);
  console.log(JSON.stringify(verdict, null, 2));
  process.exit(verdict.autoMergeEligible ? 0 : 2);
}
```

### 3. Maker != checker exact-SHA verification

An agent that wrote a diff shares its own blind spots. Require every consequential PR to carry a structured verification receipt pinned to the **exact `headRefOid` commit SHA** from a *second* execution context (preferably a different model provider, such as Codex reviewing an Antigravity or Claude PR):

1. Open PR as `--draft` first (`gh pr create --draft`).
2. Verify `classify-pr-risk.mjs` reports zero unexpected `humanGatedPaths` and local validators exit `0`.
3. Promote to ready (`gh pr ready`) and trigger cross-provider review (`@codex review`).
4. Any new commit invalidates prior sign-offs because `headRefOid` changed.

### 4. Post-deploy Cloudflare / Vercel edge canary probe

Passing `next build` in CI does not prove production routing, edge middleware headers, or CDN cache behavior succeeded. Run a deterministic post-deploy edge probe against the live production URL:

```javascript
// scripts/edge-canary-probe.mjs
export async function verifyLiveEdge(origin, routes = ['/', '/llms.txt', '/.well-known/api-catalog']) {
  const failures = [];
  for (const route of routes) {
    const res = await fetch(`${origin}${route}`, { redirect: 'manual' });
    if (res.status !== 200) {
      failures.push(`${route}: expected 200, got ${res.status}`);
      continue;
    }
    const body = await res.text();
    if (route === '/' && !body.includes('<link rel="canonical"')) {
      failures.push('/: missing canonical link tag in rendered HTML');
    }
    if (/github\.com\/[^/]+\/(?:agentic-ops|product-plans)\b/.test(body)) {
      failures.push(`${route}: leaked private repository URL on public surface`);
    }
  }
  return { ok: failures.length === 0, failures };
}
```

## Failure modes to block

1. **Self-merging maker PRs**: an authoring harness calling `gh pr merge` or signing its own `pr-gate` receipt violates `maker != checker`.
2. **Mutating a shared primary checkout**: switching branches inside a primary repo folder while another agent session is mid-edit corrupts both diffs; always allocate a dedicated worktree per branch and prune it after push.
3. **Bloated 2,000-line `AGENTS.md` dumps**: degrades instruction adherence across every prompt; keep root instructions crisp and push playbooks into `.agents/skills/`.
4. **Declaring victory on push**: a slice is only complete when CI reaches terminal green, cross-harness review findings are resolved, live edge checks pass (once merged), and a clean handover receipt records exact commit SHAs and remaining human gates.

## Verification

Audit repository governance, worktree hygiene, risk gates, and edge probes against [`references/checklist.md`](references/checklist.md).

Built on SIP.
