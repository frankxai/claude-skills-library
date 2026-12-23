---
name: living-design-page
description: Make a page in Starlight living design and prove it before it ships - frosted glass panes over a deep sky, sentence case, body text at 16px or larger, headings with nothing stacked on top of them, and text and interface drawn in code over approved stills. Use whenever an agent makes or restyles a web page, landing page, report, dashboard, artifact or HTML export, when asked for "liquid glass", "Starlight design", "living design" or "make it look like ours", and before any agent-made page is published. Loads the materials rules first and runs the model-free page gate last.
---

# Living design page

Every page an agent makes uses one material system and passes one gate. Work in
this order: load the rules, composite in code, run the gate. A page that has not
passed the gate is a draft.

## 1. Load the materials rules first

Before any markup:

1. Read section 2 of `${CLAUDE_PLUGIN_ROOT}/docs/living-materials-system-Claude-Fable-2026-10-20.md`:
   the ladder for glass, light, grain, depth and motion, and which rung needs a gate.
2. Run the `signature` skill. The brand's tokens and the operator's recorded
   taste replace every default below.
3. If the repo installs `@starlight/materials`, use its `GlassSurface`, tokens
   and gate. Hand-written glass is for pages that cannot take the package.

The rules the gate enforces on every page:

| Rule | On the page |
|---|---|
| Sentence case | Capital on the first word and on proper nouns. No `text-transform: uppercase`, no small caps, no copy typed in capitals. An acronym is fine. |
| No tracked labels | Letter-spacing on labels, tags, captions and other short lines is zero or negative. |
| The heading opens the section | Nothing sits directly above a heading: no eyebrow, kicker, tag, date line or `::before` text. Put that information in the heading, in the sentence under it, or leave it out. |
| Body text is 16px or larger | Paragraphs, list items and any sentence of running text compute to 16px or more at 360, 768 and 1440 wide. Navigation, buttons and code are interface and may be smaller. |
| Glass has something behind it | A pane with `backdrop-filter` sits over a painted backdrop: a gradient or image on an ancestor, or a positioned still under it. The pane's own fill is translucent. Blur over a flat colour is a grey box. |

A starting point for the material, with placeholder colours the signature replaces:

```css
:root {
  --sky: #070b18;
  --sky-glow: radial-gradient(120% 80% at 20% 0%, #24306b 0%, transparent 60%);
  --pane: rgb(255 255 255 / 0.08);
  --pane-edge: rgb(255 255 255 / 0.16);
  --pane-blur: 24px;
}
body {
  margin: 0;
  background: var(--sky) var(--sky-glow) fixed;
  color: #e8ecff;
  font: 1.0625rem/1.6 system-ui, sans-serif;
}
.pane {
  background: var(--pane);
  border: 1px solid var(--pane-edge);
  border-radius: 20px;
  -webkit-backdrop-filter: blur(var(--pane-blur)) saturate(140%);
  backdrop-filter: blur(var(--pane-blur)) saturate(140%);
}
@media (prefers-reduced-transparency: reduce) {
  .pane { background: rgb(16 22 44 / 0.94); -webkit-backdrop-filter: none; backdrop-filter: none; }
}
```

Plain CSS blur is the baseline and needs no gate. Refraction, a shader or a
second GPU surface goes through `materials-gate` and the `gpu-artist` role.

## 2. Composite text and interface over approved stills, in code

An approved still is an image that went through the `media-desk` skill: a
written packet, a generated or photographed result opened at real crop sizes, a
provenance sidecar beside the file, and a yes from the operator or the art
director. Use only approved stills.

- The still carries no words, no logo and no interface. Generators misspell
  text, and text inside an image cannot be read by a screen reader, translated,
  selected or fixed.
- Place the still as a real layer: an `<img>` or `<picture>` with `width`,
  `height` and `alt`, positioned behind the content, or a `background-image` on
  the section. Add a scrim where copy needs contrast.
- Write every word as HTML on top of it: headings, body copy, buttons, the
  panes themselves. A product screen in a hero is built as markup too.
- Glass panes go over the still. That is what gives the blur light to bend.
- For a social card, a PDF or a slide, render this same composited page to an
  image. Never ask a generator to draw the text.

## 3. Run the gate before publishing

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/page-gate.mjs" <page.html or built folder> [--root <site root>]
```

It reads the markup and every stylesheet the page loads, computes styles at
360, 768 and 1440 wide, and exits 0 on pass, 1 on any error, 2 when it found
nothing to read. It needs no model and no browser.

| Finding | Fix |
|---|---|
| `no-uppercase`, `caps-text` | Rewrite the copy in sentence case and delete the transform. |
| `tracked-label` | Remove the letter-spacing, or set it to zero or below. |
| `label-above-heading` | Fold the label into the heading or the line under it. |
| `body-text-16` | Raise the size at its source. The finding names the rule and the viewport. |
| `glass-nothing-behind` | Paint the backdrop, make the pane's fill translucent, or drop the blur. |
| `coverage` | Give the gate what it could not read. This is a failure, never a pass. |

Coverage errors and what clears them:

- A framework page (Next.js, Astro, Vite): build it and gate the prerendered
  HTML with `--root` pointing at the output folder.
- A stylesheet from a CDN: save it beside the page.
- Styles written in the browser by a runtime (the Tailwind CDN script): build
  the CSS and link the file.
- A selector, media feature or value the gate cannot resolve: simplify the rule
  that guards the size, spacing or glass.

Fix the page. Do not rename a class to slip past a rule, and do not move a rule
somewhere the gate does not look.

The gate proves these patterns are absent from what it read. It does not see
what scripts add, and it does not judge whether the page looks right: the eye
rubric in `studio-audit` and the critic still decide that. In the hand-off, give
the gate's result line, the notes it printed, and anything it could not check.
Publishing stays behind the human gates in `studio-protocol`.
