---
name: community-builder
description: "Orchestrates space and access-group architecture, newcomer arrival journeys, human-centered peer discussions, entitlement-aware multi-domain bridging, and draft-first Circle operations. Use when launching, consolidating, or revitalizing an online builder or creator community."
license: MIT
metadata:
  family: flagship-playbook
  version: "1.0.0"
  updated: "2026-12-14"
  author: "FrankX / Starlight Intelligence"
---

# Community Builder

Design and operate a living community where members immediately understand why rooms exist, participate without deciphering internal product jargon, and connect across owned websites cleanly under real platform quotas.

Coordinates `community-writing`, `circle-publishing`, `multidomain-community-integration`, and `independent-editorial-curriculum-review`.

## Activation Conditions
- Structuring or consolidating community spaces, cohorts, partner-educator wings, and access groups.
- Overhauling broken onboarding journeys, quiet launch rooms, or cross-domain community/SSO architectures.

## Context Requirements
1. Verified platform quotas (`space cap`, `custom domains`, `Headless MAU`, `Admin API cap`, `AI credits`).
2. Active vs empty room audit (actual post counts, space types, broken formatting, exposed internal taxonomy).
3. Distinct member segments (hobbyists, engineers, invited faculty/authors, local in-person chapters).
4. Approved community editorial profile + strict human approval gate on live publishes and access changes.

## Decision Rules
1. **Access-Group Multi-Academy over flat public sprawl:** Keep the public lobby small (`3-5` high-signal open rooms) and group dedicated courses/cohorts inside scoped Access Groups so partner academies coexist cleanly beneath platform space limits without overwhelming newcomers.
2. **One human purpose per room & thread:** Every welcome post, prompt, and clinic must give a concrete reason to reply or build inside the first 60 seconds; ban fake member quotes, synthetic cohort counters, and leaked internal schema labels.
3. **Verify platform entitlements before wiring Headless/SSO:** Run `multidomain-community-integration` guards so `0/0` Headless MAU quotas fail closed to clean redirects and edge SWR caches protect Admin API limits.
4. **Proof before ceremony:** Stage one sharp 15-minute arrival journey, one peer debugging discussion, and one repeatable clinic format before spinning up secondary tracks.
5. **Draft-first & human-gated mutations:** Stage all space renames, Access Group plans, and rewritten posts for human 1-click signoff via `circle-publishing`.

## Orchestration Workflow (5 Stages)
1. **Audit Entitlements & Rooms:** Verify actual platform limits, space activity, and API/credit balances; map Keep-and-Gate Access Group consolidation.
2. **Architect Multi-Domain Bridge:** Design server-side cached projections and fail-closed SSO/redirect behavior (`multidomain-community-integration`).
3. **Author Core Member Journeys:** Write onboarding guide, peer discussion, and collaborative clinic using `community-writing` + `brand-voice-calibration`.
4. **Stage & Visually Inspect:** Push draft-only updates with sanitized markup and bounded credit ceilings (`circle-publishing`), capturing rendered screenshots.
5. **Independent Review & Approval Sheet:** Run `independent-editorial-curriculum-review` on text + DOM screenshots and deliver an exact 1-click human approval sheet.

## Output Contract
Deliver:
1. Platform entitlement & space/access-group capacity blueprint.
2. Tested multi-domain cache/auth gateway module + architecture diagram.
3. Staged Draft onboarding, discussion, and clinic artifacts (`Draft` status verified).
4. Clear 1-click approval sheet separating automated staging from human-gated live mutations.

## Worked Example
**Scenario:** Consolidating 30 spaces across a developer community without deleting partner course wings.
- Keep 4 open lobby rooms (`Start Here`, `Introductions`, `Discussions`, `Events`), organize 5 specialized Access Groups (`3` rooms per academy wing + room headroom reserved for visiting educators), wire `15m` SWR edge cache across web front doors, and stage a rewritten draft arrival guide capped at `<= 200` AI credits.

## Failure Modes
- Publishing uncached Admin API calls into static marketing sites and burning monthly rate limits.
- Inviting strangers into 20 near-empty rooms instead of gathering them into 4 active conversations.
- Silently triggering email blasts or billing tier changes during automated maintenance runs.

## Evaluation Fixtures
1. **Fixture CB-01 (Space-Cap Compliance):** Proposed Access Group topology fits strictly inside platform max-space limits with reserve slots clearly counted.
2. **Fixture CB-02 (Honest Arrival):** Onboarding draft uses zero fabricated cohort metrics and stays strictly in Draft pending human signoff.

---
Built on SIP
