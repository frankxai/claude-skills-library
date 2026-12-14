---
name: circle-publishing
description: "Stages Circle.so community drafts, courses, tags, and space inventories safely in Draft mode with strict API, permission, and AI-credit controls. Use when inspecting Circle spaces, updating Draft posts via Circle MCP or browser automation, or verifying billing and AI credit caps."
---

# Circle Publishing

Operate Circle communities cleanly as a disciplined administrator. Keep every new or edited asset in Draft mode until a human owner explicitly approves publishing, messaging, billing, or permission changes.

## Activation Conditions
- Auditing Circle spaces, course lessons, API tokens, or billing/credit limits.
- Staging Draft posts or updating Draft course copy via `circle-mcp` or verified browser automation.

## Required Inputs
- Target Circle community URL, space slug or lesson ID, and explicit pre-reviewed copy from `community-writing` or `technical-lesson-production`.
- Live billing/credit budget cap when using Circle AI features (for example `<= 200` credits).

## Evidence Requirements
1. Record exact pre-flight and post-flight billing balances (`Admin API requests`, `Spaces used/limit`, `Headless MAU used/limit`, `Circle AI credits`) directly from `/settings/billing`.
2. Confirm every mutated post or lesson remains strictly unpublished (`Post in draft mode`).
3. Respect protected draft IDs and never overwrite existing published lessons silently.

## Examples
**Good:** *Verify the live pre-pilot billing credit balance, update the Draft onboarding post without publishing, re-check the settled balance to verify credit spend stayed under the approved cap, and inspect the rendered draft screenshot.*  
**Bad:** *Run bulk Circle AI threads until credits hit zero, publish straight to live feeds, or click billing upgrade modals.*

## Failure Modes
- Leaving `<code>` tags in HTML bodies (Circle silently strips them; use fenced code blocks or `<pre>`).
- Trying to post long-form drafts into Chat spaces (check space type first).
- Generating copy directly in Circle AI without an approved editorial constitution, producing generic AI prose.

## Acceptance Tests
1. Live readback confirms target post/lesson is still in Draft status with exact expected title and body.
2. Exact before-and-after Admin API & AI credit usage is logged within the authorized cap (e.g., logging initial and settled balances from `/settings/billing` and halting spend at `<= 200` credits).
3. Zero emails, invites, billing mutations, deletions, or member permission edits executed without human approval.

## Handoff Contract
- **Produces:** Verified Draft URLs, exact space/lesson IDs, and recorded billing/credit receipt.
- **Next skill:** Hand to `multidomain-community-integration` or `independent-editorial-curriculum-review`.
