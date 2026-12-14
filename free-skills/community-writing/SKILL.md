---
name: community-writing
description: "Writes human-centered onboarding posts, technical discussions, and collaborative peer clinic formats for builder and creator communities. Use when auditing Circle or forum copy, replacing AI-generated announcement fluff, or designing peer critiques without gamification hype."
---

# Community Writing

Every community post needs one recognizable human reason to exist: share an observation, ask an honest technical or creative question, welcome someone plainly, or structure a peer critique.

## Activation Conditions
- Drafting or rewriting community onboarding, introductions prompts, discussion threads, or clinic formats.
- Removing leaked internal taxonomy, fake engagement-bait endings, or fabricated member stories.

## Required Inputs
- Target room/space, member backgrounds, and editorial profile from `brand-voice-calibration`.
- Specific human job the thread serves (first 15-minute orientation, real bug comparison, 60-minute teardown).

## Evidence Requirements
1. Open with concrete reality (a shared problem, bug, or clear explanation of who is in the room) within the first paragraph.
2. Zero fabricated members, fake testimonials, made-up cohort quotes, or synthetic urgency.
3. Ask questions people would genuinely answer to a peer in a room, not marketer CTA bait.

## Examples
**Good:** *"How are you handling partial tool failures in your own stack right now? Share a short trace or workaround that saved you from double-charging."*  
**Bad:** *"Welcome to our sovereign frontier sanctuary! Choose your Entry Lens, drop your Creation Cell consent below, and what signal will you dispatch next?"*

## Failure Modes
- Stuffing internal system labels (`Entry Lens`, `Creation Cell`, `min_i >= 80`) into member welcomes.
- Slapping legal liability disclaimers onto friendly author/faculty conversation starters.
- Pretending 19 empty rooms are thriving instead of focusing members into 3-4 living spaces.

## Acceptance Tests
1. Copy passes `verify_anti_slop.py --strict` and contains zero internal-only product jargon.
2. First-time reader knows exactly what to read, do, or reply in under 60 seconds.
3. Zero fabricated claims, engagement counts, or fake member personas appear anywhere.

## Handoff Contract
- **Produces:** Ready-to-stage community post or onboarding markdown (`01-onboarding.md`, `02-discussion.md`, `03-clinic.md`).
- **Next skill:** Pass to `circle-publishing` for staged draft creation or `independent-editorial-curriculum-review`.
