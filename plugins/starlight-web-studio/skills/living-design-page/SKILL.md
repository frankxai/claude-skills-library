---
name: living-design-page
description: Starlight's house style for pages on Starlight's own sites - frosted glass over a painted sky, sentence case, readable body text, words drawn in code over approved stills. Use only when the page belongs to a Starlight property, or the person asks by name for living design or Starlight style. Do not use for another brand, an open-source project, a client, or a page whose owner is not stated; the signature skill decides the look of those.
---

# Living design page

This is one brand's material, so check whose page it is before anything else. If
Starlight does not own the page and nobody asked for this style by name, stop
here and run the `signature` skill: a page for someone else takes its look from
that brand and that audience.

Glass is a finish. It cannot rescue a page with nothing to say, and a dark page
with glowing blobs and translucent cards is what readers already expect from a
generated site. Settle the page first and add the material last.

## 1. Settle the page before the material

1. Run `signature` and use the real tokens, typefaces and taste rows it finds.
   If it finds no typeface, choose a named one for a reason you can state, and
   give it real fallbacks. Do not leave the page on the system font by default.
2. Write one sentence: what the visitor should understand or do on the first
   screen. The first screen carries that and the one action that follows from it.
3. Show the actual thing: real names, a real command, a real result, a working
   excerpt. A row of large counts is not content. If a number matters, put it in
   the sentence it supports.
4. Choose one idea for the composition that would make no sense on another
   company's page. Lay the whole page out flat, with no blur, glow or gradient,
   at 375 and 1440 wide. It has to work in that state.

## 2. Add the material where it does a job

Read section 2 of `${CLAUDE_PLUGIN_ROOT}/docs/living-materials-system-Claude-Fable-2026-10-20.md`
for the ladder of glass, light, grain, depth and motion.

- One sky per page, painted from the brand's own colours or an approved still.
  Several coloured glows in the corners are not a sky.
- Glass goes on the one or two surfaces that sit in front of something: a
  floating bar, the pane holding the main action, a panel over a still. Lists,
  text sections and code sit directly on the page.
- A pane needs something painted behind it and a translucent fill of its own.
  Blur over a flat colour is a grey box.
- Give readers who ask for less transparency a solid pane with
  `prefers-reduced-transparency`, and keep text contrast at 4.5:1 or better over
  the lightest part of the backdrop.
- If the repo installs `@starlight/materials`, use its components. Refraction or
  a shader goes through `materials-gate` and the `gpu-artist` role.

## 3. Hold the type rules

- Sentence case everywhere: no `text-transform: uppercase`, no small caps, no
  copy typed in capitals. Acronyms are fine.
- No positive letter-spacing on labels, tags or captions.
- The heading opens its section, with no eyebrow, tag or date line above it.
- Running text is 16px or larger at every width. Navigation, buttons and code
  may be smaller.

## 4. Draw every word in code

A still behind the page comes through the `media-desk` skill, with a provenance
sidecar and a yes from the operator or the art director. It carries no words, no
logo and no interface. Place it as a real layer with `width`, `height` and
`alt`, then write headings, copy, buttons and any product screen as HTML on top.

## 5. Look at it, then hand it over

Capture the page at 375 and 1440 and look at both. Remove the glass and the sky
for a moment: if the page falls apart, go back to step 1. If a `page-gate`
command is installed, run it on the built page and fix what it reports. It
checks the type rules and the glass backdrop, and says nothing about whether the
page is good. If you could not see the page rendered, say so in the hand-off.
Publishing stays behind the human gates in `studio-protocol`.
