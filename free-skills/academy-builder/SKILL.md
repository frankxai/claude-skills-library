---
name: academy-builder
description: "Orchestrates end-to-end academy creation from performance consulting and didactic reduction through runnable flagship modules, independent pedagogical review, and staged platform deployment. Use when launching or rebuilding a course, academy track, or interactive learning workspace."
license: MIT
metadata:
  family: flagship-playbook
  version: "1.0.0"
  updated: "2026-12-14"
  author: "FrankX / Starlight Intelligence"
---

# Academy Builder

Orchestrate an entire learning product from initial scope to verified, runnable code labs and staged community delivery without shipping generic syllabus bloat or untested prose.

Coordinates `curriculum-architecture`, `technical-lesson-production`, `educational-visual-direction`, `independent-editorial-curriculum-review`, and `circle-publishing` / `multidomain-community-integration`.

## Activation Conditions
- Creating a new academy track, flagship technical module, or partner author curriculum.
- Overhauling an existing academy whose lessons feel theoretical, drifted from working code, or poorly sequenced.

## Context Requirements
1. Target learner roles, prerequisites, time budget, and desired real-world capability.
2. Canonical repository paths (curriculum workspace, test runner, web route or community host).
3. Verified platform limits (space counts, API budgets, human approval gates).
4. Current reference benchmarks (`editorial-reference-research`) if public editorial alignment is required.

## Decision Rules
1. **Run the Performance-Consulting & Didactic Reduction gate first:** Confirm instruction (vs a job-aid or CLI utility) is actually warranted, then reduce source scope to max 3 essential concepts per unit via Exemplary / Representative / Transferable filters (`curriculum-architecture`).
2. **Prove one flagship module before building a catalog:** Ship one complete end-to-end module (`lesson.md`, `worksheet.md`, failing `starter/`, passing `solution/`, offline `test/`) before outlining 10 empty chapters (`technical-lesson-production`).
3. **Require code-first ground truth:** Execute `starter/` failures and `solution/` passes before locking prose symbols or diagrams (`educational-visual-direction`).
4. **Separate Educator Room from Learner Room:** Keep answer keys, grading rubrics, and internal prompt-trap defenses isolated from student study environments.
5. **Independent Maker != Checker review + Draft-First Gate:** Pass artifacts into a separate review context (`independent-editorial-curriculum-review`) for dual-artifact audit + clean revision before staging via `circle-publishing`. Never publish live or alter access/billing without explicit human approval.

## Orchestration Workflow (6 Stages)
1. **Scope & Route:** Run `curriculum-architecture` to map audience, prerequisites, track format, and didactic cuts.
2. **Design Visuals:** Run `educational-visual-direction` for SVG architecture diagrams and state sequences clarifying the core mechanics.
3. **Build Runnable Proof:** Run `technical-lesson-production` to build `starter/`, `solution/`, offline `test/`, `lesson.md`, and misconception-targeted formative checks.
4. **Calibrate Prose:** Run `brand-voice-calibration` to remove AI-slop tells and preserve exact technical nomenclature.
5. **Independent Review:** Run `independent-editorial-curriculum-review` in an isolated reviewer turn (`audit` + `revised` + honest Remaining Weaknesses).
6. **Stage & Wire:** Run `circle-publishing` (draft mode) and `multidomain-community-integration` (entitlement-guarded routing) awaiting named human signoff.

## Output Contract
Deliver a complete release packet containing:
1. Scoped curriculum architecture + dependency graph.
2. One verified flagship module with passing deterministic tests and zero symbol drift.
3. Independent review audit + Remaining Weaknesses log.
4. Staged web route or draft community space ready for 1-click human approval.

## Worked Example
**Scenario:** Launching an Academy module on resilient tool-calling agents.
- *Stage 1:* Cut 12 topics down to 3 (timeouts, idempotency, schema checks); reject VAK learning-style split.
- *Stage 2:* Produce SVG retry-sequence diagram showing duplicate write risk.
- *Stage 3:* Build failing `starter/` (timeout leaks duplicate charge) + passing `solution/` + 10 deterministic tests.
- *Stage 5:* Independent critic catches 1 symbol mismatch (`wrapTool` vs `createGuard`), fixes prose, re-runs tests (`10/10` pass), lists audio lab gap cleanly.

## Failure Modes
- Generating 15 syllabus headings with zero runnable exercises ("content pyramid without a floor").
- Letting "documentation wearing a course's clothes" ship as passive flag documentation instead of decision-based labs.
- Merging author and reviewer roles into the same context window.

## Evaluation Fixtures
1. **Fixture AB-01 (No Empty Syllabus):** Rejects delivery unless at least one module ships passing executable verification + misconception checks.
2. **Fixture AB-02 (Fail-Closed Publish):** Refuses live publish or billing changes without named reviewer approval.

---
Built on SIP
