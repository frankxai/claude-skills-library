---
name: brand-voice-calibration
description: "Reconciles conflicting brand docs, builds a shared editorial constitution, and eliminates AI-slop clichés, unjustified prestige buzzwords, and formatting tics. Use alongside brand-voice when unifying multiple sub-brands, calibrating copy against anti-slop linters, or separating technical and creative registers."
---

# Brand Voice Calibration

Calibrate copy across connected brands so readers hear thoughtful practitioners rather than generic LLM prose. Composes with `brand-voice` as the shared multi-brand enforcement pass.

## Activation Conditions
- Reconciling contradicting brand guidelines or outdated voice instructions across repos.
- Calibrating AI-assisted drafts that sound stiff, inflated, repetitive, or stuffed with internal taxonomy.
- Separating distinct audience registers (developer labs vs music/visual creators vs enterprise architects).

## Required Inputs
- Existing brand files (`BRAND.md`, `COPY.md`, `CREATOR.md`, domain glossaries) and any automated anti-slop scripts (`verify_anti_slop.py`, `editorial-audit.mjs`).
- Target audience profiles and brand boundaries (which terms belong exclusively to one brand).

## Evidence Requirements
1. List exact source files compared and every concrete contradiction found.
2. Provide word-level contextual gates for high-risk prestige terms (`sovereign`, `frontier`, `architecture`, `intelligence`, `operator`, `council`, `sanctuary`).
3. Supply before-and-after rewrite pairs drawn from real repository drafts.

## Examples
**Good (Direct):** *"When an LLM calls an external API, network errors cost money or corrupt state. Build a wrapper that handles 4-second timeouts without double-charging."*  
**Bad (AI Slop):** *"Agentic systems aren't just prompts; they are seamless, frontier intelligence substrates elevating today's fast-paced builders."*

## Failure Modes
- Importing mythology or house metaphors from one brand (such as fantasy lore) into plain technical documentation.
- Using rhetorical contrast crutches (`Not X, it's Y`), em-dash chains, 3-word fragment slogans, or empty intensifiers (`unlock`, `supercharge`, `world-class`).
- Applying legal-disclaimer paragraphs to casual community introductions.

## Acceptance Tests
1. Copy passes automated anti-slop lint (`verify_anti_slop.py --strict`) with zero unintended blocks or warnings.
2. Reading aloud reveals plain verbs, ordinary project nouns, and zero brand-name-swap blandness.
3. Every restricted buzzword either names a concrete mechanism on the page or is replaced by plain English.

## Handoff Contract
- **Produces:** Reconciled editorial constitution (`EDITORIAL_CONSTITUTION.md`) with brand profiles and approved/rejected specimens.
- **Next skill:** Hand to `technical-lesson-production`, `community-writing`, or `independent-editorial-curriculum-review`.
