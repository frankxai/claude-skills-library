---
name: technical-lesson-production
description: "Authors complete, runnable technical learning modules with clear prerequisites, real failure scenarios, pre-code worksheets, starter and solution code, automated offline tests, diagrams, and behavioral rubrics. Use when building flagship engineering modules or hands-on guided projects."
---

# Technical Lesson Production

Teach engineering judgment by confronting a real failure mode first, letting the learner sketch their hypothesis, and verifying understanding through passing automated tests.

## Activation Conditions
- Building a guided technical module, workshop exercise, or flagship academy lesson.
- Upgrading abstract prose lessons into runnable code projects with offline verification.

## Required Inputs
- Module placement, prerequisites, and expected duration from `curriculum-architecture`.
- Target runtime (`Node`, `Python`, or browser workspace), voice profile from `brand-voice-calibration`, and diagram brief from `educational-visual-direction`.

## Evidence Requirements
Every complete technical module ships as a self-contained folder containing:
1. Original `lesson.md` anchored in a concrete problem and primary sources.
2. Short pre-code `worksheet.md` forcing a hypothesis before reading the solution.
3. Working `starter/` stub, clean `solution/`, and runnable automated tests (`node --test`, `pytest`, or `vitest`).
4. Explanatory diagram plus clear behavioral rubric and reader issue/feedback path.

## Examples
**Good:** *Open with a 4-second paid-API timeout scenario, require the learner to complete the 6-row timeout reconciliation matrix first, then run 6 offline unit tests proving duplicate calls incur 1 charge instead of 2.*  
**Bad:** *Five paragraphs praising resilient cognitive loops followed by an unrun pseudocode snippet and a checklist asking readers how confident they feel.*

## Failure Modes
- Leaving starter code unrun or letting test suites pass trivially when TODOs are unfinished.
- Burying learners in setup boilerplate or paid external API keys before they run test #1.
- Grading fluency of prose instead of observable code and recovery behavior.

## Acceptance Tests
1. Running tests against `solution/` passes 100% offline with zero network calls or paid keys.
2. Running tests against `starter/` fails clearly on the intended learner TODOs.
3. Lesson prose passes `verify_anti_slop.py --strict` and all visual assets render without clipping.

## Handoff Contract
- **Produces:** Complete module package (`README.md`, `lesson.md`, `worksheet.md`, `starter/`, `solution/`, `test/`, `assets/`).
- **Next skill:** `independent-editorial-curriculum-review` before release.
