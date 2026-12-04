---
name: ui-slop-audit
description: "Run a deterministic P0-P3 pre-ship frontend audit catching common AI design tells (default generic stacks, nested cards, unmotivated gradients, low-contrast text, skipped headings, missing reduced-motion) paired with viewport checks."
license: Apache-2.0
---

# UI slop and pre-ship audit

Catch predictable generated-interface anti-patterns and structural UX defects before opening a PR or claiming a surface is ready.

## Deterministic tell checklist

Scan changed components and CSS for these recurring defects and rank findings `P0` (blocking accessibility/broken flow) to `P3` (visual polish):

- **P0 — Broken flow or accessibility:** missing `<h1>` or skipped heading hierarchy, keyboard traps, invisible focus rings, `<img />` without meaningful `alt`, or primary CTAs hidden behind `ssr: false` skeletons / `opacity: 0` without fallback.
- **P1 — Responsive and state failures:** horizontal overflow at `375px`, missing empty/loading/error states, missing `@media (prefers-reduced-motion: reduce)` or `motion-reduce:` handling, or unguarded long-string truncation.
- **P2 — AI-template visual tells:** unmotivated purple-to-blue gradients, cards nested inside cards, repetitive rounded-square icon tiles above every heading, gray text placed on colored backgrounds failing WCAG AA contrast, or identical hero/bento scaffolding across unrelated brands.
- **P3 — Rhythm and craft polish:** cramped padding, uneven card baselines, or generic filler copy ("unlock your potential", "seamless ecosystem") where concrete product proof belongs.

## Verification pass

Run `starlight-design-intelligence`'s `npm run validate:commercial` on changed web repos and verify rendered mobile (`375px`), tablet (`768px`), and desktop (`1440px`) views in CI or local Playwright when capacity allows.

## Provenance

Re-expressed from `pbakaus/impeccable` (`63469aab280ac4e0829ef97f85f7a224c85569ca`, Apache-2.0) P0–P3 audit & AI-slop detector methodology, connected to Starlight's `validate:commercial` gate and WCAG AA contrast standard.

Built on SIP.
