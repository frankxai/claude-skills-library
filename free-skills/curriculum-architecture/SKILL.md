---
name: curriculum-architecture
description: "Audits existing published and draft lessons, maps competencies, formats, and prerequisites into a dependency graph, and builds a prioritized improvement backlog. Use before creating new modules or courses to remove duplication, wrong-level leaps, and one-size-fits-all templates."
---

# Curriculum Architecture

Audit the real course estate before authoring new lessons. Choose the teaching format that fits the learner and goal rather than forcing every topic into one rigid syllabus template.

## Activation Conditions
- Planning a multi-track academy, reconciling overlapping Git and LMS drafts, or diagnosing drop-off and skill gaps.
- Deciding which modules require guided code vs peer clinics vs public essays vs author-led workshops.

## Required Inputs
- Complete inventory of published and draft lessons across version control and hosted LMS spaces.
- Learner profiles, prerequisites, time budgets, and available hands-on runtimes.

## Evidence Requirements
1. Inventory table auditing every existing course/lesson with status, format, prerequisites, and observed defects.
2. Format taxonomy separating public notes, intro courses, guided modules, professional pathways, research labs, live clinics, challenges, and faculty programs.
3. Explicit prerequisite dependency graph flagging duplication, missing bridges, and empty placeholder drafts.

## Examples
**Good:** *Separate a 90-minute Guided Technical Module (runnable tests + solution) from a 60-minute Friday Trace Clinic (5-line broken workflow brief) so beginners and senior builders do not share a forced 7-step form.*  
**Bad:** *Publish 35 empty draft slots and duplicate "bound a workflow" outlines across three overlapping courses without prerequisite links.*

## Failure Modes
- Adding new modules while broken stubs, uncited claims, or unnamed placeholders sit live.
- Jumping directly from beginner orientation to distributed multi-agent governance without a testing/reliability bridge.
- Forcing creative/music cohorts through software engineering scoring grids.

## Acceptance Tests
1. Dependency graph has clear entry doors and zero orphan advanced modules lacking prerequisites.
2. Every course entry lists audience, prerequisites, format, assessment evidence, and real gaps.
3. Backlog prioritizes fixing broken live material (`P0`) before bulk expansion (`P2`).

## Handoff Contract
- **Produces:** Curriculum architecture dossier + prioritized backlog (`CURRICULUM_ARCHITECTURE_<date>.md`).
- **Next skill:** `technical-lesson-production` for priority module builds or `educational-visual-direction` for diagrams.
