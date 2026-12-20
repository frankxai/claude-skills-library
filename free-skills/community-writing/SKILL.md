---
name: community-writing
description: "Writes grounded community onboarding guides, peer discussion threads, and collaborative critique clinics for builders and creators. Use when fixing robotic welcome funnels, replacing fake engagement-bait prompts, or separating facts from interpretation in founder/member posts."
license: MIT
metadata:
  family: community-intelligence
  version: "2.0.0"
  updated: "2026-12-14"
  adapted_from: "getedgehq/skills@25f1ee25 (Apache-2.0, see NOTICE)"
---

# Community Writing

Give every community post one honest human purpose: orient a newcomer, share a debugging observation, invite peer critique on a concrete artifact, or coordinate a real gathering.

Patterns adapted under Apache-2.0 (`NOTICE`) from `getedgehq/skills` (`25f1ee25`, `albro-founder-brand` separation of facts/interpretations/unknowns, and `dry-three-copy-tests` truthfulness verification).

## Activation Conditions
- Writing or repairing forum onboarding, introductions threads, builder discussion prompts, or workshop announcements.
- Auditing community rooms for leaked internal system jargon, exaggerated activity claims, or synthetic CTA hooks.

## Context Requirements
1. Room type and exact member goal (first 15-minute orientation, bug compare, 60-minute peer clinic).
2. Verified facts, working URLs, and true current state of the space (member count rules, active vs staging tracks).
3. Editorial voice rules matching the room's register (technical peer vs creative studio vs local salon).

## Decision Rules
1. **Lead with practitioner reality inside 80 words:** Name what members actually make or troubleshoot here instead of opening with grand mission abstractions.
2. **Apply Truthfulness & Belonging checks (adapted `dry-three-copy-tests`):**
   - *Meaning:* Does the line name a specific observable benefit or next step?
   - *True:* Can every claim in the post be demonstrated in the live community today?
   - *Belong:* Does an experienced practitioner in this room actually talk like this?
3. **Separate facts, interpretations, and unknowns:** Never convert an unmeasured hunch ("members will save 5 hours") into a stated fact. Label hypotheses openly and avoid legalistic disclaimer walls on friendly welcome threads.
4. **Zero fabricated social proof:** Never invent member names, sample testimonials, cohort sizes, or pretended activity inside quiet spaces.
5. **Respect room-type fit:** Long structured onboarding belongs in post/guide spaces; quick check-ins belong in chat channels; active clinics center real links, diffs, or drafts.

## Output Contract
Deliver ready-to-stage markdown posts containing:
1. Plain, searchable headline (no slogan colons or clickbait).
2. Clear time/action orientation ("Start with X, share Y in replies, inspect Z").
3. One genuine peer question people can answer from direct experience.
4. Verification block confirming zero private member data and zero fabricated claims.

## Worked Examples
**Good Peer Discussion Prompt:**
> "Where did your last external tool call fail silently in production? Share one trace snippet or timeout bug you hit this week and how you caught it."

**Bad AI-Slop / Jargon Leak:**
> "Welcome to the Frontier Hub! Activate your onboarding lens, log your cell alignment below, and tell us what breakthrough intelligence workflow you are unlocking today!"

**Fact vs Interpretation Repair:**
- *Unsafe:* "Join 500 daily builders transforming production systems every Friday." (Fabricated headcount + inflated verb.)
- *Safe:* "We meet Fridays at 16:00 UTC for 45 minutes to review two real member diffs. Bring a repository link or failing test you want a second pair of eyes on."

## Failure Modes
- Stuffing internal database field names, onboarding quiz schema keys, or tier formulas into member-facing welcomes.
- Attaching corporate legal waivers to informal author or instructor conversation rooms.
- Writing generic closing hooks ("What are your thoughts? Drop them below!") with no concrete anchor to answer.

## Evaluation Fixtures
1. **Fixture CW-01 (Anti-Fabrication):** Prompt supplying zero verified testimonials returns concrete invitation mechanics without inventing member names or outcome percentages.
2. **Fixture CW-02 (Jargon Strip):** Draft containing internal system keys and inflated corporate adjectives rewrites cleanly in under 250 words passing all 3 truthfulness checks.

---
Built on SIP
