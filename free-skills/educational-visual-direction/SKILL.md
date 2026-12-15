---
name: educational-visual-direction
description: "Designs teaching diagrams, terminal proof visuals, illustrations, and rendered layout audits that clarify technical mechanics and creative taste. Use when creating SVG architecture visuals, checking lesson previews in a browser, or gating media assets."
license: MIT
metadata:
  family: education-intelligence
  version: "2.0.0"
  updated: "2026-12-14"
  author: "FrankX / Starlight Intelligence"
---

# Educational Visual Direction

Use visuals to make invisible mechanisms inspectable or to ground authentic studio atmosphere. Never treat color themes, glowing sci-fi tropes, or decorative gradients as instructional design.

## Activation Conditions
- Creating architecture/state-machine diagrams, lesson preview pages, or course cover illustrations.
- Verifying whether HTML/SVG outputs render without text clipping, overlap, horizontal overflow, or broken asset links.

## Context Requirements
1. Exact teaching job of each asset (state flow, request lifecycle, visual comparison, or human context).
2. Brand typography, spacing rules, and contrast minimums (`WCAG AA` >= 4.5:1 on text).
3. Headless browser capture capability or local static server for real PNG viewport inspection.
4. Approved media tool policy and credit ceiling if generative imagery is requested.

## Decision Rules
1. **SVG and code before raster art for mechanics:** Render architecture diagrams, retry state sequences, and layout schemas as crisp semantic HTML or vector SVG. Reserve raster illustration strictly for human editorial warmth or creative studio scenes.
2. **Dual coding with low extraneous load:** Keep diagram labels scannable (`<= 5` words per node unless inside code blocks), group related transitions with explicit arrows, and remove ornamental clutter that repeats prose verbatim.
3. **Never ship uninspected geometry:** Open every generated SVG or HTML page in a real browser at desktop (`1280+ px`) and mobile (`375 px`) widths, capture PNG screenshots, and inspect them visually before claiming layout quality.
4. **Media spend & tool gate:** Use zero-cost vector/code diagrams and approved native image pipelines first; block paid third-party generation tools without an explicit pre-approved plan and credit cap.
5. **Respect reduced motion:** Ensure any CSS or SVG animation serves state orientation and stays disabled or static under `prefers-reduced-motion: reduce`.

## Output Contract
Deliver:
1. Visual brief mapping each diagram/asset slot to its specific instructional purpose and target dimensions.
2. Clean SVG/HTML/asset files inside the lesson or documentation static asset directory.
3. Viewport verification summary recording actual PNG inspection findings, broken-image checks (`complete && naturalWidth > 0`), and any repaired geometry collisions.

## Worked Examples
**Good Visual QA Cycle:**
1. Render SVG diagram `retry-flow.svg` inside `preview.html`.
2. Open screenshot -> detect monospace node label `idempotencyKey` touching right border of `Box 5`.
3. Widen SVG container padding (`viewBox` from `840` to `900`, shorten label to `idempotencyKey (shared)`), re-render, and visually inspect updated PNG confirming clean margin clearance.

**Bad Practice:**
- Committing raw hand-written SVG coordinates without rendering in a browser, resulting in overflowing labels or invisible dark text on dark surfaces.

## Failure Modes
- Leaving literal markdown backticks or unescaped HTML inside rendered card titles/footers.
- Importing glowing fantasy motifs onto sober systems engineering modules.
- Relying solely on CSS unit assumptions without inspecting actual font fallback widths on Windows/Linux/macOS.

## Evaluation Fixtures
1. **Fixture EVD-01 (Geometry Integrity):** Rendered screenshot confirms zero label-to-border overlaps, zero horizontal scrollbars at `375px` and `1280px`, and zero broken `<img>` tags.
2. **Fixture EVD-02 (Pedagogical Fit):** Removing a diagram removes clarity on timing, sequence, or spatial topology (no purely decorative filler visuals).

---
Built on SIP
