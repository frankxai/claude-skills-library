---
name: multidomain-community-integration
description: "Architects cache-aware, entitlement-aware multi-domain integrations connecting hosted communities with owned web apps (Next.js, Cloudflare, Supabase). Use when avoiding Admin API quota exhaustion, handling 0/0 Headless MAU limits, or isolating identity across distinct brand domains."
license: MIT
metadata:
  family: platform-operations
  version: "2.0.0"
  updated: "2026-12-14"
  author: "FrankX / Starlight Intelligence"
---

# Multidomain Community Integration

Bridge external web properties to one community platform cleanly without exhausting monthly Admin API budgets, leaking server secrets into browser bundles, or crashing on unprovisioned Headless MAU allowances.

## Activation Conditions
- Connecting owned brand websites or learning portals to hosted community spaces, events, or SSO flows.
- Resolving `0/0` Headless MAU entitlements, preventing Admin API overages (e.g., `5,000` requests/month caps), or partitioning identity across multiple domains (`allowlist`).

## Context Requirements
1. Verified platform plan entitlements (`Admin API monthly cap`, `Headless API MAU limit`, `custom domain allowlist`).
2. List of domains distinguishing which sites share member session identity vs link out via public redirects.
3. Auth & edge deployment topology (`Next.js` App Router, `Cloudflare Workers`, `Supabase Auth`).

## Decision Rules
1. **Entitlement Fail-Closed Guard:** Check `headlessMauLimit > 0` (and paid feature terms) at gateway startup. While Headless MAU reads `0/0`, disable direct client-side Headless SDK token issuance and fail closed to clean hosted/SSO redirect links.
2. **Atomic Budget Circuit Breaker + SWR Coalescing:** Place every Admin API read behind a server-side Stale-While-Revalidate cache + in-flight promise coalescer + atomic monthly counter (`70%` warning threshold, `85%` fail-closed cutoff serving cached/stale snapshots rather than burning remaining budget). Increment budget atomically *before* dispatching upstream calls to prevent concurrent race overruns.
3. **Never Leak Admin Secrets Client-Side:** Keep Admin v2 / Bearer tokens strictly on server routes or Workers. Expose only sanitized public projection JSON (`{ spaceSlug, eventTitle, nextSessionAt }`) with strict CORS/origin allowlists.
4. **Preserve Domain Cap Budget:** Allocate hosted custom/sub-domain slots (`<= 5`) only to properties genuinely sharing unified community auth; route independent standalone sites through Supabase/OIDC federation + clean outbound links.

## Output Contract
Produce:
1. Architecture decision summary + SVG data-flow diagram (`Browser -> Edge SWR Cache + Atomic Budget -> Platform API`).
2. Verified server gateway module (`TypeScript` / `Edge` compatible) implementing origin validation, single-flight coalescing, SWR TTLs, and `0/0` Headless fail-closed routing.
3. Automated unit test suite covering origin rejection, concurrent request coalescing (`N` hits = `1` upstream fetch), atomic budget race resistance, and cutoff fallback.

## Worked Examples
**Verified Pattern:**
- `createCommunityGateway({ monthlyCap: 5000, cutoffRatio: 0.85, headlessMauLimit: 0 })` reserves 1 unit synchronously before issuing upstream HTTP fetch, coalesces 25 simultaneous page loads across 5 brand sites into 1 API call cached for 900s, and switches `/auth/headless` cleanly to safe redirect mode when `headlessMauLimit === 0`.

**Broken Pattern:**
- Fetching `/api/admin/v2/posts` directly inside `useEffect` across five websites with zero shared cache, burning the entire monthly quota in under two hours.

## Failure Modes
- Checking budget counter asynchronously after `await fetch()`, allowing concurrent bursts to overshoot the cap.
- Assuming custom domain fields in plan UI automatically activate Headless MAU billing entitlements without checking `/settings/billing`.
- Passing raw member emails or internal tags inside public projection endpoints.

## Evaluation Fixtures
1. **Fixture MCI-01 (Concurrency Budget Atomicity):** 10 parallel gateway requests hitting at `remainingBudget = 1` execute at most `1` upstream fetch and return cached/blocked responses for the remaining `9` without overshooting cap.
2. **Fixture MCI-02 (Zero Headless Fallback):** Setting `headlessMauLimit: 0` cleanly returns `{ mode: "redirect", headlessEnabled: false }` instead of throwing runtime auth errors.

---
Built on SIP
