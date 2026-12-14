---
name: multidomain-community-integration
description: "Architects cache-aware, entitlement-aware multi-domain integrations bridging hosted communities (Circle) and owned web apps (Next.js, Cloudflare, Supabase). Use when preventing Admin API overages, handling zero Headless MAU quotas, or separating identity across multiple domains."
---

# Multidomain Community Integration

Connect multiple web properties cleanly to one community backend without burning monthly API request quotas, exposing admin tokens to browsers, or crashing on unmetered/unprovisioned Headless quotas.

## Activation Conditions
- Connecting external brand sites or academies to Circle spaces, events, or member authentication.
- Resolving `0/0` Headless MAU limits, Admin API request spikes (`5,000/mo`), or cross-domain SSO architecture.

## Required Inputs
- Verified account entitlement snapshot (`Admin API limit`, `Headless MAU limit`, `5-domain allowlist`).
- Domain list specifying which sites share community access vs remain decoupled.

## Evidence Requirements
1. Verify Headless MAU quota > 0 and vendor Terms clearance before shipping client-side Headless auth code; fail closed to native redirects while quota reads `0/0`.
2. Put a server-side Stale-While-Revalidate cache + in-flight request coalescer + monthly budget circuit breaker (`70%` warn / `85%` cutoff) in front of every Admin API projection.
3. Prove behavior with automated unit tests covering origin allowlists, request coalescing, and budget exhaustion fallbacks.

## Examples
**Good:** *Check `headlessMauLimit === 0` at gateway boot, serve public event cards from 15-minute SWR edge cache across 5 sites (1 upstream fetch for N concurrent hits), and fail closed at 85% monthly API budget.*  
**Bad:** *Embed Admin v2 tokens or uncached Circle API calls inside client React components across five sites.*

## Failure Modes
- Assuming Business plan UI domain boxes automatically mean Headless MAUs are provisioned without checking `/settings/billing`.
- Burning domain slots on loosely related brands that belong on standalone auth.
- Omitting single-flight deduplication during traffic bursts.

## Acceptance Tests
1. Unit tests verify unauthorized origins and `0/0` Headless quotas fail closed with zero upstream leaks.
2. Concurrent misses across allowed domains coalesce to a single upstream fetch.
3. Monthly budget breaker stops upstream calls at `>= 85%` and serves stale cache or native redirect cleanly.

## Handoff Contract
- **Produces:** Entitlement report (`CIRCLE_INFRA_AND_CREDITS_<date>.md`), gateway module, SVG topology, and passing unit tests.
- **Next skill:** Verify via `independent-editorial-curriculum-review`.
