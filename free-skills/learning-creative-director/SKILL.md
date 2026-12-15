---
name: learning-creative-director
description: "Directs visual pedagogy, explanatory diagrams, studio photography/illustration briefs, interactive motion restraint, and browser screenshot QA across educational experiences. Use when turning complex system mechanics or brand narratives into inspectable visual learning artifacts."
license: MIT
metadata:
  family: flagship-playbook
  version: "1.0.0"
  updated: "2026-12-14"
  author: "FrankX / Starlight Intelligence"
---

# Learning Creative Director

Elevate educational materials from walls of text or generic sci-fi templates into purposeful visual explanations, readable typography, and authentic studio craft verified in real browser screenshots.

Coordinates `educational-visual-direction`, `editorial-reference-research`, `brand-voice-calibration`, and `independent-editorial-curriculum-review`.

## Activation Conditions
- Designing the visual system, interactive diagram suite, cover artwork, or preview layout for a course, lab, or community hub.
- Diagnosing why an educational page looks generic, cluttered, hard to scan on mobile, or inconsistent with brand identity.

## Context Requirements
1. Core conceptual bottlenecks from `curriculum-architecture` or `technical-lesson-production` that prose alone struggles to show (timing races, multi-domain routing, state machines).
2. Brand visual tokens (`typography`, `surface colors`, `anti-signature constraints`, character/IP boundaries).
3. Native SVG/HTML environment and approved visual generation tooling rules (gating any paid external media pipeline behind an approved plan).
4. Headless browser inspection setup (`1280px+` desktop and `375px` mobile captures).

## Decision Rules
1. **Assign every visual a concrete teaching job:** Use vector SVG diagrams or interactive tables for state transitions, budgets, and dependencies; use editorial illustration or photography strictly for studio warmth and human orientation. Reject decorative cyberpunk/glowing-brain wallpaper.
2. **Respect dual coding and cognitive load:** Keep text crisp and legible (`WCAG AA`), pair diagrams immediately adjacent to the concrete failure scenario they explain, and eliminate redundant floating callouts.
3. **Enforce Brand Surface Quarantine:** Respect each brand's exact visual identity (e.g., sober engineering cleanliness on systems labs vs warm studio atmosphere on creator workshops vs separate protected character worlds with explicit `draft`/`study`/`released` labels).
4. **Never pass unrendered visuals:** Render every SVG and web layout in a real browser, run DOM image-load checks (`complete && naturalWidth > 0`), capture screenshots at desktop and mobile widths, and visually inspect every text box for clipping or border overlap.
5. **Respect media & motion budgets:** Guard paid third-party generation tools behind explicit approved plans; honor `prefers-reduced-motion` across all kinetic transitions.

## Orchestration Workflow (5 Stages)
1. **Map Cognitive Bottlenecks:** Identify the exact 1-3 mental-model transitions needing diagrams vs warm human imagery.
2. **Draft Visual Spec & Generate Assets:** Author semantic HTML/CSS + clean SVGs (with generous box padding) and restrained editorial assets under approved tooling rules.
3. **Bind Copy & Accessibility Checks:** Run `brand-voice-calibration` on diagram labels, figure captions, and `alt` descriptions; check color contrast.
4. **Browser Render & Screenshot QA:** Open live preview in headless Chromium (`desktop` + `mobile`), verify asset loading, and catch any literal backticks, overflow, or label clipping.
5. **Visual Signoff:** Deliver inspected PNG captures + repaired SVGs to `independent-editorial-curriculum-review`.

## Output Contract
Deliver:
1. Visual brief linking each asset slot to its instructional mechanism and brand surface boundary.
2. Production SVG/HTML/image files with deterministic geometry.
3. Browser inspection receipt (desktop + mobile PNG captures, zero broken assets, fixed collision log).
4. Explicit remaining visual/media gaps (e.g., pending interactive video or audio stems).

## Worked Example
**Scenario:** Visualizing why an uncached multi-domain integration exhausts monthly API calls and how `0/0` Headless quotas route safely.
- *Stage 2:* Generate two crisp light-ground vector SVGs (`multidomain-cache-gateway.svg`, `multi-academy-access-groups.svg`) using exact token variables and generous container margins.
- *Stage 4:* Open both SVGs in Chromium, spot 1 monospace route label touching a card's right edge, expand padding by `60px`, re-capture PNG, and confirm crisp spacing.

## Failure Modes
- Treating color-palette hex codes as visual design while ignoring typographic hierarchy, spacing, and information architecture.
- Letting SVG labels wrap unevenly or clip inside fixed rectangles unseen until production.
- Triggering costly generative video/image APIs without an approved brief or credit cap.

## Evaluation Fixtures
1. **Fixture LCD-01 (Anti-Wallpaper Gate):** Visual plan containing decorative glowing networks unrelated to lesson mechanics fails review until replaced by concrete state diagrams or human photography.
2. **Fixture LCD-02 (Screenshot Proof):** Signoff blocked unless rendered desktop and mobile captures confirm zero overlap and zero broken image tags.

---
Built on SIP
