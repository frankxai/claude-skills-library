# Visionaries Editorial & Brand Execution Pipeline

Executable composition wiring installed skills, deterministic evaluators, Brand Context Manifest checks, and blind dual-order cross-vendor review (`maker != checker`).

## Inputs (Fail Closed If Missing)
1. Brand ID (`sis | academy | frankx | arcanea | gencreator | agentic-income | rova`).
2. Target surface & language level (`offer | category | belief | mechanism`).
3. Compiled lean brand context (`<= 8,500 B` via `agentic-web/bcm/compile-harness-context.mjs` or `brand-packs/<brand>/PRODUCT-MARKETING.md`).
4. Shared **fact sheet** (identical ground-truth facts given to both Maker and blind Critic).
5. Two or three live category-leader URLs inspected in the same session.

## Stage Sequence
1. **Scout & Copy-Lock Audit:** Recover existing surface, active PRs, latest rejections, and any tests/guides forcing hero disclaimers. Complete `templates/positioning-and-offer-canvas.template.md` (flagging gaps `[NEED: ...]`).
2. **Dual-Draft Maker:** Draft two approaches that differ in kind using `templates/sourced-page-sheet.template.md` (Offer/Category/Mechanism) or `templates/spoken-narrative-and-manifesto.template.md` (Belief/Spoken) or `templates/facilitator-capability-lab.template.md` (Academy/Facilitator). Apply **Explicit AI discovery** in the first 35 words of Offer/Category copy.
3. **Deterministic Gate:** Run:
   - `node free-skills/editorial-intelligence/scripts/evaluate-brand-language.mjs --input <draft> --brand <id> --level <level>` (must exit `0`; `0` hard fails).
   - Review all warnings (breath-unit length `>24` words, unanchored `%`/`x` claims, `visionaries` on offer copy, em-dash density).
   - Validate claim states against `brand-context.json` (`bcm.mjs`) when serving a web surface.
4. **Blind Dual-Order Cross-Vendor Critic:** Pass **both** versions (plus the identical `fact_sheet`, never the Maker's rationale) in **Order A** and **Order B** to an independent model family (`Claude` <-> `Codex`). Require order-invariant preference across comprehension (5s), spoken delivery, memorability, distinctiveness, technical authority, and evidence compliance.
5. **Humanizer Rhythm Pass:** Apply `humanizer` last (spoken aloud, preserve every fact/condition/date/limit, zero em-dash chains, varied sentence length). Re-run Stage 3 after editing.
6. **Visual & Human Gate:** For web/UI surfaces, inspect rendered `1440px` desktop and `375px` mobile screenshots and hold flagship homepages, heroes, pricing, and public claims for founder approval.

## Measurement Boundary
- Deterministic checks catch known syntax, boundary, and claim defects.
- Dual-order AI judges catch comprehension and positioning weaknesses.
- **Neither proves customer demand or willingness to pay.** Track real clicks, drill completions, `DemandSignal` rows, and settled orders separately.
