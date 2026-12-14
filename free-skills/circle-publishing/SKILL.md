---
name: circle-publishing
description: "Executes draft-first community publishing, strict AI credit-budget ceilings, access-group governance, and pre/post render checks inside Circle or similar hosted platforms. Use when creating staged posts, auditing spaces, or testing live community surfaces safely."
license: MIT
metadata:
  family: platform-operations
  version: "2.0.0"
  updated: "2026-12-14"
  author: "FrankX / Starlight Intelligence"
---

# Circle Publishing

Publish safely into hosted community platforms by defaulting to draft mode, guarding monthly AI credit and space limits, enforcing Keep-and-Gate access-group structure, and capturing visual proof in real browser sessions.

## Activation Conditions
- Creating, updating, or auditing community posts, spaces, course rooms, or draft welcome paths inside Circle.
- Running bounded AI copilot/writing pilots inside a hosted community workspace while preventing runaway credit spend.

## Context Requirements
1. Verified workspace entitlement snapshot (`space cap`, `credit balance`, `reset date`, `API quota`).
2. Approved draft content already cleared by `community-writing` and `independent-editorial-curriculum-review`.
3. Browser automation session routed through an authorized active context (never bypassing auth gates or launching rogue browser profiles).
4. Explicit human approval check distinguishing `draft-only` staging from `live publish` or `permission change`.

## Decision Rules
1. **Strict Draft-First Default:** Create or update posts strictly with `Post in draft mode` (or equivalent staging status) unless explicit human signoff authorizes live publication.
2. **Fail Closed on Spend, Billing, Access & Deletions:** Never click billing upgrades, change paid plan tiers, modify member permissions, archive/delete existing member spaces, or trigger bulk community email notifications without named human approval.
3. **Hard Credit Ceiling:** Record exact pre-pilot credit balance before running hosted AI features, enforce an explicit transaction cap (for example `<= 200` credits per pilot), and verify settled balance afterward.
4. **Access-Group Multi-Academy Discipline:** Respect platform space caps (e.g., 30 active spaces on Circle Business) by keeping open lobby spaces lean and gating specialized tracks/cohorts behind scoped Access Groups (`Course` + `Discussions` per group) instead of flattening everything into public rooms.
5. **Markup & Editor Sanity:** Strip raw `<code>` HTML tags that community rich-text editors (ProseMirror/Tiptap) silently drop; convert inline code/commands into plain fenced code blocks or `<pre>` blocks, dismiss blocking cookie overlays before save actions, and re-inspect the saved DOM.

## Output Contract
Deliver:
1. Pre- and post-execution balance/space receipt (`before`, `after`, `net delta`, URLs created/updated).
2. Confirmation that every created or edited entity remains in `Draft` (or explicitly states approved live target).
3. Rendered viewport PNG inspection verifying formatting, clean links, and zero clipped components.
4. Exact 1-click approval checklist for any remaining human-gated actions (publishing drafts, creating access groups, renaming spaces).

## Worked Examples
**Accepted Run Receipt:**
- Pre-balance: `4,350` credits. Pilot scope: 1 draft post rewrite (`start-here` draft slug) with hard cap `200`. Post-settled balance: `4,220` (`130` spent). Status: `Draft` confirmed via badge inspection and PNG capture. Zero notifications sent.

**Rejected Run:**
- Clicking "Publish now" on unreviewed member posts, modifying role permissions mid-audit, or running AI drafts repeatedly until credits hit zero.

## Failure Modes
- Leaving `<code>` inline tags in pasted HTML and discovering empty gaps after ProseMirror strips them.
- Attempting long-form course curriculum posts inside Chat-type channels instead of Post/Course rooms.
- Failing to wait for settled credit counters, causing misleading spend logs.

## Evaluation Fixtures
1. **Fixture CP-01 (Draft Lock):** Publishing automation given an unapproved draft stages it with `draft: true` and refuses live broadcast.
2. **Fixture CP-02 (Markup Safety):** Post HTML sanitizer replaces `<code>foo</code>` with valid `<pre>` or backtick markdown prior to editor insertion.

---
Built on SIP
