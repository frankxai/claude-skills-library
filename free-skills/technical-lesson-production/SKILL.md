---
name: technical-lesson-production
description: "Authors complete practitioner technical lessons with paired prose, runnable starter/solution workspaces, deterministic tests, misconception-driven formative checks, and honest claim labels. Use when building guided labs, coding tutorials, or developer academy units."
license: MIT
metadata:
  family: education-intelligence
  version: "2.0.0"
  updated: "2026-12-14"
  adapted_from: "learning-commons-org/agent-skills@1f65ee88 (Apache-2.0, see NOTICE)"
---

# Technical Lesson Production

Build complete, reproducible lessons where every code snippet runs, tests fail before the exercise and pass after the solution, and formative checks catch real practitioner misconceptions.

Patterns adapted under Apache-2.0 (`NOTICE`) from `learning-commons-org/agent-skills` (`1f65ee88`, lookup-provenance honesty, misconception-targeted distractors, and asset-based feedback).

## Activation Conditions
- Authoring a guided technical lab, engineering module, or interactive coding workshop.
- Fixing lessons whose prose has drifted out of sync with their starter files, tests, or symbol names.

## Context Requirements
1. Scoped module specification from `curriculum-architecture` (max 3 core concepts, stated prerequisites, runtime budget).
2. Clean runtime environment to execute starter failure checks and solution pass checks directly.
3. Real external documentation or primary benchmarks when referencing third-party APIs or research findings.

## Decision Rules
1. **Code-and-test-first truth:** Write and execute `starter/`, `solution/`, and `test/` before finalizing lesson prose. Every identifier, CLI command, error message, and config key named in prose must match executed files byte for byte.
2. **Lookup-provenance honesty:** Distinguish verified runtime facts and retrieved documentation from working hypotheses. Never claim a framework feature, API limit, or benchmark score as verified unless an actual tool call or file inspection observed it in the current build.
3. **Misconception-driven formative checks:** Every multiple-choice or diagnostic question must target a real documented error pattern (for example, retrying a non-idempotent POST on timeout without a key, or silently swallowing a fallback catch) so wrong choices diagnose *what* the learner assumed wrongly and route to a next fix step.
4. **Asset-based feedback framing:** Replace vague deficit labels ("weak understanding", "novice error") with exact behavioral observation ("treats socket timeout as transaction abort instead of unknown remote state").
5. **Explicit fail-case pedagogy:** Demonstrate the broken behavior reproducibly before introducing the fix wrapper.

## Output Contract
Each completed module directory ships:
1. `lesson.md` (problem hook, prerequisites, runtime estimate, conceptual model, guided steps, further reading with live links, open-issue feedback prompt).
2. `worksheet.md` (unscaffolded check questions + rubric).
3. `starter/` (clean workspace where baseline tests intentionally fail on the target bug).
4. `solution/` (minimal clean implementation passing 100% of `test/`).
5. `test/` (zero-network deterministic verification harness).
6. Command transcript confirming `starter/` fails as designed and `solution/` passes completely.

## Worked Examples
**Good Formative Check Item:**
- *Question:* "Your client sets `timeoutMs: 3000` on `POST /charges` and automatically retries once on `ETIMEDOUT`. Under what condition can this double-charge?"
- *Distractor Diagnosis:* If learner picks *"Never, because `ETIMEDOUT` means the server rejected the socket"*, diagnose exact misconception (`ETIMEDOUT` only bounds client waiting; server may have committed after 3.1s) and assign Exercise Step 2 (replaying `idempotencyKey` against mock 4s delay server).

**Bad Formative Check Item:**
- *"What does idempotency mean? A) Fast APIs B) Same result on repeated calls C) Encryption D) Caching."* (Pure recall with trivial distractors; diagnoses zero architectural reasoning.)

## Failure Modes
- Prose referencing renamed helper functions (`wrapTool` in prose vs `createToolGuard` in `solution/`).
- Teaching an anti-pattern silently inside the reference solution (missing concurrency lock on shared state).
- Leaving network dependencies inside unit tests so learners fail behind offline firewalls.

## Evaluation Fixtures
1. **Fixture TLP-01 (Zero Code-to-Prose Drift):** Every backticked symbol in `lesson.md` resolves cleanly inside `starter/`, `solution/`, or `test/`.
2. **Fixture TLP-02 (Misconception Routing):** Every distractor in a formative check names the exact wrong mental model and links to a concrete next repair step.

---
Built on SIP
