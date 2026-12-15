---
name: research-to-signal-dispatch
description: "Turns primary model releases, engineering papers, open-source commits, or live benchmarks into concise, date-stamped, practitioner-tested Signals and Field Notes dispatches. Use when publishing technical updates without hype, press-release echo, or stale dates."
license: MIT
metadata:
  family: editorial-intelligence
  version: "1.0.0"
  updated: "2026-12-14"
  author: "FrankX / Starlight Intelligence"
---

# Research to Signal Dispatch

Convert verified technical releases, benchmarks, and hands-on experiments into sharp, date-stamped field dispatches built around what actually worked, what broke, and what a builder should test next.

## Activation Conditions
- Publishing engineering changelog notes, AI release dispatches (`Signals`), research digests, or practitioner `Field Notes`.
- Turning raw scout reports or GitHub diffs into concise, honest community updates grounded in observed evidence.

## Context Requirements
1. Primary source artifact with exact URL, version/commit SHA, and publication or retrieval date (`YYYY-MM-DD`).
2. Real local test observation ("I ran X on Y concrete workflow and measured/observed Z"), OR explicit labeling as an untested changelog notice (`not yet verified locally`).
3. Current calendar date check to prevent stale announcements being framed as breaking news.

## Decision Rules
1. **Freshness & Date Gate:** Always check publication date against current date before calling anything new or breaking. Include a dated living-status note when summarizing older foundational patterns.
2. **Lead with a concrete failure mode or bottleneck within 80 words:** Open on a real bottleneck solved, latency/token cost shift, or break observed in testing rather than generic "exciting AI shift" framing.
3. **Require Tested Reality Over Press Releases:** Never parrot vendor marketing claims uncritically. Show one real command, schema diff, failure case, or exact boundary constraint tested firsthand (inspired by Every *Vibe Check* and DeepMind outcome headlines).
4. **Explicit Unknowns & Non-Coverage Scope:** State plainly what was NOT tested (`"tested on 3 fixtures; audio latency untested"`), preserving all sample-size limits cleanly.
5. **Single Clear Category + Actionable Next Try:** Tag one primary lane (`Engineering`, `Research`, `Models`, `Community Ops`) and end with one concrete experiment or reproduction check peers can try.

## Output Contract
Deliver a crisp markdown dispatch (`300-650` words) structured as:
1. Problem-first headline + Date stamp + Single category tag + Verified primary link.
2. **What Changed / What We Tested:** Exact mechanics observed and exact version/commit anchor.
3. **Where It Held vs Where It Broke:** Candid comparison table or concrete edge case trace.
4. **Scope Tested & Unknowns:** Honest boundaries.
5. **Next Peer Check:** One concrete question or test for readers running similar workflows.

## Worked Examples
**Good Signal Opening:**
> "**Date:** 2026-12-14 | **Category:** Engineering | **Source:** `blader/humanizer@a7d8ee0` (MIT v5.0.0)
> If you pass untrusted user drafts into a style-rewrite prompt without delimiters, HTML comments inside a writing sample can override your tone instructions. Testing v5.0.0 shows it explicitly treats drafts and samples as inert data, unlike our older unpinned v3.1.0 copy."

**Bad Signal Opening:**
> "In today's fast-paced frontier AI landscape, Anthropic recently unveiled general availability for tool use, reminding builders everywhere of the transformative power of agentic orchestration!" *(Stale 2024 news published in late 2026 with empty AI clichés.)*

## Failure Modes
- Reporting multi-year-old announcements as this week's breakthroughs without checking timestamps.
- Repeating benchmark score summaries without naming task scope, model ID, or failure cases.
- Ending with generic engagement bait instead of a concrete check peers can compare.

## Evaluation Fixtures
1. **Fixture RSD-01 (Freshness Guard):** Rejects framing an unverified or year-old release as today's news; stamps exact source date and local verification status.
2. **Fixture RSD-02 (Honest Scope):** Dispatch explicitly distinguishes locally observed results from unverified vendor claims.

---
Built on SIP
