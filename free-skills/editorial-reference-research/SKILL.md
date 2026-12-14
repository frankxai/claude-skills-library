---
name: editorial-reference-research
description: "Builds a primary-source editorial and educational reference library before writing courses, docs, or community posts. Use when grounding voice, curriculum design, or community formats in real external benchmarks such as Anthropic Engineering, fast.ai, Linear, Stripe Press, Every, or The Creative Independent."
---

# Editorial Reference Research

Study primary examples directly before writing brand rules, syllabi, or community copy. Derive original principles from concrete evidence; never mimic another organization's trademark voice.

## Activation Conditions
- Launching or overhauling a publication, academy track, docs hub, or community onboarding flow.
- Auditing why existing copy sounds synthetic, vague, or disconnected from practitioner reality.

## Required Inputs
- Target domain, reader roles, and 5 to 12 primary benchmark URLs across engineering labs, technical schools, product essays, and creator publications.
- Live retrieval access (`search_web` or browser read) plus current date for timestamped attribution.

## Evidence Requirements
Every reference entry must record verbatim observations from actual pages retrieved in the current session:
1. Exact primary URL and retrieval date (`YYYY-MM-DD`).
2. Intended audience and specific job the artifact solves.
3. Concrete editorial or pedagogical mechanisms observed (headline structure, duration labels, code sandboxes, living corrections).
4. Why the mechanism works, what transfers safely, and what should not be copied.

## Examples
**Good:** *Anthropic's "Building effective agents" (retrieved 2026-12-14) opens with a dated banner linking to its April 2026 Managed Agents follow-up, showing readers how to update living advice without hiding older assumptions.*  
**Bad:** *Best AI companies write clean, clear, world-class copy that inspires builders everywhere.*

## Failure Modes
- Summarizing from memory or citing secondary blog recaps instead of primary URLs.
- Copying another brand's mascot, house slogans, or visual gimmick verbatim.
- Turning research into vague adjectives instead of concrete transferable rules.

## Acceptance Tests
1. Every benchmark URL was actually inspected and dated in the output.
2. Each source names at least one concrete mechanism and one explicit non-copy boundary.
3. Distilled principles map cleanly to observable formatting or structure changes.

## Handoff Contract
- **Produces:** Timestamped reference library markdown (`REFERENCE_LIBRARY_<date>.md`) with derived editorial principles.
- **Next skill:** Pass principles into `brand-voice-calibration` or `curriculum-architecture`.
