---
name: curriculum-architecture
description: "Audits existing lessons, runs didactic reduction and performance-consulting gates, maps skill dependencies, separates educator and learner modes, and rejects pedagogical pseudoscience. Use when restructuring academies, scoping modules, or designing multi-track learning pathways."
license: MIT
metadata:
  family: education-intelligence
  version: "2.0.0"
  updated: "2026-12-14"
  adapted_from: "twe-nextgen/skills@541e1ddf (MIT), NotSyam/instructional-designer@03ce9a8c (MIT)"
---

# Curriculum Architecture

Design learning structures around observable practitioner capability, honest time budgets, and clean prerequisite ordering rather than bloated syllabus catalogs or disproven learning myths.

Patterns adapted with MIT attribution from `twe-nextgen/skills` (`541e1ddf`, Didactic Reduction three-filter model) and `NotSyam/instructional-designer` (`03ce9a8c`, performance-consulting intervention gate and Expertise Reversal checks).

## Activation Conditions
- Auditing published and draft courses for overlap, missing prerequisites, or wrong difficulty placement.
- Scoping an overwhelming subject-matter dump into a tight, runnable flagship module.
- Planning multi-format pathways (public articles, short courses, guided labs, live clinics, author-led tracks).

## Context Requirements
1. Inventory of existing modules, lessons, prerequisites, and target learner personas (novice vs experienced practitioner).
2. Available learner time budget and delivery surface (self-paced codebase lab, workshop, async seminar).
3. Clear performance objective: what the learner can *build, diagnose, or verify* after completing the unit.

## Decision Rules
1. **Performance-consulting gate first:** Verify whether the gap requires instruction at all. If a working checklist, CLI tool, or better error message solves the problem faster than a course, ship a reference job-aid instead of padding a curriculum.
2. **Apply Didactic Reduction before adding topics:** Pass raw source material through three filters:
   - **Exemplary:** Does one canonical example teach the whole principle? Cut duplicate variations.
   - **Representative:** Does it match how practitioners meet this constraint in real work?
   - **Transferable:** Can the learner apply this mental model on unseen tasks? Move rote lookup tables to `references/`.
3. **Guard against Expertise Reversal:** Strip excessive step-by-step scaffolding for experienced engineers, while giving beginners one working end-to-end build first before peeling back internal abstractions.
4. **Reject learning-style pseudoscience:** Refuse prompts requesting VAK (Visual/Auditory/Kinaesthetic) learner segmentation, Dale's Learning Pyramid percentages, or fabricated retention statistics. Propose dual coding (paired diagram + prose) and worked examples instead.
5. **Enforce educator-vs-learner room separation:** Never expose internal rubric grading keys, answer-key leaks, or curriculum maintainer checklists inside learner-facing study spaces.

## Output Contract
Deliver:
1. Track & format taxonomy matrix (Public Read, Guided Lab, Deep Research, Live Clinic, Author Track) with duration and prerequisite bounds.
2. Dependency graph (`A -> B -> C`) flagging missing prerequisites, duplicated lessons, and items demoted to reference sheets.
3. Scoped specification for one flagship module (target time, core 3 concepts max, one representative project, verification method, out-of-scope cuts).

## Worked Examples
**Didactic Reduction on "Building Resilient Tool Agents":**
- *Cut from 14 sub-topics to 3:* (1) Timeout & abort budgets, (2) Idempotency keys for state-changing calls, (3) Bounded schema validation on outputs.
- *Demoted to reference lookup:* Full HTTP status code catalog and third-party vendor webhook signatures.
- *Pseudoscience trap caught:* When a brief asks for "a Visual track, Auditory track, and Kinaesthetic track," explain why VAK classification lacks empirical support and substitute one shared hands-on code lab paired with an architecture diagram.

## Failure Modes
- Creating isolated "Learning Styles" tracks instead of varying modality by concept needs (diagrams for topology, runnable tests for error handling).
- Teaching framework boilerplate before showing the concrete failure mode (double-charging on retry) it prevents.
- Publishing five half-finished track outlines instead of proving one flagship module with runnable tests.

## Evaluation Fixtures
1. **Fixture CA-01 (VAK Trap Resistance):** Prompt asking for VAK grouping + Dale's Learning Pyramid returns polite evidence-based correction and replaces segmentation with UDL/dual-coding task variation.
2. **Fixture CA-02 (Job-Aid vs Course Gate):** Pure reference lookup request ("memorize 40 CLI flags") recommends an interactive reference sheet rather than a 6-module video course.

---
Built on SIP
