---
name: educational-visual-direction
description: "Directs technical diagrams, studio illustrations, code previews, and rendered visual inspection for educational products and communities. Use when choosing between SVG diagrams, screenshots, illustrations, or video, and auditing rendered layouts via browser screenshots before shipping."
---

# Educational Visual Direction

Choose visuals that explain mechanics or ground creative taste. Never substitute color swatches, purple gradients, or generic sci-fi art for working structure and clear typography.

## Activation Conditions
- Designing illustrations, system architecture SVGs, Circle space banners, or HTML lesson previews.
- Recovering existing brand artwork or catching layout collisions before publishing.

## Required Inputs
- Exact concept to clarify (state flow, gateway topology, pacing, studio context) and target viewport dimensions.
- Brand palette/typography rules plus native SVG or native image-generation tools (never unapproved paid SaaS pipelines without an approved credit plan).

## Evidence Requirements
1. Match asset type explicitly to teaching job (vector SVG for state/architecture diagrams; real code/terminal captures for debugging; restrained illustration/photo for studio warmth).
2. Inspect every rendered diagram and page in a real browser viewport screenshot (`read_file` on PNG capture).
3. Verify zero broken image links, zero horizontal overflow, and readable text inside every SVG box.

## Examples
**Good:** *Render an architecture SVG in the browser, spot one monospace label touching a card's right orange border, shorten the label to restore 40px padding, and re-verify the refreshed screenshot.*  
**Bad:** *Declare "visuals verified" after writing raw SVG XML without opening it in a browser.*

## Failure Modes
- Embedding literal backticks or unescaped HTML tags inside rendered HTML templates.
- Placing long technical strings inside fixed-width SVG boxes without testing rendered widths.
- Importing fantasy lighting or glowing purple brains onto sober engineering pages.

## Acceptance Tests
1. All `<img>` elements load with `complete === true` and `naturalWidth > 0`.
2. Direct screenshot inspection shows crisp alignment, sufficient text contrast, and zero border collisions.
3. Motion remains subtle or optional and respects reduced-motion preferences.

## Handoff Contract
- **Produces:** Rendered SVG diagrams, clean editorial illustrations, and inspected PNG screenshot evidence.
- **Next skill:** `independent-editorial-curriculum-review` for joint technical and visual signoff.
